"use strict";

const sharp = require("sharp");

function buildChildSvg({ width, height, sceneIndex }) {
  const brushVisible = sceneIndex >= 3 && sceneIndex <= 5;
  const brushY = sceneIndex === 4 ? 182 : sceneIndex === 5 ? 176 : 214;
  const hairPath =
    sceneIndex >= 4
      ? '<path d="M168 80 C130 82 112 112 118 150 L214 150 C218 108 202 82 168 80 Z" fill="#7b4f37" />'
      : '<path d="M166 84 C134 88 116 112 120 144 L214 144 C216 112 198 88 166 84 Z" fill="#7b4f37" />';

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 260 380">
      <ellipse cx="132" cy="350" rx="70" ry="18" fill="rgba(67,57,87,0.18)" />
      <rect x="106" y="148" width="56" height="98" rx="26" fill="#ffd8c3" />
      <rect x="88" y="150" width="30" height="92" rx="15" fill="#ffd8c3" />
      <rect x="150" y="150" width="32" height="92" rx="15" fill="#ffd8c3" />
      <rect x="114" y="238" width="22" height="94" rx="11" fill="#8fbae0" />
      <rect x="138" y="238" width="22" height="94" rx="11" fill="#8fbae0" />
      <circle cx="166" cy="116" r="54" fill="#ffd8c3" />
      ${hairPath}
      <circle cx="148" cy="116" r="6" fill="#5a3d33" />
      <circle cx="184" cy="116" r="6" fill="#5a3d33" />
      <path d="M154 136 Q166 146 180 136" stroke="#a46167" stroke-width="4" fill="none" stroke-linecap="round" />
      ${
        brushVisible
          ? `<rect x="186" y="${brushY}" width="30" height="12" rx="6" fill="#f0b15d" transform="rotate(-22 186 ${brushY})" />
             <rect x="210" y="${brushY - 8}" width="16" height="24" rx="7" fill="#9b5f3e" transform="rotate(-22 210 ${brushY})" />`
          : ""
      }
    </svg>
  `;
}

async function buildContactShadow(width, height) {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      {
        input: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
            <ellipse cx="${Math.round(width / 2)}" cy="${Math.round(height * 0.9)}" rx="${Math.round(width * 0.34)}" ry="${Math.round(height * 0.08)}" fill="rgba(41,31,58,0.24)" />
          </svg>`
        ),
        top: 0,
        left: 0,
      },
    ])
    .blur(10)
    .png()
    .toBuffer();
}

async function analyzeVisibleBounds(inputPath) {
  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let minX = info.width;
  let minY = info.height;
  let maxX = -1;
  let maxY = -1;
  let visiblePixelCount = 0;

  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const pixelOffset = (y * info.width + x) * info.channels;
      const alpha = data[pixelOffset + 3];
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
    throw new Error("[lessonProduction] Pose asset has no visible foreground pixels.");
  }

  return {
    visiblePixelCount,
    visibleBounds: {
      left: minX,
      top: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    },
  };
}

async function composeScene(sceneBackground, yimmaPose, compositionPlan) {
  const canvasWidth = compositionPlan.canvas.width;
  const canvasHeight = compositionPlan.canvas.height;
  const backgroundBuffer = await sharp(sceneBackground.background)
    .resize(canvasWidth, canvasHeight, { fit: "cover" })
    .ensureAlpha()
    .png()
    .toBuffer();

  const [mirrorBuffer, sinkBuffer, hairbrushBuffer, childBuffer, shadowBuffer] = await Promise.all([
    sharp(sceneBackground.mirror)
      .resize(compositionPlan.mirrorPlacement.width, compositionPlan.mirrorPlacement.height, { fit: "contain" })
      .png()
      .toBuffer(),
    sharp(sceneBackground.sink)
      .resize(compositionPlan.sinkPlacement.width, compositionPlan.sinkPlacement.height, { fit: "contain" })
      .png()
      .toBuffer(),
    sharp(sceneBackground.hairbrush)
      .resize(compositionPlan.hairbrushPlacement.width, compositionPlan.hairbrushPlacement.height, { fit: "contain" })
      .png()
      .toBuffer(),
    sharp(
      Buffer.from(
        buildChildSvg({
          width: compositionPlan.childPlacement.width,
          height: compositionPlan.childPlacement.height,
          sceneIndex: compositionPlan.sceneIndex,
        })
      )
    )
      .png()
      .toBuffer(),
    buildContactShadow(compositionPlan.yimmaPlacement.width, compositionPlan.yimmaPlacement.height),
  ]);

  const poseMetadata = await sharp(yimmaPose.absolutePath).metadata();
  const alphaAnalysis = await analyzeVisibleBounds(yimmaPose.absolutePath);
  const croppedPoseBuffer = await sharp(yimmaPose.absolutePath)
    .extract(alphaAnalysis.visibleBounds)
    .resize(compositionPlan.yimmaPlacement.width, compositionPlan.yimmaPlacement.height, { fit: "contain" })
    .png()
    .toBuffer();

  const childShadowBuffer = await buildContactShadow(
    compositionPlan.childPlacement.width,
    compositionPlan.childPlacement.height
  );

  const composedBuffer = await sharp(backgroundBuffer)
    .composite([
      {
        input: mirrorBuffer,
        left: compositionPlan.mirrorPlacement.x,
        top: compositionPlan.mirrorPlacement.y,
      },
      {
        input: sinkBuffer,
        left: compositionPlan.sinkPlacement.x,
        top: compositionPlan.sinkPlacement.y,
      },
      {
        input: shadowBuffer,
        left: compositionPlan.yimmaPlacement.x,
        top: compositionPlan.yimmaPlacement.y + 18,
      },
      {
        input: childShadowBuffer,
        left: compositionPlan.childPlacement.x,
        top: compositionPlan.childPlacement.y + 18,
      },
      {
        input: croppedPoseBuffer,
        left: compositionPlan.yimmaPlacement.x,
        top: compositionPlan.yimmaPlacement.y,
      },
      {
        input: childBuffer,
        left: compositionPlan.childPlacement.x,
        top: compositionPlan.childPlacement.y,
      },
      {
        input: hairbrushBuffer,
        left: compositionPlan.hairbrushPlacement.x,
        top: compositionPlan.hairbrushPlacement.y,
      },
    ])
    .png()
    .toBuffer();

  return {
    buffer: composedBuffer,
    diagnostics: {
      poseOriginalWidth: poseMetadata.width,
      poseOriginalHeight: poseMetadata.height,
      poseHasAlpha: poseMetadata.hasAlpha,
      visiblePixelCount: alphaAnalysis.visiblePixelCount,
      visibleBounds: alphaAnalysis.visibleBounds,
      croppedPoseWidth: compositionPlan.yimmaPlacement.width,
      croppedPoseHeight: compositionPlan.yimmaPlacement.height,
      compositedCharacterWidth: compositionPlan.yimmaPlacement.width,
      compositedCharacterHeight: compositionPlan.yimmaPlacement.height,
      finalCharacterScale: Number(
        (compositionPlan.yimmaPlacement.width / Math.max(alphaAnalysis.visibleBounds.width, 1)).toFixed(4)
      ),
    },
  };
}

module.exports = {
  composeScene,
};
