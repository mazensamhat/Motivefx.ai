const withAndroidFirebaseConfig = require('./plugins/withAndroidFirebaseConfig');
const { withAppBuildGradle, withGradleProperties, withProjectBuildGradle } = require('expo/config-plugins');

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

  config = withProjectBuildGradle(config, (mod) => {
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
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') {
      throw new Error('MotiveFX Android: unexpected app build script format.');
    }
    const preset = /getDefaultProguardFile\((['"])proguard-android(?:-optimize)?\.txt\1\)/g;
    if ([...mod.modResults.contents.matchAll(preset)].length !== 1) {
      throw new Error('MotiveFX Android: Expo ProGuard default declaration changed.');
    }
    const marker = '// MotiveFX RevenueCat Amazon consumer-rule override';
    mod.modResults.contents = mod.modResults.contents.replace(
      preset, 'getDefaultProguardFile("proguard-android-optimize.txt")'
    );
    if (!mod.modResults.contents.includes(marker)) {
      mod.modResults.contents += `
${marker}
android.buildTypes.release {
  // RevenueCat issue #3496: this release's Amazon rules disable optimization
  // for the whole app. Retain its other rules in the Mobile-owned rule file.
  optimization.keepRules.ignoreFrom("com.revenuecat.purchases:purchases-store-amazon:9.29.0")
  proguardFile(file("../../r8-revenuecat-amazon-9.29.0.pro"))
}
`;
    }
    return mod;
  });
}

// Keep Android release settings in Expo config so a clean EAS prebuild applies them.
// Push native capabilities remain available only in explicitly enabled builds.
module.exports = ({ config }) => withAndroidReleaseOptimization(withAndroidFirebaseConfig({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    './plugins/withReaderEntitlements',
  ],
}));
