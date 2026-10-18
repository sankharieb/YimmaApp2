"""Render retained results only. Never imports torch, loads a model or generates."""
import html,json,os
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
PACK=ROOT/'data/local-visual-runtime/bounded-plus-v1/first-illustration-comparison-v1'
def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig')) if path.exists() else None
def escape(x):return html.escape(str(x))
def gib(n):return f'{n/1024**3:.3f} GiB' if isinstance(n,(int,float)) else 'Not measured'
ledger=read(PACK/'attempt-ledger.json') or {'images':[]}
gate=read(PACK/'launch-preflight.json')
parts=['<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>First illustration comparison — saved results</title><style>body{font:17px/1.5 system-ui;background:#f5f8fc;color:#142536;margin:24px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}figure{margin:0;padding:15px;background:white;border:1px solid #b8c7d7}img{width:100%;height:560px;object-fit:contain}.missing{padding:35px;border:2px dashed #b8c7d7;min-height:220px}table{border-collapse:collapse;background:white}th,td{border:1px solid #b8c7d7;padding:8px}pre{white-space:pre-wrap;overflow-wrap:anywhere}@media(max-width:850px){.grid{grid-template-columns:1fr}}</style><h1>First bounded illustration comparison</h1><p>Diagnostic candidates only. Neither image is approved or bound to a child archive. This page reads saved files; opening it performs no generation.</p>']
if gate:
    parts.append('<p>One launch check: '+gib(gate['availableBytes'])+' available; 6 GiB required. '+('Passed.' if gate['passes'] else 'Blocked. Shortfall: '+gib(gate['shortfallBytes'])+'. No model worker launched by this invocation.')+'</p>')
else:parts.append('<p>Standalone launcher has not run. Prior comparison stopped before launching a model.</p>')
parts.append('<div class="grid">')
reference=ROOT/'data/care-episodes/brush-panel-library-v1/images/K1.png'
parts.append('<figure><h2>Approved reference</h2><img src="'+escape(os.path.relpath(reference,PACK).replace('\\','/'))+'" alt="Approved K1 character/style reference"><figcaption>Original approved artwork; not a library-book result.</figcaption></figure>')
for prefix,title in [('off','Conditioning disabled'),('on','Conditioning enabled (.65)')]:
    candidate=PACK/(prefix+'-safety')/'candidate.png'
    parts.append('<figure><h2>'+title+'</h2>')
    if candidate.exists():parts.append('<img src="'+prefix+'-safety/candidate.png" alt="Unapproved diagnostic '+prefix+'"><figcaption>Unapproved actual output. <a href="'+prefix+'-safety/candidate.png">Open PNG</a></figcaption>')
    else:parts.append('<div class="missing">No final image exists. Inspect the ledger and stage failure below; no substitute is displayed.</div>')
    parts.append('</figure>')
parts.append('</div><h2>Runtime and measured memory</h2><p>RSS/private/system RAM sampled every 100 ms. Kernel job commit and XPU allocator peaks are separate measures; do not add them as independent usage.</p><table><tr><th>Stage</th><th>Outcome</th><th>Seconds</th><th>Peak RSS</th><th>Kernel peak commit</th><th>XPU allocated / reserved</th><th>Lowest free RAM</th></tr>')
for stage in ['text','off-denoise','off-decode','off-safety','on-denoise','on-decode','on-safety']:
    r=read(PACK/stage/'result.json')
    if r:
        vals=[stage,r['status'],r.get('elapsedSeconds'),gib(r.get('peakWorkerRssBytes')),gib(r.get('kernelPeakJobCommitBytes')),gib(r.get('peakXpuAllocatedBytes'))+' / '+gib(r.get('peakXpuReservedBytes')),gib(r.get('minimumAvailableRamBytes'))]
        parts.append('<tr>'+''.join('<td>'+escape(v)+'</td>' for v in vals)+'</tr>')
parts.append('</table><h2>Exact ledger / failure</h2><pre>'+escape(json.dumps(ledger,indent=2))+'</pre>')
for stage in ['text','off-denoise','off-decode','off-safety','on-denoise','on-decode','on-safety']:
    r=read(PACK/stage/'result.json')
    if r and r.get('abortReason'):parts.append('<p><strong>'+stage+'</strong>: '+escape(r['abortReason'])+'</p>')
parts.append('<h2>Matched inputs and binding checks</h2><p><a href="request-off.json">Disabled request</a> · <a href="request-on.json">Enabled request</a> · <a href="memory-budget.json">Limits and calculation</a> · <a href="launch-preflight.json">Launch RAM check</a></p>')
text=read(PACK/'text/effective-prompt.json')
if text:parts.append('<p>Effective CLIP text conditioning, including any tokenizer truncation:</p><pre>'+escape(json.dumps(text,indent=2))+'</pre>')
a=read(PACK/'off-denoise/adapter-wiring.json');b=read(PACK/'on-denoise/adapter-wiring.json')
if a and b:parts.append('<p>Initial latent hash matched: '+str(a['initialLatentsSha256']==b['initialLatentsSha256'])+'. Adapter scales and saved-embedding use are retained in each denoising folder.</p>')
parts.append('<p>Visual identity, style and coherence require inspection of the actual images. No automatic quality approval is recorded.</p></html>')
(PACK/'review.html').write_text('\n'.join(parts),encoding='utf8')
print(str(PACK/'review.html'))
