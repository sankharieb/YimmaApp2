const assert = require("assert");
const { createKnowledgeGraphService } = require("../lib/knowledge-graph/knowledgeGraphService");

function expectThrows(fn, expectedSubstring) {
  let thrown = null;
  try {
    fn();
  } catch (error) {
    thrown = error;
  }

  assert(thrown, `Expected error containing "${expectedSubstring}"`);
  assert(
    String(thrown.message || thrown).includes(expectedSubstring),
    `Expected error containing "${expectedSubstring}", received "${thrown.message || thrown}"`
  );
}

function getIds(nodes) {
  return nodes.map((node) => node.id);
}

function run() {
  const service = createKnowledgeGraphService();

  assert.strictEqual(service.getGraphVersion(), "1.0.0", "Graph version should match manifest");

  const brushHair = service.getSkill("brush_hair");
  assert.strictEqual(brushHair.id, "brush_hair");
  assert.strictEqual(brushHair.nodeType, "skill");

  const aliasSkill = service.getSkill("hair_brushing");
  assert.strictEqual(aliasSkill.id, "brush_hair", "Alias should resolve to canonical skill");
  assert.strictEqual(service.resolveCanonicalId("hair_brushing"), "brush_hair");

  assert.deepStrictEqual(getIds(service.getPrerequisites("brush_hair")), [
    "recognize_hairbrush",
    "pick_up_hairbrush",
    "tolerate_hair_touch",
  ]);

  assert.deepStrictEqual(getIds(service.getSubskills("brush_hair")), [
    "find_hairbrush",
    "brush_front",
    "brush_left_side",
    "brush_right_side",
    "check_mirror",
    "celebrate_completion",
  ]);

  assert.deepStrictEqual(getIds(service.getTeachingStrategies("brush_hair")), [
    "visual_modeling",
    "step_by_step_guidance",
    "prompt_fading",
  ]);

  assert.deepStrictEqual(getIds(service.getSceneTemplates("brush_hair")), ["bathroom_mirror_counter"]);

  assert.deepStrictEqual(getIds(service.getCharacterActions("brush_hair")), [
    "point_to_hairbrush",
    "demonstrate_brushing_motion",
    "celebrate_success",
  ]);

  assert.deepStrictEqual(getIds(service.getAssessmentMethods("brush_hair")), [
    "independent_assessment",
    "prompted_assessment",
    "partial_assessment",
  ]);

  assert.deepStrictEqual(getIds(service.listSkillsByDomain("daily_living")), ["brush_hair"]);
  assert.deepStrictEqual(getIds(service.listSkillsByDomain("personal_care")), ["brush_hair"]);

  const relatedConcepts = service.findRelatedConcepts("brush_hair");
  assert(
    relatedConcepts.some((entry) => entry.relationshipType === "rendered_with" && entry.node.id === "bathroom_mirror_counter"),
    "Related concepts should include rendered scene template"
  );
  assert(
    relatedConcepts.some((entry) => entry.relationshipType === "supports" && entry.node.id === "personal_care"),
    "Related concepts should include incoming parent domain"
  );

  const validResult = service.validateGraph();
  assert.strictEqual(validResult.valid, true, `Graph validation should pass.\n${validResult.errors.join("\n")}`);

  expectThrows(() => service.getNode("missing_skill"), "Knowledge Graph node not found");

  console.log("Knowledge Graph service tests PASS");
}

try {
  run();
} catch (error) {
  console.error("Knowledge Graph service tests FAIL");
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
