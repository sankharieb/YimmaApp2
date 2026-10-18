"""Measure cached tensor storage and current RAM without importing torch/loading weights."""
import collections, hashlib, json, struct, zipfile
from pathlib import Path
import psutil
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'data/local-visual-runtime/bounded-plus-v1'
base=ROOT/'data/local-visual-runtime/model-cache/xpu-control-probe/sd15-base-5e14c899/models--stable-diffusion-v1-5--stable-diffusion-v1-5/snapshots/5e14c8996e0892d2d78c53436e7f02a57f186a7c'
vision=ROOT/'data/local-visual-runtime/model-cache/identity-6-4j/models--h94--IP-Adapter/snapshots/018e402774aeeddd60609b4ecdb7e298259dc729/models/image_encoder/model.safetensors'
def header(path):
    with path.open('rb') as f:
        n=struct.unpack('<Q',f.read(8))[0]
        h=json.loads(f.read(n))
    tensors=[v for k,v in h.items() if k!='__metadata__']
    params=0; storage=0; types=collections.Counter()
    for t in tensors:
        p=1
        for d in t['shape']:p*=d
        params+=p; size=t['data_offsets'][1]-t['data_offsets'][0]; storage+=size;types[t['dtype']]+=size
    return {'path':str(path.relative_to(ROOT)),'fileBytes':path.stat().st_size,'tensorCount':len(tensors),'parameters':params,'storedTensorBytes':storage,'storedDtypeBytes':dict(types),'fp16ParameterBytesEstimate':params*2,'fp32ParameterBytesEstimate':params*4,'measurement':'File header, not resident-memory measurement'}
weights=[header(vision)]
for folder in ['unet','text_encoder','vae','safety_checker']:
    for p in (base/folder).glob('*.safetensors'):weights.append(header(p))
adapter=OUT/'ip-adapter-plus_sd15.bin'
with zipfile.ZipFile(adapter) as z:
    adapterStorage=sum(i.file_size for i in z.infolist() if '/data/' in i.filename)
digest=hashlib.sha256(adapter.read_bytes()).hexdigest()
mem=psutil.virtual_memory()._asdict()
pythonProcesses=[]
for p in psutil.process_iter(['name','pid','memory_info']):
    try:
        if p.info['name'] and p.info['name'].lower().startswith('python'):
            pythonProcesses.append({'pid':p.info['pid'],'name':p.info['name'],'rssBytes':p.info['memory_info'].rss,'auditProcess':p.pid==psutil.Process().pid})
    except (psutil.AccessDenied,psutil.NoSuchProcess):pass
report={'clientDate':'2026-10-05','memory':mem,'startBudgetBytes':8*1024**3,'shortfallBytes':max(0,8*1024**3-mem['available']),
 'cachedWeights':weights,'adapter':{'fileBytes':adapter.stat().st_size,'storedTensorBytes':adapterStorage,'sha256':digest,'integrityPass':digest=='1cb77fc0613369b66be1531cc452b823a4af7d87ee56956000a69fc39e3817ba'},
 'pythonProcesses':pythonProcesses,
 'findings':[
  'run() uses blocking subprocess.run for each stage. Parent does not import torch or retain an encoder. Each child exits before the next starts.',
  'Reference encoder requested fp16; saved negative/positive patch embeddings contain 2*1*257*1280 fp16 values (1315840 bytes, excluding serialization metadata). They are not retained encoder weights.',
  'UNet uses fp16 and low_cpu_mem_usage=True; adapter CPU source dict is deleted before unet.to(xpu). Cached Diffusers loader uses empty/meta initialization, then converts adapter modules to UNet dtype.',
  'Checkpoint-source tensors and converted/device tensors may overlap transiently during loading. Headers quantify storage but do not measure transient peaks.',
  'Reference outputs request all hidden states although only the penultimate layer is used. Positive and negative penultimate views are retained until serialization. These are activation allocations, not persistent weight duplication.',
  'Denoise keeps previous x/noise/guided variables into evaluation of the following UNet call. Early deletion could shorten activation lifetime, but this cannot fix a failed pre-load memory budget.',
  'CFG evaluates two latent branches together despite one output image. This is activation batch two. Sequential CFG would reduce activation peaks but require a numerical equivalence test and runtime measurement.',
  'The 8 GiB start check also runs before each fresh stage. This is conservative; changing to measured stage-specific requirements requires actual qualified peak measurements first, not a blind threshold reduction.'
 ],
 'proposedAdjustmentsNotApplied':[
  'After a budget-qualified run, measure allocation transitions around load/conversion/to(xpu), verify parameter dtypes, and record process RSS plus XPU allocated/reserved peaks.',
  'Explicitly delete denoise intermediates after each step and copy only needed reference features to CPU before dropping GPU output views; verify output equivalence under the same requests.',
  'Reuse verified reference/text embedding files between the same-seed comparison members to avoid repeating encoder stages. This saves time; stage separation means it does not remove the dominant single-stage weight requirement.'
 ],
 'conclusion':'Available shared system RAM fails the approved budget in the current desktop session. No retained encoder or concurrent model-stage process was identified by code inspection. This does not prove the 16 GiB machine can never run the staged comparison. Exact inference peak is unmeasured.',
 'modelLoads':0,'imageAttempts':0,'runtimeAndModelPeak':'Not measured: prerequisites failed; no model execution', 'thresholdChanged':False}
(OUT/'loading-audit.json').write_text(json.dumps(report,indent=2),encoding='utf8')
lines=['YIMMA BOUNDED CONDITIONING COMPARISON — LOADING AUDIT','No model loaded; no image attempt; unchanged 8 GiB budget.',f"Available bytes: {mem['available']} ({mem['available']/1024**3:.2f} GiB)",f"Budget shortfall: {report['shortfallBytes']/1024**3:.2f} GiB",'\nMEASURED FILE TENSOR STORAGE']
for w in weights:lines.append(f"{w['path']}: stored {w['storedTensorBytes']} bytes; fp16 parameter estimate {w['fp16ParameterBytesEstimate']} bytes")
lines+=['\nCODE FINDINGS']+report['findings']+['\nPROPOSED, NOT APPLIED']+report['proposedAdjustmentsNotApplied']+['\nLIMITATION',report['conclusion']]
(OUT/'loading-audit.txt').write_text('\n\n'.join(lines),encoding='utf8')
print(json.dumps({'availableGiB':round(mem['available']/1024**3,2),'shortfallGiB':round(report['shortfallBytes']/1024**3,2),'weights':[{k:w[k] for k in ['parameters','storedTensorBytes','fp16ParameterBytesEstimate']} for w in weights],'pythonProcesses':pythonProcesses,'adapterIntegrityPass':report['adapter']['integrityPass']}))
