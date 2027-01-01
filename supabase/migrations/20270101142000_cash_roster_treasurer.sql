-- Mannschaftskasse: Kassenwart braucht Spielernamen und Adressen der
-- Mannschaft, deren Kasse er fuehrt. workspace_roster liefert deshalb fuer
-- Kassenwarte zusaetzlich die Zeilen ihrer Mannschaft und deren E-Mail-Adressen.
--
-- Vorgaengerdefinition: private.workspace_roster(uuid) und der oeffentliche
-- Wrapper public.workspace_roster(uuid) aus
-- supabase/migrations/20261218213000_email_notification_optout.sql (Zeilen
-- 119-170), unveraendert uebernommen mit genau zwei Erweiterungen:
--   1. WHERE-Klausel: zusaetzlich or private.has_team_permission(tm.team_id,'cash.write')
--   2. E-Mail-CASE: zusaetzlich when private.has_team_permission(tm.team_id,'cash.write')
--      then u.email::text vor else null.
-- Telefon-Sichtbarkeit bleibt unveraendert.
--
-- Voraussetzung: supabase/migrations/20270101130000_berechtigungen.sql
-- (private.has_team_permission existiert bereits).
--
-- Rueckbau: beide Funktionen in der Fassung aus
-- 20261218213000_email_notification_optout.sql neu anlegen.

drop function if exists public.workspace_roster(uuid);
drop function if exists private.workspace_roster(uuid);

create function private.workspace_roster(wid uuid)
returns table(team_id uuid,user_id uuid,name text,email text,phone text,team_role text,deleted boolean,email_notifications_enabled boolean)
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
        when private.has_team_permission(tm.team_id,'cash.write') then u.email::text
        else null end,
   case when u.raw_user_meta_data->>'taktelio_deleted_at' is not null then null
        when tm.user_id=auth.uid()
          or private.is_team_coach(tm.team_id)
          or actor_role in('owner','admin')
          or u.raw_user_meta_data->'taktelio_visibility'->>'phone'='clubs'
        then nullif(left(trim(u.raw_user_meta_data->'taktelio_profile'->>'phone'),40),'')
        else null end,
   tm.role,
   u.raw_user_meta_data->>'taktelio_deleted_at' is not null,
   coalesce(np.email_notifications_enabled,true)
  from public.team_members tm
  join public.teams t on t.id=tm.team_id
  join auth.users u on u.id=tm.user_id
  left join public.notification_preferences np on np.user_id=tm.user_id
  where t.workspace_id=wid
   and (actor_role in('owner','admin') or private.is_team_member(tm.team_id) or private.has_team_permission(tm.team_id,'cash.write'))
  order by tm.role,u.email;
end $$;

revoke all on function private.workspace_roster(uuid) from public,anon;
grant execute on function private.workspace_roster(uuid) to authenticated;

create function public.workspace_roster(wid uuid)
returns table(team_id uuid,user_id uuid,name text,email text,phone text,team_role text,deleted boolean,email_notifications_enabled boolean)
language sql security invoker set search_path='' as $$ select * from private.workspace_roster(wid) $$;

revoke all on function public.workspace_roster(uuid) from public,anon;
grant execute on function public.workspace_roster(uuid) to authenticated;
