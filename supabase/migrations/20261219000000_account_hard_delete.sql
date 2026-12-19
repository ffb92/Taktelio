-- Harte Kontolöschung: Autoren entkoppeln, persönliche Einheiten mitlöschen,
-- KI-Abrechnung anonymisieren, Purge-Funktion für service_role.
-- Entscheidung und Begründung: docs/loeschstrategie.md
--
-- Die Migration ändert nur Fremdschlüssel/Nullbarkeit und ergänzt die
-- Purge-Funktion. Bestehende Policies bleiben gültig: anonymisierte Inhalte
-- haben created_by NULL und werden weiterhin über workspace_id/Mitgliedschaft
-- gelesen. Vereine (workspaces.owner_id) blockieren die Löschung bewusst.

-- 1. Autorenspalten: nullable + ON DELETE SET NULL
alter table public.teams alter column created_by drop not null;
alter table public.teams drop constraint teams_created_by_fkey;
alter table public.teams add constraint teams_created_by_fkey
 foreign key(created_by) references auth.users(id) on delete set null;

alter table public.events alter column created_by drop not null;
alter table public.events drop constraint events_created_by_fkey;
alter table public.events add constraint events_created_by_fkey
 foreign key(created_by) references auth.users(id) on delete set null;

alter table public.event_series alter column created_by drop not null;
alter table public.event_series drop constraint event_series_created_by_fkey;
alter table public.event_series add constraint event_series_created_by_fkey
 foreign key(created_by) references auth.users(id) on delete set null;

alter table public.club_invitations alter column created_by drop not null;
alter table public.club_invitations drop constraint club_invitations_created_by_fkey;
alter table public.club_invitations add constraint club_invitations_created_by_fkey
 foreign key(created_by) references auth.users(id) on delete set null;
alter table public.club_invitations drop constraint club_invitations_accepted_by_fkey;
alter table public.club_invitations add constraint club_invitations_accepted_by_fkey
 foreign key(accepted_by) references auth.users(id) on delete set null;

alter table public.exercises alter column created_by drop not null;
alter table public.exercises drop constraint exercises_created_by_fkey;
alter table public.exercises add constraint exercises_created_by_fkey
 foreign key(created_by) references auth.users(id) on delete set null;
-- War "workspace_id is null or created_by is not null"; anonymisierte
-- Vereinsübungen haben workspace_id gesetzt und created_by null.
alter table public.exercises drop constraint exercises_check;

-- 2. Trainingseinheiten gehören der Person -> mitlöschen
alter table public.training_plans drop constraint training_plans_created_by_fkey;
alter table public.training_plans add constraint training_plans_created_by_fkey
 foreign key(created_by) references auth.users(id) on delete cascade;

-- 3. KI-Abrechnung: Zeile bleibt (Vereinsbudget), Personenbezug entfällt
alter table private.ai_requests alter column user_id drop not null;
alter table private.ai_requests drop constraint ai_requests_user_id_fkey;
alter table private.ai_requests add constraint ai_requests_user_id_fkey
 foreign key(user_id) references auth.users(id) on delete set null;

-- 4. Einladungsvorschauen überstehen einen gelöschten Ersteller (left join;
--    vorhandenes coalesce(...,'Ein Vereinsadministrator') greift dann).
create or replace function private.public_invitation_preview(invite_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if invite_token is null or invite_token !~ '^[a-f0-9-]{72}$' then return null; end if;
 select jsonb_build_object('club',w.name,'inviter',coalesce(nullif(left(trim(u.raw_user_meta_data->'taktelio_profile'->>'displayName'),80),''),nullif(left(trim(concat_ws(' ',u.raw_user_meta_data->'taktelio_profile'->>'firstName',u.raw_user_meta_data->'taktelio_profile'->>'lastName')),161),''),'Ein Vereinsadministrator'),'role',i.role,'team',t.name)
 into result from public.club_invitations i
 join public.workspaces w on w.id=i.workspace_id
 left join auth.users u on u.id=i.created_by
 left join public.teams t on t.id=i.team_id
 where i.token_hash=encode(sha256(convert_to(invite_token,'UTF8')),'hex')
 and i.revoked_at is null and i.accepted_at is null and i.expires_at>now();
 return result;
end $$;

create or replace function private.preview_club_invitation(invite_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null then return null; end if;
 if invite_token is null or invite_token !~ '^[a-f0-9-]{72}$' then return null; end if;
 select jsonb_build_object('club',w.name,'inviter',coalesce(nullif(left(trim(u.raw_user_meta_data->'taktelio_profile'->>'displayName'),80),''),nullif(left(trim(concat_ws(' ',u.raw_user_meta_data->'taktelio_profile'->>'firstName',u.raw_user_meta_data->'taktelio_profile'->>'lastName')),161),''),'Ein Vereinsadministrator'),'email',i.email,'expiresAt',i.expires_at,'role',i.role,'team',t.name)
 into result from public.club_invitations i
 join public.workspaces w on w.id=i.workspace_id
 left join auth.users u on u.id=i.created_by
 left join public.teams t on t.id=i.team_id
 where i.token_hash=encode(sha256(convert_to(invite_token,'UTF8')),'hex')
 and i.email=(select lower(email) from auth.users where id=auth.uid() and email_confirmed_at is not null)
 and i.revoked_at is null and i.accepted_at is null and i.expires_at>now();
 return result;
end $$;

-- 5. Purge-Funktion. Nur service_role; der Worker prüft vorher die Sitzung
--    und übergibt die ID des angemeldeten Kontos. Alles läuft in einer
--    Transaktion; ein zweiter Lauf ändert nichts und liefert Zähler 0.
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
 delete from public.team_members where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('team_members',n);
 delete from public.memberships where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('memberships',n);
 delete from public.notification_preferences where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('notification_preferences',n);

 -- 3. Persönliche Trainingseinheiten
 delete from public.training_plans where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('training_plans',n);

 -- 4. Inhalte des Vereins bleiben, Autor wird entkoppelt
 update public.exercises set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('exercises',n);
 update public.teams set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('teams',n);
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

 return jsonb_build_object('ok',true,'userId',p_user,'emailFound',v_email is not null,'counts',v_counts);
end $$;

create or replace function public.purge_account_data(p_user uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select private.purge_account_data(p_user)
$$;

-- service_role darf die Funktion aufrufen; der Wrapper ist security invoker
-- und braucht daher Zugriff auf das private Schema. anon/authenticated nicht.
grant usage on schema private to service_role;
revoke all on function private.purge_account_data(uuid),public.purge_account_data(uuid) from public,anon,authenticated;
grant execute on function private.purge_account_data(uuid),public.purge_account_data(uuid) to service_role;
