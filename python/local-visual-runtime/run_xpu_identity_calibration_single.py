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
    parser.add_argument("--scale", type=float, required=True)
    parser.add_argument("--reference", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--result", required=True)
    args = parser.parse_args()
    request = json.loads(Path(args.request).read_text(encoding="utf-8"))
    result = {"scale": args.scale, "pid": os.getpid(), "status": "FAILED", "inferenceCalls": 0, "device": request["frozenSpecification"]["device"], "dtype": request["frozenSpecification"]["dtype"], "beforeLoad": snapshot(), "structuralControlEnabled": False, "productionEligible": False, "cloudInferenceCalls": 0, "paidProviderCalls": 0}
    try:
        import torch
        from diffusers import PNDMScheduler, StableDiffusionPipeline
        spec = request["frozenSpecification"]
        runtime_data_dir = Path(args.request).parents[1]
        base_cache = runtime_data_dir / "model-cache" / "xpu-control-probe" / "sd15-base-5e14c899"
        base_path = base_cache / "models--stable-diffusion-v1-5--stable-diffusion-v1-5" / "snapshots" / spec["baseRevision"]
        cache_dir = runtime_data_dir / "model-cache" / "identity-6-4j"
        mechanism = request["mechanism"]
        if args.scale not in request["scales"]: raise RuntimeError("IDENTITY_CALIBRATION_SCALE_NOT_PREDECLARED")
        started = time.perf_counter()
        pipe = StableDiffusionPipeline.from_pretrained(str(base_path), local_files_only=True, use_safetensors=True, torch_dtype=torch.float16)
        pipe.scheduler = PNDMScheduler.from_config(pipe.scheduler.config)
        pipe.load_ip_adapter(mechanism["repository"], subfolder=mechanism["subfolder"], weight_name=mechanism["weightName"], cache_dir=str(cache_dir), revision=mechanism["revision"], local_files_only=True)
        pipe.set_ip_adapter_scale(args.scale)
        pipe.to("xpu")
        torch.xpu.synchronize()
        result["afterModelsResident"] = snapshot()
        result["beforeInference"] = snapshot()
        result["loadDurationMs"] = round((time.perf_counter() - started) * 1000, 3)
        if result["beforeInference"]["availableRamBytes"] < request["memoryReserveBytes"]: raise RuntimeError("IDENTITY_MEMORY_BLOCKED")
        generator = torch.Generator(device="xpu").manual_seed(spec["seed"])
        started = time.perf_counter()
        image = pipe(prompt=spec["prompt"], negative_prompt=spec["negativePrompt"], width=spec["width"], height=spec["height"], num_inference_steps=spec["steps"], guidance_scale=spec["guidanceScale"], generator=generator, ip_adapter_image=Image.open(args.reference).convert("RGB")).images[0]
        Path(args.output).parent.mkdir(parents=True, exist_ok=True)
        image.save(args.output, format="PNG")
        torch.xpu.synchronize()
        result["afterInference"] = snapshot()
        result["inferenceDurationMs"] = round((time.perf_counter() - started) * 1000, 3)
        with Image.open(args.output) as saved: valid = saved.format == "PNG" and saved.mode == "RGB" and saved.size == (spec["width"], spec["height"])
        result.update({"status": "PASS", "inferenceCalls": 1, "outputPath": str(Path(args.output).resolve()), "outputSha256": sha256(args.output), "validation": {"valid": valid, "format": "PNG", "mode": "RGB", "width": spec["width"], "height": spec["height"]}})
    except Exception as error:
        result["error"] = str(error); result["afterFailure"] = snapshot()
    Path(args.result).parent.mkdir(parents=True, exist_ok=True)
    Path(args.result).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__": main()
