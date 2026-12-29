import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const now=Date.now();
const row=(symbol,score,age,patch={})=>({symbol,motiveSignal:score,confidence:65,stance:'watch',evidenceJson:JSON.stringify([{market:'crypto'}]),signalEvidenceJson:'[]',evidenceCount:1,signalEvidenceCount:1,engineVersion:'V4',recordedAt:new Date(now-age*1000),...patch});
async function summarize(rows){
  let query;
  const api=await loadSiteModule('../apps/site/src/lib/terminal/intelligence-dashboard.ts',{
    '@motivefx/database':{prisma:{signalSnapshot:{findMany:async q=>{query=q;return rows;}},intelAlert:{findMany:async()=>[]}}},
    '@/lib/terminal/bets':{listBets:async()=>[]},'@/lib/terminal/predictions':{listPredictions:async()=>[]},'@/lib/terminal/watchlist':{listWatchlist:async()=>[]},
  });
  const result=await api.buildSinceAway('owner',new Date(now-86400000).toISOString());
  assert.equal(query.take,500);assert.equal(query.orderBy.recordedAt,'desc');
  return result;
}

test('repeated unchanged snapshots do not become notable changes',async()=>{
  const result=await summarize([row('BTC',70,0),row('BTC',70,1),row('BTC',70,2)]);
  assert.equal(result.changes.length,0);assert.equal(result.comparisonCoverage.unchangedSymbols,1);
  assert.equal(result.comparisonCoverage.comparableSymbols,1);
  assert.match(result.summary,/sampled comparisons/);assert.match(result.comparisonCoverage.note,/latest 500.*12 per symbol\/market/);
});

test('a single observation or duplicate timestamp leaves comparison unknown, never zero',async()=>{
  for(const rows of [[row('BTC',70,0)],[row('BTC',70,0),row('BTC',60,0)]]){
    const result=await summarize(rows);
    assert.equal(result.changes.length,0);assert.equal(result.comparisonCoverage.unavailableSymbols,1);
    assert.equal(result.comparisonCoverage.comparableSymbols,0);
  }
});

test('real score and model-view changes remain distinguishable while cosmetic view edits are omitted',async()=>{
  const result=await summarize([row('NVDA',72.4,0),row('BTC',67,0,{stance:'would_avoid'}),row('ETH',60,0,{stance:' WATCH '}),row('NVDA',70,2),row('BTC',67,2,{stance:'would_hold'}),row('ETH',60,2)]);
  assert.equal(result.changes.length,2);
  assert.equal(result.changes[0].delta,2.4);assert.equal(result.changes[0].changeKind,'score_change');
  assert.equal(result.changes[1].delta,0);assert.equal(result.changes[1].changeKind,'model_view_change');
  assert.equal(result.comparisonCoverage.unchangedSymbols,1);
});

test('incompatible model versions and invalid scores cannot manufacture movement',async()=>{
  for(const rows of [[row('BTC',90,0),row('BTC',40,1,{engineVersion:'V3'})],[row('BTC',NaN,0),row('BTC',50,1)],[row('BTC',60,0,{engineVersion:''}),row('BTC',50,1,{engineVersion:''})]]){
    const result=await summarize(rows);
    assert.equal(result.changes.length,0);assert.equal(result.comparisonCoverage.unavailableSymbols,1);
  }
  const result=await summarize([row('BTC',90,0),row('BTC',88,1),row('BTC',40,2,{engineVersion:'V3'})]);
  assert.equal(result.changes[0].delta,2);
});

test('identical symbol names in different markets retain separate comparisons',async()=>{
  const stocks={evidenceJson:JSON.stringify([{market:'stocks'}])};
  const result=await summarize([row('BTC',70,0),row('BTC',40,0,stocks),row('BTC',69,2),row('BTC',45,2,stocks)]);
  assert.equal(result.changes.length,2);
  const byMarket=Object.fromEntries(result.changes.map(change=>[change.market,change.delta]));
  assert.equal(byMarket.crypto,1);assert.equal(byMarket.stocks,-5);
});
