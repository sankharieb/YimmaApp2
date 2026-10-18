import argparse
import importlib
import importlib.metadata
import importlib.util
from runtime_contract import utc_now, write_json


def safe_version(name):
    try:
        return importlib.metadata.version(name)
    except importlib.metadata.PackageNotFoundError:
        return None


def importable(symbol):
    module_name, attribute = symbol.rsplit(".", 1)
    try:
        module = importlib.import_module(module_name)
        return hasattr(module, attribute)
    except Exception:
        return False


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    candidate_symbols = [
        "optimum.intel.OVControlNetModel",
        "optimum.intel.openvino.OVControlNetModel",
        "optimum.intel.OVStableDiffusionControlNetPipeline",
        "optimum.intel.openvino.OVStableDiffusionControlNetPipeline",
    ]
    available_symbols = [symbol for symbol in candidate_symbols if importable(symbol)]
    result = {
        "contractName": "OpenVINOControlNetCapabilityReport",
        "schemaVersion": "1.0.0",
        "checkedAt": utc_now(),
        "openvinoVersion": safe_version("openvino"),
        "optimumVersion": safe_version("optimum"),
        "optimumIntelVersion": safe_version("optimum-intel"),
        "nncfAvailable": importlib.util.find_spec("nncf") is not None,
        "nncfVersion": safe_version("nncf"),
        "openvinoGenAiAvailable": importlib.util.find_spec("openvino_genai") is not None,
        "controlNetAdapterSymbolsChecked": candidate_symbols,
        "controlNetAdapterSymbolsAvailable": available_symbols,
        "controlNetLoadAdapterAvailable": len(available_symbols) > 0,
        "supportedInt8ConversionPathProven": False,
        "supportedInt4ConversionPathProven": False,
        "notes": "Capability probing only. No model package was downloaded, loaded, compiled, or inferred.",
    }
    write_json(args.output, result)


if __name__ == "__main__":
    main()
