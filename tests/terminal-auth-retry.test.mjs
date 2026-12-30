import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';

const raw=await readFile(new URL('../web/src/lib/api.ts',import.meta.url),'utf8');
const source=stripTypeScriptTypes(raw.replace(/^import .*clientTelemetry.*;\r?\n/m,'').replaceAll('import.meta.env.BASE_URL','"/"')).replace(/^export /gm,'');
function fixture(retry){
 const values=new Map([['motivefx_access_token','qa-old'],['motivefx_refresh_token','qa-refresh'],['motivefx_auth_user_id','qa']]);
 const calls=[],events=[],timers=new Map();let timerId=0;
 const localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const globals={Error,TypeError,AbortController,AbortSignal:{},Response,URL,URLSearchParams,localStorage,reportClientError:e=>events.push(e),
  setTimeout:(fn,ms)=>{const id=++timerId;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id),
  fetch:async(path,init)=>{calls.push({path,init});if(calls.length===1)return new Response('{}',{status:401});if(calls.length===2)return Response.json({accessToken:'qa-new',refreshToken:'qa-next'});return retry({path,init,timers,calls});}};
 vm.runInNewContext(source+'; globalThis.get=apiGet;',globals);
 return {get:globals.get,calls,events,timers,values};
}
test('401 refresh retry works without AbortSignal.timeout and keeps one deadline',async()=>{
 const f=fixture(({init,timers,calls})=>{assert.equal(init.signal,calls[0].init.signal);assert.equal(timers.size,1);assert.equal([...timers.values()][0].ms,25000);return Response.json({ok:true});});
 assert.equal((await f.get('/home/briefing')).ok,true);assert.equal(f.calls.length,3);
 assert.equal(f.calls[2].init.headers.Authorization,'Bearer qa-new');assert.equal(f.timers.size,0);assert.equal(f.events.length,0);
});
test('a rejected retry is caught once, preserves the failure and records its stack safely',async()=>{
 const failure=new TypeError('QA request rejected');const f=fixture(()=>{throw failure;});
 await assert.rejects(f.get('/home/briefing'),e=>e===failure);
 assert.equal(f.events.length,1);assert.equal(f.events[0].surface,'terminal.network');assert.equal(f.events[0].stack,failure.stack);
 assert.equal(f.events[0].message,'Terminal request failed before a response was received');assert.equal(f.timers.size,0);assert.equal(f.calls.length,3);
});
test('the existing deadline also bounds the retry and yields a recoverable timeout',async()=>{
 const f=fixture(({init,timers})=>new Promise((resolve,reject)=>{init.signal.addEventListener('abort',()=>{const e=new Error('QA aborted');e.name='AbortError';reject(e);});[...timers.values()][0].fn();}));
 await assert.rejects(f.get('/home/briefing'),/Still loading/);assert.equal(f.events.length,1);assert.equal(f.events[0].errorName,'NETWORK_TIMEOUT');assert.equal(f.calls.length,3);assert.equal(f.timers.size,0);
});
test('a second 401 does not create another refresh or request loop',async()=>{
 const f=fixture(()=>new Response('{}',{status:401}));await assert.rejects(f.get('/home/briefing'));
 assert.equal(f.calls.length,3);assert.equal(f.timers.size,0);assert.equal(f.events.length,0);
});
