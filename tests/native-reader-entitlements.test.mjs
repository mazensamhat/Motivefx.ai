import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

async function loadCommonJsModule(relative, mocks = {}) {
  const module = { exports: {} };
  const source = await readFile(new URL(relative, import.meta.url), 'utf8');
  vm.runInNewContext(source, {
    module,
    exports: module.exports,
    process,
    require: name => {
      if (name in mocks) return mocks[name];
      throw Error(`Unexpected dependency ${name}`);
    },
  });
  return module.exports;
}

test('Expo app config always routes notifications through the reader entitlement cleanup plugin', async t => {
  const applyConfig = await loadCommonJsModule('../mobile/app.config.js');
  const oldFlag = process.env.EXPO_PUBLIC_PUSH_ENABLED;
  t.after(() => {
    if (oldFlag === undefined) delete process.env.EXPO_PUBLIC_PUSH_ENABLED;
    else process.env.EXPO_PUBLIC_PUSH_ENABLED = oldFlag;
  });

  for (const enabled of ['false', 'true']) {
    process.env.EXPO_PUBLIC_PUSH_ENABLED = enabled;
    const config = applyConfig({ config: { plugins: ['expo-status-bar'] } });
    const plugins = Array.from(config.plugins);
    assert.deepEqual(plugins, ['expo-status-bar', './plugins/withReaderEntitlements']);
    assert.equal(plugins.includes('expo-notifications'), false);
  }
});

test('reader entitlement plugin strips APNs after notification mods have produced final entitlements', async () => {
  const calls = [];
  const expoConfigPlugins = {
    withEntitlementsPlist(config, action) {
      calls.push('withEntitlementsPlist');
      const mod = {
        modResults: {
          'aps-environment': 'production',
          'com.apple.developer.associated-domains': ['applinks:motivefx.ai'],
        },
      };
      action(mod);
      config.entitlements = mod.modResults;
      return config;
    },
    withPlugins(config, plugins) {
      calls.push(['withPlugins', plugins]);
      config.plugins = [...(config.plugins ?? []), ...plugins];
      return config;
    },
  };

  const withReaderEntitlements = await loadCommonJsModule('../mobile/plugins/withReaderEntitlements.js', {
    'expo/config-plugins': expoConfigPlugins,
  });

  const config = withReaderEntitlements({ plugins: [] });
  assert.equal(calls[0], 'withEntitlementsPlist');
  assert.deepEqual([calls[1][0], Array.from(calls[1][1])], ['withPlugins', ['expo-notifications']]);
  assert.deepEqual(Array.from(config.plugins), ['expo-notifications']);
  assert.equal(Object.hasOwn(config.entitlements, 'aps-environment'), false);
  assert.deepEqual(config.entitlements['com.apple.developer.associated-domains'], ['applinks:motivefx.ai']);
});
