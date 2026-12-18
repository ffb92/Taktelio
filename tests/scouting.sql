begin;
-- Scouting-Beobachtungen: Spalten, Trigger, Frist, Längen, Rechte, Suche und
-- Löschfunktion. Grundlage: docs/scouting-beobachtungen-spezifikation.md §11.1.
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('30000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{}'),
('30000000-0000-4000-8000-000000000002','coacha@example.invalid',now(),'{}'),
('30000000-0000-4000-8000-000000000003','player@example.invalid',now(),'{}'),
('30000000-0000-4000-8000-000000000004','trainer@example.invalid',now(),'{}'),
('30000000-0000-4000-8000-000000000006','owner2@example.invalid',now(),'{}'),
('30000000-0000-4000-8000-000000000007','coachb@example.invalid',now(),'{}');

-- 1. Struktur: genaue Spalten, kein Spieler-/Bewertungs-/Terminbezug, RLS aktiv.
do $$ declare cols text; n int; begin
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='scouting_observations';
 if cols<>'created_at,created_by,delete_after,id,note,observed_on,opponent,team_id,updated_at,workspace_id' then
  raise exception 'TEST: unerwartete Spalten %',cols;
 end if;
 select count(*) into n from pg_tables where schemaname='public' and tablename='scouting_observations' and rowsecurity;
 if n<>1 then raise exception 'TEST: RLS nicht aktiv';end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='scouting_observations';
 if n<>4 then raise exception 'TEST: Policies %',n;end if;
end $$;

-- Verein 1 mit zwei Mannschaften, Verein 2 mit einer Mannschaft.
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.club',public.create_workspace('Scouting Test')::text,true);
do $$ declare ta uuid; tb uuid; tc uuid; begin
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'C-Jugend','30000000-0000-4000-8000-000000000001') returning id into ta;
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'D-Jugend','30000000-0000-4000-8000-000000000001') returning id into tb;
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'E-Jugend','30000000-0000-4000-8000-000000000001') returning id into tc;
 perform set_config('test.team_a',ta::text,true);
 perform set_config('test.team_b',tb::text,true);
 perform set_config('test.team_c',tc::text,true);
end $$;
select set_config('test.inv_coacha',public.create_club_invitation(current_setting('test.club')::uuid,'coacha@example.invalid','trainer',null)->>'token',true);
select set_config('test.inv_player',public.create_club_invitation(current_setting('test.club')::uuid,'player@example.invalid','player',current_setting('test.team_a')::uuid)->>'token',true);
select set_config('test.inv_trainer',public.create_club_invitation(current_setting('test.club')::uuid,'trainer@example.invalid','trainer',null)->>'token',true);
select set_config('test.inv_coachb',public.create_club_invitation(current_setting('test.club')::uuid,'coachb@example.invalid','trainer',null)->>'token',true);

select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_coacha'));
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_player'));
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_trainer'));
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000007","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_coachb'));

-- Inhaber ordnet die beiden Trainer ihren Mannschaften als Coach zu.
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
insert into public.team_members(team_id,user_id,role) values
 (current_setting('test.team_a')::uuid,'30000000-0000-4000-8000-000000000002','coach'),
 (current_setting('test.team_b')::uuid,'30000000-0000-4000-8000-000000000007','coach');

-- Verein 2.
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
select set_config('test.club2',public.create_workspace('Fremdverein')::text,true);
do $$ declare t uuid; begin
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club2')::uuid,'Fremd-U15','30000000-0000-4000-8000-000000000006') returning id into t;
 perform set_config('test.team2',t::text,true);
end $$;

-- 3. Coach A legt eine Beobachtung nur mit Datum an: Default-Datum, Frist 12 Monate.
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare r record; oid uuid; begin
 insert into public.scouting_observations(workspace_id,team_id,created_by)
 values(current_setting('test.club')::uuid,current_setting('test.team_a')::uuid,(select auth.uid())) returning id into oid;
 perform set_config('test.obs_default',oid::text,true);
 select observed_on::text as day,created_at,updated_at,delete_after,opponent,note,created_by into r from public.scouting_observations where id=oid;
 if r.day<>(now() at time zone 'Europe/Berlin')::date::text then raise exception 'TEST: Default-Datum %',r.day;end if;
 if r.opponent<>'' or r.note<>'' then raise exception 'TEST: leere Optionalfelder';end if;
 if r.delete_after<>r.created_at+interval '12 months' then raise exception 'TEST: Frist falsch %',r.delete_after;end if;
 if r.updated_at<>r.created_at then raise exception 'TEST: updated_at nicht auf created_at gesetzt';end if;
 if r.created_by<>auth.uid() then raise exception 'TEST: created_by falsch';end if;
end $$;

-- 2./3. Trigger: Datumsgrenzen, Längen, Unveränderlichkeit.
do $$ begin
 begin insert into public.scouting_observations(workspace_id,team_id,created_by,observed_on) values(current_setting('test.club')::uuid,current_setting('test.team_a')::uuid,auth.uid(),'2030-01-01');
  raise exception 'TEST: Zukunftsdatum akzeptiert';
 exception when sqlstate '23514' then null;end;
 begin insert into public.scouting_observations(workspace_id,team_id,created_by,observed_on) values(current_setting('test.club')::uuid,current_setting('test.team_a')::uuid,auth.uid(),'2019-12-31');
  raise exception 'TEST: Datum vor 2020 akzeptiert';
 exception when sqlstate '23514' then null;end;
 begin insert into public.scouting_observations(workspace_id,team_id,created_by,observed_on) values(current_setting('test.club')::uuid,current_setting('test.team_a')::uuid,auth.uid(),'2026-02-30');
  raise exception 'TEST: 2026-02-30 akzeptiert';
 exception when others then if SQLERRM like 'TEST:%' then raise;end if;end;
 begin insert into public.scouting_observations(workspace_id,team_id,created_by,note) values(current_setting('test.club')::uuid,current_setting('test.team_a')::uuid,auth.uid(),repeat('x',1001));
  raise exception 'TEST: note 1001 akzeptiert';
 exception when sqlstate '23514' then null;end;
 begin insert into public.scouting_observations(workspace_id,team_id,created_by,opponent) values(current_setting('test.club')::uuid,current_setting('test.team_a')::uuid,auth.uid(),repeat('x',121));
  raise exception 'TEST: opponent 121 akzeptiert';
 exception when sqlstate '23514' then null;end;
 insert into public.scouting_observations(workspace_id,team_id,created_by,observed_on,opponent,note)
 values(current_setting('test.club')::uuid,current_setting('test.team_a')::uuid,auth.uid(),'2020-01-01',repeat('o',120),repeat('n',1000));
end $$;

-- 2. UPDATE: Frist bleibt, updated_at steigt, unveränderliche Spalten scheitern.
do $$ declare oid uuid:=current_setting('test.obs_default')::uuid; before record; after record; begin
 select created_at,updated_at,delete_after into before from public.scouting_observations where id=oid;
 begin update public.scouting_observations set delete_after=delete_after+interval '1 day' where id=oid;raise exception 'TEST: delete_after änderbar';exception when others then if SQLERRM like 'TEST:%' then raise;end if;end;
 begin update public.scouting_observations set created_at=created_at+interval '1 day' where id=oid;raise exception 'TEST: created_at änderbar';exception when others then if SQLERRM like 'TEST:%' then raise;end if;end;
 begin update public.scouting_observations set team_id=current_setting('test.team_b')::uuid where id=oid;raise exception 'TEST: team_id änderbar';exception when others then if SQLERRM like 'TEST:%' then raise;end if;end;
 begin update public.scouting_observations set workspace_id=current_setting('test.club2')::uuid where id=oid;raise exception 'TEST: workspace_id änderbar';exception when others then if SQLERRM like 'TEST:%' then raise;end if;end;
 begin update public.scouting_observations set created_by='30000000-0000-4000-8000-000000000001' where id=oid;raise exception 'TEST: created_by änderbar';exception when others then if SQLERRM like 'TEST:%' then raise;end if;end;
 update public.scouting_observations set observed_on='2026-12-01',opponent='SV Musterbach',note='Erste Halbzeit: Kompaktheit ging verloren.' where id=oid;
 select created_at,updated_at,delete_after,opponent,note into after from public.scouting_observations where id=oid;
 if after.delete_after<>before.delete_after then raise exception 'TEST: Frist nach UPDATE verändert';end if;
 if after.updated_at<before.updated_at then raise exception 'TEST: updated_at nicht fortgeschrieben';end if;
 if after.opponent<>'SV Musterbach' then raise exception 'TEST: opponent nicht gespeichert';end if;
end $$;

-- Trainer ohne coach-Zeile, Spieler und fremder Verein: kein Zugriff.
do $$ declare n int; begin
 begin insert into public.scouting_observations(workspace_id,team_id,created_by,observed_on) values(current_setting('test.club')::uuid,current_setting('test.team_a')::uuid,'30000000-0000-4000-8000-000000000001','2026-03-01');
  raise exception 'TEST: created_by fremd akzeptiert';
 exception when sqlstate '42501' then null;end;
 insert into public.scouting_observations(workspace_id,team_id,created_by,opponent) values(current_setting('test.club')::uuid,current_setting('test.team_a')::uuid,auth.uid(),'Fremde Zeile');
 select count(*) into n from public.scouting_observations where team_id=current_setting('test.team_b')::uuid;
 if n<>0 then raise exception 'TEST: Coach A sah Mannschaft B (%)',n;end if;
 begin insert into public.scouting_observations(workspace_id,team_id,created_by) values(current_setting('test.club')::uuid,current_setting('test.team_b')::uuid,auth.uid());
  raise exception 'TEST: Coach A legte für Mannschaft B an';
 exception when sqlstate '42501' then null;end;
 update public.scouting_observations set note='fremd' where team_id=current_setting('test.team_b')::uuid;get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Coach A änderte Mannschaft B';end if;
 delete from public.scouting_observations where team_id=current_setting('test.team_b')::uuid;get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Coach A löschte Mannschaft B';end if;
end $$;

-- 7. Suche, Filter und Sortierung (Admin legt drei Zeilen in Mannschaft B an).
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ declare r1 uuid; r2 uuid; r3 uuid; begin
 insert into public.scouting_observations(workspace_id,team_id,created_by,observed_on,opponent,note)
  values(current_setting('test.club')::uuid,current_setting('test.team_b')::uuid,auth.uid(),'2026-01-10','SV Musterbach','Pressing hoch') returning id into r1;
 insert into public.scouting_observations(workspace_id,team_id,created_by,observed_on,opponent,note)
  values(current_setting('test.club')::uuid,current_setting('test.team_b')::uuid,auth.uid(),'2026-03-05','FC Beispiel','Musterbach im Aufbau') returning id into r2;
 insert into public.scouting_observations(workspace_id,team_id,created_by,observed_on,opponent,note)
  values(current_setting('test.club')::uuid,current_setting('test.team_b')::uuid,auth.uid(),'2026-02-01','SV Musterbach','Standards schwach') returning id into r3;
 perform set_config('test.obs_1',r1::text,true);
 perform set_config('test.obs_2',r2::text,true);
 perform set_config('test.obs_3',r3::text,true);
end $$;
-- 101 Zeilen in Mannschaft C für die Seitengrenze.
insert into public.scouting_observations(workspace_id,team_id,created_by,observed_on,opponent,note)
 select current_setting('test.club')::uuid,current_setting('test.team_c')::uuid,auth.uid(),'2026-04-01','Massenverein','Zeile '||g from generate_series(1,101) g;
-- Eine abgelaufene Zeile als Tabelleneigentümer.
reset role;
insert into public.scouting_observations(workspace_id,team_id,created_by,observed_on,opponent,note,created_at)
 values(current_setting('test.club')::uuid,current_setting('test.team_a')::uuid,'30000000-0000-4000-8000-000000000002','2025-05-01','Altverein','Abgelaufen',now()-interval '13 months');
select set_config('test.obs_expired',id::text,false) from public.scouting_observations where note='Abgelaufen';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000007","role":"authenticated"}',true);
do $$ declare n int; ids text[]; begin
 -- Coach B sieht nur seine drei Zeilen (Mannschaft B), keine abgelaufene, keine von A.
 select count(*) into n from public.scouting_observations;
 if n<>3 then raise exception 'TEST: Coach B sah % Zeilen',n;end if;
 -- Suche trifft nur note, Gegnerfilter nur opponent, case-insensitiv.
 select count(*) into n from public.search_scouting_observations(current_setting('test.club')::uuid,'mustErbach','',current_setting('test.team_b')::uuid);
 if n<>1 then raise exception 'TEST: Suche traf note nicht eindeutig (%)',n;end if;
 begin
  select array_agg(id::text) into ids from public.search_scouting_observations(current_setting('test.club')::uuid,'mustErbach','',current_setting('test.team_b')::uuid);
  if ids<>array[current_setting('test.obs_2')] then raise exception 'TEST: Suche fand falsche Zeile %',ids;end if;
 end;
 select count(*) into n from public.search_scouting_observations(current_setting('test.club')::uuid,'','musterbach',current_setting('test.team_b')::uuid);
 if n<>2 then raise exception 'TEST: Gegnerfilter (%)',n;end if;
 select count(*) into n from public.search_scouting_observations(current_setting('test.club')::uuid,'musterbach','fc beispiel',current_setting('test.team_b')::uuid);
 if n<>1 then raise exception 'TEST: UND-Verknüpfung (%)',n;end if;
 -- Sortierung: datum_ab (Standard), datum_auf, erstellt_neu.
 select array_agg(id::text order by ordinality) into ids from public.search_scouting_observations(current_setting('test.club')::uuid,'','',current_setting('test.team_b')::uuid) with ordinality;
 if ids<>array[current_setting('test.obs_2'),current_setting('test.obs_3'),current_setting('test.obs_1')] then raise exception 'TEST: Sortierung datum_ab %',ids;end if;
 select array_agg(id::text order by ordinality) into ids from public.search_scouting_observations(current_setting('test.club')::uuid,'','',current_setting('test.team_b')::uuid,'datum_auf') with ordinality;
 if ids<>array[current_setting('test.obs_1'),current_setting('test.obs_3'),current_setting('test.obs_2')] then raise exception 'TEST: Sortierung datum_auf %',ids;end if;
 -- Eine fremde team-ID liefert 0 Zeilen (RLS).
 select count(*) into n from public.search_scouting_observations(current_setting('test.club')::uuid,'','',current_setting('test.team_a')::uuid);
 if n<>0 then raise exception 'TEST: fremde team-ID lieferte %',n;end if;
 -- Abgelaufene Zeile ist unsichtbar.
 select count(*) into n from public.search_scouting_observations(current_setting('test.club')::uuid,'abgelaufen','',current_setting('test.team_a')::uuid);
 if n<>0 then raise exception 'TEST: abgelaufene Zeile in Suche (%)',n;end if;
end $$;

-- Coach A: abgelaufene Zeile weder lesbar noch änderbar; Admin sieht alles außer abgelaufen.
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_observations where id=current_setting('test.obs_expired')::uuid;
 if n<>0 then raise exception 'TEST: abgelaufene Zeile sichtbar';end if;
 update public.scouting_observations set note='x' where id=current_setting('test.obs_expired')::uuid;get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: abgelaufene Zeile änderbar';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_observations where id=current_setting('test.obs_expired')::uuid;
 if n<>0 then raise exception 'TEST: Admin sah abgelaufene Zeile';end if;
 -- Seitengrenze: page_limit wird auf 100 begrenzt; page_limit 0 ergibt mindestens 1.
 select count(*) into n from public.search_scouting_observations(current_setting('test.club')::uuid,'','',current_setting('test.team_c')::uuid,'datum_ab',0,500);
 if n<>100 then raise exception 'TEST: Seitengrenze %',n;end if;
 select count(*) into n from public.search_scouting_observations(current_setting('test.club')::uuid,'','',current_setting('test.team_c')::uuid,'datum_ab',0,0);
 if n<>1 then raise exception 'TEST: Seitengrenze unten %',n;end if;
 -- Admin darf Zeilen jeder Mannschaft ändern.
 update public.scouting_observations set note='Admin geändert' where id=current_setting('test.obs_1')::uuid;get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Admin änderte Zeile nicht (%)',n;end if;
end $$;

-- Spieler und Trainer ohne coach-Zeile: 0 Zeilen, kein Insert.
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_observations;
 if n<>0 then raise exception 'TEST: Spieler sah % Zeilen',n;end if;
 begin insert into public.scouting_observations(workspace_id,team_id,created_by) values(current_setting('test.club')::uuid,current_setting('test.team_a')::uuid,auth.uid());
  raise exception 'TEST: Spieler legte Beobachtung an';
 exception when sqlstate '42501' then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_observations;
 if n<>0 then raise exception 'TEST: Trainer ohne coach sah % Zeilen',n;end if;
 begin insert into public.scouting_observations(workspace_id,team_id,created_by) values(current_setting('test.club')::uuid,current_setting('test.team_a')::uuid,auth.uid());
  raise exception 'TEST: Trainer ohne coach legte Beobachtung an';
 exception when sqlstate '42501' then null;end;
end $$;

-- Fremder Verein: 0 Zeilen, zusammengesetzter FK verhindert Fremdmannschaft.
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_observations;
 if n<>0 then raise exception 'TEST: Fremdverein sah % Zeilen',n;end if;
 begin insert into public.scouting_observations(workspace_id,team_id,created_by) values(current_setting('test.club2')::uuid,current_setting('test.team2')::uuid,auth.uid());
 exception when others then if SQLERRM like 'TEST:%' then raise;end if;end;
 begin insert into public.scouting_observations(workspace_id,team_id,created_by) values(current_setting('test.club')::uuid,current_setting('test.team2')::uuid,auth.uid());
  raise exception 'TEST: Fremdmannschaft im eigenen Verein akzeptiert';
 exception when sqlstate '42501' then null;end;
end $$;
reset role;
do $$ begin
 begin insert into public.scouting_observations(workspace_id,team_id,created_by) values(current_setting('test.club')::uuid,current_setting('test.team2')::uuid,'30000000-0000-4000-8000-000000000006');
  raise exception 'TEST: zusammengesetzter FK verletzt';
 exception when sqlstate '23503' then null;end;
end $$;

-- Coach B darf eigene Zeilen ändern und löschen, fremde nicht (schon oben geprüft).
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000007","role":"authenticated"}',true);
do $$ declare n int; begin
 update public.scouting_observations set note='Coach B geändert' where id=current_setting('test.obs_3')::uuid;get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Coach B änderte eigene Zeile nicht';end if;
 delete from public.scouting_observations where id=current_setting('test.obs_3')::uuid;get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Coach B löschte eigene Zeile nicht';end if;
 delete from public.scouting_observations where id=current_setting('test.obs_default')::uuid;get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Coach B löschte fremde Zeile';end if;
 delete from public.scouting_observations where id=current_setting('test.obs_expired')::uuid;get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Coach B löschte abgelaufene Zeile';end if;
end $$;

-- 6. Löschfunktion: nicht für authenticated, für service_role; entfernt nur Abgelaufenes.
select set_config('request.jwt.claims','{"sub":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ begin
 begin perform public.purge_expired_scouting_observations();
  raise exception 'TEST: authenticated durfte Löschfunktion ausführen';
 exception when sqlstate '42501' then null;end;
end $$;
reset role;
do $$ declare n int; begin
 if exists(select 1 from public.scouting_observations where id=current_setting('test.obs_2')::uuid) is not true then raise exception 'TEST: frische Zeile fehlt vor Löschung';end if;
end $$;
set local role service_role;
select set_config('test.purged',public.purge_expired_scouting_observations()::text,false);
select set_config('test.purged_again',public.purge_expired_scouting_observations()::text,false);
reset role;
do $$ begin
 if current_setting('test.purged')::int<>1 then raise exception 'TEST: Löschfunktion entfernte % Zeilen',current_setting('test.purged');end if;
 if current_setting('test.purged_again')::int<>0 then raise exception 'TEST: zweiter Lauf entfernte %',current_setting('test.purged_again');end if;
 if exists(select 1 from public.scouting_observations where id=current_setting('test.obs_expired')::uuid) then raise exception 'TEST: abgelaufene Zeile blieb';end if;
 if not exists(select 1 from public.scouting_observations where id=current_setting('test.obs_2')::uuid) then raise exception 'TEST: frische Zeile wurde gelöscht';end if;
end $$;

-- 9. Harte Kontolöschung: created_by wird NULL, die Zeile bleibt für Admin nutzbar.
do $$ declare n int; begin
 delete from auth.users where id='30000000-0000-4000-8000-000000000002';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Konto nicht gelöscht (%)',n;end if;
 select count(*) into n from public.scouting_observations where created_by is null;
 if n<>3 then raise exception 'TEST: created_by nicht entkoppelt (%)',n;end if;
 if not exists(select 1 from public.scouting_observations where id=current_setting('test.obs_default')::uuid) then raise exception 'TEST: Beobachtung nach Kontolöschung weg';end if;
end $$;

reset role;
rollback;
select 'Scouting observations: columns, guards, retention, rights, search, purge and account deletion passed; transaction rolled back' as result;
