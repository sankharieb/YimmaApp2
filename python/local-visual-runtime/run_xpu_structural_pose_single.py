import argparse
import hashlib
import json
import os
import time
from pathlib import Path

import psutil
from PIL import Image


def snapshot():
    memory = psutil.virtual_memory()
    process = psutil.Process(os.getpid()).memory_info()
    return {"availableRamBytes": memory.available, "processRssBytes": process.rss, "processVmsBytes": process.vms}


def sha256(file_path):
    digest = hashlib.sha256()
    with open(file_path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--request", required=True)
    parser.add_argument("--mode", choices=["baseline", "controlled"], required=True)
    parser.add_argument("--control")
    parser.add_argument("--output", required=True)
    parser.add_argument("--result", required=True)
    args = parser.parse_args()
    request = json.loads(Path(args.request).read_text(encoding="utf-8"))
    spec = request["baselineSpecification"] if args.mode == "baseline" else request["controlledSpecification"]
    result = {"mode": args.mode, "pid": os.getpid(), "status": "FAILED", "inferenceCalls": 0, "device": "xpu", "dtype": spec["dtype"], "beforeLoad": snapshot(), "identityStatus": "OUT_OF_SCOPE_6_4I_5", "identityConditioningEnabled": False, "depthStatus": "DEFERRED_NOT_EXECUTED_6_4I_5", "productionEligible": False, "cloudInferenceCalls": 0, "paidProviderCalls": 0, "warnings": []}
    try:
        import torch
        from diffusers import ControlNetModel, PNDMScheduler, StableDiffusionControlNetPipeline, StableDiffusionPipeline
        runtime_data_dir = Path(args.request).parents[1]
        base_cache = runtime_data_dir / "model-cache" / "xpu-control-probe" / "sd15-base-5e14c899"
        base_path = base_cache / "models--stable-diffusion-v1-5--stable-diffusion-v1-5" / "snapshots" / spec["baseRevision"]
        started = time.perf_counter()
        if args.mode == "baseline":
            pipe = StableDiffusionPipeline.from_pretrained(str(base_path), local_files_only=True, use_safetensors=True, torch_dtype=torch.float16)
        else:
            if not args.control or not Path(args.control).is_file(): raise RuntimeError("CONTROL_ARTIFACT_INVALID")
            control_path = runtime_data_dir / "model-cache" / "xpu-control-probe" / "openpose-controlnet-9ae9f97" / "models--lllyasviel--control_v11p_sd15_openpose" / "snapshots" / spec["control"]["revision"]
            controlnet = ControlNetModel.from_pretrained(str(control_path), local_files_only=True, use_safetensors=True, torch_dtype=torch.float16)
            result["afterControlNetLoad"] = snapshot()
            pipe = StableDiffusionControlNetPipeline.from_pretrained(str(base_path), local_files_only=True, controlnet=controlnet, use_safetensors=True, torch_dtype=torch.float16)
        result["afterBaseLoad"] = snapshot()
        pipe.scheduler = PNDMScheduler.from_config(pipe.scheduler.config)
        pipe.to("xpu")
        torch.xpu.synchronize()
        result["afterModelsResident"] = snapshot()
        result["loadDurationMs"] = round((time.perf_counter() - started) * 1000, 3)
        result["beforeInference"] = snapshot()
        if result["beforeInference"]["availableRamBytes"] < request["memoryReserveBytes"]: raise RuntimeError("FRESH_PROCESS_CONTROLLED_INFERENCE_MEMORY_BLOCKED" if args.mode == "controlled" else "BASELINE_INFERENCE_MEMORY_BLOCKED")
        generator = torch.Generator(device="xpu").manual_seed(spec["seed"])
        inference_started = time.perf_counter()
        kwargs = {"prompt": spec["prompt"], "negative_prompt": spec["negativePrompt"], "width": spec["width"], "height": spec["height"], "num_inference_steps": spec["steps"], "guidance_scale": spec["guidanceScale"], "generator": generator}
        if args.mode == "controlled": kwargs.update({"image": Image.open(args.control).convert("RGB"), "controlnet_conditioning_scale": float(spec["control"]["conditioningScale"])})
        image = pipe(**kwargs).images[0]
        Path(args.output).parent.mkdir(parents=True, exist_ok=True)
        image.save(args.output, format="PNG")
        torch.xpu.synchronize()
        result["afterInference"] = snapshot()
        result["inferenceDurationMs"] = round((time.perf_counter() - inference_started) * 1000, 3)
        with Image.open(args.output) as saved: valid = saved.format == "PNG" and saved.mode == "RGB" and saved.size == (spec["width"], spec["height"])
        result.update({"status": "PASS", "inferenceCalls": 1, "outputPath": str(Path(args.output).resolve()), "outputSha256": sha256(args.output), "validation": {"valid": valid, "format": "PNG", "mode": "RGB", "width": spec["width"], "height": spec["height"]}})
    except Exception as error:
        result["error"] = str(error)
        result["afterFailure"] = snapshot()
    Path(args.result).parent.mkdir(parents=True, exist_ok=True)
    Path(args.result).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__": main()
