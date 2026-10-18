import argparse
import json
import os
import time
from pathlib import Path

import psutil

from runtime_contract import exc_message, normalize_path, utc_now, write_json


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--output", required=True)
    return parser.parse_args()


def snapshot():
    system = psutil.virtual_memory()
    process = psutil.Process(os.getpid()).memory_info()
    return {"systemRam": {"totalBytes": system.total, "availableBytes": system.available}, "processMemory": {"rssBytes": process.rss, "vmsBytes": process.vms}, "gpuMemoryTelemetry": "NOT_AVAILABLE"}


def directory_size(root):
    return sum(path.stat().st_size for path in Path(root).rglob("*") if path.is_file())


def main():
    args = parse_args()
    config = json.loads(Path(args.config).read_text(encoding="utf-8"))
    result = {"status": "FAILED", "startedAt": utc_now(), "backend": config["backend"], "device": config["device"], "resourceTelemetry": {"beforeLoad": snapshot()}, "modelCacheSizeBytes": directory_size(config["packagePath"]), "productionEligible": False, "productionExecutionEnabled": False, "scene3ExecutionEnabled": False, "candidate5GenerationEnabled": False, "identityConditioningEnabled": False, "networkCalls": 0, "blockers": []}
    try:
        from optimum.intel import OVStableDiffusionPipeline
        load_started = time.perf_counter()
        pipeline = OVStableDiffusionPipeline.from_pretrained(config["packagePath"], compile=False, device="GPU", local_files_only=True)
        pipeline.reshape(batch_size=1, height=256, width=256, num_images_per_prompt=1)
        result["loadDurationMs"] = round((time.perf_counter() - load_started) * 1000, 3)
        result["resourceTelemetry"]["afterLoad"] = snapshot()
        result["resourceTelemetry"]["beforeCompile"] = snapshot()
        compile_started = time.perf_counter()
        pipeline.compile()
        result["compileDurationMs"] = round((time.perf_counter() - compile_started) * 1000, 3)
        result["resourceTelemetry"]["afterCompile"] = snapshot()
        from openvino import Core
        core = Core()
        result["openvinoDevice"] = {
            "availableDevices": list(core.available_devices),
            "fullDeviceName": str(core.get_property("GPU", "FULL_DEVICE_NAME")),
        }
        result["status"] = "PASS"
        result["scheduler"] = pipeline.scheduler.__class__.__name__
    except Exception as error:
        result["blockers"] = [exc_message(error)]
    result["completedAt"] = utc_now()
    write_json(args.output, result)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
