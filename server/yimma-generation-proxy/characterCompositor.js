/* global __dirname, Buffer */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { applyLayerColorMatch } = require("./layerColorMatcher");
const { createContactShadow } = require("./shadowRenderer");

const EXPORTABLE_LAYER_TYPES = new Set([
  "BACKGROUND",
  "CHARACTER",
  "PROP",
  "SHADOW",
  "LIGHTING",
  "OCCLUSION",
]);

const INTERNAL_LAYER_TYPES = new Set([
  "DEBUG_REFERENCE",
  "DEBUG_GUIDE",
  "REFERENCE_CARD",
  "REFERENCE_THUMBNAIL",
  "PLACEMENT_MARKER",
  "MASK_PREVIEW",
]);
const FORBIDDEN_COMPOSITOR_PATH_PATTERN =
  /(canonical\/|reference|reference-pack|mascot_idle|preview)/i;

function resolveWorkspaceAssetPath(relativeAssetPath) {
  return path.resolve(__dirname, "..", "..", relativeAssetPath);
}

function assertNoForbiddenCompositorAsset(assetPath) {
  const normalizedPath = String(assetPath || "").replace(/\\/g, "/");
  if (FORBIDDEN_COMPOSITOR_PATH_PATTERN.test(normalizedPath)) {
    throw new Error(
      "ArchitectureError:\n\n" +
        "Reference images must never enter the compositor.\n\n" +
        "Only transparent pose assets from:\n\n" +
        "assets/mascot/poses/\n\n" +
        "and\n\n" +
        "assets/objects/\n\n" +
        `may be composited.\n\nReceived: ${assetPath}`
    );
  }
}

function resolveOriginOffset(origin, layerWidth, layerHeight) {
  switch (origin) {
    case "topLeft":
      return { x: 0, y: 0 };
    case "topCenter":
      return { x: Math.round(layerWidth / 2), y: 0 };
    case "topRight":
      return { x: layerWidth, y: 0 };
    case "centerLeft":
      return { x: 0, y: Math.round(layerHeight / 2) };
    case "center":
      return { x: Math.round(layerWidth / 2), y: Math.round(layerHeight / 2) };
    case "centerRight":
      return { x: layerWidth, y: Math.round(layerHeight / 2) };
    case "bottomLeft":
      return { x: 0, y: layerHeight };
    case "bottomRight":
      return { x: layerWidth, y: layerHeight };
    case "bottomCenter":
    default:
      return { x: Math.round(layerWidth / 2), y: layerHeight };
  }
}

function resolveLayerPosition(anchor, layerWidth, layerHeight, canvasWidth, canvasHeight) {
  const safeAnchor = anchor || { x: 0.5, y: 0.5, origin: "center" };
  const originOffset = resolveOriginOffset(
    safeAnchor.origin,
    layerWidth,
    layerHeight
  );
  const anchorX = Math.round((safeAnchor.x || 0) * canvasWidth);
  const anchorY = Math.round((safeAnchor.y || 0) * canvasHeight);

  return {
    left: anchorX - originOffset.x,
    top: anchorY - originOffset.y,
  };
}

async function prepareLayer(layer, canvasWidth, canvasHeight) {
  assertNoForbiddenCompositorAsset(layer.assetPath);
  const assetAbsolutePath = resolveWorkspaceAssetPath(layer.assetPath);
  if (!fs.existsSync(assetAbsolutePath)) {
    throw new Error(`Layer asset not found: ${layer.assetPath}`);
  }

  const targetWidth = Math.max(1, Math.round(canvasWidth * layer.scale));
  const resizedLayer = sharp(assetAbsolutePath)
    .resize({
      width: targetWidth,
      fit: "contain",
      withoutEnlargement: false,
    })
    .png();
  const { data, info } = await resizedLayer.toBuffer({ resolveWithObject: true });
  const position = resolveLayerPosition(
    layer.anchor,
    info.width,
    info.height,
    canvasWidth,
    canvasHeight
  );

  return {
    input: data,
    left: position.left,
    top: position.top,
    metadata: {
      id: layer.id,
      layerType: layer.layerType,
      layerRole: layer.layerRole || "PROP",
      pose: layer.pose || null,
      assetPath: layer.assetPath,
      anchor: layer.anchor,
      scale: layer.scale,
      lookDirection: layer.lookDirection || null,
      width: info.width,
      height: info.height,
      channels: info.channels,
      hasAlpha: info.channels === 4,
      left: position.left,
      top: position.top,
    },
  };
}

async function featherAlphaOnly(inputBuffer, radius) {
  const base = sharp(inputBuffer).ensureAlpha();
  const metadata = await base.metadata();
  const width = metadata.width || 1;
  const height = metadata.height || 1;
  const rgb = await base.removeAlpha().raw().toBuffer();
  const alpha = await base.extractChannel("alpha").blur(radius).raw().toBuffer();
  const rgba = Buffer.alloc(width * height * 4);

  for (let index = 0; index < width * height; index += 1) {
    const rgbIndex = index * 3;
    const rgbaIndex = index * 4;
    rgba[rgbaIndex] = rgb[rgbIndex];
    rgba[rgbaIndex + 1] = rgb[rgbIndex + 1];
    rgba[rgbaIndex + 2] = rgb[rgbIndex + 2];
    rgba[rgbaIndex + 3] = alpha[index];
  }

  return sharp(rgba, {
    raw: {
      width,
      height,
      channels: 4,
    },
  })
    .png()
    .toBuffer();
}

async function analyzeVisibleAlphaBounds(input) {
  const { data, info } = await sharp(input)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const width = info.width || 0;
  const height = info.height || 0;
  const channels = info.channels || 4;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let visiblePixelCount = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = data[(y * width + x) * channels + 3];
      if (alpha > 0) {
        visiblePixelCount += 1;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (visiblePixelCount === 0) {
    return {
      visiblePixelCount,
      visibleBounds: null,
    };
  }

  return {
    visiblePixelCount,
    visibleBounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    },
  };
}

async function prepareCharacterLayer({
  layer,
  canvasWidth,
  canvasHeight,
  integrationAnalysis,
}) {
  assertNoForbiddenCompositorAsset(layer.assetPath);
  const assetAbsolutePath = resolveWorkspaceAssetPath(layer.assetPath);
  if (!fs.existsSync(assetAbsolutePath)) {
    throw new Error(
      "[compositor] POSE FILE MISSING\n\n" +
        `${assetAbsolutePath}\n\nNo fallback to canonical or reference images is permitted.`
    );
  }

  console.log("[compositor-audit] posePath:", assetAbsolutePath);
  console.log("[compositor-audit] fileExists:", fs.existsSync(assetAbsolutePath));

  const sourceMetadata = await sharp(assetAbsolutePath).metadata();
  console.log("[compositor-audit] metadata", {
    width: sourceMetadata.width,
    height: sourceMetadata.height,
    channels: sourceMetadata.channels,
    hasAlpha: sourceMetadata.hasAlpha,
    format: sourceMetadata.format,
  });

  if (!sourceMetadata.hasAlpha) {
    throw new Error(
      "[compositor] Pose PNG has no alpha channel.\n" +
        "Transparent mascot assets are required."
    );
  }

  if (sourceMetadata.format !== "png") {
    throw new Error(
      `[compositor] Pose asset must be PNG.\nReceived format: ${sourceMetadata.format || "unknown"}`
    );
  }

  const visibleAlphaAnalysis = await analyzeVisibleAlphaBounds(assetAbsolutePath);
  if (visibleAlphaAnalysis.visiblePixelCount === 0 || !visibleAlphaAnalysis.visibleBounds) {
    throw new Error(
      "[compositor] Pose PNG has no visible non-transparent pixels.\n" +
        "Transparent mascot assets must contain visible Yimma pixels."
    );
  }

  console.log("[compositor-audit] visibleAlphaBounds", {
    poseOriginalWidth: sourceMetadata.width,
    poseOriginalHeight: sourceMetadata.height,
    poseHasAlpha: sourceMetadata.hasAlpha,
    visiblePixelCount: visibleAlphaAnalysis.visiblePixelCount,
    visibleBounds: visibleAlphaAnalysis.visibleBounds,
    croppedPoseWidth: visibleAlphaAnalysis.visibleBounds.width,
    croppedPoseHeight: visibleAlphaAnalysis.visibleBounds.height,
  });

  const finalScale = integrationAnalysis?.finalCharacterScale || layer.scale;
  const targetWidth = Math.max(1, Math.round(canvasWidth * finalScale));
  const resizedLayer = sharp(assetAbsolutePath)
    .extract({
      left: visibleAlphaAnalysis.visibleBounds.minX,
      top: visibleAlphaAnalysis.visibleBounds.minY,
      width: visibleAlphaAnalysis.visibleBounds.width,
      height: visibleAlphaAnalysis.visibleBounds.height,
    })
    .resize({
      width: targetWidth,
      fit: "contain",
      withoutEnlargement: false,
    })
    .rotate(layer.perspectiveRotationDegrees || 0, {
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png();
  const { data, info } = await resizedLayer.toBuffer({ resolveWithObject: true });
  const colorMatched = await applyLayerColorMatch({
    inputBuffer: data,
    sampledWarmth: integrationAnalysis?.dominantWarmth ?? 0.5,
    sampledBrightness: integrationAnalysis?.dominantBrightness ?? 0.72,
  });
  const featheredBuffer = await featherAlphaOnly(colorMatched.outputBuffer, 1.2);
  const targetFootY = integrationAnalysis?.estimatedFloorY ?? Math.round(canvasHeight * (layer.anchor?.y || 0.9));
  const anchorX = Math.round((layer.anchor?.x || 0.5) * canvasWidth);
  const left = anchorX - Math.round(info.width / 2);
  const top = targetFootY - info.height;
  const characterFootY = top + info.height;
  const floorAlignmentDelta = characterFootY - targetFootY;

  console.log("[compositor-audit] compositedCharacterBounds", {
    compositedCharacterWidth: info.width,
    compositedCharacterHeight: info.height,
    left,
    top,
  });

  return {
    input: featheredBuffer,
    left,
    top,
    integrationDiagnostics: {
      estimatedFloorY: integrationAnalysis?.estimatedFloorY ?? null,
      horizonY: integrationAnalysis?.horizonY ?? null,
      supportSurface: integrationAnalysis?.supportSurface ?? null,
      roomDepth: integrationAnalysis?.roomDepth ?? null,
      cameraHeight: integrationAnalysis?.cameraHeight ?? null,
      cameraTilt: integrationAnalysis?.cameraTilt ?? null,
      whiteBalance: integrationAnalysis?.whiteBalance ?? null,
      dominantColor: integrationAnalysis?.dominantColor ?? null,
      characterFootY,
      floorAlignmentDelta,
      requestedScale: layer.scale,
      suggestedCharacterScale: integrationAnalysis?.suggestedCharacterScale ?? layer.scale,
      finalCharacterScale: finalScale,
      colorMatchApplied: colorMatched.colorMatchApplied,
      sampledWarmth: colorMatched.sampledWarmth,
      sampledBrightness: colorMatched.sampledBrightness,
      brightnessAdjustment: colorMatched.brightnessAdjustment,
      warmthAdjustment: colorMatched.warmthAdjustment,
      alphaFeatherApplied: true,
      alphaFeatherRadius: 1.2,
      poseOriginalWidth: sourceMetadata.width,
      poseOriginalHeight: sourceMetadata.height,
      poseHasAlpha: sourceMetadata.hasAlpha,
      visiblePixelCount: visibleAlphaAnalysis.visiblePixelCount,
      visibleBounds: visibleAlphaAnalysis.visibleBounds,
      croppedPoseWidth: visibleAlphaAnalysis.visibleBounds.width,
      croppedPoseHeight: visibleAlphaAnalysis.visibleBounds.height,
      compositedCharacterWidth: info.width,
      compositedCharacterHeight: info.height,
    },
    metadata: {
      id: layer.id,
      layerType: layer.layerType,
      layerRole: layer.layerRole || "CHARACTER",
      pose: layer.pose || null,
      assetPath: layer.assetPath,
      anchor: layer.anchor,
      scale: finalScale,
      requestedScale: layer.scale,
      lookDirection: layer.lookDirection || null,
      perspectiveRotationDegrees: layer.perspectiveRotationDegrees || 0,
      width: info.width,
      height: info.height,
      channels: info.channels,
      hasAlpha: info.channels === 4,
      left,
      top,
      characterFootY,
      poseOriginalWidth: sourceMetadata.width,
      poseOriginalHeight: sourceMetadata.height,
      visiblePixelCount: visibleAlphaAnalysis.visiblePixelCount,
      visibleBounds: visibleAlphaAnalysis.visibleBounds,
      croppedPoseWidth: visibleAlphaAnalysis.visibleBounds.width,
      croppedPoseHeight: visibleAlphaAnalysis.visibleBounds.height,
    },
  };
}

function detectReferenceThumbnail(layers) {
  return layers.some((layer) =>
    typeof layer.assetPath === "string" &&
    /(reference-pack|canonical|expression_sheet|thumbnail|preview|guide)/i.test(layer.assetPath)
  );
}

function getLayerRole(layer) {
  const normalized = String(layer.layerRole || layer.layerType || "").toUpperCase();
  if (EXPORTABLE_LAYER_TYPES.has(normalized) || INTERNAL_LAYER_TYPES.has(normalized)) {
    return normalized;
  }
  if (String(layer.layerType || "").toLowerCase() === "character") return "CHARACTER";
  if (String(layer.layerType || "").toLowerCase() === "object") return "PROP";
  return "PROP";
}

async function compositeScene({
  backgroundBuffer,
  layers,
  integrationAnalysis,
  generationId,
}) {
  const backgroundImage = sharp(backgroundBuffer).ensureAlpha();
  const backgroundMeta = await backgroundImage.metadata();
  const canvasWidth = backgroundMeta.width || 1024;
  const canvasHeight = backgroundMeta.height || 1024;
  const typedLayers = layers.map((layer) => ({
    ...layer,
    layerRole: getLayerRole(layer),
  }));
  const internalLayers = typedLayers.filter((layer) => INTERNAL_LAYER_TYPES.has(layer.layerRole));
  if (internalLayers.length) {
    throw new Error(
      `Internal layers reached export: ${internalLayers.map((layer) => layer.layerRole).join(", ")}`
    );
  }
  const preparedLayers = [];
  let characterLayer = null;

  for (const layer of typedLayers) {
    const prepared =
      layer.layerRole === "CHARACTER"
        ? await prepareCharacterLayer({
            layer,
            canvasWidth,
            canvasHeight,
            integrationAnalysis,
          })
        : await prepareLayer(layer, canvasWidth, canvasHeight);
    preparedLayers.push(prepared);
    if (layer.layerRole === "CHARACTER") {
      characterLayer = prepared;
    }
  }

  for (const preparedLayer of preparedLayers) {
    console.log("[compositor-audit] layer", {
      generationId: generationId || null,
      layerRole: preparedLayer.metadata.layerRole || null,
      layerType: preparedLayer.metadata.layerType || null,
      imagePath: preparedLayer.metadata.assetPath || null,
      isBuffer: Buffer.isBuffer(preparedLayer.input),
      hasAlpha: preparedLayer.metadata.hasAlpha ?? null,
    });
    assertNoForbiddenCompositorAsset(preparedLayer.metadata.assetPath);
  }

  const compositeOperations = [];
  let shadowDiagnostics = {
    contactShadowApplied: false,
    shadowOpacity: 0,
    shadowBlur: 0,
    shadowBounds: null,
  };
  if (characterLayer) {
    const shadow = await createContactShadow({
      canvasWidth,
      canvasHeight,
      characterBuffer: characterLayer.input,
      characterBounds: characterLayer.metadata,
      shadowOpacity: integrationAnalysis?.shadowOpacity,
      shadowDirection: integrationAnalysis?.shadowDirection,
    });
    shadowDiagnostics = shadow;
  }

  const exportOrder = ["BACKGROUND", "OCCLUSION", "CHARACTER", "PROP", "SHADOW", "LIGHTING"];
  const exportableLayers = preparedLayers.map((layer) => layer.metadata.layerRole);
  const occlusionLayers = preparedLayers.filter((layer) => layer.metadata.layerRole === "OCCLUSION");
  const characterLayers = preparedLayers.filter((layer) => layer.metadata.layerRole === "CHARACTER");
  const propLayers = preparedLayers.filter((layer) => layer.metadata.layerRole === "PROP");

  compositeOperations.push(
    ...occlusionLayers.map((layer) => ({
      input: layer.input,
      left: layer.left,
      top: layer.top,
      blend: "dest-out",
    }))
  );
  compositeOperations.push(
    ...characterLayers.map((layer) => ({
      input: layer.input,
      left: layer.left,
      top: layer.top,
    }))
  );
  compositeOperations.push(
    ...propLayers.map((layer) => ({
      input: layer.input,
      left: layer.left,
      top: layer.top,
    }))
  );
  if (shadowDiagnostics.contactShadowApplied && shadowDiagnostics.layer) {
    compositeOperations.push(shadowDiagnostics.layer);
  }

  const compositedBuffer = await backgroundImage
    .composite(compositeOperations)
    .png()
    .toBuffer();
  const integrationDiagnostics = characterLayer?.integrationDiagnostics || null;
  const referenceThumbnailVisible = detectReferenceThumbnail(typedLayers);
  const integrationFlags = [];
  if (referenceThumbnailVisible) {
    integrationFlags.push("reference thumbnail visible");
  }
  if (integrationDiagnostics) {
    if (Math.abs(integrationDiagnostics.floorAlignmentDelta) > 6) {
      integrationFlags.push("floor alignment needs adjustment");
    }
    if (!shadowDiagnostics.contactShadowApplied) {
      integrationFlags.push("contact shadow missing");
    }
    if (!integrationDiagnostics.alphaFeatherApplied) {
      integrationFlags.push("alpha edge feathering missing");
    }
    if (
      integrationDiagnostics.finalCharacterScale < 0.27 ||
      integrationDiagnostics.finalCharacterScale > 0.38
    ) {
      integrationFlags.push("character scale unrealistic");
    }
  }
  const sceneIntegrationScore = Math.max(
    0,
    100 -
      (referenceThumbnailVisible ? 35 : 0) -
      (integrationDiagnostics ? Math.min(25, Math.abs(integrationDiagnostics.floorAlignmentDelta) * 2) : 30) -
      (shadowDiagnostics.contactShadowApplied ? 0 : 20) -
      (integrationDiagnostics?.colorMatchApplied ? 0 : 10) -
      (integrationDiagnostics?.alphaFeatherApplied ? 0 : 8)
  );

  return {
    outputBuffer: compositedBuffer,
    selectedLayers: preparedLayers.map((layer) => layer.metadata),
    canvas: {
      width: canvasWidth,
      height: canvasHeight,
    },
    exportManifest: {
      totalLayers: typedLayers.length + 2,
      exportedLayers: ["BACKGROUND", ...exportableLayers, shadowDiagnostics.contactShadowApplied ? "SHADOW" : null].filter(Boolean),
      skippedLayers: internalLayers.map((layer) => layer.id),
      skippedLayerTypes: internalLayers.map((layer) => layer.layerRole),
      exportOrder,
    },
    integrationDiagnostics: {
      ...integrationDiagnostics,
      contactShadowApplied: shadowDiagnostics.contactShadowApplied,
      shadowOpacity: shadowDiagnostics.shadowOpacity,
      shadowBlur: shadowDiagnostics.shadowBlur,
      shadowBounds: shadowDiagnostics.shadowBounds,
      referenceThumbnailVisible,
      sceneIntegrationScore,
      sceneIntegrationStatus: sceneIntegrationScore >= 75 ? "improved" : "needs_improvement",
      sceneIntegrationFlags: integrationFlags,
    },
  };
}

module.exports = {
  compositeScene,
};
