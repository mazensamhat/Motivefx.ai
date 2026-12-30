/** iOS is a reader without APNs. Android delivery remains explicitly gated at runtime. */
module.exports = ({ config }) => ({
  ...config,
  plugins: [...(config.plugins ?? []), './plugins/withReaderEntitlements', './plugins/withAndroidReleaseOptimization'],
});
