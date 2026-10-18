"""One loading-only test: bounded direct reads, no mmap/full state dictionary."""
import argparse, hashlib, json, os, struct, sys, time, traceback
from pathlib import Path
import reference_memory_diagnostic as supervisor
import psutil

RUN_ID='encoder-loading-diagnostic-v1'
supervisor.OUT=supervisor.OUT.parent/RUN_ID
supervisor.WORKER_ENTRY=__file__
supervisor.SUCCESS_STATUS='loading_completed'
OUT=supervisor.OUT
CHUNK=1024*1024

def worker():
    while not (OUT/'release-worker').exists():time.sleep(.02)
    supervisor.write('actual-worker.json',{'pid':os.getpid()})
    begun=time.monotonic();torch=None
    def check(label):
        m=psutil.Process().memory_info(); available=psutil.virtual_memory().available
        c={'label':label,'elapsedSeconds':time.monotonic()-begun,'rssBytes':m.rss,'privateBytes':getattr(m,'private',0),'availableRamBytes':available}
        if torch is not None and torch.xpu.is_available():
            c.update(peakXpuAllocatedBytes=torch.xpu.max_memory_allocated(),peakXpuReservedBytes=torch.xpu.max_memory_reserved())
        with (OUT/'checkpoints.jsonl').open('a') as f:f.write(json.dumps(c)+'\n');f.flush()
        if available<supervisor.RESERVE:raise RuntimeError('AVAILABLE_RAM_BELOW_2_GIB')
        if max(m.rss,c['privateBytes'])>supervisor.CAP:raise RuntimeError('WORKER_MEMORY_ABOVE_2_5_GIB')
        if time.monotonic()-begun>=120:raise RuntimeError('TIMEOUT_120_SECONDS')
    try:
        check('before_torch_import')
        import torch as imported_torch
        torch=imported_torch;torch.set_num_threads(2)
        available=torch.xpu.is_available()
        supervisor.write('runtime.json',{'torchVersion':torch.__version__,'xpuAvailable':available,'pythonExecutable':sys.executable,
            'deviceName':torch.xpu.get_device_name(0) if available else None,'test':'CPU loading only; no XPU tensor allocation'})
        if not available:raise RuntimeError('XPU_UNAVAILABLE')
        check('after_torch_import')
        from transformers import CLIPVisionConfig,CLIPVisionModelWithProjection
        checkpoint=supervisor.ENCODER/'model.safetensors'
        with checkpoint.open('rb') as f:
            length=struct.unpack('<Q',f.read(8))[0]
            if length>8*1024*1024:raise RuntimeError('HEADER_TOO_LARGE')
            header=json.loads(f.read(length));base=8+length
        entries={k:v for k,v in header.items() if k!='__metadata__'}
        if any(t['dtype'] not in ['F32','I64'] for t in entries.values()):raise RuntimeError('UNEXPECTED_CHECKPOINT_DTYPE')
        config=CLIPVisionConfig.from_json_file(str(supervisor.ENCODER/'config.json'))
        check('before_meta_model')
        with torch.device('meta'):model=CLIPVisionModelWithProjection(config)
        shapes={k:tuple(v.shape) for k,v in model.state_dict().items()}
        # Older CLIP checkpoints persist position_ids; the installed model
        # marks that same buffer nonpersistent. Load and verify it explicitly.
        shapes.update({k:tuple(v.shape) for k,v in model.named_buffers() if k in entries})
        if set(shapes)!=set(entries):raise RuntimeError('CHECKPOINT_MODEL_KEYS_MISMATCH')
        for name,t in entries.items():
            if shapes[name]!=tuple(t['shape']):raise RuntimeError('SHAPE_MISMATCH: '+name)
            count=1
            for d in t['shape']:count*=d
            if t['data_offsets'][1]-t['data_offsets'][0]!=count*(4 if t['dtype']=='F32' else 8):raise RuntimeError('INVALID_TENSOR_RANGE: '+name)
        check('before_streamed_load')
        records=[];source_hash=hashlib.sha256();elements=0
        with checkpoint.open('rb',buffering=0) as f:
            for index,(name,t) in enumerate(entries.items()):
                source_dtype=torch.float32 if t['dtype']=='F32' else torch.int64
                target_dtype=torch.float16 if t['dtype']=='F32' else torch.int64
                dest=torch.empty(t['shape'],dtype=target_dtype,device='cpu');flat=dest.reshape(-1)
                start,end=t['data_offsets'];f.seek(base+start);remaining=end-start;offset=0;h=hashlib.sha256()
                while remaining:
                    raw=bytearray(f.read(min(CHUNK,remaining)))
                    if not raw:raise RuntimeError('TRUNCATED_CHECKPOINT')
                    source_hash.update(raw)
                    converted=torch.frombuffer(raw,dtype=source_dtype).to(target_dtype)
                    flat[offset:offset+converted.numel()].copy_(converted)
                    h.update(converted.numpy().tobytes())
                    offset+=converted.numel();remaining-=len(raw)
                    del raw,converted
                parent=model
                pieces=name.split('.')
                for part in pieces[:-1]:parent=getattr(parent,part)
                if pieces[-1] in parent._parameters:setattr(parent,pieces[-1],torch.nn.Parameter(dest,requires_grad=False))
                else:setattr(parent,pieces[-1],dest)
                records.append({'name':name,'shape':t['shape'],'loadedSha256':h.hexdigest(),'elements':flat.numel(),'loadedDtype':str(target_dtype)})
                elements+=flat.numel();del flat,dest
                if index%32==0:check('loaded_tensor_'+str(index))
        # Nonpersistent position IDs are config-derived, not checkpoint weights.
        for name,b in list(model.named_buffers()):
            if b.is_meta:
                if not name.endswith('position_ids'):raise RuntimeError('UNHANDLED_META_BUFFER: '+name)
                parent=model;pieces=name.split('.')
                for part in pieces[:-1]:parent=getattr(parent,part)
                setattr(parent,pieces[-1],torch.arange(b.numel(),dtype=torch.int64).reshape(b.shape))
        check('after_streamed_load')
        # Independent second disk pass; compare each loaded tensor to fresh fp16
        # conversion of checkpoint bytes, not merely to its loading-time digest.
        loaded=model.state_dict();loaded.update(dict(model.named_buffers()));verified=0
        with checkpoint.open('rb',buffering=0) as f:
            for index,r in enumerate(records):
                t=entries[r['name']];start,end=t['data_offsets'];f.seek(base+start)
                flat=loaded[r['name']].reshape(-1);remaining=end-start;offset=0;hs=hashlib.sha256();hd=hashlib.sha256()
                source_dtype=torch.float32 if t['dtype']=='F32' else torch.int64
                target_dtype=torch.float16 if t['dtype']=='F32' else torch.int64
                if flat.is_meta or flat.dtype!=target_dtype:raise RuntimeError('INVALID_LOADED_PARAMETER: '+r['name'])
                while remaining:
                    raw=bytearray(f.read(min(CHUNK,remaining)))
                    if not raw:raise RuntimeError('TRUNCATED_VERIFICATION_READ')
                    expected=torch.frombuffer(raw,dtype=source_dtype).to(target_dtype)
                    actual=flat[offset:offset+expected.numel()]
                    hs.update(expected.numpy().tobytes());hd.update(actual.numpy().tobytes())
                    offset+=expected.numel();remaining-=len(raw);del raw,expected,actual
                if hs.hexdigest()!=hd.hexdigest() or hs.hexdigest()!=r['loadedSha256']:raise RuntimeError('WEIGHT_VERIFICATION_FAILED: '+r['name'])
                verified+=1;del flat
                if index%32==0:check('verified_tensor_'+str(index))
        if any(p.is_meta for p in model.parameters()):raise RuntimeError('UNLOADED_META_PARAMETER')
        check('after_full_weight_verification')
        supervisor.write('weight-verification.json',{'allKeysAndShapesMatch':True,'allTensorsBitwiseMatchCheckpointRoundedToFp16':True,
            'tensorCount':verified,'tensorElements':elements,'checkpointTensorPayloadSha256InHeaderOrder':source_hash.hexdigest(),
            'sourceFileBytes':checkpoint.stat().st_size,'sourceDtypes':['float32','int64'],'loadedDtypes':['float16','int64'],'maxSourceReadBytes':CHUNK,
            'records':records,'positionIds':'Existing int64 checkpoint buffer loaded and verified, despite installed model marking it nonpersistent'})
        supervisor.write('worker-result.json',{'status':'loading_completed','elapsedSeconds':time.monotonic()-begun,'verifiedTensors':verified,
            'verifiedParameterElements':elements,'peakXpuAllocatedBytes':torch.xpu.max_memory_allocated(),'peakXpuReservedBytes':torch.xpu.max_memory_reserved(),
            'encoding':False,'deviceTransfer':False})
        return 0
    except Exception as e:
        traceback.print_exc()
        result={'status':'failed','error':type(e).__name__+': '+str(e),'elapsedSeconds':time.monotonic()-begun}
        if torch is not None:
            try:result.update(peakXpuAllocatedBytes=torch.xpu.max_memory_allocated(),peakXpuReservedBytes=torch.xpu.max_memory_reserved())
            except Exception:pass
        supervisor.write('worker-result.json',result);return 1

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--worker',action='store_true');p.add_argument('--run-id',choices=[RUN_ID],default=RUN_ID);args=p.parse_args()
    sys.exit(worker() if args.worker else supervisor.supervise())
