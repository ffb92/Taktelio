-- Vereinsverwaltung: Rolle ändern und Mitglied entfernen.
--
-- Bisher ließ sich eine Mitgliedschaft nur beim Beitritt anlegen; eine falsche
-- Rollenwahl blieb dauerhaft bestehen. Jetzt dürfen Inhaber und Administratoren
-- eine Vereinsrolle ändern oder jemanden aus dem Verein entfernen.
--
-- Regeln:
-- * Nur owner/admin des Vereins handeln.
-- * Die eigene Rolle lässt sich nicht ändern und man kann sich nicht selbst
--   entfernen (sonst sperrt man sich ohne Not aus).
-- * Der Verein muss immer genau einen Inhaber haben: Der Inhaber kann seine
--   Inhaberschaft nur über die Übergabe wechseln, und kein anderer darf die
--   Inhaberzeile anfassen.
-- * Mitgliedschaften mit erzeugten Inhalten bleiben: Entfernen löscht nur die
--   Mitgliedschaft und die Mannschaftsrollen, keine Termine, Pläne oder
--   Rückmeldungen. Das Auth-Konto der Person bleibt bestehen.
-- * club_members liefert zusätzlich die Mannschaften, damit die Vereinsseite
--   zeigen kann, wo jemand eingetragen ist.

create or replace function private.set_member_role(wid uuid, member uuid, new_role text)
returns void language plpgsql security definer set search_path='' as $$
declare actor_role text; target_role text; owner_id uuid;
begin
 if auth.uid() is null then raise exception 'Bitte anmelden'; end if;
 if new_role not in('owner','admin','trainer','player') then raise exception 'Ungültige Rolle'; end if;
 select m.role into actor_role from public.memberships m
  where m.workspace_id=wid and m.user_id=auth.uid();
 if actor_role not in('owner','admin') then raise exception 'Nur Inhaber und Administratoren verwalten Mitglieder'; end if;
 select m.role into target_role from public.memberships m
  where m.workspace_id=wid and m.user_id=member;
 if target_role is null then raise exception 'Person ist kein Mitglied dieses Vereins'; end if;
 if member=auth.uid() then raise exception 'Die eigene Rolle lässt sich nicht ändern'; end if;
 -- Die Inhaberzeile hängt am Verein. Rollenwechsel und Übergabe sind getrennt.
 if target_role='owner' or new_role='owner' then
  raise exception 'Die Inhaberschaft wechselt nur über die Übergabe';
 end if;
 update public.memberships set role=new_role where workspace_id=wid and user_id=member;
 end $$;

create or replace function public.set_member_role(wid uuid, member uuid, new_role text)
returns void language sql security invoker set search_path='' as $$ select private.set_member_role(wid,member,new_role) $$;

create or replace function private.remove_member(wid uuid, member uuid)
returns void language plpgsql security definer set search_path='' as $$
declare actor_role text; target_role text;
begin
 if auth.uid() is null then raise exception 'Bitte anmelden'; end if;
 select m.role into actor_role from public.memberships m
  where m.workspace_id=wid and m.user_id=auth.uid();
 if actor_role not in('owner','admin') then raise exception 'Nur Inhaber und Administratoren entfernen Mitglieder'; end if;
 select m.role into target_role from public.memberships m
  where m.workspace_id=wid and m.user_id=member;
 if target_role is null then raise exception 'Person ist kein Mitglied dieses Vereins'; end if;
 if member=auth.uid() then raise exception 'Man kann sich nicht selbst entfernen'; end if;
 if target_role='owner' then raise exception 'Der Inhaber kann den Verein nur übergeben, nicht entfernt werden'; end if;
 -- Mannschaftsrollen in diesem Verein zuerst; andere Vereine bleiben unberührt.
 delete from public.team_members tm
  using public.teams t
  where tm.team_id=t.id and t.workspace_id=wid and tm.user_id=member;
 delete from public.memberships where workspace_id=wid and user_id=member;
end $$;

create or replace function public.remove_member(wid uuid, member uuid)
returns void language sql security invoker set search_path='' as $$ select private.remove_member(wid,member) $$;

revoke all on function private.set_member_role(uuid,uuid,text),private.remove_member(uuid,uuid) from public,anon;
revoke all on function public.set_member_role(uuid,uuid,text),public.remove_member(uuid,uuid) from public,anon;
grant execute on function private.set_member_role(uuid,uuid,text),private.remove_member(uuid,uuid) to authenticated;
grant execute on function public.set_member_role(uuid,uuid,text),public.remove_member(uuid,uuid) to authenticated;

-- 2. Mitgliederliste um die Mannschaften erweitern. Die Rückgabeform ändert
-- sich, deshalb drop/create für beide Funktionen.
drop function if exists public.club_members(uuid);
drop function if exists private.club_members(uuid);

create function private.club_members(wid uuid)
returns table(user_id uuid,email text,role text,teams text[])
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(
  select 1 from public.memberships actor
   where actor.workspace_id=wid and actor.user_id=auth.uid() and actor.role in('owner','admin')
 ) then raise exception 'Keine Berechtigung'; end if;
 return query
  select m.user_id,
   case when u.raw_user_meta_data->>'taktelio_deleted_at' is not null
        then 'Gelöschtes Mitglied' else u.email::text end,
   m.role,
   coalesce(
    (select array_agg(t.name order by t.name)
      from public.team_members tm join public.teams t on t.id=tm.team_id
      where t.workspace_id=wid and tm.user_id=m.user_id),
    '{}'::text[])
  from public.memberships m
  join auth.users u on u.id=m.user_id
  where m.workspace_id=wid
  order by m.role,u.email;
end $$;

create function public.club_members(wid uuid)
returns table(user_id uuid,email text,role text,teams text[])
language sql security invoker set search_path='' as $$ select * from private.club_members(wid) $$;

revoke all on function private.club_members(uuid),public.club_members(uuid) from public,anon;
grant execute on function private.club_members(uuid),public.club_members(uuid) to authenticated;
