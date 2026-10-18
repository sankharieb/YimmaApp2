import argparse
import importlib.util
import json
import platform
from pathlib import Path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    result = {"pythonVersion": platform.python_version(), "torchImport": False, "xpuExists": False, "xpuAvailable": False, "deviceCount": 0, "deviceName": None, "tensorAllocation": False, "arithmetic": False, "synchronization": False, "controlNetModelAvailable": False, "pipelineAvailable": False, "networkCalls": 0, "modelDownloads": 0, "modelInferenceCalls": 0}
    try:
        import torch
        result["torchImport"] = True
        result["torchVersion"] = torch.__version__
        result["xpuExists"] = hasattr(torch, "xpu")
        if result["xpuExists"]:
            result["xpuAvailable"] = torch.xpu.is_available()
            result["deviceCount"] = torch.xpu.device_count() if result["xpuAvailable"] else 0
            if result["deviceCount"]:
                result["deviceName"] = torch.xpu.get_device_name(0)
                tensor = torch.tensor([2.0], device="xpu")
                result["tensorAllocation"] = bool(tensor.is_xpu)
                result["arithmetic"] = float((tensor + tensor).cpu().item()) == 4.0
                torch.xpu.synchronize()
                result["synchronization"] = True
    except Exception as error:
        result["error"] = f"{type(error).__name__}: {error}"
    result["controlNetModelAvailable"] = importlib.util.find_spec("diffusers") is not None
    if result["controlNetModelAvailable"]:
        try:
            from diffusers import ControlNetModel, StableDiffusionControlNetPipeline
            result["controlNetModelAvailable"] = ControlNetModel is not None
            result["pipelineAvailable"] = StableDiffusionControlNetPipeline is not None
        except Exception as error:
            result["diffusersError"] = f"{type(error).__name__}: {error}"
            result["controlNetModelAvailable"] = False
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    Path(args.output).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))

if __name__ == "__main__": main()
