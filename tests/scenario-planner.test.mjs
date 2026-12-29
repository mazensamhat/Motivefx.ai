import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const planner=await loadSiteModule('../apps/site/src/lib/terminal/engines/future-simulator.ts');

test('seed, horizon and references remain useful without invented likelihoods or path counts',()=>{
  const input={seedEvent:'What if demand slows?',horizon:'7 days',connectedEffects:['Semiconductors'],topSymbols:['NVDA'],baseProbability:99,pathCount:500,aggressiveness:'aggressive'};
  const before=JSON.stringify(input),result=planner.simulateFuture(input);
  assert.equal(result.seedEvent,input.seedEvent);assert.equal(result.horizon,input.horizon);
  assert.equal(result.branches.length,3);assert.equal(result.pathCount,undefined);
  assert.ok(result.branches.every(branch=>branch.probability===null&&branch.invalidators.length>0));
  assert.match(result.branches[0].effects.join(' '),/Semiconductors.*Graph links alone do not establish exposure/);
  assert.match(result.ensembleNote,/unweighted.*No probabilities or simulated paths/);
  assert.equal(JSON.stringify(input),before);
});

test('legacy weighting options cannot change template likelihoods or imply sampling',()=>{
  for(const baseProbability of [0,58,99,NaN])for(const aggressiveness of ['conservative','base','aggressive']){
    const result=planner.simulateFuture({seedEvent:'Review the seed',baseProbability,pathCount:81,aggressiveness});
    assert.ok(result.branches.every(branch=>branch.probability===null));
    assert.equal(result.pathCount,undefined);
    assert.doesNotMatch(JSON.stringify(result),/ensemble of|stay armed|faster than consensus|confidence rises/i);
  }
});

test('missing or malformed reference context cannot establish affected sectors',()=>{
  const result=planner.simulateFuture({connectedEffects:[null,{},'  '],seedEvent:22,topSymbols:[]});
  assert.match(result.seedEvent,/available market evidence/);
  assert.match(result.branches[0].effects.join(' '),/no affected sectors are established/);
  assert.doesNotMatch(JSON.stringify(result),/Banks|Housing|Consumer Spending|Retail/);
});

test('existing scenario GET and POST return unweighted templates without provider/model work',async()=>{
  const route=await loadSiteModule('../apps/site/src/app/api/intel/simulate/route.ts',{
    '@/lib/api':{json:value=>value,badRequest:error=>({error})},
    '@/lib/terminal/engines':{...planner,buildSignalGraph:()=>({activeNodeId:'qa'}),neighborsOf:()=>[{node:{label:'Reference topic'}}]},
  });
  const posted=await route.POST(new Request('https://fixture.invalid/api/intel/simulate',{method:'POST',body:JSON.stringify({seedEvent:'Custom research question',horizon:'30 days',baseProbability:99,pathCount:81,aggressiveness:'aggressive'})}));
  assert.equal(posted.simulation.seedEvent,'Custom research question');assert.equal(posted.simulation.horizon,'30 days');
  assert.ok(posted.simulation.branches.every(branch=>branch.probability===null));assert.equal(posted.simulation.pathCount,undefined);
  const got=await route.GET(new Request('https://fixture.invalid/api/intel/simulate?seed=Another%20question&horizon=7%20days'));
  assert.equal(got.simulation.seedEvent,'Another question');assert.equal(got.simulation.horizon,'7 days');
  assert.ok(got.simulation.branches.every(branch=>branch.probability===null));
});
