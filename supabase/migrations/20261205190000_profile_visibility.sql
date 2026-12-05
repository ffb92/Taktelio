-- P-Profil: Telefonnummer im Anwesenheits-Roster mit Sichtbarkeit je Feld.
--
-- Sichtbar ist die Nummer für: die Person selbst, Trainer der Mannschaft und
-- Administratoren des Vereins. Zusätzlich gibt sie 'phone':'clubs' für alle
-- Personen der eigenen Mannschaften frei. Standard ist 'coaches'. Eine leere
-- Nummer wird nie ausgegeben.
--
-- Achtung: Die Signatur von workspace_roster ändert sich um eine Spalte.
-- Beide Funktionen (private und public) werden mit drop/create ersetzt, weil
-- Postgres die Rückgabeform von create or replace nicht ändern kann.

drop function if exists public.workspace_roster(uuid);
drop function if exists private.workspace_roster(uuid);

create function private.workspace_roster(wid uuid)
returns table(team_id uuid,user_id uuid,name text,email text,phone text,team_role text)
language plpgsql security definer set search_path='' as $$
declare actor_role text;
begin
 if auth.uid() is null then raise exception 'Bitte anmelden'; end if;
 select m.role into actor_role from public.memberships m
  where m.workspace_id=wid and m.user_id=auth.uid();
 if actor_role is null then raise exception 'Keine Berechtigung'; end if;
 return query
  select tm.team_id,tm.user_id,
   coalesce(
    nullif(left(trim(u.raw_user_meta_data->'taktelio_profile'->>'displayName'),80),''),
    nullif(left(trim(concat_ws(' ',u.raw_user_meta_data->'taktelio_profile'->>'firstName',u.raw_user_meta_data->'taktelio_profile'->>'lastName')),161),''),
    nullif(split_part(coalesce(u.email,''),'@',1),''),
    'Mitglied')::text,
   case when actor_role in('owner','admin','trainer') and private.is_team_coach(tm.team_id) then u.email::text
        when actor_role in('owner','admin') then u.email::text
        else null end,
   case when tm.user_id=auth.uid()
          or private.is_team_coach(tm.team_id)
          or actor_role in('owner','admin')
          or nullif(u.raw_user_meta_data->'taktelio_visibility'->>'phone','')='clubs'
        then nullif(left(trim(u.raw_user_meta_data->'taktelio_profile'->>'phone'),40),'')
        else null end,
   tm.role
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
returns table(team_id uuid,user_id uuid,name text,email text,phone text,team_role text)
language sql security invoker set search_path='' as $$ select * from private.workspace_roster(wid) $$;

revoke all on function public.workspace_roster(uuid) from public,anon;
grant execute on function public.workspace_roster(uuid) to authenticated;
