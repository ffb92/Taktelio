-- Entfernt die Kennzeichnung „fachlich geprüft“ wieder.
-- Die Prüfspalten reviewed, reviewed_at und reviewed_by, der zugehörige
-- Trigger, die Funktion und der Constraint fallen weg. Die Insert-Policy für
-- eigene Übungen verlangte payload->>'status' = 'unreviewed' und verwies auf
-- die Prüfspalten; status ist nicht mehr Teil des Übungsobjekts, daher prüft
-- die Policy nur noch Eigentümer und Verein.

drop trigger if exists exercises_reset_review on public.exercises;
drop function if exists public.reset_exercise_review();

drop policy if exists draft_create on public.exercises;

alter table public.exercises drop constraint if exists exercises_review_state;
alter table public.exercises drop column if exists reviewed;
alter table public.exercises drop column if exists reviewed_at;
alter table public.exercises drop column if exists reviewed_by;

create policy draft_create on public.exercises for insert to authenticated
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
 );

-- Auch die Update-Policy verlangte den alten status-Wert; Inhalte ohne status
-- müssen weiter bearbeitbar bleiben, solange die Person Eigentümerin ist.
drop policy if exists exercise_update on public.exercises;
create policy exercise_update on public.exercises for update to authenticated
 using(workspace_id is not null and created_by=(select auth.uid()))
 with check(
  workspace_id is not null
  and created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
 );

-- Der Datenexport darf die entfernten Spalten nicht mehr lesen; Funktion neu aus
-- 20261227121000_tactics_account.sql übernommen, ohne Prüf-Felder.
create or replace function private.export_user_data()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 v_email text;
begin
 if uid is null then raise exception 'Bitte anmelden.'; end if;
 select lower(btrim(coalesce(email,''))) into v_email from auth.users where id=uid;

 return jsonb_build_object(
  'ownedWorkspaces', coalesce((
   select jsonb_agg(jsonb_build_object('id',w.id,'name',w.name,'tier',w.tier,'createdAt',w.created_at)
    order by w.created_at,w.id)
   from public.workspaces w where w.owner_id=uid
  ),'[]'::jsonb),

  'memberships', coalesce((
   select jsonb_agg(jsonb_build_object('workspaceId',m.workspace_id,'workspaceName',w.name,'role',m.role)
    order by w.name,m.workspace_id)
   from public.memberships m join public.workspaces w on w.id=m.workspace_id
   where m.user_id=uid
  ),'[]'::jsonb),

  'teams', coalesce((
   select jsonb_agg(jsonb_build_object('teamId',tm.team_id,'teamName',t.name,'workspaceId',t.workspace_id,'role',tm.role,'joinedAt',tm.joined_at)
    order by t.name,tm.team_id)
   from public.team_members tm join public.teams t on t.id=tm.team_id
   where tm.user_id=uid
  ),'[]'::jsonb),

  -- Nur Einladungen, die an die eigene Adresse gingen oder von der Person
  -- angenommen wurden. Die eingeladene Adresse erscheint nur, wenn sie der
  -- eigenen Adresse entspricht.
  'clubInvitations', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',i.id,'workspaceId',i.workspace_id,'workspaceName',w.name,
     'invitedEmail',case when v_email<>'' and lower(i.email)=v_email then i.email else null end,
     'role',i.role,'teamId',i.team_id,'createdAt',i.created_at,'expiresAt',i.expires_at,
     'acceptedAt',i.accepted_at,'revokedAt',i.revoked_at)
    order by i.created_at,i.id)
   from public.club_invitations i join public.workspaces w on w.id=i.workspace_id
   where i.accepted_by=uid or (v_email<>'' and lower(i.email)=v_email)
  ),'[]'::jsonb),

  'trainingPlans', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',p.id,'workspaceId',p.workspace_id,'workspaceName',w.name,'teamId',p.team_id,'teamName',t.name,
     'payload',p.payload,'createdAt',p.created_at,'updatedAt',p.updated_at)
    order by p.created_at,p.id)
   from public.training_plans p
   join public.workspaces w on w.id=p.workspace_id
   left join public.teams t on t.id=p.team_id
   where p.created_by=uid
  ),'[]'::jsonb),

  'tacticBoards', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',b.id,'name',b.name,'teamId',b.team_id,'formation',b.formation,'diagram',b.diagram,
     'createdAt',b.created_at,'updatedAt',b.updated_at)
    order by b.created_at,b.id)
   from public.tactic_boards b where b.created_by=uid
  ),'[]'::jsonb),

  'lineups', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',l.id,'name',l.name,'teamId',l.team_id,'formation',l.formation,'slots',l.slots,
     'createdAt',l.created_at,'updatedAt',l.updated_at)
    order by l.created_at,l.id)
   from public.lineups l where l.created_by=uid
  ),'[]'::jsonb),

  'exercises', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',e.id,'workspaceId',e.workspace_id,'workspaceName',w.name,'payload',e.payload,
     'createdAt',e.created_at)
    order by e.created_at,e.id)
   from public.exercises e left join public.workspaces w on w.id=e.workspace_id
   where e.created_by=uid
  ),'[]'::jsonb),

  'events', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',e.id,'workspaceId',e.workspace_id,'workspaceName',w.name,'teamId',e.team_id,'teamName',t.name,
     'seriesId',e.series_id,'trainingPlanId',e.training_plan_id,'kind',e.kind,'title',e.title,
     'startsAt',e.starts_at,'endsAt',e.ends_at,'meetAt',e.meet_at,'location',e.location,'notes',e.notes,
     'responseDeadline',e.response_deadline,'cancelledAt',e.cancelled_at,'createdAt',e.created_at,'updatedAt',e.updated_at)
    order by e.starts_at,e.id)
   from public.events e
   join public.workspaces w on w.id=e.workspace_id
   left join public.teams t on t.id=e.team_id
   where e.created_by=uid
  ),'[]'::jsonb),

  'eventSeries', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',s.id,'workspaceId',s.workspace_id,'workspaceName',w.name,'teamId',s.team_id,'teamName',t.name,
     'kind',s.kind,'title',s.title,'location',s.location,'notes',s.notes,'frequency',s.frequency,
     'weekday',s.weekday,'startsOn',s.starts_on,'endsOn',s.ends_on,'startsTime',s.starts_time,
     'timeZone',s.time_zone,'durationMinutes',s.duration_minutes,'meetOffsetMinutes',s.meet_offset_minutes,
     'responseOffsetMinutes',s.response_offset_minutes,'endedAt',s.ended_at,'createdAt',s.created_at,'updatedAt',s.updated_at)
    order by s.created_at,s.id)
   from public.event_series s
   join public.workspaces w on w.id=s.workspace_id
   left join public.teams t on t.id=s.team_id
   where s.created_by=uid
  ),'[]'::jsonb),

  'eventResponses', coalesce((
   select jsonb_agg(jsonb_build_object(
     'eventId',r.event_id,'eventTitle',e.title,'startsAt',e.starts_at,'teamName',t.name,
     'status',r.status,'note',r.note,'updatedAt',r.updated_at)
    order by e.starts_at,r.event_id)
   from public.event_responses r
   join public.events e on e.id=r.event_id
   join public.teams t on t.id=e.team_id
   where r.user_id=uid
  ),'[]'::jsonb),

  'exerciseReports', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',r.id,'exerciseId',r.exercise_id,'exerciseTitle',r.exercise_title,'category',r.category,
     'message',r.message,'contact',r.contact,'status',r.status,'workspaceId',r.workspace_id,'createdAt',r.created_at)
    order by r.created_at,r.id)
   from public.exercise_reports r where r.created_by=uid
  ),'[]'::jsonb),

  'notificationPreferences', (
   select jsonb_build_object('emailNotificationsEnabled',n.email_notifications_enabled,'updatedAt',n.updated_at)
   from public.notification_preferences n where n.user_id=uid
  ),

  -- Versandprotokoll an die eigene Adresse; Fehlertexte und Empfängerfeld
  -- bleiben draußen.
  'emailLog', coalesce((
   select jsonb_agg(jsonb_build_object(
     'template',l.template,'status',l.status,'attempts',l.attempts,'eventId',l.event_id,
     'createdAt',l.created_at,'sentAt',l.sent_at)
    order by l.created_at,l.id)
   from public.mail_log l
   where v_email<>'' and lower(l.recipient)=v_email
  ),'[]'::jsonb),

  'avatar', (
   select jsonb_build_object('updatedAt',v.updated_at)
   from public.image_versions v where v.scope='user' and v.ref_id=uid
  )
 );
end $$;

create or replace function public.export_user_data()
returns jsonb language sql security invoker set search_path='' as $$ select private.export_user_data() $$;

revoke all on function private.export_user_data(),public.export_user_data() from public,anon;
grant execute on function private.export_user_data(),public.export_user_data() to authenticated;
