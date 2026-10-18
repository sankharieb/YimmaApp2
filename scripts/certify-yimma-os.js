"use strict";

const { createCertificationService } = require("../lib/yimma-certification/certificationService");
const { CERTIFICATION_STATUSES } = require("../lib/yimma-certification/types");

async function main() {
  const service = createCertificationService();
  const result = await service.certify();
  console.log(result.summaryText);
  process.exit(result.report.status === CERTIFICATION_STATUSES.FAIL ? 1 : 0);
}

main().catch((error) => {
  console.error("YIMMA OS CERTIFICATION FAIL");
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
});
