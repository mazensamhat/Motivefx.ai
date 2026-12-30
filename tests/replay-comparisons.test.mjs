import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadSiteModule} from './load-site-module.mjs';
const now=Date.now();
const row=(symbol,score,age,patch={})=>({symbol,motiveSignal:score,confidence:70,stance:'watch',engineVersion:'MOTIVE_SIGNAL_V4_4_SOURCE_QUALITY',recordedAt:new Date(now-age*1000),evidenceJson:JSON.stringify([{market:'crypto'}]),signalEvidenceJson:'[]',outcomes:[],...patch});
async function replay(rows){
  const policy=await loadSiteModule('../apps/site/src/lib/ops/outcome-policy.ts');
  const validation=await loadSiteModule('../apps/site/src/lib/ops/outcome-validation.ts');
  const route=await loadSiteModule('../apps/site/src/app/api/intel/track-record/route.ts',{
    '@motivefx/database':{prisma:{signalSnapshot:{count:async()=>rows.length,findMany:async query=>{assert.equal(query.take,300);return rows;}},signalOutcome:{count:async()=>0,findMany:async query=>{assert.equal(query.take,5000);return [];}}}},
    '@/lib/api':{json:value=>value},'@/lib/terminal/access':{requireFeature(){}},'@/lib/ops/outcome-validation':validation,
    '@/lib/terminal/auth':{requireTerminalSession:async()=>({ok:true,session:{user:{id:'owner'}}}),accessErrorResponse:error=>{throw error;}},
    '@/lib/terminal/ios-reader':{entitlementsPlanForUser:async()=>({})},'@/lib/ops/outcome-policy':policy,
  });
  return route.GET();
}
test('replay separates same-named markets and uses nearest strictly older compatible model',async()=>{
  const stocks={evidenceJson:JSON.stringify([{market:'stocks'}])};
  const result=await replay([row('BTC',72.4,0),row('BTC',40,0,stocks),row('BTC',10,1,{engineVersion:'V3'}),row('BTC',70,2),row('BTC',45,2,stocks),row('BTC',60,3)]);
  const byMarket=Object.fromEntries(result.replay.map(item=>[item.market,item]));
  assert.equal(result.replay.length,2);assert.equal(byMarket.crypto.delta,2.4);assert.equal(byMarket.crypto.previousSignal,70);assert.equal(byMarket.stocks.delta,-5);
  assert.equal(byMarket.crypto.history.length,4);assert.equal(result.score,null);assert.equal(result.calibration.evaluated,0);
});
test('absent, simultaneous, incompatible and unknown-market comparisons stay unknown',async()=>{
  for(const rows of [[row('BTC',70,0)],[row('BTC',70,0),row('BTC',60,0)],[row('BTC',70,0),row('BTC',60,1,{engineVersion:'V3'})],[row('BTC',70,0,{evidenceJson:'[]'}),row('BTC',60,1,{evidenceJson:'[]'})]]){
    const result=await replay(rows);assert.equal(result.replay[0].delta,null);assert.equal(result.replay[0].previousSignal,null);
  }
});
test('invalid scores/confidence remain unknown while zero and historical timeline survive',async()=>{
  const result=await replay([row('BTC',0,0),row('BTC',0,1),row('ETH',NaN,0,{confidence:150}),row('ETH',50,1)]);
  const bySymbol=Object.fromEntries(result.replay.map(item=>[item.symbol,item]));
  assert.equal(bySymbol.BTC.currentSignal,0);assert.equal(bySymbol.BTC.delta,0);
  assert.equal(bySymbol.ETH.currentSignal,null);assert.equal(bySymbol.ETH.confidence,null);assert.equal(bySymbol.ETH.history[0].motiveSignal,null);
  assert.match(result.replayCoverage.note,/300.*eight.*18.*12/);assert.match(result.replayCoverage.note,/not a fixed-period return/);
});
