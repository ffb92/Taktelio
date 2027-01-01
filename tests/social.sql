begin;
-- Social Media: Logos und Hintergruende. Vereinslogo (kind='club', genau eine
-- Zeile je Verein), Gegnerlogos je normalisiertem Schluessel, Hintergruende je
-- Mannschaft und Stimmung. Gelesen wird nur von Inhaber, Admin und Trainer des
-- Vereins; geschrieben ausschliesslich ueber den Worker mit service_role.

-- 1. Struktur: genaue Spalten, RLS aktiv, Policy und Tabellenrechte.
do $$ declare cols text; n int; t text; p text; begin
 if to_regclass('public.social_logos') is null then
  raise exception 'TEST: relation public.social_logos does not exist';
 end if;
 if to_regclass('public.social_backgrounds') is null then
  raise exception 'TEST: relation public.social_backgrounds does not exist';
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='social_logos';
 if cols<>'created_at,created_by,id,kind,opponent_key,opponent_name,storage_path,updated_at,workspace_id' then
  raise exception 'TEST: unerwartete Spalten social_logos %',cols;
 end if;
 select string_agg(column_name,',' order by column_name) into cols
  from information_schema.columns where table_schema='public' and table_name='social_backgrounds';
 if cols<>'created_at,created_by,id,mood,prompt,storage_path,team_id,updated_at,workspace_id' then
  raise exception 'TEST: unerwartete Spalten social_backgrounds %',cols;
 end if;

 select count(*) into n from pg_tables where schemaname='public'
  and tablename in('social_logos','social_backgrounds') and rowsecurity;
 if n<>2 then raise exception 'TEST: RLS nicht auf beiden Tabellen aktiv (%)',n;end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='social_logos';
 if n<>1 then raise exception 'TEST: Policies social_logos %',n;end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='social_backgrounds';
 if n<>1 then raise exception 'TEST: Policies social_backgrounds %',n;end if;
 select count(*) into n from pg_policies where schemaname='public'
  and tablename in('social_logos','social_backgrounds') and cmd='SELECT' and 'authenticated'=any(roles);
 if n<>2 then raise exception 'TEST: Lesepolicy fuer authenticated fehlt (%)',n;end if;

 -- Tabellenrechte: Standardrechte entzogen, authenticated nur SELECT.
 foreach t in array array['social_logos','social_backgrounds'] loop
  if not has_table_privilege('authenticated','public.'||t,'SELECT') then
   raise exception 'TEST: authenticated hat kein SELECT auf %',t;
  end if;
  foreach p in array array['INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES'] loop
   if has_table_privilege('authenticated','public.'||t,p) then
    raise exception 'TEST: authenticated hat % auf %',p,t;
   end if;
   if has_table_privilege('anon','public.'||t,p) then
    raise exception 'TEST: anon hat % auf %',p,t;
   end if;
  end loop;
  if has_table_privilege('anon','public.'||t,'SELECT') then
   raise exception 'TEST: anon hat SELECT auf %',t;
  end if;
  foreach p in array array['SELECT','INSERT','UPDATE','DELETE'] loop
   if not has_table_privilege('service_role','public.'||t,p) then
    raise exception 'TEST: service_role hat kein % auf %',p,t;
   end if;
  end loop;
 end loop;
end $$;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('94000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{}'),
('94000000-0000-4000-8000-000000000002','admin@example.invalid',now(),'{}'),
('94000000-0000-4000-8000-000000000003','trainer@example.invalid',now(),'{}'),
('94000000-0000-4000-8000-000000000004','player@example.invalid',now(),'{}'),
('94000000-0000-4000-8000-000000000005','outsider@example.invalid',now(),'{}'),
('94000000-0000-4000-8000-000000000006','creator@example.invalid',now(),'{}');

-- Verein 1: Inhaber legt ihn an; Admin, Trainer und Spieler werden Mitglieder.
select set_config('request.jwt.claims','{"sub":"94000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.club',public.create_workspace('Social Test')::text,true);
reset role;

insert into public.memberships(workspace_id,user_id,role) values
(current_setting('test.club')::uuid,'94000000-0000-4000-8000-000000000002','admin'),
(current_setting('test.club')::uuid,'94000000-0000-4000-8000-000000000003','trainer'),
(current_setting('test.club')::uuid,'94000000-0000-4000-8000-000000000004','player');

insert into public.teams(id,workspace_id,name,created_by) values
('95000000-0000-4000-8000-000000000001',current_setting('test.club')::uuid,'Social U15','94000000-0000-4000-8000-000000000001');

-- Verein 2 (fremd) mit eigener Mannschaft.
select set_config('request.jwt.claims','{"sub":"94000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.club2',public.create_workspace('Fremdverein Social')::text,true);
reset role;
insert into public.teams(id,workspace_id,name,created_by) values
('95000000-0000-4000-8000-000000000002',current_setting('test.club2')::uuid,'Fremd Social U15','94000000-0000-4000-8000-000000000005');

-- 2. Checks und Unique-Indizes.
do $$ declare n int; lid uuid; bid uuid; begin
 -- kind und mood sind Pflicht.
 begin insert into public.social_logos(workspace_id,kind,storage_path)
  values(current_setting('test.club')::uuid,null,'x');
  raise exception 'TEST: kind null akzeptiert';exception when sqlstate '23502' then null;end;
 begin insert into public.social_backgrounds(workspace_id,team_id,mood,storage_path)
  values(current_setting('test.club')::uuid,'95000000-0000-4000-8000-000000000001',null,'x');
  raise exception 'TEST: mood null akzeptiert';exception when sqlstate '23502' then null;end;

 -- kind/mood nur aus der Liste.
 begin insert into public.social_logos(workspace_id,kind,storage_path)
  values(current_setting('test.club')::uuid,'sponsor','x');
  raise exception 'TEST: kind sponsor akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.social_backgrounds(workspace_id,team_id,mood,storage_path)
  values(current_setting('test.club')::uuid,'95000000-0000-4000-8000-000000000001','neon','x');
  raise exception 'TEST: mood neon akzeptiert';exception when sqlstate '23514' then null;end;

 -- check: club nur mit leerem Schluessel und Namen, opponent nur mit Schluessel 1..80 und Namen 2..80.
 begin insert into public.social_logos(workspace_id,kind,opponent_key,opponent_name,storage_path)
  values(current_setting('test.club')::uuid,'club','sv-gast','SV Gast','x');
  raise exception 'TEST: club mit opponent_key akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.social_logos(workspace_id,kind,opponent_key,opponent_name,storage_path)
  values(current_setting('test.club')::uuid,'club','','SV Gast','x');
  raise exception 'TEST: club mit opponent_name akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.social_logos(workspace_id,kind,opponent_key,opponent_name,storage_path)
  values(current_setting('test.club')::uuid,'club','','','x') returning id into lid;
  perform set_config('test.logo_club',lid::text,true);
 end;
 begin insert into public.social_logos(workspace_id,kind,opponent_key,opponent_name,storage_path)
  values(current_setting('test.club')::uuid,'opponent','','SV Gast','x');
  raise exception 'TEST: opponent mit leerem opponent_key akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.social_logos(workspace_id,kind,opponent_key,opponent_name,storage_path)
  values(current_setting('test.club')::uuid,'opponent','sv-gast','S','x');
  raise exception 'TEST: Gegnername 1 Zeichen akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.social_logos(workspace_id,kind,opponent_key,opponent_name,storage_path)
  values(current_setting('test.club')::uuid,'opponent',repeat('k',81),'SV Gast','x');
  raise exception 'TEST: opponent_key 81 Zeichen akzeptiert';exception when sqlstate '23514' then null;end;
 begin insert into public.social_logos(workspace_id,kind,opponent_key,opponent_name,storage_path)
  values(current_setting('test.club')::uuid,'opponent','sv-gast',repeat('a',81),'x');
  raise exception 'TEST: Gegnername 81 Zeichen akzeptiert';exception when sqlstate '23514' then null;end;

 -- Grenzwerte 2/80 Zeichen ok (danach wieder entfernt).
 insert into public.social_logos(workspace_id,kind,opponent_key,opponent_name,storage_path)
  values(current_setting('test.club')::uuid,'opponent','grenze-zwei','ab','x');
 insert into public.social_logos(workspace_id,kind,opponent_key,opponent_name,storage_path)
  values(current_setting('test.club')::uuid,'opponent','grenze-achtzig',repeat('a',80),'x');
 delete from public.social_logos where workspace_id=current_setting('test.club')::uuid
  and opponent_key in('grenze-zwei','grenze-achtzig');

 -- Unique: zweite club-Zeile scheitert, zweiter gleicher Schluessel scheitert.
 begin insert into public.social_logos(workspace_id,kind,storage_path)
  values(current_setting('test.club')::uuid,'club','x');
  raise exception 'TEST: zweite club-Zeile akzeptiert';exception when sqlstate '23505' then null;end;
 insert into public.social_logos(workspace_id,kind,opponent_key,opponent_name,storage_path,created_by)
  values(current_setting('test.club')::uuid,'opponent','sv-gast','SV Gast','ws/logo/sv-gast.webp','94000000-0000-4000-8000-000000000002')
  returning id into lid;
 perform set_config('test.logo_opponent',lid::text,true);
 begin insert into public.social_logos(workspace_id,kind,opponent_key,opponent_name,storage_path)
  values(current_setting('test.club')::uuid,'opponent','sv-gast','SV Gast anders','x');
  raise exception 'TEST: zweiter gleicher opponent_key akzeptiert';exception when sqlstate '23505' then null;end;
 -- Anderer Schluessel ok; Zeile gehoert dem spaeter geloeschten Konto 006.
 insert into public.social_logos(workspace_id,kind,opponent_key,opponent_name,storage_path,created_by)
  values(current_setting('test.club')::uuid,'opponent','fc-zwei','FC Zwei','ws/logo/fc-zwei.webp','94000000-0000-4000-8000-000000000006')
  returning id into lid;
 perform set_config('test.logo_creator',lid::text,true);
 -- Gleicher Schluessel in einem anderen Verein ok (eigener Verein 2).
 insert into public.social_logos(workspace_id,kind,storage_path,created_by)
  values(current_setting('test.club2')::uuid,'club','ws2/logo/club.png','94000000-0000-4000-8000-000000000005');
 insert into public.social_logos(workspace_id,kind,opponent_key,opponent_name,storage_path,created_by)
  values(current_setting('test.club2')::uuid,'opponent','sv-gast','SV Gast','ws2/logo/sv-gast.webp','94000000-0000-4000-8000-000000000005');

 -- Hintergruende: unique(team_id, mood).
 insert into public.social_backgrounds(workspace_id,team_id,mood,prompt,storage_path,created_by)
  values(current_setting('test.club')::uuid,'95000000-0000-4000-8000-000000000001','flutlicht','Flutlicht','ws/bg/flutlicht.webp','94000000-0000-4000-8000-000000000001')
  returning id into bid;
 perform set_config('test.bg_flutlicht',bid::text,true);
 begin insert into public.social_backgrounds(workspace_id,team_id,mood,storage_path)
  values(current_setting('test.club')::uuid,'95000000-0000-4000-8000-000000000001','flutlicht','x');
  raise exception 'TEST: gleiche team_id,mood zweimal akzeptiert';exception when sqlstate '23505' then null;end;
 insert into public.social_backgrounds(workspace_id,team_id,mood,prompt,storage_path,created_by)
  values(current_setting('test.club')::uuid,'95000000-0000-4000-8000-000000000001','spieltag','','ws/bg/spieltag.webp','94000000-0000-4000-8000-000000000003');
 -- prompt-Standard bleibt leer.
 if (select prompt from public.social_backgrounds where team_id='95000000-0000-4000-8000-000000000001' and mood='spieltag')<>'' then
  raise exception 'TEST: prompt-Standard nicht leer';
 end if;
 -- Fremde Mannschaft aus Verein 2 mit gleicher Stimmung ok; FK verhindert falschen Verein.
 insert into public.social_backgrounds(workspace_id,team_id,mood,storage_path,created_by)
  values(current_setting('test.club2')::uuid,'95000000-0000-4000-8000-000000000002','flutlicht','ws2/bg/flutlicht.webp','94000000-0000-4000-8000-000000000005');
 begin insert into public.social_backgrounds(workspace_id,team_id,mood,storage_path)
  values(current_setting('test.club')::uuid,'95000000-0000-4000-8000-000000000002','grafik','x');
  raise exception 'TEST: Hintergrund mit fremder Mannschaft im falschen Verein akzeptiert';exception when sqlstate '23503' then null;end;

end $$;

-- 3. RLS: Inhaber, Admin und Trainer lesen die Zeilen ihres Vereins.
select set_config('request.jwt.claims','{"sub":"94000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
do $$ declare n int; begin
 select count(*) into n from public.social_logos where workspace_id=current_setting('test.club')::uuid;
 if n<>3 then raise exception 'TEST: Inhaber sah Logos % (erwartet 3)',n;end if;
 select count(*) into n from public.social_backgrounds where workspace_id=current_setting('test.club')::uuid;
 if n<>2 then raise exception 'TEST: Inhaber sah Hintergruende % (erwartet 2)',n;end if;
 -- Kein Schreibrecht: Grant fehlt, Insert scheitert an fehlender Berechtigung.
 begin insert into public.social_logos(workspace_id,kind,storage_path)
  values(current_setting('test.club')::uuid,'club','x');
  raise exception 'TEST: Inhaber konnte Logo direkt anlegen';exception when sqlstate '42501' then null;end;
 begin update public.social_logos set storage_path='x' where workspace_id=current_setting('test.club')::uuid;
  raise exception 'TEST: Inhaber konnte Logo direkt aendern';exception when sqlstate '42501' then null;end;
 begin delete from public.social_logos where workspace_id=current_setting('test.club')::uuid;
  raise exception 'TEST: Inhaber konnte Logo direkt loeschen';exception when sqlstate '42501' then null;end;
end $$;
reset role;

select set_config('request.jwt.claims','{"sub":"94000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ declare n int; begin
 select count(*) into n from public.social_logos where workspace_id=current_setting('test.club')::uuid;
 if n<>3 then raise exception 'TEST: Admin sah Logos % (erwartet 3)',n;end if;
 select count(*) into n from public.social_backgrounds where workspace_id=current_setting('test.club')::uuid;
 if n<>2 then raise exception 'TEST: Admin sah Hintergruende % (erwartet 2)',n;end if;
end $$;
reset role;

select set_config('request.jwt.claims','{"sub":"94000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
set local role authenticated;
do $$ declare n int; begin
 select count(*) into n from public.social_logos where workspace_id=current_setting('test.club')::uuid;
 if n<>3 then raise exception 'TEST: Trainer sah Logos % (erwartet 3)',n;end if;
 select count(*) into n from public.social_backgrounds where workspace_id=current_setting('test.club')::uuid;
 if n<>2 then raise exception 'TEST: Trainer sah Hintergruende % (erwartet 2)',n;end if;
end $$;
reset role;

-- 4. Spieler liest 0, fremder Verein liest 0 aus Verein 1.
select set_config('request.jwt.claims','{"sub":"94000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
set local role authenticated;
do $$ declare n int; begin
 select count(*) into n from public.social_logos;
 if n<>0 then raise exception 'TEST: Spieler sah Logos %',n;end if;
 select count(*) into n from public.social_backgrounds;
 if n<>0 then raise exception 'TEST: Spieler sah Hintergruende %',n;end if;
end $$;
reset role;

select set_config('request.jwt.claims','{"sub":"94000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
set local role authenticated;
do $$ declare n int; begin
 select count(*) into n from public.social_logos where workspace_id=current_setting('test.club')::uuid;
 if n<>0 then raise exception 'TEST: fremder Verein sah Logos %',n;end if;
 select count(*) into n from public.social_backgrounds where workspace_id=current_setting('test.club')::uuid;
 if n<>0 then raise exception 'TEST: fremder Verein sah Hintergruende %',n;end if;
 -- Eigene Zeilen in Verein 2 bleiben sichtbar.
 select count(*) into n from public.social_logos where workspace_id=current_setting('test.club2')::uuid;
 if n<>2 then raise exception 'TEST: fremder Verein sah eigene Logos nicht (%)',n;end if;
 select count(*) into n from public.social_backgrounds where workspace_id=current_setting('test.club2')::uuid;
 if n<>1 then raise exception 'TEST: fremder Verein sah eigenen Hintergrund nicht (%)',n;end if;
end $$;
reset role;

-- 5. Kaskaden: Kontoloeschung entkoppelt created_by, Team- und Vereinsloeschung
-- entfernen die Zeilen.
do $$ declare n int; begin
 delete from auth.users where id='94000000-0000-4000-8000-000000000006';
 select count(*) into n from public.social_logos
  where id=current_setting('test.logo_creator')::uuid and created_by is null and opponent_key='fc-zwei';
 if n<>1 then raise exception 'TEST: created_by des Logos nach Kontoloeschung nicht entkoppelt';end if;
 select count(*) into n from public.social_logos where workspace_id=current_setting('test.club')::uuid;
 if n<>3 then raise exception 'TEST: Logo nach Kontoloeschung veraendert (%)',n;end if;

 -- Mannschaft loeschen entfernt nur ihre Hintergruende, nicht die Logos.
 delete from public.teams where id='95000000-0000-4000-8000-000000000001';
 select count(*) into n from public.social_backgrounds where team_id='95000000-0000-4000-8000-000000000001';
 if n<>0 then raise exception 'TEST: Hintergrund nach Mannschaftsloeschung uebrig (%)',n;end if;
 select count(*) into n from public.social_logos where workspace_id=current_setting('test.club')::uuid;
 if n<>3 then raise exception 'TEST: Logo nach Mannschaftsloeschung entfernt (%)',n;end if;

 -- Verein 1 loeschen entfernt Logos und (ueber die Mannschaft) Hintergruende.
 delete from public.workspaces where id=current_setting('test.club')::uuid;
 select count(*) into n from public.social_logos where workspace_id=current_setting('test.club')::uuid;
 if n<>0 then raise exception 'TEST: Logos nach Vereinsloeschung uebrig (%)',n;end if;
 select count(*) into n from public.social_backgrounds where workspace_id=current_setting('test.club')::uuid;
 if n<>0 then raise exception 'TEST: Hintergruende nach Vereinsloeschung uebrig (%)',n;end if;

 -- Verein 2 loeschen entfernt dessen Logo und Hintergrund.
 delete from public.workspaces where id=current_setting('test.club2')::uuid;
 select count(*) into n from public.social_logos where workspace_id=current_setting('test.club2')::uuid;
 if n<>0 then raise exception 'TEST: Logos Verein 2 nach Vereinsloeschung uebrig (%)',n;end if;
 select count(*) into n from public.social_backgrounds where workspace_id=current_setting('test.club2')::uuid;
 if n<>0 then raise exception 'TEST: Hintergrund Verein 2 nach Vereinsloeschung uebrig (%)',n;end if;
end $$;

rollback;
select 'Social Media: columns, RLS, grants, checks, unique indexes and cascades passed; transaction rolled back' as result;
