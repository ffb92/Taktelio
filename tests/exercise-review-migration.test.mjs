import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {testDatabase} from './fixtures/database.mjs';

const migration=new URL('../supabase/migrations/20261218223000_exercise_review.sql',import.meta.url);
const legacyId='ex-'+'b'.repeat(24);

// Stellt den Zustand vor der Migration her, legt Bestandsdaten an und führt
// die Migration dann wie auf einer laufenden Datenbank aus.
async function legacyDatabase(){
 const db=await testDatabase();
 await db.exec(`
  drop policy if exists draft_create on public.exercises;
  drop trigger if exists exercises_reset_review on public.exercises;
  drop function if exists public.reset_exercise_review();
  alter table public.exercises drop constraint if exists exercises_review_state;
  alter table public.exercises drop column reviewed, drop column reviewed_at, drop column reviewed_by;
  grant insert on public.exercises to authenticated;
  create policy draft_create on public.exercises for insert to authenticated
   with check(created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())) and payload->>'status'='unreviewed');
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values('90000000-0000-4000-8000-000000000021','alt@example.invalid',now(),'{}');
  insert into public.workspaces(id,name,owner_id) values('11111111-1111-4111-8111-111111111111','Altverein','90000000-0000-4000-8000-000000000021');
  insert into public.exercises(id,payload,workspace_id,created_by) values('${legacyId}','{"status":"unreviewed","title":"Alte Vereinsübung","version":3}'::jsonb,'11111111-1111-4111-8111-111111111111','90000000-0000-4000-8000-000000000021');
 `);
 return db;
}

test('review migration marks no existing exercise as reviewed',async()=>{
 const db=await legacyDatabase();
 try{
  const before=await db.query('select count(*)::int as n from public.exercises');
  assert.ok(before.rows[0].n>=301);
  const {rows:columnsBefore}=await db.query("select column_name from information_schema.columns where table_schema='public' and table_name='exercises' and column_name in('reviewed','reviewed_at','reviewed_by')");
  assert.deepEqual(columnsBefore,[]);

  await db.exec(await readFile(migration,'utf8'));

  const {rows:columns}=await db.query("select column_name,data_type,is_nullable,column_default from information_schema.columns where table_schema='public' and table_name='exercises' and column_name in('reviewed','reviewed_at','reviewed_by') order by column_name");
  assert.deepEqual(columns.map(c=>c.column_name),['reviewed','reviewed_at','reviewed_by']);
  assert.deepEqual(columns.map(c=>c.data_type),['boolean','date','text']);
  assert.equal(columns.find(c=>c.column_name==='reviewed').is_nullable,'NO');
  assert.equal(columns.find(c=>c.column_name==='reviewed').column_default,'false');

  const {rows:states}=await db.query("select count(*)::int as total, count(*) filter (where reviewed)::int as reviewed, count(*) filter (where reviewed_at is not null or reviewed_by is not null)::int as marked from public.exercises");
  assert.equal(states[0].total,before.rows[0].n);
  assert.equal(states[0].reviewed,0);
  assert.equal(states[0].marked,0);

  // Markieren und Entfernen funktioniert nach der Migration.
  await db.query("update public.exercises set reviewed=true, reviewed_at='2026-12-18', reviewed_by='Trainerteam' where id='sc27-001'");
  await db.query("update public.exercises set reviewed=true, reviewed_at='2026-12-18', reviewed_by='Trainerteam' where id=$1",[legacyId]);
  const {rows:marked}=await db.query("select id,reviewed,reviewed_at::text as day,reviewed_by from public.exercises where id in ('sc27-001',$1) order by id",[legacyId]);
  assert.deepEqual(marked.map(row=>({...row})),[
   {id:legacyId,reviewed:true,day:'2026-12-18',reviewed_by:'Trainerteam'},
   {id:'sc27-001',reviewed:true,day:'2026-12-18',reviewed_by:'Trainerteam'},
  ]);
  await db.query("update public.exercises set reviewed=false, reviewed_at=null, reviewed_by=null where id='sc27-001'");
  const {rows:cleared}=await db.query("select reviewed,reviewed_at,reviewed_by from public.exercises where id='sc27-001'");
  assert.deepEqual(cleared[0],{reviewed:false,reviewed_at:null,reviewed_by:null});
 }finally{await db.close()}
});

test('review migration can run again on a migrated database without losing marks',async()=>{
 const db=await testDatabase();
 try{
  await db.query("update public.exercises set reviewed=true, reviewed_at='2026-12-18', reviewed_by='Trainerteam' where id='sc27-001'");
  await db.exec(await readFile(migration,'utf8'));
  const {rows}=await db.query("select reviewed,reviewed_at::text as day,reviewed_by from public.exercises where id='sc27-001'");
  assert.deepEqual(rows[0],{reviewed:true,day:'2026-12-18',reviewed_by:'Trainerteam'});
  const {rows:constraint}=await db.query("select count(*)::int as n from pg_constraint where conname='exercises_review_state'");
  assert.equal(constraint[0].n,1);
 }finally{await db.close()}
});
