-- Datenexport des eigenen Kontos als Maschinen lesbare Datei (DSGVO).
--
-- Die Funktion liefert ausschließlich die Daten der angemeldeten Person
-- (auth.uid()) und nimmt dafür keine Kennung entgegen. Sie läuft als security
-- definer, weil einige Bereiche für die Anwendungsrolle absichtlich nicht
-- lesbar sind: die E-Mail-Adresse in auth.users (für Einladungen und
-- Versandprotokoll), mail_log und image_versions. Fremde Zeilen werden nicht
-- über RLS, sondern über die feste Bedingung auf auth.uid() ausgeschlossen.
--
-- Bewusst nicht enthalten:
-- * Antworten anderer Personen auf eigene Termine (fremde Namen und Notizen),
-- * Einladungen, die die Person an Dritte verschickt hat (fremde E-Mail-Adressen),
-- * private.ai_requests (nur Kennzahlen und Fingerprint, kein Inhalt),
-- * public.player_login_requests (nur Hashes, nach einem Tag gelöscht),
-- * Passwörter, Sitzungstoken und App-Metadaten.
-- Das Profil (Name, Telefon, Sichtbarkeit, Benachrichtigung) liegt in den
-- Auth-Metadaten und wird vom Worker aus der bestätigten Sitzung ergänzt.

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

  'exercises', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',e.id,'workspaceId',e.workspace_id,'workspaceName',w.name,'payload',e.payload,
     'createdAt',e.created_at,'reviewed',e.reviewed,'reviewedAt',e.reviewed_at,'reviewedBy',e.reviewed_by)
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
