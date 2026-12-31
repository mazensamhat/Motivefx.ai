import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const radar=await loadSiteModule('../web/src/components/OpportunityRadarBoard.tsx',{'react':{},'react/jsx-runtime':{},'lucide-react':{},'./ScoreHistoryLink':{ScoreHistoryLink:()=>null}});
const opportunity=(patch={})=>({id:'n',symbol:'NVDA',module:'trades',title:'Observed context',confidence:65,riskLevel:'medium',reasons:['A supplied source observation'],signals:[],...patch});
const theme=(patch={})=>({id:'theme-n',theme:'Semiconductors',probability:65,confidence:70,direction:'up',supportingFactors:['A supplied source observation'],relatedSymbols:[],beneficiaries:[],...patch});

test('missing comparison never becomes movement inferred from direction or score',()=>{
  for(const direction of ['up','down','neutral'])for(const confidence of [40,65,88]){
    const card=radar.mapOpportunitiesToRadarCards([opportunity({direction,confidence})])[0];
    assert.equal(card.delta,null);assert.equal(card.status,'CHANGE UNAVAILABLE');
    assert.notEqual(card.band,'high_risk');assert.ok(!('sparkline' in card));
  }
  const card=radar.mapThemesToRadarCards([theme()])[0];
  assert.equal(card.delta,null);assert.equal(card.status,'CHANGE UNAVAILABLE');
  assert.ok(!('sparkline' in card));
});

test('explicit zero and small signed changes remain distinct from unknown',()=>{
  for(const [delta,status] of [[0,'SCORE UNCHANGED'],[0.2,'SCORE HIGHER'],[-0.2,'SCORE LOWER'],[4,'SCORE HIGHER']]){
    for(const card of [radar.mapOpportunitiesToRadarCards([opportunity({deltaVsPrior:delta})])[0],radar.mapThemesToRadarCards([theme({deltaVsPrior:delta})])[0]]){
      assert.equal(card.delta,delta);assert.equal(card.status,status);
    }
  }
});

test('malformed or impossible comparison is unavailable instead of zero',()=>{
  for(const deltaVsPrior of [null,NaN,Infinity,-Infinity,101,-101,'3']){
    const card=radar.mapOpportunitiesToRadarCards([opportunity({deltaVsPrior})])[0];
    assert.equal(card.delta,null);assert.equal(card.status,'CHANGE UNAVAILABLE');
  }
});

test('explicit high risk is preserved independently of current score and comparison',()=>{
  const card=radar.mapOpportunitiesToRadarCards([opportunity({riskLevel:'high',confidence:90})])[0];
  assert.equal(card.status,'HIGH RISK');assert.equal(card.delta,null);assert.equal(card.band,'high_risk');
  const stationary=radar.mapOpportunitiesToRadarCards([opportunity({confidence:50,deltaVsPrior:0})])[0];
  assert.equal(stationary.status,'SCORE UNCHANGED');assert.notEqual(stationary.band,'high_risk');
});

test('mappers preserve supplied evidence, scores and identity without synthetic history',()=>{
  const input=opportunity({deltaVsPrior:2});const original=JSON.stringify(input);
  const card=radar.mapOpportunitiesToRadarCards([input])[0];
  assert.equal(card.id,input.id);assert.equal(card.signalScore,input.confidence);
  assert.equal(card.description,input.reasons[0]);assert.equal(JSON.stringify(input),original);
  assert.ok(!('sparkline' in card));
});
