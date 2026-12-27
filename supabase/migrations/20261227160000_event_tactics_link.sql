-- Termine mit einer Aufstellung oder einem Taktikboard verknüpfen.
-- Die Verknüpfung hängt am Termin und ist für alle sichtbar, die Taktik sehen
-- dürfen (Trainer der Mannschaft, Vereinsadmins, Ersteller). Wird das
-- Taktik-Element gelöscht, bleibt der Termin bestehen und die Verknüpfung
-- wird geleert.
alter table public.events
 add column tactic_board_id uuid references public.tactic_boards(id) on delete set null,
 add column lineup_id uuid references public.lineups(id) on delete set null;
grant insert(tactic_board_id,lineup_id) on public.events to authenticated;
grant update(tactic_board_id,lineup_id) on public.events to authenticated;
create index events_tactic_board on public.events(tactic_board_id)
 where tactic_board_id is not null;
create index events_lineup on public.events(lineup_id)
 where lineup_id is not null;

-- Die Datenbank prüft die Sichtbarkeit selbst: nur eigene, für die Mannschaft
-- geteilte oder als Administrator lesbare Einträge desselben Vereins.
create function private.check_event_tactics() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.tactic_board_id is not null and not exists(
  select 1 from public.tactic_boards b
  where b.id=new.tactic_board_id and b.workspace_id=new.workspace_id
   and ((b.created_by=auth.uid() and exists(
          select 1 from public.memberships m
          where m.workspace_id=new.workspace_id and m.user_id=auth.uid()))
     or (b.team_id is not null and private.team_workspace(b.team_id)=new.workspace_id
         and private.is_team_coach(b.team_id))
     or private.is_workspace_admin(new.workspace_id))
 ) then
  raise exception 'Taktikboard nicht gefunden';
 end if;
 if new.lineup_id is not null and not exists(
  select 1 from public.lineups l
  where l.id=new.lineup_id and l.workspace_id=new.workspace_id
   and ((l.created_by=auth.uid() and exists(
          select 1 from public.memberships m
          where m.workspace_id=new.workspace_id and m.user_id=auth.uid()))
     or (l.team_id is not null and private.team_workspace(l.team_id)=new.workspace_id
         and private.is_team_coach(l.team_id))
     or private.is_workspace_admin(new.workspace_id))
 ) then
  raise exception 'Aufstellung nicht gefunden';
 end if;
 return new;
end $$;

create trigger event_tactics_ownership before insert or update of tactic_board_id,lineup_id on public.events
 for each row execute function private.check_event_tactics();

revoke all on function private.check_event_tactics() from public,anon;
