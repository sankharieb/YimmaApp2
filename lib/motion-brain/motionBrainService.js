"use strict";

const { createTeachingActionInterpreter } = require("./teachingActionInterpreter");
const { generateMotionPlan } = require("./motionPlanGenerator");

function createMotionBrainService(options = {}) {
  const interpreter = options.interpreter || createTeachingActionInterpreter(options);

  function interpretLessonStep(lessonStep) {
    return interpreter.interpret(lessonStep);
  }

  function planTeachingAction(teachingAction, planOptions = {}) {
    try { return { ok: true, status: "READY", motionPlan: generateMotionPlan(teachingAction, planOptions) }; }
    catch (error) { return { ok: false, status: "BLOCKED", code: error.code || "MOTION_PLAN_FAILED", diagnostics: error.diagnostics || [error.message] }; }
  }

  function planLessonStep(lessonStep, planOptions = {}) {
    const interpreted = interpretLessonStep(lessonStep);
    if (!interpreted.ok) return interpreted;
    const planned = planTeachingAction(interpreted.teachingAction, planOptions);
    return planned.ok ? { ...planned, teachingAction: interpreted.teachingAction } : planned;
  }

  return { interpretLessonStep, planTeachingAction, planLessonStep, interpreter };
}

module.exports = { createMotionBrainService };
