"""Read-only runtime diagnostics and a full content review. No model imports."""
import json, html, collections
from pathlib import Path
import psutil

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'data/local-visual-runtime/bounded-plus-v1'
apps=collections.defaultdict(lambda:{'processes':0,'workingSetBytes':0})
for p in psutil.process_iter(['name','memory_info']):
    try:
        a=apps[p.info['name']];a['processes']+=1;a['workingSetBytes']+=p.info['memory_info'].rss
    except (psutil.AccessDenied,psutil.NoSuchProcess): pass
memory=psutil.virtual_memory()._asdict()
record={'clientDate':'2026-10-05','memory':memory,'requiredStartBytes':8*1024**3,
 'prerequisitePass':memory['available']>=8*1024**3,
 'applicationGroups':sorted([{'name':n,**v} for n,v in apps.items()],key=lambda x:x['workingSetBytes'],reverse=True)[:15],
 'measurementCaveat':'Summed process working sets include shared pages; closing apps does not guarantee the summed amount becomes free.',
 'budgetBasis':{'type':'Conservative engineering budget, not measured vendor minimum',
 'cachedVisionCheckpointBytes':2528373448,'cachedUnetCheckpointBytes':3438167540,'adapterBytes':158033179,
 'explanation':'Fresh processes prevent simultaneous encoder/UNet residency. Checkpoint loading can transiently hold source tensors and fp16/device copies. Intel integrated XPU shares system RAM. Activations, runtime and OS headroom also need memory. A prior baseline left about 333 MB available. Eight GiB is a precautionary envelope, not a sum of all checkpoint files and not a proven required peak.',
 'reserveBytes':1024**3,'lowered':False},
 'advice':'Save work and close unused Edge windows/tabs first, then unused VS Code and Phone Link windows. Keep this active Codex/ChatGPT session open. Do not terminate antivirus, explorer, desktop manager or Windows service groups.',
 'modelExecution':'Not attempted unless both verified integrity and unchanged memory budget pass.'}
(OUT/'memory-recovery.json').write_text(json.dumps(record,indent=2),encoding='utf8')
download=json.loads((OUT/'download-recovery.json').read_text(encoding='utf-8-sig'))
summary={'clientDate':'2026-10-05','download':download,'memory':record,
 'status':'ready_for_conditioning_comparison' if record['prerequisitePass'] else 'integrity_passed_memory_blocked',
 'generatedStills':0,'modelRuntimeSeconds':None,'peakModelMemoryBytes':None,
 'originalStoppedLedgerRetained':True,'paidCalls':0,'deviceChanges':0}
(OUT/'recovery-result.json').write_text(json.dumps(summary,indent=2),encoding='utf8')
report='<html lang="en"><meta charset="utf-8"><title>Bounded test recovery</title><style>body{font:18px/1.5 system-ui;max-width:950px;margin:30px auto;padding:20px}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style><h1>Bounded test recovery — 2026-10-05</h1><p>The same pinned file downloaded on the third of three bounded attempts. Exact size and SHA-256 passed. No additional model was downloaded.</p><p>Memory start budget is unchanged: 8 GiB. Current available: '+str(round(memory['available']/1024**3,2))+' GiB. No model was loaded and no image attempt ran. Model runtime and peak memory remain unmeasured.</p><p>The previous stopped ledger is retained; no automatic inference retry is scheduled. Six-still scope is unchanged. A successful prerequisite recheck must precede recovery of the zero-generation preflight slot.</p><p><a href="../../care-episodes/library-book-knowledge-review-v1/full-teaching-review.html">Full library-book dialogue and demonstration directions</a> · <a href="recovery-result.json">Exact recovery record</a></p><h2>Memory basis and applications</h2><pre>'+html.escape(json.dumps(record,indent=2))+'</pre><h2>Download integrity</h2><pre>'+html.escape(json.dumps(download,indent=2))+'</pre></html>'
(OUT/'recovery-review.html').write_text(report,encoding='utf8')
episodePath=ROOT/'data/care-episodes/library-book-knowledge-review-v1/episode.json'
episode=json.loads(episodePath.read_text(encoding='utf8'))
escape=lambda x:html.escape(str(x if x is not None else 'None'))
parts=['<!doctype html><html lang="en"><meta charset="utf-8"><title>Library-book: full teaching review</title><style>body{font:18px/1.55 system-ui;max-width:1000px;margin:30px auto;padding:20px;color:#15293c;background:#f5f8fb}article{padding:22px;margin:20px 0;background:white;border:1px solid #bec8d3}blockquote{padding:15px;background:#edf4fc}.gap{color:#8b3b00}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style><h1>Library-book teaching content — Michel review</h1><p>Actual 14-scene draft produced from reviewed reusable skill knowledge. Codex editorial/source review is not Michel approval. No unrestricted knowledge creation is claimed. No narration was generated or device episode changed. Nine required teaching illustrations remain absent.</p><p>Synthetic example only: ordinary closed blue book, clear reachable stable low shelf, comfortable two-hand support, requested familiar-helper assistance, helper waits for yes. Learner handedness remains unknown; illustration demonstration uses the left hand. These confirmations do not apply to a real learner.</p><p>Goal: '+escape(episode['originalGoal'])+'</p>']
text=['LIBRARY-BOOK: FULL TEACHING CONTENT FOR MICHEL REVIEW','Incomplete and unapproved; synthetic personal confirmations only.']
for s in episode['scenes']:
    title=f"{s['order']}. {s['title']}"
    fields=[('Dialogue',s['dialogue']),('Demonstration direction',s.get('demonstrationDirection')),('Optional participation',s.get('optionalParticipation')),('Quiet interval',str(s.get('processingPauseMs',0)/1000)+' seconds'),('Media',s.get('mediaStatus'))]
    parts.append('<article><h2>'+escape(title)+'</h2>')
    text.append('\n'+title)
    for label,value in fields:
        parts.append('<p><strong>'+label+'</strong>: '+escape(value)+'</p>')
        text.append(label+': '+str(value))
    if not s.get('requiredMediaComplete'):
        parts.append('<p class="gap"><strong>MISSING INSTRUCTIONAL PICTURE — this direction is not completed artwork.</strong></p>')
        text.append('MISSING INSTRUCTIONAL PICTURE')
    parts.append('</article>')
parts.append('<p>Review explanations, functional actions, permission, stop/help/break alternatives and unconditional ending. Content review does not approve missing pictures or release this draft to a child.</p></html>')
dest=episodePath.parent
(dest/'full-teaching-review.html').write_text('\n'.join(parts),encoding='utf8')
(dest/'full-teaching-review.txt').write_text('\n'.join(text),encoding='utf8')
print(json.dumps({'availableGiB':round(memory['available']/1024**3,2),'startPass':record['prerequisitePass'],'contentScenes':len(episode['scenes']),'reviewPath':str(dest/'full-teaching-review.html')}))
