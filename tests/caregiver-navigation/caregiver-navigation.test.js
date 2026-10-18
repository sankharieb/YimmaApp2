"use strict";
/* global __dirname */

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const projectRoot = path.resolve(__dirname, "../..");

function read(relativePath) {
  return fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
}

function extractHubCards(source) {
  return [...source.matchAll(/<HubCard\s+title="([^"]+)"[\s\S]*?router\.push\("([^"]+)"/g)].map(
    (match) => ({ title: match[1], route: match[2] })
  );
}

function runCaregiverNavigationTests() {
  const hubSource = read("app/caregiver/index.tsx");
  const developerSource = read("app/caregiver/developer-tools.tsx");
  const progressSource = read("app/caregiver/progress.tsx");
  const settingsSource = read("app/(tabs)/settings.tsx");
  const cards = extractHubCards(hubSource);

  assert.deepStrictEqual(cards.slice(0, 7), [
    { title: "Personalized care episodes", route: "/caregiver/care-episodes" },
    { title: "Mission Assignment", route: "/routines" },
    { title: "Child Profile", route: "/profile" },
    { title: "Create Lesson", route: "/caregiver/care-episodes" },
    { title: "Progress & Insights", route: "/caregiver/progress" },
    { title: "Mission Scheduler", route: "/caregiver/schedule" },
    { title: "Settings", route: "/settings" },
  ]);
  assert.strictEqual(cards[7].title, "Developer Tools");
  assert(fs.existsSync(path.join(projectRoot, "app/(tabs)/profile.tsx")), "Child Profile route is missing");
  assert.match(hubSource, /title="Child Profile"[\s\S]*sub="Create or update your child's care and learning profile\."[\s\S]*router\.push\("\/profile"/);
  assert.match(hubSource, /\{__DEV__ \? \([\s\S]*title="Developer Tools"/);

  const hiddenProductionTitles = [
    "Mission Brain",
    "Concept Learning",
    "Storyboard Preview",
    "Scene Script Preview",
    "Media Blueprint Preview",
    "Generator Prompt Preview",
    "Scene Generation Queue",
    "Generation Monitor",
    "Provider Adapter Preview",
    "Provider Export Preview",
    "Native Render Preview",
    "AI Test (DEV)",
  ];
  for (const title of hiddenProductionTitles) {
    assert.strictEqual(cards.some((card) => card.title === title), false, `${title} leaked into the production hub`);
    assert(developerSource.includes(`["${title}",`), `${title} is missing from Developer Tools`);
  }

  const developerRoutes = [...developerSource.matchAll(/\["[^"]+", "([^"]+)"\]/g)].map(
    (match) => match[1]
  );
  for (const route of developerRoutes) {
    const relativeRoute = route === "/ai-test" ? "app/ai-test.tsx" : `app${route}.tsx`;
    assert(fs.existsSync(path.join(projectRoot, relativeRoute)), `Developer route is missing: ${route}`);
  }

  assert.match(progressSource, /Progress &amp; Insights/);
  assert.match(progressSource, /router\.push\("\/caregiver\/independence"/);
  assert.match(settingsSource, /\{__DEV__ \? \([\s\S]*title="Developer Tools"/);
  assert.doesNotMatch(settingsSource, /title="AI Test \(DEV\)"/);
}

module.exports = { runCaregiverNavigationTests };

if (require.main === module) {
  try {
    runCaregiverNavigationTests();
    console.log("Caregiver navigation tests PASS");
  } catch (error) {
    console.error("Caregiver navigation tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}
