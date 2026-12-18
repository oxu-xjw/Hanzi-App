// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// TELL EXPO TO BUNDLE SQLITE DATABASE FILES AS ASSETS
config.resolver.assetExts.push('db');

module.exports = config;