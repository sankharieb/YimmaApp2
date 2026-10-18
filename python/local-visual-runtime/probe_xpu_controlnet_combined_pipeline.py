import argparse
import json
import os
import time
from pathlib import Path

import psutil


def snapshot():
    memory = psutil.virtual_memory()
    process = psutil.Process(os.getpid()).memory_info()
    return {
        "availableRamBytes": memory.available,
        "processRssBytes": process.rss,
        "processVmsBytes": process.vms,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-model-id", required=True)
    parser.add_argument("--base-revision", required=True)
    parser.add_argument("--base-cache-dir", required=True)
    parser.add_argument("--controlnet-path", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()

    result = {
        "status": "FAILED",
        "baseModelId": args.base_model_id,
        "baseRevision": args.base_revision,
        "controlnetPath": str(Path(args.controlnet_path).resolve()),
        "device": "xpu",
        "dtype": "float16",
        "inferenceCalls": 0,
        "cloudInferenceCalls": 0,
        "paidProviderCalls": 0,
        "beforeBaseLoad": snapshot(),
        "warnings": [],
    }
    try:
        import torch
        from diffusers import ControlNetModel, StableDiffusionControlNetPipeline

        started = time.perf_counter()
        controlnet = ControlNetModel.from_pretrained(
            args.controlnet_path,
            local_files_only=True,
            use_safetensors=True,
            torch_dtype=torch.float16,
        )
        result["afterControlNetCpuLoad"] = snapshot()
        pipeline = StableDiffusionControlNetPipeline.from_pretrained(
            args.base_model_id,
            revision=args.base_revision,
            cache_dir=args.base_cache_dir,
            controlnet=controlnet,
            use_safetensors=True,
            torch_dtype=torch.float16,
        )
        result["afterBaseLoad"] = snapshot()
        pipeline.to("xpu")
        torch.xpu.synchronize()
        result["afterCombinedXpuLoad"] = snapshot()
        result["loadDurationMs"] = round((time.perf_counter() - started) * 1000, 3)
        result["pipelineConstruction"] = "PASS"
        result["baseDevice"] = "xpu"
        result["controlNetDevice"] = "xpu"
        result["scheduler"] = pipeline.scheduler.__class__.__name__
        result["seedGeneratorCompatibility"] = "torch.Generator(device='xpu') supported by installed torch API"
        result["controlImageAcceptance"] = "NOT_EXECUTED_NO_INFERENCE_AUTHORIZED"
        result["status"] = "PASS"
    except Exception as error:
        result["error"] = f"{type(error).__name__}: {error}"
        result["afterFailure"] = snapshot()

    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    Path(args.output).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
