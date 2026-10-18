const sharp = require("sharp");

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

async function applyLayerColorMatch({
  inputBuffer,
  sampledWarmth,
  sampledBrightness,
}) {
  const brightnessAdjustment = clamp(1 + (sampledBrightness - 0.72) * 0.14, 0.92, 1.08);
  const saturationAdjustment = clamp(1 + (sampledWarmth - 0.5) * 0.08, 0.96, 1.06);
  const warmthAdjustment = clamp((sampledWarmth - 0.5) * 0.18, -0.08, 0.08);
  let output = sharp(inputBuffer)
    .modulate({
      brightness: brightnessAdjustment,
      saturation: saturationAdjustment,
    });

  if (Math.abs(warmthAdjustment) > 0.01) {
    const overlayColor =
      warmthAdjustment >= 0
        ? { r: 255, g: 228, b: 214, alpha: Math.round(Math.abs(warmthAdjustment) * 120) }
        : { r: 204, g: 220, b: 255, alpha: Math.round(Math.abs(warmthAdjustment) * 120) };
    const metadata = await sharp(inputBuffer).metadata();
    const overlay = await sharp({
      create: {
        width: metadata.width || 1,
        height: metadata.height || 1,
        channels: 4,
        background: overlayColor,
      },
    })
      .png()
      .toBuffer();
    output = output.composite([{ input: overlay, blend: "soft-light" }]);
  }

  return {
    outputBuffer: await output.png().toBuffer(),
    colorMatchApplied: true,
    sampledWarmth,
    sampledBrightness,
    brightnessAdjustment,
    warmthAdjustment,
  };
}

module.exports = {
  applyLayerColorMatch,
};
