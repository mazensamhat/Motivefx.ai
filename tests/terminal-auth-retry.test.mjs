import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';

const raw=await readFile(new URL('../web/src/lib/api.ts',import.meta.url),'utf8');
const source=stripTypeScriptTypes(raw.replace(/^import .*clientTelemetry.*;\r?\n/m,'').replaceAll('import.meta.env.BASE_URL','"/"')).replace(/^export /gm,'');
function fixture(retry,firstResponse=()=>new Response('{}',{status:401}),refreshStep){
 const values=new Map([['motivefx_access_token','qa-old'],['motivefx_refresh_token','qa-refresh'],['motivefx_auth_user_id','qa']]);
 const calls=[],events=[],timers=new Map();let timerId=0;
 const localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const globals={Error,TypeError,AbortController,AbortSignal:{},Response,URL,URLSearchParams,localStorage,reportClientError:e=>events.push(e),
  setTimeout:(fn,ms)=>{const id=++timerId;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id),
  fetch:async(path,init)=>{calls.push({path,init});if(calls.length===1)return firstResponse({path,init,timers,calls,values});if(calls.length===2)return refreshStep?refreshStep({path,init,timers,calls,values}):Response.json({accessToken:'qa-new',refreshToken:'qa-next'});return retry({path,init,timers,calls});}};
 vm.runInNewContext(source+'; globalThis.get=apiGet; globalThis.post=apiPost; globalThis.put=apiPut; globalThis.del=apiDelete; globalThis.authGet=authGet; globalThis.authPost=authPost;',globals);
 return {get:globals.get,post:globals.post,put:globals.put,del:globals.del,authGet:globals.authGet,authPost:globals.authPost,calls,events,timers,values};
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
for(const status of [400,403,429,500,503]){
 test(`JSON null HTTP ${status} preserves the recoverable HTTP error without a TypeError`,async()=>{
  const f=fixture(null,()=>Response.json(null,{status}));
  await assert.rejects(f.get('/home/briefing'),e=>e.name==='Error'&&e.message===(status>=500?'Still loading — try again in a moment.':`Request failed: ${status}`));
  assert.equal(f.calls.length,1);assert.equal(f.timers.size,0);assert.ok(f.events.every(e=>e.surface!=='terminal.network'));
 });
}
test('non-object and malformed error bodies use the existing status fallback',async()=>{
 for(const body of ['[]','42','true','"unavailable"','not json']){
  const f=fixture(null,()=>new Response(body,{status:503}));await assert.rejects(f.post('/qa-fixture',{}),/Still loading/);assert.equal(f.calls.length,1);
 }
});
test('nested error messages redact pool internals and ignore non-string messages',async()=>{
 for(const detail of [{message:'P2024 connection pool timed out'},{message:{private:'not an error message'}}]){
  const f=fixture(null,()=>Response.json({detail},{status:503}));await assert.rejects(f.get('/home/briefing'),e=>e.message==='Still loading — try again in a moment.');
 }
 const f=fixture(null,()=>Response.json({detail:{message:'Choose an ordered UTC range.'}},{status:400}));await assert.rejects(f.get('/home/briefing'),/Choose an ordered UTC range/);
});

test('a hanging refresh shares the request deadline and retains credentials after timeout',async()=>{
 const f=fixture(()=>assert.fail('must not retry'),undefined,({init,timers,calls})=>new Promise((resolve,reject)=>{assert.equal(init.signal,calls[0].init.signal);init.signal.addEventListener('abort',()=>{const error=new Error('aborted');error.name='AbortError';reject(error);});[...timers.values()][0].fn();}));
 await assert.rejects(f.get('/intel/replay?symbol=PRIVATE&user_id=private-owner'),/Still loading/);
 assert.equal(f.calls.length,2);assert.equal(f.values.get('motivefx_refresh_token'),'qa-refresh');assert.equal(f.values.get('motivefx_access_token'),'qa-old');assert.equal(f.timers.size,0);
 assert.equal(f.events[0].errorName,'NETWORK_TIMEOUT');assert.equal(JSON.stringify(f.events[0].requestContext),JSON.stringify({operation:'history',method:'GET',phase:'refresh'}));assert.doesNotMatch(JSON.stringify(f.events),/PRIVATE|private-owner|qa-refresh|qa-old/);
});
for(const response of [()=>new Response('{}',{status:429}),()=>new Response('{}',{status:503}),()=>Response.json(null),()=>Response.json({accessToken:'valid',refreshToken:''}),()=>{throw new TypeError('offline');}])test('temporary or malformed refresh retains the session and never retries with invalid tokens',async()=>{
 const f=fixture(()=>assert.fail('must not retry'),undefined,response);await assert.rejects(f.get('/home/briefing'));assert.equal(f.calls.length,2);assert.equal(f.values.get('motivefx_refresh_token'),'qa-refresh');assert.equal(f.values.get('motivefx_access_token'),'qa-old');assert.equal(f.values.get('motivefx_auth_user_id'),'qa');assert.equal(f.timers.size,0);assert.equal(f.events[0].requestContext.phase,'refresh');
});
for(const status of [401,403])test(`explicit refresh credential rejection ${status} clears only the unchanged session`,async()=>{
 const f=fixture(()=>assert.fail('no retry'),undefined,()=>new Response('{}',{status}));await assert.rejects(f.get('/home/briefing'));assert.equal(f.calls.length,2);assert.equal(f.values.has('motivefx_refresh_token'),false);assert.equal(f.values.has('motivefx_auth_user_id'),false);assert.equal(f.events.length,0);
});
for(const status of [200,401])test(`a stale refresh ${status} cannot overwrite or clear a subsequent sign-in`,async()=>{
 const f=fixture(()=>assert.fail('no retry'),undefined,({values})=>{values.set('motivefx_refresh_token','different-refresh');values.set('motivefx_access_token','different-access');return status===200?Response.json({accessToken:'stale-access',refreshToken:'stale-refresh'}):new Response('{}',{status});});
 await assert.rejects(f.get('/home/briefing'));assert.equal(f.values.get('motivefx_refresh_token'),'different-refresh');assert.equal(f.values.get('motivefx_access_token'),'different-access');assert.equal(f.calls.length,2);
});
test('a refresh completing after logout cannot resurrect the session',async()=>{
 const f=fixture(()=>assert.fail('no retry'),undefined,({values})=>{values.clear();return Response.json({accessToken:'stale-access',refreshToken:'stale-refresh'});});await assert.rejects(f.get('/home/briefing'));assert.equal(f.values.size,0);assert.equal(f.calls.length,2);
});

for(const status of [200,503])test(`HTTP ${status} response body shares the original deadline even when it ignores abort`,async()=>{
 let finish;
 const f=fixture(null,({timers})=>({status,ok:status===200,json:()=>new Promise(resolve=>{finish=resolve;assert.equal(timers.size,1);queueMicrotask(()=>[...timers.values()][0].fn());})}));
 await assert.rejects(f.get('/intel/replay?symbol=PRIVATE'),/Still loading/);
 assert.equal(f.calls.length,1);assert.equal(f.timers.size,0);assert.equal(f.values.get('motivefx_access_token'),'qa-old');
 assert.equal(f.events.length,1);assert.equal(f.events[0].errorName,'NETWORK_TIMEOUT');assert.equal(f.events[0].requestContext.phase,'body');
 finish({late:true});await new Promise(resolve=>setImmediate(resolve));assert.equal(f.events.length,1);
});
test('malformed successful response gives a recoverable message without leaking its body',async()=>{
 const f=fixture(null,()=>new Response('PRIVATE response content',{status:200}));
 await assert.rejects(f.get('/intel/replay'),/unreadable response/);
 assert.equal(f.events.length,1);assert.equal(f.events[0].errorName,'INVALID_RESPONSE');assert.equal(f.events[0].requestContext.phase,'body');
 assert.doesNotMatch(JSON.stringify(f.events),/PRIVATE response content/);assert.equal(f.timers.size,0);
});
test('retry body uses the same deadline after successful refresh',async()=>{
 const f=fixture(({timers,init,calls})=>({status:200,ok:true,json:()=>new Promise((resolve,reject)=>{assert.equal(init.signal,calls[0].init.signal);assert.equal(timers.size,1);queueMicrotask(()=>[...timers.values()][0].fn());})}));
 await assert.rejects(f.get('/home/briefing'),/Still loading/);assert.equal(f.calls.length,3);assert.equal(f.events[0].requestContext.phase,'body');assert.equal(f.timers.size,0);
});

for(const method of ['get','post','put','del','authGet','authPost'])test(`${method} keeps the deadline active through JSON decoding`,async()=>{
 const f=fixture(null,({timers})=>({status:200,ok:true,json:async()=>{assert.equal(timers.size,1);return {ok:true};}}));
 assert.equal((await f[method]('/qa-fixture',{})).ok,true);assert.equal(f.timers.size,0);assert.equal(f.calls.length,1);
});
test('a late rejected body is consumed without a second report',async()=>{
 let fail;
 const f=fixture(null,({timers})=>({status:200,ok:true,json:()=>new Promise((resolve,reject)=>{fail=reject;queueMicrotask(()=>[...timers.values()][0].fn());})}));
 await assert.rejects(f.get('/intel/replay'),/Still loading/);fail(new Error('PRIVATE late body'));await new Promise(resolve=>setImmediate(resolve));assert.equal(f.events.length,1);
});
