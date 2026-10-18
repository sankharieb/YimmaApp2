"use strict";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isIsoTimestamp(value) {
  return isNonEmptyString(value) && !Number.isNaN(Date.parse(value));
}

function isRepositoryRelativePath(value) {
  if (!isNonEmptyString(value)) return false;
  const normalized = value.replace(/\\/g, "/");
  if (/^[a-zA-Z]:\//.test(normalized)) return false;
  if (normalized.startsWith("/") || normalized.startsWith("//")) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(normalized)) return false;
  const segments = normalized.split("/");
  return !segments.some((segment) => segment === ".." || segment === "");
}

function isSha256(value) {
  return typeof value === "string" && /^[a-fA-F0-9]{64}$/.test(value);
}

function createCollector() {
  const errors = [];
  return {
    add(path, code, message) {
      errors.push({ path, code, message });
    },
    require(condition, path, code, message) {
      if (!condition) errors.push({ path, code, message });
    },
    result() {
      return { valid: errors.length === 0, errors };
    },
  };
}

function requireObject(collector, value, path) {
  collector.require(isPlainObject(value), path, "OBJECT_REQUIRED", `${path} must be an object`);
  return isPlainObject(value);
}

function requireString(collector, value, path) {
  collector.require(isNonEmptyString(value), path, "STRING_REQUIRED", `${path} must be a non-empty string`);
}

function requireNullableString(collector, value, path) {
  collector.require(value === null || isNonEmptyString(value), path, "NULLABLE_STRING_REQUIRED", `${path} must be null or a non-empty string`);
}

function requireBoolean(collector, value, path) {
  collector.require(typeof value === "boolean", path, "BOOLEAN_REQUIRED", `${path} must be a boolean`);
}

function requireEnum(collector, value, allowed, path) {
  collector.require(allowed.includes(value), path, "INVALID_ENUM", `${path} must be one of ${allowed.join(", ")}`);
}

function requirePositiveInteger(collector, value, path) {
  collector.require(Number.isInteger(value) && value > 0, path, "POSITIVE_INTEGER_REQUIRED", `${path} must be a positive integer`);
}

function requireArray(collector, value, path) {
  collector.require(Array.isArray(value), path, "ARRAY_REQUIRED", `${path} must be an array`);
  return Array.isArray(value);
}

function requireStringArray(collector, value, path) {
  if (!requireArray(collector, value, path)) return;
  value.forEach((entry, index) => requireString(collector, entry, `${path}[${index}]`));
}

function requireIsoTimestamp(collector, value, path, nullable = false) {
  const valid = nullable && value === null ? true : isIsoTimestamp(value);
  collector.require(valid, path, "INVALID_TIMESTAMP", `${path} must be ${nullable ? "null or " : ""}an ISO timestamp`);
}

function requireNormalizedRectangle(collector, value, path, nullable = false) {
  if (nullable && value === null) return;
  if (!requireObject(collector, value, path)) return;
  for (const field of ["x", "y", "width", "height"]) {
    const number = value[field];
    collector.require(
      typeof number === "number" && Number.isFinite(number) && number >= 0 && number <= 1,
      `${path}.${field}`,
      "INVALID_NORMALIZED_VALUE",
      `${path}.${field} must be within 0..1`
    );
  }
  if (["x", "width"].every((field) => typeof value[field] === "number")) {
    collector.require(value.x + value.width <= 1, path, "RECTANGLE_OUT_OF_BOUNDS", `${path} exceeds horizontal bounds`);
  }
  if (["y", "height"].every((field) => typeof value[field] === "number")) {
    collector.require(value.y + value.height <= 1, path, "RECTANGLE_OUT_OF_BOUNDS", `${path} exceeds vertical bounds`);
  }
}

function requireNormalizedInsets(collector, value, path) {
  if (!requireObject(collector, value, path)) return;
  for (const field of ["top", "right", "bottom", "left"]) {
    const number = value[field];
    collector.require(
      typeof number === "number" && Number.isFinite(number) && number >= 0 && number <= 1,
      `${path}.${field}`,
      "INVALID_NORMALIZED_VALUE",
      `${path}.${field} must be within 0..1`
    );
  }
  if (typeof value.left === "number" && typeof value.right === "number") {
    collector.require(value.left + value.right < 1, path, "INVALID_SAFE_AREA", `${path} horizontal insets must leave visible space`);
  }
  if (typeof value.top === "number" && typeof value.bottom === "number") {
    collector.require(value.top + value.bottom < 1, path, "INVALID_SAFE_AREA", `${path} vertical insets must leave visible space`);
  }
}

function findForbiddenFieldPaths(value, forbiddenFields, path = "request", found = []) {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => findForbiddenFieldPaths(entry, forbiddenFields, `${path}[${index}]`, found));
    return found;
  }
  if (!isPlainObject(value)) return found;
  for (const [key, child] of Object.entries(value)) {
    const normalizedKey = key.replace(/[_-]/g, "").toLowerCase();
    const childPath = `${path}.${key}`;
    if (forbiddenFields.includes(normalizedKey)) found.push(childPath);
    findForbiddenFieldPaths(child, forbiddenFields, childPath, found);
  }
  return found;
}

module.exports = {
  isPlainObject,
  isNonEmptyString,
  isIsoTimestamp,
  isRepositoryRelativePath,
  isSha256,
  createCollector,
  requireObject,
  requireString,
  requireNullableString,
  requireBoolean,
  requireEnum,
  requirePositiveInteger,
  requireArray,
  requireStringArray,
  requireIsoTimestamp,
  requireNormalizedRectangle,
  requireNormalizedInsets,
  findForbiddenFieldPaths,
};
