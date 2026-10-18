const appJson = require("./app.json");

module.exports = () => {
  const proxyUrl = process.env.EXPO_PUBLIC_YIMMA_GENERATION_PROXY_URL || "";

  return {
    ...appJson,
    expo: {
      ...appJson.expo,
      extra: {
        ...(appJson.expo?.extra || {}),
        yimmaGenerationProxyUrl: proxyUrl,
      },
    },
  };
};
