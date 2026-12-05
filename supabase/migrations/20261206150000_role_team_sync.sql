-- Rollenwechsel wirkt jetzt auch auf die Mannschaftsrechte.
--
-- Bisher änderte set_member_role nur memberships.role. Ein Trainer, der zum
-- Spieler herabgestuft wurde, behielt seine coach-Zeile in team_members und
-- durfte weiter Termine verwalten. Umgekehrt wird beim Aufstieg zum Trainer
-- nichts automatisch zugeordnet: Welche Mannschaft jemand betreut, entscheidet
-- weiterhin ein Administrator bewusst.
--
-- Die Funktion selbst ist seit 20261206140000 vorhanden; hier wird sie um den
-- Aufräumschritt ergänzt.

create or replace function private.set_member_role(wid uuid, member uuid, new_role text)
returns void language plpgsql security definer set search_path='' as $$
declare actor_role text; target_role text;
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
 -- Als Spieler darf niemand mehr eine Mannschaft dieses Vereins betreuen.
 -- Mannschaftsrollen in anderen Vereinen bleiben unberührt.
 if new_role='player' then
  delete from public.team_members tm
   using public.teams t
   where tm.team_id=t.id and t.workspace_id=wid and tm.user_id=member and tm.role='coach';
 end if;
end $$;

revoke all on function private.set_member_role(uuid,uuid,text) from public,anon;
grant execute on function private.set_member_role(uuid,uuid,text) to authenticated;
