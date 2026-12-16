const { withGradleProperties, withProjectBuildGradle } = require('expo/config-plugins');

const agpVersion = '8.13.2';
const flags = {
  'android.enableMinifyInReleaseBuilds': 'true',
  'android.enableShrinkResourcesInReleaseBuilds': 'true',
};

function withAndroidReleaseOptimization(config) {
  if (config.android?.package !== 'com.motivefx.app') return config;

  config = withGradleProperties(config, (mod) => {
    mod.modResults = mod.modResults.filter(
      (entry) => entry.type !== 'property' || !Object.hasOwn(flags, entry.key)
    );
    for (const [key, value] of Object.entries(flags)) {
      mod.modResults.push({ type: 'property', key, value });
    }
    return mod;
  });

  return withProjectBuildGradle(config, (mod) => {
    const original = /classpath\(['"]com\.android\.tools\.build:gradle(?::8\.13\.2)?['"]\)/g;
    if (mod.modResults.language !== 'groovy' ||
        [...mod.modResults.contents.matchAll(original)].length !== 1) {
      throw new Error('MotiveFX Android: Expo AGP declaration changed; review the R8 pin.');
    }
    mod.modResults.contents = mod.modResults.contents.replace(
      original, `classpath('com.android.tools.build:gradle:${agpVersion}')`
    );
    return mod;
  });
}

// Keep Android release settings in Expo config so a clean EAS prebuild applies them.
// Push native capabilities remain available only in explicitly enabled builds.
module.exports = ({ config }) => withAndroidReleaseOptimization({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    ...(process.env.EXPO_PUBLIC_PUSH_ENABLED === 'true' ? ['expo-notifications'] : []),
  ],
});
