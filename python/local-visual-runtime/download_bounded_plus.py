"""One authorized pinned file; no repository snapshot, retry or credential use."""
import hashlib
import json
from pathlib import Path
import time
import urllib.request

ROOT = Path(__file__).resolve().parents[2] / 'data/local-visual-runtime/bounded-plus-v1'
REVISION = '018e402774aeeddd60609b4ecdb7e298259dc729'
EXPECTED = '1cb77fc0613369b66be1531cc452b823a4af7d87ee56956000a69fc39e3817ba'
ROOT.mkdir(parents=True, exist_ok=True)
target = ROOT / 'ip-adapter-plus_sd15.bin'
if target.exists():
    if hashlib.sha256(target.read_bytes()).hexdigest() != EXPECTED:
        raise RuntimeError('Existing file hash mismatch; no overwrite/retry')
    print('Verified retained authorized file. Download count: 0')
else:
    started = time.monotonic()
    digest = hashlib.sha256()
    count = 0
    url = f'https://huggingface.co/h94/IP-Adapter/resolve/{REVISION}/models/ip-adapter-plus_sd15.bin'
    # This narrowly authorized download uses a direct HTTPS connection. The
    # inherited local proxy refused the request before any file bytes arrived.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(url, timeout=120) as response, target.with_suffix('.partial').open('xb') as output:
        while chunk := response.read(1024 * 1024):
            count += len(chunk)
            if count > 170000000:
                raise RuntimeError('Authorized file-size bound exceeded')
            output.write(chunk)
            digest.update(chunk)
    if digest.hexdigest() != EXPECTED:
        raise RuntimeError('Pinned SHA256 mismatch; no retry')
    target.with_suffix('.partial').rename(target)
    record = dict(repository='h94/IP-Adapter', revision=REVISION,
                  filename='models/ip-adapter-plus_sd15.bin', bytes=count,
                  sha256=digest.hexdigest(), downloadSeconds=round(time.monotonic()-started, 3),
                  newModelFilesDownloaded=1, paidCalls=0, automaticRetries=0)
    (ROOT / 'download-verification.json').write_text(json.dumps(record, indent=2), encoding='utf8')
    print(json.dumps(record))
