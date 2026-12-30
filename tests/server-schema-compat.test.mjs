import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {loadSiteModule,siteRequire} from './load-site-module.mjs';
const zod=siteRequire('zod');
const cases=[
  ['auth/register','schema',{email:'fixture@example.invalid',password:'fixture-pass',acceptTerms:true,acceptPrivacy:true},{email:'fixture@example.invalid',password:'fixture-pass',acceptTerms:false,acceptPrivacy:true}],
  ['auth/change-password','schema',{currentPassword:'fixture-pass',newPassword:'fixture-new-pass'},{currentPassword:'fixture-pass',newPassword:'short'}],
  ['auth/delete-account','schema',{password:'fixture-pass',confirmation:'DELETE'},{password:'fixture-pass',confirmation:'KEEP'}],
  ['subscription/checkout','bodySchema',{tier:'pro',email:'fixture@example.invalid'},{tier:'invalid',email:'fixture@example.invalid'}],
];
for(const [path,name,valid,invalid] of cases){
  test(`${path} validates with installed Zod and rejects invalid input before any side effects`,async()=>{
    const relative=`../apps/site/src/app/api/${path}/route.ts`;
    const source=await readFile(new URL(relative,import.meta.url),'utf8');
    const unexpected=()=>{throw Error('Unexpected side effect in validation fixture');};
    const mocks={};
    for(const match of source.matchAll(/from\s+["']([^"']+)["']/g))mocks[match[1]]=new Proxy({}, {get:()=>unexpected});
    mocks.zod=zod;
    mocks['@/lib/api']={badRequest:message=>({status:400,message}),serverError:unexpected};
    mocks['@/lib/session']={getSession:async()=>({id:'fixture'})};
    mocks['@/lib/ops/impersonation']={getActiveImpersonation:async()=>null};
    const route=await loadSiteModule(relative,mocks,`\nmodule.exports.fixtureSchema=${name};`);
    assert.equal(route.fixtureSchema.safeParse(valid).success,true);
    assert.equal(route.fixtureSchema.safeParse(invalid).success,false);
    const response=await route.POST(new Request('https://fixture.invalid/api',{method:'POST',body:JSON.stringify(invalid)}));
    assert.equal(response.status,400);assert.equal(typeof response.message,'string');
    if(path==='auth/register'){
      assert.equal(response.message,'You must accept the terms.');
      assert.equal(route.fixtureSchema.safeParse({...valid,acceptPrivacy:false}).error.issues[0].message,'You must accept the privacy policy.');
    }
    if(path==='subscription/checkout')assert.deepEqual(route.fixtureSchema.parse(valid).selectedMarkets,[]);
  });
}
