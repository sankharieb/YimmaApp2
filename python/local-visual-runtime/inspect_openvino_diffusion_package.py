import argparse
import importlib.metadata
import inspect
import json
import sys
from pathlib import Path

from runtime_contract import exc_message, normalize_path, utc_now, write_json


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True)
    return parser.parse_args()


def package_version(name):
    try:
        return importlib.metadata.version(name)
    except importlib.metadata.PackageNotFoundError:
        return "NOT_INSTALLED"


def main():
    args = parse_args()
    from optimum.intel.openvino import OVDiffusionPipeline, OVStableDiffusionPipeline
    from optimum.intel.openvino.modeling_diffusion import OVPipelinePart, OVModelUnet

    source_path = Path(inspect.getfile(OVPipelinePart))
    model_paths = OVStableDiffusionPipeline._all_ov_model_paths
    required_components = ["unet", "vae_decoder", "text_encoder"]
    optional_components = ["vae_encoder", "feature_extractor", "safety_checker"]
    file_requirements = [
        {
            "id": "pipeline_root_config",
            "component": "root",
            "path": "model_index.json",
            "requirement": "REQUIRED",
        },
        {
            "id": "scheduler_config",
            "component": "scheduler",
            "path": "scheduler/scheduler_config.json",
            "requirement": "REQUIRED",
        },
        {
            "id": "tokenizer_config",
            "component": "tokenizer",
            "path": "tokenizer/tokenizer_config.json",
            "requirement": "REQUIRED",
        },
        {
            "id": "tokenizer_vocab",
            "component": "tokenizer",
            "path": "tokenizer/vocab.json",
            "requirement": "REQUIRED",
        },
        {
            "id": "tokenizer_merges",
            "component": "tokenizer",
            "path": "tokenizer/merges.txt",
            "requirement": "REQUIRED",
        },
        {
            "id": "tokenizer_special_tokens",
            "component": "tokenizer",
            "path": "tokenizer/special_tokens_map.json",
            "requirement": "REQUIRED",
        },
    ]
    for component in required_components:
        directory = component
        file_requirements.extend(
            [
                {
                    "id": f"{component}_config",
                    "component": component,
                    "path": f"{directory}/config.json",
                    "requirement": "REQUIRED",
                },
                {
                    "id": f"{component}_ir_xml",
                    "component": component,
                    "path": str(model_paths[component]).replace("\\", "/"),
                    "requirement": "REQUIRED",
                },
                {
                    "id": f"{component}_ir_bin",
                    "component": component,
                    "path": str(model_paths[component]).replace("\\", "/").replace(".xml", ".bin"),
                    "requirement": "REQUIRED",
                },
            ]
        )
    for component in optional_components:
        if component == "feature_extractor":
            paths = ["feature_extractor/preprocessor_config.json"]
        elif component == "safety_checker":
            paths = ["safety_checker/config.json"]
        else:
            paths = [
                "vae_encoder/config.json",
                str(model_paths["vae_encoder"]).replace("\\", "/"),
                str(model_paths["vae_encoder"]).replace("\\", "/").replace(".xml", ".bin"),
            ]
        for index, entry_path in enumerate(paths):
            file_requirements.append(
                {
                    "id": f"{component}_{index}",
                    "component": component,
                    "path": entry_path,
                    "requirement": "OPTIONAL" if component == "safety_checker" else "WHEN_DECLARED_IN_MODEL_INDEX",
                }
            )

    contract = {
        "contractId": "sd15_openvino_package_contract_v1",
        "createdAt": utc_now(),
        "loaderFamily": "optimum_intel_openvino_diffusion",
        "loaderVersion": package_version("optimum-intel"),
        "pipelineClass": "OVStableDiffusionPipeline",
        "genericPipelineClass": "OVDiffusionPipeline",
        "pipelineRootConfig": "model_index.json",
        "componentConfigFilename": "config.json",
        "openvinoIr": {"graphFilename": "openvino_model.xml", "weightsFilename": "openvino_model.bin"},
        "requiredComponents": required_components,
        "optionalComponents": optional_components,
        "fileRequirements": file_requirements,
        "ovModelUnet": {
            "class": "OVModelUnet",
            "expectedDirectory": "unet",
            "expectedConfigFilename": "config.json",
            "expectedGraphFilename": "openvino_model.xml",
            "expectedWeightsFilename": "openvino_model.bin",
            "configRequired": True,
            "filenamesConfigurable": True,
            "compiledIrDirectLoad": False,
        },
        "loaderEquivalence": {
            "OVDiffusionPipeline": "uses the same OVPipelinePart component wrapper after class dispatch",
            "OVStableDiffusionPipeline": "uses OVPipelinePart component wrapper",
        },
        "installedRuntime": {
            "python": sys.version,
            "openvino": package_version("openvino"),
            "optimum": package_version("optimum"),
            "optimumIntel": package_version("optimum-intel"),
            "diffusers": package_version("diffusers"),
            "transformers": package_version("transformers"),
            "huggingfaceHub": package_version("huggingface_hub"),
            "nncf": package_version("nncf"),
        },
        "sourceInspection": {"path": normalize_path(source_path), "componentWrapper": "OVPipelinePart"},
    }
    write_json(args.output, contract)
    print(json.dumps(contract, indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(json.dumps({"status": "FAIL", "error": exc_message(error)}, indent=2))
        raise
