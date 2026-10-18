import argparse
import hashlib
import json
import os
import time
from pathlib import Path

import psutil


def snapshot():
    memory = psutil.virtual_memory()
    process = psutil.Process(os.getpid()).memory_info()
    return {"availableRamBytes": memory.available, "processRssBytes": process.rss, "processVmsBytes": process.vms}


def directory_size(root):
    return sum(item.stat().st_size for item in Path(root).rglob("*") if item.is_file())


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model-id", required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--cache-dir", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    result = {"status": "FAILED", "modelId": args.model_id, "revision": args.revision, "device": "xpu", "dtype": "float16", "inferenceCalls": 0, "cloudInferenceCalls": 0, "paidProviderCalls": 0, "networkCalls": 1, "modelDownloadAttempted": True, "beforeLoad": snapshot(), "warnings": []}
    try:
        import torch
        from diffusers import ControlNetModel
        started = time.perf_counter()
        model = ControlNetModel.from_pretrained(args.model_id, revision=args.revision, cache_dir=args.cache_dir, use_safetensors=True, torch_dtype=torch.float16)
        result["afterCpuLoad"] = snapshot()
        model.to("xpu")
        torch.xpu.synchronize()
        result["afterXpuLoad"] = snapshot()
        result["loadDurationMs"] = round((time.perf_counter() - started) * 1000, 3)
        result["status"] = "PASS"
        result["localCachePath"] = str(Path(args.cache_dir).resolve())
        result["downloadedBytes"] = directory_size(args.cache_dir)
        files = list(Path(args.cache_dir).rglob("*.safetensors"))
        result["weightHashes"] = [{"path": str(file.relative_to(args.cache_dir)), "sha256": sha256(file)} for file in files]
    except Exception as error:
        result["error"] = f"{type(error).__name__}: {error}"
        result["afterFailure"] = snapshot()
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    Path(args.output).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__": main()
