import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const now=Date.now();
const row=(symbol,score,age,patch={})=>({symbol,motiveSignal:score,confidence:65,stance:'watch',evidenceJson:JSON.stringify([{market:'crypto'}]),signalEvidenceJson:'[]',evidenceCount:1,signalEvidenceCount:1,engineVersion:'V4',recordedAt:new Date(now-age*1000),...patch});
async function scan(rows){
  let query;
  const api=await loadSiteModule('../apps/site/src/lib/terminal/intelligence-dashboard.ts',{
    '@motivefx/database':{prisma:{signalSnapshot:{findMany:async q=>{query=q;return rows;}}}},
    '@/lib/terminal/bets':{listBets:async()=>[]},'@/lib/terminal/predictions':{listPredictions:async()=>[]},'@/lib/terminal/watchlist':{listWatchlist:async()=>[]},
  });
  const result=await api.buildDiscovery(null);
  assert.equal(query.take,900);assert.equal(query.orderBy.recordedAt,'desc');
  return result;
}
test('scanner separates market identities and uses nearest older compatible model observation',async()=>{
  const stocks={evidenceJson:JSON.stringify([{market:'stocks'}])};
  const result=await scan([row('BTC',72.4,0),row('BTC',40,0,stocks),row('BTC',20,1,{engineVersion:'V3'}),row('BTC',70,2),row('BTC',45,2,stocks),row('BTC',60,3)]);
  const byMarket=Object.fromEntries(result.items.map(item=>[item.market,item]));
  assert.equal(result.items.length,2);assert.equal(byMarket.crypto.delta,2.4);assert.equal(byMarket.stocks.delta,-5);
  assert.equal(result.comparisonCoverage.comparableSymbols,2);
});
test('single, simultaneous and incompatible observations leave scanner movement unknown',async()=>{
  for(const rows of [[row('BTC',70,0)],[row('BTC',70,0),row('BTC',60,0)],[row('BTC',70,0),row('BTC',60,1,{engineVersion:'V3'})],[row('BTC',70,0,{engineVersion:''}),row('BTC',60,1,{engineVersion:''})],[row('BTC',70,0),row('BTC',NaN,1)]]){
    const result=await scan(rows);
    assert.equal(result.items[0].delta,null);assert.equal(result.comparisonCoverage.unavailableSymbols,1);
  }
});
test('zero is preserved, invalid current scores are excluded and empty coverage is explicit',async()=>{
  const result=await scan([row('BTC',0,0),row('BTC',0,1),row('ETH',NaN,0),row('ETH',50,1)]);
  assert.equal(result.items.length,1);assert.equal(result.items[0].motiveSignal,0);assert.equal(result.items[0].delta,0);
  assert.match(result.comparisonCoverage.note,/900.*12 per symbol\/market/);assert.match(result.comparisonCoverage.note,/not a fixed-period return/);
  const empty=await scan([]);assert.equal(empty.items.length,0);assert.equal(empty.comparisonCoverage.sampledSnapshots,0);
});
