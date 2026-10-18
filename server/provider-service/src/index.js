const express = require("express");
const cors = require("cors");
const path = require("path");
const { loadLocalEnv } = require("./env");
const { toStr } = require("./helpers");
const {
  analyzeDrawing,
  generateProviderResponse,
  getUnsupportedReason,
  isSupportedPayload,
  listSupportedFamilies,
} = require("./engine");

loadLocalEnv();

const app = express();
const PORT = Number(process.env.PORT || 3344);
const providerName = toStr(process.env.YIMMA_PROVIDER_NAME, "yimma-rainbow-provider");
const generatedMediaDir = path.resolve(__dirname, "..", "data", "generated-media");

app.use(cors({ origin: "*" }));
app.use(express.json({ limit: "4mb" }));
app.use("/generated-media", express.static(generatedMediaDir));

app.get("/", (_req, res) => {
  res.json({
    ok: true,
    service: providerName,
    mode: toStr(process.env.YIMMA_PROVIDER_MODE, "mock"),
    supportedFamilies: listSupportedFamilies(),
  });
});

app.post("/v1/animate", async (req, res) => {
  try {
    const payload = req.body || {};
    const host = req.get("host");
    const protocolHeader = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
    const protocol = protocolHeader || req.protocol || "http";
    const baseUrl = host ? `${protocol}://${host}` : "";

    if (!isSupportedPayload(payload)) {
      const unsupported = getUnsupportedReason(payload);
      const subject = unsupported.analysis.subjectGuess || "unknown";
      return res.status(422).json({
        error: "subject_not_supported_yet",
        message: `${subject} is not supported by this provider yet.`,
        supportedFamilies: unsupported.supportedFamilies,
      });
    }

    const output = await generateProviderResponse(payload, baseUrl);
    if (!output) {
      const analysis = analyzeDrawing(payload);
      return res.status(422).json({
        error: `${analysis.subjectGuess || "unknown"}_generation_failed`,
        message: "Could not generate provider assets for this drawing.",
      });
    }
    return res.json(output);
  } catch (error) {
    return res.status(500).json({
      error: "provider_failed",
      message: String(error?.message || error),
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ ${providerName} running on http://0.0.0.0:${PORT}`);
});
