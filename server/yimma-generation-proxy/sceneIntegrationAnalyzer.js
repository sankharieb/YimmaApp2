const sharp = require("sharp");

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

async function sampleImageStats(buffer, region) {
  const image = sharp(buffer).ensureAlpha();
  const metadata = await image.metadata();
  const width = metadata.width || 1024;
  const height = metadata.height || 1024;
  const safeRegion = {
    left: clamp(Math.round(region.left), 0, Math.max(0, width - 1)),
    top: clamp(Math.round(region.top), 0, Math.max(0, height - 1)),
    width: clamp(Math.round(region.width), 1, width),
    height: clamp(Math.round(region.height), 1, height),
  };
  safeRegion.width = Math.min(safeRegion.width, width - safeRegion.left);
  safeRegion.height = Math.min(safeRegion.height, height - safeRegion.top);

  const { data, info } = await image
    .extract(safeRegion)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const channels = info.channels || 4;
  let brightnessTotal = 0;
  let warmthTotal = 0;
  let count = 0;

  for (let index = 0; index < data.length; index += channels) {
    const r = data[index];
    const g = data[index + 1];
    const b = data[index + 2];
    const alpha = channels > 3 ? data[index + 3] / 255 : 1;
    if (alpha < 0.2) {
      continue;
    }

    const brightness = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const warmth = ((r - b) / 255 + 1) / 2;
    brightnessTotal += brightness;
    warmthTotal += warmth;
    count += 1;
  }

  return {
    brightness: count ? brightnessTotal / count : 0.7,
    warmth: count ? warmthTotal / count : 0.5,
    sampleCount: count,
  };
}

async function analyzeSceneIntegration({
  backgroundBuffer,
  canvas,
  placement,
}) {
  const width = canvas.width || 1024;
  const height = canvas.height || 1024;
  const anchorX = placement?.character?.anchor?.x ?? 0.28;
  const requestedScale = placement?.character?.scale ?? 0.34;
  const supportSurface = placement?.character?.supportSurface || "floor";
  const estimatedFloorY =
    supportSurface === "countertop"
      ? Math.round(height * 0.68)
      : Math.round(height * 0.86);
  const horizonY = Math.round(height * 0.42);
  const sampleRegion = {
    left: width * Math.max(0.05, anchorX - 0.08),
    top: height * 0.58,
    width: width * 0.22,
    height: height * 0.26,
  };
  const upperRegion = {
    left: width * 0.18,
    top: height * 0.08,
    width: width * 0.64,
    height: height * 0.18,
  };
  const lowerRegion = {
    left: width * 0.08,
    top: height * 0.72,
    width: width * 0.84,
    height: height * 0.2,
  };
  const stats = await sampleImageStats(backgroundBuffer, sampleRegion);
  const upperStats = await sampleImageStats(backgroundBuffer, upperRegion);
  const lowerStats = await sampleImageStats(backgroundBuffer, lowerRegion);
  const brightnessDelta = stats.brightness - 0.72;
  const scaleAdjustment = clamp(1 - brightnessDelta * 0.08, 0.88, 1.06);
  const allowedScaleMin = placement?.character?.allowedScaleRange?.min ?? 0.26;
  const allowedScaleMax = placement?.character?.allowedScaleRange?.max ?? 0.38;
  const depthFactor = clamp(1 - (lowerStats.brightness - upperStats.brightness) * 0.2, 0.9, 1.08);
  const suggestedCharacterScale = clamp(
    requestedScale * scaleAdjustment * depthFactor,
    allowedScaleMin,
    allowedScaleMax
  );
  const suggestedAnchorPoint = {
    x: anchorX,
    y: estimatedFloorY / height,
    origin: placement?.character?.anchor?.origin || "bottomCenter",
  };
  const shadowOpacity = clamp(0.24 + (0.82 - stats.brightness) * 0.18, 0.14, 0.34);
  const dominantColor = {
    warmth: stats.warmth,
    brightness: stats.brightness,
  };
  const roomDepth = clamp(1 - Math.abs(lowerStats.brightness - upperStats.brightness), 0.2, 0.95);
  const cameraHeight = clamp(horizonY / height, 0.25, 0.7);
  const cameraTilt = clamp((upperStats.brightness - lowerStats.brightness) * 8, -6, 6);
  const whiteBalance = stats.warmth >= 0.52 ? "warm" : stats.warmth <= 0.48 ? "cool" : "neutral";

  return {
    estimatedFloorY,
    horizonY,
    dominantWarmth: stats.warmth,
    dominantBrightness: stats.brightness,
    whiteBalance,
    dominantColor,
    suggestedCharacterScale,
    suggestedAnchorPoint,
    shadowDirection: "down_right_soft",
    shadowOpacity,
    supportSurface,
    supportingSurfaces: [supportSurface],
    roomDepth,
    cameraHeight,
    cameraTilt,
  };
}

module.exports = {
  analyzeSceneIntegration,
};
