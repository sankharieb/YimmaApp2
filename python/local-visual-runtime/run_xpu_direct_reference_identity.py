import argparse
import hashlib
import json
import os
import time
from pathlib import Path

import psutil
from PIL import Image


RESERVE = 536870912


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


def main(args):
    spec = json.loads(Path(args.request).read_text(encoding="utf-8"))
    result = {"mode": args.mode, "pid": os.getpid(), "status": "FAIL", "inferenceCalls": 0, "device": "xpu", "dtype": "float16", "referenceAuthorityClassification": "IDENTITY_GUIDANCE" if args.mode == "conditioned" else "NOT_USED", "structuralControlEnabled": False, "identityImagesUsed": args.mode == "conditioned", "yimmaImagesUsed": False, "learnerImagesUsed": False, "productionExecutionEnabled": False, "cloudCalls": 0, "providerCalls": 0, "beforeLoad": snapshot()}
    try:
        import torch
        from diffusers import PNDMScheduler, StableDiffusionPipeline
        base_path = Path(spec["basePath"])
        if not base_path.is_dir():
            raise RuntimeError("BASE_MODEL_SNAPSHOT_MISSING")
        pipe = StableDiffusionPipeline.from_pretrained(str(base_path), local_files_only=True, use_safetensors=True, torch_dtype=torch.float16)
        pipe.scheduler = PNDMScheduler.from_config(pipe.scheduler.config)
        if args.mode == "conditioned":
            reference = Path(args.reference)
            if not reference.is_file():
                raise RuntimeError("REFERENCE_FIXTURE_MISSING")
            pipe.load_ip_adapter(spec["mechanism"]["repository"], subfolder="models", weight_name=spec["mechanism"]["weightFilename"], cache_dir=spec["cacheDirectory"], revision=spec["mechanism"]["revision"], local_files_only=True)
            pipe.set_ip_adapter_scale(spec["mechanism"]["scale"])
            result["referenceSha256"] = sha256(reference)
            result["mechanismLoaded"] = True
        pipe.to("xpu")
        torch.xpu.synchronize()
        result["afterModelsResident"] = snapshot()
        if result["afterModelsResident"]["availableRamBytes"] < RESERVE:
            raise RuntimeError("REFERENCE_MECHANISM_MEMORY_BLOCKED")
        generator = torch.Generator(device="xpu").manual_seed(spec["seed"])
        started = time.perf_counter()
        kwargs = {"prompt": spec["prompt"], "negative_prompt": spec["negativePrompt"], "width": 256, "height": 256, "num_inference_steps": 8, "guidance_scale": 5.0, "generator": generator}
        if args.mode == "conditioned":
            kwargs["ip_adapter_image"] = Image.open(args.reference).convert("RGB")
        image = pipe(**kwargs).images[0]
        Path(args.output).parent.mkdir(parents=True, exist_ok=True)
        image.save(args.output, format="PNG")
        torch.xpu.synchronize()
        result["afterInference"] = snapshot()
        result.update({"status": "PASS", "inferenceCalls": 1, "outputPath": str(Path(args.output).resolve()), "outputSha256": sha256(args.output), "inferenceDurationMs": round((time.perf_counter() - started) * 1000, 3), "validation": {"valid": Image.open(args.output).format == "PNG", "width": 256, "height": 256}})
    except Exception as error:
        message = str(error)
        result.update({"error": message, "deviceLost": "UR_RESULT_ERROR_DEVICE_LOST" in message, "afterFailure": snapshot()})
    Path(args.result).parent.mkdir(parents=True, exist_ok=True)
    Path(args.result).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--request", required=True)
    parser.add_argument("--mode", choices=["baseline", "conditioned"], required=True)
    parser.add_argument("--reference")
    parser.add_argument("--output", required=True)
    parser.add_argument("--result", required=True)
    main(parser.parse_args())
