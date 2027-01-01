-- Mannschaftskasse: ein Kassenwart ohne team_members-Eintrag muss seine
-- Mannschaft und deren Spieler sehen koennen, sonst bleibt die Kasse fuer die
-- Kernrolle leer. Die Policies aus 20261122170000_team_coach_scope.sql werden
-- unveraendert neu angelegt und um private.has_team_permission(...,'cash.write') erweitert.
-- Rechte unveraendert, keine Grants.
--
-- Voraussetzung: supabase/migrations/20270101130000_berechtigungen.sql
-- (private.has_team_permission existiert bereits).
--
-- Rueckbau: beide Policies in der Fassung aus
-- 20261122170000_team_coach_scope.sql neu anlegen.

-- 1. Mannschaften: sichtbar fuer Administratoren, eigene Mannschaften und
-- Mannschaften mit Kassenwart-Recht.
drop policy if exists team_read on public.teams;
create policy team_read on public.teams for select to authenticated
 using(private.is_workspace_admin(workspace_id) or private.is_team_member(id) or private.has_team_permission(id,'cash.write'));

-- 2. Mannschaftsmitglieder: eigene Mannschaften und Mannschaften mit
-- Kassenwart-Recht.
drop policy if exists team_member_read on public.team_members;
create policy team_member_read on public.team_members for select to authenticated
 using(
  private.is_team_member(team_id)
  or private.is_workspace_admin(private.team_workspace(team_id))
  or private.has_team_permission(team_id,'cash.write')
 );
