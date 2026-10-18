"""One authorized reference-only diagnostic, supervised by a Windows job."""
import argparse, ctypes, hashlib, json, os, subprocess, sys, time, threading
from ctypes import wintypes
from pathlib import Path
import psutil

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'data/local-visual-runtime/bounded-plus-v1/reference-memory-diagnostic-v1'
ENCODER=ROOT/'data/local-visual-runtime/model-cache/identity-6-4j/models--h94--IP-Adapter/snapshots/018e402774aeeddd60609b4ecdb7e298259dc729/models/image_encoder'
START=4*1024**3; RESERVE=2*1024**3; CAP=int(2.5*1024**3); TIMEOUT=120
WORKER_ENTRY=__file__; SUCCESS_STATUS='encoding_completed'; PRE_LAUNCH_CHECK=None
CAPTURE_JOB_NOTIFICATIONS=False
CLIENT_DATE='2026-10-05';RESULT_FIELDS={}
for key in ['HF_HUB_OFFLINE','TRANSFORMERS_OFFLINE','DIFFUSERS_OFFLINE']:os.environ[key]='1'

def write(name,value):
    temporary=OUT/(name+'.tmp')
    temporary.write_text(json.dumps(value,indent=2),encoding='utf8')
    temporary.replace(OUT/name)

def worker():
    # Parent assigns this process to a capped job before releasing the gate.
    while not (OUT/'release-worker').exists():time.sleep(.02)
    write('actual-worker.json',{'pid':os.getpid()})
    begun=time.monotonic(); torch=None; telemetry_stop=threading.Event(); telemetry_thread=None
    def checkpoint(label):
        m=psutil.virtual_memory(); p=psutil.Process().memory_info()
        data={'label':label,'elapsedSeconds':time.monotonic()-begun,'rssBytes':p.rss,
              'privateBytes':getattr(p,'private',None),'availableRamBytes':m.available}
        if torch is not None and torch.xpu.is_available():
            torch.xpu.synchronize()
            data.update(peakXpuAllocatedBytes=torch.xpu.max_memory_allocated(),peakXpuReservedBytes=torch.xpu.max_memory_reserved())
        with (OUT/'checkpoints.jsonl').open('a',encoding='utf8') as f:f.write(json.dumps(data)+'\n');f.flush()
        if m.available<RESERVE:raise RuntimeError('AVAILABLE_RAM_BELOW_2_GIB')
        if p.rss>CAP or getattr(p,'private',0)>CAP:raise RuntimeError('WORKER_MEMORY_ABOVE_2_5_GIB')
    try:
        checkpoint('before_torch_import')
        import torch as imported_torch
        torch=imported_torch
        checkpoint('after_torch_import')
        write('runtime.json',{'torchVersion':torch.__version__,'xpuAvailable':torch.xpu.is_available(),'pythonExecutable':sys.executable,
            'deviceName':torch.xpu.get_device_name(0) if torch.xpu.is_available() else None})
        if not torch.xpu.is_available():raise RuntimeError('XPU_UNAVAILABLE')
        def sample_xpu():
            with (OUT/'xpu-timeline.jsonl').open('a',encoding='utf8') as f:
                while not telemetry_stop.wait(.1):
                    try:
                        f.write(json.dumps({'elapsedSeconds':time.monotonic()-begun,'peakXpuAllocatedBytes':torch.xpu.max_memory_allocated(),
                            'peakXpuReservedBytes':torch.xpu.max_memory_reserved()})+'\n');f.flush()
                    except Exception:return
        telemetry_thread=threading.Thread(target=sample_xpu,daemon=True);telemetry_thread.start()
        from transformers import CLIPVisionModelWithProjection, CLIPImageProcessor
        from PIL import Image
        spec=json.loads((ROOT/'data/local-visual-runtime/bounded-plus-v1/comparison-0-request.json').read_text())
        ref=ROOT/spec['reference']
        if hashlib.sha256(ref.read_bytes()).hexdigest()!=spec['referenceSha256']:raise RuntimeError('REFERENCE_HASH_MISMATCH')
        checkpoint('before_encoder_load')
        encoder=CLIPVisionModelWithProjection.from_pretrained(str(ENCODER),local_files_only=True,dtype=torch.float16).eval()
        checkpoint('after_encoder_cpu_load')
        encoder.to('xpu')
        checkpoint('after_encoder_xpu_transfer')
        pixels=CLIPImageProcessor()(images=Image.open(ref).convert('RGB'),return_tensors='pt').pixel_values.to('xpu',torch.float16)
        with torch.inference_mode():
            positive=encoder(pixels,output_hidden_states=True).hidden_states[-2]
            checkpoint('after_positive_encoding')
            negative=encoder(torch.zeros_like(pixels),output_hidden_states=True).hidden_states[-2]
            checkpoint('after_negative_encoding')
        embeddings=torch.cat([negative[None],positive[None]],dim=0).cpu()
        torch.save(embeddings,OUT/'reference-embeds.pt')
        checkpoint('after_serialization')
        write('worker-result.json',{'status':'encoding_completed','embeddingShape':list(embeddings.shape),
            'elapsedSeconds':time.monotonic()-begun,'peakXpuAllocatedBytes':torch.xpu.max_memory_allocated(),
            'peakXpuReservedBytes':torch.xpu.max_memory_reserved()})
        return 0
    except Exception as e:
        result={'status':'failed','error':type(e).__name__+': '+str(e),'elapsedSeconds':time.monotonic()-begun}
        if torch is not None:
            try:
                result.update(peakXpuAllocatedBytes=torch.xpu.max_memory_allocated(),peakXpuReservedBytes=torch.xpu.max_memory_reserved())
            except Exception:pass
        write('worker-result.json',result)
        return 1
    finally:
        telemetry_stop.set()
        if telemetry_thread is not None:telemetry_thread.join(timeout=1)

class IO(ctypes.Structure):
    _fields_=[(n,ctypes.c_ulonglong) for n in ['ReadOperationCount','WriteOperationCount','OtherOperationCount','ReadTransferCount','WriteTransferCount','OtherTransferCount']]
class BASIC(ctypes.Structure):
    _fields_=[('PerProcessUserTimeLimit',ctypes.c_longlong),('PerJobUserTimeLimit',ctypes.c_longlong),('LimitFlags',wintypes.DWORD),('MinimumWorkingSetSize',ctypes.c_size_t),('MaximumWorkingSetSize',ctypes.c_size_t),('ActiveProcessLimit',wintypes.DWORD),('Affinity',ctypes.c_size_t),('PriorityClass',wintypes.DWORD),('SchedulingClass',wintypes.DWORD)]
class EXT(ctypes.Structure):
    _fields_=[('BasicLimitInformation',BASIC),('IoInfo',IO),('ProcessMemoryLimit',ctypes.c_size_t),('JobMemoryLimit',ctypes.c_size_t),('PeakProcessMemoryUsed',ctypes.c_size_t),('PeakJobMemoryUsed',ctypes.c_size_t)]

class PERFORMANCE(ctypes.Structure):
    _fields_=[('cb',wintypes.DWORD)]+[(n,ctypes.c_size_t) for n in ['CommitTotal','CommitLimit','CommitPeak','PhysicalTotal','PhysicalAvailable','SystemCache','KernelTotal','KernelPaged','KernelNonpaged','PageSize']]+[(n,wintypes.DWORD) for n in ['HandleCount','ProcessCount','ThreadCount']]
class COMPLETION_ASSOCIATION(ctypes.Structure):
    _fields_=[('CompletionKey',ctypes.c_void_p),('CompletionPort',wintypes.HANDLE)]

def commit_sample():
    api=ctypes.WinDLL('psapi',use_last_error=True)
    api.GetPerformanceInfo.argtypes=[ctypes.POINTER(PERFORMANCE),wintypes.DWORD];api.GetPerformanceInfo.restype=wintypes.BOOL
    info=PERFORMANCE();info.cb=ctypes.sizeof(info)
    if not api.GetPerformanceInfo(ctypes.byref(info),info.cb):raise ctypes.WinError(ctypes.get_last_error())
    return {'systemCommitBytes':info.CommitTotal*info.PageSize,'systemCommitLimitBytes':info.CommitLimit*info.PageSize,'systemCommitHeadroomBytes':(info.CommitLimit-info.CommitTotal)*info.PageSize}

def supervise():
    OUT.mkdir(exist_ok=False) # Exclusive one-shot marker: never overwrite or retry.
    available=psutil.virtual_memory().available
    result={'clientDate':CLIENT_DATE,'startAvailableRamBytes':available,'startBudgetBytes':START,
            'minimumAvailableRamBytes':available,'peakWorkerRssBytes':0,'peakWorkerPrivateBytes':0,
            'peakXpuAllocatedBytes':None,'peakXpuReservedBytes':None,'samplingIntervalSeconds':.1,
            'status':'preflight','abortReason':None,'workerLaunched':False,'elapsedSeconds':0,
            'denoising':False,'downloads':0,'paidCalls':0,'episodeChanges':0}
    result.update(RESULT_FIELDS)
    write('result.json',result)
    if available<START:
        result.update(status='start_blocked',abortReason=f'AVAILABLE_RAM_BELOW_START_BUDGET:{START}');write('result.json',result);print(json.dumps(result));return 1
    k=ctypes.WinDLL('kernel32',use_last_error=True)
    k.CreateJobObjectW.argtypes=[ctypes.c_void_p,wintypes.LPCWSTR];k.CreateJobObjectW.restype=wintypes.HANDLE
    k.SetInformationJobObject.argtypes=[wintypes.HANDLE,ctypes.c_int,ctypes.c_void_p,wintypes.DWORD];k.SetInformationJobObject.restype=wintypes.BOOL
    k.AssignProcessToJobObject.argtypes=[wintypes.HANDLE,wintypes.HANDLE];k.AssignProcessToJobObject.restype=wintypes.BOOL
    k.QueryInformationJobObject.argtypes=[wintypes.HANDLE,ctypes.c_int,ctypes.c_void_p,wintypes.DWORD,ctypes.c_void_p];k.QueryInformationJobObject.restype=wintypes.BOOL
    k.TerminateJobObject.argtypes=[wintypes.HANDLE,wintypes.UINT];k.TerminateJobObject.restype=wintypes.BOOL
    k.CloseHandle.argtypes=[wintypes.HANDLE];k.CloseHandle.restype=wintypes.BOOL
    job=k.CreateJobObjectW(None,None); process=None; started=time.monotonic()
    port=None;notification_thread=None;notification_stop=threading.Event();notifications=[];notification_errors=[]
    try:
        if not job:raise ctypes.WinError(ctypes.get_last_error())
        limits=EXT();limits.BasicLimitInformation.LimitFlags=0x100|0x200|0x2000;limits.ProcessMemoryLimit=CAP;limits.JobMemoryLimit=CAP
        if not k.SetInformationJobObject(job,9,ctypes.byref(limits),ctypes.sizeof(limits)):raise ctypes.WinError(ctypes.get_last_error())
        if CAPTURE_JOB_NOTIFICATIONS:
            k.CreateIoCompletionPort.argtypes=[wintypes.HANDLE,wintypes.HANDLE,ctypes.c_size_t,wintypes.DWORD];k.CreateIoCompletionPort.restype=wintypes.HANDLE
            k.GetQueuedCompletionStatus.argtypes=[wintypes.HANDLE,ctypes.POINTER(wintypes.DWORD),ctypes.POINTER(ctypes.c_size_t),ctypes.POINTER(ctypes.c_void_p),wintypes.DWORD];k.GetQueuedCompletionStatus.restype=wintypes.BOOL
            port=k.CreateIoCompletionPort(wintypes.HANDLE(-1),None,0,1)
            if not port:raise ctypes.WinError(ctypes.get_last_error())
            association=COMPLETION_ASSOCIATION(0x59494D4D,port)
            if not k.SetInformationJobObject(job,7,ctypes.byref(association),ctypes.sizeof(association)):raise ctypes.WinError(ctypes.get_last_error())
            def collect_notifications():
                names={1:'END_OF_JOB_TIME',2:'END_OF_PROCESS_TIME',3:'ACTIVE_PROCESS_LIMIT',4:'ACTIVE_PROCESS_ZERO',6:'NEW_PROCESS',7:'EXIT_PROCESS',8:'ABNORMAL_EXIT_PROCESS',9:'PROCESS_MEMORY_LIMIT',10:'JOB_MEMORY_LIMIT',11:'NOTIFICATION_LIMIT'}
                with (OUT/'job-notifications.jsonl').open('w') as f:
                    while True:
                        message=wintypes.DWORD();key=ctypes.c_size_t();pid=ctypes.c_void_p()
                        received=k.GetQueuedCompletionStatus(port,ctypes.byref(message),ctypes.byref(key),ctypes.byref(pid),100)
                        if received:
                            event={'elapsedSeconds':time.monotonic()-started,'messageId':message.value,'message':names.get(message.value,'UNKNOWN'),'processId':pid.value,'completionKey':key.value}
                            notifications.append(event);f.write(json.dumps(event)+'\n');f.flush()
                        else:
                            error=ctypes.get_last_error()
                            if error!=258:notification_errors.append({'windowsError':error});return
                            if notification_stop.is_set():return
            notification_thread=threading.Thread(target=collect_notifications,daemon=True);notification_thread.start()
        if PRE_LAUNCH_CHECK is not None:
            PRE_LAUNCH_CHECK(started)
            if time.monotonic()-started>=TIMEOUT:raise RuntimeError('TIMEOUT_120_SECONDS')
        # Recheck just before launch; parent itself has no torch/model allocation.
        if psutil.virtual_memory().available<START:raise RuntimeError(f'AVAILABLE_RAM_BELOW_START_BUDGET_BEFORE_LAUNCH:{START}')
        with (OUT/'stdout.log').open('w') as stdout,(OUT/'stderr.log').open('w') as stderr,(OUT/'memory-timeline.jsonl').open('w') as timeline:
            process=subprocess.Popen([sys.executable,WORKER_ENTRY,'--worker','--run-id',OUT.name],stdout=stdout,stderr=stderr,cwd=ROOT)
            result['workerLaunched']=True;result['workerPid']=process.pid
            if not k.AssignProcessToJobObject(job,wintypes.HANDLE(int(process._handle))):raise ctypes.WinError(ctypes.get_last_error())
            write('job-limits.json',{'processCommitCapBytes':CAP,'aggregateJobCommitCapBytes':CAP,'killOnJobClose':True,'launcherPid':process.pid,'scope':'owned worker and descendants only','completionPortAttached':CAPTURE_JOB_NOTIFICATIONS})
            (OUT/'release-worker').touch()
            p=psutil.Process(process.pid)
            while process.poll() is None:
                # A Windows venv launcher may create the real Python child.
                # Track the PID announced by the worker, not the launcher.
                if (OUT/'actual-worker.json').exists():
                    actual=json.loads((OUT/'actual-worker.json').read_text())['pid']
                    if p.pid!=actual:
                        p=psutil.Process(actual);result['measuredWorkerPid']=actual
                elapsed=time.monotonic()-started; available=psutil.virtual_memory().available
                try:
                    launcher=psutil.Process(process.pid)
                    owned={proc.pid:proc for proc in [launcher]+launcher.children(recursive=True)}
                    owned[p.pid]=p
                    members=[]
                    for proc in owned.values():
                        try:
                            mem=proc.memory_info();members.append({'pid':proc.pid,'rssBytes':mem.rss,'privateBytes':getattr(mem,'private',0)})
                        except psutil.NoSuchProcess:pass
                except psutil.NoSuchProcess:break
                sample={'elapsedSeconds':elapsed,'availableRamBytes':available,'rssBytes':sum(m['rssBytes'] for m in members),
                        'privateBytes':sum(m['privateBytes'] for m in members),'processes':members}
                sample.update(commit_sample())
                result['minimumSystemCommitHeadroomBytes']=min(result.get('minimumSystemCommitHeadroomBytes',sample['systemCommitHeadroomBytes']),sample['systemCommitHeadroomBytes'])
                timeline.write(json.dumps(sample)+'\n');timeline.flush()
                result['minimumAvailableRamBytes']=min(result['minimumAvailableRamBytes'],available)
                result['peakWorkerRssBytes']=max(result['peakWorkerRssBytes'],sample['rssBytes'])
                result['peakWorkerPrivateBytes']=max(result['peakWorkerPrivateBytes'],sample['privateBytes'])
                limit_event=next((n for n in notifications if n['messageId'] in [9,10,11]),None)
                reason=f'TIMEOUT_{TIMEOUT}_SECONDS' if elapsed>=TIMEOUT else 'AVAILABLE_RAM_BELOW_2_GIB' if available<RESERVE else f'WORKER_MEMORY_ABOVE_CAP:{CAP}' if max(sample['rssBytes'],sample['privateBytes'])>CAP else 'WINDOWS_JOB_LIMIT_NOTIFICATION:'+limit_event['message'] if limit_event else 'JOB_NOTIFICATION_CAPTURE_FAILED' if notification_errors else None
                if reason:
                    result['abortReason']=reason;k.TerminateJobObject(job,1);break
                time.sleep(.1)
            process.wait(timeout=5);result['exitCode']=process.returncode
        if (OUT/'worker-result.json').exists():
            wr=json.loads((OUT/'worker-result.json').read_text());result['workerResult']=wr
            for key in ['peakXpuAllocatedBytes','peakXpuReservedBytes']:
                result[key]=wr.get(key)
            result['status']=SUCCESS_STATUS if wr['status']==SUCCESS_STATUS and process.returncode==0 and not result['abortReason'] else 'aborted_or_failed'
            if result['status']!=SUCCESS_STATUS and not result['abortReason']:result['abortReason']=wr.get('error','WORKER_FAILED')
        else:
            result['status']='aborted_or_failed';result['abortReason']=result['abortReason'] or 'WORKER_EXITED_WITHOUT_RESULT_POSSIBLE_JOB_MEMORY_CAP'
    except Exception as e:
        result.update(status='aborted_or_failed',abortReason=type(e).__name__+': '+str(e))
        if process is not None and process.poll() is None:process.kill();process.wait(timeout=5)
    finally:
        if job:
            accounting=EXT()
            if k.QueryInformationJobObject(job,9,ctypes.byref(accounting),ctypes.sizeof(accounting),None):
                result['kernelPeakJobCommitBytes']=accounting.PeakJobMemoryUsed
                result['kernelPeakSingleProcessCommitBytes']=accounting.PeakProcessMemoryUsed
            k.CloseHandle(job)
        if notification_thread is not None:
            notification_stop.set();notification_thread.join(timeout=.5)
        if port:k.CloseHandle(port)
        if CAPTURE_JOB_NOTIFICATIONS:
            result['jobNotifications']=notifications;result['jobNotificationErrors']=notification_errors
            result['notificationCaveat']='Memory-limit notification delivery is not guaranteed; absence alone does not prove no cap event.'
        # Last flushed checkpoints retain allocator observations if the parent killed the worker.
        if (OUT/'checkpoints.jsonl').exists():
            for line in (OUT/'checkpoints.jsonl').read_text().splitlines():
                c=json.loads(line)
                result['minimumAvailableRamBytes']=min(result['minimumAvailableRamBytes'],c['availableRamBytes'])
                result['peakWorkerRssBytes']=max(result['peakWorkerRssBytes'],c['rssBytes'])
                result['peakWorkerPrivateBytes']=max(result['peakWorkerPrivateBytes'],c['privateBytes'] or 0)
                for key in ['peakXpuAllocatedBytes','peakXpuReservedBytes']:
                    if key in c:result[key]=max(result[key] or 0,c[key])
        if (OUT/'xpu-timeline.jsonl').exists():
            for line in (OUT/'xpu-timeline.jsonl').read_text().splitlines():
                try:c=json.loads(line)
                except json.JSONDecodeError:continue
                for key in ['peakXpuAllocatedBytes','peakXpuReservedBytes']:
                    result[key]=max(result[key] or 0,c[key])
        result['elapsedSeconds']=round(time.monotonic()-started,3)
        result['availableRamAfterWorkerExitBytes']=psutil.virtual_memory().available
        result['peakCaveat']='RSS/private/system RAM sampled every 100 ms across owned process tree; sums may double-count shared pages. Job peak commit is a kernel high-water mark. XPU peaks are allocator counters up to last persisted observation if aborted. Job commit cap excludes GPU driver/shared allocations.'
        write('result.json',result);print(json.dumps(result,indent=2))
    return 0 if result['status']==SUCCESS_STATUS else 1

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--worker',action='store_true');parser.add_argument('--run-id',choices=['reference-memory-diagnostic-v1','reference-memory-diagnostic-v2'],default='reference-memory-diagnostic-v1');args=parser.parse_args()
    OUT=OUT.parent/args.run_id
    sys.exit(worker() if args.worker else supervise())
