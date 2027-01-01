begin;
-- Zusatzrechte je Mannschaft (team_permissions): RLS, SQL-Helfer,
-- Aufraeumen beim Entfernen, Kontoloeschung und Datenexport.
-- * Nur Vereinsadmins schreiben, die Zielperson muss Vereinsmitglied sein.
-- * can_manage_team_cash: Admin, Team-Coach oder eingetragener Kassenwart.
-- * anon hat keine Tabellenrechte; authenticated kein UPDATE.
-- * remove_member, Mannschaftsaustritt (Trigger) und purge raeumen team_permissions auf, Export nennt sie.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('82000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{}'),
('82000000-0000-4000-8000-000000000002','admin@example.invalid',now(),'{}'),
('82000000-0000-4000-8000-000000000003','coacha@example.invalid',now(),'{}'),
('82000000-0000-4000-8000-000000000004','coachb@example.invalid',now(),'{}'),
('82000000-0000-4000-8000-000000000005','player1@example.invalid',now(),'{}'),
('82000000-0000-4000-8000-000000000006','player2@example.invalid',now(),'{}'),
('82000000-0000-4000-8000-000000000007','outsider@example.invalid',now(),'{}'),
('82000000-0000-4000-8000-000000000008','remove@example.invalid',now(),'{}'),
('82000000-0000-4000-8000-000000000009','purge@example.invalid',now(),'{}'),
('82000000-0000-4000-8000-000000000010','keeper@example.invalid',now(),'{}');

-- Inhaber legt den Verein an (macht ihn zum Inhaber).
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.wid',public.create_workspace('Rechte Test')::text,true);
reset role;

-- Weitere Mitglieder und zwei Mannschaften.
insert into public.memberships(workspace_id,user_id,role) values
(current_setting('test.wid')::uuid,'82000000-0000-4000-8000-000000000002','admin'),
(current_setting('test.wid')::uuid,'82000000-0000-4000-8000-000000000003','trainer'),
(current_setting('test.wid')::uuid,'82000000-0000-4000-8000-000000000004','trainer'),
(current_setting('test.wid')::uuid,'82000000-0000-4000-8000-000000000005','player'),
(current_setting('test.wid')::uuid,'82000000-0000-4000-8000-000000000006','player'),
(current_setting('test.wid')::uuid,'82000000-0000-4000-8000-000000000008','player'),
(current_setting('test.wid')::uuid,'82000000-0000-4000-8000-000000000009','player'),
(current_setting('test.wid')::uuid,'82000000-0000-4000-8000-000000000010','player');

insert into public.teams(id,workspace_id,name,created_by) values
('83000000-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'A-Jugend','82000000-0000-4000-8000-000000000001'),
('83000000-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'B-Jugend','82000000-0000-4000-8000-000000000001');

insert into public.team_members(team_id,user_id,role) values
('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000003','coach'),
('83000000-0000-4000-8000-000000000002','82000000-0000-4000-8000-000000000004','coach'),
('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000005','player'),
('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000006','player'),
('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000008','player'),
('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000009','player'),
('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000010','player');

-- 1. Admin legt Eintraege an (INSERT erlaubt).
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
insert into public.team_permissions(team_id,user_id,permission,created_by) values
('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000005','cash.write','82000000-0000-4000-8000-000000000001'),
('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000010','cash.write','82000000-0000-4000-8000-000000000009'),
('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000008','cash.write','82000000-0000-4000-8000-000000000001'),
('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000009','cash.write','82000000-0000-4000-8000-000000000001');

-- Admin sieht alle vier Eintraege.
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.team_permissions;
 if n<>4 then raise exception 'TEST: admin sees % rows instead of 4',n; end if;
end $$;

-- Eingetragene Person liest nur den eigenen Eintrag.
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.team_permissions;
 if n<>1 then raise exception 'TEST: player1 sees % rows instead of 1',n; end if;
 select count(*) into n from public.team_permissions
  where team_id='83000000-0000-4000-8000-000000000001' and user_id='82000000-0000-4000-8000-000000000005' and permission='cash.write';
 if n<>1 then raise exception 'TEST: player1 own entry missing'; end if;
 select count(*) into n from public.team_permissions where user_id='82000000-0000-4000-8000-000000000010';
 if n<>0 then raise exception 'TEST: player1 sees foreign entry'; end if;
end $$;

-- Fremde Person und Nichtmitglied lesen nichts.
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.team_permissions;
 if n<>0 then raise exception 'TEST: player2 sees % rows',n; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000007","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.team_permissions;
 if n<>0 then raise exception 'TEST: outsider sees % rows',n; end if;
end $$;

-- 2. Team-Coach ohne Adminrecht darf nicht schreiben.
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ begin
 begin
  insert into public.team_permissions(team_id,user_id,permission,created_by)
   values('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000006','cash.write','82000000-0000-4000-8000-000000000003');
  raise exception 'TEST: coach inserted permission';
 exception when insufficient_privilege then null;
 end;
end $$;

-- INSERT fuer eine Person ohne Vereinsmitgliedschaft wird von der Policy abgelehnt.
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ begin
 begin
  insert into public.team_permissions(team_id,user_id,permission,created_by)
   values('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000007','cash.write','82000000-0000-4000-8000-000000000002');
  raise exception 'TEST: inserted permission for non-member';
 exception when insufficient_privilege then null;
 end;
end $$;

-- 3. can_manage_team_cash: Admin und Team-Coach der Mannschaft, Kassenwart laut Eintrag.
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ begin
 if not private.can_manage_team_cash('83000000-0000-4000-8000-000000000001')
  or not private.can_manage_team_cash('83000000-0000-4000-8000-000000000002') then raise exception 'TEST: owner cannot manage cash'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ begin
 if not private.can_manage_team_cash('83000000-0000-4000-8000-000000000001') then raise exception 'TEST: admin cannot manage cash'; end if;
 if private.has_team_permission('83000000-0000-4000-8000-000000000001','cash.write') then raise exception 'TEST: admin has entry'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ begin
 if not private.can_manage_team_cash('83000000-0000-4000-8000-000000000001') then raise exception 'TEST: team coach cannot manage cash'; end if;
 if private.can_manage_team_cash('83000000-0000-4000-8000-000000000002') then raise exception 'TEST: coach A manages cash of B'; end if;
 if private.has_team_permission('83000000-0000-4000-8000-000000000001','cash.write') then raise exception 'TEST: coach has entry'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
do $$ begin
 if private.can_manage_team_cash('83000000-0000-4000-8000-000000000001') then raise exception 'TEST: coach B manages cash of A'; end if;
 if not private.can_manage_team_cash('83000000-0000-4000-8000-000000000002') then raise exception 'TEST: coach B cannot manage own cash'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
do $$ begin
 if not private.can_manage_team_cash('83000000-0000-4000-8000-000000000001') then raise exception 'TEST: treasurer cannot manage cash'; end if;
 if private.can_manage_team_cash('83000000-0000-4000-8000-000000000002') then raise exception 'TEST: treasurer manages cash of B'; end if;
 if not private.has_team_permission('83000000-0000-4000-8000-000000000001','cash.write') then raise exception 'TEST: treasurer entry missing'; end if;
 if private.has_team_permission('83000000-0000-4000-8000-000000000002','cash.write') then raise exception 'TEST: treasurer entry applies to B'; end if;
 if private.has_team_permission('83000000-0000-4000-8000-000000000001','other.right') then raise exception 'TEST: unknown permission matched'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
do $$ begin
 if private.can_manage_team_cash('83000000-0000-4000-8000-000000000001') then raise exception 'TEST: player without entry manages cash'; end if;
 if private.can_manage_team_cash('83000000-0000-4000-8000-000000000002') then raise exception 'TEST: player without entry manages cash of B'; end if;
end $$;

-- Loeschen nur fuer Admins: Spieler und Coach entfernen nichts, Admin schon.
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ begin
 insert into public.team_permissions(team_id,user_id,permission,created_by)
  values('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000006','cash.write','82000000-0000-4000-8000-000000000002');
end $$;

select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
do $$ declare n int; begin
 delete from public.team_permissions where team_id='83000000-0000-4000-8000-000000000001' and user_id='82000000-0000-4000-8000-000000000006';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: player deleted % rows',n; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare n int; begin
 delete from public.team_permissions where team_id='83000000-0000-4000-8000-000000000001' and user_id='82000000-0000-4000-8000-000000000006';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: coach deleted % rows',n; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare n int; begin
 delete from public.team_permissions where team_id='83000000-0000-4000-8000-000000000001' and user_id='82000000-0000-4000-8000-000000000006';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: admin deleted % rows instead of 1',n; end if;
end $$;
reset role;

-- 4. Rechte auf der Tabelle: anon nichts, authenticated kein UPDATE, kein RLS-Loch.
do $$ begin
 if has_table_privilege('anon','public.team_permissions','SELECT') then raise exception 'TEST: anon may select team_permissions'; end if;
 if has_table_privilege('anon','public.team_permissions','INSERT') then raise exception 'TEST: anon may insert team_permissions'; end if;
 if not has_table_privilege('authenticated','public.team_permissions','SELECT')
  or not has_table_privilege('authenticated','public.team_permissions','INSERT')
  or not has_table_privilege('authenticated','public.team_permissions','DELETE')
 then raise exception 'TEST: authenticated missing table grants'; end if;
 if has_table_privilege('authenticated','public.team_permissions','UPDATE') then raise exception 'TEST: authenticated may update team_permissions'; end if;
 if not (select relrowsecurity from pg_class where oid='public.team_permissions'::regclass) then raise exception 'TEST: team_permissions RLS disabled'; end if;
end $$;

-- 5. remove_member loescht die Eintraege der Person, aber keine anderen.
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
do $$ begin
 perform public.remove_member(current_setting('test.wid')::uuid,'82000000-0000-4000-8000-000000000008');
end $$;
reset role;
do $$ declare n int; begin
 select count(*) into n from public.team_permissions where user_id='82000000-0000-4000-8000-000000000008';
 if n<>0 then raise exception 'TEST: removed member keeps % team_permissions rows',n; end if;
 select count(*) into n from public.team_permissions
  where team_id='83000000-0000-4000-8000-000000000001' and user_id='82000000-0000-4000-8000-000000000005';
 if n<>1 then raise exception 'TEST: remove_member deleted another entry'; end if;
end $$;

-- 6. Kontoloeschung: Zeilen der Person weg, created_by bei fremden Zeilen genullt.
set local role service_role;
select set_config('test.purge',public.purge_account_data('82000000-0000-4000-8000-000000000009')::text,true);
reset role;
do $$ declare r jsonb:=current_setting('test.purge')::jsonb; c jsonb; n int; begin
 c:=r->'counts';
 if (c->>'team_permissions')::int<>1 then raise exception 'TEST: purge team_permissions count %',c->>'team_permissions'; end if;
 if (c->>'team_permissions_creator')::int<>1 then raise exception 'TEST: purge team_permissions_creator count %',c->>'team_permissions_creator'; end if;
 select count(*) into n from public.team_permissions where user_id='82000000-0000-4000-8000-000000000009';
 if n<>0 then raise exception 'TEST: purged user keeps % team_permissions rows',n; end if;
 select count(*) into n from public.team_permissions
  where team_id='83000000-0000-4000-8000-000000000001' and user_id='82000000-0000-4000-8000-000000000010' and created_by is null;
 if n<>1 then raise exception 'TEST: purged created_by not nulled'; end if;
 select count(*) into n from public.team_permissions;
 if n<>2 then raise exception 'TEST: purge left % rows instead of 2',n; end if;
end $$;

-- 7. Datenexport enthaelt teamPermissions; juengste Exportfelder bleiben erhalten.
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000010","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.export',public.export_user_data()::text,true);
reset role;
do $$ declare r jsonb:=current_setting('test.export')::jsonb; tp jsonb; begin
 tp:=r->'teamPermissions';
 if tp is null or jsonb_typeof(tp)<>'array' or jsonb_array_length(tp)<>1 then raise exception 'TEST: teamPermissions %',tp; end if;
 if tp->0->>'teamName'<>'A-Jugend' or tp->0->>'permission'<>'cash.write'
  or (tp->0->>'teamId')::uuid<>'83000000-0000-4000-8000-000000000001'::uuid
 then raise exception 'TEST: teamPermissions entry %',tp->0; end if;
 if not (r ? 'scoutingPlayers') or not (r ? 'events') then raise exception 'TEST: export lost fields'; end if;
end $$;

-- 8. club_member_teams: Admins lesen Mannschaftsrollen und Zusatzrechte,
-- Nicht-Admins bekommen eine Exception. Beide Funktionen (private und Wrapper).
insert into public.teams(id,workspace_id,name,created_by) values
('83000000-0000-4000-8000-000000000003',current_setting('test.wid')::uuid,'C-Jugend','82000000-0000-4000-8000-000000000001');
insert into public.team_members(team_id,user_id,role) values
('83000000-0000-4000-8000-000000000003','82000000-0000-4000-8000-000000000005','player'),
('83000000-0000-4000-8000-000000000003','82000000-0000-4000-8000-000000000006','player');
insert into public.team_permissions(team_id,user_id,permission,created_by) values
('83000000-0000-4000-8000-000000000003','82000000-0000-4000-8000-000000000005','cash.write','82000000-0000-4000-8000-000000000001');

-- Admin (user 2) sieht fuer C-Jugend zwei Zeilen: Mitgliedschaft und Kassenwart-Eintrag.
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ declare n int; begin
 select count(*) into n from public.club_member_teams(current_setting('test.wid')::uuid) where team_name='C-Jugend';
 if n<>2 then raise exception 'TEST: public club_member_teams returns % rows for C-Jugend instead of 2',n; end if;
 select count(*) into n from private.club_member_teams(current_setting('test.wid')::uuid) where team_name='C-Jugend';
 if n<>2 then raise exception 'TEST: private club_member_teams returns % rows for C-Jugend instead of 2',n; end if;
 select count(*) into n from public.club_member_teams(current_setting('test.wid')::uuid)
  where team_name='C-Jugend' and user_id='82000000-0000-4000-8000-000000000005'
   and team_id='83000000-0000-4000-8000-000000000003' and team_role='player' and permission='cash.write';
 if n<>1 then raise exception 'TEST: treasurer row missing in club_member_teams'; end if;
 select count(*) into n from public.club_member_teams(current_setting('test.wid')::uuid)
  where team_name='C-Jugend' and user_id='82000000-0000-4000-8000-000000000006'
   and team_id='83000000-0000-4000-8000-000000000003' and team_role='player' and permission is null;
 if n<>1 then raise exception 'TEST: plain membership row missing in club_member_teams'; end if;
end $$;

-- Nicht-Admin (Trainer 3) wird fuer beide Funktionen abgewiesen.
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ begin
 begin
  perform public.club_member_teams(current_setting('test.wid')::uuid);
  raise exception 'TEST: non-admin read public club_member_teams';
 exception when raise_exception then if SQLERRM like 'TEST:%' or SQLERRM<>'Keine Berechtigung' then raise; end if;
 end;
 begin
  perform private.club_member_teams(current_setting('test.wid')::uuid);
  raise exception 'TEST: non-admin read private club_member_teams';
 exception when raise_exception then if SQLERRM like 'TEST:%' or SQLERRM<>'Keine Berechtigung' then raise; end if;
 end;
end $$;
reset role;

-- 9. Austritt aus einer Mannschaft (die team_members-Zeile, wie removeMember
-- im Worker sie loescht) raeumt die team_permissions dieser Mannschaft ab;
-- Eintraege in anderen Mannschaften und anderer Personen bleiben bestehen.
insert into public.team_permissions(team_id,user_id,permission,created_by) values
('83000000-0000-4000-8000-000000000002','82000000-0000-4000-8000-000000000005','cash.write','82000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ declare n int; begin
 delete from public.team_members where team_id='83000000-0000-4000-8000-000000000001' and user_id='82000000-0000-4000-8000-000000000005';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: removed % team_members rows instead of 1',n; end if;
end $$;
reset role;
do $$ declare n int; begin
 select count(*) into n from public.team_permissions
  where team_id='83000000-0000-4000-8000-000000000001' and user_id='82000000-0000-4000-8000-000000000005';
 if n<>0 then raise exception 'TEST: membership removal keeps % team_permissions rows for A',n; end if;
 select count(*) into n from public.team_permissions
  where team_id='83000000-0000-4000-8000-000000000002' and user_id='82000000-0000-4000-8000-000000000005';
 if n<>1 then raise exception 'TEST: membership removal deleted the entry for B'; end if;
 select count(*) into n from public.team_permissions
  where team_id='83000000-0000-4000-8000-000000000003' and user_id='82000000-0000-4000-8000-000000000005';
 if n<>1 then raise exception 'TEST: membership removal deleted the entry for C'; end if;
 select count(*) into n from public.team_permissions
  where team_id='83000000-0000-4000-8000-000000000001' and user_id='82000000-0000-4000-8000-000000000010';
 if n<>1 then raise exception 'TEST: membership removal deleted another person entry'; end if;
end $$;

-- 10. Helfer: anon hat kein EXECUTE, authenticated schon; Sortierung stabil.
do $$ declare ok boolean; begin
 if has_function_privilege('anon','private.has_team_permission(uuid,text)','EXECUTE') then raise exception 'TEST: anon may execute has_team_permission'; end if;
 if has_function_privilege('anon','private.can_manage_team_cash(uuid)','EXECUTE') then raise exception 'TEST: anon may execute can_manage_team_cash'; end if;
 if has_function_privilege('anon','public.club_member_teams(uuid)','EXECUTE') then raise exception 'TEST: anon may execute club_member_teams'; end if;
 if not has_function_privilege('authenticated','private.has_team_permission(uuid,text)','EXECUTE') then raise exception 'TEST: authenticated missing has_team_permission execute'; end if;
 if not has_function_privilege('authenticated','private.can_manage_team_cash(uuid)','EXECUTE') then raise exception 'TEST: authenticated missing can_manage_team_cash execute'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ declare row record; prev text:=''; begin
 for row in select team_name,user_id,permission from public.club_member_teams(current_setting('test.wid')::uuid) loop
  if prev<>'' and row.team_name<prev then raise exception 'TEST: club_member_teams unsorted at % after %',row.team_name,prev; end if;
  prev:=row.team_name;
 end loop;
end $$;
reset role;

-- 11. remove_member eines fremden Vereins wird abgewiesen und laesst dessen Zeilen stehen.
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000007","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.wid2',public.create_workspace('Fremdverein')::text,true);
reset role;
insert into public.memberships(workspace_id,user_id,role) values
(current_setting('test.wid2')::uuid,'82000000-0000-4000-8000-000000000006','player');
insert into public.teams(id,workspace_id,name,created_by) values
('83000000-0000-4000-8000-000000000004',current_setting('test.wid2')::uuid,'D-Jugend','82000000-0000-4000-8000-000000000007');
insert into public.team_permissions(team_id,user_id,permission,created_by) values
('83000000-0000-4000-8000-000000000004','82000000-0000-4000-8000-000000000006','cash.write','82000000-0000-4000-8000-000000000007');
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ begin
 begin
  perform public.remove_member(current_setting('test.wid2')::uuid,'82000000-0000-4000-8000-000000000006');
  raise exception 'TEST: foreign admin removed member';
 exception when raise_exception then if SQLERRM like 'TEST:%' or SQLERRM<>'Nur Inhaber und Administratoren entfernen Mitglieder' then raise; end if;
 end;
end $$;
reset role;
do $$ declare n int; begin
 select count(*) into n from public.team_permissions where team_id='83000000-0000-4000-8000-000000000004' and user_id='82000000-0000-4000-8000-000000000006';
 if n<>1 then raise exception 'TEST: foreign remove_member deleted % rows',n; end if;
 select count(*) into n from public.memberships where workspace_id=current_setting('test.wid2')::uuid and user_id='82000000-0000-4000-8000-000000000006';
 if n<>1 then raise exception 'TEST: foreign remove_member deleted membership'; end if;
end $$;

rollback;
