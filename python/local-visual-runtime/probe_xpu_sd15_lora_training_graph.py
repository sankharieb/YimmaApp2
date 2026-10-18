import argparse
import json
import os
import time
from pathlib import Path

import psutil


RESERVE = 536870912


def snapshot(label):
    memory = psutil.virtual_memory()
    process = psutil.Process(os.getpid()).memory_info()
    return {"label": label, "availableRamBytes": memory.available, "processRssBytes": process.rss, "processVmsBytes": process.vms, "xpuMemoryTelemetryStatus": "NOT_AVAILABLE"}


def ensure_reserve(result, label):
    point = snapshot(label)
    result["memoryTimeline"].append(point)
    if point["availableRamBytes"] < RESERVE:
        raise RuntimeError("TRAINING_MEMORY_RESERVE_VIOLATED")


def main(args):
    result = {"contractName": "Sd15LoraTrainingGraphProbe", "schemaVersion": "1.0.0", "pid": os.getpid(), "classification": "NON_PRODUCTION_TRAINING_MEMORY_DIAGNOSTIC", "memoryReserveBytes": RESERVE, "resolution": 256, "batchSize": 1, "precision": "float32", "identityImagesUsed": False, "yimmaImagesUsed": False, "learnerImagesUsed": False, "genericIdentityImagesUsed": False, "trainedLoraPersisted": False, "syntheticOptimizerSteps": 0, "deviceLost": False, "memoryTimeline": []}
    try:
        import torch
        from diffusers import UNet2DConditionModel
        from peft import LoraConfig, get_peft_model
        if not torch.xpu.is_available():
            raise RuntimeError("XPU_AUTOGRAD_NOT_SUPPORTED")
        ensure_reserve(result, "PROCESS_STARTED")
        base = Path(args.base_path)
        if not base.is_dir():
            raise RuntimeError("BASE_MODEL_SNAPSHOT_MISSING")
        result["baseModelId"] = "stable-diffusion-v1-5/stable-diffusion-v1-5"
        result["baseRevision"] = "5e14c8996e0892d2d78c53436e7f02a57f186a7c"
        result["componentsLoaded"] = ["unet"]
        result["componentsExcluded"] = ["vae_frozen_and_not_loaded", "text_encoder_frozen_and_not_loaded", "tokenizer_not_required_for_synthetic_conditioning"]
        ensure_reserve(result, "BASE_COMPONENTS_LOADING")
        unet = UNet2DConditionModel.from_pretrained(str(base), subfolder="unet", local_files_only=True, torch_dtype=torch.float32)
        unet.to("xpu")
        torch.xpu.synchronize()
        ensure_reserve(result, "BASE_COMPONENTS_LOADED")
        target_names = sorted({name.split(".")[-1] for name, module in unet.named_modules() if name.endswith(("to_q", "to_k", "to_v"))})
        if not target_names:
            raise RuntimeError("LORA_TARGET_MODULES_NOT_FOUND")
        result["eligibleTargetModules"] = target_names
        result["selectedTargetModules"] = target_names
        result["gradientCheckpointing"] = "DISABLED_NOT_NEEDED_FOR_256_DIAGNOSTIC"
        base_total = sum(parameter.numel() for parameter in unet.parameters())
        config = LoraConfig(r=4, lora_alpha=4, target_modules=target_names, lora_dropout=0.0, bias="none", task_type="FEATURE_EXTRACTION")
        model = get_peft_model(unet, config)
        trainable = [parameter for parameter in model.parameters() if parameter.requires_grad]
        total = sum(parameter.numel() for parameter in model.parameters())
        trainable_count = sum(parameter.numel() for parameter in trainable)
        result.update({"peftIntegrationPassed": True, "adapterInjectionPassed": True, "totalBaseParameters": base_total, "totalParametersAfterInjection": total, "trainableLoraParameters": trainable_count, "trainablePercentage": (trainable_count / total) * 100, "baseParametersFrozen": all(not parameter.requires_grad for name, parameter in model.named_parameters() if "lora_" not in name), "trainableParameterIsolation": all(parameter.requires_grad for parameter in trainable)})
        if not result["baseParametersFrozen"] or not result["trainableParameterIsolation"]:
            raise RuntimeError("LORA_PARAMETER_ISOLATION_FAILED")
        ensure_reserve(result, "LORA_INJECTION_COMPLETED")
        optimizer = torch.optim.AdamW(trainable, lr=0.001)
        channels = unet.config.in_channels
        latent = torch.randn(1, channels, 32, 32, device="xpu", dtype=torch.float32)
        timestep = torch.tensor([10], device="xpu", dtype=torch.long)
        context = torch.randn(1, 77, unet.config.cross_attention_dim, device="xpu", dtype=torch.float32)
        target = torch.randn_like(latent)
        ensure_reserve(result, "BEFORE_FORWARD")
        prediction = model(sample=latent, timestep=timestep, encoder_hidden_states=context).sample
        loss = torch.mean((prediction - target) ** 2)
        result["loss"] = float(loss.detach().cpu().item())
        ensure_reserve(result, "AFTER_FORWARD")
        loss.backward()
        result["gradientPresent"] = any(parameter.grad is not None for parameter in trainable)
        ensure_reserve(result, "AFTER_BACKWARD")
        optimizer.step()
        result["syntheticOptimizerSteps"] = 1
        torch.xpu.synchronize()
        result["xpuSynchronized"] = True
        ensure_reserve(result, "AFTER_OPTIMIZER_STEP")
        optimizer.zero_grad(set_to_none=True)
        for parameter in trainable:
            parameter.grad = None
        ensure_reserve(result, "AFTER_GRADIENT_CLEANUP")
        available = [point["availableRamBytes"] for point in result["memoryTimeline"]]
        minimum = min(available)
        result.update({"forwardPassed": True, "backwardPassed": True, "optimizerStepPassed": True, "reservePassed": minimum >= RESERVE, "minimumAvailableRamBytes": minimum, "minimumMemoryStage": next(point["label"] for point in result["memoryTimeline"] if point["availableRamBytes"] == minimum), "status": "PASS"})
    except Exception as error:
        message = str(error)
        result.update({"status": "FAIL", "error": message, "deviceLost": "UR_RESULT_ERROR_DEVICE_LOST" in message, "dependencyOnly": "No module named" in message or "Failed to import diffusers.loaders.peft" in message, "lastCheckpoint": result["memoryTimeline"][-1]["label"] if result["memoryTimeline"] else "NOT_STARTED", "reservePassed": False if "RESERVE" in message else None})
        result["memoryTimeline"].append(snapshot("FAILURE"))
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    Path(args.output).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-path", required=True)
    parser.add_argument("--output", required=True)
    main(parser.parse_args())
