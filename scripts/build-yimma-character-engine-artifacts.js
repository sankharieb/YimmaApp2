"use strict";

const fs = require("fs");
const path = require("path");
const { buildYimmaCharacterLibraryAudit, buildBrushHairYimmaCharacterPlan } = require("../lib/yimma-character-engine");

const AUDIT_PATH = "data/yimma-character-engine/yimma_character_library_audit_v1.json";
const PLAN_PATH = "data/yimma-character-engine/brush_hair_yimma_character_plan_v1.json";

function writeJson(projectRoot, repositoryRelativePath, value) {
  const filePath = path.resolve(projectRoot, repositoryRelativePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function buildYimmaCharacterEngineArtifacts(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || path.join(__dirname, ".."));
  const audit = buildYimmaCharacterLibraryAudit({ projectRoot });
  const plan = buildBrushHairYimmaCharacterPlan({ projectRoot });
  if (options.persist !== false) {
    writeJson(projectRoot, AUDIT_PATH, audit);
    writeJson(projectRoot, PLAN_PATH, plan);
  }
  return { audit, plan, paths: { audit: AUDIT_PATH, plan: PLAN_PATH } };
}

if (require.main === module) {
  try {
    const result = buildYimmaCharacterEngineArtifacts();
    console.log(JSON.stringify({
      auditPath: result.paths.audit,
      planPath: result.paths.plan,
      canonicalAssets: result.audit.canonical.total,
      poses: result.audit.poses.total,
      expressions: result.audit.expressions.total,
      animations: result.audit.animations.total,
      readyStates: result.plan.readyStates,
      motionSynthesisRequiredStates: result.plan.motionSynthesisRequiredStates,
      blockedStates: result.plan.blockedStates,
      networkCalls: result.plan.networkCalls,
      imageGeneration: result.plan.imageGeneration,
      videoGeneration: result.plan.videoGeneration,
    }, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}

module.exports = { AUDIT_PATH, PLAN_PATH, buildYimmaCharacterEngineArtifacts };
