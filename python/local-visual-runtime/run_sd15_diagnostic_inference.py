import argparse
import hashlib
import importlib.metadata
import json
import os
import sys
import time
from pathlib import Path

import psutil
from PIL import Image

from runtime_contract import exc_message, file_sha256, normalize_path, utc_now, write_json


NOT_AVAILABLE = "NOT_AVAILABLE"
EXPECTED_ID = "sd15_local_inference_6_4h_v1"
EXPECTED_ARTIFACT_TYPE = "NON_PRODUCTION_DIAGNOSTIC"


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--output-root", required=True)
    return parser.parse_args()


def stable_json(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"))


def memory_snapshot():
    process = psutil.Process(os.getpid()).memory_info()
    memory = psutil.virtual_memory()
    return {
        "systemRam": {"totalBytes": memory.total, "availableBytes": memory.available},
        "processMemory": {"rssBytes": process.rss, "vmsBytes": process.vms, "peakWorkingSetBytes": NOT_AVAILABLE},
        "gpuMemoryTelemetry": NOT_AVAILABLE,
    }


def load_json(path_value):
    return json.loads(Path(path_value).read_text(encoding="utf-8"))


def request_specification(request):
    return {
        "diagnosticId": request["diagnosticId"], "artifactType": request["artifactType"],
        "modelPackageId": request["modelPackageId"], "modelRevision": request["modelRevision"],
        "backend": request["backend"], "device": request["device"], "width": request["width"],
        "height": request["height"], "seed": request["seed"], "numInferenceSteps": request["numInferenceSteps"],
        "guidanceScale": request["guidanceScale"], "prompt": request["prompt"],
    }


def request_specification_hash(request):
    return hashlib.sha256(stable_json(request_specification(request)).encode("utf-8")).hexdigest()


def verify_request(request):
    errors = []
    if request.get("diagnosticId") != EXPECTED_ID: errors.append("DIAGNOSTIC_ID_MISMATCH")
    if request.get("artifactType") != EXPECTED_ARTIFACT_TYPE: errors.append("ARTIFACT_TYPE_INVALID")
    if request.get("modelPackageId") != "sd15_openvino_int8_official_v1": errors.append("MODEL_PACKAGE_NOT_PINNED")
    if request.get("modelRevision") != "cb4df51ea6b332962d8df636d6a4e0209c2f51e9": errors.append("MODEL_REVISION_NOT_PINNED")
    if request.get("backend") != "openvino_gpu" or request.get("device") != "GPU": errors.append("BACKEND_OR_DEVICE_INVALID")
    if request.get("width") != 256 or request.get("height") != 256: errors.append("RESOLUTION_MUST_BE_256")
    if request.get("prompt") != "simple red cube centered on a plain light background": errors.append("PROMPT_INVALID")
    if not isinstance(request.get("seed"), int): errors.append("SEED_MUST_BE_FIXED_INTEGER")
    if request.get("productionEligible") is not False or request.get("yimmaAsset") is not False or request.get("candidateFrame") is not False: errors.append("PRODUCTION_FLAGS_INVALID")
    for name in ("productionExecutionEnabled", "scene3ExecutionEnabled", "candidate5GenerationEnabled"):
        if request.get("productionLocks", {}).get(name) is not False: errors.append(f"LOCK_INVALID:{name}")
    if errors: raise RuntimeError("INVALID_DIAGNOSTIC_REQUEST:" + ",".join(errors))


def write_checkpoint(checkpoint_path, history, stage, status="PASS", error=None, extra=None):
    entry = {"checkpoint": stage, "status": status, "timestamp": utc_now(), "resourceTelemetry": memory_snapshot()}
    if error: entry["error"] = error
    if extra: entry.update(extra)
    history.append(entry)
    write_json(checkpoint_path, history)


def safe_device_properties(device):
    try:
        from openvino import Core
        core = Core()
        return {
            "availableDevices": list(core.available_devices),
            "fullDeviceName": str(core.get_property(device, "FULL_DEVICE_NAME")),
            "deviceType": str(core.get_property(device, "DEVICE_TYPE")),
        }
    except Exception as error:
        return {"status": NOT_AVAILABLE, "reason": exc_message(error)}


def validate_package(request):
    package_path = Path(request["packagePath"])
    integrity_path = Path(request["packageIntegrityReportPath"])
    if not package_path.is_dir() or not (package_path / "model_index.json").is_file():
        raise RuntimeError("LOCAL_MODEL_PACKAGE_NOT_AVAILABLE")
    report = load_json(integrity_path)
    integrity = report.get("integrity", report)
    if integrity.get("status") != "PASS" or integrity.get("loadEligible") is not True:
        raise RuntimeError("LOCAL_MODEL_PACKAGE_INTEGRITY_FAILED")
    return package_path


def main():
    args = parse_args()
    output_root = Path(args.output_root)
    output_root.mkdir(parents=True, exist_ok=True)
    checkpoint_path = output_root / "diagnostic_checkpoints_v1.json"
    execution_path = output_root / "diagnostic_execution_v1.json"
    resource_path = output_root / "diagnostic_resource_report_v1.json"
    output_path = output_root / "diagnostic_output.png"
    history = []
    request = load_json(args.config)
    specification_hash = request_specification_hash(request)
    result = {
        "diagnosticId": request.get("diagnosticId"), "artifactType": request.get("artifactType"),
        "modelPackageId": request.get("modelPackageId"), "modelRevision": request.get("modelRevision"),
        "runtimeVersions": {"python": sys.version.split()[0], "openvino": NOT_AVAILABLE, "optimum": NOT_AVAILABLE, "optimumIntel": NOT_AVAILABLE, "diffusers": NOT_AVAILABLE, "transformers": NOT_AVAILABLE},
        "backend": request.get("backend"), "device": request.get("device"), "executionSpecificationHash": specification_hash,
        "seed": request.get("seed"), "resolution": {"requestedWidth": request.get("width"), "requestedHeight": request.get("height"), "actualWidth": None, "actualHeight": None},
        "steps": request.get("numInferenceSteps"), "scheduler": NOT_AVAILABLE, "guidanceScale": request.get("guidanceScale"),
        "promptHash": hashlib.sha256(request.get("prompt", "").encode("utf-8")).hexdigest(), "checkpointHistory": history,
        "resourceTelemetry": {}, "inferenceStatus": "SD15_LOCAL_DIAGNOSTIC_INFERENCE_FAILED", "outputPath": None, "outputMime": None,
        "outputDimensions": None, "outputSha256": None, "productionEligible": False, "yimmaAsset": False, "candidateFrame": False,
        "productionExecutionEnabled": False, "scene3ExecutionEnabled": False, "candidate5GenerationEnabled": False,
        "diagnosticLocalGenerationCount": 0, "cloudInferenceCalls": 0, "paidProviderCalls": 0, "networkCalls": 0, "productionImageGenerations": 0,
        "candidate5Exists": False, "blockers": [], "startedAt": utc_now(), "pipelineLoadResult": "NOT_STARTED", "pipelineCompileResult": "NOT_STARTED",
    }
    total_started = time.perf_counter()
    try:
        if output_path.exists(): raise RuntimeError("DIAGNOSTIC_INFERENCE_ALREADY_EXECUTED_OUTPUT_EXISTS")
        if execution_path.exists():
            previous = load_json(execution_path)
            if previous.get("executionSpecificationHash") == specification_hash and int(previous.get("diagnosticLocalGenerationCount", 0)) >= 1:
                raise RuntimeError("DIAGNOSTIC_INFERENCE_ALREADY_EXECUTED_FOR_SPECIFICATION")
        write_checkpoint(checkpoint_path, history, "PROCESS_STARTED", extra={"pid": os.getpid()})
        verify_request(request)
        write_checkpoint(checkpoint_path, history, "REQUEST_VALIDATED")
        package_path = validate_package(request)
        write_checkpoint(checkpoint_path, history, "PACKAGE_VALIDATED", extra={"packagePath": normalize_path(package_path)})

        write_checkpoint(checkpoint_path, history, "PIPELINE_LOAD_STARTED", status="STARTED")
        load_started = time.perf_counter()
        try:
            from optimum.intel import OVStableDiffusionPipeline
        except ImportError:
            from optimum.intel.openvino import OVStableDiffusionPipeline
        import openvino
        import diffusers
        import transformers
        result["runtimeVersions"].update({
            "openvino": openvino.__version__,
            "optimum": importlib.metadata.version("optimum"),
            "optimumIntel": importlib.metadata.version("optimum-intel"),
            "diffusers": diffusers.__version__,
            "transformers": transformers.__version__,
        })
        pipeline = OVStableDiffusionPipeline.from_pretrained(str(package_path), compile=False, device="GPU", local_files_only=True)
        pipeline.reshape(batch_size=1, height=int(request["height"]), width=int(request["width"]), num_images_per_prompt=1)
        result["pipelineLoadResult"] = "PASS"
        result["pipelineLoadDurationMs"] = round((time.perf_counter() - load_started) * 1000, 3)
        result["resourceTelemetry"]["afterLoad"] = memory_snapshot()
        write_checkpoint(checkpoint_path, history, "PIPELINE_LOAD_COMPLETED")

        write_checkpoint(checkpoint_path, history, "PIPELINE_COMPILE_STARTED", status="STARTED")
        result["resourceTelemetry"]["beforeCompile"] = memory_snapshot()
        compile_started = time.perf_counter()
        pipeline.compile()
        result["pipelineCompileResult"] = "PASS"
        result["compileDurationMs"] = round((time.perf_counter() - compile_started) * 1000, 3)
        result["resourceTelemetry"]["afterCompile"] = memory_snapshot()
        result["openvinoDeviceProperties"] = safe_device_properties("GPU")
        result["scheduler"] = pipeline.scheduler.__class__.__name__
        result["precision"] = "int8_openvino_ir"
        write_checkpoint(checkpoint_path, history, "PIPELINE_COMPILE_COMPLETED")

        result["resourceTelemetry"]["beforeInference"] = memory_snapshot()
        write_checkpoint(checkpoint_path, history, "INFERENCE_STARTED", status="STARTED")
        result["diagnosticLocalGenerationCount"] = 1
        write_json(execution_path, result)
        inference_started = time.perf_counter()
        import torch
        generated = pipeline(request["prompt"], negative_prompt=request["negativePrompt"], num_inference_steps=int(request["numInferenceSteps"]), guidance_scale=float(request["guidanceScale"]), width=int(request["width"]), height=int(request["height"]), generator=torch.Generator(device="cpu").manual_seed(int(request["seed"])))
        image = generated.images[0]
        if not isinstance(image, Image.Image): raise RuntimeError("PIPELINE_OUTPUT_NOT_PIL_IMAGE")
        result["inferenceDurationMs"] = round((time.perf_counter() - inference_started) * 1000, 3)
        result["resourceTelemetry"]["afterInference"] = memory_snapshot()
        write_checkpoint(checkpoint_path, history, "INFERENCE_COMPLETED")

        write_checkpoint(checkpoint_path, history, "IMAGE_SAVE_STARTED", status="STARTED")
        image.save(output_path, format="PNG")
        write_checkpoint(checkpoint_path, history, "IMAGE_SAVE_COMPLETED")
        with Image.open(output_path) as saved:
            saved.verify()
        with Image.open(output_path) as saved:
            actual_width, actual_height = saved.size
            actual_mime = Image.MIME.get(saved.format)
        if actual_mime != "image/png" or actual_width != request["width"] or actual_height != request["height"] or output_path.stat().st_size <= 0:
            raise RuntimeError("PNG_OUTPUT_VALIDATION_FAILED")
        result.update({"outputPath": normalize_path(output_path), "outputMime": actual_mime, "outputDimensions": {"width": actual_width, "height": actual_height}, "outputSha256": file_sha256(output_path)})
        result["resolution"].update({"actualWidth": actual_width, "actualHeight": actual_height})
        write_checkpoint(checkpoint_path, history, "OUTPUT_VALIDATED")
        result["inferenceStatus"] = "SD15_LOCAL_DIAGNOSTIC_INFERENCE_PASSED"
        write_checkpoint(checkpoint_path, history, "PROCESS_COMPLETED")
    except Exception as error:
        message = exc_message(error)
        result["blockers"] = [message]
        write_checkpoint(checkpoint_path, history, "PROCESS_COMPLETED", status="FAIL", error=message)
    result["checkpointHistory"] = history
    result["completedAt"] = utc_now()
    result["totalExecutionDurationMs"] = round((time.perf_counter() - total_started) * 1000, 3)
    result["resourceTelemetry"].setdefault("final", memory_snapshot())
    write_json(resource_path, result["resourceTelemetry"])
    write_json(execution_path, result)
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
