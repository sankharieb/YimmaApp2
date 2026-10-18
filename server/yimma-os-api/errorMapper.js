"use strict";

const { ERROR_CODES } = require("./types");
const { mapError } = require("./responseMapper");

function inferStatusCode(code) {
  switch (code) {
    case ERROR_CODES.INVALID_REQUEST:
    case ERROR_CODES.UNKNOWN_SKILL:
    case ERROR_CODES.PROVIDER_CONTAMINATION:
    case ERROR_CODES.INVALID_STATE:
      return 400;
    case ERROR_CODES.NOT_FOUND:
      return 404;
    case ERROR_CODES.CONFLICT:
      return 409;
    default:
      return 500;
  }
}

function inferErrorCode(error) {
  const message = String(error && error.message ? error.message : error || "");
  if (/Knowledge Graph node not found|Unknown skill/i.test(message)) {
    return ERROR_CODES.UNKNOWN_SKILL;
  }
  if (/forbidden contamination|provider contamination/i.test(message)) {
    return ERROR_CODES.PROVIDER_CONTAMINATION;
  }
  if (/Mission not found/i.test(message)) {
    return ERROR_CODES.NOT_FOUND;
  }
  if (/Active mission already exists/i.test(message)) {
    return ERROR_CODES.CONFLICT;
  }
  if (/cannot .* from state|Invalid mission state transition/i.test(message)) {
    return ERROR_CODES.INVALID_STATE;
  }
  if (/must (?:be|match)|required|invalid/i.test(message)) {
    return ERROR_CODES.INVALID_REQUEST;
  }
  return ERROR_CODES.INTERNAL_ERROR;
}

function mapServiceError(error) {
  const code = inferErrorCode(error);
  return {
    statusCode: inferStatusCode(code),
    body: mapError(
      code,
      error instanceof Error ? error.message : String(error),
      error && typeof error === "object" ? error.details || null : null
    ),
  };
}

module.exports = {
  mapServiceError,
};
