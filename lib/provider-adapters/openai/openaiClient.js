"use strict";

const fs = require("fs");

const DEFAULT_OPENAI_IMAGES_URL = "https://api.openai.com/v1/images/generations";
const DEFAULT_OPENAI_IMAGE_EDITS_URL = "https://api.openai.com/v1/images/edits";
const ALLOWED_OPENAI_IMAGES_PAYLOAD_FIELDS = Object.freeze([
  "model",
  "prompt",
  "size",
  "quality",
  "output_format",
  "n",
]);
const ALLOWED_OPENAI_SCENE_IMAGES_PAYLOAD_FIELDS = Object.freeze([
  "model",
  "prompt",
  "size",
  "quality",
  "output_format",
  "n",
  "referenceImages",
  "referenceImageType",
  "primaryReferencePath",
  "primaryReferenceId",
  "input_fidelity",
]);
const ALLOWED_OPENAI_PRODUCTION_SCENE_IMAGES_PAYLOAD_FIELDS = Object.freeze([
  ...ALLOWED_OPENAI_SCENE_IMAGES_PAYLOAD_FIELDS,
]);

function isRetryableStatus(statusCode) {
  return [429, 500, 502, 503].includes(statusCode);
}

function createProviderExecutionError(message, details = {}) {
  const error = new Error(message);
  error.name = "ProviderAdapterExecutionError";
  Object.assign(error, details);
  return error;
}

function validateOpenAiImagesPayload(payload) {
  const payloadObject = payload && typeof payload === "object" ? payload : {};
  for (const field of Object.keys(payloadObject)) {
    if (!ALLOWED_OPENAI_IMAGES_PAYLOAD_FIELDS.includes(field)) {
      throw createProviderExecutionError(`[openaiAdapter] Unsupported OpenAI payload field: ${field}`, {
        code: "OPENAI_UNSUPPORTED_PAYLOAD_FIELD",
        retryable: false,
        field,
      });
    }
  }
}

function validateOpenAiSceneImagesPayload(payload) {
  const payloadObject = payload && typeof payload === "object" ? payload : {};
  for (const field of Object.keys(payloadObject)) {
    if (!ALLOWED_OPENAI_SCENE_IMAGES_PAYLOAD_FIELDS.includes(field)) {
      throw createProviderExecutionError(`[openaiAdapter] Unsupported OpenAI scene payload field: ${field}`, {
        code: "OPENAI_UNSUPPORTED_SCENE_PAYLOAD_FIELD",
        retryable: false,
        field,
      });
    }
  }
  if (!Array.isArray(payloadObject.referenceImages) || payloadObject.referenceImages.length === 0) {
    throw createProviderExecutionError("[openaiAdapter] Missing canonical Yimma reference image", {
      code: "OPENAI_MASCOT_REFERENCE_MISSING",
      retryable: false,
    });
  }
}

function validateOpenAiProductionSceneImagesPayload(payload) {
  const payloadObject = payload && typeof payload === "object" ? payload : {};
  for (const field of Object.keys(payloadObject)) {
    if (!ALLOWED_OPENAI_PRODUCTION_SCENE_IMAGES_PAYLOAD_FIELDS.includes(field)) {
      throw createProviderExecutionError(`[openaiAdapter] Unsupported OpenAI production scene payload field: ${field}`, {
        code: "OPENAI_UNSUPPORTED_PRODUCTION_SCENE_PAYLOAD_FIELD",
        retryable: false,
        field,
      });
    }
  }
  if (!Array.isArray(payloadObject.referenceImages) || payloadObject.referenceImages.length === 0) {
    throw createProviderExecutionError("[openaiAdapter] Missing production scene reference images", {
      code: "OPENAI_PRODUCTION_SCENE_REFERENCES_MISSING",
      retryable: false,
    });
  }
}

function createOpenAiClient(options = {}) {
  const apiKey = options.apiKey || process.env.OPENAI_API_KEY || null;
  const endpoint = options.endpoint || DEFAULT_OPENAI_IMAGES_URL;
  const editsEndpoint = options.editsEndpoint || DEFAULT_OPENAI_IMAGE_EDITS_URL;
  const fetchImpl = options.fetchImpl || global.fetch;

  async function generateImage(payload) {
    if (!apiKey) {
      throw createProviderExecutionError("OPENAI_API_KEY is not configured.", {
        code: "OPENAI_API_KEY_MISSING",
        retryable: false,
      });
    }
    if (typeof fetchImpl !== "function") {
      throw createProviderExecutionError("Fetch implementation is unavailable for OpenAI client.", {
        code: "OPENAI_FETCH_UNAVAILABLE",
        retryable: false,
      });
    }
    validateOpenAiImagesPayload(payload);

    const startedAt = Date.now();
    console.log("[OpenAIAdapter] endpoint:", "images/generations");
    let response;
    try {
      response = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
    } catch (error) {
      throw createProviderExecutionError(`OpenAI request failed: ${error.message}`, {
        code: "OPENAI_NETWORK_ERROR",
        retryable: true,
        cause: error,
      });
    }

    let body;
    try {
      body = await response.json();
    } catch (error) {
      throw createProviderExecutionError("OpenAI returned a non-JSON response.", {
        code: "OPENAI_INVALID_JSON",
        retryable: response.ok ? false : isRetryableStatus(response.status),
        statusCode: response.status,
        cause: error,
      });
    }

    if (!response.ok) {
      const message =
        body?.error?.message ||
        `OpenAI Images API failed with HTTP ${response.status}.`;
      throw createProviderExecutionError(message, {
        code: "OPENAI_HTTP_ERROR",
        statusCode: response.status,
        retryable: isRetryableStatus(response.status),
        responseBody: body,
      });
    }

    return {
      body,
      latencyMs: Date.now() - startedAt,
      statusCode: response.status,
    };
  }

  async function executeSceneImageRequest(payload) {
    if (!apiKey) {
      throw createProviderExecutionError("OPENAI_API_KEY is not configured.", {
        code: "OPENAI_API_KEY_MISSING",
        retryable: false,
      });
    }
    if (typeof fetchImpl !== "function") {
      throw createProviderExecutionError("Fetch implementation is unavailable for OpenAI client.", {
        code: "OPENAI_FETCH_UNAVAILABLE",
        retryable: false,
      });
    }
    console.log("[OpenAIAdapter] endpoint:", "images/edits");
    console.log("[OpenAIAdapter] reference image used:", Array.isArray(payload.referenceImages) && payload.referenceImages.length > 0);
    console.log("[OpenAIAdapter] primary reference path:", payload.primaryReferencePath || null);
    console.log("[OpenAIAdapter] primary reference id:", payload.primaryReferenceId || null);
    console.log("[OpenAIAdapter] reference image count:", Array.isArray(payload.referenceImages) ? payload.referenceImages.length : 0);

    const formData = new FormData();
    formData.set("model", String(payload.model));
    formData.set("prompt", String(payload.prompt));
    formData.set("size", String(payload.size));
    formData.set("quality", String(payload.quality));
    formData.set("output_format", String(payload.output_format));
    if (payload.input_fidelity) formData.set("input_fidelity", String(payload.input_fidelity));
    formData.set("n", String(payload.n));

    const uploadDiagnostics = [];
    for (const referenceImage of payload.referenceImages) {
      const fileBuffer = fs.readFileSync(referenceImage.path);
      const fileName = String(referenceImage.path).split(/[\\/]/).pop() || "yimma-reference.png";
      const blob = new Blob([fileBuffer], { type: "image/png" });
      formData.append("image[]", blob, fileName);
      uploadDiagnostics.push({
        id: referenceImage.id,
        fileName,
        byteLength: fileBuffer.length,
        isPrimary: referenceImage.path === payload.primaryReferencePath,
      });
    }
    console.log("[OpenAIAdapter] reference upload diagnostics:", uploadDiagnostics);

    const startedAt = Date.now();
    let response;
    try {
      response = await fetchImpl(editsEndpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        body: formData,
      });
    } catch (error) {
      throw createProviderExecutionError(`OpenAI request failed: ${error.message}`, {
        code: "OPENAI_NETWORK_ERROR",
        retryable: true,
        cause: error,
      });
    }

    let body;
    try {
      body = await response.json();
    } catch (error) {
      throw createProviderExecutionError("OpenAI returned a non-JSON response.", {
        code: "OPENAI_INVALID_JSON",
        retryable: response.ok ? false : isRetryableStatus(response.status),
        statusCode: response.status,
        cause: error,
      });
    }

    if (!response.ok) {
      const message =
        body?.error?.message ||
        `OpenAI Images API failed with HTTP ${response.status}.`;
      throw createProviderExecutionError(message, {
        code: "OPENAI_HTTP_ERROR",
        statusCode: response.status,
        retryable: isRetryableStatus(response.status),
        responseBody: body,
      });
    }

    return {
      body,
      latencyMs: Date.now() - startedAt,
      statusCode: response.status,
    };
  }

  async function generateSceneImage(payload) {
    validateOpenAiSceneImagesPayload(payload);
    return executeSceneImageRequest(payload);
  }

  async function generateProductionSceneImage(payload) {
    validateOpenAiProductionSceneImagesPayload(payload);
    return executeSceneImageRequest(payload);
  }

  return {
    generateImage,
    generateSceneImage,
    generateProductionSceneImage,
    _internal: {
      endpoint,
      editsEndpoint,
    },
  };
}

module.exports = {
  DEFAULT_OPENAI_IMAGES_URL,
  DEFAULT_OPENAI_IMAGE_EDITS_URL,
  ALLOWED_OPENAI_IMAGES_PAYLOAD_FIELDS,
  ALLOWED_OPENAI_SCENE_IMAGES_PAYLOAD_FIELDS,
  ALLOWED_OPENAI_PRODUCTION_SCENE_IMAGES_PAYLOAD_FIELDS,
  isRetryableStatus,
  validateOpenAiImagesPayload,
  validateOpenAiSceneImagesPayload,
  validateOpenAiProductionSceneImagesPayload,
  createOpenAiClient,
};
