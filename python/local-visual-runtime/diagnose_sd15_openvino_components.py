import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

from runtime_contract import (
    NOT_AVAILABLE,
    exc_message,
    file_sha256,
    global_memory_status,
    normalize_path,
    process_memory_status,
    utc_now,
    write_json,
)


COMPONENT_ORDER = ["text_encoder", "vae_encoder", "vae_decoder", "unet"]


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--component")
    parser.add_argument("--checkpoint-dir")
    parser.add_argument("--child-result")
    return parser.parse_args()


def write_checkpoint(checkpoint_dir, component, stage, extra=None):
    entry = {
        "componentId": component,
        "stage": stage,
        "timestamp": utc_now(),
        "systemMemory": global_memory_status(),
        "processMemory": process_memory_status(),
    }
    if extra:
        entry.update(extra)
    target = Path(checkpoint_dir) / f"{component}_checkpoints.json"
    history = []
    if target.exists():
        history = json.loads(target.read_text(encoding="utf-8"))
    history.append(entry)
    write_json(target, history)
    return entry


def component_paths(package_path, component):
    root = Path(package_path) / component
    return {
        "componentPath": normalize_path(root),
        "xmlPath": normalize_path(root / "openvino_model.xml"),
        "binPath": normalize_path(root / "openvino_model.bin"),
        "configPath": normalize_path(root / "config.json"),
    }


def model_inventory(model):
    def describe(port):
        partial_shape = str(port.partial_shape)
        return {
            "name": port.get_any_name(),
            "shape": partial_shape,
            "elementType": port.get_element_type().get_type_name(),
            "dynamic": "?" in partial_shape or "-1" in partial_shape,
        }

    return {
        "inputs": [describe(port) for port in model.inputs],
        "outputs": [describe(port) for port in model.outputs],
    }


def safe_property(core, device, key):
    try:
        return str(core.get_property(device, key))
    except Exception:
        return NOT_AVAILABLE


def run_child(args, config):
    component = args.component
    checkpoint_dir = args.checkpoint_dir
    result = {
        "componentId": component,
        "startedAt": utc_now(),
        "device": config["device"],
        "modelReadResult": "NOT_RUN",
        "compileResult": "NOT_RUN",
        "compileDurationMs": NOT_AVAILABLE,
        "exitCode": 0,
        "lastCheckpoint": "NOT_STARTED",
    }
    try:
        write_checkpoint(checkpoint_dir, component, "PROCESS_STARTED")
        result["lastCheckpoint"] = "PROCESS_STARTED"
        paths = component_paths(config["packagePath"], component)
        result["componentPaths"] = paths
        required = [paths["xmlPath"], paths["binPath"], paths["configPath"]]
        if not all(Path(entry).is_file() for entry in required):
            raise FileNotFoundError("COMPONENT_MODEL_FILES_MISSING")
        result["fileInventory"] = {
            "xmlBytes": Path(paths["xmlPath"]).stat().st_size,
            "binBytes": Path(paths["binPath"]).stat().st_size,
            "configSha256": file_sha256(paths["configPath"]),
            "modelXmlSha256": file_sha256(paths["xmlPath"]),
        }
        write_checkpoint(checkpoint_dir, component, "MODEL_FILES_VERIFIED", result["fileInventory"])
        result["lastCheckpoint"] = "MODEL_FILES_VERIFIED"

        from openvino import Core

        core = Core()
        result["openVinoEvidence"] = {
            "availableDevices": list(core.available_devices),
            "fullDeviceName": safe_property(core, config["device"], "FULL_DEVICE_NAME"),
            "driverVersion": safe_property(core, config["device"], "DRIVER_VERSION"),
        }
        write_checkpoint(checkpoint_dir, component, "OV_MODEL_READ_STARTED")
        result["lastCheckpoint"] = "OV_MODEL_READ_STARTED"
        model = core.read_model(paths["xmlPath"], paths["binPath"])
        result["modelReadResult"] = "PASS"
        result["modelInventory"] = model_inventory(model)
        result["memoryAfterModelRead"] = global_memory_status()
        write_checkpoint(checkpoint_dir, component, "OV_MODEL_READ_COMPLETED")
        result["lastCheckpoint"] = "OV_MODEL_READ_COMPLETED"

        result["memoryBeforeCompile"] = global_memory_status()
        result["processMemoryBeforeCompile"] = process_memory_status()
        write_checkpoint(checkpoint_dir, component, "COMPILE_STARTED")
        result["lastCheckpoint"] = "COMPILE_STARTED"
        started = time.perf_counter()
        core.compile_model(model, config["device"])
        result["compileDurationMs"] = round((time.perf_counter() - started) * 1000, 3)
        result["compileResult"] = "PASS"
        result["memoryAfterCompile"] = global_memory_status()
        result["processMemoryAfterCompile"] = process_memory_status()
        write_checkpoint(checkpoint_dir, component, "COMPILE_COMPLETED")
        result["lastCheckpoint"] = "COMPILE_COMPLETED"
        write_checkpoint(checkpoint_dir, component, "PROCESS_EXITING")
        result["lastCheckpoint"] = "PROCESS_EXITING"
    except Exception as error:
        result["error"] = exc_message(error)
        result["memoryAtFailure"] = global_memory_status()
        result["processMemoryAtFailure"] = process_memory_status()
        write_checkpoint(checkpoint_dir, component, "PROCESS_EXITING", {"error": result["error"]})
        result["lastCheckpoint"] = "PROCESS_EXITING"
    result["completedAt"] = utc_now()
    write_json(args.child_result, result)
    print(json.dumps(result, indent=2))


def read_last_checkpoint(checkpoint_dir, component):
    target = Path(checkpoint_dir) / f"{component}_checkpoints.json"
    if not target.exists():
        return "NOT_STARTED"
    entries = json.loads(target.read_text(encoding="utf-8"))
    meaningful_entries = [entry for entry in entries if entry["stage"] != "PROCESS_EXITING"]
    return meaningful_entries[-1]["stage"] if meaningful_entries else "NOT_STARTED"


def windows_event_evidence():
    return {"status": NOT_AVAILABLE, "reason": "NOT_QUERIED_FROM_COMPONENT_CHILDREN"}


def run_parent(args, config):
    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    checkpoint_dir = output_path.parent / "checkpoints"
    checkpoint_dir.mkdir(parents=True, exist_ok=True)
    logs_dir = output_path.parent / "openvino_logs"
    logs_dir.mkdir(parents=True, exist_ok=True)
    results = []
    first_failure = None
    last_successful_checkpoint = "NOT_STARTED"

    for component in COMPONENT_ORDER:
        child_result_path = output_path.parent / f"{component}_result.json"
        command = [sys.executable, __file__, "--config", args.config, "--output", args.output, "--component", component, "--checkpoint-dir", str(checkpoint_dir), "--child-result", str(child_result_path)]
        env = {**os.environ, "OPENVINO_LOG_LEVEL": "DEBUG"}
        process = subprocess.run(command, capture_output=True, text=True, env=env)
        (logs_dir / f"{component}_stdout.log").write_text(process.stdout or "", encoding="utf-8")
        (logs_dir / f"{component}_stderr.log").write_text(process.stderr or "", encoding="utf-8")
        if child_result_path.exists():
            child_result = json.loads(child_result_path.read_text(encoding="utf-8"))
        else:
            child_result = {
                "componentId": component,
                "modelReadResult": "UNKNOWN",
                "compileResult": "UNKNOWN",
                "error": "CHILD_TERMINATED_WITHOUT_RESULT",
            }
        child_result["exitCode"] = process.returncode
        child_result["lastCheckpoint"] = read_last_checkpoint(checkpoint_dir, component)
        child_result["nativeProcessEvidence"] = {
            "stdoutPath": normalize_path(logs_dir / f"{component}_stdout.log"),
            "stderrPath": normalize_path(logs_dir / f"{component}_stderr.log"),
            "terminatedWithoutResult": not child_result_path.exists(),
        }
        write_json(child_result_path, child_result)
        results.append(child_result)
        if child_result.get("compileResult") == "PASS" and process.returncode == 0:
            last_successful_checkpoint = f"{component}:COMPILE_COMPLETED"
            continue
        first_failure = child_result
        break

    if first_failure:
        checkpoint = first_failure.get("lastCheckpoint", "NOT_STARTED")
        classification = (
            f"{first_failure['componentId'].upper()}_GPU_COMPILE_FAILURE"
            if checkpoint == "COMPILE_STARTED"
            else "UNKNOWN_NATIVE_TERMINATION"
        )
        confidence = "STRONG_EVIDENCE" if checkpoint == "COMPILE_STARTED" else "UNRESOLVED"
        status = "OPENVINO_SD15_COMPILE_ROOT_CAUSE_IDENTIFIED" if confidence == "STRONG_EVIDENCE" else "OPENVINO_SD15_COMPILE_FAILURE_UNRESOLVED"
    else:
        classification = "UNKNOWN_NATIVE_TERMINATION"
        confidence = "UNRESOLVED"
        status = "OPENVINO_SD15_COMPILE_FAILURE_UNRESOLVED"

    summary = {
        "diagnosticId": "sd15_openvino_component_compile_diagnostic_v1",
        "packageId": config["packageId"],
        "packageRevision": config["packageRevision"],
        "runtimeVersions": config["runtimeVersions"],
        "device": config["device"],
        "componentCompileOrder": COMPONENT_ORDER,
        "componentResults": results,
        "individualComponentCompilation": "PASS" if not first_failure else "FAIL",
        "lastSuccessfulCheckpoint": last_successful_checkpoint,
        "firstFailedComponent": first_failure.get("componentId") if first_failure else None,
        "firstFailedStage": first_failure.get("lastCheckpoint") if first_failure else None,
        "rootCauseClassification": classification,
        "rootCauseConfidence": confidence,
        "memoryEvidence": [entry.get("memoryBeforeCompile", entry.get("memoryAtFailure", NOT_AVAILABLE)) for entry in results],
        "nativeProcessEvidence": [entry.get("nativeProcessEvidence") for entry in results],
        "openvinoEvidence": [entry.get("openVinoEvidence", NOT_AVAILABLE) for entry in results],
        "windowsEvidence": windows_event_evidence(),
        "recommendedRemediationClass": "PIPELINE_LEVEL_COMPILE_RESIDENCY_DIAGNOSTICS",
        "status": status,
        "networkCalls": 0,
        "modelDownloads": 0,
        "imageGenerations": 0,
        "productionFrameGenerations": 0,
        **config["productionLocks"],
        "completedAt": utc_now(),
    }
    write_json(output_path, summary)
    write_json(output_path.parent / "memory_timeline.json", {"entries": summary["memoryEvidence"]})
    write_json(output_path.parent / "windows_event_evidence.json", summary["windowsEvidence"])
    print(json.dumps(summary, indent=2))


def main():
    args = parse_args()
    config = json.loads(Path(args.config).read_text(encoding="utf-8"))
    if args.component:
        run_child(args, config)
    else:
        run_parent(args, config)


if __name__ == "__main__":
    main()
