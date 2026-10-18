"""One reference encoding attempt; independent parent checkpoint validation."""
import argparse,gc,hashlib,json,os,struct,sys,threading,time,traceback
import psutil
import reference_memory_diagnostic as supervisor
from streamed_clip_loader import load_cpu_encoder
RUN_ID='streamed-reference-encoding-v1'
supervisor.OUT=supervisor.OUT.parent/RUN_ID;OUT=supervisor.OUT
supervisor.WORKER_ENTRY=__file__;supervisor.SUCCESS_STATUS='encoding_completed'

def verify_in_parent(started):
    manifest=supervisor.OUT.parent/'encoder-loading-diagnostic-v1/weight-verification.json'
    v=json.loads(manifest.read_text());path=supervisor.ENCODER/'model.safetensors'
    if not v['allTensorsBitwiseMatchCheckpointRoundedToFp16']:raise RuntimeError('PRIOR_CHECKPOINT_VERIFICATION_MISSING')
    digest=hashlib.sha256()
    with path.open('rb',buffering=0) as f:
        n=struct.unpack('<Q',f.read(8))[0]
        if n>8*1024*1024:raise RuntimeError('INVALID_HEADER')
        h=json.loads(f.read(n));entries={k:t for k,t in h.items() if k!='__metadata__'}
        if list(entries)!=[r['name'] for r in v['records']]:raise RuntimeError('VERIFIED_HEADER_KEY_ORDER_CHANGED')
        for r in v['records']:
            t=entries[r['name']]
            if t['shape']!=r['shape'] or t['dtype']!=('F32' if r['loadedDtype']=='torch.float16' else 'I64'):raise RuntimeError('VERIFIED_SHAPE_OR_DTYPE_CHANGED')
            start,end=t['data_offsets'];f.seek(8+n+start);remaining=end-start
            while remaining:
                chunk=f.read(min(1024*1024,remaining))
                if not chunk:raise RuntimeError('CHECKPOINT_TRUNCATED')
                digest.update(chunk);remaining-=len(chunk)
                if psutil.virtual_memory().available<supervisor.RESERVE:raise RuntimeError('AVAILABLE_RAM_BELOW_2_GIB')
                if time.monotonic()-started>=120:raise RuntimeError('TIMEOUT_120_SECONDS')
    if digest.hexdigest()!=v['checkpointTensorPayloadSha256InHeaderOrder'] or path.stat().st_size!=v['sourceFileBytes']:raise RuntimeError('CHECKPOINT_INTEGRITY_MISMATCH')
    spec=json.loads((supervisor.ROOT/'data/local-visual-runtime/bounded-plus-v1/comparison-0-request.json').read_text())
    if hashlib.sha256((supervisor.ROOT/spec['reference']).read_bytes()).hexdigest()!=spec['referenceSha256']:raise RuntimeError('REFERENCE_INTEGRITY_MISMATCH')
    supervisor.write('checkpoint-verification.json',{'verifiedIn':'parent, before worker launch','payloadSha256':digest.hexdigest(),
        'priorBitwiseVerificationManifestSha256':hashlib.sha256(manifest.read_bytes()).hexdigest(),'verifiedTensors':v['tensorCount'],
        'verificationSeconds':time.monotonic()-started,'referenceSha256':spec['referenceSha256']})
supervisor.PRE_LAUNCH_CHECK=verify_in_parent

def worker():
    while not (OUT/'release-worker').exists():time.sleep(.02)
    supervisor.write('actual-worker.json',{'pid':os.getpid()})
    begun=time.monotonic();torch=None;stop=threading.Event();thread=None
    def check(label):
        m=psutil.Process().memory_info();available=psutil.virtual_memory().available
        c={'label':label,'elapsedSeconds':time.monotonic()-begun,'rssBytes':m.rss,'privateBytes':getattr(m,'private',0),'availableRamBytes':available}
        if torch is not None and torch.xpu.is_available():
            c.update(peakXpuAllocatedBytes=torch.xpu.max_memory_allocated(),peakXpuReservedBytes=torch.xpu.max_memory_reserved())
        with (OUT/'checkpoints.jsonl').open('a') as f:f.write(json.dumps(c)+'\n');f.flush()
        if available<supervisor.RESERVE:raise RuntimeError('AVAILABLE_RAM_BELOW_2_GIB')
        if max(m.rss,c['privateBytes'])>supervisor.CAP:raise RuntimeError(f'WORKER_MEMORY_ABOVE_CAP:{supervisor.CAP}')
    try:
        check('before_torch_import')
        import torch as imported_torch
        torch=imported_torch;torch.set_num_threads(2)
        available=torch.xpu.is_available()
        supervisor.write('runtime.json',{'torchVersion':torch.__version__,'xpuAvailable':available,'deviceName':torch.xpu.get_device_name(0) if available else None,'pythonExecutable':sys.executable})
        if not available:raise RuntimeError('XPU_UNAVAILABLE')
        def telemetry():
            with (OUT/'xpu-timeline.jsonl').open('a') as f:
                while not stop.wait(.1):
                    try:
                        f.write(json.dumps({'elapsedSeconds':time.monotonic()-begun,'peakXpuAllocatedBytes':torch.xpu.max_memory_allocated(),'peakXpuReservedBytes':torch.xpu.max_memory_reserved()})+'\n');f.flush()
                    except Exception:return
        thread=threading.Thread(target=telemetry,daemon=True);thread.start()
        check('after_torch_import')
        if not (OUT/'checkpoint-verification.json').exists():raise RuntimeError('PARENT_VERIFICATION_MISSING')
        encoder=load_cpu_encoder(supervisor.ENCODER,check)
        gc.collect();check('loading_buffers_released_before_gpu_transfer')
        encoder.to('xpu');torch.xpu.synchronize();gc.collect()
        check('after_gpu_transfer')
        from transformers import CLIPImageProcessor
        from PIL import Image
        spec=json.loads((supervisor.ROOT/'data/local-visual-runtime/bounded-plus-v1/comparison-0-request.json').read_text())
        with Image.open(supervisor.ROOT/spec['reference']) as image:
            pixels=CLIPImageProcessor()(images=image.convert('RGB'),return_tensors='pt').pixel_values.to('xpu',torch.float16)
        with torch.inference_mode():
            positive=encoder(pixels,output_hidden_states=True).hidden_states[-2].cpu()
            torch.xpu.synchronize();check('after_positive_encoding')
            negative=encoder(torch.zeros_like(pixels),output_hidden_states=True).hidden_states[-2].cpu()
            torch.xpu.synchronize();check('after_negative_encoding')
        embeddings=torch.cat([negative[None],positive[None]],dim=0).contiguous()
        if list(embeddings.shape)!=[2,1,257,1280] or embeddings.dtype!=torch.float16 or not torch.isfinite(embeddings).all():raise RuntimeError('INVALID_REFERENCE_EMBEDDINGS')
        path=OUT/'reference-embeds.pt';torch.save(embeddings,path)
        # Drop weights before validation to avoid keeping unnecessary residency.
        del encoder,pixels,positive,negative;gc.collect();torch.xpu.empty_cache();check('weights_released_before_embedding_validation')
        retained=torch.load(path,map_location='cpu',weights_only=True)
        if not torch.equal(retained,embeddings) or not torch.isfinite(retained).all():raise RuntimeError('SAVED_EMBEDDING_VALIDATION_FAILED')
        supervisor.write('embedding-validation.json',{'shape':list(retained.shape),'dtype':str(retained.dtype),'finite':True,'savedRoundTripBitwiseEqual':True,
            'order':['negative_zero_pixels','positive_approved_reference'],'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
            'referenceSha256':spec['referenceSha256'],'format':'CLIP penultimate patch features; num_images axis included','approval':'Diagnostic feature artifact only; no generated artwork'})
        check('after_embedding_validation')
        supervisor.write('worker-result.json',{'status':'encoding_completed','elapsedSeconds':time.monotonic()-begun,
            'peakXpuAllocatedBytes':torch.xpu.max_memory_allocated(),'peakXpuReservedBytes':torch.xpu.max_memory_reserved(),'embeddingShape':list(embeddings.shape)})
        return 0
    except Exception as e:
        traceback.print_exc();r={'status':'failed','error':type(e).__name__+': '+str(e),'elapsedSeconds':time.monotonic()-begun}
        if torch is not None:
            try:r.update(peakXpuAllocatedBytes=torch.xpu.max_memory_allocated(),peakXpuReservedBytes=torch.xpu.max_memory_reserved())
            except Exception:pass
        supervisor.write('worker-result.json',r);return 1
    finally:
        stop.set()
        if thread is not None:thread.join(timeout=1)

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--worker',action='store_true');p.add_argument('--run-id',choices=[RUN_ID],default=RUN_ID);a=p.parse_args()
    sys.exit(worker() if a.worker else supervisor.supervise())
