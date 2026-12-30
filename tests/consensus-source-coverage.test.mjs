import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const consensus=await loadSiteModule('../apps/site/src/lib/terminal/engines/consensus-break.ts');

test('missing observations are unavailable, not a quiet-market consensus',()=>{
  assert.equal(consensus.detectConsensusBreaks([],{},'UNAVAILABLE').length,0);
  assert.equal(consensus.getConsensusHistory().length,0);
});

test('aggregate sentiment and desk risk cannot substantiate a sourced crowd narrative',()=>{
  for(const sentiment of [{news:'neutral'},{news:'bullish'},{news:'bearish'},{reddit:'bullish',x:'bearish'}]){
    const opportunities=[{id:'n',symbol:'NVDA',module:'trades',confidence:99,riskLevel:'extreme',signals:['Momentum']}];
    const before=JSON.stringify(opportunities);
    assert.equal(consensus.detectConsensusBreaks(opportunities,sentiment,'HIGH').length,0);
    assert.equal(JSON.stringify(opportunities),before);
  }
  assert.equal(consensus.getConsensusHistory().length,0,'Repeated model runs cannot manufacture historical divergence');
});

test('odds context and unrelated score gaps cannot become public-ticket or cross-desk consensus',()=>{
  const opportunities=[{id:'odds',symbol:'Team A @ Team B',module:'betting',confidence:90},{id:'crypto',symbol:'BTC',module:'crypto',confidence:30}];
  assert.equal(consensus.detectConsensusBreaks(opportunities,{news:'neutral'},'MODERATE').length,0);
  assert.equal(consensus.getConsensusHistory().length,0);
});

test('engine bundle keeps market context available without invented comparisons or history',async()=>{
  const engines=await loadSiteModule('../apps/site/src/lib/terminal/engines/index.ts',{
    './types':{},'./consensus-break':consensus,
    './signal-graph':{buildSignalGraph:()=>({nodes:[],edges:[],activeNodeId:'qa'}),neighborsOf:()=>[]},
    './probability':{buildProbabilityViews:()=>[]},'./future-simulator':{simulateFuture:()=>({})},
    './market-genome':{buildMarketGenomes:()=>[{symbol:'BTC',source:'existing observation'}]},
    './predictive':{suggestThemes:()=>[]},
  });
  const opportunities=[{symbol:'BTC',module:'crypto',confidence:90}];const before=JSON.stringify(opportunities);
  const bundle=engines.runPhase2Engines({opportunities,sentiment:{news:'neutral'},marketConfidenceLabel:'HIGH'});
  assert.equal(bundle.consensusBreaks.length,0);assert.equal(bundle.consensusHistory.length,0);
  assert.equal(bundle.marketGenomes[0].symbol,'BTC');assert.equal(JSON.stringify(opportunities),before);
});
