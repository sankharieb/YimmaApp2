"use strict";

const fs = require("fs");
const express = require("express");
const path = require("path");

function loadLocalEnvFile(options = {}) {
  const envPath = path.resolve(options.envPath || path.join(process.cwd(), ".env"));
  const overrideExisting = options.overrideExisting !== false;
  if (!fs.existsSync(envPath)) {
    return {
      loaded: false,
      envPath,
      overrideExisting,
    };
  }

  const contents = fs.readFileSync(envPath, "utf8");
  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (overrideExisting || !(key in process.env)) {
      process.env[key] = value;
    }
  }

  return {
    loaded: true,
    envPath,
    overrideExisting,
  };
}

const localEnvStatus = loadLocalEnvFile();

const { createMissionRuntimeService } = require("../../lib/mission-runtime/missionRuntimeService");
const { createHumanReviewService } = require("../../lib/human-review/humanReviewService");
const { createLessonProductionService } = require("../../lib/lesson-production/lessonProductionService");
const { createYimmaStudioService } = require("../../lib/yimma-studio");
const { createRequestValidator } = require("./requestValidation");
const { createRoutes } = require("./routes");

function createYimmaOsApi(options = {}) {
  const app = express();
  const missionRuntimeService =
    options.missionRuntimeService ||
    createMissionRuntimeService({
      dataRoot: path.join(process.cwd(), "data", "mission-runtime"),
    });
  const humanReviewService =
    options.humanReviewService ||
    createHumanReviewService({
      missionRuntimeService,
      dataRoot:
        options.humanReviewDataRoot ||
        path.join(path.dirname(missionRuntimeService._internal.dataRoot), "human-review", "reviews"),
    });
  const lessonProductionService =
    options.lessonProductionService ||
    createLessonProductionService({
      projectRoot: process.cwd(),
      dataRoot: path.join(process.cwd(), "data", "lesson-production"),
    });
  const yimmaStudioService =
    options.yimmaStudioService ||
    createYimmaStudioService({
      projectRoot: process.cwd(),
    });
  const requestValidator = options.requestValidator || createRequestValidator();

  app.use(express.json({ limit: "1mb" }));
  app.use(
    createRoutes({
      missionRuntimeService,
      humanReviewService,
      lessonProductionService,
      yimmaStudioService,
      requestValidator,
    })
  );

  return {
    app,
    missionRuntimeService,
    humanReviewService,
    lessonProductionService,
    yimmaStudioService,
    requestValidator,
  };
}

function startServer(options = {}) {
  const api = createYimmaOsApi(options);
  const host = options.host || "0.0.0.0";
  const port =
    Number.isInteger(options.port)
      ? options.port
      : Number.isInteger(Number(process.env.YIMMA_OS_API_PORT))
        ? Number(process.env.YIMMA_OS_API_PORT)
        : 3002;
  const server = api.app.listen(port, host);
  return {
    ...api,
    server,
    host,
    port,
  };
}

module.exports = {
  createYimmaOsApi,
  startServer,
  loadLocalEnvFile,
};

if (require.main === module) {
  const started = startServer({
    host: process.env.YIMMA_OS_API_HOST || "0.0.0.0",
  });
  started.server.on("listening", () => {
    const registeredAdapters = started.missionRuntimeService._internal.providerAdapterInterface
      .listProviderAdapters()
      .map((adapter) => adapter.adapterId);
    const openAiEnabled = registeredAdapters.includes("openai_provider_adapter_v1");
    const adapterOverride = String(process.env.ADAPTER_OVERRIDE || "").trim() || null;
    const activePort = started.server.address().port;
    console.log("[YIMMA OS]");
    if (localEnvStatus.loaded) {
      console.log(`Loaded local environment from: ${localEnvStatus.envPath}`);
      console.log(`Local environment override existing values: ${localEnvStatus.overrideExisting ? "true" : "false"}`);
    } else {
      console.log(`No local .env found at: ${localEnvStatus.envPath}`);
    }
    console.log(`ADAPTER_OVERRIDE: ${adapterOverride || "not set"}`);
    console.log(`OPENAI_API_KEY present: ${openAiEnabled ? "true" : "false"}`);
    if (openAiEnabled) {
      console.log("Provider Adapter:");
      console.log("openai_provider_adapter_v1");
      console.log("Status:");
      console.log("ENABLED");
    } else {
      console.log("[YIMMA OS] OPENAI_API_KEY not configured.");
      console.log("Using local_mock provider adapter.");
      console.log("Provider Adapter:");
      console.log("local_mock_provider_adapter_v1");
      console.log("Reason:");
      console.log("OPENAI_API_KEY not configured");
    }
    if (adapterOverride) {
      console.log("Adapter Override:");
      console.log(adapterOverride);
    }
    console.log("YIMMA OS API listening on:");
    console.log(`http://127.0.0.1:${activePort} (local)`);
    console.log(`http://10.0.0.44:${activePort} (LAN)`);
  });
}
