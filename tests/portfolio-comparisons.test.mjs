import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const now=Date.now();
const row=(symbol,score,age,patch={})=>({symbol,motiveSignal:score,confidence:65,stance:'watch',evidenceJson:JSON.stringify([{market:'crypto'}]),signalEvidenceJson:'[]',evidenceCount:1,signalEvidenceCount:1,engineVersion:'V4',recordedAt:new Date(now-age*1000),...patch});
async function portfolio(rows,modules=['crypto']){
  let query;
  const api=await loadSiteModule('../apps/site/src/lib/terminal/intelligence-dashboard.ts',{
    '@motivefx/database':{prisma:{userPortfolio:{findMany:async()=>modules.map(module=>({module,holdingsJson:JSON.stringify([{symbol:'BTC',amount:1,shares:2}])}))},signalSnapshot:{findMany:async q=>{query=q;return rows;}},marketDnaSnapshot:{findMany:async()=>[]}}},
    '@/lib/terminal/bets':{listBets:async()=>[]},'@/lib/terminal/predictions':{listPredictions:async()=>[]},'@/lib/terminal/watchlist':{listWatchlist:async()=>[]},
  });
  const result=await api.buildPortfolioIntelligence('owner');
  assert.equal(query.take,120);assert.deepEqual(Array.from(query.where.symbol.in),['BTC']);
  return result;
}
test('holding signal enrichment stays within saved market and nearest older compatible model',async()=>{
  const stocks={evidenceJson:JSON.stringify([{market:'stocks'}])};
  const result=await portfolio([row('BTC',40,0,stocks),row(' btc ',72.4,0),row('BTC',10,1,{engineVersion:'V3'}),row('BTC',70,2),row('BTC',45,2,stocks),row('BTC',60,3)],['crypto','trades']);
  const byModule=Object.fromEntries(result.assets.map(asset=>[asset.module,asset]));
  assert.equal(byModule.crypto.motiveSignal,72.4);assert.equal(byModule.crypto.signalChange,2.4);
  assert.equal(byModule.trades.motiveSignal,40);assert.equal(byModule.trades.signalChange,-5);
  assert.equal(result.comparisonCoverage.comparableHoldings,2);
});
test('other-market observations cannot fill a missing holding signal',async()=>{
  const result=await portfolio([row('BTC',90,0,{evidenceJson:JSON.stringify([{market:'stocks'}])})]);
  assert.equal(result.assets[0].motiveSignal,null);assert.equal(result.assets[0].signalChange,null);
  assert.equal(result.assets[0].lastSignalAt,null);assert.equal(result.attention.length,0);
  assert.equal(result.comparisonCoverage.unavailableHoldings,1);
});
test('missing, simultaneous, incompatible and invalid comparisons stay unknown; zero stays zero',async()=>{
  for(const rows of [[row('BTC',70,0)],[row('BTC',70,0),row('BTC',60,0)],[row('BTC',70,0),row('BTC',60,1,{engineVersion:'V3'})],[row('BTC',70,0),row('BTC',NaN,1)]]){
    const result=await portfolio(rows);assert.equal(result.assets[0].signalChange,null);
    assert.equal(result.comparisonCoverage.unavailableHoldings,1);
  }
  const result=await portfolio([row('BTC',0,0),row('BTC',0,1)]);
  assert.equal(result.assets[0].motiveSignal,0);assert.equal(result.assets[0].signalChange,0);
  assert.match(result.comparisonCoverage.note,/not a fixed-period return/);
  const unsupported=await portfolio([row('BTC',90,0)],['unknown']);assert.equal(unsupported.assets[0].motiveSignal,null);
});
