"""Offline guard tests; no torch import, download, model load or image call."""
import importlib.util
import json
from pathlib import Path
import uuid

source=Path(__file__).with_name('run_bounded_plus.py')
spec=importlib.util.spec_from_file_location('bounded',source)
worker=importlib.util.module_from_spec(spec);spec.loader.exec_module(worker)
root=worker.ROOT/'.tmp'/('bounded-plus-guard-test-'+uuid.uuid4().hex)
root.mkdir(parents=True)
worker.OUT=root
worker.psutil.virtual_memory=lambda:type('Memory',(),{'available':0})()
try:
    worker.stage({},'reference',root)
    raise AssertionError('Memory guard did not stop before model import')
except RuntimeError as error:
    assert 'MEMORY_START_BLOCKED' in str(error)
assert worker.run({'id':'comparison-0'})==1
ledger=json.loads((root/'attempt-ledger.json').read_text())
assert ledger['stopped'] and not ledger['attempts'][0]['generationAttempted']
try:
    worker.run({'id':'comparison-065'})
    raise AssertionError('Stopped trial accepted another call')
except RuntimeError as error:
    assert 'TRIAL_STOPPED' in str(error)
(root/'attempt-ledger.json').write_text(json.dumps({'stopped':False,'attempts':[{'id':str(i)} for i in range(6)]}))
try:
    worker.run({'id':'book-after'})
    raise AssertionError('Six-attempt bound accepted another call')
except RuntimeError as error:
    assert 'SIX_ATTEMPT_CAP' in str(error)
print('Bounded worker guards PASS: memory stops before model import, zero inference calls, stop persists, six-attempt cap enforced.')
