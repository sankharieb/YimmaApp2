"use strict";

const fs = require("fs");
const path = require("path");
const { clone, getCertificationRunRoot } = require("./certificationValidation");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function readJson(filePath, fallback = null) {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function createCertificationArtifacts(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "certification-runs"));
  ensureDir(dataRoot);

  function getReportPath(certificationRunId) {
    return path.join(getCertificationRunRoot(dataRoot, certificationRunId), "report.json");
  }

  function getSummaryPath(certificationRunId) {
    return path.join(getCertificationRunRoot(dataRoot, certificationRunId), "summary.txt");
  }

  function persistReport(report, summaryText) {
    writeJson(getReportPath(report.certificationRunId), report);
    ensureDir(path.dirname(getSummaryPath(report.certificationRunId)));
    fs.writeFileSync(getSummaryPath(report.certificationRunId), `${summaryText}\n`);
    return {
      reportPath: getReportPath(report.certificationRunId),
      summaryPath: getSummaryPath(report.certificationRunId),
    };
  }

  function getReport(certificationRunId) {
    const report = readJson(getReportPath(certificationRunId), null);
    if (!report) {
      throw new Error(`Certification report not found: ${certificationRunId}`);
    }
    return clone(report);
  }

  function listReports() {
    return fs
      .readdirSync(dataRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => {
        const report = readJson(getReportPath(entry.name), null);
        return report ? clone(report) : null;
      })
      .filter(Boolean);
  }

  return {
    persistReport,
    getReport,
    listReports,
    _internal: {
      dataRoot,
      getReportPath,
      getSummaryPath,
    },
  };
}

module.exports = {
  createCertificationArtifacts,
};
