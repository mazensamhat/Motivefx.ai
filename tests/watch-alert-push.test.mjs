import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSiteModule} from './load-site-module.mjs';

async function harness({enabled=true,consent}={}) {
 const calls={consent:0,devices:0,queued:[]};
 const at=new Date(Date.now()-1000);
 const alert={id:'event-one',userId:'owner',title:'Private research title',body:'Private holdings context',createdAt:at};
 const api=await loadSiteModule('../apps/site/src/lib/notifications/watch-alerts.ts',{
  '@motivefx/database':{prisma:{
   notificationConsent:{findUnique:async q=>{calls.consent++;assert.equal(q.where.userId,'owner');return consent===undefined?{pushConsentAt:new Date(at.getTime()-1000),pushRevokedAt:null}:consent;}},
   notificationDevice:{findMany:async q=>{calls.devices++;assert.equal(q.where.userId,'owner');assert.equal(q.where.provider,'expo');assert.equal(q.where.revokedAt,null);assert.equal(q.where.consentAt.lte.getTime(),at.getTime());assert.equal(q.take,10);return [{id:'device-one'}];}},
  }},
  './store':{notificationStorageEnabled:()=>enabled,enqueueNotification:async(job,now)=>calls.queued.push({job,now})},
  './policy':{MAX_DELIVERY_AGE_MS:20*60*60*1000},
 });
 return {api,calls,alert};
}

test('inactive, invalid, expired and future watch events do not reach recipient storage',async()=>{
 for(const options of [{enabled:false},{time:new Date(NaN)},{time:new Date(Date.now()-21*60*60*1000)},{time:new Date(Date.now()+60_000)}]) {
  const h=await harness(options);
  await h.api.queueWatchAlertPush({...h.alert,...(options.time?{createdAt:options.time}:{})});
  assert.equal(h.calls.consent,0);assert.equal(h.calls.devices,0);assert.equal(h.calls.queued.length,0);
 }
});

test('missing, revoked and later consent cannot queue historical watch alerts',async()=>{
 for(const consent of [null,{pushConsentAt:null},{pushConsentAt:new Date(NaN)},{pushConsentAt:new Date(Date.now()+60_000)},{pushConsentAt:new Date(0),pushRevokedAt:new Date()},{pushConsentAt:new Date(0),pushRevokedAt:new Date(NaN)}]) {
  const h=await harness({consent});await h.api.queueWatchAlertPush(h.alert);
  assert.equal(h.calls.devices,0);assert.equal(h.calls.queued.length,0);
 }
});

test('watch lock-screen payload stays generic and retry event identity remains stable',async()=>{
 const h=await harness();await h.api.queueWatchAlertPush(h.alert);await h.api.queueWatchAlertPush(h.alert);
 assert.equal(h.calls.queued.length,2);
 for(const {job,now} of h.calls.queued) {
  assert.equal(job.userId,'owner');assert.equal(job.targetRef,'device-one');assert.equal(job.eventKey,'alert:event-one');
  assert.equal(job.channel,'expo_push');assert.equal(now,h.alert.createdAt.getTime());
  assert.equal(job.content.path,'/terminal/');
  assert.equal(job.content.title,'MotiveFX Watch Agent');
  assert.equal(job.content.body,'New research alert. Open MotiveFX to review the evidence.');
  assert.ok(!JSON.stringify(job.content).includes('Private'));
 }
});
