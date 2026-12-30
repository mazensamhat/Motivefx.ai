import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadSiteModule } from './load-site-module.mjs';

const secret='fixture-only-secret';
const load=(fetch,key=secret)=>loadSiteModule('../apps/site/src/lib/ops/odds-access.ts',{},'',{fetch,AbortController,TextDecoder,process:{env:{THE_ODDS_API_KEY:key}}});
test('missing configuration makes no provider request and no fabricated quota',async()=>{
  const m=await load(()=>assert.fail('unexpected fetch'),''); const r=await m.checkOddsAccess();
  assert.equal(r.status,'not_configured'); assert.equal(r.creditsRemaining,null);
});
test('fixed zero-quota endpoint uses private header, shares concurrent requests, retains real zero',async()=>{
  let calls=0;
  const m=await load(async(url,options)=>{calls++;assert.equal(url,'https://api.the-odds-api.com/v4/sports/?all=true');assert.equal(options.headers['x-api-key'],secret);assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');return Response.json([{key:'americanfootball_nfl'}],{headers:{'x-requests-remaining':'0','x-requests-used':'42','x-requests-last':'0'}});});
  const [r,s]=await Promise.all([m.checkOddsAccess(),m.checkOddsAccess()]);await m.checkOddsAccess();
  assert.equal(calls,1);assert.equal(r.status,'authorized');assert.equal(r.nflListed,true);assert.equal(r.creditsRemaining,0);assert.equal(r.lastRequestCredits,0);assert.equal(s.checkedAt,r.checkedAt);assert.ok(!JSON.stringify(r).includes(secret));
});
for(const [status,code,want] of [[401,'INVALID_KEY','unauthorized'],[403,'DEACTIVATED_KEY','unauthorized'],[401,'OUT_OF_USAGE_CREDITS','quota_exhausted'],[429,'unexpected-private-message','unknown']])test(`HTTP ${status} ${code} is safely classified`,async()=>{
  const m=await load(async()=>Response.json({error_code:code,message:secret},{status})); const r=await m.checkOddsAccess();assert.equal(r.status,want);assert.equal(r.providerCode,code==='unexpected-private-message'?null:code);assert.ok(!JSON.stringify(r).includes(secret));
});
for(const body of ['bad json','[null]','{}'])test(`malformed success remains unknown: ${body}`,async()=>{const m=await load(async()=>new Response(body));assert.equal((await m.checkOddsAccess()).status,'unknown');});
test('oversized streaming response stops at the bound',async()=>{let cancelled=false;const stream=new ReadableStream({pull(c){c.enqueue(new Uint8Array(262145));},cancel(){cancelled=true;}});const m=await load(async()=>new Response(stream));assert.equal((await m.checkOddsAccess()).status,'unknown');assert.equal(cancelled,true);});
test('network errors do not expose secrets or imply invalid credentials',async()=>{const m=await load(async()=>{throw Error(secret);});const r=await m.checkOddsAccess();assert.equal(r.status,'unknown');assert.equal(r.httpStatus,null);assert.ok(!JSON.stringify(r).includes(secret));});
test('aborted requests use the bounded deadline',async()=>{const m=await loadSiteModule('../apps/site/src/lib/ops/odds-access.ts',{},'',{AbortController,TextDecoder,process:{env:{THE_ODDS_API_KEY:secret}},setTimeout:(callback,ms)=>{assert.equal(ms,5000);queueMicrotask(callback);return 1;},clearTimeout:()=>{},fetch:async(_url,{signal})=>new Promise((_,reject)=>{signal.addEventListener('abort',()=>reject(Error(secret)));})});assert.equal((await m.checkOddsAccess()).status,'unknown');});
test('route rejects unauthenticated and cross-origin requests before provider access',async()=>{
  let calls=0;let allowed=false;
  const route=await loadSiteModule('../apps/site/src/app/api/admin/providers/odds-access/route.ts',{'@/lib/admin':{requireAdminCapability:async(cap)=>{assert.equal(cap,'view_providers');return allowed?{ok:true}:{ok:false,error:'Unauthorized',status:401};}},'@/lib/ops/odds-access':{checkOddsAccess:async()=>{calls++;return {status:'authorized'};}}},'',{Response});
  assert.equal((await route.POST(new Request('https://fx.test/api/admin/providers/odds-access',{method:'POST',headers:{origin:'https://fx.test'}}))).status,401);allowed=true;
  for(const origin of ['https://evil.test',''])assert.equal((await route.POST(new Request('https://fx.test/api/admin/providers/odds-access',{method:'POST',headers:{origin}}))).status,403);
  assert.equal(calls,0);const response=await route.POST(new Request('https://fx.test/api/admin/providers/odds-access',{method:'POST',headers:{origin:'https://fx.test'}}));assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal(calls,1);
});
