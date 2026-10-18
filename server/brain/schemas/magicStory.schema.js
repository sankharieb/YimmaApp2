import Ajv from "ajv";

const ajv = new Ajv({ allErrors: true });

const schema = {
  type: "object",
  additionalProperties: true,
  required: ["title", "musicTrackId", "beats"],
  properties: {
    title: { type: "string", minLength: 1 },
    musicTrackId: { type: "string", minLength: 1 },
    fps: { type: "number" },
    framesPerStep: { type: "number" },
    stepLabels: { type: "array", items: { type: "string" } },
    visualSteps: {
      type: "array",
      items: {
        type: "object",
        required: ["icon", "motion"],
        properties: {
          icon: { type: "string" },
          motion: { type: "string" },
          label: { type: "string" }
        }
      }
    },
    beats: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        required: ["id", "action", "narration"],
        properties: {
          id: { type: "string" },
          action: { type: "string" },
          narration: { type: "string" }
        }
      }
    },
    overlays: { type: "array" },
    style: { type: "object" }
  }
};

const validate = ajv.compile(schema);

export function validateMagicStoryPlan(plan) {
  const valid = validate(plan);
  return { valid: !!valid, errors: validate.errors ?? [] };
}
