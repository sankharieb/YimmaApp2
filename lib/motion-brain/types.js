"use strict";

const TEACHING_STRATEGIES = Object.freeze([
  "STANDARD_DEMONSTRATION", "DEMONSTRATE_THEN_SLOW", "DEMONSTRATE_THEN_CHILD_PRACTICE",
  "REPEAT_UNTIL_MASTERY", "SINGLE_SIMPLE_ACTION", "ERROR_CORRECTION", "BACKWARD_CHAINING", "FORWARD_CHAINING",
]);
const PARTICIPANT_TYPES = Object.freeze(["LEARNER", "YIMMA", "CAREGIVER", "OBJECT"]);
const MOTION_PRIMITIVES = Object.freeze(["GRIP", "TRANSLATE", "STABILIZE", "CONTACT", "INSERT", "SEAT", "HOLD", "RELEASE"]);
const SEMANTIC_DIRECTIONS = Object.freeze(["STATIONARY", "SUPERIOR", "INFERIOR", "ANTERIOR", "POSTERIOR", "MEDIAL", "LATERAL", "ANTERIOR_INFERIOR", "ANTERIOR_SUPERIOR"]);
const CONTACT_TYPES = Object.freeze(["GRIP", "SURFACE_CONTACT", "ENCLOSURE_CONTACT", "TERMINAL_SEATING", "SUPPORT"]);
const CONTACT_EVENT_TYPES = Object.freeze(["START", "MAINTAIN", "CHANGE", "END", "TERMINAL"]);
const SPEED_POLICY = Object.freeze({ slow_deliberate: 0.65, standard: 1, gentle: 0.8, warm_celebration: 0.9 });
const SENSORY_LIMITS = Object.freeze({ maxSpeedMultiplier: 1, maxSpeedChangePerSecond: 0.3, minimumImportantContactObservationHoldMs: 800 });
const REPETITION_POLICY = Object.freeze({
  STANDARD_DEMONSTRATION: { mode: "FINITE", passes: [{ role: "DEMONSTRATION", speedScale: 1 }] },
  DEMONSTRATE_THEN_SLOW: { mode: "FINITE", passes: [{ role: "DEMONSTRATION", speedScale: 1 }, { role: "SLOW_REPLAY", speedScale: 0.65 }] },
  DEMONSTRATE_THEN_CHILD_PRACTICE: { mode: "FINITE", passes: [{ role: "DEMONSTRATION", speedScale: 1 }, { role: "LEARNER_PRACTICE", speedScale: 0.8 }] },
  SINGLE_SIMPLE_ACTION: { mode: "FINITE", passes: [{ role: "SINGLE_PASS", speedScale: 1 }] },
  ERROR_CORRECTION: { mode: "FINITE", passes: [{ role: "CORRECTIVE_DEMONSTRATION", speedScale: 0.65 }] },
  BACKWARD_CHAINING: { mode: "POLICY", sequencePolicy: "LAST_COMPONENT_FIRST", maximumStaticPasses: 1 },
  FORWARD_CHAINING: { mode: "POLICY", sequencePolicy: "FIRST_COMPONENT_FIRST", maximumStaticPasses: 1 },
  REPEAT_UNTIL_MASTERY: { mode: "POLICY", sequencePolicy: "EXTERNAL_MASTERY_SIGNAL_REQUIRED", maximumStaticPasses: 1 },
});

module.exports = { TEACHING_STRATEGIES, PARTICIPANT_TYPES, MOTION_PRIMITIVES, SEMANTIC_DIRECTIONS, CONTACT_TYPES, CONTACT_EVENT_TYPES, SPEED_POLICY, SENSORY_LIMITS, REPETITION_POLICY };
