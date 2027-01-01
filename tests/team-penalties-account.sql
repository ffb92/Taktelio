begin;
-- Kontolöschung und Datenexport kennen zusätzlich Strafen und Strafenkatalog.
-- * Export: eigene Strafen mit Titel, Team, Verein, Betrag, Status, bezahlt am,
--   Notiz und Anlagezeitpunkt; selbst angelegte Katalogeinträge; fremde Zeilen
--   und fremde Vereine fehlen.
-- * Purge: Strafen der Person verschwinden, ihr Autor in Strafen und Katalog
--   wird entkoppelt; Zeilen des Vereins bleiben stehen.
-- * Rechte: Purge nur service_role, Export nur authenticated mit Sitzung.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('94000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{"taktelio_profile":{"firstName":"Olaf","lastName":"Owner"}}'),
('94000000-0000-4000-8000-000000000002','target@example.invalid',now(),'{"taktelio_profile":{"firstName":"Tina","lastName":"Target","phone":"+49 170 3333333"}}'),
('94000000-0000-4000-8000-000000000003','player@example.invalid',now(),'{}');

-- Inhaber legt den Verein an (macht ihn zum Inhaber).
select set_config('request.jwt.claims','{"sub":"94000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.wid',public.create_workspace('Strafenverein')::text,true);
reset role;

insert into public.memberships(workspace_id,user_id,role) values
(current_setting('test.wid')::uuid,'94000000-0000-4000-8000-000000000002','trainer'),
(current_setting('test.wid')::uuid,'94000000-0000-4000-8000-000000000003','player');

insert into public.teams(id,workspace_id,name,created_by) values
('94000001-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'Strafen Purge','94000000-0000-4000-8000-000000000002');

insert into public.team_members(team_id,user_id,role) values
('94000001-0000-4000-8000-000000000001','94000000-0000-4000-8000-000000000002','coach'),
('94000001-0000-4000-8000-000000000001','94000000-0000-4000-8000-000000000003','player');

-- Katalog: ein Eintrag der Zielperson, einer des Inhabers.
insert into public.team_penalty_catalog(id,workspace_id,team_id,title,amount_cents,created_by,created_at,updated_at) values
('94000002-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'94000001-0000-4000-8000-000000000001','Verspätung',500,'94000000-0000-4000-8000-000000000002','2027-01-02T10:00:00Z','2027-01-02T10:00:00Z'),
('94000002-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'94000001-0000-4000-8000-000000000001','Handy',1000,'94000000-0000-4000-8000-000000000001','2027-01-02T11:00:00Z','2027-01-02T11:00:00Z');

-- Strafen: zwei der Zielperson (eine vom Inhaber vergeben), zwei des Spielers
-- (eine von der Zielperson vergeben).
insert into public.team_penalties(id,workspace_id,team_id,catalog_id,user_id,title,amount_cents,status,paid_on,note,created_by,created_at,updated_at) values
('94000003-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'94000001-0000-4000-8000-000000000001','94000002-0000-4000-8000-000000000001','94000000-0000-4000-8000-000000000002','Verspätung',500,'paid','2027-01-15','BAR','94000000-0000-4000-8000-000000000002','2027-01-02T10:00:00Z','2027-01-15T09:00:00Z'),
('94000003-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'94000001-0000-4000-8000-000000000001',null,'94000000-0000-4000-8000-000000000002','Frei vergeben',700,'open',null,'','94000000-0000-4000-8000-000000000001','2027-01-02T12:00:00Z','2027-01-02T12:00:00Z'),
('94000003-0000-4000-8000-000000000003',current_setting('test.wid')::uuid,'94000001-0000-4000-8000-000000000001','94000002-0000-4000-8000-000000000002','94000000-0000-4000-8000-000000000003','Handy',1000,'waived',null,'Erlassen','94000000-0000-4000-8000-000000000002','2027-01-02T11:00:00Z','2027-01-02T11:00:00Z'),
('94000003-0000-4000-8000-000000000004',current_setting('test.wid')::uuid,'94000001-0000-4000-8000-000000000001',null,'94000000-0000-4000-8000-000000000003','Frei Spieler',300,'open',null,'','94000000-0000-4000-8000-000000000001','2027-01-02T13:00:00Z','2027-01-02T13:00:00Z');

-- 1. Export der Zielperson vor der Löschung: zwei eigene Strafen und der
--    selbst angelegte Katalogeintrag, keine fremden Zeilen.
select set_config('request.jwt.claims','{"sub":"94000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ declare r jsonb; txt text; begin
 r:=public.export_user_data();
 txt:=r::text;
 if jsonb_typeof(r->'team_penalties') is distinct from 'array' or jsonb_array_length(r->'team_penalties')<>2 then raise exception 'TEST: team_penalties im Export %',r->'team_penalties'; end if;
 if r->'team_penalties'->0->>'id'<>'94000003-0000-4000-8000-000000000001' or r->'team_penalties'->0->>'title'<>'Verspätung'
  or (r->'team_penalties'->0->>'amountCents')::int<>500 or r->'team_penalties'->0->>'status'<>'paid'
  or r->'team_penalties'->0->>'paidOn'<>'2027-01-15' or r->'team_penalties'->0->>'note'<>'BAR'
  or r->'team_penalties'->0->>'teamName'<>'Strafen Purge' or r->'team_penalties'->0->>'workspaceName'<>'Strafenverein'
  or r->'team_penalties'->0->>'teamId'<>'94000001-0000-4000-8000-000000000001'
  or r->'team_penalties'->0->>'createdAt' is null then
  raise exception 'TEST: team_penalties Zeile 1 %',r->'team_penalties'->0;
 end if;
 if r->'team_penalties'->1->>'id'<>'94000003-0000-4000-8000-000000000002' or r->'team_penalties'->1->>'title'<>'Frei vergeben'
  or (r->'team_penalties'->1->>'amountCents')::int<>700 or r->'team_penalties'->1->>'status'<>'open'
  or r->'team_penalties'->1->>'paidOn' is not null or r->'team_penalties'->1->>'note'<>'' then
  raise exception 'TEST: team_penalties Zeile 2 %',r->'team_penalties'->1;
 end if;
 if jsonb_typeof(r->'team_penalty_catalog') is distinct from 'array' or jsonb_array_length(r->'team_penalty_catalog')<>1 then raise exception 'TEST: team_penalty_catalog im Export %',r->'team_penalty_catalog'; end if;
 if r->'team_penalty_catalog'->0->>'id'<>'94000002-0000-4000-8000-000000000001' or r->'team_penalty_catalog'->0->>'title'<>'Verspätung'
  or (r->'team_penalty_catalog'->0->>'amountCents')::int<>500 or r->'team_penalty_catalog'->0->>'teamName'<>'Strafen Purge'
  or r->'team_penalty_catalog'->0->>'workspaceName'<>'Strafenverein'
  or r->'team_penalty_catalog'->0->>'teamId'<>'94000001-0000-4000-8000-000000000001'
  or r->'team_penalty_catalog'->0->>'createdAt' is null then
  raise exception 'TEST: team_penalty_catalog Zeile %',r->'team_penalty_catalog'->0;
 end if;
 if position('Frei Spieler' in txt)>0 or position('Erlassen' in txt)>0 then raise exception 'TEST: fremde Strafe im Export der Zielperson'; end if;
 if position('Handy' in txt)>0 then raise exception 'TEST: fremder Katalogeintrag im Export der Zielperson'; end if;
end $$;

-- 2. Export des Spielers: seine zwei Strafen, leerer Katalog, keine Strafe der
--    Zielperson.
select set_config('request.jwt.claims','{"sub":"94000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare r jsonb; txt text; begin
 r:=public.export_user_data();
 txt:=r::text;
 if jsonb_typeof(r->'team_penalties') is distinct from 'array' or jsonb_array_length(r->'team_penalties')<>2 then raise exception 'TEST: team_penalties des Spielers %',r->'team_penalties'; end if;
 if not exists(select 1 from jsonb_array_elements(r->'team_penalties') e where e->>'id'='94000003-0000-4000-8000-000000000003' and e->>'title'='Handy' and e->>'status'='waived' and e->>'note'='Erlassen' and (e->>'amountCents')::int=1000) then
  raise exception 'TEST: eigene Strafe Handy fehlt %',r->'team_penalties';
 end if;
 if not exists(select 1 from jsonb_array_elements(r->'team_penalties') e where e->>'id'='94000003-0000-4000-8000-000000000004' and e->>'title'='Frei Spieler' and e->>'status'='open') then
  raise exception 'TEST: eigene Strafe Frei Spieler fehlt %',r->'team_penalties';
 end if;
 if jsonb_typeof(r->'team_penalty_catalog') is distinct from 'array' or jsonb_array_length(r->'team_penalty_catalog')<>0 then raise exception 'TEST: Spieler sah team_penalty_catalog %',r->'team_penalty_catalog'; end if;
 if position('Verspätung' in txt)>0 or position('Frei vergeben' in txt)>0 or position('BAR' in txt)>0 then
  raise exception 'TEST: fremde Strafdaten im Export des Spielers';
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
select set_config('request.jwt.claims','{"sub":"94000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ begin
 begin
  perform public.purge_account_data('94000000-0000-4000-8000-000000000002');
  raise exception 'TEST: authenticated purge allowed';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin
  perform public.purge_account_data('94000000-0000-4000-8000-000000000002');
  raise exception 'TEST: anon purge allowed';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;

-- 5. Purge der Zielperson als service_role.
set local role service_role;
select set_config('test.purge',public.purge_account_data('94000000-0000-4000-8000-000000000002')::text,true);
reset role;

do $$ declare r jsonb:=current_setting('test.purge')::jsonb; c jsonb; begin
 if (r->>'ok')::boolean is not true or (r->>'emailFound')::boolean is not true then raise exception 'TEST: Purge-Ergebnis %',r; end if;
 c:=r->'counts';
 if (c->>'team_penalties')::int<>2
  or (c->>'team_penalties_creator')::int<>1 or (c->>'team_penalty_catalog_creator')::int<>1 then
  raise exception 'TEST: Strafen-Zähler des Purge %',c;
 end if;
end $$;

do $$ declare n int; begin
 -- Strafen der Zielperson sind entfernt, die des Spielers unversehrt.
 select count(*) into n from public.team_penalties where user_id='94000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: Strafen der Zielperson übrig (%)',n; end if;
 select count(*) into n from public.team_penalties where user_id='94000000-0000-4000-8000-000000000003';
 if n<>2 then raise exception 'TEST: Strafen des Spielers verloren (%)',n; end if;

 -- Strafen des Spielers und Katalog bleiben, Autor der Zielperson wird entkoppelt.
 select count(*) into n from public.team_penalties
  where id='94000003-0000-4000-8000-000000000003' and created_by is null and title='Handy' and amount_cents=1000 and status='waived' and note='Erlassen';
 if n<>1 then raise exception 'TEST: Strafe mit Autor der Zielperson gelöscht oder nicht entkoppelt (%)',n; end if;
 select count(*) into n from public.team_penalties
  where id='94000003-0000-4000-8000-000000000004' and created_by='94000000-0000-4000-8000-000000000001' and title='Frei Spieler';
 if n<>1 then raise exception 'TEST: Strafe des Inhabers verändert'; end if;
 select count(*) into n from public.team_penalties where created_by='94000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: Strafen mit Autor der Zielperson übrig (%)',n; end if;
 select count(*) into n from public.team_penalties where title in('Verspätung','Frei vergeben');
 if n<>0 then raise exception 'TEST: Strafen der Zielperson nach Purge noch vorhanden (%)',n; end if;
 select count(*) into n from public.team_penalty_catalog
  where id='94000002-0000-4000-8000-000000000001' and created_by is null and title='Verspätung' and amount_cents=500;
 if n<>1 then raise exception 'TEST: Katalogeintrag der Zielperson gelöscht oder nicht entkoppelt (%)',n; end if;
 select count(*) into n from public.team_penalty_catalog
  where id='94000002-0000-4000-8000-000000000002' and created_by='94000000-0000-4000-8000-000000000001' and title='Handy';
 if n<>1 then raise exception 'TEST: Katalogeintrag des Inhabers verändert'; end if;
 select count(*) into n from public.team_penalty_catalog where created_by='94000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: Katalogeinträge mit Autor der Zielperson übrig (%)',n; end if;
end $$;

-- 6. Export der Zielperson nach dem Purge: beide Schlüssel bleiben als leere
--    Arrays erhalten.
select set_config('request.jwt.claims','{"sub":"94000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ declare r jsonb; k text; begin
 r:=public.export_user_data();
 foreach k in array array['team_penalties','team_penalty_catalog'] loop
  if jsonb_typeof(r->k) is distinct from 'array' or jsonb_array_length(r->k)<>0 then
   raise exception 'TEST: % nach Purge nicht leer %',k,r->k;
  end if;
 end loop;
end $$;
reset role;

-- 7. Zweiter Lauf: alle Zähler 0. Danach lässt sich das Auth-Konto ohne
--    Fremdschlüsselfehler löschen.
set local role service_role;
select set_config('test.purge2',public.purge_account_data('94000000-0000-4000-8000-000000000002')::text,true);
reset role;
do $$ declare r jsonb:=current_setting('test.purge2')::jsonb; k text; begin
 if (r->>'ok')::boolean is not true then raise exception 'TEST: zweiter Purge fehlgeschlagen %',r; end if;
 for k in select jsonb_object_keys(r->'counts') loop
  if (r->'counts'->>k)::int<>0 then raise exception 'TEST: zweiter Purge änderte % = %',k,r->'counts'->>k; end if;
 end loop;
end $$;

do $$ declare n int; begin
 delete from auth.users where id='94000000-0000-4000-8000-000000000002';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Auth-Konto der Zielperson nicht gelöscht (%)',n; end if;
 select count(*) into n from public.team_penalties where user_id='94000000-0000-4000-8000-000000000003';
 if n<>2 then raise exception 'TEST: Strafen des Spielers nach Kontolöschung verloren (%)',n; end if;
 select count(*) into n from public.team_penalty_catalog where title in('Verspätung','Handy');
 if n<>2 then raise exception 'TEST: Katalogeinträge nach Kontolöschung verloren (%)',n; end if;
end $$;

rollback;
select 'Strafen in Kontoloeschung und Datenexport: zwei Export-Schluessel, Purge-Zaehler, Entkopplung, Rechte und Idempotenz passed; transaction rolled back' as result;
