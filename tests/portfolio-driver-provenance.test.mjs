import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const time=new Date('2026-12-29T10:00:00Z');
const signal=(symbol,market,evidence)=>({symbol,motiveSignal:70,confidence:null,stance:'watch',evidenceJson:JSON.stringify([{market}]),signalEvidenceJson:JSON.stringify(evidence),evidenceCount:1,signalEvidenceCount:evidence.length,engineVersion:'V4',recordedAt:time});
async function build(rows,holdings=[{module:'crypto',symbols:['BTC','ETH']}]){
  let legacyReads=0;
  const api=await loadSiteModule('../apps/site/src/lib/terminal/intelligence-dashboard.ts',{
    '@motivefx/database':{prisma:{userPortfolio:{findMany:async()=>holdings.map(h=>({module:h.module,holdingsJson:JSON.stringify(h.symbols.map(symbol=>({symbol,amount:1})))}))},signalSnapshot:{findMany:async()=>rows},marketDnaSnapshot:{findMany:async()=>{legacyReads++;return [{asset:'BTC',primaryDriversJson:'["Invented historical driver"]'}];}}}},
    '@/lib/terminal/bets':{listBets:async()=>[]},'@/lib/terminal/predictions':{listPredictions:async()=>[]},'@/lib/terminal/watchlist':{listWatchlist:async()=>[]},
  });
  const result=await api.buildPortfolioIntelligence('owner');assert.equal(legacyReads,0);return result;
}
test('shared groups cite market-matched snapshot times and providers without repeated-record inflation',async()=>{
  const result=await build([signal('BTC','crypto',[{group:'market_momentum',provider:'Feed A'},{group:'MARKET MOMENTUM',provider:'Feed B'},{group:'market_momentum',provider:'Feed A'}]),signal('ETH','crypto',[{group:'market_momentum',provider:'Feed C'}])]);
  const group=result.commonDrivers[0];assert.equal(group.driver,'market momentum');assert.equal(group.count,2);
  assert.equal(group.observations.length,2);assert.deepEqual(Array.from(group.observations[0].providers),['Feed A','Feed B']);
  assert.equal(group.observations[0].observedAt,time.toISOString());assert.equal(group.observations[0].market,'crypto');
  assert.match(result.driverNote,/not measured correlation/);
});
test('wrong-market, malformed, unshared and missing groups cannot establish shared drivers',async()=>{
  for(const rows of [[],[signal('BTC','crypto',[{group:'liquidity'}])],[signal('BTC','stocks',[{group:'liquidity'}]),signal('ETH','crypto',[{group:'liquidity'}])],[signal('BTC','crypto',[{group:{bad:true}}]),signal('ETH','crypto',[{group:'liquidity'}])]]){
    assert.equal((await build(rows)).commonDrivers.length,0);
  }
  const duplicated=await build([signal('BTC','crypto',[{group:'liquidity'}])],[{module:'crypto',symbols:['BTC','BTC']}]);assert.equal(duplicated.commonDrivers.length,0);
});
test('missing providers stay absent and group/source display is bounded',async()=>{
  const symbols=Array.from({length:10},(_,i)=>`ASSET${i}`);
  const rows=symbols.map(symbol=>signal(symbol,'crypto',Array.from({length:10},(_,i)=>({group:`group${i}`}))));
  const result=await build(rows,[{module:'crypto',symbols}]);assert.equal(result.commonDrivers.length,8);
  assert.equal(result.commonDrivers[0].count,10);assert.equal(result.commonDrivers[0].observations.length,8);
  assert.equal(result.commonDrivers[0].observations[0].providers.length,0);
});
