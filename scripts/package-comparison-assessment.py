"""Package existing offline comparison and a non-executable smaller proposal.

This script imports no model runtime, checks no RAM, and launches no worker.
"""
from pathlib import Path
import hashlib, html, importlib.metadata as metadata, json, shutil, zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/local-visual-runtime/bounded-plus-v1/comparison-transfer-v1'
OUT.mkdir(exist_ok=False)
PAYLOAD = OUT / 'workspace'
BOUNDED = Path('data/local-visual-runtime/bounded-plus-v1')
OLD = ROOT / BOUNDED / 'first-illustration-comparison-v1'

def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2), encoding='utf-8')

def copy(relative):
    target = PAYLOAD / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT / relative, target)

for name in ['first_illustration_comparison.py', 'reference_memory_diagnostic.py',
             'direct_cached_tensor_loader.py', 'render_comparison_results.py']:
    copy(Path('python/local-visual-runtime') / name)
for name in ['comparison-0-request.json', 'comparison-065-request.json']:
    copy(BOUNDED / name)
for name in ['reference-embeds.pt', 'embedding-validation.json']:
    copy(BOUNDED / 'reference-encoding-4gib-cap-v1' / name)
copy(Path('data/care-episodes/brush-panel-library-v1/images/K1.png'))
for name in ['memory-budget.json', 'cached-model-fingerprints.json', 'launch-preflight.json', 'attempt-ledger.json']:
    target = OUT / 'historical-evidence' / name
    target.parent.mkdir(exist_ok=True)
    shutil.copy2(OLD / name, target)

versions = {x: metadata.version(x) for x in ['torch','diffusers','transformers','accelerate',
    'safetensors','psutil','numpy','Pillow','huggingface-hub','tokenizers']}
write(OUT / 'tested-runtime-versions.json', versions)
# Capture transitive installed dependencies without importing torch or accessing network.
(OUT / 'installed-distributions.txt').write_text('\n'.join(sorted(
    f'{d.metadata["Name"]}=={d.version}' for d in metadata.distributions() if d.metadata.get('Name')))
    + '\n', encoding='utf-8')

base = Path('data/local-visual-runtime/model-cache/xpu-control-probe/sd15-base-5e14c899/models--stable-diffusion-v1-5--stable-diffusion-v1-5/snapshots/5e14c8996e0892d2d78c53436e7f02a57f186a7c')
required = []
for file in sorted((ROOT / base).rglob('*')):
    if file.is_file():
        h = hashlib.sha256()
        with file.open('rb') as stream:
            while chunk := stream.read(1024**2): h.update(chunk)
        required.append({'path':file.relative_to(ROOT).as_posix(), 'bytes':file.stat().st_size,
                         'sha256':h.hexdigest(), 'included':False})
adapter = ROOT / BOUNDED / 'ip-adapter-plus_sd15.bin'
required.append({'path':adapter.relative_to(ROOT).as_posix(),'bytes':adapter.stat().st_size,
 'sha256':'1cb77fc0613369b66be1531cc452b823a4af7d87ee56956000a69fc39e3817ba','included':False})
write(OUT / 'required-existing-cache-manifest.json', required)

proposal = {
 'status':'assessment_only_not_executable_not_authorized_for_launch',
 'width':192,'height':320,'seed':42,'steps':20,'scheduler':'cached DDIM eta=0',
 'guidance':5,'referenceScales':[0,0.65],'maximumAttempts':2,'automaticRetries':0,
 'prompt':'Polished rounded 3D story illustration. Pink axolotl Yimma beside the established short-haired friend in an ocean spaceship. The friend holds a closed blue book with two connected hands beside a clear low shelf. Warm light, coherent characters.',
 'negativePrompt':'flat cutout, primitive, extra fingers, disconnected wrist, brush, comb, text, watermark',
 'reference':'unchanged validated K1 embeddings; image encoder never loaded',
 'guidanceExecution':'proposed sequential negative/positive batch-one UNet calls; slice text and image embeddings together, combine with original guidance equation; not implemented or tested',
 'precision':'existing fp16 direct-XPU streamed UNet and adapter; separate text/decode/safety workers',
 'attention':'retain IPAdapterAttnProcessor2_0 SDPA; no attention slicing',
 'proposedLimits':{'denoiseStartAvailableGiB':5.75,'denoiseJobCommitCapGiB':4.25,
   'freeRamAbortFloorGiB':2,'denoiseTimeoutSeconds':180,'perImageTimeoutSeconds':360,
   'otherStagePolicies':'unchanged 4.5 GiB start / 3 GiB cap / 90 seconds'},
 'estimateBytes':{'runtimeBaselineProxy':1350804472,'unetWeights':1719041928,
   'adapterTemporarySourceAndTargetConservative':316022784,
   'activationAndWorkspaceAllowance':134217728,'driverAllocatorAllowance':214748364,
   'total':3734835276},
 'limitations':['No measured denoising peak exists; baseline and activation workspace are estimates.',
   '192x320 cannot assess subtle anatomy, fingers or pin/hair contact reliably; not production artwork.',
   'Sequential CFG uses two forwards per step and can differ numerically from batched kernels.',
   'Lower resolution may degrade likeness; a failed small test would not prove all larger methods ineffective.',
   'Saved CLIP embeddings are appearance conditioning, not a character rig or continuity guarantee.',
   'Last reported available RAM 4.757 GiB does not fit this proposed start budget. No RAM recheck performed.']}
write(OUT / 'smaller-comparison-proposal.json', proposal)

report = '''MEMORY ASSESSMENT — NO RUN

Installed source inspected: Diffusers 0.40.0; Torch 2.13.0+xpu; Accelerate 1.14.0.
Existing loader already builds a meta UNet and streams <=1 MiB chunks directly to XPU.
It releases the adapter CPU dictionary before denoising and never loads the image encoder.
Text, UNet, VAE and safety checker run in separate workers. No whole-model duplicate
CPU UNet allocation was found in this path.

Supported methods and applicability:
- IPAdapterAttnProcessor2_0 uses native scaled_dot_product_attention (attention_processor.py
  class at line 4408). Actual XPU kernel/workspace efficiency has not been measured.
- Attention.set_attention_slice (line 507) installs SlicedAttnProcessor in place of the
  current processor. Calling it after attaching IP-Adapter would remove adapter behavior.
  Therefore it is excluded from the conditioning comparison.
- enable_model_cpu_offload and enable_sequential_cpu_offload (pipeline_utils.py lines
  1195 and 1313) accept accelerator devices and use Accelerate hooks. The current runner
  is a manual staged UNet loop, not a pipeline. On integrated Arc, CPU and XPU share
  physical RAM: offload is not evidence of lower total system-memory use. It retains
  CPU weights and may add transient transfer allocations. No savings are budgeted.
- Existing VAE slicing helps batch splitting; decode batch is already one. VAE tiling
  is supported but affects decode, not the UNet bottleneck; at 192x320 it is unlikely
  to activate default tiles. No denoising savings are credited.
- Proposed sequential CFG preserves both branches with batch-one calls and paired
  reference/text slices. This is a code change requiring implementation and validation;
  it is not a tested configuration or modification of the existing authorized requests.

Smaller proposal: 192x320, 20 DDIM steps, seed 42, guidance 5, scales 0/.65.
Latent area is 24x40 versus 36x64: 41.67%. Batch-one versus batch-two gives an
activation-area proxy of 20.83%. Original .5 GiB activation allowance scales to
.104 GiB; use .125 GiB to retain some workspace margin. Fixed runtime baseline
proxy 1.258 GiB + UNet 1.601 GiB + conservative adapter .294 GiB + activation
.125 GiB + driver/cache .200 GiB = 3.478 GiB estimated requirement.

Proposed job cap 4.25 GiB allows .772 GiB above this uncertain estimate. Proposed
start 5.75 GiB preserves the 2 GiB floor plus .272 GiB above the estimate. These
are assessment values ONLY. Job commit is not physical RSS; XPU allocation,
process memory and job commit overlap and must not be summed as measurements.
The safeguards can abort but do not guarantee system stability.

Last user-reported available RAM was 4.757 GiB. With a 2 GiB floor that leaves
2.757 GiB, less than the runtime proxy + UNet alone (2.859 GiB), before adapter
or workspace. Consequently no credible lower-resolution configuration is shown
to fit that snapshot. This is not a proved absolute hardware impossibility; the
baseline is a proxy, but there is no measurement supporting a smaller safe gate.
No further preflight/restart cycle, threshold change or model attempt performed.

Transfer package retains the ORIGINAL executable 288x512 comparison and safeguards.
The smaller configuration is separate, non-executable and requires future authorization.
No model binaries or installed runtime are bundled; copy existing cache using the manifest.
No downloads, paid calls, episode integration or archive changes were made.
'''
(OUT / 'assessment.txt').write_text(report, encoding='utf-8')
(OUT / 'README.txt').write_text('''OFFLINE COMPARISON TRANSFER PACKAGE

Not a self-contained model/runtime distribution. Source, saved reference embeddings,
approved K1 reference and pinned requests are included. Approximately 5.6 GB of cached
weights/config/tokenizer files and the adapter must be copied from the existing machine;
exact paths, sizes and SHA-256 values are in required-existing-cache-manifest.json.
No image encoder is required. No credentials or learner records are included.

Target route: Windows x64, CPython 3.12.14, compatible Intel XPU and Intel driver,
with the installed versions recorded in tested-runtime-versions.json and complete
distribution inventory. Existing venv is not portable: use a compatible preconfigured
runtime or separately supplied offline wheels. This package does not install anything.
NVIDIA/CUDA, macOS and Linux support has NOT been implemented in this Windows-job runner.

Resource requirements: original runner requires >=6 GiB available system RAM at launch,
retains >=2 GiB free floor, 4.5 GiB denoise job commit cap, 180-second denoise timeout,
90-second other stages and 360 seconds/image. XPU UNet weights alone are 1.60 GiB;
reserve roughly 3 GiB usable accelerator memory for this small diagnostic (estimated,
not a demonstrated minimum). Shared GPU RAM also consumes system headroom. 32 GiB total
system RAM is a practical transfer target, not a mandated purchase or measured minimum.
Allow >=7 GB disk for copied cache, code and outputs; more for an existing runtime.

Preparation on another existing machine:
1. Extract workspace/ to a NEW isolated directory; preserve its relative structure.
2. Copy every existing cache file listed in required-existing-cache-manifest.json to
   that new workspace, keeping the same relative path. Do not download replacements.
3. Verify all manifest SHA-256 values and embedding-validation.json against copied files.
4. Provide compatible Python/dependencies at .venv-yimma-control-probe/Scripts/python.exe
   under that workspace for the documented command. Workers use that same interpreter. See inventory for versions.
5. When authorized and prepared, run from that workspace:
   .\\.venv-yimma-control-probe\\Scripts\\python.exe python\\local-visual-runtime\\first_illustration_comparison.py
   Do NOT use --resume-preflight on a fresh export: it has no output ledger yet.
6. Render saved results after the process exits:
   .\\.venv-yimma-control-probe\\Scripts\\python.exe python\\local-visual-runtime\\render_comparison_results.py
   Open data/local-visual-runtime/bounded-plus-v1/first-illustration-comparison-v1/review.html.

No automatic retries. Failed stage stops the comparison. Never bind output to an episode.
Source is packaged, not proven by a successful image run. Saved embeddings are validated;
denoising and adapter wiring have not yet produced a demonstrated output.
Models retain their upstream licenses; this package does not grant new rights. Cache
weights are intentionally omitted from this code/embedding export. Preserve original
model license notices when copying the cache; do not redistribute licensed artifacts
as unrestricted YIMMA-owned work.
''', encoding='utf-8')

# Keep teaching work independent: a reviewable editorial candidate, no app registration.
BOOK = ROOT / 'data/care-episodes/library-book-dialogue-review-v2'
BOOK.mkdir(exist_ok=False)
episode = json.loads((ROOT/'data/care-episodes/library-book-knowledge-review-v1/episode.json').read_text())
dialogue = [
 'Hello. Yimma has a seed for the pretend moon garden. Our friend is here, too. We can watch together.',
 'Our little passenger has a snug place to ride. The seed can wait while our friend gets ready.',
 'Our friend wants to find this book again. Giving it a familiar place helps us know where to look next time. Holding it gently helps care for it, too.',
 'Here is the closed blue book. Here is its clear space on the low shelf. Our friend can reach it comfortably and hold this book with two hands.',
 'The helper asks, “Would you like help?” Then the helper waits for an answer. Our friend can say yes, say no, or take a break. Watching is welcome.',
 'Our friend holds the closed book with two hands. One hand supports each side. The clear space is close by. Let’s look.',
 'Our friend keeps the book supported and places it gently in the clear space. A steady hold helps care for the book. Its familiar place helps us find it again.',
 'The book is resting on the shelf now. Our friend lets go after the shelf supports it. There is time to look.',
 'What if the space is crowded, too far away, or the book is hard to hold? Our friend stops. There is no need to push or reach farther. The book can rest on a steady surface.',
 'Our friend can ask for help. The helper asks before taking the book and waits for yes. Or the book can stay safely supported while our friend takes a break.',
 'Here is the same blue book in its familiar place. Next time, our friend knows where to look. The book is ready for another story.',
 'If you and your caregiver want, you may try with the help you have agreed on. Or keep watching. Our adventure continues either way.',
 'Our little passenger has arrived at the pretend moon garden. A quiet place for a seed.',
 'Yimma rests in the garden. The adventure ends whether we watched, tried, asked for help or took a break. We can rest or watch another story.'
]
assert len(dialogue)==len(episode['scenes'])
for scene,text in zip(episode['scenes'],dialogue):
    scene['dialogue']=text
    scene['narration']['text']=text
    scene['narration']['source']='editorial_review_candidate_v2_from_existing_reviewed_book_skill'
episode['id']+='-editorial-review-v2'
episode['status']='unapproved_editorial_review_missing_media'
episode['reviewNote']='Dialogue-only review candidate; not a new engine-generated or completed episode. Timing must be recomputed before future playback. Synthetic confirmations retained; learner handedness remains unknown. Original v1 and all working episodes unchanged.'
write(BOOK/'episode-review-candidate.json',episode)
shutil.copy2(ROOT/'data/care-episodes/library-book-knowledge-review-v1/illustration-jobs.json',BOOK/'missing-illustration-jobs.json')
sections=['<h1>Library-book teaching review v2</h1><p>Unapproved editorial candidate. Nine instructional illustrations remain missing. No narration was generated and no episode was integrated. Synthetic routine only; learner-specific confirmations are separate from reused skill knowledge. Original demonstration directions retained for review.</p>']
for scene in episode['scenes']:
    sections.append('<section><h2>'+html.escape(str(scene['order'])+'. '+scene['title'])+'</h2><p><b>Dialogue:</b> '+html.escape(scene['dialogue'])+'</p><p><b>Illustration direction:</b> '+html.escape(scene['demonstrationDirection'])+'</p><p><b>Media:</b> '+html.escape(scene['mediaStatus'])+'</p><p>Quiet observation: 8 seconds after narration. '+html.escape(str(scene.get('optionalParticipation') or 'Watching is welcome.'))+'</p></section>')
(BOOK/'review.html').write_text('<!doctype html><meta charset="utf-8"><title>Library-book review v2</title><style>body{font:18px/1.6 system-ui;max-width:950px;margin:40px auto;padding:20px;background:#f5f7fa}section{background:white;padding:20px;margin:20px 0;border-left:5px solid #947fbb}</style>'+''.join(sections),encoding='utf-8')

with zipfile.ZipFile(OUT/'comparison-transfer-v1.zip','w',zipfile.ZIP_DEFLATED) as archive:
    for file in sorted(OUT.rglob('*')):
        if file.is_file() and file.suffix!='.zip': archive.write(file,file.relative_to(OUT))
print(json.dumps({'package':str(OUT/'comparison-transfer-v1.zip'),
 'packageBytes':(OUT/'comparison-transfer-v1.zip').stat().st_size,
 'existingCacheBytesNotIncluded':sum(x['bytes'] for x in required),
 'smallerEstimatedGiB':proposal['estimateBytes']['total']/1024**3,
 'teachingReview':str(BOOK/'review.html'),'generationAttempts':0},indent=2))
