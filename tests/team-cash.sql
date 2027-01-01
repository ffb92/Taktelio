begin;
-- Mannschaftskasse: Beitraege mit Zahlungsstand je Kaderspieler, Ein-/Ausgaben
-- und Kassenwarte je Mannschaft. Vereinsadmin, Trainer der Mannschaft und
-- Kassenwart verwalten; Spieler lesen nur den eigenen Zahlungsstand; fremde
-- Vereine sehen nichts.

-- 1. Struktur: genaue Spalten, RLS aktiv, Policies und Tabellenrechte.
do $$ declare cols text; n int; t text; p text; begin
 if to_regclass('public.team_fees') is null then
  raise exception 'TEST: relation public.team_fees does not exist';
 end if;
 if to_regclass('public.team_fee_charges') is null then
  raise exception 'TEST: relation public.team_fee_charges does not exist';
 end if;
 if to_regclass('public.team_cash_entries') is null then
  raise exception 'TEST: relation public.team_cash_entries does not exist';
 end if;
 if to_regclass('public.team_treasurers') is null then
  raise exception 'TEST: relation public.team_treasurers does not exist';
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='team_fees';
 if cols<>'amount_cents,created_at,created_by,due_on,id,season,team_id,title,updated_at,workspace_id' then
  raise exception 'TEST: unerwartete Spalten team_fees %',cols;
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='team_fee_charges';
 if cols<>'fee_id,note,paid_on,status,updated_at,user_id' then
  raise exception 'TEST: unerwartete Spalten team_fee_charges %',cols;
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='team_cash_entries';
 if cols<>'amount_cents,created_at,created_by,description,entry_date,id,kind,team_id,updated_at,workspace_id' then
  raise exception 'TEST: unerwartete Spalten team_cash_entries %',cols;
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='team_treasurers';
 if cols<>'created_at,created_by,team_id,user_id' then
  raise exception 'TEST: unerwartete Spalten team_treasurers %',cols;
 end if;

 select count(*) into n from pg_tables where schemaname='public'
  and tablename in('team_fees','team_fee_charges','team_cash_entries','team_treasurers') and rowsecurity;
 if n<>4 then raise exception 'TEST: RLS nicht auf allen vier Tabellen aktiv (%)',n;end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='team_fees';
 if n<>4 then raise exception 'TEST: Policies team_fees %',n;end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='team_fee_charges';
 if n<>2 then raise exception 'TEST: Policies team_fee_charges %',n;end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='team_cash_entries';
 if n<>4 then raise exception 'TEST: Policies team_cash_entries %',n;end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='team_treasurers';
 if n<>3 then raise exception 'TEST: Policies team_treasurers %',n;end if;

 -- Tabellenrechte: Standardrechte entzogen, nur die vergebenen Rechte bleiben.
 if not has_table_privilege('authenticated','public.team_fees','SELECT')
  or not has_table_privilege('authenticated','public.team_fees','INSERT')
  or not has_table_privilege('authenticated','public.team_fees','DELETE')
  or not has_table_privilege('authenticated','public.team_fee_charges','SELECT')
  or not has_table_privilege('authenticated','public.team_cash_entries','SELECT')
  or not has_table_privilege('authenticated','public.team_cash_entries','INSERT')
  or not has_table_privilege('authenticated','public.team_cash_entries','DELETE')
  or not has_table_privilege('authenticated','public.team_treasurers','SELECT')
  or not has_table_privilege('authenticated','public.team_treasurers','INSERT')
  or not has_table_privilege('authenticated','public.team_treasurers','DELETE') then
  raise exception 'TEST: Tabellenrechte fehlen';
 end if;
 if has_table_privilege('authenticated','public.team_fee_charges','INSERT')
  or has_table_privilege('authenticated','public.team_fee_charges','DELETE')
  or has_table_privilege('authenticated','public.team_fees','UPDATE')
  or has_table_privilege('authenticated','public.team_fee_charges','UPDATE')
  or has_table_privilege('authenticated','public.team_cash_entries','UPDATE')
  or has_table_privilege('authenticated','public.team_treasurers','UPDATE') then
  raise exception 'TEST: zu weite Tabellenrechte';
 end if;
 -- Spalten-Grants sind additiv: erlaubte Felder ja, unveraenderliche nein.
 if not has_column_privilege('authenticated','public.team_fees','title','UPDATE')
  or not has_column_privilege('authenticated','public.team_fees','amount_cents','UPDATE')
  or not has_column_privilege('authenticated','public.team_fees','due_on','UPDATE')
  or not has_column_privilege('authenticated','public.team_cash_entries','kind','UPDATE')
  or not has_column_privilege('authenticated','public.team_cash_entries','amount_cents','UPDATE')
  or not has_column_privilege('authenticated','public.team_cash_entries','description','UPDATE')
  or not has_column_privilege('authenticated','public.team_fee_charges','status','UPDATE')
  or not has_column_privilege('authenticated','public.team_fee_charges','paid_on','UPDATE')
  or not has_column_privilege('authenticated','public.team_fee_charges','note','UPDATE')
  or not has_column_privilege('authenticated','public.team_fee_charges','updated_at','UPDATE') then
  raise exception 'TEST: Spaltenrechte fehlen';
 end if;
 if has_column_privilege('authenticated','public.team_fees','workspace_id','UPDATE')
  or has_column_privilege('authenticated','public.team_fees','team_id','UPDATE')
  or has_column_privilege('authenticated','public.team_fees','created_by','UPDATE')
  or has_column_privilege('authenticated','public.team_cash_entries','workspace_id','UPDATE')
  or has_column_privilege('authenticated','public.team_cash_entries','team_id','UPDATE')
  or has_column_privilege('authenticated','public.team_cash_entries','created_by','UPDATE')
  or has_column_privilege('authenticated','public.team_fee_charges','fee_id','UPDATE')
  or has_column_privilege('authenticated','public.team_fee_charges','user_id','UPDATE') then
  raise exception 'TEST: unveraenderliche Spalten aenderbar';
 end if;
 foreach t in array array['team_fees','team_fee_charges','team_cash_entries','team_treasurers'] loop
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
end $$;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('92000000-0000-4000-8000-000000000001','admin@example.invalid',now(),'{}'),
('92000000-0000-4000-8000-000000000002','coach@example.invalid',now(),'{}'),
('92000000-0000-4000-8000-000000000003','treasurer@example.invalid',now(),'{}'),
('92000000-0000-4000-8000-000000000004','player@example.invalid',now(),'{}'),
('92000000-0000-4000-8000-000000000005','outsider@example.invalid',now(),'{}'),
('92000000-0000-4000-8000-000000000006','player2@example.invalid',now(),'{}');

-- Verein 1: Admin legt Mannschaft an und laedt Coach, Kassenwart und Spieler ein.
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.club',public.create_workspace('Kasse Test')::text,true);
do $$ declare m1 uuid; begin
 insert into public.teams(workspace_id,name,created_by)
  values(current_setting('test.club')::uuid,'Kasse U15','92000000-0000-4000-8000-000000000001') returning id into m1;
 perform set_config('test.team_m1',m1::text,true);
end $$;
select set_config('test.inv_coach',public.create_club_invitation(current_setting('test.club')::uuid,'coach@example.invalid','trainer',null)->>'token',true);
select set_config('test.inv_treasurer',public.create_club_invitation(current_setting('test.club')::uuid,'treasurer@example.invalid','player',current_setting('test.team_m1')::uuid)->>'token',true);
select set_config('test.inv_player',public.create_club_invitation(current_setting('test.club')::uuid,'player@example.invalid','player',current_setting('test.team_m1')::uuid)->>'token',true);
select set_config('test.inv_player2',public.create_club_invitation(current_setting('test.club')::uuid,'player2@example.invalid','player',current_setting('test.team_m1')::uuid)->>'token',true);

select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_coach'));
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_treasurer'));
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_player'));
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
select public.accept_club_invitation(current_setting('test.inv_player2'));

-- Admin ordnet Coach B als Trainer der Mannschaft M1 zu.
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
insert into public.team_members(team_id,user_id,role) values
 (current_setting('test.team_m1')::uuid,'92000000-0000-4000-8000-000000000002','coach');

-- Verein 2 mit eigener Mannschaft.
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
select set_config('test.club2',public.create_workspace('Fremdverein')::text,true);
do $$ declare t uuid; begin
 insert into public.teams(workspace_id,name,created_by)
  values(current_setting('test.club2')::uuid,'Fremd-U15','92000000-0000-4000-8000-000000000005') returning id into t;
 perform set_config('test.team2',t::text,true);
end $$;

-- 2. Kassenwarte: Einfuegen nur als Vereinsadmin, Mitglied muss im Verein sein.
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ declare n int; begin
 insert into public.team_treasurers(team_id,user_id,created_by)
  values(current_setting('test.team_m1')::uuid,'92000000-0000-4000-8000-000000000003',auth.uid());
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Admin konnte Kassenwart nicht einfuegen (%)',n;end if;
 begin
  insert into public.team_treasurers(team_id,user_id,created_by)
   values(current_setting('test.team_m1')::uuid,'92000000-0000-4000-8000-000000000005',auth.uid());
  raise exception 'TEST: Kassenwart aus fremdem Verein akzeptiert';
 exception when sqlstate '42501' then null;end;
 insert into public.team_treasurers(team_id,user_id,created_by)
  values(current_setting('test.team_m1')::uuid,'92000000-0000-4000-8000-000000000004',auth.uid());
 delete from public.team_treasurers
  where team_id=current_setting('test.team_m1')::uuid and user_id='92000000-0000-4000-8000-000000000004';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Admin konnte Kassenwart nicht entfernen (%)',n;end if;
end $$;

-- Admin legt Beitrag per RPC an; alle Kaderspieler erhalten genau eine Charge.
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$ declare fid uuid; n int; r record; begin
 fid:=public.create_team_fee(current_setting('test.team_m1')::uuid,'Jahresbeitrag',5000,'2026/27','2027-01-31');
 perform set_config('test.fee1',fid::text,true);
 select title,amount_cents,season,due_on::text as due,workspace_id,created_by into r
  from public.team_fees where id=fid;
 if r.title<>'Jahresbeitrag' or r.amount_cents<>5000 or r.season<>'2026/27'
  or r.due<>'2027-01-31' or r.workspace_id<>current_setting('test.club')::uuid or r.created_by<>auth.uid() then
  raise exception 'TEST: Beitragsfelder beim Anlegen falsch';
 end if;
 select count(*) into n from public.team_fee_charges where fee_id=fid;
 if n<>3 then raise exception 'TEST: Charges beim Anlegen % (erwartet 3 Kaderspieler)',n;end if;
 select count(*) into n from public.team_fee_charges
  where fee_id=fid and status='open' and paid_on is null and note='';
 if n<>3 then raise exception 'TEST: Standardwerte der Charges falsch (%)',n;end if;
 select count(distinct user_id) into n from public.team_fee_charges where fee_id=fid;
 if n<>3 then raise exception 'TEST: Charges nicht je Person eindeutig (%)',n;end if;

 -- Zweiter Beitrag direkt als Admin: Insert-Policy und Spaltenrechte.
 insert into public.team_fees(workspace_id,team_id,title,amount_cents,season,due_on,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Manueller Beitrag',1500,'',null,auth.uid())
  returning id into fid;
 perform set_config('test.fee_manual',fid::text,true);
 update public.team_fees set title='Manueller Beitrag neu',season='2026/27',updated_at=now() where id=fid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Admin konnte Beitrag nicht aendern (%)',n;end if;
 begin update public.team_fees set workspace_id=current_setting('test.club2')::uuid where id=fid;
  raise exception 'TEST: workspace_id aenderbar';exception when sqlstate '42501' then null;end;
 begin update public.team_fees set created_by='92000000-0000-4000-8000-000000000002' where id=fid;
  raise exception 'TEST: created_by aenderbar';exception when sqlstate '42501' then null;end;

 -- Check-Constraints der Beitraege.
 begin insert into public.team_fees(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Null',0,auth.uid());
  raise exception 'TEST: Betrag 0 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_fees(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Negativ',-100,auth.uid());
  raise exception 'TEST: negativer Betrag akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_fees(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Zu hoch',100000001,auth.uid());
  raise exception 'TEST: Betrag ueber Grenze akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_fees(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'',100,auth.uid());
  raise exception 'TEST: leerer Titel akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_fees(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,repeat('t',121),100,auth.uid());
  raise exception 'TEST: Titel 121 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_fees(workspace_id,team_id,title,amount_cents,season,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Saison',100,repeat('s',21),auth.uid());
  raise exception 'TEST: Saison 21 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_fees(workspace_id,team_id,title,amount_cents,due_on,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Datum',100,'2027-02-30',auth.uid());
  raise exception 'TEST: ungueltiges Datum akzeptiert';exception when sqlstate '22008' then null;end;

 -- Ein-/Ausgabe als Admin anlegen.
 insert into public.team_cash_entries(workspace_id,team_id,kind,amount_cents,entry_date,description,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'income',2500,'2027-01-10','Spende',auth.uid())
  returning id into fid;
 perform set_config('test.entry1',fid::text,true);
 select kind,amount_cents,entry_date::text as day,description,workspace_id,created_by into r
  from public.team_cash_entries where id=fid;
 if r.kind<>'income' or r.amount_cents<>2500 or r.day<>'2027-01-10' or r.description<>'Spende'
  or r.workspace_id<>current_setting('test.club')::uuid or r.created_by<>auth.uid() then
  raise exception 'TEST: Eintragsfelder falsch';
 end if;
end $$;

-- 3. Trainer der Mannschaft: liest, schreibt und traegt Beitraege ein.
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare n int; fid uuid; begin
 select count(*) into n from public.team_fees where id=current_setting('test.fee1')::uuid;
 if n<>1 then raise exception 'TEST: Coach sah Beitrag nicht (%)',n;end if;
 select count(*) into n from public.team_fee_charges where fee_id=current_setting('test.fee1')::uuid;
 if n<>3 then raise exception 'TEST: Coach sah nicht alle Charges (%)',n;end if;
 select count(*) into n from public.team_cash_entries where id=current_setting('test.entry1')::uuid;
 if n<>1 then raise exception 'TEST: Coach sah Eintrag nicht (%)',n;end if;
 update public.team_fees set season='2026/27',updated_at=now() where id=current_setting('test.fee_manual')::uuid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Coach konnte Beitrag nicht aendern (%)',n;end if;
 select count(*) into n from public.team_treasurers
  where team_id=current_setting('test.team_m1')::uuid and user_id='92000000-0000-4000-8000-000000000003';
 if n<>1 then raise exception 'TEST: Coach sah Kassenwart nicht (%)',n;end if;
 begin insert into public.team_treasurers(team_id,user_id,created_by)
  values(current_setting('test.team_m1')::uuid,'92000000-0000-4000-8000-000000000004',auth.uid());
  raise exception 'TEST: Coach konnte Kassenwart einfuegen';
 exception when sqlstate '42501' then null;end;
 delete from public.team_treasurers
  where team_id=current_setting('test.team_m1')::uuid and user_id='92000000-0000-4000-8000-000000000003';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Coach konnte Kassenwart entfernen (%)',n;end if;
 select count(*) into n from public.team_treasurers
  where team_id=current_setting('test.team_m1')::uuid and user_id='92000000-0000-4000-8000-000000000003';
 if n<>1 then raise exception 'TEST: Kassenwart nach Coach-Loeschung weg';end if;
 fid:=public.create_team_fee(current_setting('test.team_m1')::uuid,'Trainerbeitrag',2000,null,null);
 perform set_config('test.fee_coach',fid::text,true);
 select count(*) into n from public.team_fee_charges where fee_id=fid;
 if n<>3 then raise exception 'TEST: Coach legte nicht je Kaderspieler eine Charge an (%)',n;end if;
end $$;

-- 4. Kassenwart (Vereinsrolle player): darf Beitraege, Zahlungen und Eintraege pflegen.
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare n int; fid uuid; r record; begin
 select count(*) into n from public.team_fees where id=current_setting('test.fee1')::uuid;
 if n<>1 then raise exception 'TEST: Kassenwart sah Beitrag nicht (%)',n;end if;
 select count(*) into n from public.team_fee_charges where fee_id=current_setting('test.fee1')::uuid;
 if n<>3 then raise exception 'TEST: Kassenwart sah nicht alle Charges (%)',n;end if;
 fid:=public.create_team_fee(current_setting('test.team_m1')::uuid,'Winterjacken',3000,'2026/27',null);
 perform set_config('test.fee_treasurer',fid::text,true);
 select count(*) into n from public.team_fee_charges where fee_id=fid;
 if n<>3 then raise exception 'TEST: Kassenwart legte nicht je Kaderspieler eine Charge an (%)',n;end if;
 if (select created_by from public.team_fees where id=fid)<>'92000000-0000-4000-8000-000000000003' then
  raise exception 'TEST: created_by des Kassenwartsbeitrags falsch';
 end if;
 update public.team_fee_charges set status='paid',paid_on='2027-01-15',note='Bar bezahlt',updated_at=now()
  where fee_id=current_setting('test.fee1')::uuid and user_id='92000000-0000-4000-8000-000000000004';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Kassenwart konnte Zahlung nicht buchen (%)',n;end if;
 select status,paid_on::text as day,note into r from public.team_fee_charges
  where fee_id=current_setting('test.fee1')::uuid and user_id='92000000-0000-4000-8000-000000000004';
 if r.status<>'paid' or r.day<>'2027-01-15' or r.note<>'Bar bezahlt' then
  raise exception 'TEST: Zahlung nicht gespeichert';
 end if;
 begin update public.team_fee_charges set user_id='92000000-0000-4000-8000-000000000006'
  where fee_id=current_setting('test.fee1')::uuid and user_id='92000000-0000-4000-8000-000000000004';
  raise exception 'TEST: user_id der Charge aenderbar';exception when sqlstate '42501' then null;end;
 update public.team_cash_entries set description='Spende neu',updated_at=now() where id=current_setting('test.entry1')::uuid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Kassenwart konnte Eintrag nicht aendern (%)',n;end if;
 begin insert into public.team_treasurers(team_id,user_id,created_by)
  values(current_setting('test.team_m1')::uuid,'92000000-0000-4000-8000-000000000004',auth.uid());
  raise exception 'TEST: Kassenwart konnte Kassenwart einfuegen';
 exception when sqlstate '42501' then null;end;
 delete from public.team_treasurers
  where team_id=current_setting('test.team_m1')::uuid and user_id='92000000-0000-4000-8000-000000000003';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Kassenwart konnte sich selbst entfernen (%)',n;end if;
end $$;

-- 5. Spieler: sieht keine Beitraege, nur die eigene Charge, darf nichts schreiben.
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
do $$ declare n int; r record; begin
 select count(*) into n from public.team_fees;
 if n<>0 then raise exception 'TEST: Spieler sah Beitraege (%)',n;end if;
 select count(*) into n from public.team_fee_charges where fee_id=current_setting('test.fee1')::uuid;
 if n<>1 then raise exception 'TEST: Spieler sah fremde Charges (% von 3)',n;end if;
 select count(*) into n from public.team_fee_charges where user_id<>'92000000-0000-4000-8000-000000000004';
 if n<>0 then raise exception 'TEST: Spieler sah fremde Charge-Zeilen (%)',n;end if;
 update public.team_fee_charges set status='open',paid_on=null,updated_at=now()
  where fee_id=current_setting('test.fee1')::uuid and user_id='92000000-0000-4000-8000-000000000004';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Spieler konnte eigene Charge aendern (%)',n;end if;
 if (select status from public.team_fee_charges where fee_id=current_setting('test.fee1')::uuid
     and user_id='92000000-0000-4000-8000-000000000004')<>'paid' then
  raise exception 'TEST: Status der Charge durch Spieler veraendert';
 end if;
 begin insert into public.team_fees(workspace_id,team_id,title,amount_cents,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'Fremd',100,auth.uid());
  raise exception 'TEST: Spieler konnte Beitrag anlegen';exception when sqlstate '42501' then null;end;
 delete from public.team_fees where id=current_setting('test.fee1')::uuid;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Spieler konnte Beitrag loeschen (%)',n;end if;
 select count(*) into n from public.team_cash_entries;
 if n<>0 then raise exception 'TEST: Spieler sah Eintraege (%)',n;end if;
 begin insert into public.team_cash_entries(workspace_id,team_id,kind,amount_cents,entry_date,description,created_by)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'income',100,'2027-01-10','Fremd',auth.uid());
  raise exception 'TEST: Spieler konnte Eintrag anlegen';exception when sqlstate '42501' then null;end;
 select count(*) into n from public.team_treasurers;
 if n<>0 then raise exception 'TEST: Spieler sah Kassenwarte (%)',n;end if;
 -- my_cash_charges: nur eigene Zeilen, sortiert nach Faelligkeit.
 select count(*) into n from public.my_cash_charges(current_setting('test.club')::uuid);
 if n<>3 then raise exception 'TEST: my_cash_charges Spieler % (erwartet 3)',n;end if;
 select count(*) into n from public.my_cash_charges(current_setting('test.club')::uuid) m
  where m.title='Manueller Beitrag neu';
 if n<>0 then raise exception 'TEST: my_cash_charges zeigte fremde Charge';end if;
 select fee_id,title,team_name,season,amount_cents,due_on::text as due,status,paid_on::text as paid into r
  from public.my_cash_charges(current_setting('test.club')::uuid) limit 1;
 if r.fee_id<>current_setting('test.fee1')::uuid or r.title<>'Jahresbeitrag' or r.team_name<>'Kasse U15'
  or r.season<>'2026/27' or r.amount_cents<>5000 or r.due<>'2027-01-31' or r.status<>'paid' or r.paid<>'2027-01-15' then
  raise exception 'TEST: my_cash_charges Zeile oder Sortierung falsch';
 end if;
 select count(*) into n from public.my_cash_charges(current_setting('test.club2')::uuid);
 if n<>0 then raise exception 'TEST: my_cash_charges fremder Verein %',n;end if;
end $$;

-- Zweiter Spieler erhaelt eine Charge nur fuer den manuellen Beitrag; seine
-- Sicht enthaelt sie, die des ersten Spielers nicht.
reset role;
insert into public.team_fee_charges(fee_id,user_id)
 values(current_setting('test.fee_manual')::uuid,'92000000-0000-4000-8000-000000000006');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
do $$ declare n int; begin
 select count(*) into n from public.my_cash_charges(current_setting('test.club')::uuid);
 if n<>4 then raise exception 'TEST: my_cash_charges zweiter Spieler % (erwartet 4)',n;end if;
 select count(*) into n from public.my_cash_charges(current_setting('test.club')::uuid) m
  where m.title='Manueller Beitrag neu' and m.status='open';
 if n<>1 then raise exception 'TEST: zweiter Spieler sah seine manuelle Charge nicht';end if;
 select count(*) into n from public.team_fee_charges where fee_id=current_setting('test.fee1')::uuid;
 if n<>1 then raise exception 'TEST: zweiter Spieler sah fremde Charges (% von 3)',n;end if;
end $$;

-- 6. Fremder Verein: sieht nichts und darf die fremde Mannschaft nicht pflegen.
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
do $$ declare n int; fid uuid; begin
 select count(*) into n from public.team_fees where workspace_id=current_setting('test.club')::uuid;
 if n<>0 then raise exception 'TEST: fremder Verein sah Beitraege (%)',n;end if;
 select count(*) into n from public.team_fee_charges;
 if n<>0 then raise exception 'TEST: fremder Verein sah Charges (%)',n;end if;
 select count(*) into n from public.team_cash_entries;
 if n<>0 then raise exception 'TEST: fremder Verein sah Eintraege (%)',n;end if;
 select count(*) into n from public.team_treasurers;
 if n<>0 then raise exception 'TEST: fremder Verein sah Kassenwarte (%)',n;end if;
 select count(*) into n from public.my_cash_charges(current_setting('test.club')::uuid);
 if n<>0 then raise exception 'TEST: fremder Verein sah my_cash_charges (%)',n;end if;
 begin
  perform public.create_team_fee(current_setting('test.team_m1')::uuid,'Fremd',100,null,null);
  raise exception 'TEST: fremder Verein legte Beitrag an';
 exception when sqlstate 'P0001' then
  if sqlerrm<>'Keine Berechtigung für diese Mannschaft.' then raise; end if;
 end;
 fid:=public.create_team_fee(current_setting('test.team2')::uuid,'Eigener Beitrag',1000,null,null);
 perform set_config('test.fee_foreign',fid::text,true);
 select count(*) into n from public.team_fees where workspace_id=current_setting('test.club2')::uuid;
 if n<>1 then raise exception 'TEST: eigener Beitrag nicht sichtbar (%)',n;end if;
 select count(*) into n from public.team_fee_charges;
 if n<>0 then raise exception 'TEST: Charge ohne Kaderspieler angelegt (%)',n;end if;
end $$;

-- 7. Anlage als Spieler wird mit fester Meldung abgelehnt.
select set_config('request.jwt.claims','{"sub":"92000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
do $$ begin
 begin
  perform public.create_team_fee(current_setting('test.team_m1')::uuid,'Verboten',100,null,null);
  raise exception 'TEST: Spieler legte Beitrag per RPC an';
 exception when sqlstate 'P0001' then
  if sqlerrm<>'Keine Berechtigung für diese Mannschaft.' then raise; end if;
 end;
end $$;

-- 8. Status und Eindeutigkeit der Charges sowie Grenzen der Eintraege (als Eigentuemer).
reset role;
do $$ declare n int; begin
 begin insert into public.team_fee_charges(fee_id,user_id,status)
  values(current_setting('test.fee1')::uuid,'92000000-0000-4000-8000-000000000001','bogus');
  raise exception 'TEST: Status bogus akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_fee_charges(fee_id,user_id)
  values(current_setting('test.fee1')::uuid,'92000000-0000-4000-8000-000000000004');
  raise exception 'TEST: doppelte Charge akzeptiert';exception when sqlstate '23505' then null;end;
 begin insert into public.team_cash_entries(workspace_id,team_id,kind,amount_cents,entry_date,description)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'other',100,'2027-01-10','Test');
  raise exception 'TEST: Art other akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_cash_entries(workspace_id,team_id,kind,amount_cents,entry_date,description)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'income',0,'2027-01-10','Test');
  raise exception 'TEST: Eintrag 0 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_cash_entries(workspace_id,team_id,kind,amount_cents,entry_date,description)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'expense',-50,'2027-01-10','Test');
  raise exception 'TEST: negativer Eintrag akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_cash_entries(workspace_id,team_id,kind,amount_cents,entry_date,description)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'expense',100,'2027-01-10','');
  raise exception 'TEST: leere Beschreibung akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_cash_entries(workspace_id,team_id,kind,amount_cents,entry_date,description)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'expense',100,'2027-01-10',repeat('b',201));
  raise exception 'TEST: Beschreibung 201 akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.team_cash_entries(workspace_id,team_id,kind,amount_cents,entry_date,description)
  values(current_setting('test.club')::uuid,current_setting('test.team_m1')::uuid,'expense',100,'2027-02-30','Datum');
  raise exception 'TEST: ungueltiges Eintragsdatum akzeptiert';exception when sqlstate '22008' then null;end;

 -- Kontoloeschung: Chargen und Kassenwart kaskadieren, Autor wird entkoppelt.
 delete from auth.users where id='92000000-0000-4000-8000-000000000003';
 select count(*) into n from public.team_fee_charges where user_id='92000000-0000-4000-8000-000000000003';
 if n<>0 then raise exception 'TEST: Charges nach Kontoloeschung uebrig (%)',n;end if;
 select count(*) into n from public.team_treasurers where user_id='92000000-0000-4000-8000-000000000003';
 if n<>0 then raise exception 'TEST: Kassenwart nach Kontoloeschung uebrig (%)',n;end if;
 select count(*) into n from public.team_fees where id=current_setting('test.fee_treasurer')::uuid and created_by is null;
 if n<>1 then raise exception 'TEST: created_by des Beitrags nicht entkoppelt';end if;

 -- Mannschaftsloeschung entfernt Beitraege, Chargen und Eintraege.
 delete from public.teams where id=current_setting('test.team_m1')::uuid;
 select count(*) into n from public.team_fees where team_id=current_setting('test.team_m1')::uuid;
 if n<>0 then raise exception 'TEST: Beitraege nach Mannschaftsloeschung uebrig (%)',n;end if;
 select count(*) into n from public.team_cash_entries where team_id=current_setting('test.team_m1')::uuid;
 if n<>0 then raise exception 'TEST: Eintraege nach Mannschaftsloeschung uebrig (%)',n;end if;
 select count(*) into n from public.team_fee_charges c
  join public.team_fees f on f.id=c.fee_id where f.id=current_setting('test.fee1')::uuid;
 if n<>0 then raise exception 'TEST: Charges nach Mannschaftsloeschung uebrig (%)',n;end if;
 select count(*) into n from public.team_treasurers where team_id=current_setting('test.team_m1')::uuid;
 if n<>0 then raise exception 'TEST: Kassenwarte nach Mannschaftsloeschung uebrig (%)',n;end if;
end $$;

rollback;
select 'Mannschaftskasse: columns, RLS, grants, roles, RPC, constraints and cascades passed; transaction rolled back' as result;
