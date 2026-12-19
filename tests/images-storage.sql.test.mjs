import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {freshDatabaseSql} from '../scripts/database-schema.mjs';

// Die Bildmigration prüft ihr Verhalten nur, wenn storage.objects existiert.
// Der normale Frischaufbau kennt den Storage nicht, deshalb wird hier ein
// minimales Supabase-Storage-Schema nachgebaut. Genau dort sind zwei Regeln
// vorher erst in Produktion aufgefallen: owner_id ist text, und ein DELETE-
// Trigger darf NEW nicht auswerten.
async function databaseWithStorage(){
 const db=await PGlite.create();
 await db.exec(`
  create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;
  grant usage on schema public to anon,authenticated,service_role;
  create schema auth;
  create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb not null default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$
   select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
  $$;
  grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
  create schema storage;
  create table storage.buckets(id text primary key,name text not null,public boolean not null default false,file_size_limit bigint,allowed_mime_types text[]);
  create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text not null,
   owner_id text,owner text,created_at timestamptz default now(),updated_at timestamptz default now());
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated;
  grant select,insert,update,delete on storage.objects to authenticated;
  -- Supabase richtet für den eigenen Bucket eine Leseregel ein. Ohne sie würde
  -- das RLS-Verhalten hier anders aussehen als in Produktion.
  create policy storage_read on storage.objects for select to authenticated using(bucket_id='avatars');
 `);
 await db.exec(await freshDatabaseSql());
 return db;
}

test('image migration creates the bucket and its policies when storage exists',async()=>{
 const db=await databaseWithStorage();
 try{
  const bucket=(await db.query("select public,file_size_limit,allowed_mime_types from storage.buckets where id='avatars'")).rows[0];
  assert.ok(bucket,'bucket avatars missing');
  assert.equal(bucket.public,true);
  assert.equal(Number(bucket.file_size_limit),400000);
  assert.deepEqual(bucket.allowed_mime_types,['image/webp']);
  const policies=(await db.query("select policyname from pg_policies where schemaname='storage' and tablename='objects' order by policyname")).rows.map(r=>r.policyname);
  for(const name of ['avatars_insert','avatars_update','avatars_delete'])assert.ok(policies.includes(name),'missing policy '+name);
  const trigger=(await db.query("select tgname from pg_trigger where tgrelid='storage.objects'::regclass and not tgisinternal")).rows.map(r=>r.tgname);
  assert.ok(trigger.includes('avatars_version'));
 }finally{await db.close()}
});

test('storage writes maintain the version used for cache busting',async()=>{
 const db=await databaseWithStorage();
 const user='60000000-0000-4000-8000-000000000001';
 try{
  await db.exec(`insert into auth.users(id,email,email_confirmed_at) values('${user}','a@example.invalid',now())`);
  await db.exec(`insert into storage.objects(bucket_id,name,owner_id) values('avatars','user/${user}.webp','${user}')`);
  const first=(await db.query(`select updated_at from public.image_versions where scope='user' and ref_id='${user}'`)).rows[0];
  assert.ok(first,'version row missing after insert');
  await db.exec(`update storage.objects set updated_at=now()+interval '1 minute' where name='user/${user}.webp'`);
  const second=(await db.query(`select updated_at from public.image_versions where scope='user' and ref_id='${user}'`)).rows[0];
  // PGlite liefert Date-Objekte in Millisekunden; jede Änderung muss eine neue
  // Version ergeben, sonst bliebe das alte Bild im Cache.
  assert.notEqual(new Date(second.updated_at).getTime(),new Date(first.updated_at).getTime());
  // Ein Objekt in einem anderen Bucket darf keine Version erzeugen.
  await db.exec(`insert into storage.buckets(id,name) values('other','other') on conflict do nothing;
   insert into storage.objects(bucket_id,name) values('other','user/70000000-0000-4000-8000-000000000002.webp')`);
  assert.equal((await db.query("select count(*)::int as n from public.image_versions where ref_id='70000000-0000-4000-8000-000000000002'")).rows[0].n,0);
  await db.exec(`delete from storage.objects where name='user/${user}.webp'`);
  assert.equal((await db.query(`select count(*)::int as n from public.image_versions where ref_id='${user}'`)).rows[0].n,0,'version not cleared on delete');
 }finally{await db.close()}
});

test('users may only write picture names that belong to them',async()=>{
 const db=await databaseWithStorage();
 const user='60000000-0000-4000-8000-000000000001',other='60000000-0000-4000-8000-000000000002';
 try{
  await db.exec(`insert into auth.users(id,email,email_confirmed_at) values('${user}','a@example.invalid',now()),('${other}','b@example.invalid',now())`);
  await db.exec(`select set_config('request.jwt.claims','{"sub":"${user}","role":"authenticated"}',false)`);
  await db.exec('set role authenticated');
  await db.exec(`insert into storage.objects(bucket_id,name,owner_id) values('avatars','user/${user}.webp','${user}')`);
  await assert.rejects(db.exec(`insert into storage.objects(bucket_id,name,owner_id) values('avatars','user/${other}.webp','${user}')`),/row-level security/);
  await db.exec('reset role');
 }finally{await db.close()}
});

test('the migration file still contains the storage-format fixes',async()=>{
 const sql=await readFile(new URL('../supabase/migrations/20261206120000_images.sql',import.meta.url),'utf8');
 assert.match(sql,/owner_id=auth\.uid\(\)::text/,'owner_id is text in storage.objects');
 assert.doesNotMatch(sql,/when \(\(coalesce\(new\.bucket_id,old\.bucket_id\)\)/,'DELETE triggers may not read NEW in WHEN');
 assert.match(sql,/if coalesce\(new\.bucket_id,old\.bucket_id\)<>'avatars' then return null; end if;/);
});

test('the club owner can read their own bucket, which upsert needs',async()=>{
 // Die Leseregel steht in einer eigenen Folgemigration, weil die Basis auf
 // Produktion schon angewendet war.
 const files=['20261206120000_images.sql','20261206130000_images_select_policy.sql'];
 const sql=(await Promise.all(files.map(f=>readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8')))).join('\n');
 assert.match(sql,/create policy avatars_select on storage\.objects for select to authenticated\s+using\(bucket_id='avatars'\)/,'upsert needs a select policy');
 const policies=(await (await databaseWithStorage()).query("select policyname,cmd from pg_policies where schemaname='storage' and tablename='objects'")).rows;
 assert.ok(policies.some(p=>p.policyname==='avatars_select'&&p.cmd==='SELECT'));
});
