"use strict";

const API_ROOT = "https://cloud.leonardo.ai/api/rest/v1";

function createError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function createLeonardoClient(options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const apiKey = options.apiKey || process.env.LEONARDO_API_KEY || "";
  const allowNetwork = options.allowNetwork === true;
  const allowBillableGeneration = options.allowBillableGeneration === true;

  async function request(pathname, init = {}, billable = false) {
    if (!allowNetwork) throw createError("LEONARDO_NETWORK_DISABLED", "Leonardo network access is disabled.");
    if (billable && !allowBillableGeneration) throw createError("LEONARDO_PAID_GENERATION_NOT_AUTHORIZED", "Paid Leonardo generation is not authorized.");
    if (!apiKey) throw createError("LEONARDO_API_KEY_REQUIRED", "Leonardo API key is required for a live request.");
    if (typeof fetchImpl !== "function") throw createError("LEONARDO_FETCH_NOT_AVAILABLE", "No fetch implementation is available.");
    const response = await fetchImpl(`${API_ROOT}${pathname}`, {
      ...init,
      headers: { accept: "application/json", authorization: `Bearer ${apiKey}`, ...(init.headers || {}) },
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw createError("LEONARDO_API_REQUEST_FAILED", body?.error || `Leonardo request failed with HTTP ${response.status}.`);
    return body;
  }

  return {
    createGeneration(payload) {
      return request("/generations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }, true);
    },
    getGeneration(generationId) {
      return request(`/generations/${encodeURIComponent(generationId)}`, { method: "GET" }, false);
    },
  };
}

module.exports = { API_ROOT, createLeonardoClient };
