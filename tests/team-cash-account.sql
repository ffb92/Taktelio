begin;
-- Kontolöschung und Datenexport kennen zusätzlich die Mannschaftskasse.
-- * Export: Beiträge, Ein-/Ausgaben, eigene Zahlungsstände und eigene
--   Kassenwart-Zuordnungen der Person; fremde Zeilen und fremde Vereine fehlen.
-- * Purge: Zahlungsstände und Kassenwart-Zuordnungen der Person verschwinden,
--   Beiträge und Ein-/Ausgaben des Vereins bleiben mit entkoppeltem Autor.
-- * Rechte: Purge nur service_role, Export nur authenticated mit Sitzung.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('93000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{"taktelio_profile":{"firstName":"Olaf","lastName":"Owner"}}'),
('93000000-0000-4000-8000-000000000002','target@example.invalid',now(),'{"taktelio_profile":{"firstName":"Tina","lastName":"Target","phone":"+49 170 2222222"}}'),
('93000000-0000-4000-8000-000000000003','player@example.invalid',now(),'{}');

-- Inhaber legt den Verein an (macht ihn zum Inhaber).
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.wid',public.create_workspace('Kassenverein')::text,true);
reset role;

insert into public.memberships(workspace_id,user_id,role) values
(current_setting('test.wid')::uuid,'93000000-0000-4000-8000-000000000002','trainer'),
(current_setting('test.wid')::uuid,'93000000-0000-4000-8000-000000000003','player');

insert into public.teams(id,workspace_id,name,created_by) values
('93000001-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'Kasse Purge','93000000-0000-4000-8000-000000000002');

insert into public.team_members(team_id,user_id,role) values
('93000001-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000002','coach'),
('93000001-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000003','player');

-- Beiträge: einer von der Zielperson, zwei des Inhabers.
insert into public.team_fees(id,workspace_id,team_id,title,amount_cents,season,due_on,created_by,created_at,updated_at) values
('93000002-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'93000001-0000-4000-8000-000000000001','Jahresbeitrag',5000,'2026/27','2027-01-31','93000000-0000-4000-8000-000000000002','2027-01-02T10:00:00Z','2027-01-02T10:00:00Z'),
('93000002-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'93000001-0000-4000-8000-000000000001','Kassenwartbeitrag',1500,'2026/27',null,'93000000-0000-4000-8000-000000000001','2027-01-02T11:00:00Z','2027-01-02T11:00:00Z'),
('93000002-0000-4000-8000-000000000003',current_setting('test.wid')::uuid,'93000001-0000-4000-8000-000000000001','Fremdbeitrag',900,'',null,'93000000-0000-4000-8000-000000000001','2027-01-02T12:00:00Z','2027-01-02T12:00:00Z');

-- Zahlungsstände: die Zielperson hat zwei, der Spieler drei; der Beitrag des
-- Inhabers F3 betrifft nur den Spieler.
insert into public.team_fee_charges(fee_id,user_id,status,paid_on,note,updated_at) values
('93000002-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000002','paid','2027-01-15','BAR','2027-01-15T09:00:00Z'),
('93000002-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000002','waived',null,'Erlassen','2027-01-02T12:00:00Z'),
('93000002-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000003','open',null,'','2027-01-02T10:00:00Z'),
('93000002-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000003','open',null,'','2027-01-02T11:00:00Z'),
('93000002-0000-4000-8000-000000000003','93000000-0000-4000-8000-000000000003','open',null,'','2027-01-02T12:00:00Z');

-- Ein-/Ausgaben: eine der Zielperson, eine des Inhabers.
insert into public.team_cash_entries(id,workspace_id,team_id,kind,amount_cents,entry_date,description,created_by,created_at,updated_at) values
('93000003-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'93000001-0000-4000-8000-000000000001','expense',1200,'2027-01-10','Bälle kaufen','93000000-0000-4000-8000-000000000002','2027-01-10T10:00:00Z','2027-01-10T10:00:00Z'),
('93000003-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'93000001-0000-4000-8000-000000000001','income',3000,'2027-01-12','Spende','93000000-0000-4000-8000-000000000001','2027-01-12T10:00:00Z','2027-01-12T10:00:00Z');

-- Kassenwarte: die Zielperson und der Spieler.
insert into public.team_treasurers(team_id,user_id,created_by,created_at) values
('93000001-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000002','93000000-0000-4000-8000-000000000001','2027-01-02T09:00:00Z'),
('93000001-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000003','93000000-0000-4000-8000-000000000001','2027-01-02T09:30:00Z');

-- 1. Export der Zielperson vor der Löschung: vier Kassenbereiche mit den
--    eigenen Zeilen, keine fremden Beiträge/Einträge.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ declare r jsonb; txt text; begin
 r:=public.export_user_data();
 txt:=r::text;
 if jsonb_typeof(r->'team_fees') is distinct from 'array' or jsonb_array_length(r->'team_fees')<>1 then raise exception 'TEST: team_fees im Export %',r->'team_fees'; end if;
 if r->'team_fees'->0->>'id'<>'93000002-0000-4000-8000-000000000001' or r->'team_fees'->0->>'title'<>'Jahresbeitrag'
  or (r->'team_fees'->0->>'amountCents')::int<>5000 or r->'team_fees'->0->>'season'<>'2026/27'
  or r->'team_fees'->0->>'dueOn'<>'2027-01-31' or r->'team_fees'->0->>'teamName'<>'Kasse Purge'
  or r->'team_fees'->0->>'workspaceName'<>'Kassenverein'
  or r->'team_fees'->0->>'teamId'<>'93000001-0000-4000-8000-000000000001' then
  raise exception 'TEST: team_fees Zeile %',r->'team_fees'->0;
 end if;
 if jsonb_typeof(r->'team_cash_entries') is distinct from 'array' or jsonb_array_length(r->'team_cash_entries')<>1 then raise exception 'TEST: team_cash_entries im Export %',r->'team_cash_entries'; end if;
 if r->'team_cash_entries'->0->>'id'<>'93000003-0000-4000-8000-000000000001' or r->'team_cash_entries'->0->>'kind'<>'expense'
  or (r->'team_cash_entries'->0->>'amountCents')::int<>1200 or r->'team_cash_entries'->0->>'entryDate'<>'2027-01-10'
  or r->'team_cash_entries'->0->>'description'<>'Bälle kaufen' or r->'team_cash_entries'->0->>'teamName'<>'Kasse Purge' then
  raise exception 'TEST: team_cash_entries Zeile %',r->'team_cash_entries'->0;
 end if;
 if jsonb_typeof(r->'team_fee_charges') is distinct from 'array' or jsonb_array_length(r->'team_fee_charges')<>2 then raise exception 'TEST: team_fee_charges im Export %',r->'team_fee_charges'; end if;
 if r->'team_fee_charges'->0->>'feeId'<>'93000002-0000-4000-8000-000000000001' or r->'team_fee_charges'->0->>'feeTitle'<>'Jahresbeitrag'
  or r->'team_fee_charges'->0->>'status'<>'paid' or r->'team_fee_charges'->0->>'paidOn'<>'2027-01-15'
  or r->'team_fee_charges'->0->>'note'<>'BAR' or (r->'team_fee_charges'->0->>'amountCents')::int<>5000
  or r->'team_fee_charges'->0->>'dueOn'<>'2027-01-31' or r->'team_fee_charges'->0->>'teamName'<>'Kasse Purge' then
  raise exception 'TEST: team_fee_charges Zeile 1 %',r->'team_fee_charges'->0;
 end if;
 if r->'team_fee_charges'->1->>'feeId'<>'93000002-0000-4000-8000-000000000002' or r->'team_fee_charges'->1->>'feeTitle'<>'Kassenwartbeitrag'
  or r->'team_fee_charges'->1->>'status'<>'waived' or r->'team_fee_charges'->1->>'paidOn' is not null
  or r->'team_fee_charges'->1->>'note'<>'Erlassen' then
  raise exception 'TEST: team_fee_charges Zeile 2 %',r->'team_fee_charges'->1;
 end if;
 if jsonb_typeof(r->'team_treasurers') is distinct from 'array' or jsonb_array_length(r->'team_treasurers')<>1 then raise exception 'TEST: team_treasurers im Export %',r->'team_treasurers'; end if;
 if r->'team_treasurers'->0->>'teamId'<>'93000001-0000-4000-8000-000000000001' or r->'team_treasurers'->0->>'teamName'<>'Kasse Purge'
  or r->'team_treasurers'->0->>'workspaceName'<>'Kassenverein' or r->'team_treasurers'->0->>'createdAt' is null then
  raise exception 'TEST: team_treasurers Zeile %',r->'team_treasurers'->0;
 end if;
 if position('Fremdbeitrag' in txt)>0 then raise exception 'TEST: fremder Beitrag im Export der Zielperson'; end if;
 if position('Spende' in txt)>0 then raise exception 'TEST: fremde Ausgabe im Export der Zielperson'; end if;
end $$;

-- 2. Export des Spielers: nur der eigene Zahlungsstand und die eigene
--    Kassenwart-Zeile, keine Beiträge/Einträge, nichts von der Zielperson.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare r jsonb; txt text; begin
 r:=public.export_user_data();
 txt:=r::text;
 if jsonb_typeof(r->'team_fees') is distinct from 'array' or jsonb_array_length(r->'team_fees')<>0 then raise exception 'TEST: Spieler sah team_fees %',r->'team_fees'; end if;
 if jsonb_typeof(r->'team_cash_entries') is distinct from 'array' or jsonb_array_length(r->'team_cash_entries')<>0 then raise exception 'TEST: Spieler sah team_cash_entries %',r->'team_cash_entries'; end if;
 if jsonb_typeof(r->'team_fee_charges') is distinct from 'array' or jsonb_array_length(r->'team_fee_charges')<>3 then raise exception 'TEST: team_fee_charges des Spielers %',r->'team_fee_charges'; end if;
 if not exists(select 1 from jsonb_array_elements(r->'team_fee_charges') e where e->>'feeId'='93000002-0000-4000-8000-000000000003' and e->>'feeTitle'='Fremdbeitrag' and e->>'status'='open') then
  raise exception 'TEST: eigene dritte Charge fehlt %',r->'team_fee_charges';
 end if;
 if exists(select 1 from jsonb_array_elements(r->'team_fee_charges') e where e->>'note'<>'' or e->>'status'<>'open') then
  raise exception 'TEST: fremde Charge im Export des Spielers %',r->'team_fee_charges';
 end if;
 if jsonb_typeof(r->'team_treasurers') is distinct from 'array' or jsonb_array_length(r->'team_treasurers')<>1 then raise exception 'TEST: team_treasurers des Spielers %',r->'team_treasurers'; end if;
 if position('Bälle kaufen' in txt)>0 or position('Spende' in txt)>0 or position('BAR' in txt)>0 or position('Erlassen' in txt)>0 then
  raise exception 'TEST: fremde Kassendaten im Export des Spielers';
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
 if (c->>'team_fee_charges')::int<>2 or (c->>'team_treasurers')::int<>1
  or (c->>'team_fees_creator')::int<>1 or (c->>'team_cash_entries_creator')::int<>1 then
  raise exception 'TEST: Kassen-Zähler des Purge %',c;
 end if;
end $$;

do $$ declare n int; begin
 -- Zahlungsstände und Kassenwart-Zuordnungen der Zielperson sind entfernt.
 select count(*) into n from public.team_fee_charges where user_id='93000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: Zahlungsstände der Zielperson übrig (%)',n; end if;
 select count(*) into n from public.team_treasurers where user_id='93000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: Kassenwart-Zeilen der Zielperson übrig (%)',n; end if;
 select count(*) into n from public.team_fee_charges where user_id='93000000-0000-4000-8000-000000000003';
 if n<>3 then raise exception 'TEST: Zahlungsstände des Spielers verloren (%)',n; end if;
 select count(*) into n from public.team_treasurers where user_id='93000000-0000-4000-8000-000000000003';
 if n<>1 then raise exception 'TEST: Kassenwart-Zeile des Spielers verloren (%)',n; end if;

 -- Beiträge und Ein-/Ausgaben bleiben, Autor der Zielperson wird entkoppelt.
 select count(*) into n from public.team_fees
  where id='93000002-0000-4000-8000-000000000001' and created_by is null and title='Jahresbeitrag' and amount_cents=5000;
 if n<>1 then raise exception 'TEST: Beitrag der Zielperson gelöscht oder nicht entkoppelt (%)',n; end if;
 select count(*) into n from public.team_fees where created_by='93000000-0000-4000-8000-000000000001';
 if n<>2 then raise exception 'TEST: Beiträge des Inhabers verändert (%)',n; end if;
 select count(*) into n from public.team_fees where created_by='93000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: Beiträge mit Autor der Zielperson übrig (%)',n; end if;
 select count(*) into n from public.team_cash_entries
  where id='93000003-0000-4000-8000-000000000001' and created_by is null and description='Bälle kaufen' and amount_cents=1200;
 if n<>1 then raise exception 'TEST: Eintrag der Zielperson gelöscht oder nicht entkoppelt (%)',n; end if;
 select count(*) into n from public.team_cash_entries
  where id='93000003-0000-4000-8000-000000000002' and created_by='93000000-0000-4000-8000-000000000001' and description='Spende';
 if n<>1 then raise exception 'TEST: Eintrag des Inhabers verändert'; end if;
 select count(*) into n from public.team_cash_entries where created_by='93000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: Einträge mit Autor der Zielperson übrig (%)',n; end if;
end $$;

-- 6. Export der Zielperson nach dem Purge: die vier Schlüssel bleiben als
--    leere Arrays erhalten.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ declare r jsonb; k text; begin
 r:=public.export_user_data();
 foreach k in array array['team_fees','team_cash_entries','team_fee_charges','team_treasurers'] loop
  if jsonb_typeof(r->k) is distinct from 'array' or jsonb_array_length(r->k)<>0 then
   raise exception 'TEST: % nach Purge nicht leer %',k,r->k;
  end if;
 end loop;
end $$;
reset role;

-- 7. Zweiter Lauf: alle Zähler 0. Danach lässt sich das Auth-Konto ohne
--    Fremdschlüsselfehler löschen.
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
 select count(*) into n from public.team_fees where title in('Jahresbeitrag','Kassenwartbeitrag','Fremdbeitrag');
 if n<>3 then raise exception 'TEST: Beiträge nach Kontolöschung verloren (%)',n; end if;
 select count(*) into n from public.team_fee_charges;
 if n<>3 then raise exception 'TEST: fremde Zahlungsstände nach Kontolöschung verloren (%)',n; end if;
 select count(*) into n from public.team_treasurers;
 if n<>1 then raise exception 'TEST: fremde Kassenwart-Zeile nach Kontolöschung verloren (%)',n; end if;
end $$;

rollback;
select 'Mannschaftskasse in Kontoloeschung und Datenexport: vier Export-Schluessel, Purge-Zaehler, Entkopplung, Rechte und Idempotenz passed; transaction rolled back' as result;
