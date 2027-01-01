-- Sicherheitsfix zu private.remove_member: actor_role wird ueber
-- select ... into ermittelt und ist NULL, wenn die aufrufende Person nicht
-- Mitglied des Vereins wid ist. Der bisherige Vergleich
--   actor_role not in('owner','admin')
-- ergibt fuer NULL ebenfalls NULL und greift daher nicht; die Funktion lief
-- weiter und konnte Mitglieder fremder Vereine entfernen (security definer).
-- Die Pruefung schliesst NULL jetzt ausdruecklich aus.
--
-- Vorgaengerdefinition: supabase/migrations/20270101130000_berechtigungen.sql
-- (Zeilen 64-93), sonst unveraendert uebernommen.

create or replace function private.remove_member(wid uuid, member uuid)
returns void language plpgsql security definer set search_path='' as $$
declare actor_role text; target_role text;
begin
 if auth.uid() is null then raise exception 'Bitte anmelden'; end if;
 select m.role into actor_role from public.memberships m
  where m.workspace_id=wid and m.user_id=auth.uid();
 if actor_role is null or actor_role not in('owner','admin') then raise exception 'Nur Inhaber und Administratoren entfernen Mitglieder'; end if;
 select m.role into target_role from public.memberships m
  where m.workspace_id=wid and m.user_id=member;
 if target_role is null then raise exception 'Person ist kein Mitglied dieses Vereins'; end if;
 if member=auth.uid() then raise exception 'Man kann sich nicht selbst entfernen'; end if;
 if target_role='owner' then raise exception 'Der Inhaber kann den Verein nur übergeben, nicht entfernt werden'; end if;
 -- Mannschaftsrollen in diesem Verein zuerst; andere Vereine bleiben unberuehrt.
 delete from public.team_members tm
  using public.teams t
  where tm.team_id=t.id and t.workspace_id=wid and tm.user_id=member;
 delete from public.team_permissions tp
  using public.teams t
  where t.id=tp.team_id and t.workspace_id=wid and tp.user_id=member;
 delete from public.memberships where workspace_id=wid and user_id=member;
end $$;

create or replace function public.remove_member(wid uuid, member uuid)
returns void language sql security invoker set search_path='' as $$ select private.remove_member(wid,member) $$;

revoke all on function private.remove_member(uuid,uuid) from public,anon;
revoke all on function public.remove_member(uuid,uuid) from public,anon;
grant execute on function private.remove_member(uuid,uuid) to authenticated;
grant execute on function public.remove_member(uuid,uuid) to authenticated;
