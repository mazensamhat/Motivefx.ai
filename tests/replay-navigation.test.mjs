import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
test('/app reuses the query-preserving terminal entry',async()=>{
 let target;
 const terminal=await loadSiteModule('../apps/site/src/app/terminal/page.tsx',{'next/navigation':{redirect:value=>{target=value;}}});
 const app=await loadSiteModule('../apps/site/src/app/app/page.tsx',{'../terminal/page':terminal});
 await app.default({searchParams:Promise.resolve({replay:'history',replay_before:'first',replay_after:'second',replay_symbol:'A & B',extra:['one','two']})});
 const url=new URL(target,'https://example.test');assert.equal(url.pathname,'/terminal/index.html');assert.equal(url.searchParams.get('replay_before'),'first');assert.equal(url.searchParams.get('replay_after'),'second');assert.equal(url.searchParams.get('replay_symbol'),'A & B');assert.deepEqual(url.searchParams.getAll('extra'),['one','two']);
 await app.default({searchParams:Promise.resolve({})});assert.equal(target,'/terminal/index.html');
});
