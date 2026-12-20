begin;
-- Suche und Duplizieren gespeicherter Einheiten.
-- Sichtbar sind Einheiten für Ersteller, Trainer der Mannschaft und
-- Administratoren (plan_read). Beide Funktionen laufen als invoker.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('91000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{}'),
('91000000-0000-4000-8000-000000000002','coach@example.invalid',now(),'{}'),
('91000000-0000-4000-8000-000000000003','other@example.invalid',now(),'{}');

select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
set local role authenticated;
select set_config('test.club',public.create_workspace('Plan Duplikat')::text,false);
reset role;

insert into public.memberships(workspace_id,user_id,role) values
(current_setting('test.club')::uuid,'91000000-0000-4000-8000-000000000002','trainer'),
(current_setting('test.club')::uuid,'91000000-0000-4000-8000-000000000003','trainer');
insert into public.teams(id,workspace_id,name,created_by) values
('92000000-0000-4000-8000-000000000001',current_setting('test.club')::uuid,'U13','91000000-0000-4000-8000-000000000001');
insert into public.team_members(team_id,user_id,role) values
('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000002','coach');
set local role authenticated;

-- Inhaber: zwei private Einheiten und eine für U13 geteilte Einheit.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
do $$ declare p uuid; begin
 insert into public.training_plans(workspace_id,created_by,payload,updated_at)
  values(current_setting('test.club')::uuid,auth.uid(),
   '{"criteria":{"age":"U13","goal":"Passen"},"mode":"hybrid","plan":{"title":"Passspiel Übung","summary":"Kurz und knackig","blocks":[{"title":"Aufwärmen","minutes":15},{"title":"Passspiel","minutes":45}]}}'::jsonb,
   '2026-12-01T10:00:00Z') returning id into p;
 perform set_config('test.plan_owner_private',p::text,false);
 insert into public.training_plans(workspace_id,created_by,payload,updated_at)
  values(current_setting('test.club')::uuid,auth.uid(),
   '{"criteria":{"age":"U11","goal":"Dribbling"},"mode":"hybrid","plan":{"title":"Abschluss","summary":"Torabschluss","blocks":[{"title":"Abschluss","minutes":30}]}}'::jsonb,
   '2026-12-02T10:00:00Z') returning id into p;
 perform set_config('test.plan_owner_second',p::text,false);
 insert into public.training_plans(workspace_id,created_by,payload,team_id,updated_at)
  values(current_setting('test.club')::uuid,auth.uid(),
   '{"criteria":{"age":"U13","goal":"Spielform"},"mode":"hybrid","plan":{"title":"Team Spiel","summary":"Für die Mannschaft","blocks":[{"title":"Spielform","minutes":40}]}}'::jsonb,
   '92000000-0000-4000-8000-000000000001','2026-12-03T10:00:00Z') returning id into p;
 perform set_config('test.plan_shared',p::text,false);
end $$;

-- Trainer (Coach der U13): eigene private Einheit.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ declare p uuid; begin
 insert into public.training_plans(workspace_id,created_by,payload,updated_at)
  values(current_setting('test.club')::uuid,auth.uid(),
   '{"criteria":{"age":"U13","goal":"Regeneration"},"mode":"hybrid","plan":{"title":"Regeneration","summary":"Locker","blocks":[{"title":"Laufen","minutes":20},{"title":"Dehnen","minutes":10}]}}'::jsonb,
   '2026-12-04T10:00:00Z') returning id into p;
 perform set_config('test.plan_coach',p::text,false);
end $$;

-- Weiterer Trainer ohne Mannschaftsbetreuung: eigene private Einheit.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
do $$ declare p uuid; begin
 insert into public.training_plans(workspace_id,created_by,payload,updated_at)
  values(current_setting('test.club')::uuid,auth.uid(),
   '{"criteria":{"age":"U11","goal":"Zweikampf"},"mode":"hybrid","plan":{"title":"Geheim","summary":"Nur für mich","blocks":[{"title":"Zweikampf","minutes":25}]}}'::jsonb,
   '2026-12-05T10:00:00Z') returning id into p;
 perform set_config('test.plan_other',p::text,false);
end $$;

-- Sichtbarkeit und leere Suche.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ declare n int; t text; begin
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'',0,50);
 if n<>2 then raise exception 'TEST: coach expected 2 visible plans, got %',n; end if;
 select payload->'plan'->>'title' into t from public.search_training_plans(current_setting('test.club')::uuid,'   ',0,50) order by updated_at desc limit 1;
 if t<>'Regeneration' then raise exception 'TEST: empty search not ordered by updated_at desc (%)',t; end if;
 -- Private Einheiten des Inhabers und des anderen Trainers bleiben unsichtbar.
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'geheim',0,50);
 if n<>0 then raise exception 'TEST: coach saw foreign private plan'; end if;
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'passspiel',0,50);
 if n<>0 then raise exception 'TEST: coach saw owner private plan'; end if;
end $$;

-- Teilstring, Groß-/Kleinschreibung, Umlaute und Metadaten (als Administrator).
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
do $$ declare n int; begin
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'',0,50);
 if n<>5 then raise exception 'TEST: admin expected 5 visible plans, got %',n; end if;
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'passSPIEL ÜBUNG',0,50);
 if n<>1 then raise exception 'TEST: case-insensitive title search failed (%)',n; end if;
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'übung',0,50);
 if n<>1 then raise exception 'TEST: umlaut search failed (%)',n; end if;
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'PASSEN',0,50);
 if n<>1 then raise exception 'TEST: goal (Schwerpunkt) search failed (%)',n; end if;
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'kurz und',0,50);
 if n<>1 then raise exception 'TEST: summary search failed (%)',n; end if;
 -- Drei sichtbare Einheiten passen zu "u13": "Passspiel Übung" (Altersgruppe U13),
 -- "Team Spiel" (Altersgruppe U13, zusätzlich Mannschaftsname U13) und
 -- "Regeneration" des Trainers (Altersgruppe U13).
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'u13',0,50);
 if n<>3 then raise exception 'TEST: age/team search expected 3, got %',n; end if;
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'gibtesnicht',0,50);
 if n<>0 then raise exception 'TEST: impossible term matched'; end if;

 -- Sortierung und Paginierung: 5 Einheiten, neueste zuerst.
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'',0,2);
 if n<>2 then raise exception 'TEST: first page size %',n; end if;
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'',2,2);
 if n<>2 then raise exception 'TEST: second page size %',n; end if;
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'',4,2);
 if n<>1 then raise exception 'TEST: third page size %',n; end if;
 select count(*) into n from public.search_training_plans(current_setting('test.club')::uuid,'',6,2);
 if n<>0 then raise exception 'TEST: page past end returned rows'; end if;
end $$;

do $$ declare ids uuid[]; begin
 -- Suchtreffer "spiel": Passspiel Übung (12-01) und Team Spiel (12-03), neueste zuerst.
 select array_agg(id) into ids from public.search_training_plans(current_setting('test.club')::uuid,'spiel',0,1);
 if array_length(ids,1)<>1 or ids[1]<>current_setting('test.plan_shared')::uuid then
  raise exception 'TEST: filtered first page wrong (%)',ids;
 end if;
 select array_agg(id) into ids from public.search_training_plans(current_setting('test.club')::uuid,'spiel',1,1);
 if array_length(ids,1)<>1 or ids[1]<>current_setting('test.plan_owner_private')::uuid then
  raise exception 'TEST: filtered second page wrong (%)',ids;
 end if;
 select array_agg(id) into ids from public.search_training_plans(current_setting('test.club')::uuid,'spiel',2,1);
 if ids is not null then raise exception 'TEST: filtered page past end returned rows'; end if;
end $$;

do $$ declare total bigint; begin
 -- Gesamtzahl der Treffer fuer das Zaehler-Abzeichen: unabhaengig von der Seitengroesse.
 select total_count into total from public.search_training_plans(current_setting('test.club')::uuid,'',0,2) limit 1;
 if total<>5 then raise exception 'TEST: total_count empty search expected 5, got %',total; end if;
 select total_count into total from public.search_training_plans(current_setting('test.club')::uuid,'spiel',0,1) limit 1;
 if total<>2 then raise exception 'TEST: total_count filtered expected 2, got %',total; end if;
end $$;

-- Duplizieren als Trainer: neue ID, neuer Name, Blöcke unverändert, Original unangetastet.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ declare orig public.training_plans; dup public.training_plans; kept jsonb; begin
 select * into orig from public.training_plans where id=current_setting('test.plan_coach')::uuid;
 kept:=orig.payload;
 select * into dup from public.duplicate_training_plan(orig.id);
 if dup.id=orig.id then raise exception 'TEST: duplicate reused the plan id'; end if;
 if dup.workspace_id<>orig.workspace_id then raise exception 'TEST: duplicate changed workspace'; end if;
 if dup.created_by<>auth.uid() then raise exception 'TEST: duplicate creator is not caller'; end if;
 if dup.team_id is not null then raise exception 'TEST: duplicate inherited team sharing'; end if;
 if dup.payload->'plan'->>'title'<>'Regeneration (Kopie)' then raise exception 'TEST: first copy title %',dup.payload->'plan'->>'title'; end if;
 if dup.payload->'plan'->'blocks'<>orig.payload->'plan'->'blocks' then raise exception 'TEST: blocks changed in copy'; end if;
 if dup.payload->'criteria'<>orig.payload->'criteria' then raise exception 'TEST: criteria changed in copy'; end if;
 if dup.payload?'id' or dup.payload?'created_at' or dup.payload?'updated_at' then raise exception 'TEST: row identity leaked into payload'; end if;
 -- Original nach dem Duplizieren erneut lesen: Inhalt und Bearbeitungszeit unverändert.
 select * into orig from public.training_plans where id=current_setting('test.plan_coach')::uuid;
 if orig.payload<>kept then raise exception 'TEST: original payload changed'; end if;
 if orig.updated_at<>'2026-12-04T10:00:00Z'::timestamptz then raise exception 'TEST: original updated_at changed (%)',orig.updated_at; end if;
 if orig.created_by<>auth.uid() then raise exception 'TEST: original creator changed'; end if;
end $$;

-- Namenskollision: "(Kopie 2)", "(Kopie 3)"; danach bekommt der Administrator "(Kopie 4)",
-- weil für ihn alle bisherigen Kopien sichtbar sind.
do $$ declare t text; begin
 select payload->'plan'->>'title' into t from public.duplicate_training_plan(current_setting('test.plan_coach')::uuid);
 if t<>'Regeneration (Kopie 2)' then raise exception 'TEST: collision title %',t; end if;
 select payload->'plan'->>'title' into t from public.duplicate_training_plan(current_setting('test.plan_coach')::uuid);
 if t<>'Regeneration (Kopie 3)' then raise exception 'TEST: second collision title %',t; end if;
end $$;

-- Geteilte Einheit duplizieren: Kopie wird privat und dem Aufrufer zugeordnet.
do $$ declare orig public.training_plans; dup public.training_plans; begin
 select * into orig from public.training_plans where id=current_setting('test.plan_shared')::uuid;
 select * into dup from public.duplicate_training_plan(orig.id);
 if dup.id=orig.id then raise exception 'TEST: shared duplicate reused id'; end if;
 if dup.payload->'plan'->>'title'<>'Team Spiel (Kopie)' then raise exception 'TEST: shared copy title %',dup.payload->'plan'->>'title'; end if;
 if dup.team_id is not null then raise exception 'TEST: shared copy kept team'; end if;
 if dup.created_by<>auth.uid() then raise exception 'TEST: shared copy creator wrong'; end if;
 if dup.payload->'plan'->'blocks'<>orig.payload->'plan'->'blocks' then raise exception 'TEST: shared copy blocks changed'; end if;
 select * into orig from public.training_plans where id=current_setting('test.plan_shared')::uuid;
 if orig.team_id<>'92000000-0000-4000-8000-000000000001'::uuid then raise exception 'TEST: shared original lost team'; end if;
 if orig.created_by<>'91000000-0000-4000-8000-000000000001'::uuid then raise exception 'TEST: shared original changed owner'; end if;
end $$;

-- Fremde private Einheit ist weder sichtbar noch duplizierbar.
do $$ begin
 begin
  perform 1 from public.duplicate_training_plan(current_setting('test.plan_other')::uuid);
  raise exception 'TEST: coach duplicated foreign private plan';
 exception when sqlstate 'P0002' then null;
 end;
end $$;

select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
do $$ declare t text; begin
 select payload->'plan'->>'title' into t from public.duplicate_training_plan(current_setting('test.plan_other')::uuid);
 if t<>'Geheim (Kopie)' then raise exception 'TEST: other copy title %',t; end if;
 begin
  perform 1 from public.duplicate_training_plan(current_setting('test.plan_coach')::uuid);
  raise exception 'TEST: other duplicated coach private plan';
 exception when sqlstate 'P0002' then null;
 end;
end $$;

-- Administrator sieht alle Kopien und dupliziert mit fortlaufender Nummer.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
do $$ declare dup public.training_plans; begin
 select * into dup from public.duplicate_training_plan(current_setting('test.plan_coach')::uuid);
 if dup.payload->'plan'->>'title'<>'Regeneration (Kopie 4)' then raise exception 'TEST: admin collision title %',dup.payload->'plan'->>'title'; end if;
 if dup.created_by<>auth.uid() then raise exception 'TEST: admin copy creator wrong'; end if;
end $$;

rollback;
