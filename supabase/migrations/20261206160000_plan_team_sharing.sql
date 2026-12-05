-- Trainingseinheiten gehören optional einer Mannschaft.
--
-- Entscheidung vom 6. Dezember 2026: Eine gespeicherte Einheit ist für alle
-- Trainer derselben Mannschaft sichtbar, nicht vereinsweit. Einheiten ohne
-- Mannschaft bleiben privat.
--
-- Lesen: Ersteller, Trainer der Mannschaft, Vereinsadministratoren.
-- Schreiben: weiterhin nur der Ersteller (geteilte Einheiten sind lesbar).
-- Der Fremdschlüssel setzt team_id beim Löschen einer Mannschaft auf null;
-- die Einheit bleibt dann privat beim Ersteller erhalten.

alter table public.training_plans add column team_id uuid references public.teams(id) on delete set null;
create index plans_team_updated on public.training_plans(team_id,updated_at desc);

drop policy if exists plan_read on public.training_plans;
create policy plan_read on public.training_plans for select to authenticated
 using(
  (created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())))
  or (team_id is not null and private.team_workspace(team_id)=workspace_id and private.is_team_coach(team_id))
  or private.is_workspace_admin(workspace_id)
 );

drop policy if exists plan_create on public.training_plans;
create policy plan_create on public.training_plans for insert to authenticated
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and (team_id is null or (private.team_workspace(team_id)=workspace_id
       and (private.is_team_coach(team_id) or private.is_workspace_admin(workspace_id))))
 );

-- Der Ersteller darf den Teambezug beim Speichern ändern. Die Datenbank prüft
-- dabei denselben Rahmen wie beim Anlegen.
drop policy if exists plan_update on public.training_plans;
create policy plan_update on public.training_plans for update to authenticated
 using(created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())))
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and (team_id is null or (private.team_workspace(team_id)=workspace_id
       and (private.is_team_coach(team_id) or private.is_workspace_admin(workspace_id))))
 );

grant update(payload, team_id) on public.training_plans to authenticated;
