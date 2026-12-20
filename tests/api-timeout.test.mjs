import test from 'node:test';
import assert from 'node:assert/strict';
import {apiFetch,REQUEST_TIMEOUT_MS,AI_REQUEST_TIMEOUT_MS} from '../src/lib/api.js';

const originalFetch=globalThis.fetch;

test('a hanging request ends with a clear timeout message instead of waiting forever',async()=>{
 globalThis.fetch=async()=>{const error=Error('aborted');error.name='TimeoutError';throw error};
 try{
  await assert.rejects(apiFetch('/api/teams'),error=>{
   assert.equal(error.name,'TimeoutError');
   assert.match(error.message,/dauert zu lange/);
   return true;
  });
 }finally{globalThis.fetch=originalFetch}
});

test('an abort from the calling screen is passed through, not reported as a timeout',async()=>{
 const controller=new AbortController();
 controller.abort();
 globalThis.fetch=async()=>{const error=Error('aborted');error.name='AbortError';throw error};
 try{
  await assert.rejects(apiFetch('/api/teams',{signal:controller.signal}),error=>{
   assert.equal(error.name,'AbortError');
   return true;
  });
 }finally{globalThis.fetch=originalFetch}
});

test('the timeout signal is attached to the request',async()=>{
 let seen;
 globalThis.fetch=async(path,options)=>{seen=options;return Response.json({ok:true})};
 try{
  assert.deepEqual(await apiFetch('/api/teams'),{ok:true});
  assert.ok(seen.signal,'request carries a timeout signal');
 }finally{globalThis.fetch=originalFetch}
});

test('a normal server error keeps its message and status',async()=>{
 globalThis.fetch=async()=>Response.json({error:'Kein Zugriff auf diesen Verein.'},{status:403});
 try{
  await assert.rejects(apiFetch('/api/teams'),error=>{
   assert.equal(error.status,403);
   assert.match(error.message,/Kein Zugriff/);
   return true;
  });
 }finally{globalThis.fetch=originalFetch}
});

test('the plan request waits for the server deadline instead of the short database limit',async()=>{
 assert.equal(REQUEST_TIMEOUT_MS,25000);
 assert.ok(AI_REQUEST_TIMEOUT_MS>=110000,'KI-Zeitlimit muss ueber dem Serverlimit von 105 Sekunden liegen');
 let seenMs=null;const original=AbortSignal.timeout;
 try{
  AbortSignal.timeout=ms=>{seenMs=ms;return original.call(AbortSignal,ms)};
  globalThis.fetch=async()=>Response.json({ok:true});
  assert.deepEqual(await apiFetch('/api/plan',{workspaceId:'w',body:{},timeoutMs:AI_REQUEST_TIMEOUT_MS}),{ok:true});
  assert.equal(seenMs,AI_REQUEST_TIMEOUT_MS);
  seenMs=null;
  await apiFetch('/api/teams',{workspaceId:'w'});
  assert.equal(seenMs,REQUEST_TIMEOUT_MS);
 }finally{AbortSignal.timeout=original;globalThis.fetch=originalFetch}
});
