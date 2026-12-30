import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const now=Date.now();
const row=(symbol,score,age,patch={})=>({symbol,motiveSignal:score,confidence:65,stance:'watch',evidenceJson:JSON.stringify([{market:'crypto'}]),signalEvidenceJson:'[]',evidenceCount:1,signalEvidenceCount:1,engineVersion:'V4',recordedAt:new Date(now-age*1000),...patch});
async function recap(rows){
  let query;
  const api=await loadSiteModule('../apps/site/src/lib/terminal/intelligence-dashboard.ts',{
    '@motivefx/database':{prisma:{signalSnapshot:{findMany:async q=>{query=q;return rows;}}}},
    '@/lib/terminal/bets':{listBets:async()=>[]},'@/lib/terminal/predictions':{listPredictions:async()=>[]},'@/lib/terminal/watchlist':{listWatchlist:async()=>[]},
  });
  const result=await api.buildMarketClose(null);
  assert.equal(query.take,1600);assert.equal(query.orderBy.recordedAt,'desc');
  assert.ok(query.where.recordedAt.gte instanceof Date);
  return result;
}
test('single, simultaneous, and incompatible snapshots have unknown movement',async()=>{
  for(const rows of [[row('BTC',70,0)],[row('BTC',70,0),row('BTC',60,0)],[row('BTC',70,0),row('BTC',60,1,{engineVersion:'V3'})],[row('BTC',70,0,{engineVersion:''}),row('BTC',60,1,{engineVersion:''})]]){
    const result=await recap(rows);
    assert.equal(result.carry[0].delta,null);assert.equal(result.carry[0].startSignal,null);
    assert.equal(result.strengthened.length,0);assert.equal(result.weakened.length,0);
    assert.equal(result.comparisonCoverage.unavailableSymbols,1);
  }
});
test('market identity and model version constrain recap comparisons',async()=>{
  const stocks={evidenceJson:JSON.stringify([{market:'stocks'}])};
  const result=await recap([row('BTC',72.4,0),row('BTC',40,0,stocks),row('BTC',70,2),row('BTC',45,2,stocks),row('BTC',10,4,{engineVersion:'V3'})]);
  assert.equal(result.strengthened[0].delta,2.4);assert.equal(result.strengthened[0].market,'crypto');
  assert.equal(result.weakened[0].delta,-5);assert.equal(result.weakened[0].market,'stocks');
  assert.equal(result.comparisonCoverage.comparableSymbols,2);
});
test('genuine zero remains distinct from invalid scores and absent data',async()=>{
  const result=await recap([row('BTC',0,0),row('BTC',0,1),row('ETH',NaN,0),row('ETH',50,1)]);
  assert.equal(result.carry.length,1);assert.equal(result.carry[0].currentSignal,0);assert.equal(result.carry[0].delta,0);
  assert.equal(result.comparisonCoverage.unchangedSymbols,1);assert.equal(result.comparisonCoverage.unavailableSymbols,1);
  assert.match(result.comparisonCoverage.note,/1,600.*36 hours.*12 per symbol\/market/);
  assert.match(result.summary,/sampled compatible comparisons/);
  const empty=await recap([]);assert.equal(empty.carry.length,0);assert.equal(empty.comparisonCoverage.sampledSnapshots,0);
});
