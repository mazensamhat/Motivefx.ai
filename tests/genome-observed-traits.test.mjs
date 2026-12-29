import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const missions=await loadSiteModule('../packages/shared/src/research-missions.ts');
const priority=await loadSiteModule('../packages/shared/src/research-priority.ts',{'./research-missions':missions});
const genome=await loadSiteModule('../apps/site/src/lib/terminal/engines/market-genome.ts',{'../../../../../../packages/shared/src/research-priority':priority});
const values=record=>Object.fromEntries(record.traits.filter(t=>t.key!=='factor').map(t=>[t.key,t.value]));

test('an absent observation cannot become a stock genome with neutral defaults',()=>{
  const empty=genome.buildMarketGenome({symbol:'QA'});
  assert.equal(empty.module,'unknown');assert.equal(empty.provider,'Source not provided');assert.equal(empty.observedAt,null);
  for(const value of Object.values(values(empty)))assert.equal(value,'Unavailable');
  assert.equal(empty.relatedNodes.length,0);assert.equal(empty.relatedThemes.length,0);
  assert.equal(genome.genomeForSymbol([],'NVDA'),null);
});

test('reported traits and original source time are preserved independently of preparation time',()=>{
  const input={symbol:'BTC',module:'crypto',confidence:0,stance:'watch',riskLevel:'high',expectedMove:'Reported activity',signals:['Trading volume','Trading volume'],dataQuality:{provider:'Market activity feed',observedAt:'2026-12-15T12:00:00Z',kind:'derived'}};
  const before=JSON.stringify(input),result=genome.buildMarketGenome(input);
  assert.equal(values(result).signal_strength,0);assert.equal(values(result).risk,'high');
  assert.equal(values(result).stance,'watch');assert.equal(values(result).reported_context,'Reported activity');
  assert.equal(result.observedAt,'2026-12-15T12:00:00.000Z');assert.equal(result.provider,'Market activity feed');
  assert.match(result.coverageNote,/Derived proxy.*Independent verification/);
  assert.equal(result.relatedThemes.join(','),'Trading volume');assert.equal(result.relatedNodes.length,0);
  assert.doesNotMatch(JSON.stringify(result),/On-chain transfers|Exchange flows|24\/7 narrative/);
  assert.equal(JSON.stringify(input),before);
});

test('invalid measurements remain unknown and a headline cannot become a stance',()=>{
  for(const confidence of [NaN,Infinity,-1,101,'70']){
    const result=genome.buildMarketGenome({symbol:'NVDA',confidence,title:'A source headline',dataQuality:{observedAt:'invalid'}});
    assert.equal(values(result).signal_strength,'Unavailable');assert.equal(values(result).stance,'Unavailable');assert.equal(result.observedAt,null);
  }
});

test('lookup uses exact normalized identity, preserves one-letter symbols and never creates missing rows',()=>{
  const rows=[{symbol:'NVDA',confidence:72},{symbol:'A',confidence:61}];
  assert.equal(genome.genomeForSymbol(rows,' $nvda ').symbol,'NVDA');
  assert.equal(genome.genomeForSymbol(rows,'a').symbol,'A');
  for(const symbol of ['NV','NVDAX','','  '])assert.equal(genome.genomeForSymbol(rows,symbol),null);
  assert.equal(genome.buildMarketGenomes([{symbol:''},...rows]).length,2);
  const prefix='A long event identity '.repeat(12);
  const longRows=[{symbol:prefix+'first'}];
  assert.equal(genome.genomeForSymbol(longRows,prefix+'second'),null,'Bounded display text must not create prefix identity matches');
  assert.equal(genome.genomeForSymbol(longRows,prefix+'first').symbol,prefix+'first');
});

test('existing Genome API returns null for missing symbols and retains supplied rows',async()=>{
  const route=await loadSiteModule('../apps/site/src/app/api/intel/genome/route.ts',{
    '@/lib/api':{json:value=>value},'@/lib/terminal/home-briefing':{buildHomeBriefing:async()=>({opportunities:[{symbol:'BTC',module:'crypto',confidence:70}]})},
    '@/lib/terminal/engines':genome,
  });
  assert.equal((await route.GET(new Request('https://fixture.invalid/api/intel/genome?symbol=NOTFOUND'))).genome,null);
  const result=await route.GET(new Request('https://fixture.invalid/api/intel/genome'));
  assert.equal(result.genomes.length,1);assert.equal(result.genomes[0].symbol,'BTC');
});
