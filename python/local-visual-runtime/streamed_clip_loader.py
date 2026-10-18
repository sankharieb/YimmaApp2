"""Same checkpoint, small direct reads; verification occurs in the caller's parent."""
import json, struct

def load_cpu_encoder(folder,checkpoint_callback):
    import torch
    from transformers import CLIPVisionConfig,CLIPVisionModelWithProjection
    path=folder/'model.safetensors'
    with path.open('rb') as f:
        n=struct.unpack('<Q',f.read(8))[0]
        if n>8*1024*1024:raise RuntimeError('HEADER_TOO_LARGE')
        entries={k:v for k,v in json.loads(f.read(n)).items() if k!='__metadata__'}
    config=CLIPVisionConfig.from_json_file(str(folder/'config.json'))
    with torch.device('meta'):model=CLIPVisionModelWithProjection(config)
    shapes={k:tuple(v.shape) for k,v in model.state_dict().items()}
    shapes.update({k:tuple(v.shape) for k,v in model.named_buffers() if k in entries})
    if set(shapes)!=set(entries):raise RuntimeError('MODEL_CHECKPOINT_KEYS_MISMATCH')
    with path.open('rb',buffering=0) as f:
        for index,(name,t) in enumerate(entries.items()):
            if t['dtype'] not in ['F32','I64'] or shapes[name]!=tuple(t['shape']):raise RuntimeError('INVALID_TENSOR: '+name)
            source_dtype=torch.float32 if t['dtype']=='F32' else torch.int64
            target_dtype=torch.float16 if t['dtype']=='F32' else torch.int64
            dest=torch.empty(t['shape'],dtype=target_dtype,device='cpu');flat=dest.reshape(-1)
            start,end=t['data_offsets'];f.seek(8+n+start);remaining=end-start;offset=0
            if remaining!=flat.numel()*(4 if t['dtype']=='F32' else 8):raise RuntimeError('INVALID_TENSOR_RANGE')
            while remaining:
                raw=bytearray(f.read(min(1024*1024,remaining)))
                if not raw:raise RuntimeError('TRUNCATED_CHECKPOINT')
                converted=torch.frombuffer(raw,dtype=source_dtype).to(target_dtype)
                flat[offset:offset+converted.numel()].copy_(converted)
                offset+=converted.numel();remaining-=len(raw)
                del raw,converted
            parent=model;pieces=name.split('.')
            for part in pieces[:-1]:parent=getattr(parent,part)
            if pieces[-1] in parent._parameters:setattr(parent,pieces[-1],torch.nn.Parameter(dest,requires_grad=False))
            else:setattr(parent,pieces[-1],dest)
            del dest,flat,parent
            if index%32==0:checkpoint_callback('loaded_tensor_'+str(index))
    if any(p.is_meta for p in model.parameters()) or any(b.is_meta for b in model.buffers()):raise RuntimeError('UNLOADED_META_TENSOR')
    # File, raw chunks and conversion tensors are out of scope before return.
    return model.eval()
