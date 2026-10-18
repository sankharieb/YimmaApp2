"use strict";

const { createYimmaStudioService } = require("./studioService");
const { createStudioAssetRegistry } = require("./asset-registry");
const { createStudioAssetQueryService } = require("./asset-query");

module.exports = {
  createYimmaStudioService,
  createStudioAssetRegistry,
  createStudioAssetQueryService,
};
