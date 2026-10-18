const SCENE_PLACEMENT_TEMPLATES = {
  brush_hair_scene_2: {
    sceneKey: "brush_hair_scene_2",
    sceneNumber: 2,
    targetFilename: "scene-02-find-hairbrush.png",
    lessonCategory: "brush_hair",
    scenePurpose: "find_hairbrush",
    title: "Find the hairbrush",
    canvas: {
      width: 1024,
      height: 1024,
    },
    placement: {
      character: {
        anchor: {
          x: 0.28,
          y: 0.9,
          origin: "bottomCenter",
        },
        scale: 0.34,
        requestedScale: 0.34,
        lookDirection: "hairbrush",
        zone: "left",
        floorContact: "feet",
        supportSurface: "floor",
        allowedScaleRange: {
          min: 0.28,
          max: 0.38,
        },
        perspectiveRotationDegrees: -1.5,
      },
      objects: {
        hairbrush: {
          anchor: {
            x: 0.73,
            y: 0.62,
            origin: "center",
          },
          scale: 0.12,
          lookDirection: "left",
          zone: "counter_right",
        },
      },
      occlusionMasks: [],
    },
  },
};

function cloneTemplate(config) {
  return JSON.parse(JSON.stringify(config));
}

function getScenePlacementTemplate(sceneKey) {
  const config = SCENE_PLACEMENT_TEMPLATES[sceneKey];
  return config ? cloneTemplate(config) : null;
}

module.exports = {
  getScenePlacementTemplate,
};
