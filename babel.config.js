// babel.config.js
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ["babel-preset-expo"],
    plugins: [
      ["module-resolver", {
        root: ["."],
        alias: {
          "@": ".",                // <= add this line
          "@data": "./data",
          "@domain": "./domain",
          "@ai": "./ai",
          "@ui": "./components/ui",
          "@components": "./components",
        },
        extensions: [".ts", ".tsx", ".js", ".jsx", ".json"]
      }],
      "react-native-worklets/plugin",
    ],
  };
};
