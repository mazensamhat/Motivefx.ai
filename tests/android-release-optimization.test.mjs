import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import vm from 'node:vm';

async function harness(packageName='com.motivefx.app') {
  const hooks={};
  const mock=Object.fromEntries(['withAppBuildGradle','withGradleProperties','withProjectBuildGradle'].map(name=>[name,(config,action)=>{hooks[name]=action;return config;}]));
  const module={exports:{}};
  const source=await readFile(new URL('../mobile/plugins/withAndroidReleaseOptimization.js',import.meta.url),'utf8');
  vm.runInNewContext(source,{module,exports:module.exports,require:name=>{assert.equal(name,'expo/config-plugins');return mock;}});
  const config={android:{package:packageName}};
  assert.equal(module.exports(config),config);
  return hooks;
}

test('release flags are applied once and preserve unrelated Gradle properties',async()=>{
  const hooks=await harness();
  const mod={modResults:[{type:'property',key:'unrelated',value:'keep'},{type:'property',key:'android.enableMinifyInReleaseBuilds',value:'false'}]};
  hooks.withGradleProperties(mod);hooks.withGradleProperties(mod);
  const properties=JSON.parse(JSON.stringify(mod.modResults));
  assert.equal(properties.length,3);
  assert.equal(properties.find(p=>p.key==='unrelated').value,'keep');
  assert.equal(properties.find(p=>p.key==='android.enableMinifyInReleaseBuilds').value,'true');
  assert.equal(properties.find(p=>p.key==='android.enableShrinkResourcesInReleaseBuilds').value,'true');
});

test('AGP pin and optimizer rules are idempotent and retain the existing application script',async()=>{
  const hooks=await harness();
  const project={modResults:{language:'groovy',contents:"classpath('com.android.tools.build:gradle')"}};
  hooks.withProjectBuildGradle(project);const first=project.modResults.contents;
  hooks.withProjectBuildGradle(project);assert.equal(project.modResults.contents,first);
  assert.match(first,/gradle:8\.13\.2/);
  const app={modResults:{language:'groovy',contents:'// retain me\nproguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"'}};
  hooks.withAppBuildGradle(app);const optimized=app.modResults.contents;
  hooks.withAppBuildGradle(app);assert.equal(app.modResults.contents,optimized);
  assert.match(optimized,/retain me/);assert.match(optimized,/proguard-android-optimize\.txt/);
  assert.match(optimized,/purchases-store-amazon:9\.29\.0/);
  assert.equal((optimized.match(/optimization\.keepRules\.ignoreFrom/g)||[]).length,1);
});

test('unexpected Gradle declarations fail closed and other packages are unchanged',async()=>{
  const hooks=await harness();
  for(const mod of [{language:'kotlin',contents:''},{language:'groovy',contents:'// missing declaration'}]){
    assert.throws(()=>hooks.withProjectBuildGradle({modResults:{...mod}}),/declaration changed/);
    assert.throws(()=>hooks.withAppBuildGradle({modResults:{...mod}}),/unexpected|declaration changed/);
  }
  assert.deepEqual(Object.keys(await harness('example.other.app')),[]);
  const rules=await readFile(new URL('../mobile/r8-revenuecat-amazon-9.29.0.pro',import.meta.url),'utf8');
  assert.match(rules,/-keep class com\.amazon/);
  assert.doesNotMatch(rules,/^\s*-dontoptimize\b/m);
});
