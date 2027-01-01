begin;
-- Kontolöschung und Datenexport kennen zusätzlich den Co-Trainer-Chatverlauf.
-- * Export: eigene Unterhaltungen (coachConversations) und Nachrichten samt
--   Vorschlag (coachMessages) der Person; fremde Zeilen und fremde Vereine fehlen.
-- * Purge: Nachrichten der Person über die eigenen Unterhaltungen und die
--   Unterhaltungen selbst verschwinden, fremde Zeilen bleiben; Zähler
--   coach_messages und coach_conversations stimmen.
-- * Rechte: Purge nur service_role, Export nur authenticated mit Sitzung.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('93000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{"taktelio_profile":{"firstName":"Olaf","lastName":"Owner"}}'),
('93000000-0000-4000-8000-000000000002','target@example.invalid',now(),'{"taktelio_profile":{"firstName":"Tina","lastName":"Target","phone":"+49 170 2222222"}}'),
('93000000-0000-4000-8000-000000000003','player@example.invalid',now(),'{}');

-- Inhaber legt den Verein an (macht ihn zum Inhaber).
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.wid',public.create_workspace('Coachverein')::text,true);
reset role;

insert into public.memberships(workspace_id,user_id,role) values
(current_setting('test.wid')::uuid,'93000000-0000-4000-8000-000000000002','trainer'),
(current_setting('test.wid')::uuid,'93000000-0000-4000-8000-000000000003','player');

insert into public.teams(id,workspace_id,name,created_by) values
('93000001-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'Coach Purge','93000000-0000-4000-8000-000000000002');

insert into public.team_members(team_id,user_id,role) values
('93000001-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000002','coach'),
('93000001-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000003','player');

-- Unterhaltungen: eine der Zielperson, eine des Spielers.
insert into public.coach_conversations(id,workspace_id,user_id,team_id,title,created_at,updated_at) values
('93000002-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'93000000-0000-4000-8000-000000000002','93000001-0000-4000-8000-000000000001','Spielplanung U15','2027-01-02T10:00:00Z','2027-01-02T11:00:00Z'),
('93000002-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'93000000-0000-4000-8000-000000000003',null,'Fremde Unterhaltung','2027-01-02T12:00:00Z','2027-01-02T12:30:00Z');

-- Nachrichten: zwei der Zielperson (eine mit Vorschlag), eine des Spielers.
insert into public.coach_messages(id,conversation_id,role,content,proposal,proposal_status,created_at) values
('93000003-0000-4000-8000-000000000001','93000002-0000-4000-8000-000000000001','user','Welcher Schwerpunkt passt diese Woche?',null,'open','2027-01-02T10:00:00Z'),
('93000003-0000-4000-8000-000000000002','93000002-0000-4000-8000-000000000001','assistant','Vorschlag: Passspiel.','{"kind":"plan","record":{"criteria":{},"mode":"weekly","plan":[]},"teamId":"93000001-0000-4000-8000-000000000001"}'::jsonb,'open','2027-01-02T10:01:00Z'),
('93000003-0000-4000-8000-000000000003','93000002-0000-4000-8000-000000000002','assistant','Fremdnachricht mit Vorschlag','{"kind":"plan"}'::jsonb,'open','2027-01-02T12:00:00Z');

-- 1. Export der Zielperson vor der Löschung: eigene Unterhaltung und
--    Nachrichten, nichts vom Spieler.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ declare r jsonb; txt text; begin
 r:=public.export_user_data();
 txt:=r::text;
 if jsonb_typeof(r->'coachConversations') is distinct from 'array' or jsonb_array_length(r->'coachConversations')<>1 then
  raise exception 'TEST: coachConversations im Export %',r->'coachConversations';
 end if;
 if r->'coachConversations'->0->>'id'<>'93000002-0000-4000-8000-000000000001'
  or r->'coachConversations'->0->>'title'<>'Spielplanung U15'
  or r->'coachConversations'->0->>'teamId'<>'93000001-0000-4000-8000-000000000001'
  or r->'coachConversations'->0->>'workspaceId'<>current_setting('test.wid')
  or r->'coachConversations'->0->>'workspaceName'<>'Coachverein'
  or r->'coachConversations'->0->>'teamName'<>'Coach Purge'
  or r->'coachConversations'->0->>'createdAt' is null
  or r->'coachConversations'->0->>'updatedAt' is null then
  raise exception 'TEST: coachConversations Zeile %',r->'coachConversations'->0;
 end if;
 if position('2027-01-02T10:00:00' in r->'coachConversations'->0->>'createdAt')<>1
  or position('2027-01-02T11:00:00' in r->'coachConversations'->0->>'updatedAt')<>1 then
  raise exception 'TEST: coachConversations Zeitstempel %',r->'coachConversations'->0;
 end if;

 if jsonb_typeof(r->'coachMessages') is distinct from 'array' or jsonb_array_length(r->'coachMessages')<>2 then
  raise exception 'TEST: coachMessages im Export %',r->'coachMessages';
 end if;
 if r->'coachMessages'->0->>'conversationId'<>'93000002-0000-4000-8000-000000000001'
  or r->'coachMessages'->0->>'role'<>'user'
  or r->'coachMessages'->0->>'content'<>'Welcher Schwerpunkt passt diese Woche?'
  or r->'coachMessages'->0->'proposal' is distinct from 'null'::jsonb
  or r->'coachMessages'->0->>'proposalStatus'<>'open' then
  raise exception 'TEST: coachMessages Zeile 1 %',r->'coachMessages'->0;
 end if;
 if r->'coachMessages'->1->>'conversationId'<>'93000002-0000-4000-8000-000000000001'
  or r->'coachMessages'->1->>'role'<>'assistant'
  or r->'coachMessages'->1->>'content'<>'Vorschlag: Passspiel.'
  or r->'coachMessages'->1->'proposal'->>'kind'<>'plan'
  or r->'coachMessages'->1->'proposal'->'record'->>'mode'<>'weekly'
  or r->'coachMessages'->1->>'proposalStatus'<>'open'
  or r->'coachMessages'->1->>'createdAt' is null then
  raise exception 'TEST: coachMessages Zeile 2 %',r->'coachMessages'->1;
 end if;
 if position('Fremdnachricht' in txt)>0 or position('Fremde Unterhaltung' in txt)>0 then
  raise exception 'TEST: fremde Chatdaten im Export der Zielperson';
 end if;
end $$;

-- 2. Export des Spielers: nur die eigene Unterhaltung und Nachricht, nichts
--    von der Zielperson.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare r jsonb; txt text; begin
 r:=public.export_user_data();
 txt:=r::text;
 if jsonb_typeof(r->'coachConversations') is distinct from 'array' or jsonb_array_length(r->'coachConversations')<>1 then
  raise exception 'TEST: Spieler sah coachConversations %',r->'coachConversations';
 end if;
 if r->'coachConversations'->0->>'title'<>'Fremde Unterhaltung' or r->'coachConversations'->0->>'teamId' is not null then
  raise exception 'TEST: coachConversations des Spielers %',r->'coachConversations'->0;
 end if;
 if jsonb_typeof(r->'coachMessages') is distinct from 'array' or jsonb_array_length(r->'coachMessages')<>1 then
  raise exception 'TEST: Spieler sah coachMessages %',r->'coachMessages';
 end if;
 if r->'coachMessages'->0->>'content'<>'Fremdnachricht mit Vorschlag' or r->'coachMessages'->0->>'role'<>'assistant' then
  raise exception 'TEST: coachMessages des Spielers %',r->'coachMessages'->0;
 end if;
 if position('Spielplanung U15' in txt)>0 or position('Welcher Schwerpunkt' in txt)>0 or position('Vorschlag: Passspiel.' in txt)>0 then
  raise exception 'TEST: Chatdaten der Zielperson im Export des Spielers';
 end if;
end $$;

-- 3. Export ohne Sitzung wird abgelehnt; anon darf nicht exportieren.
select set_config('request.jwt.claims','',true);
do $$ begin
 begin perform public.export_user_data(); raise exception 'TEST: Export ohne Sitzung'; exception when raise_exception then if SQLERRM like 'TEST:%' then raise; end if; end;
end $$;
reset role;
grant usage on schema public to anon;
set local role anon;
do $$ begin
 begin perform public.export_user_data(); raise exception 'TEST: anon exportierte Daten'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 4. authenticated und anon dürfen den Purge nicht ausführen.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ begin
 begin
  perform public.purge_account_data('93000000-0000-4000-8000-000000000002');
  raise exception 'TEST: authenticated purge allowed';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin
  perform public.purge_account_data('93000000-0000-4000-8000-000000000002');
  raise exception 'TEST: anon purge allowed';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;

-- 5. Purge der Zielperson als service_role.
set local role service_role;
select set_config('test.purge',public.purge_account_data('93000000-0000-4000-8000-000000000002')::text,true);
reset role;

do $$ declare r jsonb:=current_setting('test.purge')::jsonb; c jsonb; begin
 if (r->>'ok')::boolean is not true or (r->>'emailFound')::boolean is not true then raise exception 'TEST: Purge-Ergebnis %',r; end if;
 c:=r->'counts';
 if (c->>'coach_messages')::int<>2 or (c->>'coach_conversations')::int<>1 then
  raise exception 'TEST: Chat-Zähler des Purge %',c;
 end if;
end $$;

do $$ declare n int; begin
 -- Unterhaltung und Nachrichten der Zielperson sind entfernt.
 select count(*) into n from public.coach_conversations where user_id='93000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: Unterhaltungen der Zielperson übrig (%)',n; end if;
 select count(*) into n from public.coach_messages where conversation_id='93000002-0000-4000-8000-000000000001';
 if n<>0 then raise exception 'TEST: Nachrichten der Zielperson übrig (%)',n; end if;

 -- Fremde Zeilen bleiben unversehrt.
 select count(*) into n from public.coach_conversations
  where id='93000002-0000-4000-8000-000000000002' and user_id='93000000-0000-4000-8000-000000000003' and title='Fremde Unterhaltung';
 if n<>1 then raise exception 'TEST: fremde Unterhaltung verloren oder verändert (%)',n; end if;
 select count(*) into n from public.coach_messages
  where id='93000003-0000-4000-8000-000000000003' and conversation_id='93000002-0000-4000-8000-000000000002' and content='Fremdnachricht mit Vorschlag';
 if n<>1 then raise exception 'TEST: fremde Nachricht verloren oder verändert (%)',n; end if;
end $$;

-- 6. Export der Zielperson nach dem Purge: beide Schlüssel bleiben als leere
--    Arrays erhalten.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ declare r jsonb; k text; begin
 r:=public.export_user_data();
 foreach k in array array['coachConversations','coachMessages'] loop
  if jsonb_typeof(r->k) is distinct from 'array' or jsonb_array_length(r->k)<>0 then
   raise exception 'TEST: % nach Purge nicht leer %',k,r->k;
  end if;
 end loop;
end $$;
reset role;

-- 7. Zweiter Lauf: alle Zähler 0. Danach lässt sich das Auth-Konto ohne
--    Fremdschlüsselfehler löschen; der Spieler behält seine Zeilen.
set local role service_role;
select set_config('test.purge2',public.purge_account_data('93000000-0000-4000-8000-000000000002')::text,true);
reset role;
do $$ declare r jsonb:=current_setting('test.purge2')::jsonb; k text; begin
 if (r->>'ok')::boolean is not true then raise exception 'TEST: zweiter Purge fehlgeschlagen %',r; end if;
 for k in select jsonb_object_keys(r->'counts') loop
  if (r->'counts'->>k)::int<>0 then raise exception 'TEST: zweiter Purge änderte % = %',k,r->'counts'->>k; end if;
 end loop;
end $$;

do $$ declare n int; begin
 delete from auth.users where id='93000000-0000-4000-8000-000000000002';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Auth-Konto der Zielperson nicht gelöscht (%)',n; end if;
 select count(*) into n from public.coach_conversations where id='93000002-0000-4000-8000-000000000002';
 if n<>1 then raise exception 'TEST: fremde Unterhaltung nach Kontolöschung verloren (%)',n; end if;
 select count(*) into n from public.coach_messages where id='93000003-0000-4000-8000-000000000003';
 if n<>1 then raise exception 'TEST: fremde Nachricht nach Kontolöschung verloren (%)',n; end if;
end $$;

rollback;
select 'Co-Trainer-Chat in Kontoloeschung und Datenexport: zwei Export-Schluessel, Purge-Zaehler, fremde Zeilen, Rechte und Idempotenz passed; transaction rolled back' as result;
