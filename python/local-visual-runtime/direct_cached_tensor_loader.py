"""Stream an existing safetensors checkpoint directly into a meta model on XPU."""
import json,struct

def fill_model(model,path,device,check):
    import torch
    with path.open('rb') as f:
        n=struct.unpack('<Q',f.read(8))[0]
        if n>8*1024**2:raise RuntimeError('HEADER_TOO_LARGE')
        entries={k:v for k,v in json.loads(f.read(n)).items() if k!='__metadata__'}
    shapes={k:tuple(v.shape) for k,v in model.state_dict().items()}
    shapes.update({k:tuple(v.shape) for k,v in model.named_buffers() if k in entries})
    if set(shapes)!=set(entries):raise RuntimeError('CHECKPOINT_MODEL_KEYS_MISMATCH')
    count=0
    with path.open('rb',buffering=0) as f:
        for index,(name,t) in enumerate(entries.items()):
            if tuple(t['shape'])!=shapes[name] or t['dtype'] not in ['F32','F16','I64']:raise RuntimeError('INVALID_CHECKPOINT_TENSOR: '+name)
            source={'F32':torch.float32,'F16':torch.float16,'I64':torch.int64}[t['dtype']]
            target=torch.int64 if t['dtype']=='I64' else torch.float16
            dest=torch.empty(t['shape'],dtype=target,device=device);flat=dest.reshape(-1)
            start,end=t['data_offsets'];f.seek(8+n+start);remaining=end-start;offset=0
            if remaining!=flat.numel()*{'F32':4,'F16':2,'I64':8}[t['dtype']]:raise RuntimeError('INVALID_CHECKPOINT_RANGE')
            while remaining:
                raw=bytearray(f.read(min(1024**2,remaining)))
                if not raw:raise RuntimeError('TRUNCATED_CHECKPOINT')
                converted=torch.frombuffer(raw,dtype=source).to(target)
                flat[offset:offset+converted.numel()].copy_(converted)
                offset+=converted.numel();remaining-=len(raw);del raw,converted
            parent=model;parts=name.split('.')
            for part in parts[:-1]:parent=getattr(parent,part)
            if parts[-1] in parent._parameters:setattr(parent,parts[-1],torch.nn.Parameter(dest,requires_grad=False))
            else:setattr(parent,parts[-1],dest)
            count+=flat.numel();del dest,flat,parent
            if index%64==0:check('loaded_tensor_'+str(index))
    if any(p.is_meta for p in model.parameters()) or any(b.is_meta for b in model.buffers()):raise RuntimeError('UNLOADED_META_TENSOR')
    return model.eval(),{'checkpointTensors':len(entries),'tensorElements':count,'targetDevice':device,'maxSourceReadBytes':1024**2,'fullCpuWeightCopy':False}
