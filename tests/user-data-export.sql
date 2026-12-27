begin;
-- Datenexport: liefert ausschließlich die Daten der angemeldeten Person.
-- * Ohne Anmeldung abgelehnt, für anon nicht ausführbar.
-- * Eigene Pläne, Übungen, Termine, Rückmeldungen, Meldungen, Einladungen an
--   die eigene Adresse und Mails an die eigene Adresse sind enthalten.
-- * Zeilen anderer Personen (auch im selben Verein), an Dritte gerichtete
--   Einladungen und Antworten anderer auf eigene Termine fehlen.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('60000000-0000-4000-8000-000000000001','coach-a@example.invalid',now(),'{"taktelio_profile":{"firstName":"Anna","lastName":"A","phone":"+49 170 1111111"}}'),
('60000000-0000-4000-8000-000000000002','coach-b@example.invalid',now(),'{"taktelio_profile":{"firstName":"Bernd","lastName":"B"}}'),
('60000000-0000-4000-8000-000000000003','player-p@example.invalid',now(),'{}');

-- A legt Verein, Mannschaft und zwei Einladungen an; B nimmt die Trainer-,
-- P die Spieler-Einladung an. Eine dritte Einladung an Dritte bleibt offen.
select set_config('request.jwt.claims','{"sub":"60000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.wid',public.create_workspace('Exportverein')::text,true);
do $$ declare tid uuid; begin
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.wid')::uuid,'U13 Export','60000000-0000-4000-8000-000000000001') returning id into tid;
 perform set_config('test.team',tid::text,true);
 perform set_config('test.inv_b',public.create_club_invitation(current_setting('test.wid')::uuid,'coach-b@example.invalid','trainer',null)->>'token',true);
 perform set_config('test.inv_p',public.create_club_invitation(current_setting('test.wid')::uuid,'player-p@example.invalid','player',current_setting('test.team')::uuid)->>'token',true);
 perform set_config('test.inv_x',public.create_club_invitation(current_setting('test.wid')::uuid,'dritte-x@example.invalid','trainer',null)->>'token',true);
end $$;

select set_config('request.jwt.claims','{"sub":"60000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_b'));
select set_config('request.jwt.claims','{"sub":"60000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_p'));

-- Testdaten als Datenbankeigentümer anlegen (Tabellen ohne Schreibrechte
-- für authenticated, Antworten und Protokolle).
reset role;
insert into public.team_members(team_id,user_id,role) values
(current_setting('test.team')::uuid,'60000000-0000-4000-8000-000000000001','coach');

insert into public.training_plans(id,workspace_id,created_by,payload,created_at,updated_at) values
('61000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'60000000-0000-4000-8000-000000000001','{"title":"Plan A","summary":"Eigener Plan"}'::jsonb,'2026-12-01T10:00:00Z','2026-12-02T10:00:00Z'),
('61000000-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'60000000-0000-4000-8000-000000000002','{"title":"Plan B","summary":"Fremder Plan"}'::jsonb,'2026-12-03T10:00:00Z','2026-12-03T10:00:00Z');

-- Taktikbretter und Aufstellungen: je eines von A und von B.
insert into public.tactic_boards(id,workspace_id,created_by,name,team_id,formation,diagram,created_at,updated_at) values
('64000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'60000000-0000-4000-8000-000000000001','Brett A',current_setting('test.team')::uuid,'4-4-2','{"objects":[],"arrows":[]}'::jsonb,'2026-12-04T10:00:00Z','2026-12-04T10:00:00Z'),
('64000000-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'60000000-0000-4000-8000-000000000002','Brett B',current_setting('test.team')::uuid,'4-3-3','{"objects":[],"arrows":[]}'::jsonb,'2026-12-04T11:00:00Z','2026-12-04T11:00:00Z');

insert into public.lineups(id,workspace_id,created_by,name,team_id,formation,slots,created_at,updated_at) values
('65000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'60000000-0000-4000-8000-000000000001','Aufstellung A',current_setting('test.team')::uuid,'4-4-2','[{},{},{},{},{},{},{},{},{},{},{}]'::jsonb,'2026-12-04T10:00:00Z','2026-12-04T10:00:00Z'),
('65000000-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'60000000-0000-4000-8000-000000000002','Aufstellung B',current_setting('test.team')::uuid,'3-5-2','[{},{},{},{},{},{},{},{},{},{},{}]'::jsonb,'2026-12-04T11:00:00Z','2026-12-04T11:00:00Z');

insert into public.exercises(id,workspace_id,created_by,payload) values
('ex-aaaaaaaaaaaaaaaaaaaaaaaa',current_setting('test.wid')::uuid,'60000000-0000-4000-8000-000000000001','{"title":"Übung A","status":"unreviewed"}'::jsonb),
('ex-bbbbbbbbbbbbbbbbbbbbbbbb',current_setting('test.wid')::uuid,'60000000-0000-4000-8000-000000000002','{"title":"Übung B","status":"unreviewed"}'::jsonb);

-- Scouting: A legt einen Spieler mit einer datierten Notiz an.
insert into public.scouting_players(id,workspace_id,created_by,name,phone,status,rating,created_at,updated_at) values
('78000000-0000-4000-8000-000000000011',current_setting('test.wid')::uuid,'60000000-0000-4000-8000-000000000001','Spieler A','+49 170 3333333','watching',4,'2026-12-04T10:00:00Z','2026-12-04T10:00:00Z');

insert into public.scouting_notes(id,workspace_id,player_id,created_by,observed_on,opponent,note,created_at,updated_at) values
('78100000-0000-4000-8000-000000000011',current_setting('test.wid')::uuid,'78000000-0000-4000-8000-000000000011','60000000-0000-4000-8000-000000000001','2026-12-05','SV Test','NOTIZ EXPORT A','2026-12-05T10:00:00Z','2026-12-05T10:00:00Z');

insert into public.events(id,workspace_id,team_id,created_by,kind,title,starts_at,location,notes) values
('62000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,current_setting('test.team')::uuid,'60000000-0000-4000-8000-000000000001','training','Training A',now()+interval '1 day','Platz 1','Notiz A'),
('62000000-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,current_setting('test.team')::uuid,'60000000-0000-4000-8000-000000000002','training','Training B',now()+interval '2 days','Platz 2','Notiz B');

insert into public.event_responses(event_id,user_id,status,note) values
('62000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','accepted','A-ANTWORT'),
('62000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','declined','B-ANTWORT'),
('62000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000003','maybe','P-ANTWORT');

insert into public.event_series(id,workspace_id,team_id,created_by,kind,title,weekdays,starts_on,starts_time) values
('63000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,current_setting('test.team')::uuid,'60000000-0000-4000-8000-000000000001','training','Serie A','{1}','2027-01-04','18:00'),
('63000000-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,current_setting('test.team')::uuid,'60000000-0000-4000-8000-000000000002','training','Serie B','{1}','2027-01-04','19:00');

insert into public.exercise_reports(exercise_id,exercise_title,category,message,contact,workspace_id,created_by) values
('ex-aaaaaaaaaaaaaaaaaaaaaaaa','Übung A','Zeit','MELDUNG-A: Die Zeitangabe passt nicht.','kontakt-a@example.invalid',current_setting('test.wid')::uuid,'60000000-0000-4000-8000-000000000001'),
('ex-bbbbbbbbbbbbbbbbbbbbbbbb','Übung B','Material','MELDUNG-B: Das Material fehlt.','kontakt-b@example.invalid',current_setting('test.wid')::uuid,'60000000-0000-4000-8000-000000000002');

insert into public.notification_preferences(user_id,email_notifications_enabled) values
('60000000-0000-4000-8000-000000000001',false),
('60000000-0000-4000-8000-000000000002',true)
on conflict(user_id) do update set email_notifications_enabled=excluded.email_notifications_enabled;

insert into public.mail_log(dedup_key,workspace_id,event_id,template,recipient,status,sent_at) values
(repeat('a',64),current_setting('test.wid')::uuid,'62000000-0000-4000-8000-000000000001','event_created','coach-a@example.invalid','sent',now()),
(repeat('b',64),current_setting('test.wid')::uuid,'62000000-0000-4000-8000-000000000002','event_created','coach-b@example.invalid','sent',now());

insert into public.image_versions(scope,ref_id,updated_at) values
('user','60000000-0000-4000-8000-000000000001','2026-12-05T09:00:00Z');

-- A: enthält genau die eigenen Daten.
select set_config('request.jwt.claims','{"sub":"60000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
do $$ declare r jsonb; txt text; begin
 r:=public.export_user_data();
 txt:=r::text;
 if jsonb_array_length(r->'ownedWorkspaces')<>1 or r->'ownedWorkspaces'->0->>'name'<>'Exportverein' then raise exception 'TEST: owned workspaces %',r->'ownedWorkspaces'; end if;
 if jsonb_array_length(r->'memberships')<>1 or r->'memberships'->0->>'role'<>'owner' then raise exception 'TEST: memberships %',r->'memberships'; end if;
 if jsonb_array_length(r->'teams')<>1 or r->'teams'->0->>'teamName'<>'U13 Export' then raise exception 'TEST: teams %',r->'teams'; end if;
 if jsonb_array_length(r->'clubInvitations')<>0 then raise exception 'TEST: A sees own sent invitations %',r->'clubInvitations'; end if;
 if jsonb_array_length(r->'trainingPlans')<>1 or r->'trainingPlans'->0->>'payload' not like '%Plan A%' then raise exception 'TEST: plans %',r->'trainingPlans'; end if;
 if jsonb_typeof(r->'tacticBoards') is distinct from 'array' or jsonb_array_length(r->'tacticBoards')<>1 or r->'tacticBoards'->0->>'name'<>'Brett A' or r->'tacticBoards'->0->>'formation'<>'4-4-2' then raise exception 'TEST: boards %',r->'tacticBoards'; end if;
 if jsonb_typeof(r->'lineups') is distinct from 'array' or jsonb_array_length(r->'lineups')<>1 or r->'lineups'->0->>'name'<>'Aufstellung A' or r->'lineups'->0->>'formation'<>'4-4-2' then raise exception 'TEST: lineups %',r->'lineups'; end if;
 if jsonb_typeof(r->'scoutingPlayers') is distinct from 'array' or jsonb_array_length(r->'scoutingPlayers')<>1 or r->'scoutingPlayers'->0->>'name'<>'Spieler A' or r->'scoutingPlayers'->0->>'status'<>'watching' or (r->'scoutingPlayers'->0->>'rating')::int<>4 or r->'scoutingPlayers'->0->>'phone'<>'+49 170 3333333' then raise exception 'TEST: scouting players %',r->'scoutingPlayers'; end if;
 if jsonb_typeof(r->'scoutingPlayers'->0->'notes') is distinct from 'array' or jsonb_array_length(r->'scoutingPlayers'->0->'notes')<>1 or r->'scoutingPlayers'->0->'notes'->0->>'note'<>'NOTIZ EXPORT A' or r->'scoutingPlayers'->0->'notes'->0->>'opponent'<>'SV Test' then raise exception 'TEST: scouting notes %',r->'scoutingPlayers'->0->'notes'; end if;
 if (r->'scoutingPlayers'->0->'notes'->0->>'date') !~ '^\d{4}-\d{2}-\d{2}$' or r->'scoutingPlayers'->0->'notes'->0->>'date'<>'2026-12-05' then raise exception 'TEST: scouting note date %',r->'scoutingPlayers'->0->'notes'->0->'date'; end if;
 if jsonb_array_length(r->'exercises')<>1 or r->'exercises'->0->>'id'<>'ex-aaaaaaaaaaaaaaaaaaaaaaaa' then raise exception 'TEST: exercises %',r->'exercises'; end if;
 if jsonb_array_length(r->'events')<>1 or r->'events'->0->>'title'<>'Training A' then raise exception 'TEST: events %',r->'events'; end if;
 if jsonb_array_length(r->'eventSeries')<>1 or r->'eventSeries'->0->>'title'<>'Serie A' then raise exception 'TEST: series %',r->'eventSeries'; end if;
 if jsonb_array_length(r->'eventResponses')<>1 or r->'eventResponses'->0->>'note'<>'A-ANTWORT' then raise exception 'TEST: responses %',r->'eventResponses'; end if;
 if jsonb_array_length(r->'exerciseReports')<>1 or r->'exerciseReports'->0->>'message' not like 'MELDUNG-A%' then raise exception 'TEST: reports %',r->'exerciseReports'; end if;
 if (r->'notificationPreferences'->>'emailNotificationsEnabled')::boolean is not false then raise exception 'TEST: notifications %',r->'notificationPreferences'; end if;
 if jsonb_array_length(r->'emailLog')<>1 or r->'emailLog'->0->>'template'<>'event_created' then raise exception 'TEST: mail log %',r->'emailLog'; end if;
 if r->'avatar'->>'updatedAt' is null then raise exception 'TEST: avatar missing %',r->'avatar'; end if;
 if position('Fremder Plan' in txt)>0 or position('Übung B' in txt)>0 or position('Training B' in txt)>0 or position('Serie B' in txt)>0 then raise exception 'TEST: foreign content in A export'; end if;
 if position('Brett B' in txt)>0 or position('Aufstellung B' in txt)>0 then raise exception 'TEST: foreign tactics in A export'; end if;
 if position('B-ANTWORT' in txt)>0 or position('P-ANTWORT' in txt)>0 then raise exception 'TEST: foreign responses in A export'; end if;
 if position('MELDUNG-B' in txt)>0 or position('kontakt-b@example.invalid' in txt)>0 then raise exception 'TEST: foreign report in A export'; end if;
 if position('coach-b@example.invalid' in txt)>0 or position('dritte-x@example.invalid' in txt)>0 or position('player-p@example.invalid' in txt)>0 then raise exception 'TEST: foreign email in A export'; end if;
end $$;

-- B: sieht die an die eigene Adresse gerichtete Einladung und die eigenen
-- Inhalte, aber nichts von A (gleicher Verein!).
select set_config('request.jwt.claims','{"sub":"60000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare r jsonb; txt text; begin
 r:=public.export_user_data();
 txt:=r::text;
 if jsonb_array_length(r->'ownedWorkspaces')<>0 then raise exception 'TEST: B owns workspace %',r->'ownedWorkspaces'; end if;
 if jsonb_array_length(r->'memberships')<>1 or r->'memberships'->0->>'role'<>'trainer' then raise exception 'TEST: B memberships %',r->'memberships'; end if;
 if jsonb_array_length(r->'clubInvitations')<>1 or r->'clubInvitations'->0->>'invitedEmail'<>'coach-b@example.invalid' or r->'clubInvitations'->0->>'acceptedAt' is null then raise exception 'TEST: B invitations %',r->'clubInvitations'; end if;
 if jsonb_array_length(r->'trainingPlans')<>1 or r->'trainingPlans'->0->>'payload' not like '%Plan B%' then raise exception 'TEST: B plans %',r->'trainingPlans'; end if;
 if jsonb_typeof(r->'tacticBoards') is distinct from 'array' or jsonb_array_length(r->'tacticBoards')<>1 or r->'tacticBoards'->0->>'name'<>'Brett B' then raise exception 'TEST: B boards %',r->'tacticBoards'; end if;
 if jsonb_typeof(r->'lineups') is distinct from 'array' or jsonb_array_length(r->'lineups')<>1 or r->'lineups'->0->>'name'<>'Aufstellung B' then raise exception 'TEST: B lineups %',r->'lineups'; end if;
 if jsonb_typeof(r->'scoutingPlayers') is distinct from 'array' or jsonb_array_length(r->'scoutingPlayers')<>0 then raise exception 'TEST: B scouting players %',r->'scoutingPlayers'; end if;
 if jsonb_array_length(r->'exercises')<>1 or r->'exercises'->0->>'id'<>'ex-bbbbbbbbbbbbbbbbbbbbbbbb' then raise exception 'TEST: B exercises %',r->'exercises'; end if;
 if jsonb_array_length(r->'events')<>1 or r->'events'->0->>'title'<>'Training B' then raise exception 'TEST: B events %',r->'events'; end if;
 if jsonb_array_length(r->'eventSeries')<>1 or r->'eventSeries'->0->>'title'<>'Serie B' then raise exception 'TEST: B series %',r->'eventSeries'; end if;
 if jsonb_array_length(r->'eventResponses')<>1 or r->'eventResponses'->0->>'note'<>'B-ANTWORT' then raise exception 'TEST: B responses %',r->'eventResponses'; end if;
 if jsonb_array_length(r->'exerciseReports')<>1 or r->'exerciseReports'->0->>'message' not like 'MELDUNG-B%' then raise exception 'TEST: B reports %',r->'exerciseReports'; end if;
 if jsonb_array_length(r->'emailLog')<>1 or r->'emailLog'->0->>'template'<>'event_created' then raise exception 'TEST: B mail log %',r->'emailLog'; end if;
 if r->'avatar'->>'updatedAt' is not null then raise exception 'TEST: B avatar %',r->'avatar'; end if;
 if position('Plan A' in txt)>0 or position('Übung A' in txt)>0 or position('Serie A' in txt)>0 or position('MELDUNG-A' in txt)>0 or position('A-ANTWORT' in txt)>0 or position('P-ANTWORT' in txt)>0 then raise exception 'TEST: A content in B export'; end if;
 if position('Brett A' in txt)>0 or position('Aufstellung A' in txt)>0 then raise exception 'TEST: A tactics in B export'; end if;
 if position('Spieler A' in txt)>0 or position('NOTIZ EXPORT A' in txt)>0 then raise exception 'TEST: A scouting in B export'; end if;
 if position('coach-a@example.invalid' in txt)>0 or position('dritte-x@example.invalid' in txt)>0 then raise exception 'TEST: foreign email in B export'; end if;
end $$;

-- P: nur eigene Antwort, eigene Mitgliedschaft, sonst keine Inhalte.
select set_config('request.jwt.claims','{"sub":"60000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare r jsonb; begin
 r:=public.export_user_data();
 if jsonb_array_length(r->'eventResponses')<>1 or r->'eventResponses'->0->>'note'<>'P-ANTWORT' then raise exception 'TEST: P responses %',r->'eventResponses'; end if;
 if jsonb_array_length(r->'trainingPlans')<>0 or jsonb_array_length(r->'exercises')<>0 or jsonb_array_length(r->'exerciseReports')<>0 then raise exception 'TEST: P has foreign content'; end if;
 if jsonb_typeof(r->'tacticBoards') is distinct from 'array' or jsonb_array_length(r->'tacticBoards')<>0 or jsonb_typeof(r->'lineups') is distinct from 'array' or jsonb_array_length(r->'lineups')<>0 then raise exception 'TEST: P has tactics content %/%',r->'tacticBoards',r->'lineups'; end if;
 if jsonb_typeof(r->'scoutingPlayers') is distinct from 'array' or jsonb_array_length(r->'scoutingPlayers')<>0 then raise exception 'TEST: P has scouting content %',r->'scoutingPlayers'; end if;
 if jsonb_array_length(r->'clubInvitations')<>1 or r->'clubInvitations'->0->>'invitedEmail'<>'player-p@example.invalid' then raise exception 'TEST: P invitations %',r->'clubInvitations'; end if;
end $$;

-- Ohne Sitzung wird abgelehnt.
select set_config('request.jwt.claims','',true);
do $$ begin
 begin perform public.export_user_data(); raise exception 'TEST: export without session'; exception when raise_exception then if SQLERRM like 'TEST:%' then raise; end if; end;
end $$;

-- anon darf die Funktion nicht ausführen.
reset role;
grant usage on schema public to anon;
set local role anon;
do $$ begin
 begin perform public.export_user_data(); raise exception 'TEST: anon exported data'; exception when insufficient_privilege then null; end;
end $$;

rollback;
