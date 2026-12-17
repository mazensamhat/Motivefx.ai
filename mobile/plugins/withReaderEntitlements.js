const {withPlugins, withEntitlementsPlist} = require('expo/config-plugins');

// Expo runs entitlement mods in reverse registration order. Register cleanup
// before the installed notifications plugin so cleanup sees its final output.
module.exports = config => {
  config = withEntitlementsPlist(config, mod => {
    // iOS is a free reader; nativePushEnabled() supports Android only.
    delete mod.modResults['aps-environment'];
    return mod;
  });
  return withPlugins(config, ['expo-notifications']);
};
