/** iOS is a reader without APNs. Android delivery remains explicitly gated at runtime. */
module.exports = ({ config }) => {
  const { newArchEnabled: _obsoleteArchitectureOption, ...sdkConfig } = config;
  return {
    ...sdkConfig,
    plugins: [
      ...(config.plugins ?? []),
      ['expo-build-properties', { ios: { enableSceneSupport: true } }],
      './plugins/withReaderEntitlements',
      './plugins/withAndroidReleaseOptimization',
    ],
  };
};
