begin;
-- Taktikbretter und Aufstellungen: Sichtbarkeit wie Trainingseinheiten.
-- Ersteller schreiben; Trainer derselben Mannschaft und Vereinsadministratoren
-- lesen; ohne Mannschaft bleibt der Eintrag privat. Wird die Mannschaft
-- gelöscht, bleibt der Eintrag privat beim Ersteller erhalten.

-- Struktur: genaue Spalten, RLS aktiv, je vier Policies.
do $$ declare cols text; n int; begin
 if to_regclass('public.tactic_boards') is null then
  raise exception 'TEST: relation public.tactic_boards does not exist';
 end if;
 if to_regclass('public.lineups') is null then
  raise exception 'TEST: relation public.lineups does not exist';
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='tactic_boards';
 if cols<>'created_at,created_by,diagram,formation,id,name,pinned_at,team_id,updated_at,workspace_id' then
  raise exception 'TEST: unerwartete Spalten tactic_boards %',cols;
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='lineups';
 if cols<>'created_at,created_by,formation,id,name,pinned_at,slots,team_id,updated_at,workspace_id' then
  raise exception 'TEST: unerwartete Spalten lineups %',cols;
 end if;
 select count(*) into n from pg_tables where schemaname='public' and tablename in('tactic_boards','lineups') and rowsecurity;
 if n<>2 then raise exception 'TEST: RLS nicht aktiv (%)',n;end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='tactic_boards';
 if n<>4 then raise exception 'TEST: Policies tactic_boards %',n;end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='lineups';
 if n<>4 then raise exception 'TEST: Policies lineups %',n;end if;
end $$;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('81000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{}'),
('81000000-0000-4000-8000-000000000002','coach-a@example.invalid',now(),'{}'),
('81000000-0000-4000-8000-000000000003','coach-b@example.invalid',now(),'{}'),
('81000000-0000-4000-8000-000000000004','player@example.invalid',now(),'{}');

select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
set local role authenticated;
select set_config('test.club',public.create_workspace('Taktik Test')::text,false);
do $$ declare t1 uuid; t2 uuid; begin
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'U13','81000000-0000-4000-8000-000000000001') returning id into t1;
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'U15','81000000-0000-4000-8000-000000000001') returning id into t2;
 perform set_config('test.team_a',t1::text,false);
 perform set_config('test.team_b',t2::text,false);
end $$;
select set_config('test.invite_a',public.create_club_invitation(current_setting('test.club')::uuid,'coach-a@example.invalid','trainer',null)->>'token',false);
select set_config('test.invite_b',public.create_club_invitation(current_setting('test.club')::uuid,'coach-b@example.invalid','trainer',null)->>'token',false);
select set_config('test.invite_p',public.create_club_invitation(current_setting('test.club')::uuid,'player@example.invalid','player',current_setting('test.team_a')::uuid)->>'token',false);

select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.invite_a'));
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.invite_b'));
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000004","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.invite_p'));

-- Inhaber ordnet die Trainer den Mannschaften zu.
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
insert into public.team_members(team_id,user_id,role) values(current_setting('test.team_a')::uuid,'81000000-0000-4000-8000-000000000002','coach');
insert into public.team_members(team_id,user_id,role) values(current_setting('test.team_b')::uuid,'81000000-0000-4000-8000-000000000003','coach');

-- Coach A legt ein Brett für U13 und eine private Aufstellung ohne Mannschaft an.
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ declare board_id uuid; lineup_id uuid; begin
 insert into public.tactic_boards(workspace_id,created_by,name,team_id,formation,diagram)
  values(current_setting('test.club')::uuid,'81000000-0000-4000-8000-000000000002','U13 Brett',current_setting('test.team_a')::uuid,'4-4-2','{"objects":[],"arrows":[]}'::jsonb)
  returning id into board_id;
 perform set_config('test.board_shared',board_id::text,false);
 insert into public.lineups(workspace_id,created_by,name,formation,slots)
  values(current_setting('test.club')::uuid,'81000000-0000-4000-8000-000000000002','Privat','4-4-2','[{},{},{},{},{},{},{},{},{},{},{}]'::jsonb)
  returning id into lineup_id;
 perform set_config('test.lineup_private',lineup_id::text,false);
end $$;

-- Aufstellung mit 11 Plätzen für die eigene Mannschaft klappt.
do $$ begin
 insert into public.lineups(workspace_id,created_by,name,team_id,formation,slots)
  values(current_setting('test.club')::uuid,'81000000-0000-4000-8000-000000000002','U13 Aufstellung',current_setting('test.team_a')::uuid,'4-3-3','[{},{},{},{},{},{},{},{},{},{},{}]'::jsonb);
end $$;

-- Zehn Plätze und unbekannte Formation verletzen die Prüfbedingungen.
do $$ begin
 begin insert into public.lineups(workspace_id,created_by,name,formation,slots)
  values(current_setting('test.club')::uuid,'81000000-0000-4000-8000-000000000002','Kurz','4-4-2','[{},{},{},{},{},{},{},{},{},{}]'::jsonb);
  raise exception 'TEST: Aufstellung mit 10 Plätzen akzeptiert';
 exception when sqlstate '23514' then null;end;
 begin insert into public.lineups(workspace_id,created_by,name,formation,slots)
  values(current_setting('test.club')::uuid,'81000000-0000-4000-8000-000000000002','Kaputt','5-5-5','[{},{},{},{},{},{},{},{},{},{},{}]'::jsonb);
  raise exception 'TEST: unbekannte Formation akzeptiert';
 exception when sqlstate '23514' then null;end;
end $$;

-- Coach B (U15) sieht das fremde Brett und die private Aufstellung nicht.
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
do $$ declare n int; begin
 select count(*) into n from public.tactic_boards where id=current_setting('test.board_shared')::uuid;
 if n<>0 then raise exception 'TEST: other coach saw shared board';end if;
 select count(*) into n from public.lineups where id=current_setting('test.lineup_private')::uuid;
 if n<>0 then raise exception 'TEST: other coach saw private lineup';end if;
end $$;

-- Coach B darf weder für eine fremde Mannschaft anlegen noch ändern oder löschen.
do $$ declare n int; begin
 begin insert into public.tactic_boards(workspace_id,created_by,name,team_id,formation,diagram)
  values(current_setting('test.club')::uuid,'81000000-0000-4000-8000-000000000003','Fremd',current_setting('test.team_a')::uuid,'4-4-2','{"objects":[],"arrows":[]}'::jsonb);
  raise exception 'TEST: coach created board for foreign team';
 exception when sqlstate '42501' then null;end;
 begin insert into public.lineups(workspace_id,created_by,name,team_id,formation,slots)
  values(current_setting('test.club')::uuid,'81000000-0000-4000-8000-000000000003','Fremd',current_setting('test.team_a')::uuid,'4-4-2','[{},{},{},{},{},{},{},{},{},{},{}]'::jsonb);
  raise exception 'TEST: coach created lineup for foreign team';
 exception when sqlstate '42501' then null;end;
 update public.tactic_boards set name='x' where id=current_setting('test.board_shared')::uuid;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: other coach changed shared board (%)',n;end if;
 delete from public.tactic_boards where id=current_setting('test.board_shared')::uuid;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: other coach deleted shared board (%)',n;end if;
 update public.lineups set name='x' where id=current_setting('test.lineup_private')::uuid;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: other coach changed private lineup (%)',n;end if;
 delete from public.lineups where id=current_setting('test.lineup_private')::uuid;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: other coach deleted private lineup (%)',n;end if;
end $$;

-- Spieler der Mannschaft sieht das Brett nicht.
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000004","role":"authenticated"}',false);
do $$ declare n int; begin
 select count(*) into n from public.tactic_boards where id=current_setting('test.board_shared')::uuid;
 if n<>0 then raise exception 'TEST: player saw shared board';end if;
 select count(*) into n from public.lineups where id=current_setting('test.lineup_private')::uuid;
 if n<>0 then raise exception 'TEST: player saw private lineup';end if;
end $$;

-- Inhaber (Administrator) sieht beide Einträge.
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
do $$ declare n int; begin
 select count(*) into n from public.tactic_boards where id=current_setting('test.board_shared')::uuid;
 if n<>1 then raise exception 'TEST: admin cannot see shared board';end if;
 select count(*) into n from public.lineups where id=current_setting('test.lineup_private')::uuid;
 if n<>1 then raise exception 'TEST: admin cannot see private lineup';end if;
end $$;

-- Coach A sieht sein Brett unverändert und seine Aufstellung.
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ declare n int; bname text; begin
 select count(*),max(name) into n,bname from public.tactic_boards where id=current_setting('test.board_shared')::uuid;
 if n<>1 then raise exception 'TEST: owner of board cannot see it';end if;
 if bname<>'U13 Brett' then raise exception 'TEST: board name changed by foreign coach (%)',bname;end if;
 select count(*) into n from public.lineups where id=current_setting('test.lineup_private')::uuid;
 if n<>1 then raise exception 'TEST: owner of lineup cannot see it';end if;
end $$;

-- Termine verknüpfen Aufstellung und Taktikboard; fremde Einträge werden
-- abgewiesen, und das Löschen des Eintrags leert nur die Verknüpfung.
do $$ declare board2 uuid; lineup2 uuid; link_event uuid; remaining int; begin
 insert into public.tactic_boards(workspace_id,created_by,name,team_id,formation,diagram)
  values(current_setting('test.club')::uuid,'81000000-0000-4000-8000-000000000002','Spielbrett',current_setting('test.team_a')::uuid,'4-4-2','{"objects":[],"arrows":[]}'::jsonb)
  returning id into board2;
 insert into public.lineups(workspace_id,created_by,name,team_id,formation,slots)
  values(current_setting('test.club')::uuid,'81000000-0000-4000-8000-000000000002','Spielaufstellung',current_setting('test.team_a')::uuid,'4-4-2','[{},{},{},{},{},{},{},{},{},{},{}]'::jsonb)
  returning id into lineup2;
 insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at,tactic_board_id,lineup_id)
  values(current_setting('test.club')::uuid,current_setting('test.team_a')::uuid,'81000000-0000-4000-8000-000000000002','match','Spiel mit Taktik',now()+interval '3 days',board2,lineup2)
  returning id into link_event;
 delete from public.tactic_boards where id=board2;
 select count(*) into remaining from public.events where id=link_event and tactic_board_id is null and lineup_id=lineup2;
 if remaining<>1 then raise exception 'TEST: event link not cleared on board delete';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
do $$ declare failed boolean:=false; begin
 begin insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at,lineup_id)
  values(current_setting('test.club')::uuid,current_setting('test.team_b')::uuid,'81000000-0000-4000-8000-000000000003','training','Fremde Aufstellung',now()+interval '4 days',current_setting('test.lineup_private')::uuid);
 exception when others then
  if sqlerrm like '%Aufstellung nicht gefunden%' then failed:=true; else raise;end if;
 end;
 if not failed then raise exception 'TEST: foreign lineup linked';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000002","role":"authenticated"}',false);

-- Inhaber löscht die Mannschaft U13: das Brett bleibt privat beim Ersteller.
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
do $$ declare n int; begin
 delete from public.teams where id=current_setting('test.team_a')::uuid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: team not deleted (%)',n;end if;
 select count(*) into n from public.tactic_boards where id=current_setting('test.board_shared')::uuid;
 if n<>1 then raise exception 'TEST: board gone after team deletion';end if;
end $$;

select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ declare r record; begin
 select name,team_id into r from public.tactic_boards where id=current_setting('test.board_shared')::uuid;
 if not found then raise exception 'TEST: creator lost board after team deletion';end if;
 if r.name<>'U13 Brett' then raise exception 'TEST: board name changed (%)',r.name;end if;
 if r.team_id is not null then raise exception 'TEST: team_id not cleared (%)',r.team_id;end if;
end $$;

select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
do $$ declare n int; begin
 select count(*) into n from public.tactic_boards where id=current_setting('test.board_shared')::uuid;
 if n<>0 then raise exception 'TEST: other coach saw board after team deletion';end if;
 select count(*) into n from public.lineups where id=current_setting('test.lineup_private')::uuid;
 if n<>0 then raise exception 'TEST: other coach saw private lineup after team deletion';end if;
end $$;

-- Anheften ist erlaubt, bleibt aber auf die eigenen Einträge begrenzt:
-- Spaltenrecht vorhanden, fremde Zeilen verhindert die Update-Policy.
do $$ begin
 if not has_column_privilege('authenticated','public.tactic_boards','pinned_at','UPDATE')
  or not has_column_privilege('authenticated','public.lineups','pinned_at','UPDATE') then raise exception 'TEST: pinned_at not updatable';end if;
end $$;

reset role;
rollback;
select 'Tactics tables: columns, RLS, sharing, team deletion and checks passed; transaction rolled back' as result;
