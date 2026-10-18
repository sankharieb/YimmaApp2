/* global Buffer */
const sharp = require("sharp");

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

async function createContactShadow({
  canvasWidth,
  canvasHeight,
  characterBuffer,
  characterBounds,
  shadowOpacity,
  shadowDirection,
}) {
  const opacity = clamp(shadowOpacity ?? 0.22, 0.1, 0.36);
  const baseShadowWidth = Math.max(24, Math.round(characterBounds.width * 0.68));
  const baseShadowHeight = Math.max(14, Math.round(characterBounds.height * 0.2));
  const shadowOffsetX = shadowDirection === "down_right_soft" ? Math.round(baseShadowWidth * 0.08) : 0;
  const shadowOffsetY = Math.round(baseShadowHeight * 0.12);
  const blur = Math.max(8, Math.round(baseShadowWidth * 0.12));
  const shadowLeft = Math.round(
    characterBounds.left + characterBounds.width / 2 - baseShadowWidth / 2 + shadowOffsetX
  );
  const shadowTop = Math.round(
    characterBounds.top + characterBounds.height - baseShadowHeight * 0.3 + shadowOffsetY
  );
  if (characterBuffer) {
    const silhouette = await sharp(characterBuffer)
      .ensureAlpha()
      .resize({
        width: baseShadowWidth,
        height: baseShadowHeight,
        fit: "fill",
      })
      .extractChannel("alpha")
      .blur(blur / 5)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const rgba = Buffer.alloc(silhouette.info.width * silhouette.info.height * 4);
    for (let i = 0; i < silhouette.data.length; i += 1) {
      const alpha = Math.round(silhouette.data[i] * opacity);
      const pixelIndex = i * 4;
      rgba[pixelIndex] = 24;
      rgba[pixelIndex + 1] = 24;
      rgba[pixelIndex + 2] = 24;
      rgba[pixelIndex + 3] = alpha;
    }
    const shadowBuffer = await sharp(rgba, {
      raw: {
        width: silhouette.info.width,
        height: silhouette.info.height,
        channels: 4,
      },
    })
      .blur(blur / 4)
      .png()
      .toBuffer();

    return {
      layer: {
        input: shadowBuffer,
        left: clamp(shadowLeft, 0, canvasWidth - silhouette.info.width),
        top: clamp(shadowTop, 0, canvasHeight - silhouette.info.height),
        blend: "multiply",
      },
      shadowBlur: blur,
      shadowBounds: {
        left: clamp(shadowLeft, 0, canvasWidth - silhouette.info.width),
        top: clamp(shadowTop, 0, canvasHeight - silhouette.info.height),
        width: silhouette.info.width,
        height: silhouette.info.height,
      },
      contactShadowApplied: true,
      shadowOpacity: opacity,
    };
  }

  const shadowWidth = baseShadowWidth;
  const shadowHeight = baseShadowHeight;
  const svg = `
    <svg width="${shadowWidth}" height="${shadowHeight}" viewBox="0 0 ${shadowWidth} ${shadowHeight}" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="${shadowWidth / 2}" cy="${shadowHeight / 2}" rx="${shadowWidth / 2.2}" ry="${shadowHeight / 2.8}" fill="rgba(30,30,30,${opacity})" />
    </svg>
  `;
  const shadowBuffer = await sharp(Buffer.from(svg))
    .blur(blur / 4)
    .png()
    .toBuffer();

  return {
    layer: {
      input: shadowBuffer,
      left: clamp(shadowLeft, 0, canvasWidth - shadowWidth),
      top: clamp(shadowTop, 0, canvasHeight - shadowHeight),
      blend: "multiply",
    },
    shadowBlur: blur,
    shadowBounds: {
      left: clamp(shadowLeft, 0, canvasWidth - shadowWidth),
      top: clamp(shadowTop, 0, canvasHeight - shadowHeight),
      width: shadowWidth,
      height: shadowHeight,
    },
    contactShadowApplied: true,
    shadowOpacity: opacity,
  };
}

module.exports = {
  createContactShadow,
};
