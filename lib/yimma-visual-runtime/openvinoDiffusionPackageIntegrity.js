"use strict";

const fs = require("fs");
const path = require("path");

function checkFile(packagePath, relativePath, requirement) {
  const absolutePath = path.join(packagePath, relativePath);
  const exists = fs.existsSync(absolutePath) && fs.statSync(absolutePath).isFile();
  return {
    id: requirement.id,
    component: requirement.component,
    path: relativePath,
    requirement: requirement.requirement,
    exists,
    valid: requirement.requirement !== "REQUIRED" || exists,
  };
}

function checkOpenVinoDiffusionPackage(packagePath, contract) {
  if (!contract || !Array.isArray(contract.fileRequirements)) {
    throw new Error("OPENVINO_PACKAGE_CONTRACT_INVALID");
  }

  let pipelineConfig = null;
  try {
    pipelineConfig = JSON.parse(
      fs.readFileSync(path.join(packagePath, contract.pipelineRootConfig || "model_index.json"), "utf8")
    );
  } catch {
    pipelineConfig = null;
  }
  const componentChecks = contract.fileRequirements.map((requirement) => {
    const declared =
      pipelineConfig &&
      Array.isArray(pipelineConfig[requirement.component]) &&
      pipelineConfig[requirement.component][0] !== null;
    const effectiveRequirement =
      requirement.requirement === "WHEN_DECLARED_IN_MODEL_INDEX"
        ? declared
          ? "REQUIRED"
          : "NOT_USED"
        : requirement.requirement;
    return checkFile(packagePath, requirement.path, { ...requirement, requirement: effectiveRequirement });
  });
  const missingFiles = componentChecks
    .filter((check) => check.requirement === "REQUIRED" && !check.exists)
    .map((check) => check.path);
  const incompatibleFiles = [];
  const warnings = componentChecks
    .filter((check) => check.requirement === "OPTIONAL" && !check.exists)
    .map((check) => `OPTIONAL_COMPONENT_ABSENT:${check.path}`);

  return {
    status: missingFiles.length === 0 && incompatibleFiles.length === 0 ? "PASS" : "FAIL",
    packagePath,
    componentChecks,
    missingFiles,
    incompatibleFiles,
    warnings,
    runtimeCompatibility: {
      loaderFamily: contract.loaderFamily,
      loaderVersion: contract.loaderVersion,
      pipelineClass: contract.pipelineClass,
    },
    loadEligible: missingFiles.length === 0 && incompatibleFiles.length === 0,
  };
}

module.exports = {
  checkOpenVinoDiffusionPackage,
};
