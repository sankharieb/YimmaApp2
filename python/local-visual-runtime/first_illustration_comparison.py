"""Exactly two isolated diagnostic images; reuse validated reference embeddings."""
import argparse,gc,hashlib,json,os,sys,threading,time,traceback
from pathlib import Path
import psutil
import reference_memory_diagnostic as supervisor
from direct_cached_tensor_loader import fill_model

ROOT=supervisor.ROOT; BOUNDED=ROOT/'data/local-visual-runtime/bounded-plus-v1'
PACK=BOUNDED/'first-illustration-comparison-v1'
BASE=ROOT/'data/local-visual-runtime/model-cache/xpu-control-probe/sd15-base-5e14c899/models--stable-diffusion-v1-5--stable-diffusion-v1-5/snapshots/5e14c8996e0892d2d78c53436e7f02a57f186a7c'
SAVED=BOUNDED/'reference-encoding-4gib-cap-v1'
STAGES=['text','off-denoise','off-decode','off-safety','on-denoise','on-decode','on-safety']
POLICIES={'text':(4.5,3,90),'denoise':(6,4.5,180),'decode':(4.5,3,90),'safety':(4.5,3,90)}

def sha(path):
    h=hashlib.sha256()
    with path.open('rb') as f:
        while c:=f.read(1024**2):h.update(c)
    return h.hexdigest()
def write(path,value):path.write_text(json.dumps(value,indent=2),encoding='utf8')

def worker(stage):
    out=PACK/stage
    while not (out/'release-worker').exists():time.sleep(.02)
    supervisor.write('actual-worker.json',{'pid':os.getpid()})
    began=time.monotonic();torch=None;stop=threading.Event();thread=None
    kind=stage.split('-')[-1];prefix=stage.split('-')[0]
    spec=json.loads((PACK/('request-'+('on' if prefix=='on' else 'off')+'.json')).read_text())
    def check(label):
        p=psutil.Process().memory_info();a=psutil.virtual_memory().available
        row={'label':label,'elapsedSeconds':time.monotonic()-began,'rssBytes':p.rss,'privateBytes':getattr(p,'private',0),'availableRamBytes':a}
        if torch is not None and torch.xpu.is_available():row.update(peakXpuAllocatedBytes=torch.xpu.max_memory_allocated(),peakXpuReservedBytes=torch.xpu.max_memory_reserved())
        with (out/'checkpoints.jsonl').open('a') as f:f.write(json.dumps(row)+'\n');f.flush()
        if a<2*1024**3:raise RuntimeError('AVAILABLE_RAM_BELOW_2_GIB')
        if max(p.rss,row['privateBytes'])>supervisor.CAP:raise RuntimeError('WORKER_MEMORY_ABOVE_CAP')
    try:
        check('before_torch_import')
        import torch as imported_torch
        torch=imported_torch;torch.set_num_threads(2)
        if not torch.xpu.is_available():raise RuntimeError('XPU_UNAVAILABLE')
        write(out/'runtime.json',{'torchVersion':torch.__version__,'device':torch.xpu.get_device_name(0),'referenceEncoderLoaded':False})
        def telemetry():
            with (out/'xpu-timeline.jsonl').open('a') as f:
                while not stop.wait(.1):
                    try:f.write(json.dumps({'elapsedSeconds':time.monotonic()-began,'peakXpuAllocatedBytes':torch.xpu.max_memory_allocated(),'peakXpuReservedBytes':torch.xpu.max_memory_reserved()})+'\n');f.flush()
                    except Exception:return
        thread=threading.Thread(target=telemetry,daemon=True);thread.start()
        check('after_torch_import')
        if kind=='text':
            from transformers import CLIPTextModel,CLIPTokenizer
            tokenizer=CLIPTokenizer.from_pretrained(str(BASE/'tokenizer'),local_files_only=True)
            encoder,info=CLIPTextModel.from_pretrained(str(BASE/'text_encoder'),local_files_only=True,dtype=torch.float16,output_loading_info=True)
            write(out/'loading-info.json',info)
            if info.get('missing_keys') or info.get('mismatched_keys') or info.get('error_msgs'):raise RuntimeError('TEXT_WEIGHTS_INCOMPLETE')
            encoder.to('xpu').eval()
            texts=[spec['negativePrompt'],spec['prompt']]
            full=tokenizer(texts,truncation=False).input_ids
            tokens=tokenizer(texts,padding='max_length',max_length=tokenizer.model_max_length,truncation=True,return_tensors='pt')
            write(out/'effective-prompt.json',{'inputTokenCounts':[len(t) for t in full],'maxTokens':tokenizer.model_max_length,'effectiveTexts':tokenizer.batch_decode(tokens.input_ids),'promptSha256':hashlib.sha256(spec['prompt'].encode()).hexdigest()})
            check('before_text_forward')
            with torch.inference_mode():embeddings=encoder(tokens.input_ids.to('xpu'))[0].cpu()
            if list(embeddings.shape)!=[2,77,768] or not torch.isfinite(embeddings).all():raise RuntimeError('INVALID_TEXT_EMBEDDINGS')
            torch.save(embeddings,out/'text-embeds.pt')
        elif kind=='denoise':
            from diffusers import UNet2DConditionModel,DDIMScheduler
            with torch.device('meta'):unet=UNet2DConditionModel.from_config(json.loads((BASE/'unet/config.json').read_text()))
            unet,loading=fill_model(unet,BASE/'unet/diffusion_pytorch_model.safetensors','xpu',check)
            write(out/'loading-path.json',loading);check('base_unet_loaded_directly_on_xpu')
            weights=torch.load(BOUNDED/'ip-adapter-plus_sd15.bin',map_location='cpu',weights_only=True)
            unet._load_ip_adapter_weights(weights,low_cpu_mem_usage=True)
            del weights;gc.collect();check('adapter_loaded_buffers_released')
            processors=[p for p in unet.attn_processors.values() if hasattr(p,'scale')]
            if not processors:raise RuntimeError('ADAPTER_PROCESSORS_MISSING')
            for processor in processors:processor.scale=[spec['scale']]
            scheduler=DDIMScheduler.from_pretrained(str(BASE/'scheduler'),local_files_only=True)
            scheduler.set_timesteps(spec['steps'],device='xpu')
            text=torch.load(PACK/'text/text-embeds.pt',map_location='cpu',weights_only=True).to('xpu')
            image=torch.load(SAVED/'reference-embeds.pt',map_location='cpu',weights_only=True).to('xpu')
            if list(image.shape)!=[2,1,257,1280] or not torch.isfinite(image).all():raise RuntimeError('INVALID_SAVED_REFERENCE')
            g=torch.Generator(device='cpu').manual_seed(spec['seed'])
            latents=torch.randn((1,unet.config.in_channels,spec['height']//8,spec['width']//8),generator=g,dtype=torch.float16).to('xpu')*scheduler.init_noise_sigma
            write(out/'adapter-wiring.json',{'processorCount':len(processors),'actualScales':[p.scale for p in processors],'imageEmbeddingShape':list(image.shape),'initialLatentsSha256':hashlib.sha256(latents.cpu().numpy().tobytes()).hexdigest(),'referenceEncoderLoaded':False})
            with torch.inference_mode():
                for i,timestep in enumerate(scheduler.timesteps):
                    check('before_step_'+str(i))
                    x=scheduler.scale_model_input(torch.cat([latents]*2),timestep)
                    noise=unet(x,timestep,encoder_hidden_states=text,added_cond_kwargs={'image_embeds':[image]}).sample
                    a,b=noise.chunk(2);guided=a+spec['guidance']*(b-a)
                    latents=scheduler.step(guided,timestep,latents,eta=0).prev_sample
                    torch.xpu.synchronize();del x,noise,a,b,guided
                    if not torch.isfinite(latents).all():raise RuntimeError('NONFINITE_DENOISING_LATENTS')
            torch.save(latents.cpu(),out/'latents.pt')
        elif kind=='decode':
            from diffusers import AutoencoderKL
            import numpy as np
            vae=AutoencoderKL.from_pretrained(str(BASE/'vae'),local_files_only=True,use_safetensors=True,torch_dtype=torch.float32,low_cpu_mem_usage=True).to('xpu').eval()
            vae.enable_slicing()
            latents=torch.load(PACK/(prefix+'-denoise')/'latents.pt',map_location='cpu',weights_only=True).to('xpu',torch.float32)
            check('before_decode')
            with torch.inference_mode():pixels=vae.decode(latents/vae.config.scaling_factor).sample
            if not torch.isfinite(pixels).all():raise RuntimeError('NONFINITE_DECODED_PIXELS')
            np.save(out/'decoded.npy',(pixels/2+.5).clamp(0,1).cpu().permute(0,2,3,1).numpy())
        elif kind=='safety':
            import numpy as np
            from PIL import Image
            from transformers import CLIPImageProcessor
            from diffusers.pipelines.stable_diffusion.safety_checker import StableDiffusionSafetyChecker
            checker,info=StableDiffusionSafetyChecker.from_pretrained(str(BASE/'safety_checker'),local_files_only=True,dtype=torch.float16,output_loading_info=True)
            write(out/'loading-info.json',info)
            if info.get('missing_keys') or info.get('mismatched_keys') or info.get('error_msgs'):raise RuntimeError('SAFETY_WEIGHTS_INCOMPLETE')
            checker.to('xpu').eval()
            decoded=np.load(PACK/(prefix+'-decode')/'decoded.npy')
            image=Image.fromarray((decoded[0]*255).round().astype('uint8'))
            processor=CLIPImageProcessor.from_pretrained(str(BASE/'feature_extractor'),local_files_only=True)
            pixels=processor(images=image,return_tensors='pt').pixel_values.to('xpu',torch.float16)
            check('before_safety_forward')
            with torch.inference_mode():checked,flagged=checker(clip_input=pixels,images=decoded)
            write(out/'safety.json',{'executed':True,'flagged':bool(flagged[0])})
            if flagged[0]:raise RuntimeError('SAFETY_FLAGGED_STOP_NO_RETRY')
            Image.fromarray((checked[0]*255).round().astype('uint8')).save(out/'candidate.png')
        torch.xpu.synchronize();check('completed')
        write(out/'worker-result.json',{'status':'stage_completed','elapsedSeconds':time.monotonic()-began,'peakXpuAllocatedBytes':torch.xpu.max_memory_allocated(),'peakXpuReservedBytes':torch.xpu.max_memory_reserved(),'stage':stage})
        return 0
    except Exception as e:
        traceback.print_exc();r={'status':'failed','error':type(e).__name__+': '+str(e),'elapsedSeconds':time.monotonic()-began}
        if torch is not None:
            try:r.update(peakXpuAllocatedBytes=torch.xpu.max_memory_allocated(),peakXpuReservedBytes=torch.xpu.max_memory_reserved())
            except Exception:pass
        write(out/'worker-result.json',r);return 1
    finally:
        stop.set()
        if thread is not None:thread.join(timeout=1)

def stage_setup(stage):
    kind=stage.split('-')[-1];start,cap,timeout=POLICIES[kind]
    supervisor.OUT=PACK/stage;supervisor.WORKER_ENTRY=__file__;supervisor.PRE_LAUNCH_CHECK=None
    supervisor.START=int(start*1024**3);supervisor.CAP=int(cap*1024**3);supervisor.TIMEOUT=timeout
    supervisor.CAPTURE_JOB_NOTIFICATIONS=True;supervisor.SUCCESS_STATUS='stage_completed';supervisor.CLIENT_DATE='2026-10-06'
    supervisor.RESULT_FIELDS={'denoising':kind=='denoise','diagnosticStage':stage,'referenceEncoderLoaded':False}

def prepare():
    PACK.mkdir(exist_ok=False)
    off=json.loads((BOUNDED/'comparison-0-request.json').read_text());on=json.loads((BOUNDED/'comparison-065-request.json').read_text())
    if {k:v for k,v in off.items() if k not in ['id','scale']}!={k:v for k,v in on.items() if k not in ['id','scale']}:raise RuntimeError('COMPARISON_REQUESTS_NOT_MATCHED')
    validation=json.loads((SAVED/'embedding-validation.json').read_text())
    if sha(SAVED/'reference-embeds.pt')!=validation['sha256']:raise RuntimeError('SAVED_EMBEDDING_HASH_MISMATCH')
    if sha(BOUNDED/'ip-adapter-plus_sd15.bin')!='1cb77fc0613369b66be1531cc452b823a4af7d87ee56956000a69fc39e3817ba':raise RuntimeError('ADAPTER_HASH_MISMATCH')
    if sha(ROOT/off['reference'])!=off['referenceSha256']:raise RuntimeError('REFERENCE_HASH_MISMATCH')
    write(PACK/'request-off.json',off);write(PACK/'request-on.json',on)
    cached={}
    for component in ['unet','text_encoder','vae','safety_checker']:
        path=next((BASE/component).glob('*.safetensors'))
        cached[component]={'path':str(path.relative_to(ROOT)),'bytes':path.stat().st_size,'sha256':sha(path)}
    write(PACK/'cached-model-fingerprints.json',cached)
    baseline=2614960128-(632076800*2+257*8)
    unet=1719041928;adapter=158011392*2;activations=int(.5*1024**3);cache=int(.2*1024**3)
    total=baseline+unet+adapter+activations+cache
    write(PACK/'memory-budget.json',{'stagePoliciesGiBAndSeconds':POLICIES,'freeRamAbortFloorBytes':2*1024**3,
        'denoiseCalculationBytes':{'measuredImportRuntimeBaselineEstimate':baseline,'directXpuUnetWeights':unet,'conservativeAdapterSourceAndTarget':adapter,'estimatedCfgActivationsAndWorkspace':activations,'allocatorDriverSlackEstimate':cache,'estimatedTotal':total},
        'denoiseCommitCapBytes':int(4.5*1024**3),'denoiseStartRamBytes':6*1024**3,
        'loadingPath':'Meta UNet filled directly on XPU by <=1 MiB source reads, not full CPU weights plus GPU copy or fp32 mmap. Only adapter CPU dictionary remains temporarily; deleted before sampling.',
        'uncertainty':'Baseline reused from measured transformer import, not a measured Diffusers peak. Activations/driver slack are estimates; limits can abort. Commit/RSS/XPU counters overlap and must not be added as independent usage.',
        'timeout':'Text/decode/safety 90 seconds each, denoise 180 seconds; 360-second per-image wall budget. No retry.',
        'savedEmbeddingSha256':validation['sha256'],'maximumGenerationAttempts':2,'imageEncoderLoads':0,'approvals':'Neither output approved; no archive binding'})
    write(PACK/'attempt-ledger.json',{'images':[],'stopped':False,'maximumAttempts':2})

def run(resume_preflight=False):
    if not resume_preflight:prepare()
    ledger_path=PACK/'attempt-ledger.json';ledger=json.loads(ledger_path.read_text())
    if resume_preflight:
        # Explicit human-authorized recovery of a zero-worker RAM preflight,
        # never a retry of a model/image attempt.
        if ledger['images'] or not ledger['stopped'] or not ledger.get('error','').startswith('DENOISE_START_MEMORY_BLOCKED') or any((PACK/s).exists() for s in STAGES):
            raise RuntimeError('RECOVERY_ONLY_ALLOWED_FOR_ZERO_WORKER_MEMORY_PREFLIGHT')
    # One launch gate, immediately before validation/model work. Subsequent
    # supervisor measurements enforce the existing execution safeguards.
    available=psutil.virtual_memory().available
    write(PACK/'launch-preflight.json',{'availableBytes':available,'requiredBytes':6*1024**3,
        'shortfallBytes':max(0,6*1024**3-available),'passes':available>=6*1024**3,
        'checkedAtUnixSeconds':time.time(),'generationAttemptsBeforeLaunch':len(ledger['images'])})
    if available<6*1024**3:
        ledger.update(stopped=True,error=f'DENOISE_START_MEMORY_BLOCKED: available={available}, required={6*1024**3}')
        write(ledger_path,ledger);print(json.dumps(ledger));return 1
    if resume_preflight:
        for prefix,source in [('off','comparison-0-request.json'),('on','comparison-065-request.json')]:
            if json.loads((PACK/('request-'+prefix+'.json')).read_text())!=json.loads((BOUNDED/source).read_text()):raise RuntimeError('PREPARED_REQUEST_CHANGED')
        validation=json.loads((SAVED/'embedding-validation.json').read_text())
        if sha(SAVED/'reference-embeds.pt')!=validation['sha256']:raise RuntimeError('SAVED_EMBEDDING_CHANGED')
        if sha(BOUNDED/'ip-adapter-plus_sd15.bin')!='1cb77fc0613369b66be1531cc452b823a4af7d87ee56956000a69fc39e3817ba':raise RuntimeError('ADAPTER_CHANGED')
        for item in json.loads((PACK/'cached-model-fingerprints.json').read_text()).values():
            if sha(ROOT/item['path'])!=item['sha256']:raise RuntimeError('CACHED_MODEL_CHANGED')
        ledger.setdefault('preflightHistory',[]).append({'error':ledger['error'],'modelWorkersLaunched':0})
        ledger.update(stopped=False);ledger.pop('error',None);write(ledger_path,ledger)
    stage_setup('text')
    if supervisor.supervise()!=0:
        ledger.update(stopped=True,error='TEXT_STAGE_FAILED');write(ledger_path,ledger);return 1
    for prefix in ['off','on']:
        started=time.monotonic();attempt={'id':prefix,'status':'started','generationAttempted':False};ledger['images'].append(attempt);write(ledger_path,ledger)
        for kind in ['denoise','decode','safety']:
            if time.monotonic()-started>=360:
                attempt.update(status='failed',error='PER_IMAGE_360_SECOND_LIMIT');ledger['stopped']=True;break
            stage=prefix+'-'+kind;stage_setup(stage)
            supervisor.TIMEOUT=min(supervisor.TIMEOUT,max(1,int(360-(time.monotonic()-started))))
            if kind=='denoise':attempt['generationAttempted']=True
            write(ledger_path,ledger)
            if supervisor.supervise()!=0:
                attempt.update(status='failed',error=json.loads((PACK/stage/'result.json').read_text())['abortReason']);ledger['stopped']=True;break
        attempt['elapsedSeconds']=time.monotonic()-started
        if ledger['stopped']:write(ledger_path,ledger);print(json.dumps(ledger,indent=2));return 1
        attempt.update(status='unapproved_diagnostic',imageSha256=sha(PACK/(prefix+'-safety')/'candidate.png'));write(ledger_path,ledger)
    a=json.loads((PACK/'off-denoise/adapter-wiring.json').read_text());b=json.loads((PACK/'on-denoise/adapter-wiring.json').read_text())
    if a['initialLatentsSha256']!=b['initialLatentsSha256']:raise RuntimeError('PAIRED_INITIAL_LATENTS_MISMATCH')
    print(json.dumps(ledger,indent=2));return 0

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--worker',action='store_true');p.add_argument('--run-id',choices=STAGES);p.add_argument('--resume-preflight',action='store_true');a=p.parse_args()
    if a.worker:
        stage_setup(a.run_id);sys.exit(worker(a.run_id))
    sys.exit(run(a.resume_preflight))
