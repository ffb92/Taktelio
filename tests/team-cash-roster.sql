begin;
-- Mannschaftskasse: workspace_roster fuer Kassenwarte.
-- * Kassenwart (memberships.role='player', team_permissions cash.write,
--   ohne team_members)
--   sieht Spielerzeilen seiner Mannschaft inklusive Namen und E-Mail.
-- * Fremde Mannschaften bleiben fuer den Kassenwart unsichtbar.
-- * Kassenwart einer anderen Mannschaft sieht nur seine eigene Mannschaft.
-- * Trainer, Admin und Spieler ohne Kassenrecht behalten ihr bisheriges Bild;
--   Telefon-Sichtbarkeit bleibt unveraendert.

-- 1. Funktionen, Rueckgabespalten und Rechte.
do $$ declare pub text; priv text; expected text; begin
 if to_regprocedure('public.workspace_roster(uuid)') is null then
  raise exception 'TEST: public.workspace_roster(uuid) fehlt';
 end if;
 if to_regprocedure('private.workspace_roster(uuid)') is null then
  raise exception 'TEST: private.workspace_roster(uuid) fehlt';
 end if;
 expected:='table(team_id uuid, user_id uuid, name text, email text, phone text, team_role text, deleted boolean, email_notifications_enabled boolean)';
 select lower(regexp_replace(pg_get_function_result(p.oid),'\s+',' ','g')) into pub
  from pg_proc p where p.oid=to_regprocedure('public.workspace_roster(uuid)');
 select lower(regexp_replace(pg_get_function_result(p.oid),'\s+',' ','g')) into priv
  from pg_proc p where p.oid=to_regprocedure('private.workspace_roster(uuid)');
 if pub<>expected then raise exception 'TEST: Rueckgabetyp public.workspace_roster unerwartet: %',pub;end if;
 if priv<>expected then raise exception 'TEST: Rueckgabetyp private.workspace_roster unerwartet: %',priv;end if;
 if not has_function_privilege('authenticated','public.workspace_roster(uuid)','EXECUTE')
  or not has_function_privilege('authenticated','private.workspace_roster(uuid)','EXECUTE') then
  raise exception 'TEST: EXECUTE fuer authenticated fehlt';
 end if;
 if has_function_privilege('anon','public.workspace_roster(uuid)','EXECUTE')
  or has_function_privilege('anon','private.workspace_roster(uuid)','EXECUTE') then
  raise exception 'TEST: anon darf workspace_roster ausfuehren';
 end if;
end $$;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('93000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{}'),
('93000000-0000-4000-8000-000000000002','coach@example.invalid',now(),'{"taktelio_profile":{"displayName":"Carla Coach"}}'),
('93000000-0000-4000-8000-000000000003','player@example.invalid',now(),'{"taktelio_profile":{"displayName":"Paula Player","phone":"+49 170 3333333"}}'),
('93000000-0000-4000-8000-000000000004','treasurer@example.invalid',now(),'{}'),
('93000000-0000-4000-8000-000000000005','other-treasurer@example.invalid',now(),'{}'),
('93000000-0000-4000-8000-000000000006','player2@example.invalid',now(),'{"taktelio_profile":{"displayName":"Petra Zweit"}}');

-- 2. Verein mit zwei Mannschaften, Spieler, Trainer und Einladungen.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.club',public.create_workspace('Roster Kasse')::text,true);
do $$ declare t1 uuid; t2 uuid; begin
 insert into public.teams(workspace_id,name,created_by)
  values(current_setting('test.club')::uuid,'Kasse U15','93000000-0000-4000-8000-000000000001') returning id into t1;
 insert into public.teams(workspace_id,name,created_by)
  values(current_setting('test.club')::uuid,'Kasse U17','93000000-0000-4000-8000-000000000001') returning id into t2;
 perform set_config('test.team1',t1::text,true);
 perform set_config('test.team2',t2::text,true);
end $$;
select set_config('test.inv_coach',public.create_club_invitation(current_setting('test.club')::uuid,'coach@example.invalid','trainer',null)->>'token',true);
select set_config('test.inv_player',public.create_club_invitation(current_setting('test.club')::uuid,'player@example.invalid','player',current_setting('test.team1')::uuid)->>'token',true);
select set_config('test.inv_player2',public.create_club_invitation(current_setting('test.club')::uuid,'player2@example.invalid','player',current_setting('test.team2')::uuid)->>'token',true);

select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_coach'));
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_player'));
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_player2'));

-- Trainer der ersten Mannschaft; Kassenwarte sind Vereinsmitglieder ohne
-- team_members-Eintrag (memberships.role='player').
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
insert into public.team_members(team_id,user_id,role)
 values(current_setting('test.team1')::uuid,'93000000-0000-4000-8000-000000000002','coach');

reset role;
insert into public.memberships(workspace_id,user_id,role) values
 (current_setting('test.club')::uuid,'93000000-0000-4000-8000-000000000004','player'),
 (current_setting('test.club')::uuid,'93000000-0000-4000-8000-000000000005','player');
set local role authenticated;
insert into public.team_permissions(team_id,user_id,permission,created_by) values
 (current_setting('test.team1')::uuid,'93000000-0000-4000-8000-000000000004','cash.write','93000000-0000-4000-8000-000000000001'),
 (current_setting('test.team2')::uuid,'93000000-0000-4000-8000-000000000005','cash.write','93000000-0000-4000-8000-000000000001');

reset role;
do $$ declare n int; begin
 select count(*) into n from public.team_members where user_id='93000000-0000-4000-8000-000000000004';
 if n<>0 then raise exception 'TEST: Kassenwart hat unerwartet team_members-Zeilen (%)',n;end if;
 select count(*) into n from public.team_members where user_id='93000000-0000-4000-8000-000000000005';
 if n<>0 then raise exception 'TEST: fremder Kassenwart hat unerwartet team_members-Zeilen (%)',n;end if;
 select count(*) into n from public.team_permissions
  where permission='cash.write' and user_id in('93000000-0000-4000-8000-000000000004','93000000-0000-4000-8000-000000000005');
 if n<>2 then raise exception 'TEST: Kassenwarte nicht angelegt (%)',n;end if;
end $$;
set local role authenticated;

-- 3. Admin/Inhaber sieht wie bisher alle Zeilen beider Mannschaften mit
-- E-Mail und Telefon.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ declare n int; mails int; phones int; begin
 select count(*) into n from public.workspace_roster(current_setting('test.club')::uuid);
 if n<>3 then raise exception 'TEST: Admin sah % Zeilen (erwartet 3)',n;end if;
 select count(*) into mails from public.workspace_roster(current_setting('test.club')::uuid) where email is not null;
 if mails<>3 then raise exception 'TEST: Admin sah % E-Mails (erwartet 3)',mails;end if;
 select count(*) into phones from public.workspace_roster(current_setting('test.club')::uuid)
  where user_id='93000000-0000-4000-8000-000000000003' and phone='+49 170 3333333';
 if phones<>1 then raise exception 'TEST: Admin sah Spielertelefon nicht';end if;
end $$;

-- 4. Trainer der ersten Mannschaft: unveraendert nur seine Mannschaft, mit
-- E-Mail und Telefon.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare n int; mails int; phones int; begin
 select count(*) into n from public.workspace_roster(current_setting('test.club')::uuid)
  where team_id=current_setting('test.team1')::uuid;
 if n<>2 then raise exception 'TEST: Trainer sah % Zeilen in eigener Mannschaft (erwartet 2)',n;end if;
 select count(*) into n from public.workspace_roster(current_setting('test.club')::uuid)
  where team_id=current_setting('test.team2')::uuid;
 if n<>0 then raise exception 'TEST: Trainer sah fremde Mannschaft (%)',n;end if;
 select count(*) into mails from public.workspace_roster(current_setting('test.club')::uuid) where email is not null;
 if mails<>2 then raise exception 'TEST: Trainer sah % E-Mails (erwartet 2)',mails;end if;
 select count(*) into phones from public.workspace_roster(current_setting('test.club')::uuid)
  where user_id='93000000-0000-4000-8000-000000000003' and phone='+49 170 3333333';
 if phones<>1 then raise exception 'TEST: Trainer sah Spielertelefon nicht';end if;
end $$;

-- 5. Kassenwart der ersten Mannschaft ohne team_members: sieht Zeilen seiner
-- Mannschaft mit Namen und E-Mail, keine fremde Mannschaft, kein Telefon.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
do $$ declare n int; mails int; phones int; pname text; pmail text; pphone text; begin
 select count(*) into n from public.workspace_roster(current_setting('test.club')::uuid)
  where team_id=current_setting('test.team1')::uuid;
 if n<>2 then raise exception 'TEST: Kassenwart sah % Zeilen eigener Mannschaft (erwartet 2)',n;end if;
 select count(*) into n from public.workspace_roster(current_setting('test.club')::uuid)
  where team_id=current_setting('test.team2')::uuid;
 if n<>0 then raise exception 'TEST: Kassenwart sah fremde Mannschaft (%)',n;end if;
 select count(*) into mails from public.workspace_roster(current_setting('test.club')::uuid)
  where team_id=current_setting('test.team1')::uuid and email is not null;
 if mails<>2 then raise exception 'TEST: Kassenwart sah % E-Mails (erwartet 2)',mails;end if;
 select name,email,phone into pname,pmail,pphone from public.workspace_roster(current_setting('test.club')::uuid)
  where team_id=current_setting('test.team1')::uuid and user_id='93000000-0000-4000-8000-000000000003';
 if pname<>'Paula Player' then raise exception 'TEST: Kassenwart sah falschen Namen %',pname;end if;
 if pmail<>'player@example.invalid' then raise exception 'TEST: Kassenwart sah falsche E-Mail %',pmail;end if;
 if pphone is not null then raise exception 'TEST: Kassenwart sah Telefon %',pphone;end if;
 select count(*) into phones from public.workspace_roster(current_setting('test.club')::uuid)
  where team_id=current_setting('test.team1')::uuid and phone is not null;
 if phones<>0 then raise exception 'TEST: Kassenwart sah % Telefone',phones;end if;
end $$;

-- 6. Kassenwart der zweiten Mannschaft sieht nur seine Mannschaft mit E-Mail.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
do $$ declare n int; pname text; pmail text; begin
 select count(*) into n from public.workspace_roster(current_setting('test.club')::uuid)
  where team_id=current_setting('test.team1')::uuid;
 if n<>0 then raise exception 'TEST: fremder Kassenwart sah erste Mannschaft (%)',n;end if;
 select count(*) into n from public.workspace_roster(current_setting('test.club')::uuid)
  where team_id=current_setting('test.team2')::uuid;
 if n<>1 then raise exception 'TEST: fremder Kassenwart sah % Zeilen eigener Mannschaft (erwartet 1)',n;end if;
 select name,email into pname,pmail from public.workspace_roster(current_setting('test.club')::uuid)
  where team_id=current_setting('test.team2')::uuid and user_id='93000000-0000-4000-8000-000000000006';
 if pname<>'Petra Zweit' then raise exception 'TEST: fremder Kassenwart sah falschen Namen %',pname;end if;
 if pmail<>'player2@example.invalid' then raise exception 'TEST: fremder Kassenwart sah falsche E-Mail %',pmail;end if;
end $$;

-- 6b. Kassenwart ohne team_members-Eintrag sieht seine Mannschaft in
-- public.teams und die Spielerzeilen seiner Mannschaft in public.team_members,
-- keine fremde Mannschaft und keine fremden Spielerzeilen.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.teams;
 if n<>1 then raise exception 'TEST: Kassenwart sah % Mannschaften in public.teams (erwartet 1)',n;end if;
 select count(*) into n from public.teams where id=current_setting('test.team1')::uuid;
 if n<>1 then raise exception 'TEST: Kassenwart sah eigene Mannschaft in public.teams nicht';end if;
 select count(*) into n from public.teams where id=current_setting('test.team2')::uuid;
 if n<>0 then raise exception 'TEST: Kassenwart sah fremde Mannschaft in public.teams (%)',n;end if;
 select count(*) into n from public.team_members where team_id=current_setting('test.team2')::uuid;
 if n<>0 then raise exception 'TEST: Kassenwart sah fremde Spielerzeilen in public.team_members (%)',n;end if;
 select count(*) into n from public.team_members where team_id=current_setting('test.team1')::uuid;
 if n<>2 then raise exception 'TEST: Kassenwart sah % Spielerzeilen in public.team_members (erwartet 2)',n;end if;
 select count(*) into n from public.team_members
  where team_id=current_setting('test.team1')::uuid and user_id='93000000-0000-4000-8000-000000000003';
 if n<>1 then raise exception 'TEST: Kassenwart sah Spielerzeile nicht (%)',n;end if;
end $$;

select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.teams;
 if n<>1 then raise exception 'TEST: fremder Kassenwart sah % Mannschaften in public.teams (erwartet 1)',n;end if;
 select count(*) into n from public.teams where id=current_setting('test.team2')::uuid;
 if n<>1 then raise exception 'TEST: fremder Kassenwart sah eigene Mannschaft in public.teams nicht';end if;
 select count(*) into n from public.teams where id=current_setting('test.team1')::uuid;
 if n<>0 then raise exception 'TEST: fremder Kassenwart sah erste Mannschaft in public.teams (%)',n;end if;
 select count(*) into n from public.team_members;
 if n<>1 then raise exception 'TEST: fremder Kassenwart sah % Spielerzeilen in public.team_members (erwartet 1)',n;end if;
 select count(*) into n from public.team_members where team_id=current_setting('test.team2')::uuid;
 if n<>1 then raise exception 'TEST: fremder Kassenwart sah eigene Spielerzeile nicht (%)',n;end if;
end $$;

-- 7. Spieler ohne Kassenrecht: unveraendert nur eigene Mannschaft, keine
-- E-Mail-Adressen, eigenes Telefon bleibt sichtbar.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare n int; mails int; own_phone text; begin
 select count(*) into n from public.workspace_roster(current_setting('test.club')::uuid)
  where team_id=current_setting('test.team1')::uuid;
 if n<>2 then raise exception 'TEST: Spieler sah % Zeilen eigener Mannschaft (erwartet 2)',n;end if;
 select count(*) into n from public.workspace_roster(current_setting('test.club')::uuid)
  where team_id=current_setting('test.team2')::uuid;
 if n<>0 then raise exception 'TEST: Spieler sah fremde Mannschaft (%)',n;end if;
 select count(*) into mails from public.workspace_roster(current_setting('test.club')::uuid) where email is not null;
 if mails<>0 then raise exception 'TEST: Spieler sah % E-Mails',mails;end if;
 select phone into own_phone from public.workspace_roster(current_setting('test.club')::uuid)
  where user_id='93000000-0000-4000-8000-000000000003';
 if own_phone is distinct from '+49 170 3333333' then raise exception 'TEST: Spieler sah eigenes Telefon nicht';end if;
 select count(*) into n from public.teams;
 if n<>1 then raise exception 'TEST: Spieler sah % Mannschaften in public.teams (erwartet 1)',n;end if;
 select count(*) into n from public.teams where id=current_setting('test.team1')::uuid;
 if n<>1 then raise exception 'TEST: Spieler sah eigene Mannschaft in public.teams nicht';end if;
 select count(*) into n from public.team_members where team_id=current_setting('test.team2')::uuid;
 if n<>0 then raise exception 'TEST: Spieler sah fremde Spielerzeilen in public.team_members (%)',n;end if;
 select count(*) into n from public.team_members where team_id=current_setting('test.team1')::uuid;
 if n<>2 then raise exception 'TEST: Spieler sah % Spielerzeilen in public.team_members (erwartet 2)',n;end if;
end $$;

rollback;
select 'Mannschaftskasse: workspace_roster fuer Kassenwarte geprueft; Transaktion zurueckgerollt' as result;
