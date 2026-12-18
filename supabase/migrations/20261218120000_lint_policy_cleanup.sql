-- Linter-Befunde vom 18. Dezember 2026, ohne Verhaltensänderung:
-- 1) team_member_create rief auth.uid() pro Zeile auf; (select auth.uid()) wird einmal je Abfrage ausgewertet.
-- 2) invitation_admin_read und invitation_creator_read waren zwei permissive SELECT-Policies
--    derselben Rolle auf club_invitations; jetzt eine Policy mit derselben ODER-Bedingung.

drop policy if exists team_member_create on public.team_members;
create policy team_member_create on public.team_members for insert to authenticated
 with check(
  private.is_workspace_member(private.team_workspace(team_members.team_id),team_members.user_id)
  and (
   private.is_workspace_admin(private.team_workspace(team_members.team_id))
   or (team_members.role='player' and private.is_team_coach(team_members.team_id))
   or (team_members.role='coach' and team_members.user_id=(select auth.uid())
       and exists(select 1 from public.teams t where t.id=team_members.team_id and t.created_by=(select auth.uid())))
  )
 );

drop policy if exists invitation_admin_read on public.club_invitations;
drop policy if exists invitation_creator_read on public.club_invitations;
create policy invitation_read on public.club_invitations for select to authenticated
 using(
  created_by=(select auth.uid())
  or workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()) and role in('owner','admin'))
 );
