-- Taktikbretter und Aufstellungen anheften.
-- pinned_at null = nicht angeheftet. Ändern darf pinnend nur der Ersteller;
-- die bestehenden Update-Policies der Tabellen prüfen created_by.
alter table public.tactic_boards add column pinned_at timestamptz;
alter table public.lineups add column pinned_at timestamptz;
grant update(pinned_at) on public.tactic_boards to authenticated;
grant update(pinned_at) on public.lineups to authenticated;
