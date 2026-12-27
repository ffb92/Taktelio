import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir} from 'node:fs/promises';
import {applyMigrations,planPending,wrapMigration} from '../scripts/apply-migrations.mjs';

test('pending migrations stay sorted, ignore non-SQL files and filter applied versions',()=>{
 const files=['20261220090000_zweite.sql','20261219000000_erste.sql','20261218130000_alt.sql','notizen.txt'];
 const pending=planPending(files,['20261218130000']);
 assert.deepEqual(pending.map(item=>item.version),['20261219000000','20261220090000']);
});

test('wrapped migrations run in a transaction with a history row and refuse colliding quote tags',()=>{
 const sql='create function f() returns int language sql as $$ select 1 $$;';
 const wrapped=wrapMigration(sql,'20261220090000_plan_search_total.sql');
 assert.match(wrapped,/^begin;/);assert.match(wrapped,/commit;$/);
 assert.ok(wrapped.includes(sql));
 assert.ok(wrapped.includes("values('20261220090000','plan_search_total',array[$mig$"));
 assert.throws(()=>wrapMigration('select $mig$','20261220090000_x.sql'),/Quote-Tag/);
});

test('applyMigrations discovers the project, applies only pending files and reloads the schema',async()=>{
 const requests=[];
 const files=(await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(file=>file.endsWith('.sql'));
 const already=files.map(file=>file.split('_')[0]).filter(version=>!['20261220090000','20261227170000'].includes(version)).map(version=>({version}));
 const fetchImpl=async(url,options={})=>{
  requests.push({url,body:options.body?JSON.parse(options.body):null});
  if(url.endsWith('/v1/projects'))return Response.json([{id:'abcdefghijklmnopqrst',name:'Taktelio'},{id:'zzzzzzzzzzzzzzzzzzzz',name:'Anderes'}]);
  if(url.endsWith('/database/query')){
   const query=JSON.parse(options.body).query;
   if(query.startsWith('select version'))return Response.json(already);
   return Response.json(null,{status:201});
  }
  throw Error(url);
 };
 const lines=[];
 const result=await applyMigrations({token:'tok',dir:new URL('../supabase/migrations/',import.meta.url),fetchImpl,log:line=>lines.push(line)});
 assert.deepEqual(result.applied,['20261220090000','20261227170000']);
 assert.ok(requests.every(request=>request.url.startsWith('https://api.supabase.com/v1/projects/abcdefghijklmnopqrst')||request.url==='https://api.supabase.com/v1/projects'));
 const apply=requests.find(request=>request.body?.query?.includes("values('20261220090000'"));
 assert.ok(apply.body.query.includes('plan_search_total'));
 const scouting=requests.find(request=>request.body?.query?.includes("values('20261227170000'"));
 assert.ok(scouting.body.query.includes('scouting_players'));
 assert.ok(requests.at(-1).body.query.includes("notify pgrst, 'reload schema'"));
 assert.doesNotMatch(lines.join('\n'),/gesperrt/);
});

test('a failed migration stops with the database message and never reports success',async()=>{
 const files=(await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(file=>file.endsWith('.sql'));
 const already=files.map(file=>file.split('_')[0]).filter(version=>!['20261220090000','20261227170000'].includes(version)).map(version=>({version}));
 const fetchImpl=async(url,options={})=>{
  if(url.endsWith('/v1/projects'))return Response.json([{id:'abcdefghijklmnopqrst',name:'Taktelio'}]);
  const query=JSON.parse(options.body).query;
  if(query.startsWith('select version'))return Response.json(already);
  return Response.json({message:'ERROR: 42601: syntax error'},{status:400});
 };
 await assert.rejects(()=>applyMigrations({token:'tok',dir:new URL('../supabase/migrations/',import.meta.url),fetchImpl,log:()=>{}}),/20261220090000.*42601/);
});
