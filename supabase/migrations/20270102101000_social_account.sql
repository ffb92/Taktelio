-- Social Media: Logos und Hintergruende in Kontoloeschung und Datenexport.
--
-- private.purge_account_data(uuid) und private.export_user_data() samt
-- oeffentlichen security-invoker-Wrappern und Rechtezeilen woertlich aus
-- 20270102091000_team_penalties_account.sql uebernommen, ergaenzt um
-- public.social_logos und public.social_backgrounds. Zaehler im Purge:
-- social_logos_creator, social_backgrounds_creator; Export-Schluessel
-- socialLogos, socialBackgrounds.
-- Keine Tabellen- oder Policy-Aenderungen in dieser Datei.

-- 4. Kontoloeschung loescht team_permissions-Zeilen der Person und entkoppelt created_by.
create or replace function private.purge_account_data(p_user uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_email text;
 v_clubs jsonb;
 v_counts jsonb:='{}'::jsonb;
 n integer;
begin
 if p_user is null then raise exception 'Benutzer-ID fehlt.'; end if;

 -- 1. Inhaber-Sperre
 select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'name',w.name) order by w.name),'[]'::jsonb)
  into v_clubs from public.workspaces w where w.owner_id=p_user;
 if jsonb_array_length(v_clubs)>0 then
  raise exception 'Verein muss zuerst an eine andere Person übergeben werden.' using errcode='P0001';
 end if;

 select nullif(btrim(lower(u.email)),'') into v_email from auth.users u where u.id=p_user;

 -- 2. Zuordnungen und Rückmeldungen der Person
 delete from public.event_responses where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('event_responses',n);
 -- Zuerst team_permissions, damit der Trigger beim Loeschen der
 -- team_members-Zeilen die Zeilen nicht vorweg nimmt und der Zaehler stimmt.
 delete from public.team_permissions where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('team_permissions',n);
 delete from public.team_members where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('team_members',n);
 delete from public.memberships where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('memberships',n);
 delete from public.notification_preferences where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('notification_preferences',n);

 -- 3. Persönliche Trainingseinheiten
 delete from public.training_plans where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('training_plans',n);

 -- 3b. Persoenliche Taktikbretter und Aufstellungen
 delete from public.tactic_boards where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('tactic_boards',n);
 delete from public.lineups where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('lineups',n);

 -- 3c. Persoenliches Scouting
 delete from public.scouting_notes where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('scouting_notes',n);
 delete from public.scouting_players where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('scouting_players',n);

 -- 3d. Mannschaftskasse: eigene Chargen loeschen; Beitraege und Eintraege entkoppeln
 delete from public.team_fee_charges where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('team_fee_charges',n);
 -- Strafen der Person loeschen; Katalog und vergebene Strafen des Vereins
 -- bleiben, ihr Autor wird unten entkoppelt.
 delete from public.team_penalties where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('team_penalties',n);

 -- 4. Inhalte des Vereins bleiben, Autor wird entkoppelt
 update public.exercises set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('exercises',n);
 update public.teams set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('teams',n);
 update public.team_permissions set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('team_permissions_creator',n);
 update public.team_fees set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('team_fees_creator',n);
 update public.team_cash_entries set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('team_cash_entries_creator',n);
 update public.team_penalties set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('team_penalties_creator',n);
 update public.team_penalty_catalog set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('team_penalty_catalog_creator',n);
 update public.social_logos set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('social_logos_creator',n);
 update public.social_backgrounds set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('social_backgrounds_creator',n);
 update public.events set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('events',n);
 update public.event_series set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('event_series',n);
 update public.exercise_reports set created_by=null, contact=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('exercise_reports',n);
 update public.club_invitations set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('club_invitations_creator',n);
 update public.club_invitations set accepted_by=null where accepted_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('club_invitations_accepted_by',n);

 -- 5. Einladungen und Versandzeilen an die gelöschte Adresse
 if v_email is not null then
  delete from public.club_invitations where lower(email)=v_email;
  get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('club_invitations_email',n);
  delete from public.mail_log where lower(recipient)=v_email;
  get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('mail_log',n);
 end if;

 -- 6. KI-Abrechnung ohne Personenbezug und ohne Planinhalt
 update private.ai_requests set user_id=null, result=null where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('ai_requests',n);

 -- 7. Sicherheitsnetz Avatar-Version
 delete from public.image_versions where scope='user' and ref_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('image_versions',n);

 -- 8. Co-Trainer-Chatverlauf der Person
 delete from public.coach_messages m using public.coach_conversations c where m.conversation_id=c.id and c.user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('coach_messages',n);
 delete from public.coach_conversations where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('coach_conversations',n);

 return jsonb_build_object('ok',true,'userId',p_user,'emailFound',v_email is not null,'counts',v_counts);
end $$;

create or replace function public.purge_account_data(p_user uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select private.purge_account_data(p_user)
$$;

-- service_role darf den Purge aufrufen; der Wrapper ist security invoker
-- und braucht daher Zugriff auf das private Schema. anon/authenticated nicht.
grant usage on schema private to service_role;
revoke all on function private.purge_account_data(uuid),public.purge_account_data(uuid) from public,anon,authenticated;
grant execute on function private.purge_account_data(uuid),public.purge_account_data(uuid) to service_role;

-- 5. Datenexport nennt die team_permissions der Person als teamPermissions.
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

  'teamPermissions', coalesce((
   select jsonb_agg(jsonb_build_object('teamId',t.id,'teamName',t.name,'permission',tp.permission) order by t.name)
   from public.team_permissions tp join public.teams t on t.id=tp.team_id where tp.user_id=uid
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

  'scoutingPlayers', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',p.id,'workspaceId',p.workspace_id,'workspaceName',w.name,
     'name',p.name,'birthYear',p.birth_year,'position',p.position,'foot',p.foot,'heightCm',p.height_cm,
     'currentClub',p.current_club,'currentTeam',p.current_team,'phone',p.phone,'email',p.email,
     'socialMedia',p.social_media,'status',p.status,'rating',p.rating,'source',p.source,
     'sharedTeamId',p.shared_team_id,
     'notes',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',n.id,'date',n.observed_on,'opponent',n.opponent,'note',n.note,
        'createdAt',n.created_at,'updatedAt',n.updated_at)
       order by n.observed_on,n.id)
      from public.scouting_notes n where n.player_id=p.id),'[]'::jsonb),
     'createdAt',p.created_at,'updatedAt',p.updated_at)
    order by p.created_at,p.id)
   from public.scouting_players p join public.workspaces w on w.id=p.workspace_id
   where p.created_by=uid
  ),'[]'::jsonb),

  -- Mannschaftskasse: selbst angelegte Beitraege und Ein-/Ausgaben.
  'team_fees', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',f.id,'workspaceId',f.workspace_id,'workspaceName',w.name,'teamId',f.team_id,'teamName',t.name,
     'title',f.title,'amountCents',f.amount_cents,'season',f.season,'dueOn',f.due_on,
     'createdAt',f.created_at,'updatedAt',f.updated_at)
    order by f.created_at,f.id)
   from public.team_fees f
   join public.workspaces w on w.id=f.workspace_id
   left join public.teams t on t.id=f.team_id
   where f.created_by=uid
  ),'[]'::jsonb),

  'team_cash_entries', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',e.id,'workspaceId',e.workspace_id,'workspaceName',w.name,'teamId',e.team_id,'teamName',t.name,
     'kind',e.kind,'amountCents',e.amount_cents,'entryDate',e.entry_date,'description',e.description,
     'createdAt',e.created_at,'updatedAt',e.updated_at)
    order by e.entry_date,e.id)
   from public.team_cash_entries e
   join public.workspaces w on w.id=e.workspace_id
   left join public.teams t on t.id=e.team_id
   where e.created_by=uid
  ),'[]'::jsonb),

  -- Eigener Zahlungsstand je Beitrag; Zuordnungen anderer Spieler erscheinen nicht.
  'team_fee_charges', coalesce((
   select jsonb_agg(jsonb_build_object(
     'feeId',c.fee_id,'feeTitle',f.title,'workspaceId',f.workspace_id,'workspaceName',w.name,
     'teamId',f.team_id,'teamName',t.name,'amountCents',f.amount_cents,'dueOn',f.due_on,
     'status',c.status,'paidOn',c.paid_on,'note',c.note,'updatedAt',c.updated_at)
    order by f.due_on nulls last,c.fee_id)
   from public.team_fee_charges c
   join public.team_fees f on f.id=c.fee_id
   join public.workspaces w on w.id=f.workspace_id
   left join public.teams t on t.id=f.team_id
   where c.user_id=uid
  ),'[]'::jsonb),

  -- Strafen: eigene Strafen mit Zahlungsstand; vergebene Strafen anderer
  -- Spieler erscheinen nicht.
  'team_penalties', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',p.id,'workspaceId',p.workspace_id,'workspaceName',w.name,'teamId',p.team_id,'teamName',t.name,
     'title',p.title,'amountCents',p.amount_cents,'status',p.status,'paidOn',p.paid_on,
     'note',p.note,'createdAt',p.created_at)
    order by p.created_at,p.id)
   from public.team_penalties p
   join public.workspaces w on w.id=p.workspace_id
   left join public.teams t on t.id=p.team_id
   where p.user_id=uid
  ),'[]'::jsonb),

  -- Selbst angelegte Eintraege des Strafenkatalogs.
  'team_penalty_catalog', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',c.id,'workspaceId',c.workspace_id,'workspaceName',w.name,'teamId',c.team_id,'teamName',t.name,
     'title',c.title,'amountCents',c.amount_cents,'createdAt',c.created_at,'updatedAt',c.updated_at)
    order by c.created_at,c.id)
   from public.team_penalty_catalog c
   join public.workspaces w on w.id=c.workspace_id
   left join public.teams t on t.id=c.team_id
   where c.created_by=uid
  ),'[]'::jsonb),

  -- Social Media: selbst angelegte Logos (Vereinslogo und Gegnerlogos) und
  -- Hintergruende.
  'socialLogos', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',l.id,'workspaceId',l.workspace_id,'workspaceName',w.name,'kind',l.kind,
     'opponentKey',l.opponent_key,'opponentName',l.opponent_name,
     'createdAt',l.created_at,'updatedAt',l.updated_at)
    order by l.created_at,l.id)
   from public.social_logos l
   join public.workspaces w on w.id=l.workspace_id
   where l.created_by=uid
  ),'[]'::jsonb),

  'socialBackgrounds', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',b.id,'workspaceId',b.workspace_id,'workspaceName',w.name,'teamId',b.team_id,'teamName',t.name,
     'mood',b.mood,'createdAt',b.created_at,'updatedAt',b.updated_at)
    order by b.created_at,b.id)
   from public.social_backgrounds b
   join public.workspaces w on w.id=b.workspace_id
   left join public.teams t on t.id=b.team_id
   where b.created_by=uid
  ),'[]'::jsonb),

  -- Co-Trainer-Chatverlauf: eigene Unterhaltungen und Nachrichten samt Vorschlag.
  'coachConversations', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',c.id,'workspaceId',c.workspace_id,'workspaceName',w.name,'teamId',c.team_id,'teamName',t.name,
     'title',c.title,'createdAt',c.created_at,'updatedAt',c.updated_at)
    order by c.created_at,c.id)
   from public.coach_conversations c
   join public.workspaces w on w.id=c.workspace_id
   left join public.teams t on t.id=c.team_id
   where c.user_id=uid
  ),'[]'::jsonb),

  'coachMessages', coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',m.id,'conversationId',m.conversation_id,'role',m.role,'content',m.content,
     'proposal',m.proposal,'proposalStatus',m.proposal_status,
     'inputTokens',m.input_tokens,'outputTokens',m.output_tokens,'costMicrousd',m.cost_microusd,
     'createdAt',m.created_at)
    order by m.created_at,m.id)
   from public.coach_messages m
   join public.coach_conversations c on c.id=m.conversation_id
   where c.user_id=uid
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
     'opponent',e.opponent,'isHome',e.is_home,'competition',e.competition,'matchNumber',e.match_number,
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
     'weekdays',s.weekdays,'dayOfMonth',s.day_of_month,'startsOn',s.starts_on,'endsOn',s.ends_on,'startsTime',s.starts_time,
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

