import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';
const research=await loadSiteModule('../packages/shared/src/research-missions.ts');
const desk=await loadSiteModule('../packages/shared/src/evidence-desk.ts',{'./research-missions':research});
const plain=value=>JSON.parse(JSON.stringify(value));
const at='2026-12-20T12:00:00.000Z';
const evidence=(patch={})=>({id:'stock-NVDA',symbol:'NVDA',market:'trades',summary:'Observed filing context',provider:'SEC',observedAt:at,freshness:'fresh',kind:'observed',score:null,risk:'unknown',limitations:['Independent corroboration unavailable'],invalidatedBy:'A corrected filing',sourceUrl:'https://www.sec.gov/Archives/edgar/data/example.xml',...patch});
function mission(id,copy,patch={}) {
 const row=research.createResearchMission({question:'Track semiconductor demand changes',terms:['NVDA'],market:'trades',days:14},id,new Date('2026-12-19T12:00:00Z'));
 return {...row,events:[{id:id+'-event',at,kind:'evidence',summary:'Recorded source',evidence:[copy]}],...patch};
}

test('mission evidence remains discoverable when it leaves the current brief',()=>{
 const old=evidence();
 const entries=desk.collectEvidenceDesk([], [mission('m1',old)]);
 assert.equal(entries.length,1);
 assert.equal(entries[0].origin,'mission');
 assert.equal(entries[0].recordedAt,at);
 assert.deepEqual(plain(entries[0].evidence),old);
 assert.equal(desk.filterDeskEvidence(entries,' semiconductor demand ','trades').length,1);
 assert.equal(desk.filterDeskEvidence(entries,'SEC','crypto').length,0);
 assert.equal(desk.filterDeskEvidence(entries,'sec','all').length,1);
});

test('identical copies collapse without losing mission context or becoming new sources',()=>{
 const copy=evidence();
 const entries=desk.collectEvidenceDesk([copy],[mission('m1',copy),mission('m2',copy,{question:'Review the original filing evidence'})]);
 assert.equal(entries.length,1);
 assert.equal(entries[0].origin,'brief');
 assert.equal(entries[0].recordedIn.length,2);
 assert.equal(entries[0].evidence.provider,'SEC');
 assert.equal(desk.filterDeskEvidence(entries,'original filing','all').length,1);
});

test('a reused feed ID cannot hide a changed observation or assessment',()=>{
 const prior=evidence({observedAt:'2026-12-20T10:00:00.000Z',summary:'Earlier filing context'});
 const current=evidence();
 const changedRisk=evidence({risk:'high'});
 const entries=desk.collectEvidenceDesk([current],[mission('m1',prior),mission('m2',changedRisk)]);
 assert.equal(entries.length,3);
 assert.equal(new Set(entries.map(entry=>entry.key)).size,3);
 assert.equal(entries[0].origin,'brief');
 assert.ok(entries.some(entry=>entry.evidence.summary==='Earlier filing context'));
 assert.ok(entries.some(entry=>entry.evidence.risk==='high'));
});

test('recording-time freshness does not duplicate a source observation',()=>{
 const current=evidence({freshness:'stale'});
 const entries=desk.collectEvidenceDesk([current],[mission('m1',evidence({freshness:'fresh'}))]);
 assert.equal(entries.length,1);
 assert.equal(entries[0].evidence.freshness,'stale');
 assert.equal(entries[0].origin,'brief');
});

test('historical entries are newest first and include paused/completed research',()=>{
 const old=evidence({id:'old'}),latest=evidence({id:'latest'});
 const m1=mission('m1',old,{status:'completed'});
 const m2=mission('m2',latest,{status:'paused'});m2.events[0].at='2026-12-20T13:00:00Z';
 const entries=desk.collectEvidenceDesk([], [m1,m2]);
 assert.deepEqual(plain(entries.map(entry=>entry.evidence.id)),['latest','old']);
});

test('normalization bounds history, omits unsafe references, and preserves the supplied records',()=>{
 const row=mission('m1',evidence({sourceUrl:'javascript:alert(1)'}));
 const before=JSON.stringify(row);
 const entries=desk.collectEvidenceDesk([], [row]);
 assert.equal(entries[0].evidence.sourceUrl,undefined);
 assert.equal(JSON.stringify(row),before);
 assert.equal(desk.collectEvidenceDesk([],null).length,0);
 assert.equal(desk.collectEvidenceDesk([], [{...row,events:[{...row.events[0],kind:'created'}]}]).length,0);
});
