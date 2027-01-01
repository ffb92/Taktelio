begin;
-- Co-Trainer: Chatverlauf mit Unterhaltungen und Nachrichten. Jede Person
-- sieht, schreibt, aendert und loescht nur ihre eigenen Unterhaltungen und
-- Nachrichten; Vereinsmitglieder ohne Besitz und fremde Vereine sehen nichts.

-- 1. Struktur: genaue Spalten, RLS aktiv, je vier Policies, Tabellenrechte.
do $$ declare cols text; n int; t text; p text; begin
 if to_regclass('public.coach_conversations') is null then
  raise exception 'TEST: relation public.coach_conversations does not exist';
 end if;
 if to_regclass('public.coach_messages') is null then
  raise exception 'TEST: relation public.coach_messages does not exist';
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='coach_conversations';
 if cols<>'created_at,id,team_id,title,updated_at,user_id,workspace_id' then
  raise exception 'TEST: unerwartete Spalten coach_conversations %',cols;
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='coach_messages';
 if cols<>'content,conversation_id,cost_microusd,created_at,id,input_tokens,output_tokens,proposal,proposal_status,role' then
  raise exception 'TEST: unerwartete Spalten coach_messages %',cols;
 end if;

 select count(*) into n from pg_tables where schemaname='public'
  and tablename in('coach_conversations','coach_messages') and rowsecurity;
 if n<>2 then raise exception 'TEST: RLS nicht auf beiden Tabellen aktiv (%)',n;end if;

 select count(*) into n from pg_policies where schemaname='public' and tablename='coach_conversations';
 if n<>4 then raise exception 'TEST: Policies coach_conversations %',n;end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='coach_messages';
 if n<>4 then raise exception 'TEST: Policies coach_messages %',n;end if;
 select count(*) into n from pg_policies where schemaname='public'
  and tablename in('coach_conversations','coach_messages')
  and policyname in(
   'coach_conversations_select','coach_conversations_insert','coach_conversations_update','coach_conversations_delete',
   'coach_messages_select','coach_messages_insert','coach_messages_update','coach_messages_delete');
 if n<>8 then raise exception 'TEST: Policy-Namen unvollstaendig (%)',n;end if;

 -- Tabellenrechte: Standardrechte entzogen, nur die vergebenen Rechte bleiben.
 if not has_table_privilege('authenticated','public.coach_conversations','SELECT')
  or not has_table_privilege('authenticated','public.coach_conversations','INSERT')
  or not has_table_privilege('authenticated','public.coach_conversations','UPDATE')
  or not has_table_privilege('authenticated','public.coach_conversations','DELETE')
  or not has_table_privilege('authenticated','public.coach_messages','SELECT')
  or not has_table_privilege('authenticated','public.coach_messages','INSERT')
  or not has_table_privilege('authenticated','public.coach_messages','UPDATE')
  or not has_table_privilege('authenticated','public.coach_messages','DELETE') then
  raise exception 'TEST: Tabellenrechte fehlen';
 end if;
 foreach t in array array['coach_conversations','coach_messages'] loop
  if has_table_privilege('authenticated','public.'||t,'TRUNCATE')
   or has_table_privilege('authenticated','public.'||t,'TRIGGER')
   or has_table_privilege('authenticated','public.'||t,'REFERENCES') then
   raise exception 'TEST: zu weite Tabellenrechte auf %',t;
  end if;
  foreach p in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES'] loop
   if has_table_privilege('anon','public.'||t,p) then
    raise exception 'TEST: anon hat % auf %',p,t;
   end if;
  end loop;
 end loop;
end $$;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('93000000-0000-4000-8000-000000000001','admin@example.invalid',now(),'{}'),
('93000000-0000-4000-8000-000000000002','persona@example.invalid',now(),'{}'),
('93000000-0000-4000-8000-000000000003','personb@example.invalid',now(),'{}'),
('93000000-0000-4000-8000-000000000004','outsider@example.invalid',now(),'{}');

-- Verein 1: Inhaber legt eine Mannschaft und Einladungen fuer A und B an.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.club',public.create_workspace('Coach Test')::text,true);
do $$ declare m1 uuid; begin
 insert into public.teams(workspace_id,name,created_by)
  values(current_setting('test.club')::uuid,'Coach U15','93000000-0000-4000-8000-000000000001') returning id into m1;
 perform set_config('test.team_m1',m1::text,true);
end $$;
select set_config('test.inv_a',public.create_club_invitation(current_setting('test.club')::uuid,'persona@example.invalid','trainer',null)->>'token',true);
select set_config('test.inv_b',public.create_club_invitation(current_setting('test.club')::uuid,'personb@example.invalid','trainer',null)->>'token',true);

select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_a'));
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_b'));

-- Verein 2 mit eigener Person (kein Mitglied von Verein 1).
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
select set_config('test.club2',public.create_workspace('Fremdverein')::text,true);

-- 2. Person A legt Unterhaltung und Nachricht an; Defaults stimmen, Insert in
-- fremden Verein scheitert.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare cid uuid; mid uuid; n int; r record; begin
 insert into public.coach_conversations(workspace_id,user_id,team_id,title)
  values(current_setting('test.club')::uuid,auth.uid(),current_setting('test.team_m1')::uuid,'Spielplanung U15') returning id into cid;
 perform set_config('test.conv_a',cid::text,true);
 select workspace_id,user_id,team_id,title,created_at,updated_at into r from public.coach_conversations where id=cid;
 if r.workspace_id<>current_setting('test.club')::uuid or r.user_id<>auth.uid()
  or r.team_id<>current_setting('test.team_m1')::uuid or r.title<>'Spielplanung U15' then
  raise exception 'TEST: Felder der Unterhaltung falsch';
 end if;
 if r.created_at is null or r.updated_at is null then raise exception 'TEST: Zeitstempel der Unterhaltung fehlen';end if;
 begin
  insert into public.coach_conversations(workspace_id,user_id,title)
   values(current_setting('test.club2')::uuid,auth.uid(),'Fremder Verein');
  raise exception 'TEST: Unterhaltung in fremdem Verein akzeptiert';
 exception when sqlstate '42501' then null;end;
 begin
  insert into public.coach_conversations(workspace_id,user_id,title)
   values(current_setting('test.club')::uuid,'93000000-0000-4000-8000-000000000003','Fremde Person');
  raise exception 'TEST: Unterhaltung fuer fremde Person akzeptiert';
 exception when sqlstate '42501' then null;end;

 insert into public.coach_messages(conversation_id,role,content)
  values(cid,'user','Welcher Schwerpunkt passt diese Woche?') returning id into mid;
 perform set_config('test.msg_a',mid::text,true);
 select role,content,proposal,proposal_status,input_tokens,output_tokens,cost_microusd,created_at into r
  from public.coach_messages where id=mid;
 if r.role<>'user' or r.content<>'Welcher Schwerpunkt passt diese Woche?' then
  raise exception 'TEST: Felder der Nachricht falsch';
 end if;
 if r.proposal is not null or r.proposal_status<>'open'
  or r.input_tokens is not null or r.output_tokens is not null or r.cost_microusd is not null then
  raise exception 'TEST: Standardwerte der Nachricht falsch';
 end if;
 if r.created_at is null then raise exception 'TEST: Zeitstempel der Nachricht fehlt';end if;
 insert into public.coach_messages(conversation_id,role,content,proposal,proposal_status,input_tokens,output_tokens,cost_microusd)
  values(cid,'assistant','Vorschlag: Passspiel.', '{"kind":"plan"}'::jsonb,'open',100,200,1500)
  returning id into mid;
 perform set_config('test.msg_a2',mid::text,true);
 select proposal,proposal_status,input_tokens,output_tokens,cost_microusd into r from public.coach_messages where id=mid;
 if r.proposal->>'kind'<>'plan' or r.proposal_status<>'open' or r.input_tokens<>100
  or r.output_tokens<>200 or r.cost_microusd<>1500 then
  raise exception 'TEST: Vorschlagsfelder der Nachricht falsch';
 end if;
 select count(*) into n from public.coach_conversations where id=cid;
 if n<>1 then raise exception 'TEST: A sah eigene Unterhaltung nicht (%)',n;end if;
 select count(*) into n from public.coach_messages where conversation_id=cid;
 if n<>2 then raise exception 'TEST: A sah eigene Nachrichten nicht (%)',n;end if;
end $$;

-- 3. Person B (Mitglied desselben Vereins) sieht keine Zeile von A und darf
-- nichts an A's Unterhaltung schreiben.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.coach_conversations where id=current_setting('test.conv_a')::uuid;
 if n<>0 then raise exception 'TEST: B sah fremde Unterhaltung (%)',n;end if;
 select count(*) into n from public.coach_messages where conversation_id=current_setting('test.conv_a')::uuid;
 if n<>0 then raise exception 'TEST: B sah fremde Nachrichten (%)',n;end if;
 begin
  insert into public.coach_messages(conversation_id,role,content)
   values(current_setting('test.conv_a')::uuid,'user','Fremde Nachricht');
  raise exception 'TEST: B legte Nachricht in fremder Unterhaltung an';
 exception when sqlstate '42501' then null;end;
 update public.coach_conversations set title='Fremd' where id=current_setting('test.conv_a')::uuid;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: B aenderte fremde Unterhaltung (%)',n;end if;
 update public.coach_messages set proposal_status='discarded',proposal='{"kind":"plan"}'::jsonb
  where id=current_setting('test.msg_a')::uuid;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: B aenderte fremde Nachricht (%)',n;end if;
 delete from public.coach_messages where id=current_setting('test.msg_a')::uuid;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: B loeschte fremde Nachricht (%)',n;end if;
 delete from public.coach_conversations where id=current_setting('test.conv_a')::uuid;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: B loeschte fremde Unterhaltung (%)',n;end if;
 insert into public.coach_conversations(workspace_id,user_id,title)
  values(current_setting('test.club')::uuid,auth.uid(),'Eigene Unterhaltung B');
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: B konnte eigene Unterhaltung nicht anlegen (%)',n;end if;
end $$;

-- 4. Person A aktualisiert proposal_status und sieht die Aenderung.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare n int; r record; begin
 update public.coach_messages set proposal_status='applied'
  where id=current_setting('test.msg_a2')::uuid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: A konnte proposal_status nicht aendern (%)',n;end if;
 select proposal_status into r from public.coach_messages where id=current_setting('test.msg_a2')::uuid;
 if r.proposal_status<>'applied' then raise exception 'TEST: proposal_status nicht applied';end if;
 update public.coach_conversations set title='Spielplanung U15 neu',updated_at=now()
  where id=current_setting('test.conv_a')::uuid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: A konnte Unterhaltung nicht aendern (%)',n;end if;
 select count(*) into n from public.coach_messages where conversation_id=current_setting('test.conv_a')::uuid;
 if n<>2 then raise exception 'TEST: A sah nach Aenderung % Nachrichten',n;end if;
end $$;

-- 5. Grenzen und Checks: Titel, Inhalt, Rolle, proposal_status, proposal.
do $$ declare cid uuid:=current_setting('test.conv_a')::uuid; begin
 begin insert into public.coach_conversations(workspace_id,user_id,title)
  values(current_setting('test.club')::uuid,auth.uid(),'');
  raise exception 'TEST: leerer Titel akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.coach_conversations(workspace_id,user_id,title)
  values(current_setting('test.club')::uuid,auth.uid(),repeat('t',121));
  raise exception 'TEST: Titel 121 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.coach_messages(conversation_id,role,content)
  values(cid,'user',repeat('c',12001));
  raise exception 'TEST: Inhalt 12001 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.coach_messages(conversation_id,role,content)
  values(cid,'system','Systemnachricht');
  raise exception 'TEST: Rolle system akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.coach_messages(conversation_id,role,content,proposal_status)
  values(cid,'assistant','Bogus','bogus');
  raise exception 'TEST: proposal_status bogus akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.coach_messages(conversation_id,role,content,proposal_status)
  values(cid,'assistant','Angewendet ohne Vorschlag','applied');
  raise exception 'TEST: proposal null mit proposal_status applied akzeptiert';exception when sqlstate '23514' then null;end;
 -- Verworfener Vorschlag mit gesetztem proposal ist erlaubt.
 insert into public.coach_messages(conversation_id,role,content,proposal,proposal_status)
  values(cid,'assistant','Verworfen','{"kind":"plan"}'::jsonb,'discarded');
end $$;

-- 6. Person A loescht die Unterhaltung; die Nachrichten verschwinden per Kaskade.
do $$ declare n int; begin
 delete from public.coach_conversations where id=current_setting('test.conv_a')::uuid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: A konnte eigene Unterhaltung nicht loeschen (%)',n;end if;
 select count(*) into n from public.coach_messages where conversation_id=current_setting('test.conv_a')::uuid;
 if n<>0 then raise exception 'TEST: Nachrichten nach Unterhaltungsloeschung sichtbar (%)',n;end if;
end $$;

-- Als Eigentuemer: Nachrichten sind tatsaechlich weg, B's Unterhaltung bleibt.
reset role;
do $$ declare n int; begin
 select count(*) into n from public.coach_messages where conversation_id=current_setting('test.conv_a')::uuid;
 if n<>0 then raise exception 'TEST: Nachrichten nach Kaskade uebrig (%)',n;end if;
 select count(*) into n from public.coach_conversations where id=current_setting('test.conv_a')::uuid;
 if n<>0 then raise exception 'TEST: Unterhaltung nach Loeschung uebrig (%)',n;end if;
 select count(*) into n from public.coach_conversations
  where user_id='93000000-0000-4000-8000-000000000003';
 if n<>1 then raise exception 'TEST: Unterhaltung von B beschaedigt (%)',n;end if;
end $$;

rollback;
select 'Co-Trainer Chat: columns, RLS, grants, roles, constraints and cascade passed; transaction rolled back' as result;
