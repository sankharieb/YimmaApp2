"use strict";

const { createKnowledgeGraphService } = require("../../lib/knowledge-graph/knowledgeGraphService");
const { PROVIDER_CONTAMINATION_TERMS, ERROR_CODES } = require("./types");
const {
  resolveLearnerVisualIdentityContract,
} = require("../../lib/learner-identity/learnerVisualIdentityContract");

function assert(condition, message, code = ERROR_CODES.INVALID_REQUEST) {
  if (!condition) {
    const error = new Error(message);
    error.code = code;
    throw error;
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function scanForProviderContamination(value, hits = []) {
  if (typeof value === "string") {
    const lowered = value.toLowerCase();
    for (const term of PROVIDER_CONTAMINATION_TERMS) {
      if (lowered.includes(term)) {
        hits.push(term);
      }
    }
    if (lowered.includes("http://") || lowered.includes("https://")) {
      hits.push("url");
    }
    return hits;
  }
  if (Array.isArray(value)) {
    value.forEach((entry) => scanForProviderContamination(entry, hits));
    return hits;
  }
  if (isPlainObject(value)) {
    for (const [key, entry] of Object.entries(value)) {
      const loweredKey = key.toLowerCase();
      if (
        loweredKey.includes("provider") ||
        loweredKey.includes("prompt") ||
        loweredKey.includes("api") ||
        loweredKey.includes("url")
      ) {
        hits.push(key);
      }
      scanForProviderContamination(entry, hits);
    }
  }
  return hits;
}

function createRequestValidator(options = {}) {
  const knowledgeGraphService = options.knowledgeGraphService || createKnowledgeGraphService();

  function assertNoProviderContamination(value) {
    const hits = [...new Set(scanForProviderContamination(value, []))];
    assert(hits.length === 0, `Request contains provider contamination: ${hits.join(", ")}`, ERROR_CODES.PROVIDER_CONTAMINATION);
  }

  function resolveSkill(requestedSkill) {
    assert(typeof requestedSkill === "string" && requestedSkill.trim().length > 0, "requestedSkill must be a non-empty string");
    const canonicalSkillId = knowledgeGraphService.resolveCanonicalId(requestedSkill.trim());
    assert(canonicalSkillId, `Unknown skill: ${requestedSkill}`, ERROR_CODES.UNKNOWN_SKILL);
    knowledgeGraphService.getSkill(canonicalSkillId);
    return canonicalSkillId;
  }

  function validateMissionCreateRequest(body) {
    assert(isPlainObject(body), "request body must be a plain object");
    assertNoProviderContamination(body);
    assert(typeof body.childId === "string" && body.childId.trim().length > 0, "childId must be a non-empty string");
    assert(typeof body.requestedBy === "string" && body.requestedBy.trim().length > 0, "requestedBy must be a non-empty string");
    if (body.priority != null) {
      assert(Number.isInteger(body.priority), "priority must be an integer when provided");
    }
    if (body.metadata != null) {
      assert(isPlainObject(body.metadata), "metadata must be a plain object when provided");
    }

    const childId = body.childId.trim();
    return {
      childId,
      requestedSkill: resolveSkill(body.requestedSkill),
      requestedBy: body.requestedBy.trim(),
      learnerVisualIdentity: resolveLearnerVisualIdentityContract({
        childId,
        learnerVisualIdentity: body.learnerVisualIdentity,
        boundary: "POST /missions requestValidation",
      }),
      priority: body.priority,
      metadata: body.metadata ? JSON.parse(JSON.stringify(body.metadata)) : {},
    };
  }

  function validateStudioBuildRequest(body) {
    assert(isPlainObject(body), "studio build request body must be a plain object");
    assertNoProviderContamination(body);
    assert(typeof body.intent === "string" && body.intent.trim().length > 0, "intent must be a non-empty string");
    assert(typeof body.title === "string" && body.title.trim().length > 0, "title must be a non-empty string");
    if (body.learnerProfile != null) {
      assert(isPlainObject(body.learnerProfile), "learnerProfile must be a plain object when provided");
    }
    return {
      lessonId:
        typeof body.lessonId === "string" && body.lessonId.trim().length > 0
          ? body.lessonId.trim()
          : "brush_hair_basic",
      intent: body.intent.trim(),
      title: body.title.trim(),
      learnerProfile: body.learnerProfile ? JSON.parse(JSON.stringify(body.learnerProfile)) : {},
      outputIntent:
        typeof body.outputIntent === "string" && body.outputIntent.trim().length > 0
          ? body.outputIntent.trim()
          : "training_video",
    };
  }

  function validateMissionId(missionId) {
    assert(typeof missionId === "string" && missionId.trim().length > 0, "missionId must be a non-empty string");
    return missionId.trim();
  }

  function validateReviewId(reviewId) {
    assert(typeof reviewId === "string" && reviewId.trim().length > 0, "reviewId must be a non-empty string");
    return reviewId.trim();
  }

  function validateReviewRequest(body) {
    assert(isPlainObject(body), "review request body must be a plain object");
    assert(
      typeof body.providerExecutionResultId === "string" && body.providerExecutionResultId.trim().length > 0,
      "providerExecutionResultId must be a non-empty string"
    );
    assert(typeof body.reviewerId === "string" && body.reviewerId.trim().length > 0, "reviewerId must be a non-empty string");
    assert(typeof body.reviewerRole === "string" && body.reviewerRole.trim().length > 0, "reviewerRole must be a non-empty string");
    assert(typeof body.decision === "string" && body.decision.trim().length > 0, "decision must be a non-empty string");
    if (body.reasons != null) {
      assert(Array.isArray(body.reasons), "reasons must be an array when provided");
    }
    if (body.notes != null) {
      assert(typeof body.notes === "string", "notes must be a string when provided");
      assertNoProviderContamination(body.notes);
    }

    return {
      providerExecutionResultId: body.providerExecutionResultId.trim(),
      reviewerId: body.reviewerId.trim(),
      reviewerRole: body.reviewerRole.trim(),
      decision: body.decision.trim(),
      reasons: Array.isArray(body.reasons)
        ? body.reasons.map((entry) => String(entry || "").trim()).filter(Boolean)
        : [],
      notes: typeof body.notes === "string" ? body.notes : "",
    };
  }

  function validateRegenerationRequest(body) {
    assert(isPlainObject(body), "regeneration request body must be a plain object");
    if (body.reviewId != null) {
      assert(typeof body.reviewId === "string" && body.reviewId.trim().length > 0, "reviewId must be a non-empty string when provided");
    }
    if (body.providerProfileId != null) {
      assert(
        typeof body.providerProfileId === "string" && body.providerProfileId.trim().length > 0,
        "providerProfileId must be a non-empty string when provided"
      );
    }
    if (body.requestedBy != null) {
      assert(typeof body.requestedBy === "string" && body.requestedBy.trim().length > 0, "requestedBy must be a non-empty string when provided");
      assertNoProviderContamination(body.requestedBy);
    }
    if (body.priority != null) {
      assert(Number.isInteger(body.priority), "priority must be an integer when provided");
    }
    return {
      reviewId: typeof body.reviewId === "string" ? body.reviewId.trim() : null,
      providerProfileId:
        typeof body.providerProfileId === "string" ? body.providerProfileId.trim() : null,
      requestedBy: typeof body.requestedBy === "string" ? body.requestedBy.trim() : null,
      priority: Number.isInteger(body.priority) ? body.priority : null,
    };
  }

  function validateReviewFilters(query) {
    if (!isPlainObject(query)) {
      return {};
    }
    const filters = {};
    if (typeof query.missionId === "string" && query.missionId.trim()) {
      filters.missionId = query.missionId.trim();
    }
    if (
      typeof query.providerExecutionResultId === "string" &&
      query.providerExecutionResultId.trim()
    ) {
      filters.providerExecutionResultId = query.providerExecutionResultId.trim();
    }
    if (typeof query.reviewerId === "string" && query.reviewerId.trim()) {
      filters.reviewerId = query.reviewerId.trim();
    }
    if (typeof query.reviewerRole === "string" && query.reviewerRole.trim()) {
      filters.reviewerRole = query.reviewerRole.trim();
    }
    if (typeof query.decision === "string" && query.decision.trim()) {
      filters.decision = query.decision.trim();
    }
    return filters;
  }

  return {
    validateMissionCreateRequest,
    validateStudioBuildRequest,
    validateMissionId,
    validateReviewId,
    validateReviewRequest,
    validateRegenerationRequest,
    validateReviewFilters,
    assertNoProviderContamination,
    resolveSkill,
    _internal: {
      knowledgeGraphService,
      scanForProviderContamination,
    },
  };
}

module.exports = {
  createRequestValidator,
};
