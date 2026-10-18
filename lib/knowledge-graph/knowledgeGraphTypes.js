"use strict";

const RELATIONSHIP_TYPES = Object.freeze({
  REQUIRES: "requires",
  SUPPORTS: "supports",
  BREAKS_DOWN_INTO: "breaks_down_into",
  GENERALIZES_TO: "generalizes_to",
  ASSESSED_BY: "assessed_by",
  TAUGHT_BY: "taught_by",
  RENDERED_WITH: "rendered_with",
  PERFORMED_BY_YIMMA_AS: "performed_by_yimma_as",
  REINFORCED_BY: "reinforced_by",
  CONTRAINDICATED_BY: "contraindicated_by",
  ADAPTED_FOR: "adapted_for",
});

const NODE_TYPES = Object.freeze({
  DOMAIN: "domain",
  SKILL: "skill",
  STRATEGY: "strategy",
  SCENE_TEMPLATE: "scene_template",
  CHARACTER_ACTION: "character_action",
  ASSESSMENT: "assessment",
  REINFORCEMENT: "reinforcement",
  OBJECT: "object",
});

module.exports = {
  NODE_TYPES,
  RELATIONSHIP_TYPES,
};
