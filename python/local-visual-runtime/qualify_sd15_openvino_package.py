import argparse
import hashlib
import json
import os
import shutil
import time
from pathlib import Path

from huggingface_hub import HfApi, snapshot_download

from runtime_contract import exc_message, normalize_path, utc_now, write_json


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--report", required=True)
    return parser.parse_args()


def directory_size_bytes(root_path):
    return sum(entry.stat().st_size for entry in Path(root_path).rglob("*") if entry.is_file())


def sha256(path_value):
    digest = hashlib.sha256()
    with open(path_value, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def integrity_check(package_path, contract):
    root_config_path = Path(package_path) / contract.get("pipelineRootConfig", "model_index.json")
    try:
        pipeline_config = json.loads(root_config_path.read_text(encoding="utf-8"))
    except Exception:
        pipeline_config = None
    checks = []
    missing = []
    for requirement in contract["fileRequirements"]:
        effective_requirement = requirement["requirement"]
        if effective_requirement == "WHEN_DECLARED_IN_MODEL_INDEX":
            declared = bool(
                pipeline_config
                and pipeline_config.get(requirement["component"])
                and pipeline_config[requirement["component"]][0] is not None
            )
            effective_requirement = "REQUIRED" if declared else "NOT_USED"
        target = Path(package_path) / requirement["path"]
        exists = target.is_file()
        check = {**requirement, "requirement": effective_requirement, "exists": exists}
        checks.append(check)
        if effective_requirement == "REQUIRED" and not exists:
            missing.append(requirement["path"])
    return {
        "status": "PASS" if not missing else "FAIL",
        "packagePath": normalize_path(package_path),
        "componentChecks": checks,
        "missingFiles": missing,
        "incompatibleFiles": [],
        "warnings": [],
        "runtimeCompatibility": {"pipelineClass": contract["pipelineClass"], "loaderVersion": contract["loaderVersion"]},
        "loadEligible": not missing,
    }


def main():
    args = parse_args()
    config = json.loads(Path(args.config).read_text(encoding="utf-8"))
    report_path = Path(args.report)
    report_path.parent.mkdir(parents=True, exist_ok=True)
    contract = json.loads(Path(config["contractPath"]).read_text(encoding="utf-8"))
    package_dir = Path(config["packagePath"])
    result = {
        "packageId": config["packageId"],
        "sourceRepository": config["sourceRepository"],
        "revision": config.get("revision", "NOT_AVAILABLE"),
        "license": config.get("license", {}),
        "startedAt": utc_now(),
        "downloaded": False,
        "networkDownloadActivity": 0,
    }
    try:
        api = HfApi()
        model_info = api.model_info(config["sourceRepository"], revision=config.get("revision"))
        result["resolvedRevision"] = model_info.sha
        result["license"] = {**result["license"], "identifier": getattr(model_info, "cardData", {}).get("license", "REQUIRES_REVIEW") if getattr(model_info, "cardData", None) else "REQUIRES_REVIEW"}
        result["remoteFiles"] = [s.rfilename for s in model_info.siblings]
        required_paths = [entry["path"] for entry in contract["fileRequirements"] if entry["requirement"] in ("REQUIRED", "WHEN_DECLARED_IN_MODEL_INDEX")]
        present_remote = set(result["remoteFiles"])
        result["remoteMissingRequiredFiles"] = [entry for entry in required_paths if entry not in present_remote]
        if result["remoteMissingRequiredFiles"]:
            result["integrity"] = {"status": "FAIL", "loadEligible": False, "missingFiles": result["remoteMissingRequiredFiles"], "componentChecks": [], "incompatibleFiles": [], "warnings": ["REMOTE_MANIFEST_INCOMPLETE"]}
            result["completedAt"] = utc_now()
            write_json(report_path, result)
            print(json.dumps(result, indent=2))
            return
        package_dir.mkdir(parents=True, exist_ok=True)
        start = time.perf_counter()
        snapshot_download(repo_id=config["sourceRepository"], revision=result["resolvedRevision"], local_dir=str(package_dir), allow_patterns=required_paths)
        result["downloadDurationMs"] = round((time.perf_counter() - start) * 1000, 3)
        result["networkDownloadActivity"] = 1
        result["downloaded"] = True
        result["localPath"] = normalize_path(package_dir)
        result["diskBytes"] = directory_size_bytes(package_dir)
        result["integrity"] = integrity_check(package_dir, contract)
        result["inventory"] = [{"path": str(item.relative_to(package_dir)).replace("\\", "/"), "bytes": item.stat().st_size, "sha256": sha256(item)} for item in package_dir.rglob("*") if item.is_file() and not str(item).endswith(".lock")]
    except Exception as error:
        result["error"] = exc_message(error)
        result["integrity"] = {"status": "FAIL", "loadEligible": False, "missingFiles": [], "componentChecks": [], "incompatibleFiles": [], "warnings": ["PACKAGE_PREPARATION_FAILED"]}
    result["completedAt"] = utc_now()
    write_json(report_path, result)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
