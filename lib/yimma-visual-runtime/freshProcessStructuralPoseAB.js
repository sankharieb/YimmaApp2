"use strict";

const crypto = require("crypto");
const { MAD_THRESHOLD, MEMORY_RESERVE_BYTES, hash, decide } = require("./structuralPoseABProof");

const SAME_PROCESS_CONTROLLED_RAM = 444887040;

function validateFreshRequest(request) {
  if (request.meanAbsoluteDecodedPixelDifferenceThreshold !== MAD_THRESHOLD) throw new Error("FRESH_AB_THRESHOLD_INVALID");
  if (request.memoryReserveBytes !== MEMORY_RESERVE_BYTES) throw new Error("FRESH_AB_RESERVE_INVALID");
  return true;
}

function executionEquivalence(request) {
  const baseline = { ...request.baselineSpecification };
  const controlled = { ...request.controlledSpecification };
  delete baseline.mode; delete controlled.mode; delete baseline.control; delete controlled.control;
  const same = JSON.stringify(sort(baseline)) === JSON.stringify(sort(controlled));
  return { equivalent: same, exactDifferences: same ? ["OpenPose conditioning disabled vs enabled"] : ["unexpected non-control specification difference"], baselineSpecificationHash: hash(request.baselineSpecification), controlledSpecificationHash: hash(request.controlledSpecification) };
}

function sort(value) { if (Array.isArray(value)) return value.map(sort); if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sort(value[key])])); return value; }
function classifyResidency(before, after) { if (after == null) return "MEMORY_BEHAVIOR_INCONCLUSIVE"; return after >= MEMORY_RESERVE_BYTES && after > before ? "SAME_PROCESS_RESIDENCY_PRESSURE_CONFIRMED" : "SAME_PROCESS_RESIDENCY_PRESSURE_NOT_CONFIRMED"; }
function memoryGain(after) { const bytes = after - SAME_PROCESS_CONTROLLED_RAM; return { freshProcessMemoryGainBytes: bytes, freshProcessMemoryGainMiB: bytes / (1024 * 1024) }; }
function requestHash(request) { return crypto.createHash("sha256").update(JSON.stringify(sort(request))).digest("hex"); }

module.exports = { SAME_PROCESS_CONTROLLED_RAM, validateFreshRequest, executionEquivalence, classifyResidency, memoryGain, requestHash, decide };
