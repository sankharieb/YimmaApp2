"use strict";

const fs = require("fs");
const path = require("path");
const { validateActionDefinition } = require("./actionOntologyValidation");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function createActionOntologyRepository(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const ontologyDirectory = path.resolve(projectRoot, options.ontologyDirectory || "data/action-ontology");

  function loadDefinitions() {
    if (!fs.existsSync(ontologyDirectory)) return [];
    return fs.readdirSync(ontologyDirectory).filter((name) => name.endsWith(".json")).sort().map((name) => {
      const definition = JSON.parse(fs.readFileSync(path.join(ontologyDirectory, name), "utf8"));
      const validation = validateActionDefinition(definition);
      if (!validation.valid) {
        const error = new Error(validation.errors.join(", "));
        error.code = "MOTION_ACTION_DEFINITION_MALFORMED";
        error.fileName = name;
        error.diagnostics = validation.errors;
        throw error;
      }
      return definition;
    });
  }

  function getActionDefinition(actionDefinitionId) {
    const definition = loadDefinitions().find((entry) => entry.actionDefinitionId === actionDefinitionId);
    if (!definition) return null;
    if (definition.approvalStatus !== "APPROVED") {
      const error = new Error(`Action definition is not approved: ${actionDefinitionId}`);
      error.code = "MOTION_ACTION_NOT_APPROVED";
      error.diagnostics = [`approvalStatus=${definition.approvalStatus}`];
      throw error;
    }
    if (definition.productionEligible !== true) {
      const error = new Error(`Action definition is not production eligible: ${actionDefinitionId}`);
      error.code = "MOTION_ACTION_NOT_PRODUCTION_ELIGIBLE";
      error.diagnostics = ["productionEligible=false"];
      throw error;
    }
    return clone(definition);
  }

  return { loadDefinitions, getActionDefinition, ontologyDirectory };
}

module.exports = { createActionOntologyRepository };
