"use strict";

const fs = require("fs");
const path = require("path");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function createReviewRepository(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "human-review", "reviews"));
  ensureDir(dataRoot);

  function getReviewPath(reviewId) {
    return path.join(dataRoot, `${reviewId}.json`);
  }

  function writeReview(review) {
    fs.writeFileSync(getReviewPath(review.reviewId), `${JSON.stringify(review, null, 2)}\n`);
    return review;
  }

  function getReview(reviewId) {
    const filePath = getReviewPath(reviewId);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Review not found: ${reviewId}`);
    }
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  }

  function listReviews(filters = {}) {
    ensureDir(dataRoot);
    return fs
      .readdirSync(dataRoot, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => JSON.parse(fs.readFileSync(path.join(dataRoot, entry.name), "utf8")))
      .filter((review) => {
        if (filters.missionId && review.missionId !== filters.missionId) {
          return false;
        }
        if (filters.providerExecutionResultId && review.providerExecutionResultId !== filters.providerExecutionResultId) {
          return false;
        }
        if (filters.reviewerId && review.reviewerId !== filters.reviewerId) {
          return false;
        }
        if (filters.reviewerRole && review.reviewerRole !== filters.reviewerRole) {
          return false;
        }
        if (filters.decision && review.decision !== filters.decision) {
          return false;
        }
        return true;
      })
      .sort((left, right) => {
        const leftTime = new Date(left.updatedAt || left.createdAt || 0).getTime();
        const rightTime = new Date(right.updatedAt || right.createdAt || 0).getTime();
        return rightTime - leftTime;
      });
  }

  function getLatestReviewForMission(missionId) {
    return listReviews({ missionId })[0] || null;
  }

  return {
    writeReview,
    getReview,
    listReviews,
    getLatestReviewForMission,
    _internal: {
      dataRoot,
      getReviewPath,
    },
  };
}

module.exports = {
  createReviewRepository,
};
