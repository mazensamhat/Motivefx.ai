import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

async function loadCommonJs(relativePath, mocks = {}) {
  const module = { exports: {} };
  const source = await readFile(new URL(relativePath, import.meta.url), 'utf8');

  vm.runInNewContext(source, {
    module,
    exports: module.exports,
    require: name => {
      if (Object.hasOwn(mocks, name)) return mocks[name];
      throw new Error(`Unexpected dependency ${name}`);
    },
  });

  return module.exports;
}

test('reader entitlements plugin strips APNs without dropping other entitlements', async () => {
  let entitlementMod;
  const plugin = await loadCommonJs('../mobile/plugins/withReaderEntitlements.js', {
    'expo/config-plugins': {
      withEntitlementsPlist(config, action) {
        entitlementMod = action;
        return config;
      },
      withPlugins(config) {
        return config;
      },
    },
  });

  plugin({});

  const mod = entitlementMod({
    modResults: {
      'aps-environment': 'development',
      'com.apple.developer.associated-domains': ['applinks:motivefx.ai'],
    },
  });

  assert.equal('aps-environment' in mod.modResults, false);
  assert.deepEqual(mod.modResults['com.apple.developer.associated-domains'], ['applinks:motivefx.ai']);
});

test('reader entitlements cleanup is registered before Expo notifications plugin', async () => {
  const registrations = [];
  const plugin = await loadCommonJs('../mobile/plugins/withReaderEntitlements.js', {
    'expo/config-plugins': {
      withEntitlementsPlist(config) {
        registrations.push('reader-entitlements-cleanup');
        return config;
      },
      withPlugins(config, plugins) {
        registrations.push(...plugins);
        return {
          ...config,
          plugins: [...(config.plugins ?? []), ...plugins],
        };
      },
    },
  });

  const result = plugin({ plugins: ['existing-plugin'] });

  assert.deepEqual(registrations, ['reader-entitlements-cleanup', 'expo-notifications']);
  assert.deepEqual(result.plugins, ['existing-plugin', 'expo-notifications']);
});

test('app config preserves existing plugins while wiring reader entitlement cleanup', async () => {
  const appConfig = await loadCommonJs('../mobile/app.config.js');

  const result = appConfig({
    config: {
      name: 'MotiveFX',
      plugins: ['existing-plugin'],
    },
  });

  assert.equal(result.name, 'MotiveFX');
  assert.deepEqual(Array.from(result.plugins), ['existing-plugin', './plugins/withReaderEntitlements']);
});
