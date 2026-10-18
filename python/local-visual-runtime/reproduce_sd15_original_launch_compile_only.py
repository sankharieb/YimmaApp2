import argparse
import json
import os
from pathlib import Path

import psutil

from runtime_contract import exc_message, normalize_path, utc_now, write_json


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--output", required=True)
    return parser.parse_args()


def telemetry():
    system = psutil.virtual_memory()
    process = psutil.Process(os.getpid()).memory_info()
    return {
        "processMemory": {"rssBytes": process.rss, "vmsBytes": process.vms},
        "systemMemory": {"totalBytes": system.total, "availableBytes": system.available, "usedBytes": system.used, "percent": system.percent},
        "gpuMemoryTelemetryStatus": "NOT_AVAILABLE",
    }


def validate_locks(config):
    if any(value is not False for value in config.get("productionLocks", {}).values()):
        raise RuntimeError("COMPILE_ONLY_REPRODUCTION_REQUIRES_FALSE_PRODUCTION_LOCKS")


def main():
    args = parse_args()
    config = json.loads(Path(args.config).read_text(encoding="utf-8"))
    validate_locks(config)
    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    result = {
        "entrypoint": "reproduce_sd15_original_launch_compile_only.py",
        "pid": os.getpid(),
        "pythonExecutable": normalize_path(os.sys.executable),
        "workingDirectory": normalize_path(os.getcwd()),
        "pythonStarted": True,
        "openvinoImported": False,
        "gpuVisible": False,
        "packageValidated": False,
        "pipelineConstructed": False,
        "pipelineCompiled": False,
        "checkpoints": [],
        "error": None,
        "networkCalls": 0,
        "modelDownloads": 0,
        "inferenceCalls": 0,
        "imageGenerations": 0,
        **config["productionLocks"],
    }

    def checkpoint(name, status="PASS", error=None):
        entry = {"checkpoint": name, "status": status, "timestamp": utc_now(), **telemetry(), "error": error}
        result["checkpoints"].append(entry)
        write_json(output_path, result)
        return entry

    try:
        checkpoint("ORIGINAL_LAUNCH_PROCESS_STARTED")
        checkpoint("ORIGINAL_LAUNCH_PYTHON_STARTED")
        integrity = json.loads(Path(config["packageIntegrityReportPath"]).read_text(encoding="utf-8")).get("integrity", {})
        if integrity.get("status") != "PASS" or integrity.get("loadEligible") is not True:
            raise RuntimeError("PACKAGE_INTEGRITY_GATE_FAILED")
        result["packageValidated"] = True
        checkpoint("PACKAGE_VALIDATION_COMPLETED")

        from openvino import Core
        result["openvinoImported"] = True
        core = Core()
        result["availableDevices"] = list(core.available_devices)
        result["gpuVisible"] = config["device"] in result["availableDevices"]
        checkpoint("OPENVINO_IMPORT_COMPLETED")

        try:
            from optimum.intel import OVStableDiffusionPipeline
        except Exception:
            from optimum.intel.openvino import OVStableDiffusionPipeline

        checkpoint("PIPELINE_LOAD_STARTED")
        checkpoint("PIPELINE_CONSTRUCTION_STARTED")
        pipeline = OVStableDiffusionPipeline.from_pretrained(config["packagePath"], compile=False, device=config["device"])
        result["pipelineConstructed"] = True
        checkpoint("PIPELINE_CONSTRUCTION_COMPLETED")
        pipeline.reshape(batch_size=1, height=int(config["height"]), width=int(config["width"]), num_images_per_prompt=int(config["numImagesPerPrompt"]))
        checkpoint("PIPELINE_LOAD_COMPLETED")
        checkpoint("PIPELINE_COMPILE_STARTED")
        pipeline.compile()
        result["pipelineCompiled"] = True
        checkpoint("PIPELINE_COMPILE_COMPLETED")
        checkpoint("ORIGINAL_LAUNCH_COMPLETED")
        result["finalStatus"] = "PASS"
    except Exception as error:
        result["error"] = exc_message(error)
        checkpoint("ORIGINAL_LAUNCH_EXCEPTION", status="FAIL", error=result["error"])
        result["finalStatus"] = "PYTHON_EXCEPTION"
    result["completedAt"] = utc_now()
    write_json(output_path, result)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
