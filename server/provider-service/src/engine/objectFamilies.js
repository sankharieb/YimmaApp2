const rainbowFamily = require("./families/rainbowFamily");
const sunFamily = require("./families/sunFamily");
const cloudFamily = require("./families/cloudFamily");
const treeFamily = require("./families/treeFamily");
const houseFamily = require("./families/houseFamily");
const personFamily = require("./families/personFamily");
const dogFamily = require("./families/dogFamily");
const catFamily = require("./families/catFamily");
const boatFamily = require("./families/boatFamily");
const ballFamily = require("./families/ballFamily");
const moonFamily = require("./families/moonFamily");
const starFamily = require("./families/starFamily");
const carFamily = require("./families/carFamily");
const flowerFamily = require("./families/flowerFamily");
const birdFamily = require("./families/birdFamily");
const planeFamily = require("./families/planeFamily");
const fishFamily = require("./families/fishFamily");
const rocketFamily = require("./families/rocketFamily");
const abstractMagicFamily = require("./families/abstractMagicFamily");

const FAMILY_ALIASES = {
  rainbow: ["rainbow"],
  sun: ["sun"],
  cloud: ["cloud"],
  car: ["car", "vehicle", "truck", "automobile", "bus"],
  bird: ["bird", "sky creature", "wing", "wings"],
  plane: ["plane", "airplane", "jet", "flying object"],
  fish: ["fish", "sea creature", "underwater", "swimmer"],
  dog: ["dog", "puppy", "pet dog", "doggy"],
  cat: ["cat", "kitty", "kitten", "pet cat"],
  boat: ["boat", "sailboat", "little boat"],
  ball: ["ball", "play ball", "toy ball"],
  moon: ["moon", "crescent moon", "night moon"],
  star: ["star", "little star", "sparkle star"],
  rocket: ["rocket", "spaceship", "ship", "space"],
  abstract_magic: ["abstract_magic", "magic", "abstract", "creative", "shape", "shapes"],
  flower: ["flower", "plant", "bloom", "petal"],
  tree: ["tree"],
  house: ["house", "home"],
  person: ["person", "human", "child", "kid", "boy", "girl", "man", "woman", "face"],
};

const OBJECT_FAMILIES = [
  rainbowFamily,
  sunFamily,
  cloudFamily,
  carFamily,
  birdFamily,
  planeFamily,
  fishFamily,
  dogFamily,
  catFamily,
  boatFamily,
  ballFamily,
  moonFamily,
  starFamily,
  rocketFamily,
  abstractMagicFamily,
  flowerFamily,
  treeFamily,
  houseFamily,
  personFamily,
];

const FAMILY_BY_LABEL = Object.fromEntries(
  OBJECT_FAMILIES.map((family) => [family.label, family])
);

function listSupportedFamilies() {
  return OBJECT_FAMILIES.map((family) => family.label);
}

function resolveExplicitFamily(analysis) {
  const labels = [
    String(analysis.subjectGuess || "").trim().toLowerCase(),
    ...((Array.isArray(analysis.recognizedSubjects) ? analysis.recognizedSubjects : []).map((item) =>
      String(item || "").trim().toLowerCase()
    )),
  ].filter(Boolean);

  for (const label of labels) {
    for (const family of OBJECT_FAMILIES) {
      const aliases = FAMILY_ALIASES[family.label] || [family.label];
      if (aliases.includes(label)) {
        return family;
      }
    }
  }
  return null;
}

function resolveObjectFamily(analysis) {
  const brainRenderFamily =
    analysis &&
    analysis.brain &&
    typeof analysis.brain.renderFamily === "string"
      ? String(analysis.brain.renderFamily).trim().toLowerCase()
      : "";
  if (brainRenderFamily && FAMILY_BY_LABEL[brainRenderFamily]) {
    return FAMILY_BY_LABEL[brainRenderFamily];
  }

  const explicit = resolveExplicitFamily(analysis);
  if (explicit) {
    return explicit;
  }

  const brainCandidates =
    analysis &&
    analysis.brain &&
    Array.isArray(analysis.brain.candidates)
      ? analysis.brain.candidates
      : [];
  for (const candidate of brainCandidates) {
    const renderFamily =
      candidate && typeof candidate.renderFamily === "string"
        ? String(candidate.renderFamily).trim().toLowerCase()
        : "";
    if (renderFamily && FAMILY_BY_LABEL[renderFamily]) {
      return FAMILY_BY_LABEL[renderFamily];
    }
  }

  for (const family of OBJECT_FAMILIES) {
    if (typeof family.matches === "function" && family.matches(analysis)) {
      return family;
    }
  }
  return null;
}

module.exports = {
  OBJECT_FAMILIES,
  listSupportedFamilies,
  resolveObjectFamily,
};
