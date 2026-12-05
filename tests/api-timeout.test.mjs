import test from 'node:test';
import assert from 'node:assert/strict';
import {apiFetch} from '../src/lib/api.js';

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
