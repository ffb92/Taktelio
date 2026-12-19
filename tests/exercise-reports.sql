begin;
-- Meldungen aus der Übungsansicht: nur Trainer im Verein, nur sichtbare
-- Übungen, Längen- und Kategorieprüfung, Zeitfenster-Limit pro Person,
-- kein direkter Tabellenzugriff für Anwendungsrollen.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('a1000000-0000-4000-8000-000000000001','coach@example.invalid',now(),'{"taktelio_profile":{"firstName":"Pia","lastName":"Coach"}}'),
('a1000000-0000-4000-8000-000000000002','player@example.invalid',now(),'{}'),
('a1000000-0000-4000-8000-000000000003','other@example.invalid',now(),'{}');

select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.wid',public.create_workspace('Meldungen')::text,true);
reset role;

insert into public.workspaces(id,name,owner_id) values
('a2000000-0000-4000-8000-000000000002','Anderer Verein','a1000000-0000-4000-8000-000000000003');
insert into public.memberships(workspace_id,user_id,role) values
(current_setting('test.wid')::uuid,'a1000000-0000-4000-8000-000000000002','player'),
(current_setting('test.wid')::uuid,'a1000000-0000-4000-8000-000000000003','trainer'),
('a2000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000003','owner');
insert into public.exercises(id,payload,workspace_id,created_by) values
('ex-aaaaaaaaaaaaaaaaaaaaaaaa','{"title":"Eigene Übung","status":"unreviewed"}'::jsonb,current_setting('test.wid')::uuid,'a1000000-0000-4000-8000-000000000001'),
('ex-bbbbbbbbbbbbbbbbbbbbbbbb','{"title":"Fremde Übung","status":"unreviewed"}'::jsonb,'a2000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000003');

set local role authenticated;

-- Trainer im Verein: Direkter Zugriff gesperrt, ungültige Eingaben abgelehnt.
do $$ declare r jsonb; wid uuid:=current_setting('test.wid')::uuid; begin
 begin perform count(*) from public.exercise_reports; raise exception 'TEST: authenticated read exercise_reports'; exception when insufficient_privilege then null; end;
 begin insert into public.exercise_reports(exercise_id,message) values('sc27-001','Das ist eine Meldung.'); raise exception 'TEST: authenticated inserted exercise_reports'; exception when insufficient_privilege then null; end;
 r:=public.create_exercise_report('sc27-001','Feldgröße','Zu kurz',null,wid);
 if r->>'code'<>'invalid_message' then raise exception 'TEST: short message accepted %',r; end if;
 r:=public.create_exercise_report('sc27-001','Taktik',repeat('x',20),null,wid);
 if r->>'code'<>'invalid_category' then raise exception 'TEST: invalid category accepted %',r; end if;
 r:=public.create_exercise_report('sc27-001','Zeit',repeat('x',20),'ab',wid);
 if r->>'code'<>'invalid_contact' then raise exception 'TEST: short contact accepted %',r; end if;
 r:=public.create_exercise_report('sc27-999','Zeit',repeat('x',20),null,wid);
 if r->>'code'<>'invalid_exercise' then raise exception 'TEST: unknown exercise accepted %',r; end if;
 r:=public.create_exercise_report('ex-bbbbbbbbbbbbbbbbbbbbbbbb','Zeit',repeat('x',20),null,wid);
 if r->>'code'<>'invalid_exercise' then raise exception 'TEST: foreign exercise accepted %',r; end if;
 r:=public.create_exercise_report('sc27-001','Zeit',repeat('x',2001),null,wid);
 if r->>'code'<>'invalid_message' then raise exception 'TEST: long message accepted %',r; end if;
end $$;

-- Zwei gültige Meldungen (Grundstock und eigene Übung) plus drei weitere bis zum Limit.
do $$ declare r jsonb; wid uuid:=current_setting('test.wid')::uuid; begin
 r:=public.create_exercise_report('sc27-001','Feldgröße','Die Feldgröße passt nicht zur Altersgruppe.',null,wid);
 if r->>'code'<>'created' or (r->>'id') is null then raise exception 'TEST: catalog report not created %',r; end if;
 end $$;
do $$ declare r jsonb; wid uuid:=current_setting('test.wid')::uuid; begin
 r:=public.create_exercise_report('ex-aaaaaaaaaaaaaaaaaaaaaaaa',null,'Der Ablauf ist so nicht durchführbar.','pia@example.invalid',wid);
 if r->>'code'<>'created' or r->>'exercise_title'<>'Eigene Übung' then raise exception 'TEST: own exercise report not created %',r; end if;
 -- Ohne Kategorie gilt Sonstiges.
 end $$;
do $$ declare r jsonb; wid uuid:=current_setting('test.wid')::uuid; i int; begin
 for i in 1..3 loop
  r:=public.create_exercise_report('sc27-001','Zeit','Meldung Nummer '||i||' zum Zeitbedarf.',null,wid);
  if r->>'code'<>'created' then raise exception 'TEST: report % within limit refused %',i,r; end if;
 end loop;
 r:=public.create_exercise_report('sc27-001','Zeit','Sechste Meldung in zehn Minuten.',null,wid);
 if r->>'code'<>'rate_limited' then raise exception 'TEST: sixth report accepted %',r; end if;
end $$;

-- Spieler dürfen nicht melden.
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare r jsonb; begin
 r:=public.create_exercise_report('sc27-001','Zeit','Als Spieler darf ich nicht melden.',null,current_setting('test.wid')::uuid);
 if r->>'code'<>'unauthorized' then raise exception 'TEST: player report accepted %',r; end if;
end $$;

-- Das Limit gilt pro Person: ein anderer Trainer desselben Vereins kann melden.
select set_config('request.jwt.claims','{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare r jsonb; begin
 r:=public.create_exercise_report('sc27-001','Material','Ein anderer Trainer meldet ein Materialproblem.',null,current_setting('test.wid')::uuid);
 if r->>'code'<>'created' then raise exception 'TEST: other trainer report refused %',r; end if;
end $$;

reset role;

-- Inhalt der gespeicherten Meldungen.
do $$ declare wid uuid:=current_setting('test.wid')::uuid; n int; row record; begin
 select count(*) into n from public.exercise_reports;
 if n<>6 then raise exception 'TEST: expected 6 stored reports, got %',n; end if;
 select * into row from public.exercise_reports where created_by='a1000000-0000-4000-8000-000000000001' and category='Feldgröße';
 if row.id is null or row.exercise_id<>'sc27-001' or row.exercise_title<>'Ballreise mit Richtungswechsel' then
  raise exception 'TEST: catalog report content wrong %',row;
 end if;
 if row.status<>'offen' or row.contact is not null or row.workspace_id<>wid or row.created_at is null then
  raise exception 'TEST: catalog report defaults wrong %',row;
 end if;
 select * into row from public.exercise_reports where exercise_id='ex-aaaaaaaaaaaaaaaaaaaaaaaa';
 if row.id is null or row.category<>'Sonstiges' or row.contact<>'pia@example.invalid' or row.exercise_title<>'Eigene Übung' then
  raise exception 'TEST: own exercise report content wrong %',row;
 end if;
end $$;
