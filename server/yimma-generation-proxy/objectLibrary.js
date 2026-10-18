/* global __dirname */
const fs = require("fs");
const path = require("path");

const OBJECT_LIBRARY = {
  hairbrush: {
    id: "hairbrush",
    filePath: "assets/objects/bathroom/object_hairbrush.png",
    category: "bathroom",
    defaultScale: 0.12,
    defaultAnchor: "counter_right",
    suitableFor: ["find_hairbrush", "pick_up_brush", "brush_hair"],
  },
  toothbrush: {
    id: "toothbrush",
    filePath: "assets/objects/bathroom/object_toothbrush.png",
    category: "bathroom",
    defaultScale: 0.11,
    defaultAnchor: "counter_right",
    suitableFor: ["find_toothbrush", "brush_teeth"],
  },
  towel: {
    id: "towel",
    filePath: "assets/objects/bathroom/object_towel.png",
    category: "bathroom",
    defaultScale: 0.18,
    defaultAnchor: "hook_left",
    suitableFor: ["dry_hands", "wash_face"],
  },
  soap: {
    id: "soap",
    filePath: "assets/objects/bathroom/object_soap.png",
    category: "bathroom",
    defaultScale: 0.1,
    defaultAnchor: "sink_center",
    suitableFor: ["wash_hands"],
  },
  cup: {
    id: "cup",
    filePath: "assets/objects/bathroom/object_cup.png",
    category: "bathroom",
    defaultScale: 0.1,
    defaultAnchor: "sink_center",
    suitableFor: ["rinse_mouth"],
  },
  comb: {
    id: "comb",
    filePath: "assets/objects/bathroom/object_comb.png",
    category: "bathroom",
    defaultScale: 0.11,
    defaultAnchor: "counter_right",
    suitableFor: ["comb_hair"],
  },
  washcloth: {
    id: "washcloth",
    filePath: "assets/objects/bathroom/object_washcloth.png",
    category: "bathroom",
    defaultScale: 0.13,
    defaultAnchor: "sink_left",
    suitableFor: ["wash_face", "bath_time"],
  },
};

function resolveWorkspaceAssetPath(relativePath) {
  return path.resolve(__dirname, "..", "..", relativePath);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function getObjectLibrary() {
  return clone(OBJECT_LIBRARY);
}

function resolveObject(objectId) {
  const objectConfig = OBJECT_LIBRARY[objectId];

  if (!objectConfig) {
    return {
      object: null,
      available: false,
      missingReason: `Object id not found: ${objectId}`,
    };
  }

  const assetExists = fs.existsSync(resolveWorkspaceAssetPath(objectConfig.filePath));
  return {
    object: clone(objectConfig),
    available: assetExists,
    missingReason: assetExists ? null : `Object asset missing: ${objectConfig.filePath}`,
  };
}

module.exports = {
  getObjectLibrary,
  resolveObject,
};
