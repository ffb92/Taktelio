import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {freshDatabaseSql} from '../scripts/database-schema.mjs';

// Die Social-Migration legt den Bucket nur an, wenn storage.objects existiert.
// Der normale Frischaufbau kennt den Storage nicht, deshalb wird hier ein
// minimales Supabase-Storage-Schema nachgebaut (Muster
// tests/images-storage.sql.test.mjs).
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
  create policy storage_read on storage.objects for select to authenticated using(bucket_id='avatars');
 `);
 await db.exec(await freshDatabaseSql());
 return db;
}

test('social migration creates the public bucket with size and mime limits when storage exists',async()=>{
 const db=await databaseWithStorage();
 try{
  const bucket=(await db.query("select name,public,file_size_limit,allowed_mime_types from storage.buckets where id='social'")).rows[0];
  assert.ok(bucket,'bucket social missing');
  assert.equal(bucket.name,'social');
  assert.equal(bucket.public,true);
  assert.equal(Number(bucket.file_size_limit),3145728);
  assert.deepEqual(bucket.allowed_mime_types,['image/webp','image/png','image/jpeg']);
 }finally{await db.close()}
});

test('social bucket has no storage.objects policies for authenticated',async()=>{
 const db=await databaseWithStorage();
 try{
  const policies=(await db.query("select policyname,qual,with_check from pg_policies where schemaname='storage' and tablename='objects'")).rows;
  const social=policies.filter(p=>/\bsocial\b/.test(p.qual||'')||/\bsocial\b/.test(p.with_check||'')||p.policyname.startsWith('social_'));
  assert.deepEqual(social,[],'social must not get direct storage policies: '+(await db.query("select string_agg(policyname,',') as names from pg_policies where schemaname='storage' and tablename='objects'")).rows[0].names);
  // Keine Policy auf storage.objects nennt den Bucket social, auch nicht im Namen.
  const names=policies.map(p=>p.policyname);
  assert.ok(!names.some(n=>n.includes('social')),'unexpected social policy in '+names.join(','));
 }finally{await db.close()}
});

test('social migration skips storage setup cleanly without storage schema',async()=>{
 // Der frische Aufbau ohne storage-Schema darf nicht scheitern; die
 // Tabellenpruefung liegt in tests/social.sql.
 const db=await PGlite.create();
 try{
  await db.exec(`
   create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;
   grant usage on schema public to anon,authenticated,service_role;
   create schema auth;
   create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb not null default '{}'::jsonb);
   create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
   $$;
   grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
  `);
  await db.exec(await freshDatabaseSql());
  const tables=(await db.query("select count(*)::int as n from pg_tables where schemaname='public' and tablename in('social_logos','social_backgrounds')")).rows[0].n;
  assert.equal(tables,2);
 }finally{await db.close()}
});
