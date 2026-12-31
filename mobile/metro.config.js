// Lets the app import the web app's plain logic from ../src/lib (scripture parsing, note text, formatting).
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, "../src/lib")];
// Offline Bibles (assets/bible/*.bible) ship as files and are read on demand, not bundled into the JS.
config.resolver.assetExts = [...config.resolver.assetExts, "bible"];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules")];
module.exports = config;
