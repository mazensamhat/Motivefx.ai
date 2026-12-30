import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const research=await loadSiteModule('../packages/shared/src/research-missions.ts');
const {researchPriority}=await loadSiteModule('../packages/shared/src/research-priority.ts',{'./research-missions':research});
test('research relevance uses explicit saved matches without changing source scores',()=>{
 const evidence={id:'n',symbol:'NVDA',market:'trades',summary:'Semiconductor demand',score:41};
 const now=new Date('2026-12-15');
 const mission=research.createResearchMission({question:'Follow semiconductor demand',terms:['semiconductor'],market:'trades',days:7},'m',now);
 assert.equal(researchPriority(evidence,new Set(['NVDA']),[mission],['Semiconductor'],now).length,3);
 assert.equal(evidence.score,41);
 assert.equal(researchPriority(evidence,new Set(['NV']),[{...mission,status:'paused'}],['semi'],now).length,0);
 assert.equal(researchPriority(evidence,new Set(),[mission],[],new Date('2027-01-01')).length,0);
 assert.equal(researchPriority(evidence,new Set(),[{...mission,market:'crypto'}],[],now).length,0);
});

test('holdings relevance uses exact asset identity while saved interests retain phrase matching',()=>{
 for(const [holding,symbol,matched] of [['A','A',true],['A','NVDA',false],['NVDA','A',false],['NVDA','NVDAX',false],['NVDA','',false],['','NVDA',false],[' $nvda ','NVDA',true],['NVDA',' $nvda ',true]]) {
  const evidence={id:'n',symbol,market:'trades',summary:'Semiconductor demand',score:41};
  const reasons=researchPriority(evidence,new Set([holding]),[],['semiconductor'],new Date());
  assert.equal(reasons.includes('Matches your holdings or watchlist'),matched);
  assert.ok(reasons.includes('Matches a saved interest'));
  assert.equal(evidence.score,41);
 }
});
