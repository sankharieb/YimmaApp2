const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { safeArr, toStr } = require("../../helpers");
const {
  createTempFramesDir,
  ensureDirSync,
  fileExistsSafe,
  hash32,
  runFfmpegEncode,
  safeFileToken,
} = require("./media");
const { clamp, lerp, mixHex } = require("./math");
const {
  buildChildStrokeVisuals,
  buildHeroGeometry,
  buildSvgPath,
  buildVisibleHeroStrokeVisuals,
  selectGuideStrokes,
  transformHeroPoint,
} = require("./strokes");
const { evaluateTimeline } = require("./timelines");
const { buildSceneGraph, renderSceneGraph } = require("./sceneGraph");

const GENERATED_DIR = path.resolve(__dirname, "..", "..", "..", "data", "generated-media");

function buildSkySvg(width, height, state, theme) {
  const brighten = state.skyBrighten;
  const cloudDrift = 24 + state.cloudDrift;
  const topColor = mixHex(theme.skyTopStart || "#66727d", theme.skyTopEnd || "#66d0ff", brighten);
  const midColor = mixHex(theme.skyMidStart || "#d9e3ea", theme.skyMidEnd || "#cbf6ff", brighten * 0.9);
  const bottomColor = mixHex(theme.skyBottomStart || "#f4f7fb", theme.skyBottomEnd || "#fff5bf", brighten * 0.76);
  const warmGlowOpacity = theme.hideWarmGlow ? 0 : state.warmGlowOpacity;
  const cloudOpacity = theme.hideClouds ? 0 : state.cloudOpacity;
  const cloudColor = theme.cloudColor || "#cbd5e1";
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="skyBase" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${topColor}" />
          <stop offset="58%" stop-color="${midColor}" />
          <stop offset="100%" stop-color="${bottomColor}" />
        </linearGradient>
        <radialGradient id="warmGlow" cx="50%" cy="68%" r="60%">
          <stop offset="0%" stop-color="#fff8c8" stop-opacity="${warmGlowOpacity.toFixed(3)}" />
          <stop offset="100%" stop-color="#fff8c8" stop-opacity="0" />
        </radialGradient>
      </defs>
      <rect width="${width}" height="${height}" rx="44" fill="url(#skyBase)" />
      <ellipse cx="${(width * 0.5).toFixed(2)}" cy="${(height * 0.7).toFixed(2)}" rx="${(width * 0.56).toFixed(2)}" ry="${(height * 0.32).toFixed(2)}" fill="url(#warmGlow)" />
      <g opacity="${cloudOpacity.toFixed(3)}" transform="translate(${(-cloudDrift).toFixed(2)},0)">
        <ellipse cx="${(width * 0.18).toFixed(2)}" cy="${(height * 0.16).toFixed(2)}" rx="${(width * 0.12).toFixed(2)}" ry="${(height * 0.04).toFixed(2)}" fill="${cloudColor}" />
        <ellipse cx="${(width * 0.28).toFixed(2)}" cy="${(height * 0.18).toFixed(2)}" rx="${(width * 0.15).toFixed(2)}" ry="${(height * 0.05).toFixed(2)}" fill="${cloudColor}" />
      </g>
      <g opacity="${(cloudOpacity * 0.9).toFixed(3)}" transform="translate(${cloudDrift.toFixed(2)},0)">
        <ellipse cx="${(width * 0.74).toFixed(2)}" cy="${(height * 0.15).toFixed(2)}" rx="${(width * 0.11).toFixed(2)}" ry="${(height * 0.038).toFixed(2)}" fill="${cloudColor}" />
        <ellipse cx="${(width * 0.84).toFixed(2)}" cy="${(height * 0.17).toFixed(2)}" rx="${(width * 0.14).toFixed(2)}" ry="${(height * 0.046).toFixed(2)}" fill="${cloudColor}" />
      </g>
    </svg>
  `;
}

function buildWeatherSvg(width, height, state, theme, familyConfig) {
  if (familyConfig.weather === "clear") {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"></svg>`;
  }
  const rainVisible = state.rainOpacity;
  const dropOffset = Math.sin(state.dropOffset * Math.PI * 0.14) * 10;
  const lines = [
    [0.12, 0.18, 0.105, 0.29],
    [0.18, 0.2, 0.165, 0.31],
    [0.26, 0.17, 0.245, 0.28],
    [0.72, 0.17, 0.705, 0.28],
    [0.8, 0.19, 0.785, 0.3],
    [0.88, 0.18, 0.865, 0.29],
  ];
  const rain = lines
    .map(([x1, y1, x2, y2], index) => `
      <line x1="${(width * x1).toFixed(2)}" y1="${(height * y1 + dropOffset * (index % 2 ? 1 : -1)).toFixed(2)}" x2="${(width * x2).toFixed(2)}" y2="${(height * y2 + dropOffset * (index % 2 ? 1 : -1)).toFixed(2)}" stroke="${theme.rainColor || "#38bdf8"}" stroke-width="7" stroke-linecap="round" />
    `)
    .join("");
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <g opacity="${(rainVisible * 0.85).toFixed(3)}">${rain}</g>
    </svg>
  `;
}

function buildSunSvg(width, height, state, geometry, familyConfig) {
  if (familyConfig.hideSunSupport) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"></svg>`;
  }
  const reveal = state.sunReveal;
  const pulse = state.sunPulse;
  const radius = ((familyConfig.sunRadius || 58) + state.sunRadiusBoost) * pulse;
  const side = familyConfig.sunSide || "left";
  const cxBase = side === "left"
    ? geometry.leftPx + geometry.widthPx * 0.02
    : geometry.rightPx - geometry.widthPx * 0.02;
  const cx = clamp(cxBase, width * 0.1, width * 0.24);
  const cy = clamp(lerp(geometry.topPx + 44, geometry.topPx - 86, reveal), height * 0.08, height * 0.18);
  const rays = Array.from({ length: 10 }, (_unused, index) => {
    const angle = (Math.PI * 2 * index) / 10;
    const inner = radius + 10;
    const outer = radius + 26 + Math.sin(state.sunReveal * Math.PI * 4 + index) * 4;
    return `<line x1="${(cx + Math.cos(angle) * inner).toFixed(2)}" y1="${(cy + Math.sin(angle) * inner).toFixed(2)}" x2="${(cx + Math.cos(angle) * outer).toFixed(2)}" y2="${(cy + Math.sin(angle) * outer).toFixed(2)}" stroke="#f59e0b" stroke-width="6" stroke-linecap="round" />`;
  }).join("");
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <g opacity="${reveal.toFixed(3)}">
        <circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(radius + 20).toFixed(2)}" fill="#fde68a" opacity="0.35" />
        ${rays}
        <circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${radius.toFixed(2)}" fill="#fde047" />
        <circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(radius - 5).toFixed(2)}" fill="#facc15" />
      </g>
    </svg>
  `;
}

function worldVariantConfig(sceneSpec = {}, theme = {}) {
  const variant = String(sceneSpec.worldVariant || sceneSpec.familyLabel || "rainbow");
  const base = {
    variant,
    showHill: sceneSpec.showHill !== false,
    showRoad: !!sceneSpec.showRoad,
    showGarden: !!sceneSpec.showGarden,
    showDogParkGround: !!sceneSpec.showDogParkGround,
    showHomeyardGround: !!sceneSpec.showHomeyardGround,
    showSocialGround: !!sceneSpec.showSocialGround,
    showHouse: sceneSpec.showHouseSupport !== false,
    showTree: sceneSpec.showTreeSupport !== false,
    showPath: sceneSpec.showPathSupport !== false,
    showButterfly: sceneSpec.showButterfly !== false,
    showFlowers: !!sceneSpec.showFlowers,
    showFence: !!sceneSpec.showFence,
    showMailbox: !!sceneSpec.showMailbox,
    showCompanion: !!sceneSpec.showCompanion,
    showDogToy: !!sceneSpec.showDogToy,
    showPuddles: !!sceneSpec.showPuddles,
    showWindSwirls: !!sceneSpec.showWindSwirls,
    showCloudTrail: !!sceneSpec.showCloudTrail,
    showSeaFloor: !!sceneSpec.showSeaFloor,
    showSeaPlants: !!sceneSpec.showSeaPlants,
    showBubbles: !!sceneSpec.showBubbles,
    showStars: !!sceneSpec.showStars,
    showPlanet: !!sceneSpec.showPlanet,
    showLaunchTrail: !!sceneSpec.showLaunchTrail,
    showMagicRibbon: !!sceneSpec.showMagicRibbon,
    showGlowShapes: !!sceneSpec.showGlowShapes,
    hillTopOffset: Number(sceneSpec.hillTopOffset || 28),
    hillCurveLift: Number(sceneSpec.hillCurveLift || 0),
    hillFill: theme.hillFill || "#bbf7d0",
    hillStroke: theme.hillStroke || "#16a34a",
    meadowGlow: theme.meadowGlow || "#86efac",
    houseRoof: theme.houseRoof || "#b45309",
    houseWall: theme.houseWall || "#7c2d12",
    houseGlow: theme.houseGlow || "#fde68a",
    door: theme.door || "#fb923c",
    treeStroke: theme.treeStroke || "#7c2d12",
    treeLeaf: theme.treeLeaf || "#16a34a",
    treeLeafGlow: theme.treeLeafGlow || "#86efac",
    pathGlow: theme.pathGlow || "#fef3c7",
    pathStroke: theme.pathStroke || "#f59e0b",
    friendStroke: theme.friendStroke || "#7c3aed",
    puddleColor: theme.puddleColor || "#bfdbfe",
    flowerA: theme.flowerA || "#f472b6",
    flowerB: theme.flowerB || "#fde68a",
    roadFill: theme.roadFill || "#334155",
    roadEdge: theme.roadEdge || "#94a3b8",
    roadStripe: theme.roadStripe || "#fde68a",
    gardenFill: theme.gardenFill || "#dcfce7",
    gardenStroke: theme.gardenStroke || "#22c55e",
    socialFill: theme.socialFill || "#dcfce7",
    socialStroke: theme.socialStroke || "#84cc16",
    windStroke: theme.windStroke || "#e0f2fe",
    trailStroke: theme.trailStroke || "#f8fafc",
    seaFloorFill: theme.seaFloorFill || "#164e63",
    seaFloorStroke: theme.seaFloorStroke || "#2dd4bf",
    seaPlantStroke: theme.seaPlantStroke || "#5eead4",
    bubbleFill: theme.bubbleFill || "#cffafe",
    starFill: theme.starFill || "#fef3c7",
    planetFill: theme.planetFill || "#c4b5fd",
    launchTrailFill: theme.launchTrailFill || "#f9a8d4",
    magicRibbonStroke: theme.magicRibbonStroke || "#f0abfc",
    glowShapeFill: theme.glowShapeFill || "#f5d0fe",
  };
  if (variant === "sun") {
    return {
      ...base,
      showHill: false,
      showGarden: true,
      showHouse: false,
      showPath: false,
      showButterfly: false,
      showFlowers: true,
    };
  }
  if (variant === "cloud") {
    return {
      ...base,
      showHill: false,
      showHouse: false,
      showTree: false,
      showPath: false,
      showButterfly: false,
      showPuddles: true,
    };
  }
  if (variant === "tree") {
    return {
      ...base,
      showHill: false,
      showGarden: true,
      showHouse: false,
      showTree: false,
      showFlowers: true,
    };
  }
  if (variant === "house") {
    return {
      ...base,
      showHill: false,
      showHomeyardGround: true,
      showHouse: false,
      showFence: true,
      showMailbox: true,
      showButterfly: false,
    };
  }
  if (variant === "person") {
    return {
      ...base,
      showHill: false,
      showSocialGround: true,
      showHouse: false,
      showTree: false,
      showButterfly: false,
      showCompanion: true,
      showPath: false,
      showFlowers: true,
    };
  }
  if (variant === "dog") {
    return {
      ...base,
      showHill: false,
      showDogParkGround: true,
      showSocialGround: false,
      showHouse: false,
      showTree: true,
      showPath: true,
      showButterfly: false,
      showFlowers: false,
      showCompanion: false,
      showDogToy: true,
    };
  }
  if (variant === "car") {
    return {
      ...base,
      showHill: false,
      showRoad: true,
      showHouse: false,
      showTree: false,
      showPath: false,
      showButterfly: false,
      showFlowers: false,
      showPuddles: false,
    };
  }
  if (variant === "flower") {
    return {
      ...base,
      showHill: false,
      showGarden: true,
      showHouse: false,
      showTree: false,
      showPath: false,
      showButterfly: true,
      showFlowers: true,
    };
  }
  if (variant === "bird") {
    return {
      ...base,
      showHill: false,
      showHouse: false,
      showTree: false,
      showPath: false,
      showButterfly: false,
      showWindSwirls: true,
    };
  }
  if (variant === "plane") {
    return {
      ...base,
      showHill: false,
      showHouse: false,
      showTree: false,
      showPath: false,
      showButterfly: false,
      showCloudTrail: true,
      showWindSwirls: true,
    };
  }
  if (variant === "fish") {
    return {
      ...base,
      showHill: false,
      showHouse: false,
      showTree: false,
      showPath: false,
      showButterfly: false,
      showSeaFloor: true,
      showSeaPlants: true,
      showBubbles: true,
    };
  }
  if (variant === "rocket") {
    return {
      ...base,
      showHill: false,
      showHouse: false,
      showTree: false,
      showPath: false,
      showButterfly: false,
      showStars: true,
      showPlanet: true,
      showLaunchTrail: true,
    };
  }
  if (variant === "abstract_magic") {
    return {
      ...base,
      showHill: false,
      showHouse: false,
      showTree: false,
      showPath: false,
      showButterfly: false,
      showMagicRibbon: true,
      showGlowShapes: true,
      showFlowers: false,
    };
  }
  return base;
}

function resolveCompositionProfile(sceneSpec = {}) {
  const explicit = String(sceneSpec.compositionProfile || "").trim().toLowerCase();
  const anchorMode = String(sceneSpec?.heroRegion?.anchorMode || "").trim().toLowerCase();
  const variant = String(sceneSpec.worldVariant || sceneSpec.familyLabel || "").trim().toLowerCase();
  const profileName =
    explicit ||
    (new Set(["sky", "air", "float"]).has(anchorMode) ||
    new Set(["bird", "plane", "fish", "rocket", "abstract_magic", "cloud", "sun"]).has(variant)
      ? "world_balanced"
      : "hero_balanced");

  if (profileName === "world_balanced") {
    return {
      name: "world_balanced",
      scaleXMultiplier: 0.82,
      scaleYMultiplier: 0.82,
      leftInset: 0.05,
      rightInset: 0.05,
      topInset: 0.03,
      bottomInset: 0.05,
      supportSpacing: 1.22,
    };
  }

  return {
    name: "hero_balanced",
    scaleXMultiplier: 0.9,
    scaleYMultiplier: 0.9,
    leftInset: 0.03,
    rightInset: 0.03,
    topInset: 0.02,
    bottomInset: 0.03,
    supportSpacing: 1.12,
  };
}

function applyCompositionProfileToHeroRegion(heroRegion = {}, composition = {}) {
  const left = Number(heroRegion.left ?? 0.08);
  const right = Number(heroRegion.right ?? 0.92);
  const top = Number(heroRegion.top ?? 0.08);
  const bottom = Number(heroRegion.bottom ?? 0.44);
  return {
    ...heroRegion,
    left: clamp(left + Number(composition.leftInset || 0), 0.02, 0.4),
    right: clamp(right - Number(composition.rightInset || 0), 0.6, 0.98),
    top: clamp(top + Number(composition.topInset || 0), 0.02, 0.6),
    bottom: clamp(bottom - Number(composition.bottomInset || 0), 0.2, 0.96),
    scaleX: Number(heroRegion.scaleX || 0.98) * Number(composition.scaleXMultiplier || 1),
    scaleY: Number(heroRegion.scaleY || 1.02) * Number(composition.scaleYMultiplier || 1),
  };
}

function buildWorldSvg(width, height, progress, state, geometry, familyConfig) {
  const variant = worldVariantConfig(familyConfig, familyConfig.theme || {});
  const composition = resolveCompositionProfile(familyConfig);
  const hillReveal = state.hillReveal;
  const houseReveal = state.houseReveal;
  const treeReveal = state.treeReveal;
  const settleReveal = state.settleReveal;
  const hillLift = state.hillLift;
  const pathReveal = state.pathReveal;
  const hillStart = clamp(geometry.leftPx - width * 0.16, 0, width * 0.2);
  const hillEnd = clamp(geometry.rightPx + width * 0.16, width * 0.72, width);
  const hillMid = (hillStart + hillEnd) / 2;
  const hillTop = clamp(geometry.bottomPx + variant.hillTopOffset - variant.hillCurveLift, height * 0.34, height * 0.55);
  const supportSpacing = Number(composition.supportSpacing || 1);
  const supportOffset = Math.max(0, supportSpacing - 1);
  const flowerRevealStart = Number(familyConfig.flowerRevealStart ?? familyConfig.settleRevealStart ?? 0.44);
  const flowerRevealEnd = Number(familyConfig.flowerRevealEnd ?? familyConfig.settleRevealEnd ?? 1);
  const flowerReveal = clamp((progress - flowerRevealStart) / Math.max(0.001, flowerRevealEnd - flowerRevealStart), 0, 1);
  const companionRevealStart = Number(familyConfig.companionRevealStart ?? familyConfig.settleRevealStart ?? 0.56);
  const companionRevealEnd = Number(familyConfig.companionRevealEnd ?? familyConfig.settleRevealEnd ?? 0.82);
  const companionReveal = clamp((progress - companionRevealStart) / Math.max(0.001, companionRevealEnd - companionRevealStart), 0, 1);
  const companionSlidePx = (1 - companionReveal) * Number(familyConfig.companionSlidePx || 0);
  const companionBobPx = Math.sin(progress * Math.PI * 3.2) * Number(familyConfig.companionBobPx || 0) * companionReveal;
  const dogToyRevealStart = Number(familyConfig.dogToyRevealStart ?? familyConfig.settleRevealStart ?? 0.58);
  const dogToyRevealEnd = Number(familyConfig.dogToyRevealEnd ?? familyConfig.settleRevealEnd ?? 0.86);
  const dogToyReveal = clamp((progress - dogToyRevealStart) / Math.max(0.001, dogToyRevealEnd - dogToyRevealStart), 0, 1);
  const dogToyBouncePx = Math.abs(Math.sin(progress * Math.PI * 4.2)) * Number(familyConfig.dogToyBouncePx || 0) * dogToyReveal;
  const roadStripeDriftPx = progress * Number(familyConfig.roadStripeDriftPx || 0);
  const houseLeft = clamp(
    geometry.leftPx + width * (0.01 - supportOffset * 0.09),
    width * 0.06,
    width * 0.24
  );
  const treeCenter = clamp(
    geometry.rightPx + width * (0.015 + supportOffset * 0.08),
    width * 0.66,
    width * 0.88
  );
  const butterflyX = lerp(width * 0.78, width * 0.56, settleReveal) + Math.sin(progress * Math.PI * 6.2) * 22;
  const butterflyY = lerp(height * 0.32, height * 0.22, settleReveal) + Math.cos(progress * Math.PI * 8.2) * 12;
  const hillPath = `M ${hillStart} ${height} Q ${hillMid} ${hillTop} ${hillEnd} ${height}`;
  const groundBaseY = height * 0.79;
  const groundFrontY = height * 0.86;
  const houseRoof = `M ${houseLeft} ${height * 0.57} L ${houseLeft + width * 0.12} ${height * 0.46} L ${houseLeft + width * 0.24} ${height * 0.57}`;
  const houseBase = `M ${houseLeft + width * 0.03} ${height * 0.57} L ${houseLeft + width * 0.03} ${height * 0.69} L ${houseLeft + width * 0.21} ${height * 0.69} L ${houseLeft + width * 0.21} ${height * 0.57}`;
  const treeTrunk = `M ${treeCenter} ${height * 0.67} L ${treeCenter} ${height * 0.53}`;
  const treeBranchLeft = `M ${treeCenter} ${height * 0.61} L ${treeCenter - width * 0.055} ${height * 0.65}`;
  const treeBranchRight = `M ${treeCenter} ${height * 0.6} L ${treeCenter + width * 0.06} ${height * 0.64}`;
  const treeCanopy = `M ${treeCenter - width * 0.085} ${height * 0.49} Q ${treeCenter} ${height * 0.39} ${treeCenter + width * 0.085} ${height * 0.49}`;
  const hillGroup = variant.showHill
    ? `
      <g opacity="${hillReveal.toFixed(3)}" transform="translate(0 ${hillLift.toFixed(2)})">
        <path d="${hillPath} L ${hillEnd} ${height} L ${hillStart} ${height} Z" fill="${variant.hillFill}" opacity="0.88" />
        <path d="${hillPath}" fill="none" stroke="${variant.hillStroke}" stroke-width="28" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${(1 - hillReveal).toFixed(4)}" />
        <path d="M ${Math.max(0, hillStart - 20)} ${height} Q ${hillMid} ${hillTop + 42} ${Math.min(width, hillEnd + 18)} ${height}" fill="none" stroke="${variant.meadowGlow}" stroke-width="86" stroke-linecap="round" opacity="0.88" />
      </g>
    `
    : "";
  const gardenGroup = variant.showGarden
    ? `
      <g opacity="${hillReveal.toFixed(3)}" transform="translate(0 ${hillLift.toFixed(2)})">
        <path d="M 0 ${groundBaseY.toFixed(2)} C ${(width * 0.22).toFixed(2)} ${(groundBaseY - 12).toFixed(2)}, ${(width * 0.44).toFixed(2)} ${(groundBaseY - 8).toFixed(2)}, ${(width * 0.68).toFixed(2)} ${(groundBaseY + 6).toFixed(2)} C ${(width * 0.82).toFixed(2)} ${(groundBaseY + 12).toFixed(2)}, ${(width * 0.92).toFixed(2)} ${(groundBaseY + 8).toFixed(2)}, ${width} ${groundBaseY.toFixed(2)} L ${width} ${height} L 0 ${height} Z" fill="${variant.gardenFill}" opacity="0.96" />
        <path d="M 0 ${groundBaseY.toFixed(2)} C ${(width * 0.22).toFixed(2)} ${(groundBaseY - 12).toFixed(2)}, ${(width * 0.44).toFixed(2)} ${(groundBaseY - 8).toFixed(2)}, ${(width * 0.68).toFixed(2)} ${(groundBaseY + 6).toFixed(2)} C ${(width * 0.82).toFixed(2)} ${(groundBaseY + 12).toFixed(2)}, ${(width * 0.92).toFixed(2)} ${(groundBaseY + 8).toFixed(2)}, ${width} ${groundBaseY.toFixed(2)}" fill="none" stroke="${variant.gardenStroke}" stroke-width="22" stroke-linecap="round" />
      </g>
    `
    : "";
  const homeyardGroundGroup = variant.showHomeyardGround
    ? `
      <g opacity="${hillReveal.toFixed(3)}" transform="translate(0 ${hillLift.toFixed(2)})">
        <path d="M 0 ${(groundBaseY - 8).toFixed(2)} C ${(width * 0.28).toFixed(2)} ${(groundBaseY - 22).toFixed(2)}, ${(width * 0.56).toFixed(2)} ${(groundBaseY - 4).toFixed(2)}, ${width} ${(groundBaseY - 10).toFixed(2)} L ${width} ${height} L 0 ${height} Z" fill="${variant.gardenFill}" opacity="0.96" />
        <path d="M 0 ${(groundBaseY - 8).toFixed(2)} C ${(width * 0.28).toFixed(2)} ${(groundBaseY - 22).toFixed(2)}, ${(width * 0.56).toFixed(2)} ${(groundBaseY - 4).toFixed(2)}, ${width} ${(groundBaseY - 10).toFixed(2)}" fill="none" stroke="${variant.gardenStroke}" stroke-width="20" stroke-linecap="round" />
      </g>
    `
    : "";
  const socialGroundGroup = variant.showSocialGround
    ? `
      <g opacity="${hillReveal.toFixed(3)}" transform="translate(0 ${hillLift.toFixed(2)})">
        <path d="M 0 ${(groundBaseY - 2).toFixed(2)} C ${(width * 0.25).toFixed(2)} ${(groundBaseY - 8).toFixed(2)}, ${(width * 0.5).toFixed(2)} ${(groundBaseY - 8).toFixed(2)}, ${(width * 0.75).toFixed(2)} ${(groundBaseY + 3).toFixed(2)} C ${(width * 0.88).toFixed(2)} ${(groundBaseY + 9).toFixed(2)}, ${(width * 0.96).toFixed(2)} ${(groundBaseY + 6).toFixed(2)}, ${width} ${(groundBaseY + 1).toFixed(2)} L ${width} ${height} L 0 ${height} Z" fill="${variant.socialFill}" opacity="0.96" />
        <path d="M 0 ${(groundBaseY - 2).toFixed(2)} C ${(width * 0.25).toFixed(2)} ${(groundBaseY - 8).toFixed(2)}, ${(width * 0.5).toFixed(2)} ${(groundBaseY - 8).toFixed(2)}, ${(width * 0.75).toFixed(2)} ${(groundBaseY + 3).toFixed(2)} C ${(width * 0.88).toFixed(2)} ${(groundBaseY + 9).toFixed(2)}, ${(width * 0.96).toFixed(2)} ${(groundBaseY + 6).toFixed(2)}, ${width} ${(groundBaseY + 1).toFixed(2)}" fill="none" stroke="${variant.socialStroke}" stroke-width="18" stroke-linecap="round" />
      </g>
    `
    : "";
  const dogParkGroundGroup = variant.showDogParkGround
    ? `
      <g opacity="${hillReveal.toFixed(3)}" transform="translate(0 ${hillLift.toFixed(2)})">
        <path d="M 0 ${(groundBaseY - 6).toFixed(2)} C ${(width * 0.18).toFixed(2)} ${(groundBaseY - 20).toFixed(2)}, ${(width * 0.42).toFixed(2)} ${(groundBaseY - 6).toFixed(2)}, ${(width * 0.64).toFixed(2)} ${(groundBaseY + 4).toFixed(2)} C ${(width * 0.82).toFixed(2)} ${(groundBaseY + 12).toFixed(2)}, ${(width * 0.92).toFixed(2)} ${(groundBaseY + 8).toFixed(2)}, ${width} ${(groundBaseY + 2).toFixed(2)} L ${width} ${height} L 0 ${height} Z" fill="${variant.gardenFill}" opacity="0.98" />
        <path d="M 0 ${(groundBaseY - 6).toFixed(2)} C ${(width * 0.18).toFixed(2)} ${(groundBaseY - 20).toFixed(2)}, ${(width * 0.42).toFixed(2)} ${(groundBaseY - 6).toFixed(2)}, ${(width * 0.64).toFixed(2)} ${(groundBaseY + 4).toFixed(2)} C ${(width * 0.82).toFixed(2)} ${(groundBaseY + 12).toFixed(2)}, ${(width * 0.92).toFixed(2)} ${(groundBaseY + 8).toFixed(2)}, ${width} ${(groundBaseY + 2).toFixed(2)}" fill="none" stroke="${variant.gardenStroke}" stroke-width="20" stroke-linecap="round" />
        <path d="M ${(width * 0.16).toFixed(2)} ${(height * 0.79).toFixed(2)} C ${(width * 0.3).toFixed(2)} ${(height * 0.72).toFixed(2)}, ${(width * 0.46).toFixed(2)} ${(height * 0.71).toFixed(2)}, ${(width * 0.62).toFixed(2)} ${(height * 0.75).toFixed(2)}" fill="none" stroke="${variant.pathGlow}" stroke-width="18" stroke-linecap="round" opacity="0.9" />
        <path d="M ${(width * 0.16).toFixed(2)} ${(height * 0.79).toFixed(2)} C ${(width * 0.3).toFixed(2)} ${(height * 0.72).toFixed(2)}, ${(width * 0.46).toFixed(2)} ${(height * 0.71).toFixed(2)}, ${(width * 0.62).toFixed(2)} ${(height * 0.75).toFixed(2)}" fill="none" stroke="${variant.pathStroke}" stroke-width="5" stroke-linecap="round" opacity="0.38" />
      </g>
    `
    : "";
  const roadGroup = variant.showRoad
    ? `
      <g opacity="${hillReveal.toFixed(3)}" transform="translate(0 ${hillLift.toFixed(2)})">
        <rect x="0" y="${(groundBaseY - 16).toFixed(2)}" width="${width}" height="${(height - groundBaseY + 18).toFixed(2)}" fill="${variant.roadFill}" rx="20" />
        <rect x="0" y="${(groundBaseY - 34).toFixed(2)}" width="${width}" height="18" fill="${variant.roadEdge}" opacity="0.68" />
        <g opacity="${settleReveal.toFixed(3)}">
          <rect x="${(width * 0.12 - roadStripeDriftPx).toFixed(2)}" y="${(groundBaseY + 12).toFixed(2)}" width="${(width * 0.1).toFixed(2)}" height="8" rx="4" fill="${variant.roadStripe}" />
          <rect x="${(width * 0.34 - roadStripeDriftPx).toFixed(2)}" y="${(groundBaseY + 12).toFixed(2)}" width="${(width * 0.1).toFixed(2)}" height="8" rx="4" fill="${variant.roadStripe}" />
          <rect x="${(width * 0.56 - roadStripeDriftPx).toFixed(2)}" y="${(groundBaseY + 12).toFixed(2)}" width="${(width * 0.1).toFixed(2)}" height="8" rx="4" fill="${variant.roadStripe}" />
          <rect x="${(width * 0.78 - roadStripeDriftPx).toFixed(2)}" y="${(groundBaseY + 12).toFixed(2)}" width="${(width * 0.1).toFixed(2)}" height="8" rx="4" fill="${variant.roadStripe}" />
        </g>
      </g>
    `
    : "";
  const flowerGroup = variant.showFlowers
    ? `
      <g opacity="${flowerReveal.toFixed(3)}">
        <circle cx="${(width * 0.22).toFixed(2)}" cy="${(height * 0.71).toFixed(2)}" r="7" fill="${variant.flowerA}" />
        <circle cx="${(width * 0.25).toFixed(2)}" cy="${(height * 0.69).toFixed(2)}" r="6" fill="${variant.flowerB}" />
        <circle cx="${(width * 0.31).toFixed(2)}" cy="${(height * 0.73).toFixed(2)}" r="6" fill="${variant.flowerA}" />
        <circle cx="${(width * 0.72).toFixed(2)}" cy="${(height * 0.7).toFixed(2)}" r="7" fill="${variant.flowerB}" />
      </g>
    `
    : "";
  const fenceGroup = variant.showFence
    ? `
      <g opacity="${settleReveal.toFixed(3)}">
        <line x1="${(width * 0.08).toFixed(2)}" y1="${(height * 0.71).toFixed(2)}" x2="${(width * 0.26).toFixed(2)}" y2="${(height * 0.71).toFixed(2)}" stroke="${variant.houseWall}" stroke-width="6" stroke-linecap="round" />
        <line x1="${(width * 0.1).toFixed(2)}" y1="${(height * 0.71).toFixed(2)}" x2="${(width * 0.1).toFixed(2)}" y2="${(height * 0.66).toFixed(2)}" stroke="${variant.houseWall}" stroke-width="5" stroke-linecap="round" />
        <line x1="${(width * 0.17).toFixed(2)}" y1="${(height * 0.71).toFixed(2)}" x2="${(width * 0.17).toFixed(2)}" y2="${(height * 0.65).toFixed(2)}" stroke="${variant.houseWall}" stroke-width="5" stroke-linecap="round" />
        <line x1="${(width * 0.24).toFixed(2)}" y1="${(height * 0.71).toFixed(2)}" x2="${(width * 0.24).toFixed(2)}" y2="${(height * 0.665).toFixed(2)}" stroke="${variant.houseWall}" stroke-width="5" stroke-linecap="round" />
      </g>
    `
    : "";
  const mailboxGroup = variant.showMailbox
    ? `
      <g opacity="${settleReveal.toFixed(3)}">
        <line x1="${(width * 0.74).toFixed(2)}" y1="${(height * 0.73).toFixed(2)}" x2="${(width * 0.74).toFixed(2)}" y2="${(height * 0.66).toFixed(2)}" stroke="${variant.houseWall}" stroke-width="7" stroke-linecap="round" />
        <rect x="${(width * 0.732).toFixed(2)}" y="${(height * 0.635).toFixed(2)}" width="${(width * 0.046).toFixed(2)}" height="${(height * 0.03).toFixed(2)}" rx="5" fill="${variant.door}" />
      </g>
    `
    : "";
  const dogToyGroup = variant.showDogToy
    ? `
      <g opacity="${dogToyReveal.toFixed(3)}" transform="translate(0 ${(-dogToyBouncePx).toFixed(2)})">
        <circle cx="${(width * 0.78).toFixed(2)}" cy="${(height * 0.79).toFixed(2)}" r="12" fill="#fde68a" opacity="0.95" />
        <circle cx="${(width * 0.78).toFixed(2)}" cy="${(height * 0.79).toFixed(2)}" r="5" fill="#f59e0b" opacity="0.82" />
      </g>
    `
    : "";
  const companionGroup = variant.showCompanion
    ? `
      <g opacity="${companionReveal.toFixed(3)}" transform="translate(${companionSlidePx.toFixed(2)} ${(-companionBobPx).toFixed(2)})">
        <circle cx="${(width * 0.74).toFixed(2)}" cy="${(height * 0.56).toFixed(2)}" r="11" fill="none" stroke="${variant.friendStroke}" stroke-width="5" />
        <line x1="${(width * 0.74).toFixed(2)}" y1="${(height * 0.572).toFixed(2)}" x2="${(width * 0.74).toFixed(2)}" y2="${(height * 0.635).toFixed(2)}" stroke="${variant.friendStroke}" stroke-width="5" stroke-linecap="round" />
        <line x1="${(width * 0.71).toFixed(2)}" y1="${(height * 0.60).toFixed(2)}" x2="${(width * 0.77).toFixed(2)}" y2="${(height * 0.60).toFixed(2)}" stroke="${variant.friendStroke}" stroke-width="4" stroke-linecap="round" />
        <line x1="${(width * 0.74).toFixed(2)}" y1="${(height * 0.635).toFixed(2)}" x2="${(width * 0.712).toFixed(2)}" y2="${(height * 0.67).toFixed(2)}" stroke="${variant.friendStroke}" stroke-width="4" stroke-linecap="round" />
        <line x1="${(width * 0.74).toFixed(2)}" y1="${(height * 0.635).toFixed(2)}" x2="${(width * 0.768).toFixed(2)}" y2="${(height * 0.67).toFixed(2)}" stroke="${variant.friendStroke}" stroke-width="4" stroke-linecap="round" />
      </g>
    `
    : "";
  const puddleGroup = variant.showPuddles
    ? `
      <g opacity="${settleReveal.toFixed(3)}">
        <ellipse cx="${(width * 0.24).toFixed(2)}" cy="${(height * 0.77).toFixed(2)}" rx="${(width * 0.08).toFixed(2)}" ry="${(height * 0.024).toFixed(2)}" fill="${variant.puddleColor}" />
        <ellipse cx="${(width * 0.7).toFixed(2)}" cy="${(height * 0.79).toFixed(2)}" rx="${(width * 0.1).toFixed(2)}" ry="${(height * 0.028).toFixed(2)}" fill="${variant.puddleColor}" />
      </g>
    `
    : "";
  const houseGroup = variant.showHouse
    ? `
      <g opacity="${houseReveal.toFixed(3)}" transform="translate(${(1 - houseReveal) * -54}, ${(1 - houseReveal) * 22}) scale(${(0.72 + houseReveal * 0.28).toFixed(3)})">
        <path d="${houseRoof}" fill="none" stroke="${variant.houseRoof}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${(1 - houseReveal).toFixed(4)}" />
        <path d="${houseBase}" fill="none" stroke="${variant.houseWall}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${(1 - houseReveal).toFixed(4)}" />
        <rect x="${(houseLeft + width * 0.055).toFixed(2)}" y="${(height * 0.605).toFixed(2)}" width="${(width * 0.04).toFixed(2)}" height="${(height * 0.034).toFixed(2)}" rx="4" fill="${variant.houseGlow}" />
        <rect x="${(houseLeft + width * 0.125).toFixed(2)}" y="${(height * 0.605).toFixed(2)}" width="${(width * 0.04).toFixed(2)}" height="${(height * 0.034).toFixed(2)}" rx="4" fill="${variant.houseGlow}" />
        <rect x="${(houseLeft + width * 0.09).toFixed(2)}" y="${(height * 0.635).toFixed(2)}" width="${(width * 0.044).toFixed(2)}" height="${(height * 0.055).toFixed(2)}" rx="4" fill="${variant.door}" />
      </g>
    `
    : "";
  const treeGroup = variant.showTree
    ? `
      <g opacity="${treeReveal.toFixed(3)}" transform="translate(${(1 - treeReveal) * 44}, ${(1 - treeReveal) * 18}) scale(${(0.76 + treeReveal * 0.24).toFixed(3)})">
        <path d="${treeTrunk}" fill="none" stroke="${variant.treeStroke}" stroke-width="12" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${(1 - treeReveal).toFixed(4)}" />
        <path d="${treeBranchLeft}" fill="none" stroke="${variant.treeStroke}" stroke-width="8" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${(1 - treeReveal).toFixed(4)}" />
        <path d="${treeBranchRight}" fill="none" stroke="${variant.treeStroke}" stroke-width="8" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${(1 - treeReveal).toFixed(4)}" />
        <path d="${treeCanopy}" fill="none" stroke="${variant.treeLeaf}" stroke-width="12" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${(1 - treeReveal).toFixed(4)}" />
        <circle cx="${treeCenter.toFixed(2)}" cy="${(height * 0.485).toFixed(2)}" r="${(50 + treeReveal * 20).toFixed(2)}" fill="${variant.treeLeafGlow}" opacity="0.34" />
      </g>
    `
    : "";
  const butterflyGroup = variant.showButterfly
    ? `
      <g opacity="${settleReveal.toFixed(3)}">
        <circle cx="${(width * 0.14).toFixed(2)}" cy="${(height * 0.34).toFixed(2)}" r="5" fill="#f472b6" />
        <circle cx="${(width * 0.48).toFixed(2)}" cy="${(height * 0.3).toFixed(2)}" r="5" fill="#93c5fd" />
        <circle cx="${(width * 0.84).toFixed(2)}" cy="${(height * 0.34).toFixed(2)}" r="5" fill="#fde68a" />
        <path d="M ${(butterflyX).toFixed(2)} ${(butterflyY).toFixed(2)} q 10 -12 20 0 q -10 8 -20 0" fill="none" stroke="#334155" stroke-width="4" stroke-linecap="round" />
      </g>
    `
    : "";
  const pathGroup = variant.showPath
    ? `
      <g opacity="${pathReveal.toFixed(3)}">
        <path d="M ${houseLeft + width * 0.17} ${height * 0.68} C ${houseLeft + width * 0.24} ${height * 0.63}, ${houseLeft + width * 0.32} ${height * 0.60}, ${treeCenter - width * 0.08} ${height * 0.59}" fill="none" stroke="${variant.pathGlow}" stroke-width="18" stroke-linecap="round" />
        <path d="M ${houseLeft + width * 0.17} ${height * 0.68} C ${houseLeft + width * 0.24} ${height * 0.63}, ${houseLeft + width * 0.32} ${height * 0.60}, ${treeCenter - width * 0.08} ${height * 0.59}" fill="none" stroke="${variant.pathStroke}" stroke-width="5" stroke-linecap="round" opacity="0.38" />
      </g>
    `
    : "";
  const windSwirlGroup = variant.showWindSwirls
    ? `
      <g opacity="${(settleReveal * 0.88).toFixed(3)}">
        <path d="M ${(width * 0.14).toFixed(2)} ${(height * 0.38).toFixed(2)} C ${(width * 0.26).toFixed(2)} ${(height * 0.3).toFixed(2)}, ${(width * 0.38).toFixed(2)} ${(height * 0.34).toFixed(2)}, ${(width * 0.52).toFixed(2)} ${(height * 0.28).toFixed(2)}" fill="none" stroke="${variant.windStroke}" stroke-width="7" stroke-linecap="round" />
        <path d="M ${(width * 0.44).toFixed(2)} ${(height * 0.42).toFixed(2)} C ${(width * 0.58).toFixed(2)} ${(height * 0.35).toFixed(2)}, ${(width * 0.7).toFixed(2)} ${(height * 0.38).toFixed(2)}, ${(width * 0.84).toFixed(2)} ${(height * 0.32).toFixed(2)}" fill="none" stroke="${variant.windStroke}" stroke-width="6" stroke-linecap="round" opacity="0.84" />
      </g>
    `
    : "";
  const cloudTrailGroup = variant.showCloudTrail
    ? `
      <g opacity="${(settleReveal * 0.92).toFixed(3)}">
        <path d="M ${(geometry.leftPx - width * 0.06).toFixed(2)} ${(geometry.centerY + height * 0.02).toFixed(2)} C ${(geometry.leftPx - width * 0.16).toFixed(2)} ${(geometry.centerY - height * 0.04).toFixed(2)}, ${(geometry.leftPx - width * 0.22).toFixed(2)} ${(geometry.centerY + height * 0.06).toFixed(2)}, ${(geometry.leftPx - width * 0.3).toFixed(2)} ${(geometry.centerY - height * 0.02).toFixed(2)}" fill="none" stroke="${variant.trailStroke}" stroke-width="18" stroke-linecap="round" opacity="0.82" />
        <path d="M ${(geometry.leftPx - width * 0.04).toFixed(2)} ${(geometry.centerY + height * 0.05).toFixed(2)} C ${(geometry.leftPx - width * 0.14).toFixed(2)} ${(geometry.centerY + height * 0.01).toFixed(2)}, ${(geometry.leftPx - width * 0.2).toFixed(2)} ${(geometry.centerY + height * 0.09).toFixed(2)}, ${(geometry.leftPx - width * 0.28).toFixed(2)} ${(geometry.centerY + height * 0.03).toFixed(2)}" fill="none" stroke="${variant.trailStroke}" stroke-width="10" stroke-linecap="round" opacity="0.6" />
      </g>
    `
    : "";
  const seaFloorGroup = variant.showSeaFloor
    ? `
      <g opacity="${hillReveal.toFixed(3)}" transform="translate(0 ${hillLift.toFixed(2)})">
        <path d="M 0 ${(height * 0.77).toFixed(2)} C ${(width * 0.18).toFixed(2)} ${(height * 0.72).toFixed(2)}, ${(width * 0.38).toFixed(2)} ${(height * 0.82).toFixed(2)}, ${(width * 0.56).toFixed(2)} ${(height * 0.76).toFixed(2)} C ${(width * 0.72).toFixed(2)} ${(height * 0.7).toFixed(2)}, ${(width * 0.88).toFixed(2)} ${(height * 0.8).toFixed(2)}, ${width} ${(height * 0.75).toFixed(2)} L ${width} ${height} L 0 ${height} Z" fill="${variant.seaFloorFill}" opacity="0.96" />
        <path d="M 0 ${(height * 0.77).toFixed(2)} C ${(width * 0.18).toFixed(2)} ${(height * 0.72).toFixed(2)}, ${(width * 0.38).toFixed(2)} ${(height * 0.82).toFixed(2)}, ${(width * 0.56).toFixed(2)} ${(height * 0.76).toFixed(2)} C ${(width * 0.72).toFixed(2)} ${(height * 0.7).toFixed(2)}, ${(width * 0.88).toFixed(2)} ${(height * 0.8).toFixed(2)}, ${width} ${(height * 0.75).toFixed(2)}" fill="none" stroke="${variant.seaFloorStroke}" stroke-width="18" stroke-linecap="round" />
      </g>
    `
    : "";
  const seaPlantGroup = variant.showSeaPlants
    ? `
      <g opacity="${settleReveal.toFixed(3)}">
        <path d="M ${(width * 0.16).toFixed(2)} ${(height * 0.9).toFixed(2)} C ${(width * 0.15).toFixed(2)} ${(height * 0.84).toFixed(2)}, ${(width * 0.2).toFixed(2)} ${(height * 0.8).toFixed(2)}, ${(width * 0.18).toFixed(2)} ${(height * 0.72).toFixed(2)}" fill="none" stroke="${variant.seaPlantStroke}" stroke-width="8" stroke-linecap="round" />
        <path d="M ${(width * 0.74).toFixed(2)} ${(height * 0.9).toFixed(2)} C ${(width * 0.76).toFixed(2)} ${(height * 0.84).toFixed(2)}, ${(width * 0.7).toFixed(2)} ${(height * 0.8).toFixed(2)}, ${(width * 0.73).toFixed(2)} ${(height * 0.72).toFixed(2)}" fill="none" stroke="${variant.seaPlantStroke}" stroke-width="8" stroke-linecap="round" />
        <path d="M ${(width * 0.46).toFixed(2)} ${(height * 0.92).toFixed(2)} C ${(width * 0.44).toFixed(2)} ${(height * 0.85).toFixed(2)}, ${(width * 0.5).toFixed(2)} ${(height * 0.8).toFixed(2)}, ${(width * 0.48).toFixed(2)} ${(height * 0.74).toFixed(2)}" fill="none" stroke="${variant.seaPlantStroke}" stroke-width="7" stroke-linecap="round" opacity="0.8" />
      </g>
    `
    : "";
  const bubbleGroup = variant.showBubbles
    ? `
      <g opacity="${(settleReveal * 0.9).toFixed(3)}">
        <circle cx="${(width * 0.22).toFixed(2)}" cy="${(height * 0.58 - Math.sin(progress * Math.PI * 2.4) * 18).toFixed(2)}" r="12" fill="${variant.bubbleFill}" opacity="0.42" />
        <circle cx="${(width * 0.68).toFixed(2)}" cy="${(height * 0.48 - Math.cos(progress * Math.PI * 2.2) * 15).toFixed(2)}" r="10" fill="${variant.bubbleFill}" opacity="0.38" />
        <circle cx="${(width * 0.78).toFixed(2)}" cy="${(height * 0.36 - Math.sin(progress * Math.PI * 2.8) * 12).toFixed(2)}" r="8" fill="${variant.bubbleFill}" opacity="0.34" />
      </g>
    `
    : "";
  const starGroup = variant.showStars
    ? `
      <g opacity="${(settleReveal * 0.95).toFixed(3)}">
        <circle cx="${(width * 0.14).toFixed(2)}" cy="${(height * 0.14).toFixed(2)}" r="5" fill="${variant.starFill}" />
        <circle cx="${(width * 0.28).toFixed(2)}" cy="${(height * 0.24).toFixed(2)}" r="4" fill="${variant.starFill}" opacity="0.88" />
        <circle cx="${(width * 0.78).toFixed(2)}" cy="${(height * 0.18).toFixed(2)}" r="5" fill="${variant.starFill}" />
        <circle cx="${(width * 0.88).toFixed(2)}" cy="${(height * 0.28).toFixed(2)}" r="4" fill="${variant.starFill}" opacity="0.84" />
        <path d="M ${(width * 0.56).toFixed(2)} ${(height * 0.16).toFixed(2)} l 0 -10 l 0 10 l -10 0 l 10 0 l 0 10 l 0 -10 l 10 0 z" fill="${variant.starFill}" opacity="0.7" />
      </g>
    `
    : "";
  const planetGroup = variant.showPlanet
    ? `
      <g opacity="${(settleReveal * 0.9).toFixed(3)}">
        <circle cx="${(width * 0.8).toFixed(2)}" cy="${(height * 0.62).toFixed(2)}" r="${(width * 0.07).toFixed(2)}" fill="${variant.planetFill}" opacity="0.86" />
        <ellipse cx="${(width * 0.8).toFixed(2)}" cy="${(height * 0.62).toFixed(2)}" rx="${(width * 0.11).toFixed(2)}" ry="${(width * 0.028).toFixed(2)}" fill="none" stroke="${variant.starFill}" stroke-width="5" opacity="0.76" />
      </g>
    `
    : "";
  const launchTrailGroup = variant.showLaunchTrail
    ? `
      <g opacity="${(settleReveal * 0.86).toFixed(3)}">
        <path d="M ${(geometry.centerX).toFixed(2)} ${(geometry.bottomPx + 10).toFixed(2)} C ${(geometry.centerX - width * 0.04).toFixed(2)} ${(geometry.bottomPx + height * 0.08).toFixed(2)}, ${(geometry.centerX + width * 0.05).toFixed(2)} ${(geometry.bottomPx + height * 0.14).toFixed(2)}, ${(geometry.centerX - width * 0.02).toFixed(2)} ${(height * 0.95).toFixed(2)}" fill="none" stroke="${variant.launchTrailFill}" stroke-width="26" stroke-linecap="round" opacity="0.68" />
        <path d="M ${(geometry.centerX).toFixed(2)} ${(geometry.bottomPx + 4).toFixed(2)} C ${(geometry.centerX + width * 0.03).toFixed(2)} ${(geometry.bottomPx + height * 0.06).toFixed(2)}, ${(geometry.centerX - width * 0.03).toFixed(2)} ${(geometry.bottomPx + height * 0.12).toFixed(2)}, ${(geometry.centerX + width * 0.01).toFixed(2)} ${(height * 0.93).toFixed(2)}" fill="none" stroke="#fef3c7" stroke-width="12" stroke-linecap="round" opacity="0.72" />
      </g>
    `
    : "";
  const magicRibbonGroup = variant.showMagicRibbon
    ? `
      <g opacity="${(settleReveal * 0.88).toFixed(3)}">
        <path d="M ${(width * 0.14).toFixed(2)} ${(height * 0.54).toFixed(2)} C ${(width * 0.28).toFixed(2)} ${(height * 0.36).toFixed(2)}, ${(width * 0.44).toFixed(2)} ${(height * 0.68).toFixed(2)}, ${(width * 0.62).toFixed(2)} ${(height * 0.42).toFixed(2)} C ${(width * 0.72).toFixed(2)} ${(height * 0.3).toFixed(2)}, ${(width * 0.82).toFixed(2)} ${(height * 0.5).toFixed(2)}, ${(width * 0.88).toFixed(2)} ${(height * 0.38).toFixed(2)}" fill="none" stroke="${variant.magicRibbonStroke}" stroke-width="10" stroke-linecap="round" />
        <path d="M ${(width * 0.18).toFixed(2)} ${(height * 0.28).toFixed(2)} C ${(width * 0.34).toFixed(2)} ${(height * 0.18).toFixed(2)}, ${(width * 0.5).toFixed(2)} ${(height * 0.4).toFixed(2)}, ${(width * 0.7).toFixed(2)} ${(height * 0.22).toFixed(2)}" fill="none" stroke="${variant.magicRibbonStroke}" stroke-width="6" stroke-linecap="round" opacity="0.74" />
      </g>
    `
    : "";
  const glowShapesGroup = variant.showGlowShapes
    ? `
      <g opacity="${(settleReveal * 0.86).toFixed(3)}">
        <circle cx="${(width * 0.2).toFixed(2)}" cy="${(height * 0.2).toFixed(2)}" r="12" fill="${variant.glowShapeFill}" opacity="0.78" />
        <rect x="${(width * 0.76).toFixed(2)}" y="${(height * 0.16).toFixed(2)}" width="22" height="22" rx="7" fill="${variant.glowShapeFill}" opacity="0.74" />
        <path d="M ${(width * 0.72).toFixed(2)} ${(height * 0.72).toFixed(2)} l 16 -16 l 16 16 l -16 16 z" fill="${variant.glowShapeFill}" opacity="0.66" />
        <circle cx="${(width * 0.86).toFixed(2)}" cy="${(height * 0.46).toFixed(2)}" r="8" fill="#fef3c7" opacity="0.76" />
      </g>
    `
    : "";

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      ${hillGroup}
      ${gardenGroup}
      ${dogParkGroundGroup}
      ${homeyardGroundGroup}
      ${socialGroundGroup}
      ${roadGroup}
      ${seaFloorGroup}
      ${houseGroup}
      ${treeGroup}
      ${butterflyGroup}
      ${flowerGroup}
      ${puddleGroup}
      ${seaPlantGroup}
      ${bubbleGroup}
      ${fenceGroup}
      ${mailboxGroup}
      ${dogToyGroup}
      ${companionGroup}
      ${pathGroup}
      ${windSwirlGroup}
      ${cloudTrailGroup}
      ${starGroup}
      ${planetGroup}
      ${launchTrailGroup}
      ${magicRibbonGroup}
      ${glowShapesGroup}
    </svg>
  `;
}

function buildHeroSvg(strokeVisuals, geometry, width, height, state, familyConfig) {
  const reveal = state.heroReveal;
  const rise = state.heroRise;
  const sway = Math.sin(state.heroSway * Math.PI * 0.6) * (familyConfig.heroSwayPx || 1.4);
  const travelX = (familyConfig.heroTravelPx || 0) * state.settleReveal;
  const glow = state.heroGlow;
  const bounce = state.heroBounce;
  const sparkleReveal = state.sparkleReveal;
  const sheenReveal = state.sheenReveal;

  const paths = strokeVisuals
    .map((stroke, index) => {
      const transformed = stroke.points.map((point) => {
        const moved = transformHeroPoint(point, geometry, width, height, rise, sway + travelX);
        return [
          (moved[0] - geometry.centerX) * bounce + geometry.centerX,
          (moved[1] - geometry.centerY) * bounce + geometry.centerY,
        ];
      });
      const d = buildSvgPath(transformed);
      const strokeWidth = stroke.width * (familyConfig.heroStrokeScale || 1.55);
      const lineReveal = clamp(reveal * 1.18 - index * 0.12, 0, 1);
      const sheenOffset = ((1 - sheenReveal) * 1.1 + index * 0.06).toFixed(4);
      return `
        <path d="${d}" fill="none" stroke="#ffffff" stroke-width="${(strokeWidth + 12).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" opacity="${(0.1 + reveal * 0.05).toFixed(3)}" />
        <path d="${d}" fill="none" stroke="${mixHex(stroke.color, "#ffffff", 0.22)}" stroke-width="${(strokeWidth + 6).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" opacity="${(glow * lineReveal).toFixed(3)}" filter="url(#heroGlow)" />
        <path d="${d}" fill="none" stroke="${stroke.color}" stroke-width="${strokeWidth.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${(1 - lineReveal).toFixed(4)}" opacity="1" />
        <path d="${d}" fill="none" stroke="#ffffff" stroke-width="${(strokeWidth * 0.28).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="0.18 1.12" stroke-dashoffset="${sheenOffset}" opacity="${(0.42 * sheenReveal).toFixed(3)}" />
      `;
    })
    .join("");

  const sparkleDrift = state.sparkleDrift;
  const sparkles = familyConfig.sparkles === false
    ? ""
    : `
      <g opacity="${sparkleReveal.toFixed(3)}">
        <circle cx="${(geometry.rightPx - 24 + sparkleDrift * 0.16).toFixed(2)}" cy="${(geometry.topPx + 28 - sparkleDrift * 0.06).toFixed(2)}" r="8" fill="#fde68a" opacity="0.95" />
        <circle cx="${(geometry.rightPx + 6 + sparkleDrift * 0.12).toFixed(2)}" cy="${(geometry.topPx + 42 - sparkleDrift * 0.04).toFixed(2)}" r="7" fill="#bfdbfe" opacity="0.92" />
        <circle cx="${(geometry.rightPx + 38 + sparkleDrift * 0.08).toFixed(2)}" cy="${(geometry.topPx + 24 - sparkleDrift * 0.06).toFixed(2)}" r="9" fill="#f9a8d4" opacity="0.92" />
      </g>
    `;

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <filter id="heroGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="12" />
        </filter>
      </defs>
      ${paths}
      ${sparkles}
    </svg>
  `;
}

function createSkySceneGraph({ width, height, state, theme, sceneSpec, geometry, heroStrokeVisuals, progress }) {
  return buildSceneGraph([
    {
      id: "sky",
      zIndex: 0,
      render() {
        return buildSkySvg(width, height, state, theme || {});
      },
    },
    {
      id: "weather",
      zIndex: 1,
      render() {
        return buildWeatherSvg(width, height, state, theme || {}, sceneSpec);
      },
    },
    {
      id: "sun",
      zIndex: 2,
      render() {
        return buildSunSvg(width, height, state, geometry, sceneSpec);
      },
    },
    {
      id: "world",
      zIndex: 3,
      render() {
        return buildWorldSvg(width, height, progress, state, geometry, sceneSpec);
      },
    },
    {
      id: "hero",
      zIndex: 4,
      render() {
        return buildHeroSvg(heroStrokeVisuals, geometry, width, height, state, sceneSpec);
      },
    },
  ]);
}

async function renderSceneFrame(sceneSpec, heroStrokeVisuals, guideStrokeVisuals, frameIndex, totalFrames, width, height) {
  const progress = totalFrames <= 1 ? 1 : frameIndex / (totalFrames - 1);
  const state = evaluateTimeline(progress, sceneSpec);
  const composition = resolveCompositionProfile(sceneSpec);
  const heroRegion = applyCompositionProfileToHeroRegion(sceneSpec.heroRegion || {}, composition);
  const geometry = buildHeroGeometry(
    heroStrokeVisuals,
    guideStrokeVisuals,
    width,
    height,
    { heroRegion }
  );
  const sceneGraph = createSkySceneGraph({
    width,
    height,
    state,
    theme: sceneSpec.theme || {},
    sceneSpec,
    geometry,
    heroStrokeVisuals,
    progress,
  });
  const composites = renderSceneGraph(sceneGraph, {
    width,
    height,
    state,
    theme: sceneSpec.theme || {},
    sceneSpec,
    geometry,
    heroStrokeVisuals,
    progress,
  });

  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite(composites)
    .png()
    .toBuffer();
}

async function generateSceneAssets(payload, sceneSpec) {
  const input = payload && typeof payload === "object" ? payload.input || payload : {};
  const drawing = input && typeof input === "object" ? input.drawing || {} : {};
  const rawStrokeVisuals = buildChildStrokeVisuals(drawing.strokes);
  const visibleHeroStrokeVisuals = buildVisibleHeroStrokeVisuals(rawStrokeVisuals, {
    trimMode: sceneSpec.heroTrimMode || "none",
  });
  const guideStrokeVisuals = selectGuideStrokes(visibleHeroStrokeVisuals, {
    trimMode: sceneSpec.guideTrimMode || sceneSpec.heroTrimMode || "none",
  });
  if (!visibleHeroStrokeVisuals.length) return null;

  ensureDirSync(GENERATED_DIR);
  const signature = safeFileToken(
    drawing.signature || `${sceneSpec.familyLabel}-${hash32(JSON.stringify(drawing.strokes || []))}`,
    sceneSpec.familyLabel
  );
  const clipVersion = toStr(sceneSpec.clipVersion, `${sceneSpec.familyLabel}-scene-v1`);
  const width = Number(sceneSpec.width || 768);
  const height = Number(sceneSpec.height || 768);
  const totalFrames = Number(sceneSpec.totalFrames || 36);
  const frameDurationMs = Number(sceneSpec.frameDurationMs || 170);
  const fps = Number((1000 / frameDurationMs).toFixed(3));
  const posterName = `${signature}-${clipVersion}-poster.png`;
  const posterPath = path.join(GENERATED_DIR, posterName);
  const frameNames = Array.from({ length: totalFrames }, (_unused, index) =>
    `${signature}-${clipVersion}-frame-${String(index).padStart(3, "0")}.png`
  );
  const framePaths = frameNames.map((name) => path.join(GENERATED_DIR, name));
  const clipName = `${signature}-${clipVersion}.mp4`;
  const clipPath = path.join(GENERATED_DIR, clipName);

  const allFramesExist =
    framePaths.length > 0 && framePaths.every((framePath) => fileExistsSafe(framePath));

  if (!(fileExistsSafe(posterPath) && fileExistsSafe(clipPath) && allFramesExist)) {
    const tempDir = createTempFramesDir(`yimma-${sceneSpec.familyLabel}-`);
    try {
      for (let index = 0; index < totalFrames; index += 1) {
        const frameBuffer = await renderSceneFrame(
          sceneSpec,
          visibleHeroStrokeVisuals,
          guideStrokeVisuals,
          index,
          totalFrames,
          width,
          height
        );
        const tempFramePath = path.join(tempDir, `frame-${String(index).padStart(3, "0")}.png`);
        const generatedFramePath = framePaths[index];
        await sharp(frameBuffer).png().toFile(tempFramePath);
        await sharp(frameBuffer).png().toFile(generatedFramePath);
        if (index === totalFrames - 1) {
          await sharp(frameBuffer).png().toFile(posterPath);
        }
      }
      await runFfmpegEncode(path.join(tempDir, "frame-%03d.png"), clipPath, fps);
    } finally {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch (_error) {}
    }
  }

  return {
    signature,
    clipName,
    posterName,
    frameNames,
    frameDurationMs,
    durationSec: Number(((totalFrames * frameDurationMs) / 1000).toFixed(2)),
  };
}

function buildProviderResponse(payload, assets, baseUrl, familySpec) {
  const input = payload && typeof payload === "object" ? payload.input || payload : {};
  const drawing = input && typeof input === "object" ? input.drawing || {} : {};
  const signature = toStr(drawing.signature, assets?.signature || `${familySpec.label}-demo`);
  const clipUrl = assets?.clipName ? `${baseUrl}/provider-generated-media/${assets.clipName}` : undefined;
  const posterUrl = assets?.posterName ? `${baseUrl}/provider-generated-media/${assets.posterName}` : undefined;
  const frameUrls = Array.isArray(assets?.frameNames)
    ? assets.frameNames.map((name) => `${baseUrl}/provider-generated-media/${name}`)
    : undefined;
  return {
    video_url: clipUrl || posterUrl,
    poster_url: posterUrl,
    frame_urls: frameUrls,
    frame_duration_ms: assets?.frameDurationMs,
    duration: assets?.durationSec || 6.5,
    mime_type: "video/mp4",
    audio_mode: "music_only",
    title: familySpec.title,
    story: familySpec.story,
    beats: familySpec.beats,
    recognizedObjects: [
      { id: `hero_${signature}`, label: familySpec.label, confidence: 0.99, role: "hero" },
      ...safeArr(familySpec.supportObjects),
    ],
    storyWorld: {
      worldFamily: familySpec.worldFamily,
      setting: familySpec.setting,
      emotionalGoal: familySpec.emotionalGoal,
      communicationIntent: familySpec.communicationIntent,
      completionTargets: familySpec.completionTargets,
      visualStyle: familySpec.visualStyle,
    },
    sceneCompletion: {
      elements: familySpec.sceneElements,
      worldTag: familySpec.worldTag,
      feelingLine: familySpec.feelingLine,
      storyLine: familySpec.storyLine,
    },
  };
}

async function renderSkySceneProviderResponse(payload, baseUrl, familySpec) {
  const assets = await generateSceneAssets(payload, familySpec.scene);
  if (!assets) return null;
  return buildProviderResponse(payload, assets, baseUrl, familySpec);
}

module.exports = {
  createSkySceneGraph,
  renderSkySceneProviderResponse,
};
