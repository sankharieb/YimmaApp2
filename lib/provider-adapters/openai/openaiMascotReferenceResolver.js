"use strict";

const {
  resolveYimmaMascotReferencePackage,
} = require("./yimmaStudioMascotReferenceResolver");

function resolveCanonicalYimmaReference(options = {}) {
  return resolveYimmaMascotReferencePackage(options.renderRequest || {}, options);
}

module.exports = {
  resolveCanonicalYimmaReference,
};
