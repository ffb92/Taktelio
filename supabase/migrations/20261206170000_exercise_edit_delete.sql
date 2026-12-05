-- Eigene Übungen bearbeiten und löschen.
--
-- Bisher durfte man Übungen nur anlegen. Jetzt darf die Person ihre eigenen
-- Entwürfe im Verein ändern und löschen. Der gemeinsame Grundstock
-- (workspace_id null) und fremde Übungen bleiben unberührt. Der Status bleibt
-- 'unreviewed', damit niemand eine fachliche Freigabe vortäuscht.

grant update(payload) on public.exercises to authenticated;
grant delete on public.exercises to authenticated;

drop policy if exists exercise_update on public.exercises;
create policy exercise_update on public.exercises for update to authenticated
 using(workspace_id is not null and created_by=(select auth.uid()))
 with check(
  workspace_id is not null
  and created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and payload->>'status'='unreviewed'
 );

drop policy if exists exercise_delete on public.exercises;
create policy exercise_delete on public.exercises for delete to authenticated
 using(workspace_id is not null and created_by=(select auth.uid()));
