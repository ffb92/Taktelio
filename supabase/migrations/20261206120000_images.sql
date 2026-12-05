-- Bilder für Person, Verein und Mannschaft.
--
-- Ablage: Supabase Storage, Bucket 'avatars', öffentlich lesbar. Drei Pfade:
--   user/<userId>.webp
--   workspace/<workspaceId>.webp
--   team/<teamId>.webp
--
-- Hochladen und Löschen dürfen nur die Berechtigten: die Person selbst, für den
-- Verein Inhaber/Administrator, für die Mannschaft deren Trainer oder ein
-- Administrator. Die Prüfung passiert zusätzlich im Worker; hier steht sie,
-- damit ein direkter Storage-Aufruf mit Nutzer-Token nicht daran vorbeikommt.
--
-- Hochgeladen wird mit einem Cache-Buster (?v=…). Die Version steht in
-- public.image_versions, damit andere Personen ein geändertes Bild sehen, ohne
-- dass die Oberfläche den Speicher selbst abfragen muss.

-- 1. Versionstabelle. Lesbar für alle Angemeldeten; geschrieben wird über den
-- Trigger auf storage.objects, nie vom Client.
create table if not exists public.image_versions (
 scope text not null check(scope in('user','workspace','team')),
 ref_id uuid not null,
 updated_at timestamptz not null default now(),
 primary key(scope,ref_id)
);
alter table public.image_versions enable row level security;
drop policy if exists image_versions_read on public.image_versions;
create policy image_versions_read on public.image_versions for select to authenticated using(true);
revoke all on public.image_versions from anon,authenticated;
grant select on public.image_versions to authenticated;

-- 2. Storage-Bucket und Regeln. Lässt sich nur auf einem Supabase-Projekt
-- anlegen; der lokale PGlite-Frischaufbau überspringt den Teil.
do $$
begin
 if to_regclass('storage.objects') is null then
  raise notice 'storage.objects fehlt: Bucket und Storage-Regeln übersprungen';
  return;
 end if;

 insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('avatars','avatars',true,400000,array['image/webp'])
 on conflict(id) do update set public=true,file_size_limit=400000,allowed_mime_types=array['image/webp'];

 drop policy if exists avatars_insert on storage.objects;
 create policy avatars_insert on storage.objects for insert to authenticated
 with check(bucket_id='avatars' and (
  (name ~ '^user/[a-f0-9-]{36}\.webp$' and split_part(name,'/',2)=''||auth.uid()||'.webp')
  or (name ~ '^workspace/[a-f0-9-]{36}\.webp$'
      and private.is_workspace_admin(split_part(replace(split_part(name,'/',2),'.webp',''),'/',1)::uuid))
  or (name ~ '^team/[a-f0-9-]{36}\.webp$'
      and (private.is_team_coach(split_part(replace(split_part(name,'/',2),'.webp',''),'/',1)::uuid)
           or private.is_workspace_admin(private.team_workspace(split_part(replace(split_part(name,'/',2),'.webp',''),'/',1)::uuid))))
 ));

 -- storage.objects führt owner_id als text; auth.uid() liefert uuid.
 drop policy if exists avatars_update on storage.objects;
 create policy avatars_update on storage.objects for update to authenticated
 using(bucket_id='avatars' and (owner_id=auth.uid()::text or owner is null))
 with check(bucket_id='avatars' and (
  (name ~ '^user/[a-f0-9-]{36}\.webp$' and split_part(name,'/',2)=''||auth.uid()||'.webp')
  or (name ~ '^workspace/[a-f0-9-]{36}\.webp$'
      and private.is_workspace_admin(split_part(replace(split_part(name,'/',2),'.webp',''),'/',1)::uuid))
  or (name ~ '^team/[a-f0-9-]{36}\.webp$'
      and (private.is_team_coach(split_part(replace(split_part(name,'/',2),'.webp',''),'/',1)::uuid)
           or private.is_workspace_admin(private.team_workspace(split_part(replace(split_part(name,'/',2),'.webp',''),'/',1)::uuid))))
 ));

 drop policy if exists avatars_delete on storage.objects;
 create policy avatars_delete on storage.objects for delete to authenticated
 using(bucket_id='avatars' and (
  (name ~ '^user/[a-f0-9-]{36}\.webp$' and split_part(name,'/',2)=''||auth.uid()||'.webp')
  or (name ~ '^workspace/[a-f0-9-]{36}\.webp$'
      and private.is_workspace_admin(split_part(replace(split_part(name,'/',2),'.webp',''),'/',1)::uuid))
  or (name ~ '^team/[a-f0-9-]{36}\.webp$'
      and (private.is_team_coach(split_part(replace(split_part(name,'/',2),'.webp',''),'/',1)::uuid)
           or private.is_workspace_admin(private.team_workspace(split_part(replace(split_part(name,'/',2),'.webp',''),'/',1)::uuid))))
 ));

end $$;

-- 3. Version fortschreiben. Die Funktion steht außerhalb des Storage-Blocks,
-- weil der lokale Aufbau kein storage-Schema hat; fehlt der Trigger dort, wird
-- sie nie aufgerufen. NEW ist bei DELETE nicht auswertbar, deshalb wird der
-- Bucket im Trigger selbst geprüft statt in einer WHEN-Bedingung.
create or replace function private.touch_image_version() returns trigger
language plpgsql security definer set search_path='' as $$
declare parts text[];scope_key text;ref uuid;
begin
 if coalesce(new.bucket_id,old.bucket_id)<>'avatars' then return null; end if;
 parts:=string_to_array(coalesce(new.name,old.name),'/');
 scope_key:=parts[1];
 if scope_key not in('user','workspace','team') then return null; end if;
 -- Ein Name außerhalb des erwarteten Musters darf die Version nicht stören.
 begin
  ref:=split_part(parts[2],'.webp',1)::uuid;
 exception when others then return null;
 end;
 if tg_op='DELETE' then
  delete from public.image_versions where scope=scope_key and ref_id=ref;
 else
  -- Zwei Wechsel in derselben Transaktion sollen trotzdem eine neue Version
  -- ergeben; deshalb mindestens eine Mikrosekunde Abstand.
  insert into public.image_versions(scope,ref_id,updated_at)
   values(scope_key,ref,greatest(clock_timestamp(),(select updated_at from public.image_versions where scope=scope_key and ref_id=ref)::timestamptz+interval '1 microsecond'))
   on conflict(scope,ref_id) do update set updated_at=excluded.updated_at;
 end if;
 return null;
end $$;

revoke all on function private.touch_image_version() from public,anon,authenticated;

do $fn$
begin
 if to_regclass('storage.objects') is null then return; end if;
 drop trigger if exists avatars_version on storage.objects;
 create trigger avatars_version after insert or update or delete on storage.objects
 for each row execute function private.touch_image_version();
end $fn$;
