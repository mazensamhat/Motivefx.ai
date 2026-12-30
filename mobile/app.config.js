/** iOS is a reader without APNs. Android delivery remains explicitly gated at runtime. */
module.exports = ({ config }) => {
  const { newArchEnabled: _obsoleteArchitectureOption, splash: legacySplash, ...sdkConfig } = config;
  const existingPlugins = config.plugins ?? [];
  const hasSplashPlugin = existingPlugins.some((plugin) =>
    (Array.isArray(plugin) ? plugin[0] : plugin) === 'expo-splash-screen'
  );
  return {
    ...sdkConfig,
    plugins: [
      ...existingPlugins,
      ...(legacySplash && !hasSplashPlugin ? [['expo-splash-screen', legacySplash]] : []),
      ['expo-build-properties', { ios: { enableSceneSupport: true } }],
      './plugins/withReaderEntitlements',
      './plugins/withAndroidReleaseOptimization',
    ],
  };
};
