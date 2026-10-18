import ctypes
import hashlib
import json
import os
import sys
from ctypes import wintypes
from datetime import datetime, timezone
from pathlib import Path


NOT_AVAILABLE = "NOT_AVAILABLE"


class MEMORYSTATUSEX(ctypes.Structure):
    _fields_ = [
        ("dwLength", wintypes.DWORD),
        ("dwMemoryLoad", wintypes.DWORD),
        ("ullTotalPhys", ctypes.c_ulonglong),
        ("ullAvailPhys", ctypes.c_ulonglong),
        ("ullTotalPageFile", ctypes.c_ulonglong),
        ("ullAvailPageFile", ctypes.c_ulonglong),
        ("ullTotalVirtual", ctypes.c_ulonglong),
        ("ullAvailVirtual", ctypes.c_ulonglong),
        ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
    ]


class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("cb", wintypes.DWORD),
        ("PageFaultCount", wintypes.DWORD),
        ("PeakWorkingSetSize", ctypes.c_size_t),
        ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
        ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t),
        ("PeakPagefileUsage", ctypes.c_size_t),
    ]


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def load_json(path_value):
    with open(path_value, "r", encoding="utf-8") as handle:
        return json.load(handle)


def write_json(path_value, value):
    output_path = Path(path_value)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as handle:
        json.dump(value, handle, indent=2)
        handle.write("\n")


def file_sha256(path_value):
    digest = hashlib.sha256()
    with open(path_value, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def global_memory_status():
    status = MEMORYSTATUSEX()
    status.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
    if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status)):
        return {
            "memoryLoadPercent": NOT_AVAILABLE,
            "totalPhysBytes": NOT_AVAILABLE,
            "availPhysBytes": NOT_AVAILABLE,
            "totalPageFileBytes": NOT_AVAILABLE,
            "availPageFileBytes": NOT_AVAILABLE,
        }
    return {
        "memoryLoadPercent": int(status.dwMemoryLoad),
        "totalPhysBytes": int(status.ullTotalPhys),
        "availPhysBytes": int(status.ullAvailPhys),
        "totalPageFileBytes": int(status.ullTotalPageFile),
        "availPageFileBytes": int(status.ullAvailPageFile),
    }


def process_memory_status():
    counters = PROCESS_MEMORY_COUNTERS()
    counters.cb = ctypes.sizeof(PROCESS_MEMORY_COUNTERS)
    process_handle = ctypes.windll.kernel32.GetCurrentProcess()
    if not ctypes.windll.psapi.GetProcessMemoryInfo(
        process_handle, ctypes.byref(counters), counters.cb
    ):
        return {
            "workingSetBytes": NOT_AVAILABLE,
            "peakWorkingSetBytes": NOT_AVAILABLE,
            "pagefileUsageBytes": NOT_AVAILABLE,
        }
    return {
        "workingSetBytes": int(counters.WorkingSetSize),
        "peakWorkingSetBytes": int(counters.PeakWorkingSetSize),
        "pagefileUsageBytes": int(counters.PagefileUsage),
    }


def exc_message(error):
    return f"{type(error).__name__}: {error}"


def print_json_and_exit(payload, code=0):
    sys.stdout.write(json.dumps(payload, indent=2))
    sys.stdout.write("\n")
    raise SystemExit(code)


def ensure_runtime_label(path_value, label):
    sidecar_path = Path(f"{path_value}.metadata.json")
    write_json(
        sidecar_path,
        {
            "label": label,
            "createdAt": utc_now(),
        },
    )
    return str(sidecar_path)


def normalize_path(path_value):
    return str(Path(path_value).resolve())


def env_copy():
    return {key: value for key, value in os.environ.items()}
