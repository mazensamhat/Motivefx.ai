/** iOS is a reader without APNs. Android delivery remains explicitly gated at runtime. */
module.exports = ({ config }) => ({
  ...config,
  newArchEnabled: true,
  plugins: [
    ...(config.plugins ?? []),
    ['expo-build-properties', { ios: { enableSceneSupport: true } }],
    './plugins/withReaderEntitlements',
    './plugins/withAndroidReleaseOptimization',
  ],
});
