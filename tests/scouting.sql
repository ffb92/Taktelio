begin;
-- Scouting: Spielerprofile und datierte Notizen. Der Ersteller schreibt und
-- teilt per Mannschaft; Trainer der geteilten Mannschaft und Vereinsadmins
-- lesen; Spieler und fremde Vereine sehen nichts.

-- 1. Struktur: genaue Spalten, RLS aktiv, je vier Policies.
do $$ declare cols text; n int; begin
 if to_regclass('public.scouting_players') is null then
  raise exception 'TEST: relation public.scouting_players does not exist';
 end if;
 if to_regclass('public.scouting_notes') is null then
  raise exception 'TEST: relation public.scouting_notes does not exist';
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='scouting_players';
 if cols<>'birth_year,created_at,created_by,current_club,current_team,email,foot,height_cm,id,name,phone,position,rating,shared_team_id,social_media,source,status,updated_at,workspace_id' then
  raise exception 'TEST: unerwartete Spalten scouting_players %',cols;
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='scouting_notes';
 if cols<>'created_at,created_by,id,note,observed_on,opponent,player_id,updated_at,workspace_id' then
  raise exception 'TEST: unerwartete Spalten scouting_notes %',cols;
 end if;
 select count(*) into n from pg_tables where schemaname='public' and tablename in('scouting_players','scouting_notes') and rowsecurity;
 if n<>2 then raise exception 'TEST: RLS nicht aktiv (%)',n;end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='scouting_players';
 if n<>4 then raise exception 'TEST: Policies scouting_players %',n;end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='scouting_notes';
 if n<>4 then raise exception 'TEST: Policies scouting_notes %',n;end if;
 -- Tabellenrechte: Standardrechte entzogen, nur die vergebenen Rechte bleiben.
 if not has_table_privilege('authenticated','public.scouting_players','SELECT')
  or not has_table_privilege('authenticated','public.scouting_players','INSERT')
  or not has_table_privilege('authenticated','public.scouting_players','DELETE')
  or not has_table_privilege('authenticated','public.scouting_notes','SELECT')
  or not has_table_privilege('authenticated','public.scouting_notes','INSERT')
  or not has_table_privilege('authenticated','public.scouting_notes','DELETE') then
  raise exception 'TEST: Tabellenrechte fehlen';
 end if;
 if has_table_privilege('authenticated','public.scouting_players','UPDATE')
  or has_table_privilege('authenticated','public.scouting_players','TRUNCATE')
  or has_table_privilege('authenticated','public.scouting_players','TRIGGER')
  or has_table_privilege('authenticated','public.scouting_players','REFERENCES')
  or has_table_privilege('authenticated','public.scouting_notes','UPDATE')
  or has_table_privilege('authenticated','public.scouting_notes','TRUNCATE')
  or has_table_privilege('authenticated','public.scouting_notes','TRIGGER')
  or has_table_privilege('authenticated','public.scouting_notes','REFERENCES') then
  raise exception 'TEST: zu weite Tabellenrechte';
 end if;
 if has_table_privilege('anon','public.scouting_players','SELECT')
  or has_table_privilege('anon','public.scouting_players','INSERT')
  or has_table_privilege('anon','public.scouting_players','DELETE')
  or has_table_privilege('anon','public.scouting_notes','SELECT')
  or has_table_privilege('anon','public.scouting_notes','INSERT')
  or has_table_privilege('anon','public.scouting_notes','DELETE') then
  raise exception 'TEST: anon hat Tabellenrechte';
 end if;
end $$;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('91000000-0000-4000-8000-000000000001','admin@example.invalid',now(),'{}'),
('91000000-0000-4000-8000-000000000002','creator@example.invalid',now(),'{}'),
('91000000-0000-4000-8000-000000000003','coach@example.invalid',now(),'{}'),
('91000000-0000-4000-8000-000000000004','trainer@example.invalid',now(),'{}'),
('91000000-0000-4000-8000-000000000005','player@example.invalid',now(),'{}'),
('91000000-0000-4000-8000-000000000006','owner2@example.invalid',now(),'{}');

-- Verein 1: Inhaber/Admin legt zwei Mannschaften und Einladungen an.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.club',public.create_workspace('Scouting Test')::text,true);
do $$ declare m1 uuid; m2 uuid; begin
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'M1','91000000-0000-4000-8000-000000000001') returning id into m1;
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'M2','91000000-0000-4000-8000-000000000001') returning id into m2;
 perform set_config('test.team_m1',m1::text,true);
 perform set_config('test.team_m2',m2::text,true);
end $$;
select set_config('test.inv_a',public.create_club_invitation(current_setting('test.club')::uuid,'creator@example.invalid','trainer',null)->>'token',true);
select set_config('test.inv_b',public.create_club_invitation(current_setting('test.club')::uuid,'coach@example.invalid','trainer',null)->>'token',true);
select set_config('test.inv_c',public.create_club_invitation(current_setting('test.club')::uuid,'trainer@example.invalid','trainer',null)->>'token',true);
select set_config('test.inv_p',public.create_club_invitation(current_setting('test.club')::uuid,'player@example.invalid','player',current_setting('test.team_m1')::uuid)->>'token',true);

select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_a'));
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_b'));
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_c'));
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_p'));

-- Inhaber ordnet Ersteller A und Coach B als Trainer der Mannschaft M1 zu;
-- Trainer C bleibt ohne coach-Zeile.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
insert into public.team_members(team_id,user_id,role) values
 (current_setting('test.team_m1')::uuid,'91000000-0000-4000-8000-000000000002','coach'),
 (current_setting('test.team_m1')::uuid,'91000000-0000-4000-8000-000000000003','coach');

-- Verein 2 mit eigener Mannschaft.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
select set_config('test.club2',public.create_workspace('Fremdverein')::text,true);
do $$ declare t uuid; begin
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club2')::uuid,'Fremd-U15','91000000-0000-4000-8000-000000000006') returning id into t;
 perform set_config('test.team2',t::text,true);
end $$;

-- 2. A legt einen privaten Spieler an und sieht ihn; Dritte sehen nichts.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare pid uuid; pname text; pstatus text; pfoot text; n int; begin
 insert into public.scouting_players(workspace_id,created_by,name)
  values(current_setting('test.club')::uuid,auth.uid(),'Max Mustermann') returning id into pid;
 perform set_config('test.player_private',pid::text,true);
 select count(*),max(name),max(status),max(foot) into n,pname,pstatus,pfoot from public.scouting_players where id=pid;
 if n<>1 then raise exception 'TEST: owner cannot see own player (%)',n;end if;
 if pname<>'Max Mustermann' or pstatus<>'new' or pfoot<>'' then raise exception 'TEST: Spielerfelder oder Defaults falsch';end if;
end $$;

select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_players where id=current_setting('test.player_private')::uuid;
 if n<>1 then raise exception 'TEST: Admin sah privaten Spieler nicht (%)',n;end if;
end $$;

select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_players where id=current_setting('test.player_private')::uuid;
 if n<>0 then raise exception 'TEST: Coach B sah privaten Spieler';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_players where id=current_setting('test.player_private')::uuid;
 if n<>0 then raise exception 'TEST: Trainer C sah privaten Spieler';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_players where id=current_setting('test.player_private')::uuid;
 if n<>0 then raise exception 'TEST: Spieler P sah privaten Spieler';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_players where id=current_setting('test.player_private')::uuid;
 if n<>0 then raise exception 'TEST: fremder Verein sah privaten Spieler';end if;
end $$;

-- 3. Werte- und Längengrenzen des Spielers.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare club uuid:=current_setting('test.club')::uuid; begin
 begin insert into public.scouting_players(workspace_id,created_by,name) values(club,auth.uid(),'');raise exception 'TEST: leerer Name akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.scouting_players(workspace_id,created_by,name) values(club,auth.uid(),repeat('x',121));raise exception 'TEST: Name 121 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.scouting_players(workspace_id,created_by,name,status) values(club,auth.uid(),'Test','foo');raise exception 'TEST: status foo akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.scouting_players(workspace_id,created_by,name,rating) values(club,auth.uid(),'Test',6);raise exception 'TEST: rating 6 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.scouting_players(workspace_id,created_by,name,foot) values(club,auth.uid(),'Test','x');raise exception 'TEST: foot x akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.scouting_players(workspace_id,created_by,name,birth_year) values(club,auth.uid(),'Test',1900);raise exception 'TEST: birth_year 1900 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.scouting_players(workspace_id,created_by,name,height_cm) values(club,auth.uid(),'Test',50);raise exception 'TEST: height_cm 50 akzeptiert';exception when sqlstate '23514' then null;end;
end $$;

-- Notiz mit Default-Datum anlegen und Längen prüfen.
do $$ declare pid uuid:=current_setting('test.player_private')::uuid; club uuid:=current_setting('test.club')::uuid; nid uuid; n int; r record; begin
 begin insert into public.scouting_notes(workspace_id,player_id,created_by,opponent) values(club,pid,auth.uid(),repeat('o',121));raise exception 'TEST: opponent 121 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.scouting_notes(workspace_id,player_id,created_by,note) values(club,pid,auth.uid(),repeat('n',1001));raise exception 'TEST: note 1001 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.scouting_notes(workspace_id,player_id,created_by,observed_on) values(club,pid,auth.uid(),((now() at time zone 'Europe/Berlin')::date+1));raise exception 'TEST: Datum morgen akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.scouting_notes(workspace_id,player_id,created_by,observed_on) values(club,pid,auth.uid(),'2019-12-31');raise exception 'TEST: Datum 2019-12-31 akzeptiert';exception when sqlstate '23514' then null;end;
 insert into public.scouting_notes(workspace_id,player_id,created_by) values(club,pid,auth.uid()) returning id into nid;
 perform set_config('test.note_1',nid::text,true);
 select observed_on::text as day,opponent,note,created_by into r from public.scouting_notes where id=nid;
 if r.day<>(now() at time zone 'Europe/Berlin')::date::text then raise exception 'TEST: Default-Datum %',r.day;end if;
 if r.opponent<>'' or r.note<>'' then raise exception 'TEST: leere Optionalfelder Notiz';end if;
 if r.created_by<>auth.uid() then raise exception 'TEST: created_by Notiz falsch';end if;
 select count(*) into n from public.scouting_notes where id=nid;
 if n<>1 then raise exception 'TEST: Ersteller sieht eigene Notiz nicht';end if;
end $$;

-- 4. Spaltenrechte: unveränderliche Spalten scheitern, erlaubte Felder gehen.
do $$ declare pid uuid:=current_setting('test.player_private')::uuid; club uuid:=current_setting('test.club')::uuid; nid uuid:=current_setting('test.note_1')::uuid; n int; r record; begin
 begin update public.scouting_players set created_by='91000000-0000-4000-8000-000000000003' where id=pid;raise exception 'TEST: created_by änderbar';exception when sqlstate '42501' then null;end;
 begin update public.scouting_players set workspace_id=current_setting('test.club2')::uuid where id=pid;raise exception 'TEST: workspace_id änderbar';exception when sqlstate '42501' then null;end;
 begin update public.scouting_players set created_at=created_at+interval '1 day' where id=pid;raise exception 'TEST: created_at änderbar';exception when sqlstate '42501' then null;end;
 update public.scouting_players set position='Stürmer',foot='right',birth_year=2008,height_cm=178,status='watching',rating=4,updated_at=now() where id=pid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: erlaubte Spielerfelder nicht änderbar (%)',n;end if;
 select status,rating,foot,updated_at into r from public.scouting_players where id=pid;
 if r.status<>'watching' or r.rating<>4 or r.foot<>'right' then raise exception 'TEST: Spielerfelder nicht gespeichert';end if;
 begin update public.scouting_notes set player_id=pid where id=nid;raise exception 'TEST: player_id änderbar';exception when sqlstate '42501' then null;end;
 begin update public.scouting_notes set created_by='91000000-0000-4000-8000-000000000003' where id=nid;raise exception 'TEST: created_by Notiz änderbar';exception when sqlstate '42501' then null;end;
 update public.scouting_notes set observed_on=(now() at time zone 'Europe/Berlin')::date,opponent='SV Musterbach',note='Guter Antritt',updated_at=now() where id=nid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: erlaubte Notizfelder nicht änderbar (%)',n;end if;
 select opponent,note from public.scouting_notes where id=nid into r;
 if r.opponent<>'SV Musterbach' or r.note<>'Guter Antritt' then raise exception 'TEST: Notizfelder nicht gespeichert';end if;
end $$;

-- 2./5. Teilen an M1: Coach B liest Spieler und Notiz, darf aber nichts schreiben.
do $$ declare pid uuid:=current_setting('test.player_private')::uuid; n int; begin
 update public.scouting_players set shared_team_id=current_setting('test.team_m1')::uuid where id=pid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Teilen an M1 scheiterte (%)',n;end if;
 begin update public.scouting_players set shared_team_id=current_setting('test.team2')::uuid where id=pid;raise exception 'TEST: Teilen an fremden Verein akzeptiert';exception when sqlstate '42501' then null;end;
end $$;

select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare pid uuid:=current_setting('test.player_private')::uuid; nid uuid:=current_setting('test.note_1')::uuid; n int; begin
 select count(*) into n from public.scouting_players where id=pid;
 if n<>1 then raise exception 'TEST: Coach B sah geteilten Spieler nicht';end if;
 select count(*) into n from public.scouting_notes where id=nid;
 if n<>1 then raise exception 'TEST: Coach B sah geteilte Notiz nicht';end if;
 update public.scouting_players set name='Fremd' where id=pid;get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Coach B änderte geteilten Spieler (%)',n;end if;
 delete from public.scouting_players where id=pid;get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Coach B löschte geteilten Spieler (%)',n;end if;
 begin insert into public.scouting_players(workspace_id,created_by,name) values(current_setting('test.club')::uuid,'91000000-0000-4000-8000-000000000002','Fremd angelegt');raise exception 'TEST: Coach B legte mit fremdem created_by an';exception when sqlstate '42501' then null;end;
 begin insert into public.scouting_notes(workspace_id,player_id,created_by,note) values(current_setting('test.club')::uuid,pid,auth.uid(),'Fremde Notiz');raise exception 'TEST: Coach B legte Notiz am fremden Spieler an';exception when sqlstate '42501' then null;end;
 update public.scouting_notes set note='Fremd' where id=nid;get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Coach B änderte geteilte Notiz (%)',n;end if;
 delete from public.scouting_notes where id=nid;get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Coach B löschte geteilte Notiz (%)',n;end if;
end $$;

-- 5./2. Trainer C, Spieler P und fremder Verein sehen weder Spieler noch Notiz.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_players where id=current_setting('test.player_private')::uuid;
 if n<>0 then raise exception 'TEST: Trainer C sah geteilten Spieler';end if;
 select count(*) into n from public.scouting_notes where id=current_setting('test.note_1')::uuid;
 if n<>0 then raise exception 'TEST: Trainer C sah geteilte Notiz';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_players where id=current_setting('test.player_private')::uuid;
 if n<>0 then raise exception 'TEST: Spieler P sah geteilten Spieler';end if;
 select count(*) into n from public.scouting_notes where id=current_setting('test.note_1')::uuid;
 if n<>0 then raise exception 'TEST: Spieler P sah geteilte Notiz';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_players;
 if n<>0 then raise exception 'TEST: fremder Verein sah Spieler (%)',n;end if;
 select count(*) into n from public.scouting_notes;
 if n<>0 then raise exception 'TEST: fremder Verein sah Notizen (%)',n;end if;
end $$;

-- 5./7. Zweiter Spieler mit Notiz, Teilen an M1 und Kaskaden.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare pid uuid; nid uuid; begin
 insert into public.scouting_players(workspace_id,created_by,name,shared_team_id)
  values(current_setting('test.club')::uuid,auth.uid(),'Zweiter Spieler',current_setting('test.team_m1')::uuid) returning id into pid;
 perform set_config('test.player_shared',pid::text,true);
 insert into public.scouting_notes(workspace_id,player_id,created_by,note)
  values(current_setting('test.club')::uuid,pid,auth.uid(),'Notiz am zweiten Spieler') returning id into nid;
 perform set_config('test.note_2',nid::text,true);
end $$;

-- Admin sieht alle Spieler des Vereins, auch private.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_players where id in(current_setting('test.player_private')::uuid,current_setting('test.player_shared')::uuid);
 if n<>2 then raise exception 'TEST: Admin sah nicht alle Spieler (%)',n;end if;
end $$;

-- Mannschaft M1 löschen setzt shared_team_id auf NULL, Spieler bleiben.
do $$ declare pid uuid:=current_setting('test.player_shared')::uuid; p1 uuid:=current_setting('test.player_private')::uuid; n int; shared uuid; begin
 delete from public.teams where id=current_setting('test.team_m1')::uuid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Mannschaft M1 nicht gelöscht (%)',n;end if;
 select shared_team_id into shared from public.scouting_players where id=pid;
 if not found then raise exception 'TEST: Spieler nach Mannschaftslöschung weg';end if;
 if shared is not null then raise exception 'TEST: shared_team_id nicht geleert (%)',shared;end if;
 select shared_team_id into shared from public.scouting_players where id=p1;
 if shared is not null then raise exception 'TEST: shared_team_id des ersten Spielers nicht geleert';end if;
end $$;

-- Coach B sieht nach dem Löschen der Mannschaft nichts mehr.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.scouting_players;
 if n<>0 then raise exception 'TEST: Coach B sah nach Mannschaftslöschung % Spieler',n;end if;
 select count(*) into n from public.scouting_notes;
 if n<>0 then raise exception 'TEST: Coach B sah nach Mannschaftslöschung % Notizen',n;end if;
end $$;

-- Spieler löschen nimmt seine Notizen mit.
select set_config('request.jwt.claims','{"sub":"91000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare p1 uuid:=current_setting('test.player_private')::uuid; n int; begin
 delete from public.scouting_players where id=p1;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Spieler nicht gelöscht (%)',n;end if;
 select count(*) into n from public.scouting_notes where id=current_setting('test.note_1')::uuid;
 if n<>0 then raise exception 'TEST: Notiz nach Spielerlöschung sichtbar';end if;
end $$;

reset role;
do $$ declare n int; begin
 select count(*) into n from public.scouting_notes where id=current_setting('test.note_1')::uuid;
 if n<>0 then raise exception 'TEST: Notiz nach Spielerlöschung nicht gelöscht';end if;
 select count(*) into n from public.scouting_notes where id=current_setting('test.note_2')::uuid;
 if n<>1 then raise exception 'TEST: Notiz des verbliebenen Spielers fehlt';end if;
end $$;

-- Harte Kontolöschung von A entfernt Spieler und Notizen.
do $$ declare n int; begin
 delete from auth.users where id='91000000-0000-4000-8000-000000000002';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Konto A nicht gelöscht (%)',n;end if;
 select count(*) into n from public.scouting_players where created_by='91000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: Spieler nach Kontolöschung übrig (%)',n;end if;
 select count(*) into n from public.scouting_notes where created_by='91000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: Notizen nach Kontolöschung übrig (%)',n;end if;
 if exists(select 1 from public.scouting_players where id=current_setting('test.player_shared')::uuid) then raise exception 'TEST: Spieler nach Kontolöschung noch da';end if;
 if exists(select 1 from public.scouting_notes where id=current_setting('test.note_2')::uuid) then raise exception 'TEST: Notiz nach Kontolöschung noch da';end if;
end $$;

rollback;
select 'Scouting players and notes: columns, RLS, sharing, checks, column rights, cascades and account deletion passed; transaction rolled back' as result;
