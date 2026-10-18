const fs = require("fs");
const path = require("path");

const DEFAULT_VISION_MODEL = process.env.OPENAI_VISION_MODEL || "gpt-4.1-mini";

function getMimeTypeFromExtension(filePath) {
  const ext = path.extname(filePath || "").toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return "application/octet-stream";
}

function fileToDataUrl(filePath) {
  const buffer = fs.readFileSync(filePath);
  const mimeType = getMimeTypeFromExtension(filePath);
  return `data:${mimeType};base64,${buffer.toString("base64")}`;
}

function normalizeFeatureScores(raw) {
  const features = [
    "eyes",
    "gills",
    "freckles",
    "mouth",
    "headShape",
    "bodyProportions",
    "color",
    "expression",
  ];

  const next = {};
  for (const feature of features) {
    const value = Number(raw?.[feature]);
    next[feature] = Number.isFinite(value)
      ? Math.max(0, Math.min(100, Math.round(value)))
      : 0;
  }
  return next;
}

function normalizeFlags(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => String(item || "").trim()).filter(Boolean);
}

function getIdentityVerificationStatus(score) {
  if (score >= 90) return "passed";
  if (score >= 80) return "manual_review";
  return "failed";
}

function buildNotRunResult(reason) {
  return {
    identityVerificationStatus: "not_run",
    identityScore: 0,
    mascotIdentityPreserved: false,
    featureScores: {
      eyes: 0,
      gills: 0,
      freckles: 0,
      mouth: 0,
      headShape: 0,
      bodyProportions: 0,
      color: 0,
      expression: 0,
    },
    flags: reason ? [reason] : ["Identity verifier did not run."],
    verifierModel: DEFAULT_VISION_MODEL,
  };
}

async function parseVerifierResponse(response) {
  const text =
    response?.output_text ||
    response?.output?.flatMap?.((item) => item?.content || [])?.map?.((item) => item?.text || "").join("\n") ||
    "";

  if (!text) {
    throw new Error("Identity verifier returned no text output.");
  }

  const normalized = text.trim();
  const jsonCandidate = normalized.startsWith("```")
    ? normalized.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
    : normalized;
  const parsed = JSON.parse(jsonCandidate);
  const identityScore = Math.max(0, Math.min(100, Math.round(Number(parsed?.identityScore) || 0)));
  const featureScores = normalizeFeatureScores(parsed?.featureScores);
  const flags = normalizeFlags(parsed?.flags);
  const identityVerificationStatus = getIdentityVerificationStatus(identityScore);

  return {
    identityVerificationStatus,
    identityScore,
    mascotIdentityPreserved: identityVerificationStatus === "passed",
    featureScores,
    flags,
    verifierModel: DEFAULT_VISION_MODEL,
  };
}

async function verifyMascotIdentity({
  client,
  canonicalReferencePath,
  generatedImageUrl,
  generatedImageBase64,
}) {
  if (!client || !canonicalReferencePath) {
    return buildNotRunResult("Identity verifier missing client or canonical reference.");
  }

  if (!fs.existsSync(canonicalReferencePath)) {
    return buildNotRunResult("Canonical mascot reference image was not found for verification.");
  }

  if (!generatedImageUrl && !generatedImageBase64) {
    return buildNotRunResult("Generated lesson image was unavailable for verification.");
  }

  const canonicalDataUrl = fileToDataUrl(canonicalReferencePath);
  const generatedDataUrl = generatedImageBase64
    ? `data:image/png;base64,${generatedImageBase64}`
    : generatedImageUrl;

  const verifierPrompt = [
    "Compare these two mascot images.",
    "Image 1 is the canonical approved Yimma mascot reference.",
    "Image 2 is the generated lesson scene output.",
    "Evaluate whether Image 2 preserves the exact same Yimma identity.",
    "Score these features from 0 to 100: eyes, gills, freckles, mouth, headShape, bodyProportions, color, expression.",
    "Return strict JSON only with this shape:",
    "{",
    '  "identityScore": number,',
    '  "featureScores": {',
    '    "eyes": number,',
    '    "gills": number,',
    '    "freckles": number,',
    '    "mouth": number,',
    '    "headShape": number,',
    '    "bodyProportions": number,',
    '    "color": number,',
    '    "expression": number',
    "  },",
    '  "flags": string[]',
    "}",
    "Focus on facial identity first: eye size/spacing, freckles, mouth, head shape, gill detail, and color fidelity.",
    "Do not describe the environment. Only evaluate mascot identity preservation.",
  ].join("\n");

  try {
    const response = await client.responses.create({
      model: DEFAULT_VISION_MODEL,
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: verifierPrompt },
            { type: "input_image", image_url: canonicalDataUrl },
            { type: "input_image", image_url: generatedDataUrl },
          ],
        },
      ],
    });

    return await parseVerifierResponse(response);
  } catch (error) {
    return buildNotRunResult(
      error instanceof Error ? `Identity verifier failed: ${error.message}` : "Identity verifier failed."
    );
  }
}

module.exports = {
  verifyMascotIdentity,
  getIdentityVerificationStatus,
  buildNotRunResult,
};
