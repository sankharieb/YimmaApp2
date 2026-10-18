"""Isolated six-attempt trial. Each model stage runs in a fresh offline process.

Not registered with the app and never binds or approves a generated picture.
The pinned runtime's UNet adapter loader is used explicitly and version recorded.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import threading
import time
import psutil

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'data/local-visual-runtime/bounded-plus-v1'
BASE = ROOT / 'data/local-visual-runtime/model-cache/xpu-control-probe/sd15-base-5e14c899/models--stable-diffusion-v1-5--stable-diffusion-v1-5/snapshots/5e14c8996e0892d2d78c53436e7f02a57f186a7c'
ENCODER = ROOT / 'data/local-visual-runtime/model-cache/identity-6-4j/models--h94--IP-Adapter/snapshots/018e402774aeeddd60609b4ecdb7e298259dc729/models/image_encoder'
WEIGHT = OUT / 'ip-adapter-plus_sd15.bin'
EXPECTED = '1cb77fc0613369b66be1531cc452b823a4af7d87ee56956000a69fc39e3817ba'
START_RAM, RESERVE = 8 * 1024**3, 1024**3
for key in ['HF_HUB_OFFLINE', 'TRANSFORMERS_OFFLINE', 'DIFFUSERS_OFFLINE']:
    os.environ[key] = '1'


def digest(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        while chunk := f.read(1024**2):
            h.update(chunk)
    return h.hexdigest()


def write(path, value):
    path.write_text(json.dumps(value, indent=2), encoding='utf8')


def guard(start=False):
    available = psutil.virtual_memory().available
    required = START_RAM if start else RESERVE
    if available < required:
        raise RuntimeError(f'MEMORY_START_BLOCKED: available={available}, required={required}' if start else f'MEMORY_RESERVE_FAILED: available={available}, required={required}')
    return available


def stage(spec, name, folder):
    # Guard before torch import or loading any model. No startup inference.
    guard(start=True)
    import torch
    if not torch.xpu.is_available():
        raise RuntimeError('XPU_NOT_AVAILABLE')
    device = 'xpu'
    if name == 'reference':
        from transformers import CLIPVisionModelWithProjection, CLIPImageProcessor
        from PIL import Image
        encoder = CLIPVisionModelWithProjection.from_pretrained(str(ENCODER), local_files_only=True, dtype=torch.float16).to(device).eval()
        pixels = CLIPImageProcessor()(images=Image.open(ROOT / spec['reference']).convert('RGB'), return_tensors='pt').pixel_values.to(device, torch.float16)
        guard()
        with torch.inference_mode():
            positive = encoder(pixels, output_hidden_states=True).hidden_states[-2]
            negative = encoder(torch.zeros_like(pixels), output_hidden_states=True).hidden_states[-2]
        # Plus uses patch hidden states and a num_images dimension, not global CLIP embeddings.
        embeddings = torch.cat([negative[None], positive[None]], dim=0).cpu()
        torch.save(embeddings, folder / 'reference-embeds.pt')
    elif name == 'text':
        from transformers import CLIPTextModel, CLIPTokenizer
        tokenizer = CLIPTokenizer.from_pretrained(str(BASE / 'tokenizer'), local_files_only=True)
        encoder = CLIPTextModel.from_pretrained(str(BASE / 'text_encoder'), local_files_only=True, dtype=torch.float16).to(device).eval()
        tokens = tokenizer([spec['negativePrompt'], spec['prompt']], padding='max_length', max_length=tokenizer.model_max_length, truncation=True, return_tensors='pt')
        guard()
        with torch.inference_mode():
            embeddings = encoder(tokens.input_ids.to(device))[0].cpu()
        torch.save(embeddings, folder / 'text-embeds.pt')
    elif name == 'denoise':
        from diffusers import UNet2DConditionModel, DDIMScheduler
        unet = UNet2DConditionModel.from_pretrained(str(BASE / 'unet'), local_files_only=True, use_safetensors=True, torch_dtype=torch.float16, low_cpu_mem_usage=True).eval()
        weights = torch.load(WEIGHT, map_location='cpu', weights_only=True)
        unet._load_ip_adapter_weights(weights, low_cpu_mem_usage=True)
        del weights
        processors = [p for p in unet.attn_processors.values() if hasattr(p, 'scale')]
        if not processors:
            raise RuntimeError('ADAPTER_ATTENTION_PROCESSORS_MISSING')
        for processor in processors:
            processor.scale = [spec['scale']]
        unet.to(device)
        scheduler = DDIMScheduler.from_pretrained(str(BASE / 'scheduler'), local_files_only=True)
        scheduler.set_timesteps(spec['steps'], device=device)
        text = torch.load(folder / 'text-embeds.pt', weights_only=True).to(device)
        image = torch.load(folder / 'reference-embeds.pt', weights_only=True).to(device)
        generator = torch.Generator(device='cpu').manual_seed(spec['seed'])
        latents = torch.randn((1, unet.config.in_channels, spec['height']//8, spec['width']//8), generator=generator, dtype=torch.float16).to(device) * scheduler.init_noise_sigma
        write(folder / 'adapter-wiring.json', dict(processors=len(processors), actualScales=[p.scale for p in processors], imageEmbeddingShape=list(image.shape), textEmbeddingShape=list(text.shape), initialLatentsSha256=hashlib.sha256(latents.cpu().numpy().tobytes()).hexdigest()))
        with torch.inference_mode():
            for timestep in scheduler.timesteps:
                guard()
                x = scheduler.scale_model_input(torch.cat([latents]*2), timestep)
                noise = unet(x, timestep, encoder_hidden_states=text, added_cond_kwargs={'image_embeds':[image]}).sample
                unconditional, conditional = noise.chunk(2)
                guided = unconditional + spec['guidance'] * (conditional-unconditional)
                latents = scheduler.step(guided, timestep, latents, eta=0).prev_sample
                torch.xpu.synchronize()
        torch.save(latents.cpu(), folder / 'latents.pt')
    elif name == 'decode':
        from diffusers import AutoencoderKL
        import numpy as np
        vae = AutoencoderKL.from_pretrained(str(BASE / 'vae'), local_files_only=True, use_safetensors=True, torch_dtype=torch.float32).to(device).eval()
        vae.enable_slicing()
        latents = torch.load(folder / 'latents.pt', weights_only=True).to(device, torch.float32)
        guard()
        with torch.inference_mode():
            pixels = vae.decode(latents / vae.config.scaling_factor).sample
        np.save(folder / 'decoded.npy', (pixels/2+0.5).clamp(0,1).cpu().permute(0,2,3,1).numpy())
    elif name == 'safety':
        import numpy as np
        from PIL import Image
        from transformers import CLIPImageProcessor
        from diffusers.pipelines.stable_diffusion.safety_checker import StableDiffusionSafetyChecker
        checker = StableDiffusionSafetyChecker.from_pretrained(str(BASE / 'safety_checker'), local_files_only=True, dtype=torch.float16).to(device).eval()
        decoded = np.load(folder / 'decoded.npy')
        image = Image.fromarray((decoded[0]*255).round().astype('uint8'))
        processor = CLIPImageProcessor.from_pretrained(str(BASE / 'feature_extractor'), local_files_only=True)
        pixels = processor(images=image, return_tensors='pt').pixel_values.to(device, torch.float16)
        guard()
        with torch.inference_mode():
            checked, flagged = checker(clip_input=pixels, images=decoded)
        write(folder / 'safety.json', {'executed':True,'flagged':bool(flagged[0])})
        Image.fromarray((checked[0]*255).round().astype('uint8')).save(folder / 'candidate.png')
        if flagged[0]:
            raise RuntimeError('SAFETY_FLAGGED_STOP_NO_RETRY')
    else:
        raise RuntimeError('UNKNOWN_STAGE')
    torch.xpu.synchronize()
    guard()


def worker(spec, name, folder):
    started = time.monotonic()
    result = {'stage':name,'status':'failed','runtimeSeconds':0,'peakRssBytes':0,'minimumAvailableRamBytes':psutil.virtual_memory().available,'peakXpuAllocatedBytes':0,'peakXpuReservedBytes':0,'offline':True}
    done = threading.Event()
    def sample():
        process = psutil.Process()
        while not done.wait(0.1):
            result['peakRssBytes'] = max(result['peakRssBytes'], process.memory_info().rss)
            result['minimumAvailableRamBytes'] = min(result['minimumAvailableRamBytes'], psutil.virtual_memory().available)
    monitor = threading.Thread(target=sample, daemon=True)
    monitor.start()
    try:
        stage(spec,name,folder)
        result['status'] = 'completed'
    except Exception as error:
        result['error'] = str(error)
    finally:
        if 'torch' in sys.modules:
            torch = sys.modules['torch']
            if torch.xpu.is_available():
                result['peakXpuAllocatedBytes'] = torch.xpu.max_memory_allocated()
                result['peakXpuReservedBytes'] = torch.xpu.max_memory_reserved()
        done.set(); monitor.join()
        result['runtimeSeconds'] = round(time.monotonic()-started,3)
        write(folder / (name+'-result.json'), result)
        print(json.dumps(result))
    return 0 if result['status']=='completed' else 1


def run(spec):
    OUT.mkdir(parents=True,exist_ok=True)
    ledger_path = OUT / 'attempt-ledger.json'
    ledger = json.loads(ledger_path.read_text()) if ledger_path.exists() else {'attempts':[],'stopped':False}
    if ledger['stopped'] or any(a['id']==spec['id'] for a in ledger['attempts']):
        raise RuntimeError('TRIAL_STOPPED_OR_ATTEMPT_ALREADY_USED: no automatic retry')
    if len(ledger['attempts'])>=6:
        raise RuntimeError('SIX_ATTEMPT_CAP_REACHED')
    folder = OUT / spec['id']; folder.mkdir(exist_ok=False)
    started = time.monotonic(); attempt = {'id':spec['id'],'status':'preflight','generationAttempted':False}
    ledger['attempts'].append(attempt); write(ledger_path,ledger)
    try:
        guard(start=True)
        if not WEIGHT.exists() or digest(WEIGHT)!=EXPECTED:
            raise RuntimeError('AUTHORIZED_PLUS_WEIGHT_MISSING_OR_HASH_MISMATCH')
        if digest(ROOT/spec['reference'])!=spec['referenceSha256']:
            raise RuntimeError('APPROVED_REFERENCE_HASH_MISMATCH')
        if spec['id'] not in ['comparison-0','comparison-065']:
            assessment = json.loads((OUT/'comparison-assessment.json').read_text())
            if not assessment.get('conditioningVisiblyImprovesIdentityAndStyle'):
                raise RuntimeError('COMPARISON_NOT_PASSED: no remaining attempts')
        if spec['id']=='comparison-065' and not (OUT/'comparison-0/candidate.png').exists():
            raise RuntimeError('CONTROL_NOT_COMPLETED')
        write(folder / 'request.json',spec)
        for name in ['reference','text','denoise','decode','safety']:
            if name=='denoise':
                attempt['generationAttempted']=True; write(ledger_path,ledger)
            remaining = 600-(time.monotonic()-started)
            if remaining<=0:
                raise RuntimeError('TEN_MINUTE_OUTPUT_LIMIT')
            subprocess.run([sys.executable,__file__,'--request',str(folder/'request.json'),'--stage',name],check=True,timeout=remaining)
        attempt.update(status='candidate_unapproved',sha256=digest(folder/'candidate.png'))
    except Exception as error:
        attempt.update(status='blocked_or_failed_stop',error=str(error))
        ledger['stopped']=True
    attempt['runtimeSeconds']=round(time.monotonic()-started,3)
    write(ledger_path,ledger);print(json.dumps(ledger,indent=2))
    return 0 if attempt['status']=='candidate_unapproved' else 1


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--request',required=True);parser.add_argument('--stage',choices=['reference','text','denoise','decode','safety'])
    args=parser.parse_args();spec=json.loads(Path(args.request).read_text(encoding='utf8'));folder=Path(args.request).parent
    sys.exit(worker(spec,args.stage,folder) if args.stage else run(spec))
