"use strict";

const { validateAdapter } = require("./providerExecutionValidator");
const { InvalidProviderAdapterError } = require("./providerAdapterErrors");

function createProviderAdapterRegistry() {
  const adapters = new Map();

  function registerAdapter(adapter) {
    const validated = validateAdapter(adapter);
    if (adapters.has(validated.adapterId)) {
      throw new InvalidProviderAdapterError(`Provider adapter already exists: ${validated.adapterId}`);
    }
    adapters.set(validated.adapterId, validated);
    return validated;
  }

  function listAdapters() {
    return [...adapters.values()].sort((left, right) => left.adapterId.localeCompare(right.adapterId));
  }

  function getAdapter(adapterId) {
    const adapter = adapters.get(adapterId);
    if (!adapter) {
      throw new InvalidProviderAdapterError(`Provider adapter not found: ${adapterId}`);
    }
    return adapter;
  }

  function findAdaptersByCapability(capability) {
    return listAdapters().filter((adapter) => adapter.supportedCapabilities.includes(capability));
  }

  function validateAdapterPublic(adapter) {
    return validateAdapter(adapter);
  }

  return {
    registerAdapter,
    listAdapters,
    getAdapter,
    findAdaptersByCapability,
    validateAdapter: validateAdapterPublic,
  };
}

module.exports = {
  createProviderAdapterRegistry,
};
