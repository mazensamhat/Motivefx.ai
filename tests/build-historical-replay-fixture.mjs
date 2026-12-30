// Generate browser contract responses from the real comparison implementation.
// Isolated QA only; no network, credentials or production writes.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {loadSiteModule} from './load-site-module.mjs';
const {rows:source}=JSON.parse(await readFile(new URL('./fixtures/replay-public-records.json',import.meta.url),'utf8'));
const model=await loadSiteModule('../apps/site/src/lib/terminal/historical-replay.ts',{},'',{Buffer});
const rows=source.map(r=>({...r,recordedAt:new Date(r.recordedAt),evidenceJson:JSON.stringify(r.factors),signalEvidenceJson:JSON.stringify(r.factors)}));
const params=new URLSearchParams({market:'predictions',symbol:rows[0].symbol,from:'2026-10-14T00:00:00.000Z',to:'2026-10-29T00:00:00.000Z',pageSize:'2'});
const query=model.parseReplayLookup(params);
const comparisons={};for(const before of rows)for(const after of rows)comparisons[before.id+':'+after.id]={retrievedAt:'2026-12-30T00:00:00.000Z',comparison:model.compareSnapshots(before,after)};
const payload={note:'Isolated UI fixture: public recorded observations, not a signed-in production session.',rows:source,
  first:{...model.replayPage(rows,query),retrievedAt:'2026-12-30T00:00:00.000Z'},
  next:{...model.replayPage(rows.slice(2),query),retrievedAt:'2026-12-30T00:00:00.000Z'},comparisons,
  incompatible:{comparison:model.compareSnapshots(rows[0],{...rows[1],engineVersion:'QA_DIFFERENT_VERSION'})},
  missing:{comparison:model.compareSnapshots({...rows[0],evidenceJson:'[]',signalEvidenceJson:'[]'},rows[1])}};
await mkdir(new URL('../test-results/',import.meta.url),{recursive:true});
await writeFile(new URL('../test-results/historical-replay-browser-fixture.json',import.meta.url),JSON.stringify(payload));
