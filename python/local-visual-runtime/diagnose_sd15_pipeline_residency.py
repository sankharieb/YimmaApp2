import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

import psutil

from runtime_contract import exc_message, file_sha256, normalize_path, utc_now, write_json


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--output-root", required=True)
    parser.add_argument("--child", action="store_true")
    parser.add_argument("--order-name", default="primary")
    parser.add_argument("--order-json")
    parser.add_argument("--attempt-pipeline", action="store_true")
    return parser.parse_args()


def memory_snapshot():
    system = psutil.virtual_memory()
    process = psutil.Process(os.getpid()).memory_info()
    return {
        "processMemory": {"rssBytes": process.rss, "vmsBytes": process.vms},
        "systemMemory": {
            "totalBytes": system.total,
            "availableBytes": system.available,
            "usedBytes": system.used,
            "percent": system.percent,
        },
        "gpuMemoryTelemetryStatus": "NOT_AVAILABLE",
    }


def write_checkpoint(path_value, stage_id, status="PASS", error=None, extra=None):
    entry = {
        "stageId": stage_id,
        "startedAt": utc_now(),
        "completedAt": utc_now(),
        "status": status,
        **memory_snapshot(),
        "checkpointReached": stage_id,
        "error": error,
    }
    if extra:
        entry.update(extra)
    history = []
    target = Path(path_value)
    if target.exists():
        history = json.loads(target.read_text(encoding="utf-8"))
    history.append(entry)
    write_json(target, history)
    return entry


def component_paths(package_path, component_id):
    component_path = Path(package_path) / component_id
    return {
        "componentPath": normalize_path(component_path),
        "xmlPath": normalize_path(component_path / "openvino_model.xml"),
        "binPath": normalize_path(component_path / "openvino_model.bin"),
        "configPath": normalize_path(component_path / "config.json"),
    }


def validate_locks(config):
    locks = config.get("productionLocks", {})
    if any(value is not False for value in locks.values()):
        raise RuntimeError("DIAGNOSTIC_PRODUCTION_LOCKS_MUST_REMAIN_FALSE")
    return locks


def validate_package(config):
    report_path = Path(config["packageIntegrityReportPath"])
    if not report_path.is_file():
        raise RuntimeError("PACKAGE_INTEGRITY_REPORT_MISSING")
    report = json.loads(report_path.read_text(encoding="utf-8"))
    integrity = report.get("integrity", report)
    if integrity.get("status") != "PASS" or not integrity.get("loadEligible"):
        raise RuntimeError("PACKAGE_INTEGRITY_GATE_FAILED")
    if not Path(config["packagePath"]).is_dir():
        raise RuntimeError("PACKAGE_PATH_MISSING")
    return {"integrityReportPath": normalize_path(report_path), "packageIntegrityStatus": integrity["status"]}


def safe_property(core, device, key):
    try:
        return str(core.get_property(device, key))
    except Exception:
        return "NOT_AVAILABLE"


def component_stage_ids(component_id):
    return f"{component_id.upper()}_MODEL_READ", f"{component_id.upper()}_COMPILED_GPU"


def execute_child(args, config):
    output_root = Path(args.output_root)
    output_root.mkdir(parents=True, exist_ok=True)
    checkpoint_path = output_root / f"{args.order_name}_checkpoints.json"
    result_path = output_root / f"{args.order_name}_result_v1.json"
    order = json.loads(args.order_json)
    result = {
        "diagnosticId": config["diagnosticId"],
        "orderName": args.order_name,
        "componentOrder": order,
        "pid": os.getpid(),
        "startedAt": utc_now(),
        "stages": [],
        "allComponentsCompiled": False,
        "allComponentsResident": False,
        "pipelineConstructed": False,
        "pipelineCompileReady": False,
        "firstFailedStage": None,
        "error": None,
        "productionLocks": validate_locks(config),
        "networkCalls": 0,
        "modelDownloads": 0,
        "inferenceCalls": 0,
        "imageGenerations": 0,
    }

    def checkpoint(stage_id, status="PASS", error=None, extra=None):
        entry = write_checkpoint(checkpoint_path, stage_id, status, error, extra)
        result["stages"].append(entry)
        return entry

    try:
        checkpoint("PROCESS_STARTED")
        checkpoint("PACKAGE_VALIDATED", extra=validate_package(config))

        from openvino import Core

        core = Core()
        checkpoint("OPENVINO_CORE_CREATED", extra={
            "availableDevices": list(core.available_devices),
            "fullDeviceName": safe_property(core, config["device"], "FULL_DEVICE_NAME"),
        })
        compiled_components = []
        models = []
        for component_id in order:
            paths = component_paths(config["packagePath"], component_id)
            required_paths = (paths["xmlPath"], paths["binPath"], paths["configPath"])
            if not all(Path(value).is_file() for value in required_paths):
                raise RuntimeError(f"COMPONENT_MODEL_FILES_MISSING:{component_id}")
            read_stage, compile_stage = component_stage_ids(component_id)
            checkpoint(read_stage + "_STARTED", status="STARTED", extra={"componentPaths": paths})
            model = core.read_model(paths["xmlPath"], paths["binPath"])
            models.append(model)
            checkpoint(read_stage, extra={
                "componentId": component_id,
                "xmlBytes": Path(paths["xmlPath"]).stat().st_size,
                "binBytes": Path(paths["binPath"]).stat().st_size,
                "configSha256": file_sha256(paths["configPath"]),
            })
            checkpoint(compile_stage + "_STARTED", status="STARTED", extra={"componentId": component_id})
            compile_started = time.perf_counter()
            compiled_components.append(core.compile_model(model, config["device"]))
            checkpoint(compile_stage, extra={
                "componentId": component_id,
                "compileDurationMs": round((time.perf_counter() - compile_started) * 1000, 3),
                "compiledComponentRetained": True,
            })

        result["allComponentsCompiled"] = True
        result["allComponentsResident"] = len(compiled_components) == len(order)
        checkpoint("COMBINED_COMPONENT_RESIDENCY_REACHED", extra={
            "compiledComponentCount": len(compiled_components),
            "allComponentsResident": result["allComponentsResident"],
        })

        if args.attempt_pipeline:
            checkpoint("PIPELINE_CONSTRUCTION_STARTED", status="STARTED")
            try:
                from optimum.intel import OVStableDiffusionPipeline
            except Exception:
                from optimum.intel.openvino import OVStableDiffusionPipeline

            pipeline = OVStableDiffusionPipeline.from_pretrained(
                config["packagePath"], compile=False, device=config["device"], local_files_only=True
            )
            result["pipelineConstructed"] = True
            checkpoint("PIPELINE_CONSTRUCTION_COMPLETED")
            checkpoint("PIPELINE_COMPILE_READINESS_STARTED", status="STARTED")
            pipeline.compile()
            result["pipelineCompileReady"] = True
            checkpoint("PIPELINE_COMPILE_READINESS_COMPLETED")

        result["finalStatus"] = "PASS"
    except Exception as error:
        result["error"] = exc_message(error)
        result["firstFailedStage"] = result["stages"][-1]["stageId"] if result["stages"] else "PROCESS_STARTED"
        checkpoint("PROCESS_EXCEPTION", status="FAIL", error=result["error"])
        result["finalStatus"] = "PYTHON_EXCEPTION"
    result["completedAt"] = utc_now()
    result["finalMemory"] = memory_snapshot()
    write_json(result_path, result)
    print(json.dumps(result, indent=2))


def read_last_checkpoint(path_value):
    target = Path(path_value)
    if not target.exists():
        return "NOT_STARTED"
    history = json.loads(target.read_text(encoding="utf-8"))
    return history[-1]["checkpointReached"] if history else "NOT_STARTED"


def run_child_process(args, config, order_name, order, attempt_pipeline):
    output_root = Path(args.output_root)
    output_root.mkdir(parents=True, exist_ok=True)
    logs_dir = output_root / "logs"
    logs_dir.mkdir(parents=True, exist_ok=True)
    result_path = output_root / f"{order_name}_result_v1.json"
    checkpoint_path = output_root / f"{order_name}_checkpoints.json"
    command = [
        sys.executable, __file__, "--config", args.config, "--output-root", args.output_root,
        "--child", "--order-name", order_name, "--order-json", json.dumps(order),
    ]
    if attempt_pipeline:
        command.append("--attempt-pipeline")
    started = time.perf_counter()
    process = subprocess.run(command, capture_output=True, text=True, env={**os.environ})
    stdout_path = logs_dir / f"{order_name}_stdout.log"
    stderr_path = logs_dir / f"{order_name}_stderr.log"
    stdout_path.write_text(process.stdout or "", encoding="utf-8")
    stderr_path.write_text(process.stderr or "", encoding="utf-8")
    final_json_written = result_path.exists()
    result = json.loads(result_path.read_text(encoding="utf-8")) if final_json_written else {}
    python_exception = result.get("finalStatus") == "PYTHON_EXCEPTION"
    if python_exception:
        survival = "PYTHON_EXCEPTION"
    elif process.returncode == 0 and final_json_written:
        survival = "NORMAL_EXIT"
    else:
        survival = "NATIVE_PROCESS_TERMINATION"
    survival_report = {
        "orderName": order_name,
        "command": command,
        "exitCode": process.returncode,
        "processSurvival": survival,
        "lastDurableCheckpoint": read_last_checkpoint(checkpoint_path),
        "stdoutPath": normalize_path(stdout_path),
        "stderrPath": normalize_path(stderr_path),
        "elapsedDurationMs": round((time.perf_counter() - started) * 1000, 3),
        "finalJsonWritten": final_json_written,
    }
    return result, survival_report


def stage_minimum_memory(results):
    entries = [stage for result in results for stage in result.get("stages", [])]
    available = [entry for entry in entries if isinstance(entry.get("systemMemory", {}).get("availableBytes"), int)]
    if not available:
        return None, None
    minimum = min(available, key=lambda entry: entry["systemMemory"]["availableBytes"])
    return minimum["systemMemory"]["availableBytes"], minimum["stageId"]


def classify_headroom(available_bytes):
    if not isinstance(available_bytes, int):
        return "RESIDENCY_MEMORY_HEADROOM_NOT_AVAILABLE"
    if available_bytes < 1024 ** 3:
        return "RESIDENCY_MEMORY_HEADROOM_CRITICAL"
    if available_bytes < 2 * 1024 ** 3:
        return "RESIDENCY_MEMORY_HEADROOM_LOW"
    return "RESIDENCY_MEMORY_HEADROOM_NORMAL"


def run_parent(args, config):
    validate_locks(config)
    output_root = Path(args.output_root)
    output_root.mkdir(parents=True, exist_ok=True)
    write_json(output_root / "pipeline_residency_request_v1.json", config)
    primary, primary_survival = run_child_process(args, config, "primary", config["componentOrders"]["primary"], True)
    results = [primary]
    survivals = [primary_survival]
    alternate_results = []
    primary_safe = primary_survival["processSurvival"] == "NORMAL_EXIT" and primary.get("allComponentsResident") and primary.get("pipelineConstructed") and primary.get("pipelineCompileReady")
    if primary_safe:
        for order_name in ("order_b", "order_c"):
            result, survival = run_child_process(args, config, order_name, config["componentOrders"][order_name], False)
            alternate_results.append(result)
            survivals.append(survival)
            results.append(result)

    min_available, min_stage = stage_minimum_memory(results)
    residency_stage = next(
        (entry for entry in primary.get("stages", []) if entry.get("stageId") == "COMBINED_COMPONENT_RESIDENCY_REACHED"),
        None,
    )
    residency_available = (residency_stage or {}).get("systemMemory", {}).get("availableBytes")
    primary_failure_stage = primary.get("firstFailedStage")
    if primary_survival["processSurvival"] == "PYTHON_EXCEPTION":
        classification, confidence = "PYTHON_EXCEPTION", "CONFIRMED"
    elif primary_survival["processSurvival"] == "NATIVE_PROCESS_TERMINATION":
        if primary_survival["lastDurableCheckpoint"] == "PIPELINE_CONSTRUCTION_STARTED":
            classification, confidence = "PIPELINE_CONSTRUCTION_NATIVE_TERMINATION", "STRONG_EVIDENCE"
        elif primary_survival["lastDurableCheckpoint"] == "PIPELINE_COMPILE_READINESS_STARTED":
            classification, confidence = "PIPELINE_COMPILE_NATIVE_TERMINATION", "STRONG_EVIDENCE"
        else:
            classification, confidence = "UNKNOWN_NATIVE_TERMINATION", "UNRESOLVED"
    elif primary.get("pipelineConstructed") and primary.get("pipelineCompileReady"):
        classification, confidence = "NO_FAILURE_REPRODUCED", "CONFIRMED"
    else:
        classification, confidence = "OPENVINO_PIPELINE_API_FAILURE", "STRONG_EVIDENCE"

    if classification == "NO_FAILURE_REPRODUCED":
        status = "OPENVINO_SD15_PIPELINE_DIAGNOSTIC_PASSED"
    elif confidence in ("CONFIRMED", "STRONG_EVIDENCE"):
        status = "OPENVINO_SD15_PIPELINE_FAILURE_ROOT_CAUSE_IDENTIFIED"
    else:
        status = "OPENVINO_SD15_PIPELINE_FAILURE_UNRESOLVED"
    summary = {
        "diagnosticId": config["diagnosticId"],
        "diagnosticVersion": "1.0.0",
        "packageId": config["packageId"],
        "packageRevision": config["packageRevision"],
        "runtimeVersions": config["runtimeVersions"],
        "backend": config["backend"],
        "device": config["device"],
        "primaryOrder": primary,
        "alternateOrders": alternate_results,
        "processSurvivalReports": survivals,
        "firstFailedStage": primary_failure_stage or (primary_survival["lastDurableCheckpoint"] if primary_survival["processSurvival"] != "NORMAL_EXIT" else None),
        "allComponentsCompiled": primary.get("allComponentsCompiled", False),
        "allComponentsResident": primary.get("allComponentsResident", False),
        "pipelineConstructed": primary.get("pipelineConstructed", False),
        "pipelineCompileReady": primary.get("pipelineCompileReady", False),
        "minimumAvailableMemoryBytes": min_available,
        "minimumAvailableMemoryStage": min_stage,
        "stage10MemorySnapshot": residency_stage.get("systemMemory") if residency_stage else None,
        "combinedResidencyAvailableMemoryBytes": residency_available,
        "combinedResidencyMemoryClassification": classify_headroom(residency_available),
        "terminationClassification": classification,
        "rootCauseConfidence": confidence,
        "finalStatus": status,
        "networkCalls": 0,
        "modelDownloads": 0,
        "inferenceCalls": 0,
        "imageGenerations": 0,
        **config["productionLocks"],
        "completedAt": utc_now(),
    }
    write_json(output_root / "primary_order_result_v1.json", primary)
    write_json(output_root / "primary_order_memory_timeline_v1.json", {"stages": primary.get("stages", [])})
    if alternate_results:
        write_json(output_root / "order_b_result_v1.json", alternate_results[0])
        write_json(output_root / "order_b_memory_timeline_v1.json", {"stages": alternate_results[0].get("stages", [])})
        write_json(output_root / "order_c_result_v1.json", alternate_results[1])
        write_json(output_root / "order_c_memory_timeline_v1.json", {"stages": alternate_results[1].get("stages", [])})
    write_json(output_root / "process_survival_report_v1.json", {"reports": survivals})
    write_json(output_root / "pipeline_residency_summary_v1.json", summary)
    print(json.dumps(summary, indent=2))


def main():
    args = parse_args()
    config = json.loads(Path(args.config).read_text(encoding="utf-8"))
    if args.child:
        execute_child(args, config)
    else:
        run_parent(args, config)


if __name__ == "__main__":
    main()
