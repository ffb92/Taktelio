-- Profil-Ausbau: Vereinsübertragung, weiches Löschen und Ausschluss gelöschter
-- Konten aus Roster und Mitgliederliste.
--
-- Entscheidung des Vereins am 5. Dezember 2026:
-- * Ein Inhaber kann sein Konto erst löschen, nachdem er den Verein an eine
--   andere Person als Inhaber übergeben hat. Es gibt keine Vereinslöschung.
-- * Die Kontolöschung ist weich: Profil, Name und Telefon werden geleert,
--   Sitzungen beendet, das Konto als gelöscht markiert. Das Auth-Konto bleibt
--   technisch bestehen, bis ein eigener Beschluss die harte Löschung regelt.

-- 1. Übertragung. Nur der bisherige Inhaber darf übertragen. Ziel muss aktives
-- Mitglied desselben Vereins sein.
--
-- Die Inhaberzeile verweist per zusammengesetztem Fremdschlüssel auf
-- workspaces.owner_id. Deshalb ist die Reihenfolge zwingend: alte Inhaberzeile
-- entfernen, owner_id umschreiben, neue Inhaberzeile anlegen, altes Konto auf
-- trainer setzen. Alles in einer Transaktion, damit der Verein keinen Moment
-- ohne handlungsfähige Inhaberschaft in der Sicht der Anwendung steht.
create or replace function private.transfer_workspace_owner(wid uuid, new_owner uuid)
returns void language plpgsql security definer set search_path='' as $$
declare old_owner uuid;
begin
 if auth.uid() is null then raise exception 'Bitte anmelden'; end if;
 if new_owner=auth.uid() then raise exception 'Der Verein muss an eine andere Person übergeben werden.'; end if;
 select owner_id into old_owner from public.workspaces where id=wid;
 if old_owner is null then raise exception 'Verein nicht gefunden.'; end if;
 if old_owner<>auth.uid() then raise exception 'Nur der Vereinsinhaber kann den Verein übergeben.'; end if;
 if not exists(select 1 from public.memberships where workspace_id=wid and user_id=new_owner) then
  raise exception 'Die Person ist kein Mitglied dieses Vereins.';
 end if;
 if exists(select 1 from auth.users where id=new_owner and raw_user_meta_data->>'taktelio_deleted_at' is not null) then
  raise exception 'Ein gelöschtes Konto kann den Verein nicht übernehmen.';
 end if;
 delete from public.memberships where workspace_id=wid and user_id=old_owner;
 update public.workspaces set owner_id=new_owner where id=wid;
 -- Die Person ist meist schon Mitglied. Nach dem Wechsel von owner_id darf ihre
 -- vorhandene Zeile zur Inhaberzeile werden, sonst entsteht ein Doppeleintrag.
 insert into public.memberships(workspace_id,user_id,role) values(wid,new_owner,'owner')
  on conflict(workspace_id,user_id) do update set role='owner';
 insert into public.memberships(workspace_id,user_id,role) values(wid,old_owner,'trainer');
end $$;

create or replace function public.transfer_workspace_owner(wid uuid, new_owner uuid)
returns void language sql security invoker set search_path='' as $$ select private.transfer_workspace_owner(wid,new_owner) $$;

revoke all on function private.transfer_workspace_owner(uuid,uuid),public.transfer_workspace_owner(uuid,uuid) from public,anon;
grant execute on function private.transfer_workspace_owner(uuid,uuid),public.transfer_workspace_owner(uuid,uuid) to authenticated;

-- 2. Was muss vor der Löschung geklärt sein? Die App zeigt diese Punkte, statt
-- die Löschung erst am Server scheitern zu lassen.
create or replace function private.account_deletion_status()
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid; owned jsonb;
begin
 uid=auth.uid();
 if uid is null then raise exception 'Bitte anmelden'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'name',w.name) order by w.name),'[]'::jsonb)
  into owned from public.workspaces w where w.owner_id=uid;
 return jsonb_build_object('ownedClubs',owned);
end $$;

create or replace function public.account_deletion_status()
returns jsonb language sql security invoker set search_path='' as $$ select private.account_deletion_status() $$;

revoke all on function private.account_deletion_status(),public.account_deletion_status() from public,anon;
grant execute on function private.account_deletion_status(),public.account_deletion_status() to authenticated;

-- 3. Weiches Löschen. Die Markierung steht in den Auth-Metadaten, damit das
-- Konto weiterhin anmeldbar bleibt, aber nirgends mehr als Person erscheint.
-- Ein Inhaber verschwindet erst nach erfolgreicher Übertragung, sonst bleibt
-- der Verein ohne handlungsfähige Inhaberschaft zurück.
create or replace function private.soft_delete_account()
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid;
begin
 uid=auth.uid();
 if uid is null then raise exception 'Bitte anmelden'; end if;
 if exists(select 1 from public.workspaces where owner_id=uid) then
  raise exception 'Übertrage zuerst deine Vereine an eine andere Person.';
 end if;
 update auth.users set raw_user_meta_data=
  coalesce(raw_user_meta_data,'{}'::jsonb)
   - 'taktelio_profile' - 'taktelio_visibility'
   || jsonb_build_object('taktelio_deleted_at',now())
  where id=uid;
end $$;

create or replace function public.soft_delete_account()
returns void language sql security invoker set search_path='' as $$ select private.soft_delete_account() $$;

revoke all on function private.soft_delete_account(),public.soft_delete_account() from public,anon;
grant execute on function private.soft_delete_account(),public.soft_delete_account() to authenticated;

-- 4. Gelöschte Konten verschwinden aus Roster und Mitgliederliste. Die Zeilen
-- bleiben erhalten, damit Termine und Rückmeldungen unverändert bleiben. Die
-- Bezeichnung ist neutral und verrät keinen früheren Namen.
--
-- workspace_roster erhält eine zusätzliche Spalte; die Rückgabeform lässt sich
-- nicht per replace ändern, deshalb drop/create für beide Funktionen.
drop function if exists public.workspace_roster(uuid);
drop function if exists private.workspace_roster(uuid);

create function private.workspace_roster(wid uuid)
returns table(team_id uuid,user_id uuid,name text,email text,phone text,team_role text,deleted boolean)
language plpgsql security definer set search_path='' as $$
declare actor_role text;
begin
 if auth.uid() is null then raise exception 'Bitte anmelden'; end if;
 select m.role into actor_role from public.memberships m
  where m.workspace_id=wid and m.user_id=auth.uid();
 if actor_role is null then raise exception 'Keine Berechtigung'; end if;
 return query
  select tm.team_id,tm.user_id,
   case when u.raw_user_meta_data->>'taktelio_deleted_at' is not null then 'Gelöschtes Mitglied'
        else coalesce(
         nullif(left(trim(u.raw_user_meta_data->'taktelio_profile'->>'displayName'),80),''),
         nullif(left(trim(concat_ws(' ',u.raw_user_meta_data->'taktelio_profile'->>'firstName',u.raw_user_meta_data->'taktelio_profile'->>'lastName')),161),''),
         nullif(split_part(coalesce(u.email,''),'@',1),''),
         'Mitglied')::text end,
   case when u.raw_user_meta_data->>'taktelio_deleted_at' is not null then null
        when actor_role in('owner','admin','trainer') and private.is_team_coach(tm.team_id) then u.email::text
        when actor_role in('owner','admin') then u.email::text
        else null end,
   case when u.raw_user_meta_data->>'taktelio_deleted_at' is not null then null
        when tm.user_id=auth.uid()
          or private.is_team_coach(tm.team_id)
          or actor_role in('owner','admin')
          or u.raw_user_meta_data->'taktelio_visibility'->>'phone'='clubs'
        then nullif(left(trim(u.raw_user_meta_data->'taktelio_profile'->>'phone'),40),'')
        else null end,
   tm.role,
   u.raw_user_meta_data->>'taktelio_deleted_at' is not null
  from public.team_members tm
  join public.teams t on t.id=tm.team_id
  join auth.users u on u.id=tm.user_id
  where t.workspace_id=wid
   and (actor_role in('owner','admin') or private.is_team_member(tm.team_id))
  order by tm.role,u.email;
end $$;

revoke all on function private.workspace_roster(uuid) from public,anon;
grant execute on function private.workspace_roster(uuid) to authenticated;

create function public.workspace_roster(wid uuid)
returns table(team_id uuid,user_id uuid,name text,email text,phone text,team_role text,deleted boolean)
language sql security invoker set search_path='' as $$ select * from private.workspace_roster(wid) $$;

revoke all on function public.workspace_roster(uuid) from public,anon;
grant execute on function public.workspace_roster(uuid) to authenticated;

-- club_members: gelöschte Konten werden nicht mehr als Mitglied angezeigt.
-- Auch hier ändert sich nur der Inhalt, nicht die Rückgabeform.
create or replace function private.club_members(wid uuid) returns table(user_id uuid,email text,role text) language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Bitte anmelden'; end if;
 if not exists(select 1 from public.memberships m where m.workspace_id=wid and m.user_id=auth.uid() and m.role in('owner','admin')) then
  raise exception 'Keine Berechtigung';
 end if;
 return query
  select m.user_id,
   case when u.raw_user_meta_data->>'taktelio_deleted_at' is not null then 'Gelöschtes Mitglied' else u.email::text end,
   m.role
  from public.memberships m
  join auth.users u on u.id=m.user_id
  where m.workspace_id=wid
  order by m.role,u.email;
end $$;

revoke all on function private.club_members(uuid) from public,anon;
grant execute on function private.club_members(uuid) to authenticated;
