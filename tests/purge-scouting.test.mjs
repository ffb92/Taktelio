import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runPurge} from '../scripts/purge-scouting.mjs';

const env={TAKTELIO_SUPABASE_URL:'https://project.supabase.co/',TAKTELIO_SERVICE_ROLE_KEY:'service-key-value'};
const now=new Date('2026-12-20T01:30:00.000Z');

async function withLog(run){
 const dir=await mkdtemp(join(tmpdir(),'scouting-purge-'));
 const log=join(dir,'purge.log');
 try{return await run(log)}finally{await rm(dir,{recursive:true,force:true})}
}

test('successful purge logs the deleted count and stays quiet otherwise',async()=>{
 await withLog(async log=>{
  const calls=[];
  const fetchImpl=async(url,init)=>{calls.push({url,init});return Response.json(3)};
  const result=await runPurge({env:{...env,TAKTELIO_SCOUTING_PURGE_LOG:log},fetchImpl,now});
  assert.equal(result.ok,true);assert.equal(result.deleted,3);
  assert.equal(result.line,'OK 2026-12-20T01:30:00.000Z deleted=3');
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'https://project.supabase.co/rest/v1/rpc/purge_expired_scouting_observations');
  assert.equal(calls[0].init.method,'POST');
  assert.equal(calls[0].init.headers.apikey,'service-key-value');
  assert.equal(calls[0].init.headers.Authorization,'Bearer service-key-value');
  assert.equal(await readFile(log,'utf8'),'OK 2026-12-20T01:30:00.000Z deleted=3\n');
 });
});

test('missing credentials fail before any request and log only the error code',async()=>{
 await withLog(async log=>{
  let called=0;
  const fetchImpl=async()=>{called++;return Response.json(0)};
  const result=await runPurge({env:{TAKTELIO_SCOUTING_PURGE_LOG:log},fetchImpl,now});
  assert.equal(result.ok,false);assert.equal(result.code,'CONFIG');
  assert.equal(called,0);
  assert.equal(await readFile(log,'utf8'),'ERROR 2026-12-20T01:30:00.000Z CONFIG\n');
 });
});

test('HTTP, timeout and malformed responses fail, log a code without secrets and return no retry',async()=>{
 await withLog(async log=>{
  const fetchImpl=async()=>new Response('{"message":"boom"}',{status:500});
  const result=await runPurge({env:{...env,TAKTELIO_SCOUTING_PURGE_LOG:log},fetchImpl,now});
  assert.equal(result.ok,false);assert.equal(result.code,'HTTP 500');
  const content=await readFile(log,'utf8');
  assert.equal(content,'ERROR 2026-12-20T01:30:00.000Z HTTP 500\n');
  assert.ok(!content.includes('service-key-value'));
  assert.ok(!content.includes('project.supabase.co'));
 });
 await withLog(async log=>{
  let calls=0;
  const fetchImpl=async()=>{calls++;throw Object.assign(Error('timeout'),{name:'TimeoutError'})};
  const result=await runPurge({env:{...env,TAKTELIO_SCOUTING_PURGE_LOG:log},fetchImpl,now});
  assert.equal(result.ok,false);assert.equal(result.code,'TIMEOUT');assert.equal(calls,1);
  assert.equal(await readFile(log,'utf8'),'ERROR 2026-12-20T01:30:00.000Z TIMEOUT\n');
 });
 await withLog(async log=>{
  const fetchImpl=async()=>Response.json({unexpected:true});
  const result=await runPurge({env:{...env,TAKTELIO_SCOUTING_PURGE_LOG:log},fetchImpl,now});
  assert.equal(result.ok,false);assert.equal(result.code,'RESPONSE');
  assert.equal(await readFile(log,'utf8'),'ERROR 2026-12-20T01:30:00.000Z RESPONSE\n');
 });
});
