begin;
-- Strafen: Strafenkatalog und vergebene Strafen je Mannschaft. Vereinsadmin,
-- Trainer der Mannschaft und Kassenwart (team_permissions cash.write) pflegen
-- beides; Spieler lesen nur ihre eigenen Strafen; fremde Vereine sehen nichts.

-- 1. Struktur: genaue Spalten, RLS aktiv, Policies und Tabellenrechte.
do $$ declare cols text; n int; t text; p text; begin
 if to_regclass('public.team_penalty_catalog') is null then
  raise exception 'TEST: relation public.team_penalty_catalog does not exist';
 end if;
 if to_regclass('public.team_penalties') is null then
  raise exception 'TEST: relation public.team_penalties does not exist';
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='team_penalty_catalog';
 if cols<>'amount_cents,created_at,created_by,id,team_id,title,updated_at,workspace_id' then
  raise exception 'TEST: unerwartete Spalten team_penalty_catalog %',cols;
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='team_penalties';
 if cols<>'amount_cents,catalog_id,created_at,created_by,id,note,paid_on,status,team_id,title,updated_at,user_id,workspace_id' then
  raise exception 'TEST: unerwartete Spalten team_penalties %',cols;
 end if;

 select count(*) into n from pg_tables where schemaname='public'
  and tablename in('team_penalty_catalog','team_penalties') and rowsecurity;
 if n<>2 then raise exception 'TEST: RLS nicht auf beiden Tabellen aktiv (%)',n;end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='team_penalty_catalog';
 if n<>4 then raise exception 'TEST: Policies team_penalty_catalog %',n;end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='team_penalties';
 if n<>4 then raise exception 'TEST: Policies team_penalties %',n;end if;

 -- Tabellenrechte: Standardrechte entzogen, nur die vergebenen Rechte bleiben.
 if not has_table_privilege('authenticated','public.team_penalty_catalog','SELECT')
  or not has_table_privilege('authenticated','public.team_penalty_catalog','INSERT')
  or not has_table_privilege('authenticated','public.team_penalty_catalog','DELETE')
  or not has_table_privilege('authenticated','public.team_penalties','SELECT')
  or not has_table_privilege('authenticated','public.team_penalties','INSERT')
  or not has_table_privilege('authenticated','public.team_penalties','DELETE') then
  raise exception 'TEST: Tabellenrechte fehlen';
 end if;
 if has_table_privilege('authenticated','public.team_penalty_catalog','UPDATE')
  or has_table_privilege('authenticated','public.team_penalties','UPDATE') then
  raise exception 'TEST: zu weite Tabellenrechte';
 end if;
 -- Spalten-Grants sind additiv: erlaubte Felder ja, unveraenderliche nein.
 if not has_column_privilege('authenticated','public.team_penalty_catalog','title','UPDATE')
  or not has_column_privilege('authenticated','public.team_penalty_catalog','amount_cents','UPDATE')
  or not has_column_privilege('authenticated','public.team_penalty_catalog','updated_at','UPDATE')
  or not has_column_privilege('authenticated','public.team_penalties','title','UPDATE')
  or not has_column_privilege('authenticated','public.team_penalties','amount_cents','UPDATE')
  or not has_column_privilege('authenticated','public.team_penalties','status','UPDATE')
  or not has_column_privilege('authenticated','public.team_penalties','paid_on','UPDATE')
  or not has_column_privilege('authenticated','public.team_penalties','note','UPDATE')
  or not has_column_privilege('authenticated','public.team_penalties','updated_at','UPDATE') then
  raise exception 'TEST: Spaltenrechte fehlen';
 end if;
 if has_column_privilege('authenticated','public.team_penalty_catalog','workspace_id','UPDATE')
  or has_column_privilege('authenticated','public.team_penalty_catalog','team_id','UPDATE')
  or has_column_privilege('authenticated','public.team_penalty_catalog','created_by','UPDATE')
  or has_column_privilege('authenticated','public.team_penalty_catalog','created_at','UPDATE')
  or has_column_privilege('authenticated','public.team_penalty_catalog','id','UPDATE')
  or has_column_privilege('authenticated','public.team_penalties','workspace_id','UPDATE')
  or has_column_privilege('authenticated','public.team_penalties','team_id','UPDATE')
  or has_column_privilege('authenticated','public.team_penalties','user_id','UPDATE')
  or has_column_privilege('authenticated','public.team_penalties','created_by','UPDATE')
  or has_column_privilege('authenticated','public.team_penalties','created_at','UPDATE')
  or has_column_privilege('authenticated','public.team_penalties','catalog_id','UPDATE')
  or has_column_privilege('authenticated','public.team_penalties','id','UPDATE') then
  raise exception 'TEST: unveraenderliche Spalten aenderbar';
 end if;
 foreach t in array array['team_penalty_catalog','team_penalties'] loop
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
 if has_function_privilege('anon','public.my_cash_penalties(uuid)','EXECUTE') then
  raise exception 'TEST: anon darf my_cash_penalties ausfuehren';
 end if;
 if not has_function_privilege('authenticated','public.my_cash_penalties(uuid)','EXECUTE') then
  raise exception 'TEST: authenticated darf my_cash_penalties nicht ausfuehren';
 end if;
end $$;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('93000000-0000-4000-8000-000000000001','admin@example.invalid',now(),'{}'),
('93000000-0000-4000-8000-000000000002','coach@example.invalid',now(),'{}'),
('93000000-0000-4000-8000-000000000003','treasurer@example.invalid',now(),'{}'),
('93000000-0000-4000-8000-000000000004','player@example.invalid',now(),'{}'),
('93000000-0000-4000-8000-000000000005','outsider@example.invalid',now(),'{}'),
('93000000-0000-4000-8000-000000000006','player2@example.invalid',now(),'{}');

-- Verein 1: Admin legt Mannschaft an und laedt Coach, Kassenwart und Spieler ein.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.club',public.create_workspace('Strafen Test')::text,true);
do $$ declare m1 uuid; begin
 insert into public.teams(workspace_id,name,created_by)
  values(current_setting('test.club')::uuid,'Strafen U15','93000000-0000-4000-8000-000000000001') returning id into m1;
 perform set_config('test.team_m1',m1::text,true);
end $$;
select set_config('test.inv_coach',public.create_club_invitation(current_setting('test.club')::uuid,'coach@example.invalid','trainer',null)->>'token',true);
select set_config('test.inv_treasurer',public.create_club_invitation(current_setting('test.club')::uuid,'treasurer@example.invalid','player',current_setting('test.team_m1')::uuid)->>'token',true);
select set_config('test.inv_player',public.create_club_invitation(current_setting('test.club')::uuid,'player@example.invalid','player',current_setting('test.team_m1')::uuid)->>'token',true);
select set_config('test.inv_player2',public.create_club_invitation(current_setting('test.club')::uuid,'player2@example.invalid','player',current_setting('test.team_m1')::uuid)->>'token',true);

select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_coach'));
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_treasurer'));
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_player'));
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_player2'));

-- Admin ordnet Coach als Trainer der Mannschaft M1 zu und macht 003 zum Kassenwart.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
insert into public.team_members(team_id,user_id,role) values
 (current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000002','coach');
insert into public.team_permissions(team_id,user_id,permission,created_by)
 values(current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000003','cash.write',auth.uid());

-- Verein 2 mit eigener Mannschaft.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
select set_config('test.club2',public.create_workspace('Fremdverein Strafen')::text,true);
do $$ declare t uuid; begin
 insert into public.teams(workspace_id,name,created_by)
  values(current_setting('test.club2')::uuid,'Fremd-Strafen-U15','93000000-0000-4000-8000-000000000005') returning id into t;
 perform set_config('test.team2',t::text,true);
end $$;

-- 2. Admin: Katalog und Strafe anlegen, aendern, Grenzen pruefen.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ declare n int; cid uuid; pid uuid; r record; begin
 insert into public.team_penalty_catalog(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Verspaetung Training',500,auth.uid())
  returning id into cid;
 perform set_config('test.catalog1',cid::text,true);
 select title,amount_cents,workspace_id,team_id,created_by into r
  from public.team_penalty_catalog where id=cid;
 if r.title<>'Verspaetung Training' or r.amount_cents<>500
  or r.workspace_id<>current_setting('test.club')::uuid or r.team_id<>current_setting('test.team_m1')::uuid
  or r.created_by<>auth.uid() then
  raise exception 'TEST: Katalogfelder beim Anlegen falsch';
 end if;
 update public.team_penalty_catalog set title='Verspaetung Training neu',amount_cents=700,updated_at=now() where id=cid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Admin konnte Katalogeintrag nicht aendern (%)',n;end if;
 begin update public.team_penalty_catalog set workspace_id=current_setting('test.club2')::uuid where id=cid;
  raise exception 'TEST: workspace_id des Katalogs aenderbar';exception when sqlstate '42501' then null;end;
 begin update public.team_penalty_catalog set team_id=current_setting('test.team2')::uuid where id=cid;
  raise exception 'TEST: team_id des Katalogs aenderbar';exception when sqlstate '42501' then null;end;
 begin update public.team_penalty_catalog set created_by='93000000-0000-4000-8000-000000000002' where id=cid;
  raise exception 'TEST: created_by des Katalogs aenderbar';exception when sqlstate '42501' then null;end;

 -- Check-Constraints des Katalogs.
 begin insert into public.team_penalty_catalog(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Null',0,auth.uid());
  raise exception 'TEST: Katalogbetrag 0 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_penalty_catalog(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Negativ',-100,auth.uid());
  raise exception 'TEST: negativer Katalogbetrag akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_penalty_catalog(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Zu hoch',100000001,auth.uid());
  raise exception 'TEST: Katalogbetrag ueber Grenze akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_penalty_catalog(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'',500,auth.uid());
  raise exception 'TEST: leerer Katalogtitel akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_penalty_catalog(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,repeat('t',121),500,auth.uid());
  raise exception 'TEST: Katalogtitel 121 akzeptiert';exception when sqlstate '23514' then null;end;

 -- Strafe aus dem Katalog an Spieler 004; Standardwerte und Felder pruefen.
 insert into public.team_penalties(workspace_id,team_id,catalog_id,user_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,cid,'93000000-0000-4000-8000-000000000004','Verspaetung Training neu',700,auth.uid())
  returning id into pid;
 perform set_config('test.penalty1',pid::text,true);
 select title,amount_cents,status,paid_on,note,catalog_id,user_id,workspace_id,created_by into r
  from public.team_penalties where id=pid;
 if r.title<>'Verspaetung Training neu' or r.amount_cents<>700 or r.status<>'open'
  or r.paid_on is not null or r.note<>'' or r.catalog_id<>cid
  or r.user_id<>'93000000-0000-4000-8000-000000000004' or r.workspace_id<>current_setting('test.club')::uuid
  or r.created_by<>auth.uid() then
  raise exception 'TEST: Strafenfelder oder Standardwerte falsch';
 end if;
 update public.team_penalties set status='paid',paid_on='2027-01-20',note='Bar bezahlt',updated_at=now() where id=pid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Admin konnte Strafe nicht aendern (%)',n;end if;
 select status,paid_on::text as day,note into r from public.team_penalties where id=pid;
 if r.status<>'paid' or r.day<>'2027-01-20' or r.note<>'Bar bezahlt' then
  raise exception 'TEST: Strafenaenderung nicht gespeichert';
 end if;
 begin update public.team_penalties set workspace_id=current_setting('test.club2')::uuid where id=pid;
  raise exception 'TEST: workspace_id der Strafe aenderbar';exception when sqlstate '42501' then null;end;
 begin update public.team_penalties set team_id=current_setting('test.team2')::uuid where id=pid;
  raise exception 'TEST: team_id der Strafe aenderbar';exception when sqlstate '42501' then null;end;
 begin update public.team_penalties set user_id='93000000-0000-4000-8000-000000000006' where id=pid;
  raise exception 'TEST: user_id der Strafe aenderbar';exception when sqlstate '42501' then null;end;
 begin update public.team_penalties set created_by='93000000-0000-4000-8000-000000000002' where id=pid;
  raise exception 'TEST: created_by der Strafe aenderbar';exception when sqlstate '42501' then null;end;
 begin update public.team_penalties set catalog_id=null where id=pid;
  raise exception 'TEST: catalog_id der Strafe aenderbar';exception when sqlstate '42501' then null;end;

 -- Check-Constraints der Strafen.
 begin insert into public.team_penalties(workspace_id,team_id,user_id,title,amount_cents,status,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000004','Status',500,'bogus',auth.uid());
  raise exception 'TEST: Status bogus akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_penalties(workspace_id,team_id,user_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000004','Null',0,auth.uid());
  raise exception 'TEST: Strafenbetrag 0 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_penalties(workspace_id,team_id,user_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000004','Negativ',-50,auth.uid());
  raise exception 'TEST: negativer Strafenbetrag akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_penalties(workspace_id,team_id,user_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000004','Zu hoch',100000001,auth.uid());
  raise exception 'TEST: Strafenbetrag ueber Grenze akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_penalties(workspace_id,team_id,user_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000004','',500,auth.uid());
  raise exception 'TEST: leerer Straftitel akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_penalties(workspace_id,team_id,user_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000004',repeat('t',121),500,auth.uid());
  raise exception 'TEST: Straftitel 121 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_penalties(workspace_id,team_id,user_id,title,amount_cents,note,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000004','Notiz',500,repeat('n',201),auth.uid());
  raise exception 'TEST: Notiz 201 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_penalties(workspace_id,team_id,user_id,title,amount_cents,paid_on,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000004','Datum',500,'2027-02-30',auth.uid());
  raise exception 'TEST: ungueltiges Zahldatum akzeptiert';exception when sqlstate '22008' then null;end;
 -- Insert-Policy: workspace_id muss der Mannschaft entsprechen.
 begin insert into public.team_penalties(workspace_id,team_id,user_id,title,amount_cents,created_by)
  values(current_setting('test.club2')::uuid,current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000004','Falscher Verein',500,auth.uid());
  raise exception 'TEST: Strafe mit fremdem workspace_id angelegt';exception when sqlstate '42501' then null;end;
 begin insert into public.team_penalty_catalog(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club2')::uuid,current_setting('test.team2')::uuid,'Fremder Katalog',500,auth.uid());
  raise exception 'TEST: Katalog fremder Mannschaft angelegt';exception when sqlstate '42501' then null;end;

 -- Strafe an den Kassenwart 003 (fuer die spaetere Kontoloeschung).
 insert into public.team_penalties(workspace_id,team_id,user_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000003','Admin an Kassenwart',300,auth.uid())
  returning id into pid;
 perform set_config('test.penalty_treasurer',pid::text,true);
end $$;

-- 3. Trainer der Mannschaft: liest und pflegt Katalog und Strafen.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare n int; cid uuid; pid uuid; begin
 select count(*) into n from public.team_penalty_catalog where team_id=current_setting('test.team_m1')::uuid;
 if n<>1 then raise exception 'TEST: Coach sah Katalog nicht (%)',n;end if;
 select count(*) into n from public.team_penalties where team_id=current_setting('test.team_m1')::uuid;
 if n<>2 then raise exception 'TEST: Coach sah Strafen nicht (%)',n;end if;
 update public.team_penalties set note='Coach-Notiz',updated_at=now() where id=current_setting('test.penalty1')::uuid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Coach konnte Strafe nicht aendern (%)',n;end if;
 insert into public.team_penalty_catalog(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Handy vergessen',1000,auth.uid())
  returning id into cid;
 perform set_config('test.catalog_coach',cid::text,true);
 if (select created_by from public.team_penalty_catalog where id=cid)<>'93000000-0000-4000-8000-000000000002' then
  raise exception 'TEST: created_by des Coach-Katalogeintrags falsch';
 end if;
 update public.team_penalty_catalog set amount_cents=1200,updated_at=now() where id=cid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Coach konnte Katalog nicht aendern (%)',n;end if;
 insert into public.team_penalties(workspace_id,team_id,catalog_id,user_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,cid,'93000000-0000-4000-8000-000000000006','Handy vergessen',1200,auth.uid())
  returning id into pid;
 perform set_config('test.penalty_player2',pid::text,true);
 select count(*) into n from public.team_penalties where id=pid and user_id='93000000-0000-4000-8000-000000000006';
 if n<>1 then raise exception 'TEST: Coach konnte Strafe nicht vergeben';end if;
end $$;

-- 4. Kassenwart (Vereinsrolle player): darf Katalog und Strafen pflegen.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare n int; cid uuid; pid uuid; begin
 select count(*) into n from public.team_penalty_catalog where team_id=current_setting('test.team_m1')::uuid;
 if n<>2 then raise exception 'TEST: Kassenwart sah Katalog nicht (%)',n;end if;
 select count(*) into n from public.team_penalties where team_id=current_setting('test.team_m1')::uuid;
 if n<>3 then raise exception 'TEST: Kassenwart sah Strafen nicht (%)',n;end if;
 insert into public.team_penalty_catalog(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Trikot vergessen',800,auth.uid())
  returning id into cid;
 perform set_config('test.catalog_treasurer',cid::text,true);
 insert into public.team_penalties(workspace_id,team_id,catalog_id,user_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,cid,'93000000-0000-4000-8000-000000000004','Trikot vergessen',800,auth.uid())
  returning id into pid;
 perform set_config('test.penalty_treasurer_created',pid::text,true);
 if (select created_by from public.team_penalties where id=pid)<>'93000000-0000-4000-8000-000000000003' then
  raise exception 'TEST: created_by der Kassenwart-Strafe falsch';
 end if;
 update public.team_penalties set status='waived',updated_at=now() where id=pid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Kassenwart konnte Strafe nicht aendern (%)',n;end if;
 if (select status from public.team_penalties where id=pid)<>'waived' then
  raise exception 'TEST: Status der Kassenwart-Strafe nicht gespeichert';
 end if;
 -- Eigene Strafe loeschen.
 delete from public.team_penalties where id=current_setting('test.penalty_treasurer_created')::uuid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Kassenwart konnte Strafe nicht loeschen (%)',n;end if;
 select count(*) into n from public.team_penalties where id=current_setting('test.penalty_treasurer_created')::uuid;
 if n<>0 then raise exception 'TEST: geloeschte Strafe noch da (%)',n;end if;
 -- Zweite Strafe bleibt liegen (created_by entkoppelt spaeter bei Kontoloeschung).
 insert into public.team_penalties(workspace_id,team_id,catalog_id,user_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,null,'93000000-0000-4000-8000-000000000006','Freie Strafe',250,auth.uid())
  returning id into pid;
 perform set_config('test.penalty_treasurer_kept',pid::text,true);
end $$;

-- 5. Spieler: sieht nur eigene Strafen, keinen Katalog, darf nichts schreiben.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
do $$ declare n int; r record; begin
 select count(*) into n from public.team_penalty_catalog;
 if n<>0 then raise exception 'TEST: Spieler sah Katalog (%)',n;end if;
 select count(*) into n from public.team_penalties;
 if n<>1 then raise exception 'TEST: Spieler sah Strafen % (erwartet 1)',n;end if;
 select count(*) into n from public.team_penalties where user_id<>'93000000-0000-4000-8000-000000000004';
 if n<>0 then raise exception 'TEST: Spieler sah fremde Strafen (%)',n;end if;
 update public.team_penalties set status='open',paid_on=null,updated_at=now() where id=current_setting('test.penalty1')::uuid;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Spieler konnte eigene Strafe aendern (%)',n;end if;
 if (select status from public.team_penalties where id=current_setting('test.penalty1')::uuid)<>'paid' then
  raise exception 'TEST: Status der Strafe durch Spieler veraendert';
 end if;
 begin insert into public.team_penalties(workspace_id,team_id,user_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000004','Fremd',500,auth.uid());
  raise exception 'TEST: Spieler konnte Strafe anlegen';exception when sqlstate '42501' then null;end;
 delete from public.team_penalties where id=current_setting('test.penalty1')::uuid;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Spieler konnte Strafe loeschen (%)',n;end if;
 begin insert into public.team_penalty_catalog(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Fremd',500,auth.uid());
  raise exception 'TEST: Spieler konnte Katalog anlegen';exception when sqlstate '42501' then null;end;
 -- my_cash_penalties: nur eigene Zeilen, vollstaendige Felder.
 select count(*) into n from public.my_cash_penalties(current_setting('test.club')::uuid);
 if n<>1 then raise exception 'TEST: my_cash_penalties Spieler % (erwartet 1)',n;end if;
 select id,title,team_name,amount_cents,status,paid_on::text as paid,created_at into r
  from public.my_cash_penalties(current_setting('test.club')::uuid) limit 1;
 if r.id<>current_setting('test.penalty1')::uuid or r.title<>'Verspaetung Training neu' or r.team_name<>'Strafen U15'
  or r.amount_cents<>700 or r.status<>'paid' or r.paid<>'2027-01-20' or r.created_at is null then
  raise exception 'TEST: my_cash_penalties Zeile falsch';
 end if;
 select count(*) into n from public.my_cash_penalties(current_setting('test.club2')::uuid);
 if n<>0 then raise exception 'TEST: my_cash_penalties fremder Verein %',n;end if;
end $$;

-- Zweiter Spieler sieht nur seine beiden Strafen ueber my_cash_penalties.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.my_cash_penalties(current_setting('test.club')::uuid);
 if n<>2 then raise exception 'TEST: my_cash_penalties zweiter Spieler % (erwartet 2)',n;end if;
 select count(*) into n from public.my_cash_penalties(current_setting('test.club')::uuid) m
  where m.id=current_setting('test.penalty_player2')::uuid and m.title='Handy vergessen' and m.status='open' and m.paid_on is null;
 if n<>1 then raise exception 'TEST: zweiter Spieler sah seine Strafe nicht';end if;
 select count(*) into n from public.team_penalties;
 if n<>2 then raise exception 'TEST: zweiter Spieler sah fremde Strafen (% von 4)',n;end if;
end $$;

-- 6. Fremder Verein: sieht nichts und darf die fremde Mannschaft nicht pflegen.
select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.team_penalty_catalog where workspace_id=current_setting('test.club')::uuid;
 if n<>0 then raise exception 'TEST: fremder Verein sah Katalog (%)',n;end if;
 select count(*) into n from public.team_penalties;
 if n<>0 then raise exception 'TEST: fremder Verein sah Strafen (%)',n;end if;
 select count(*) into n from public.my_cash_penalties(current_setting('test.club')::uuid);
 if n<>0 then raise exception 'TEST: fremder Verein sah my_cash_penalties (%)',n;end if;
 begin insert into public.team_penalties(workspace_id,team_id,user_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'93000000-0000-4000-8000-000000000005','Fremd',500,auth.uid());
  raise exception 'TEST: fremder Verein legte Strafe an';exception when sqlstate '42501' then null;end;
 begin insert into public.team_penalty_catalog(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Fremd',500,auth.uid());
  raise exception 'TEST: fremder Verein legte Katalog an';exception when sqlstate '42501' then null;end;
 update public.team_penalties set status='waived',updated_at=now() where team_id=current_setting('test.team_m1')::uuid;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: fremder Verein aenderte Strafe (%)',n;end if;
 delete from public.team_penalties where team_id=current_setting('test.team_m1')::uuid;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: fremder Verein loeschte Strafe (%)',n;end if;
 -- Eigener Katalog in Verein 2 bleibt sichtbar und beschreibbar.
 insert into public.team_penalty_catalog(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club2')::uuid,current_setting('test.team2')::uuid,'Eigener Katalog',200,auth.uid());
 select count(*) into n from public.team_penalty_catalog where workspace_id=current_setting('test.club2')::uuid;
 if n<>1 then raise exception 'TEST: eigener Katalog nicht sichtbar (%)',n;end if;
end $$;

-- 7. Als Eigentuemer: Katalog loeschen setzt catalog_id null, Kontoloeschung
-- und Mannschaftsloeschung kaskadieren.
reset role;
do $$ declare n int; r record; begin
 -- Der Katalogeintrag traegt die Strafe penalty1 (user 004, Titel/Betrag vom Katalog).
 delete from public.team_penalty_catalog where id=current_setting('test.catalog1')::uuid;
 select catalog_id,title,amount_cents,status into r from public.team_penalties where id=current_setting('test.penalty1')::uuid;
 if r.catalog_id is not null or r.title<>'Verspaetung Training neu' or r.amount_cents<>700 or r.status<>'paid' then
  raise exception 'TEST: Katalogloeschung veraenderte Strafe oder liess catalog_id stehen';
 end if;
 select count(*) into n from public.team_penalties where id=current_setting('test.penalty1')::uuid;
 if n<>1 then raise exception 'TEST: Strafe mit Katalog geloescht (%)',n;end if;

 -- Kontoloeschung des Kassenwarts: seine Strafe kaskadiert, created_by wird null.
 delete from auth.users where id='93000000-0000-4000-8000-000000000003';
 select count(*) into n from public.team_penalties where user_id='93000000-0000-4000-8000-000000000003';
 if n<>0 then raise exception 'TEST: Strafe nach Kontoloeschung uebrig (%)',n;end if;
 select count(*) into n from public.team_penalty_catalog where id=current_setting('test.catalog_treasurer')::uuid and created_by is null;
 if n<>1 then raise exception 'TEST: created_by des Katalogs nach Kontoloeschung nicht entkoppelt';end if;
 select count(*) into n from public.team_penalties where created_by='93000000-0000-4000-8000-000000000003';
 if n<>0 then raise exception 'TEST: created_by der Strafe nach Kontoloeschung nicht entkoppelt (%)',n;end if;
 select count(*) into n from public.team_penalties
  where id=current_setting('test.penalty_treasurer_kept')::uuid and created_by is null and title='Freie Strafe' and amount_cents=250;
 if n<>1 then raise exception 'TEST: Strafe des geloeschten Kassenwarts nicht entkoppelt erhalten';end if;
 select count(*) into n from public.team_permissions where user_id='93000000-0000-4000-8000-000000000003';
 if n<>0 then raise exception 'TEST: Kassenwart nach Kontoloeschung uebrig (%)',n;end if;

 -- Mannschaftsloeschung entfernt Strafen und Katalog.
 delete from public.teams where id=current_setting('test.team_m1')::uuid;
 select count(*) into n from public.team_penalties where team_id=current_setting('test.team_m1')::uuid;
 if n<>0 then raise exception 'TEST: Strafen nach Mannschaftsloeschung uebrig (%)',n;end if;
 select count(*) into n from public.team_penalty_catalog where team_id=current_setting('test.team_m1')::uuid;
 if n<>0 then raise exception 'TEST: Katalog nach Mannschaftsloeschung uebrig (%)',n;end if;
end $$;

rollback;
select 'Strafen: columns, RLS, grants, roles, RPC, constraints and cascades passed; transaction rolled back' as result;
