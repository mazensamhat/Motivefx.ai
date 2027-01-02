import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const predictionReference=await loadSiteModule('../apps/site/src/lib/terminal/prediction-reference.ts');
function clock(){let at=100000,id=0;const timers=new Map();return {globals:{Date:class extends Date{static now(){return at;}},setTimeout:(fn,ms)=>{timers.set(++id,{fn,due:at+ms});return id;},clearTimeout:i=>timers.delete(i)},jump(ms){at+=ms;},advance(ms){at+=ms;for(const [i,t]of [...timers])if(t.due<=at){timers.delete(i);t.fn();}},timers};}
async function flush(){for(let i=0;i<30;i++)await Promise.resolve();}
async function setup(fetcher,telemetry=async()=>{}){
 const c=clock(),events=[],requests=[];
 const helper=await loadSiteModule('../apps/site/src/lib/terminal/feeds/provider-json.ts',{},'',{...c.globals,AbortController,fetch:async(url,init)=>{requests.push({url,init});return fetcher(url,init);}});
 const module=await loadSiteModule('../apps/site/src/lib/terminal/feeds/index.ts',{'./provider-json':helper,'../market-truth':{getDataMode:()=> 'PRODUCTION',allowsDemoFeeds:m=>m!=='PRODUCTION'},'../provider-switches':{isProviderEnabled:()=>true},'../prediction-reference':predictionReference,'../data-quality':{isOpenPrediction:()=>true},'../../ops/telemetry-envelope':{recordTelemetryDurable:async e=>{events.push(e);await telemetry(e);}},'../../../../../../packages/shared/src/insider-activity':{insiderActivity:()=>null}},'',{...c.globals,AbortController});
 return {c,helper,module,events,requests};
}
const good=()=>Response.json([{symbol:'btc',name:'Bitcoin',total_volume:12000000,current_price:95000,price_change_percentage_24h:1}]);
test('provider timeout cancels headers and ignores a later successful response',async()=>{
 let release;const f=await setup(()=>new Promise(r=>{release=r;}));const pending=f.helper.fetchProviderJson('https://qa.test',{next:{revalidate:120}},10);await flush();f.c.advance(10);assert.equal((await pending).status,'timeout');assert.equal(f.requests[0].init.signal.aborted,true);release(good());await flush();assert.equal(f.c.timers.size,0);
});
test('body consumption shares the same abort deadline and cannot report an early success',async()=>{
 let release;const f=await setup(()=>({ok:true,json:()=>new Promise(r=>{release=r;})}));const pending=f.helper.fetchProviderJson('https://qa.test',{},10);await flush();f.c.advance(10);const result=await pending;assert.equal(result.status,'timeout');assert.equal(result.stage,'body');assert.equal(f.requests[0].init.signal.aborted,true);release([]);await flush();assert.equal(f.c.timers.size,0);
});
test('a primary timeout uses the existing fallback once, with no late OK telemetry',async t=>{
 const old=process.env.COINSTATS_API_KEY;process.env.COINSTATS_API_KEY='qa-not-a-real-key';t.after(()=>{if(old===undefined)delete process.env.COINSTATS_API_KEY;else process.env.COINSTATS_API_KEY=old;});
 let release;const f=await setup(url=>url.includes('coingecko')?new Promise(r=>{release=r;}):Response.json({result:[{symbol:'ETH',volume:9000000,price:3000,priceChange1d:2}]}));
 const pending=f.module.fetchWhaleAlertsWithMeta('PRODUCTION');await flush();f.c.advance(2200);await flush();const result=await pending;assert.equal(result.provider,'coinstats');assert.equal(result.sourceType,'DERIVED');assert.equal(result.items[0].asset,'ETH');assert.equal(result.items[0].simulation,false);assert.equal(f.requests.length,2);assert.ok(f.requests[0].init.signal.aborted);assert.equal(f.requests[1].init.next.revalidate,120);assert.equal(f.events.length,2);assert.equal(f.events[0].status,'timeout');assert.equal(f.events[0].errorCode,'TIMEOUT');release(good());await flush();assert.equal(f.events.length,2);assert.equal(f.c.timers.size,0);assert.doesNotMatch(JSON.stringify(f.events),/qa-not-a-real-key|X-API-KEY|https:/);
});
test('the whole 2800ms consumer deadline aborts a fallback body and returns unknown, never demo',async t=>{
 const old=process.env.COINSTATS_API_KEY;process.env.COINSTATS_API_KEY='qa-not-a-real-key';t.after(()=>{if(old===undefined)delete process.env.COINSTATS_API_KEY;else process.env.COINSTATS_API_KEY=old;});
 let release;const f=await setup(url=>url.includes('coingecko')?new Promise(()=>{}):{ok:true,json:()=>new Promise(r=>{release=r;})});const pending=f.module.fetchWhaleAlertsWithMeta('PRODUCTION');await flush();f.c.advance(2200);await flush();f.c.advance(600);await flush();const result=await pending;assert.equal(result.status,'WHALE_FEED_UNAVAILABLE');assert.equal(result.sourceType,'NONE');assert.equal(result.items.length,0);assert.equal(f.requests.length,2);assert.ok(f.requests.every(r=>r.init.signal.aborted));assert.equal(f.events.filter(e=>e.provider==='coinstats').length,1);assert.equal(f.events.find(e=>e.provider==='coinstats').metadata.stage,'body');release([{symbol:'late',volume:10000000}]);await flush();assert.equal(f.events.length,2);assert.equal(f.c.timers.size,0);
});
test('successful complete JSON is derived volume, and malformed/HTTP failures never become live rows',async t=>{
 const old=process.env.COINSTATS_API_KEY;delete process.env.COINSTATS_API_KEY;t.after(()=>{if(old!==undefined)process.env.COINSTATS_API_KEY=old;});
 const f=await setup(good);const result=await f.module.fetchWhaleAlertsWithMeta('PRODUCTION');assert.equal(result.provider,'coingecko');assert.equal(result.items[0].sourceType,'DERIVED');assert.equal(f.events.length,1);assert.equal(f.events[0].status,'ok');assert.equal(f.events[0].metadata.stage,'body');assert.equal(f.c.timers.size,0);
 for(const response of [()=>Response.json(null),()=>new Response('private token payload',{status:429}),()=>new Response('not JSON')]){const h=await setup(response);const value=await h.module.fetchWhaleAlertsWithMeta('PRODUCTION');assert.equal(value.status,'WHALE_FEED_UNAVAILABLE');assert.equal(value.items.length,0);assert.equal(h.events.length,1);assert.equal(h.events[0].status,'error');assert.doesNotMatch(JSON.stringify(h.events),/private|payload|token/);}
});
test('market capitalization is not fabricated into fallback trading volume',async t=>{
 const old=process.env.COINSTATS_API_KEY;process.env.COINSTATS_API_KEY='qa';t.after(()=>{if(old===undefined)delete process.env.COINSTATS_API_KEY;else process.env.COINSTATS_API_KEY=old;});const f=await setup(url=>url.includes('coingecko')?Response.json([]):Response.json({result:[{symbol:'BTC',marketCap:99999999}]}));const result=await f.module.fetchWhaleAlertsWithMeta('PRODUCTION');assert.equal(result.status,'WHALE_FEED_UNAVAILABLE');assert.equal(result.items.length,0);
});
test('unavailable route retains explicit status/provenance and existing mode metadata',async()=>{
 const route=await loadSiteModule('../apps/site/src/app/api/crypto/whale-alerts/route.ts',{'@/lib/api':{json:Response.json},'@/lib/terminal/feeds':{fetchWhaleAlertsWithMeta:async()=>({items:[],status:'WHALE_FEED_UNAVAILABLE',sourceType:'NONE',updatedAt:'2027-01-01T00:00:00Z',error:'WHALE_FEED_UNAVAILABLE'})},'@/lib/terminal/market-truth':{resolveFeedDataMode:async()=> 'PRODUCTION',getDataMode:()=> 'PRODUCTION'}});const body=await(await route.GET(new Request('https://qa.test'))).json();assert.equal(body.meta.status,'WHALE_FEED_UNAVAILABLE');assert.equal(body.meta.dataMode,'PRODUCTION');assert.equal(body.meta.signalDataMode,'PRODUCTION');assert.equal(body.items.length,0);
});

test('late timer dispatch or synchronous parse overrun cannot turn an expired body into OK',async()=>{
 let f;f=await setup(()=>({ok:true,json:async()=>{f.c.jump(11);return [];}}));const result=await f.helper.fetchProviderJson('https://qa.test',{},10);assert.equal(result.status,'timeout');assert.equal(result.stage,'body');assert.equal(f.requests[0].init.signal.aborted,true);assert.equal(f.c.timers.size,0);
});

test('a slow telemetry store cannot extend consumer waiting or launch a fallback after expiry',async t=>{
 const old=process.env.COINSTATS_API_KEY;process.env.COINSTATS_API_KEY='qa';t.after(()=>{if(old===undefined)delete process.env.COINSTATS_API_KEY;else process.env.COINSTATS_API_KEY=old;});let finish;
 const f=await setup(good,()=>new Promise(r=>{finish=r;}));const pending=f.module.fetchWhaleAlertsWithMeta('PRODUCTION');await flush();f.c.advance(2800);const result=await pending;assert.equal(result.status,'WHALE_FEED_UNAVAILABLE');assert.equal(f.requests.length,1);finish();await flush();assert.equal(f.requests.length,1);assert.equal(f.c.timers.size,0);
});
test('already aborted and invalid budgets cannot send a provider request',async()=>{
 const f=await setup(()=>assert.fail('must not fetch'));const controller=new AbortController();controller.abort();for(const budget of [0,-1,NaN,Infinity])assert.equal((await f.helper.fetchProviderJson('https://qa.test',{},budget)).status,'timeout');assert.equal((await f.helper.fetchProviderJson('https://qa.test',{},100,controller.signal)).status,'timeout');assert.equal(f.requests.length,0);assert.equal(f.c.timers.size,0);
});

test('a rejection after wall-clock expiry is also classified and cancelled as deadline timeout',async()=>{
 for(const stage of ['request','body']){let f;f=await setup(async()=>{if(stage==='request'){f.c.jump(11);throw Error('delayed failure');}return {ok:true,json:async()=>{f.c.jump(11);throw Error('delayed parse failure');}};});const result=await f.helper.fetchProviderJson('https://qa.test',{},10);assert.equal(result.status,'timeout');assert.equal(result.stage,stage);assert.equal(f.requests[0].init.signal.aborted,true);assert.equal(f.c.timers.size,0);}
});
