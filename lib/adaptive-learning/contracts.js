"use strict";
const { CONTRACT_NAMES, CONTRACT_VERSION } = require("./constants");
const { deterministicId } = require("./canonicalSerialization");
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function deepFreeze(value) { if (!value || typeof value !== "object" || Object.isFrozen(value)) return value; Object.freeze(value); Object.values(value).forEach(deepFreeze); return value; }
function build(contractName, idField, idPrefix, input, immutable = false) { const body = { contractName, contractVersion: CONTRACT_VERSION, ...clone(input) }; if (!body[idField]) body[idField] = deterministicId(idPrefix, body); return immutable ? deepFreeze(body) : body; }
const createLearningGoal = (input) => build(CONTRACT_NAMES.LEARNING_GOAL, "learningGoalId", "goal", input);
const createLearnerSkillState = (input) => build(CONTRACT_NAMES.LEARNER_SKILL_STATE, "learnerSkillStateId", "skill_state", input);
const createTeachingStrategyPlan = (input) => build(CONTRACT_NAMES.TEACHING_STRATEGY_PLAN, "strategyPlanId", "strategy", input);
const createScaffoldingState = (input) => build(CONTRACT_NAMES.SCAFFOLDING_STATE, "scaffoldingStateId", "scaffold", input);
const createLearningEvidence = (input) => build(CONTRACT_NAMES.LEARNING_EVIDENCE, "evidenceId", "evidence", input, true);
const createMasteryState = (input) => build(CONTRACT_NAMES.MASTERY_STATE, "masteryStateId", "mastery", input);
const createGeneralizationState = (input) => build(CONTRACT_NAMES.GENERALIZATION_STATE, "generalizationStateId", "generalization", input);
module.exports = { createLearningGoal, createLearnerSkillState, createTeachingStrategyPlan, createScaffoldingState, createLearningEvidence, createMasteryState, createGeneralizationState, deepFreeze };
