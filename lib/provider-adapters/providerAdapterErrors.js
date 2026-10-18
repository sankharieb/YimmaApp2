"use strict";

class ProviderAdapterError extends Error {
  constructor(message) {
    super(message);
    this.name = "ProviderAdapterError";
  }
}

class InvalidProviderAdapterError extends ProviderAdapterError {
  constructor(message) {
    super(message);
    this.name = "InvalidProviderAdapterError";
  }
}

class ProviderAdapterCapabilityMismatchError extends ProviderAdapterError {
  constructor(message) {
    super(message);
    this.name = "ProviderAdapterCapabilityMismatchError";
  }
}

class ProviderAdapterExecutionError extends ProviderAdapterError {
  constructor(message) {
    super(message);
    this.name = "ProviderAdapterExecutionError";
  }
}

module.exports = {
  ProviderAdapterError,
  InvalidProviderAdapterError,
  ProviderAdapterCapabilityMismatchError,
  ProviderAdapterExecutionError,
};
