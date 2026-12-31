import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const radar=await loadSiteModule('../web/src/components/OpportunityRadarBoard.tsx',{'react':{},'react/jsx-runtime':{},'lucide-react':{},'./ScoreHistoryLink':{ScoreHistoryLink:()=>null}});
const details=await loadSiteModule('../web/src/utils/themeIntel.ts',{'../brand/moduleBrand':{APP_MODULE_TO_BRAND:{}},'./motiveRating':{stanceLabel:()=>''},'./signalClarity':{beginnerNextSteps:()=>[],stancePlainExplain:()=>''}});
const opportunity=(patch={})=>({id:'n',symbol:'NVDA',module:'trades',title:'Observed context',confidence:95,riskLevel:'medium',reasons:['Supplied observation'],signals:[],...patch});

test('signal strength cannot stand in for missing reported confidence',()=>{
  const card=radar.mapOpportunitiesToRadarCards([opportunity()])[0];
  assert.equal(card.signalScore,95);assert.equal(card.confidence,null);
  assert.equal(radar.mapOpportunitiesToRadarCards([opportunity({modelConfidence:60})])[0].confidence,60);
});

test('source-quality confidence takes precedence and explicit zero is preserved',()=>{
  for(const confidence of [0,35,65,100]){
    const card=radar.mapOpportunitiesToRadarCards([opportunity({modelConfidence:80,dataQuality:{confidence}})])[0];
    assert.equal(card.confidence,confidence);assert.equal(card.signalScore,95);
  }
});

test('malformed reports remain unknown and themes validate their supplied confidence',()=>{
  for(const confidence of [undefined,null,NaN,Infinity,-1,101,'90']){
    const theme=radar.mapThemesToRadarCards([{id:'theme-n',theme:'QA theme',probability:90,confidence,supportingFactors:[]}])[0];
    assert.equal(theme.confidence,null);
    const card=radar.mapOpportunitiesToRadarCards([opportunity({modelConfidence:confidence})])[0];
    assert.equal(card.confidence,null);
  }
  const invalid=radar.mapOpportunitiesToRadarCards([opportunity({modelConfidence:80,dataQuality:{confidence:'90'}})])[0];
  assert.equal(invalid.confidence,null);
});

test('Radar details carry explicit reported confidence without a strength fallback or generic attention badge',()=>{
  for(const confidence of [null,0,65]){
    const card=radar.mapOpportunitiesToRadarCards([opportunity({modelConfidence:confidence})])[0];
    const detail=details.buildRadarCardDetail(card,[]);
    assert.equal(detail.confidence,undefined);
    const line=detail.contextLines.find(line=>line.startsWith('Reported confidence:'));
    assert.ok(line);
    assert.match(line,confidence==null?/unavailable/:new RegExp(`${confidence}/100`));
    assert.ok(!line.includes('95'));
    if(confidence!=null)assert.match(line,/not a forecast probability/);
  }
});
