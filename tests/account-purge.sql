begin;
-- Harte Kontolöschung: Purge-Funktion, Rechte, Idempotenz, Inhaber-Sperre.
-- Entscheidung: docs/loeschstrategie.md, Abschnitte 3, 4, 6, 7.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('70000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{"taktelio_profile":{"firstName":"Olaf","lastName":"Owner"}}'),
('70000000-0000-4000-8000-000000000002','target@example.invalid',now(),'{"taktelio_profile":{"firstName":"Tina","lastName":"Target","phone":"+49 170 2222222"}}'),
('70000000-0000-4000-8000-000000000003','player@example.invalid',now(),'{}');

-- Inhaber legt den Verein an (macht ihn zum Inhaber).
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.wid',public.create_workspace('Purgeverein')::text,true);
reset role;

insert into public.memberships(workspace_id,user_id,role) values
(current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000002','trainer'),
(current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000003','player');

insert into public.teams(id,workspace_id,name,created_by) values
('71000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'U13 Purge','70000000-0000-4000-8000-000000000002');

insert into public.team_members(team_id,user_id,role) values
('71000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002','coach'),
('71000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000003','player');

-- Zwei Trainingseinheiten: eine persönliche (Ziel), eine des Inhabers (bleibt).
insert into public.training_plans(id,workspace_id,created_by,payload,team_id) values
('72000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000002','{"title":"TRAINERPLAN"}','71000000-0000-4000-8000-000000000001'),
('72000000-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000001','{"title":"OWNERPLAN"}',null);

-- Taktikbretter und Aufstellungen: je eines des Ziels (verschwindet) und des
-- Inhabers (bleibt).
insert into public.tactic_boards(id,workspace_id,created_by,name,team_id,formation,diagram) values
('76000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000002','Brett Trainer','71000000-0000-4000-8000-000000000001','4-4-2','{"objects":[],"arrows":[]}'::jsonb),
('76000000-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000001','Brett Inhaber',null,'4-3-3','{"objects":[],"arrows":[]}'::jsonb);

insert into public.lineups(id,workspace_id,created_by,name,team_id,formation,slots) values
('77000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000002','Aufstellung Trainer','71000000-0000-4000-8000-000000000001','4-4-2','[{},{},{},{},{},{},{},{},{},{},{}]'::jsonb),
('77000000-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000001','Aufstellung Inhaber',null,'3-5-2','[{},{},{},{},{},{},{},{},{},{},{}]'::jsonb);

-- Scouting: ein Spieler des Ziels mit Notiz (verschwindet) und ein Spieler des
-- Inhabers (bleibt).
insert into public.scouting_players(id,workspace_id,created_by,shared_team_id,name) values
('78000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000001','Spieler Purge'),
('78000000-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000001',null,'Spieler Inhaber');

insert into public.scouting_notes(id,workspace_id,player_id,created_by,opponent,note) values
('78100000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'78000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002','SV Purge','NOTIZ PURGE');

-- Trigger event_plan_ownership prüft auth.uid() gegen den Plan-Ersteller.
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
insert into public.events(id,workspace_id,team_id,created_by,kind,title,starts_at,training_plan_id) values
('73000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'71000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002','training','Training Purge',now()+interval '1 day','72000000-0000-4000-8000-000000000001');

insert into public.event_series(id,workspace_id,team_id,created_by,kind,title,weekdays,starts_on,starts_time) values
('74000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'71000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002','training','Serie Purge','{1}','2027-01-04','18:00');

insert into public.event_responses(event_id,user_id,status,note) values
('73000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002','accepted','TRAINERNOTIZ'),
('73000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000003','declined','SPIELERNOTIZ');

-- Vereinsübungen des Trainers (bleiben bei der Kontolöschung, Autor entkoppelt).
insert into public.exercises(id,workspace_id,created_by,payload) values
('ex-cccccccccccccccccccccccc',current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000002','{"title":"Übung C","version":1}'),
('ex-dddddddddddddddddddddddd',current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000002','{"title":"Übung D","version":1}');

insert into public.exercise_reports(exercise_id,exercise_title,category,message,contact,workspace_id,created_by) values
('ex-cccccccccccccccccccccccc','Übung C','Zeit','MELDUNG: Kontakt war dabei.','+49 170 2222222',current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000002');

-- Einladungen: offen an Dritte (bleibt anonymisiert), angenommene an die
-- Zieladresse (Zeile verschwindet), offene an die Zieladresse (verschwindet).
insert into public.club_invitations(workspace_id,email,token_hash,created_by,accepted_at,accepted_by) values
(current_setting('test.wid')::uuid,'andere@example.invalid',encode(sha256(convert_to(repeat('1',72),'UTF8')),'hex'),'70000000-0000-4000-8000-000000000002',null,null),
(current_setting('test.wid')::uuid,'target@example.invalid',encode(sha256(convert_to(repeat('2',72),'UTF8')),'hex'),'70000000-0000-4000-8000-000000000001',now(),'70000000-0000-4000-8000-000000000002'),
(current_setting('test.wid')::uuid,'target@example.invalid',encode(sha256(convert_to(repeat('3',72),'UTF8')),'hex'),'70000000-0000-4000-8000-000000000002',null,null);

insert into public.mail_log(dedup_key,workspace_id,event_id,template,recipient,status,sent_at) values
(repeat('a',64),current_setting('test.wid')::uuid,'73000000-0000-4000-8000-000000000001','event_created','target@example.invalid','sent',now()),
(repeat('b',64),current_setting('test.wid')::uuid,'73000000-0000-4000-8000-000000000001','event_created','player@example.invalid','sent',now());

insert into public.notification_preferences(user_id,email_notifications_enabled) values
('70000000-0000-4000-8000-000000000002',false),
('70000000-0000-4000-8000-000000000003',true)
on conflict(user_id) do update set email_notifications_enabled=excluded.email_notifications_enabled;

insert into public.image_versions(scope,ref_id,updated_at) values
('user','70000000-0000-4000-8000-000000000002','2026-12-05T09:00:00Z'),
('workspace',current_setting('test.wid')::uuid,'2026-12-05T09:00:00Z'),
('team','71000000-0000-4000-8000-000000000001','2026-12-05T09:00:00Z');

insert into private.ai_requests(id,workspace_id,user_id,budget_id,fingerprint,status,period_start,result) values
('75000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000002','pilot',repeat('f',64),'succeeded','2026-12-01','{"plan":"GEHEIM"}'),
('75000000-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'70000000-0000-4000-8000-000000000003','pilot',repeat('e',64),'succeeded','2026-12-01','{"plan":"BLEIBT"}');

-- 1. authenticated darf den Purge nicht ausführen.
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ begin
 begin
  perform public.purge_account_data('70000000-0000-4000-8000-000000000002');
  raise exception 'TEST: authenticated purge allowed';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;

-- anon darf den Purge ebenfalls nicht ausführen.
set local role anon;
do $$ begin
 begin
  perform public.purge_account_data('70000000-0000-4000-8000-000000000002');
  raise exception 'TEST: anon purge allowed';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;

-- 2. Der Inhaber kann nicht gepurged werden, solange ihm der Verein gehört.
set local role service_role;
do $$ begin
 begin
  perform public.purge_account_data('70000000-0000-4000-8000-000000000001');
  raise exception 'TEST: owner purge allowed';
 exception when raise_exception then
  if SQLERRM like 'TEST:%' then raise; end if;
  if position('Verein' in SQLERRM)=0 then raise exception 'TEST: unexpected owner error %',SQLERRM; end if;
 end;
end $$;
reset role;

-- 3. Purge des Trainers als service_role.
set local role service_role;
select set_config('test.purge',public.purge_account_data('70000000-0000-4000-8000-000000000002')::text,true);
reset role;

do $$ declare r jsonb:=current_setting('test.purge')::jsonb; c jsonb; begin
 if (r->>'ok')::boolean is not true or (r->>'emailFound')::boolean is not true then raise exception 'TEST: purge result %',r; end if;
 c:=r->'counts';
 if (c->>'event_responses')::int<>1 or (c->>'team_members')::int<>1 or (c->>'memberships')::int<>1
  or (c->>'notification_preferences')::int<>1 or (c->>'training_plans')::int<>1
  or (c->>'tactic_boards')::int<>1 or (c->>'lineups')::int<>1
  or (c->>'scouting_notes')::int<>1 or (c->>'scouting_players')::int<>1
  or (c->>'exercises')::int<>2 or (c->>'teams')::int<>1 or (c->>'events')::int<>1
  or (c->>'event_series')::int<>1 or (c->>'exercise_reports')::int<>1
  or (c->>'club_invitations_creator')::int<>2 or (c->>'club_invitations_accepted_by')::int<>1
  or (c->>'club_invitations_email')::int<>2 or (c->>'mail_log')::int<>1
  or (c->>'ai_requests')::int<>1 or (c->>'image_versions')::int<>1
 then raise exception 'TEST: purge counts %',c; end if;
end $$;

do $$ declare n int; txt text; begin
 -- Persönliche Zuordnungen des Ziels sind entfernt, die des Spielers bleiben.
 select count(*) into n from public.event_responses where user_id='70000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: target responses remain'; end if;
 select count(*) into n from public.event_responses where user_id='70000000-0000-4000-8000-000000000003' and note='SPIELERNOTIZ';
 if n<>1 then raise exception 'TEST: player response lost'; end if;
 select count(*) into n from public.team_members where user_id='70000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: target team member remains'; end if;
 select count(*) into n from public.memberships where user_id='70000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: target membership remains'; end if;
 select count(*) into n from public.memberships where user_id='70000000-0000-4000-8000-000000000001' and role='owner';
 if n<>1 then raise exception 'TEST: owner membership changed'; end if;
 select count(*) into n from public.memberships where user_id='70000000-0000-4000-8000-000000000003' and role='player';
 if n<>1 then raise exception 'TEST: player membership changed'; end if;
 select count(*) into n from public.notification_preferences where user_id='70000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: target notification prefs remain'; end if;

 -- Trainingseinheit des Ziels gelöscht, die des Inhabers bleibt; Termin entkoppelt.
 select count(*) into n from public.training_plans where id='72000000-0000-4000-8000-000000000001';
 if n<>0 then raise exception 'TEST: target training plan remains'; end if;
 select count(*) into n from public.training_plans where id='72000000-0000-4000-8000-000000000002';
 if n<>1 then raise exception 'TEST: owner training plan lost'; end if;

 -- Taktikbretter und Aufstellungen des Ziels gelöscht, die des Inhabers bleiben.
 select count(*) into n from public.tactic_boards where created_by='70000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: target tactic boards remain (%)',n; end if;
 select count(*) into n from public.lineups where created_by='70000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: target lineups remain (%)',n; end if;
 select count(*) into n from public.tactic_boards where id='76000000-0000-4000-8000-000000000002' and name='Brett Inhaber';
 if n<>1 then raise exception 'TEST: owner tactic board lost'; end if;
 select count(*) into n from public.lineups where id='77000000-0000-4000-8000-000000000002' and name='Aufstellung Inhaber';
 if n<>1 then raise exception 'TEST: owner lineup lost'; end if;

 -- Scouting-Spieler und Notizen des Ziels gelöscht, der Spieler des Inhabers bleibt.
 select count(*) into n from public.scouting_players where created_by='70000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: target scouting players remain (%)',n; end if;
 select count(*) into n from public.scouting_notes where created_by='70000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: target scouting notes remain (%)',n; end if;
 select count(*) into n from public.scouting_players where id='78000000-0000-4000-8000-000000000002' and name='Spieler Inhaber';
 if n<>1 then raise exception 'TEST: owner scouting player lost'; end if;
 select count(*) into n from public.events where id='73000000-0000-4000-8000-000000000001' and created_by is null and training_plan_id is null and title='Training Purge';
 if n<>1 then raise exception 'TEST: event not anonymized or plan not unlinked'; end if;
 select count(*) into n from public.event_series where id='74000000-0000-4000-8000-000000000001' and created_by is null;
 if n<>1 then raise exception 'TEST: series not anonymized'; end if;
 select count(*) into n from public.teams where id='71000000-0000-4000-8000-000000000001' and created_by is null;
 if n<>1 then raise exception 'TEST: team not anonymized'; end if;

 -- Übungen bleiben, Autor entkoppelt.
 select count(*) into n from public.exercises where workspace_id=current_setting('test.wid')::uuid and created_by is null;
 if n<>2 then raise exception 'TEST: exercises not anonymized (%)',n; end if;

 -- Übungsmeldung bleibt ohne Kontakt und ohne Autor.
 select count(*) into n from public.exercise_reports where created_by is null and contact is null and message='MELDUNG: Kontakt war dabei.';
 if n<>1 then raise exception 'TEST: exercise report not anonymized'; end if;

 -- Einladung an Dritte bleibt anonymisiert; Einladungen an die Zieladresse sind weg.
 select count(*) into n from public.club_invitations where workspace_id=current_setting('test.wid')::uuid;
 if n<>1 then raise exception 'TEST: invitations remaining %',n; end if;
 select count(*) into n from public.club_invitations where email='andere@example.invalid' and created_by is null and accepted_by is null;
 if n<>1 then raise exception 'TEST: third-party invitation missing or not anonymized'; end if;
 if exists(select 1 from public.club_invitations where lower(email)='target@example.invalid') then raise exception 'TEST: target invitations remain'; end if;

 -- Versandprotokoll: nur die Zieladresse entfernt.
 select count(*) into n from public.mail_log where lower(recipient)='target@example.invalid';
 if n<>0 then raise exception 'TEST: target mail_log remains'; end if;
 select count(*) into n from public.mail_log where lower(recipient)='player@example.invalid';
 if n<>1 then raise exception 'TEST: other mail_log lost'; end if;

 -- KI-Abrechnung: Zeile bleibt ohne Person und ohne Inhalt; fremde Zeile unverändert.
 select count(*) into n from private.ai_requests where id='75000000-0000-4000-8000-000000000001' and user_id is null and result is null and status='succeeded' and cost_microusd is null;
 if n<>1 then raise exception 'TEST: ai request not anonymized'; end if;
 select count(*) into n from private.ai_requests where id='75000000-0000-4000-8000-000000000002' and user_id='70000000-0000-4000-8000-000000000003' and result->>'plan'='BLEIBT';
 if n<>1 then raise exception 'TEST: other ai request changed'; end if;

 -- Avatar-Version des Ziels entfernt, Verein/Mannschaft bleiben.
 select count(*) into n from public.image_versions where scope='user' and ref_id='70000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: user avatar version remains'; end if;
 select count(*) into n from public.image_versions where scope in ('workspace','team');
 if n<>2 then raise exception 'TEST: workspace/team image versions lost'; end if;

 -- Einladungsvorschau funktioniert ohne Ersteller weiter.
 txt:=public.public_invitation_preview(repeat('1',72))::text;
 if txt is null or position('Ein Vereinsadministrator' in txt)=0 then raise exception 'TEST: preview after anonymization %',txt; end if;
 if public.public_invitation_preview(repeat('2',72)) is not null then raise exception 'TEST: deleted invitation still previewable'; end if;
end $$;

-- 4. Zweiter Lauf: alle Zähler 0, keine Änderung.
set local role service_role;
select set_config('test.purge2',public.purge_account_data('70000000-0000-4000-8000-000000000002')::text,true);
reset role;
do $$ declare r jsonb:=current_setting('test.purge2')::jsonb; k text; begin
 if (r->>'ok')::boolean is not true then raise exception 'TEST: second purge failed %',r; end if;
 for k in select jsonb_object_keys(r->'counts') loop
  if (r->'counts'->>k)::int<>0 then raise exception 'TEST: second purge changed % = %',k,r->'counts'->>k; end if;
 end loop;
end $$;

-- 5. auth.users lässt sich danach ohne Fremdschlüsselfehler löschen.
delete from auth.users where id='70000000-0000-4000-8000-000000000002';

-- 6. Dritter Lauf nach entferntem Auth-Konto: idempotent, emailFound false.
set local role service_role;
select set_config('test.purge3',public.purge_account_data('70000000-0000-4000-8000-000000000002')::text,true);
reset role;
do $$ declare r jsonb:=current_setting('test.purge3')::jsonb; k text; begin
 if (r->>'ok')::boolean is not true or (r->>'emailFound')::boolean is not false then raise exception 'TEST: purge after auth delete %',r; end if;
 for k in select jsonb_object_keys(r->'counts') loop
  if (r->'counts'->>k)::int<>0 then raise exception 'TEST: third purge changed % = %',k,r->'counts'->>k; end if;
 end loop;
end $$;

rollback;
