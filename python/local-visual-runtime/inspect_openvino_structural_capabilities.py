import argparse
import importlib
import importlib.metadata
import inspect
from runtime_contract import utc_now, write_json


def version(name):
    try: return importlib.metadata.version(name)
    except importlib.metadata.PackageNotFoundError: return None


def capability(identifier, module_name, symbol):
    try:
        module = importlib.import_module(module_name)
        value = getattr(module, symbol, None)
        if value is None:
            return {"id": identifier, "status": "NOT_AVAILABLE", "module": module_name, "symbol": symbol, "evidence": "Symbol not exported by installed module."}
        source = inspect.getsourcefile(value)
        call = getattr(value, "__call__", None)
        signature = str(inspect.signature(call)) if call else None
        return {"id": identifier, "status": "AVAILABLE", "module": module_name, "symbol": symbol, "sourceFile": source, "callSignature": signature}
    except Exception as error:
        return {"id": identifier, "status": "NOT_AVAILABLE", "module": module_name, "symbol": symbol, "evidence": f"{type(error).__name__}: {error}"}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    capabilities = [
        capability("ov_controlnet_model", "optimum.intel", "OVControlNetModel"),
        capability("ov_stable_diffusion_controlnet_pipeline", "optimum.intel", "OVStableDiffusionControlNetPipeline"),
        capability("ov_stable_diffusion_inpaint_pipeline", "optimum.intel", "OVStableDiffusionInpaintPipeline"),
        capability("ov_pipeline_image_to_image", "optimum.intel", "OVPipelineForImage2Image"),
        capability("ov_pipeline_inpainting", "optimum.intel", "OVPipelineForInpainting"),
        capability("diffusers_controlnet_model", "diffusers", "ControlNetModel"),
        capability("diffusers_stable_diffusion_controlnet_pipeline", "diffusers", "StableDiffusionControlNetPipeline"),
        capability("diffusers_stable_diffusion_inpaint_pipeline", "diffusers", "StableDiffusionInpaintPipeline"),
    ]
    try:
        importlib.import_module("openvino_genai")
        genai = "AVAILABLE"
    except Exception:
        genai = "NOT_AVAILABLE"
    write_json(args.output, {
        "contractName": "InstalledControlCapabilityInventory",
        "schemaVersion": "1.0.0",
        "inspectedAt": utc_now(),
        "runtimeVersions": {name: version(name) for name in ["openvino", "optimum", "optimum-intel", "diffusers", "transformers", "nncf"]},
        "capabilities": capabilities,
        "openVinoGenAiStructuralControl": {"status": genai, "evidence": "openvino_genai package import check"},
        "inspectionOnly": True,
        "networkCalls": 0,
        "modelLoads": 0,
        "inferenceCalls": 0,
    })


if __name__ == "__main__": main()
