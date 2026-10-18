import argparse
import os
import shutil
import time
from pathlib import Path

from huggingface_hub import snapshot_download
from PIL import Image

from runtime_contract import (
    NOT_AVAILABLE,
    ensure_runtime_label,
    exc_message,
    file_sha256,
    global_memory_status,
    normalize_path,
    print_json_and_exit,
    process_memory_status,
    utc_now,
    write_json,
    load_json,
)


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--output", required=True)
    return parser.parse_args()


def directory_size_bytes(root_path):
    if not os.path.exists(root_path):
        return 0
    total = 0
    for entry_root, _, file_names in os.walk(root_path):
        for file_name in file_names:
            file_path = os.path.join(entry_root, file_name)
            if os.path.isfile(file_path):
                total += os.path.getsize(file_path)
    return total


def classify_execution_mode(device_reports):
    reports = [str(report).upper() for report in device_reports if report not in (None, NOT_AVAILABLE)]
    if not reports:
        return "FULL_GPU_EXECUTION"
    contains_gpu = any("GPU" in report for report in reports)
    contains_cpu = any("CPU" in report for report in reports)
    if contains_gpu and contains_cpu:
        return "HYBRID_GPU_CPU_EXECUTION"
    if contains_gpu:
        return "FULL_GPU_EXECUTION"
    if contains_cpu:
        return "CPU_ONLY_EXECUTION"
    return "FAILED"


def component_execution_devices(component):
    request = getattr(component, "request", None)
    if request is None:
        return NOT_AVAILABLE
    compiled_model = request.get_compiled_model()
    try:
        return compiled_model.get_property("EXECUTION_DEVICES")
    except Exception:
        return NOT_AVAILABLE


def main():
    args = parse_args()
    config = load_json(args.config)
    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    started_at = utc_now()
    result = {
        "startedAt": started_at,
        "backend": config["backend"],
        "candidateId": config["candidateId"],
        "modelIdentifier": config["modelIdentifier"],
        "revision": config["revision"],
        "selectedDevice": "GPU",
        "gpuRuntimeVisible": True,
        "modelDownloaded": False,
        "modelLoadStatus": "FAIL",
        "diagnosticInferenceStatus": "FAIL",
        "executionMode": "FAILED",
        "blockers": [],
        "warnings": [],
        "modelCachePath": normalize_path(config["cacheDir"]),
        "productionExecutionEnabled": False,
        "scene3ExecutionEnabled": False,
        "candidate5GenerationEnabled": False,
    }

    integrity_report_path = config.get("packageIntegrityReportPath")
    if integrity_report_path:
        try:
            integrity_report = load_json(integrity_report_path)
            integrity = integrity_report.get("integrity", integrity_report)
            result["packageIntegrityStatus"] = integrity.get("status")
            result["packageLoadEligible"] = integrity.get("loadEligible") is True
            if integrity.get("status") != "PASS" or integrity.get("loadEligible") is not True:
                result["blockers"] = ["PACKAGE_INTEGRITY_FAILED_BEFORE_LOAD"]
                result["completedAt"] = utc_now()
                write_json(output_path, result)
                print_json_and_exit(result, 0)
        except Exception as error:
            result["blockers"] = ["PACKAGE_INTEGRITY_REPORT_UNAVAILABLE"]
            result["packageIntegrityError"] = exc_message(error)
            result["completedAt"] = utc_now()
            write_json(output_path, result)
            print_json_and_exit(result, 0)

    memory_before_download = global_memory_status()
    process_before_download = process_memory_status()
    cache_dir = Path(config["cacheDir"])
    has_cached_model = cache_dir.exists() and (cache_dir / "model_index.json").exists()

    try:
        download_start = time.perf_counter()
        if has_cached_model:
            local_model_dir = str(cache_dir)
            download_duration_ms = 0.0
        else:
            local_model_dir = snapshot_download(
                repo_id=config["modelIdentifier"],
                revision=config["revision"],
                local_dir=config["cacheDir"],
                local_dir_use_symlinks=False,
            )
            download_duration_ms = round((time.perf_counter() - download_start) * 1000, 3)
        result["modelDownloaded"] = True
        result["downloadDurationMs"] = download_duration_ms
        result["modelCachePath"] = normalize_path(local_model_dir)
        result["actualModelDiskUsageBytes"] = directory_size_bytes(local_model_dir)
    except Exception as error:
        result["blockers"] = ["MODEL_DOWNLOAD_FAILED"]
        result["downloadError"] = exc_message(error)
        result["memoryBeforeDownload"] = memory_before_download
        result["processMemoryBeforeDownload"] = process_before_download
        result["completedAt"] = utc_now()
        write_json(output_path, result)
        print_json_and_exit(result, 0)

    memory_before_load = global_memory_status()
    process_before_load = process_memory_status()

    try:
        try:
            from optimum.intel import OVStableDiffusionPipeline
        except Exception:
            from optimum.intel.openvino import OVStableDiffusionPipeline

        load_start = time.perf_counter()
        pipeline = OVStableDiffusionPipeline.from_pretrained(
            result["modelCachePath"],
            compile=False,
            device="GPU",
        )
        pipeline.reshape(
            batch_size=1,
            height=int(config["height"]),
            width=int(config["width"]),
            num_images_per_prompt=1,
        )
        pipeline.compile()
        load_duration_ms = round((time.perf_counter() - load_start) * 1000, 3)
        result["modelLoadStatus"] = "PASS"
        result["modelLoadDurationMs"] = load_duration_ms
    except Exception as error:
        result["blockers"] = ["MODEL_LOAD_FAILED"]
        result["modelLoadError"] = exc_message(error)
        result["memoryBeforeLoad"] = memory_before_load
        result["processMemoryBeforeLoad"] = process_before_load
        result["completedAt"] = utc_now()
        write_json(output_path, result)
        print_json_and_exit(result, 0)

    memory_after_load = global_memory_status()
    process_after_load = process_memory_status()

    execution_reports = []
    for component_name in ["unet", "vae_decoder", "vae_encoder", "text_encoder"]:
        component = getattr(pipeline, component_name, None)
        if component is not None:
          execution_reports.append(component_execution_devices(component))

    result["executionDevices"] = execution_reports
    result["executionMode"] = classify_execution_mode(execution_reports)
    result["memoryBeforeLoad"] = memory_before_load
    result["memoryAfterLoad"] = memory_after_load
    result["processMemoryBeforeLoad"] = process_before_load
    result["processMemoryAfterLoad"] = process_after_load

    if result["executionMode"] == "CPU_ONLY_EXECUTION":
        result["blockers"] = ["CPU_ONLY_EXECUTION"]
        result["completedAt"] = utc_now()
        write_json(output_path, result)
        print_json_and_exit(result, 0)

    inference_start = time.perf_counter()
    seed = int(config["seed"])
    try:
        import torch

        output = pipeline(
            config["prompt"],
            negative_prompt=config["negativePrompt"],
            num_inference_steps=int(config["numInferenceSteps"]),
            guidance_scale=float(config["guidanceScale"]),
            width=int(config["width"]),
            height=int(config["height"]),
            generator=torch.Generator(device="cpu").manual_seed(seed),
        )
        image = output.images[0]
        if not isinstance(image, Image.Image):
            raise RuntimeError("Diagnostic output is not a PIL image.")
        diagnostic_output_path = Path(config["diagnosticOutputPath"])
        diagnostic_output_path.parent.mkdir(parents=True, exist_ok=True)
        image.save(diagnostic_output_path, format="PNG")
        result["diagnosticInferenceStatus"] = "PASS"
        result["diagnosticOutputPath"] = normalize_path(diagnostic_output_path)
        result["diagnosticResolution"] = {"width": image.width, "height": image.height}
        result["diagnosticSha256"] = file_sha256(diagnostic_output_path)
        result["diagnosticMetadataPath"] = ensure_runtime_label(
            diagnostic_output_path, "NON_PRODUCTION_DIAGNOSTIC"
        )
        result["diagnosticArtifact"] = {
            "artifactType": "NON_PRODUCTION_DIAGNOSTIC",
            "productionEligible": False,
            "humanReviewRequired": False,
            "YimmaAsset": False,
            "imageDecodes": True,
            "validMime": "image/png",
            "nonEmpty": image.width > 0 and image.height > 0,
        }
    except Exception as error:
        result["blockers"] = ["DIAGNOSTIC_INFERENCE_FAILED"]
        result["diagnosticError"] = exc_message(error)
        result["completedAt"] = utc_now()
        write_json(output_path, result)
        print_json_and_exit(result, 0)

    inference_duration_ms = round((time.perf_counter() - inference_start) * 1000, 3)
    memory_after_inference = global_memory_status()
    process_after_inference = process_memory_status()

    result["diagnosticDurationMs"] = inference_duration_ms
    result["diagnosticSeed"] = seed
    result["diagnosticSettings"] = {
        "width": int(config["width"]),
        "height": int(config["height"]),
        "numInferenceSteps": int(config["numInferenceSteps"]),
        "guidanceScale": float(config["guidanceScale"]),
    }
    result["memoryAfterInference"] = memory_after_inference
    result["processMemoryAfterInference"] = process_after_inference
    result["completedAt"] = utc_now()

    write_json(output_path, result)
    print_json_and_exit(result, 0)


if __name__ == "__main__":
    main()
