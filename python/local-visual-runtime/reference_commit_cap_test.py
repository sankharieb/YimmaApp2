"""One authorized encoding attempt with 4 GiB job commit, 5.5 GiB start."""
import argparse,json,sys
import streamed_reference_diagnostic as encoding
import reference_memory_diagnostic as supervisor
RUN_ID='reference-encoding-4gib-cap-v1'
OUT=supervisor.OUT.parent/RUN_ID
encoding.OUT=OUT;supervisor.OUT=OUT
supervisor.WORKER_ENTRY=__file__
supervisor.START=int(5.5*1024**3);supervisor.CAP=4*1024**3
supervisor.CAPTURE_JOB_NOTIFICATIONS=True

def save_cap_calculation():
    prior=json.loads((OUT.parent/'encoder-loading-diagnostic-v1/result.json').read_text())
    transfer=json.loads((OUT.parent/'streamed-reference-encoding-v1/result.json').read_text())
    cpu=prior['kernelPeakJobCommitBytes'];encoder_bytes=632076800*2+257*8
    slack=transfer['peakXpuReservedBytes']-transfer['peakXpuAllocatedBytes']
    estimate=cpu+encoder_bytes+slack
    plan={'measuredCpuLoadingPeakJobCommitBytes':cpu,'encoderFp16WeightsAndInt64BufferBytes':encoder_bytes,
          'observedTransferAllocatorSlackBytes':slack,'conservativeOverlapEstimateBytes':estimate,
          'selectedProcessAndJobCapBytes':supervisor.CAP,'remainingRuntimeMarginBytes':supervisor.CAP-estimate,
          'startAvailableRamBytesRequired':supervisor.START,'freeRamAbortFloorBytes':supervisor.RESERVE,
          'timeoutSeconds':120,'assumption':'CPU loading peak plus full GPU encoder storage and observed cache slack, allowing retained CPU allocations during transfer. Estimate may double-count already freed storage and excludes unknown driver/activation transients.',
          'safety':'Safeguards do not guarantee system stability. Independent free-RAM floor may stop execution before commit cap.',
          'notificationSource':'https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_associate_completion_port',
          'attemptsAuthorized':1,'automaticRetries':0}
    (OUT.parent/'reference-encoding-4gib-cap-plan.json').write_text(json.dumps(plan,indent=2),encoding='utf8')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--worker',action='store_true');p.add_argument('--run-id',choices=[RUN_ID],default=RUN_ID);a=p.parse_args()
    if not a.worker:save_cap_calculation()
    sys.exit(encoding.worker() if a.worker else supervisor.supervise())
