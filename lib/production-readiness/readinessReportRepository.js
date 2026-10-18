"use strict";

const fs = require("fs");
const path = require("path");

function persistReadinessReport(report, options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const lessonKey = options.lessonKey;
  if (typeof lessonKey !== "string" || !lessonKey) throw new Error("PRODUCTION_READINESS_LESSON_KEY_REQUIRED");
  const filePath = path.join(projectRoot, "data", "production-readiness", lessonKey, "readiness_report.json");
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  return path.relative(projectRoot, filePath).replace(/\\/g, "/");
}

module.exports = { persistReadinessReport };
