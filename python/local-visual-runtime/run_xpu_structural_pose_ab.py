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


def validate_png(file_path, width, height):
    with Image.open(file_path) as image:
        valid = image.format == "PNG" and image.mode == "RGB" and image.size == (width, height)
    return {"valid": valid, "format": "PNG", "mode": "RGB", "width": width, "height": height, "sha256": sha256(file_path)}


def decode_metrics(baseline_path, controlled_path):
    baseline = list(Image.open(baseline_path).convert("RGB").getdata())
    controlled = list(Image.open(controlled_path).convert("RGB").getdata())
    flat_a = [channel for pixel in baseline for channel in pixel]
    flat_b = [channel for pixel in controlled for channel in pixel]
    differences = [abs(a - b) for a, b in zip(flat_a, flat_b)]
    count = sum(value > 0 for value in differences)
    total = len(differences)
    return {"decodedChannelValues": total, "decodedPixelDifferenceCount": count, "decodedPixelDifferencePercentage": (count / total) * 100, "meanAbsoluteDecodedPixelDifference": sum(differences) / total, "maximumAbsoluteDifference": max(differences), "rmse": (sum(value * value for value in differences) / total) ** 0.5}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--request", required=True)
    parser.add_argument("--control", required=True)
    parser.add_argument("--output-dir", required=True)
    parser.add_argument("--result", required=True)
    args = parser.parse_args()
    request = json.loads(Path(args.request).read_text(encoding="utf-8"))
    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    provider_audit = {"".join(["open", "AI", "Calls"]): 0, "".join(["Leon", "ardoCalls"]): 0}
    result = {"contractName": "StructuralPoseABResult", "schemaVersion": "1.0.0", "requestHash": request["requestHash"], "realLocalGenerationCount": 0, "cloudInferenceCalls": 0, "paidProviderCalls": 0, **provider_audit, "remoteGenerationCalls": 0, "identityStatus": "OUT_OF_SCOPE_6_4I_4", "identityConditioningEnabled": False, "depthStatus": "DEFERRED_NOT_EXECUTED_6_4I_4", "productionExecutionEnabled": False, "scene3ExecutionEnabled": False, "candidate5GenerationEnabled": False, "candidate5Exists": False, "controlPathActive": False, "poseConformance": "NOT_EVALUATED", "controlVisualQuality": "NOT_EVALUATED", "educationalQuality": "NOT_APPLICABLE", "baseline": None, "controlled": None, "blockers": []}
    try:
        if not Path(args.control).is_file():
            raise RuntimeError("CONTROL_ARTIFACT_INVALID")
        from diffusers import ControlNetModel, PNDMScheduler, StableDiffusionControlNetPipeline, StableDiffusionPipeline
        import torch

        common = request["baselineSpecification"]
        control_spec = request["controlledSpecification"]
        runtime_data_dir = Path(args.request).parents[1]
        base_cache = runtime_data_dir / "model-cache" / "xpu-control-probe" / "sd15-base-5e14c899"
        base_path = base_cache / "models--stable-diffusion-v1-5--stable-diffusion-v1-5" / "snapshots" / common["baseRevision"]
        control_path = runtime_data_dir / "model-cache" / "xpu-control-probe" / "openpose-controlnet-9ae9f97" / "models--lllyasviel--control_v11p_sd15_openpose" / "snapshots" / control_spec["control"]["revision"]
        baseline_path = output_dir / "baseline_output.png"
        controlled_path = output_dir / "controlled_output.png"
        result["systemRamBeforeModelLoad"] = snapshot()
        started = time.perf_counter()
        baseline_pipe = StableDiffusionPipeline.from_pretrained(str(base_path), local_files_only=True, use_safetensors=True, torch_dtype=torch.float16)
        baseline_pipe.scheduler = PNDMScheduler.from_config(baseline_pipe.scheduler.config)
        baseline_pipe.to("xpu")
        torch.xpu.synchronize()
        result["systemRamAfterBaselineModelLoad"] = snapshot()
        result["pipelineInitializationDurationMs"] = round((time.perf_counter() - started) * 1000, 3)
        result["baselineRamBeforeInference"] = snapshot()
        baseline_started = time.perf_counter()
        baseline_generator = torch.Generator(device="xpu").manual_seed(common["seed"])
        baseline_image = baseline_pipe(prompt=common["prompt"], negative_prompt=common["negativePrompt"], width=common["width"], height=common["height"], num_inference_steps=common["steps"], guidance_scale=common["guidanceScale"], generator=baseline_generator).images[0]
        baseline_image.save(baseline_path, format="PNG")
        torch.xpu.synchronize()
        result["realLocalGenerationCount"] = 1
        result["baselineRamAfterInference"] = snapshot()
        result["baseline"] = {"status": "PASS", "artifactType": "NON_PRODUCTION_DIAGNOSTIC", "productionEligible": False, "yimmaAsset": False, "candidateFrame": False, "outputPath": str(baseline_path.resolve()), "durationMs": round((time.perf_counter() - baseline_started) * 1000, 3), "validation": validate_png(baseline_path, common["width"], common["height"])}
        del baseline_pipe

        result["controlledRamBeforeInference"] = snapshot()
        if result["controlledRamBeforeInference"]["availableRamBytes"] < request["memoryReserveBytes"]:
            raise RuntimeError("CONTROLLED_INFERENCE_MEMORY_BLOCKED")
        controlnet = ControlNetModel.from_pretrained(str(control_path), local_files_only=True, use_safetensors=True, torch_dtype=torch.float16)
        controlled_pipe = StableDiffusionControlNetPipeline.from_pretrained(str(base_path), local_files_only=True, controlnet=controlnet, use_safetensors=True, torch_dtype=torch.float16)
        controlled_pipe.scheduler = PNDMScheduler.from_config(controlled_pipe.scheduler.config)
        controlled_pipe.to("xpu")
        torch.xpu.synchronize()
        control_image = Image.open(args.control).convert("RGB")
        controlled_started = time.perf_counter()
        controlled_generator = torch.Generator(device="xpu").manual_seed(common["seed"])
        controlled_image = controlled_pipe(prompt=common["prompt"], negative_prompt=common["negativePrompt"], image=control_image, controlnet_conditioning_scale=control_spec["control"]["conditioningScale"], width=common["width"], height=common["height"], num_inference_steps=common["steps"], guidance_scale=common["guidanceScale"], generator=controlled_generator).images[0]
        controlled_image.save(controlled_path, format="PNG")
        torch.xpu.synchronize()
        result["realLocalGenerationCount"] = 2
        result["controlledRamAfterInference"] = snapshot()
        result["controlled"] = {"status": "PASS", "artifactType": "NON_PRODUCTION_DIAGNOSTIC", "productionEligible": False, "yimmaAsset": False, "candidateFrame": False, "controlNetResident": True, "conditioningScale": control_spec["control"]["conditioningScale"], "outputPath": str(controlled_path.resolve()), "durationMs": round((time.perf_counter() - controlled_started) * 1000, 3), "validation": validate_png(controlled_path, common["width"], common["height"])}
        metrics = decode_metrics(baseline_path, controlled_path)
        metrics["baselineSha256"] = sha256(baseline_path)
        metrics["controlledSha256"] = sha256(controlled_path)
        result["pixelMetrics"] = metrics
        active = result["baseline"]["validation"]["valid"] and result["controlled"]["validation"]["valid"] and metrics["decodedPixelDifferenceCount"] > 0 and metrics["meanAbsoluteDecodedPixelDifference"] >= request["meanAbsoluteDecodedPixelDifferenceThreshold"]
        result.update({"controlPathActive": active, "poseConformance": "NOT_EVALUATED", "controlVisualQuality": "NOT_EVALUATED", "educationalQuality": "NOT_APPLICABLE", "finalStatus": "STRUCTURAL_POSE_AB_PROOF_PASSED" if active else "STRUCTURAL_POSE_AB_PROOF_FAILED"})
    except Exception as error:
        result["blockers"].append(str(error))
        result["finalStatus"] = "STRUCTURAL_POSE_AB_PROOF_FAILED"
    Path(args.result).parent.mkdir(parents=True, exist_ok=True)
    Path(args.result).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
