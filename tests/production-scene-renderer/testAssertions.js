"use strict";

const assert = require("assert");

function assertValid(result, label) {
  assert.strictEqual(result.valid, true, `${label} expected valid: ${JSON.stringify(result.errors, null, 2)}`);
  assert.deepStrictEqual(result.errors, []);
}

function assertInvalid(result, code, label) {
  assert.strictEqual(result.valid, false, `${label} expected invalid`);
  assert(result.errors.some((error) => error.code === code), `${label} expected ${code}: ${JSON.stringify(result.errors, null, 2)}`);
}

module.exports = { assertValid, assertInvalid };
