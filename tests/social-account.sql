begin;
-- Kontolöschung und Datenexport kennen zusätzlich die Social-Media-Tabellen.
-- * Export: socialLogos mit kind, opponentName, updatedAt der selbst angelegten
--   Logo-Zeilen (inklusive Vereinslogo), socialBackgrounds mit teamName, mood,
--   updatedAt der selbst angelegten Hintergründe; fremde Zeilen und fremde
--   Vereine fehlen.
-- * Purge: setzt created_by in beiden Tabellen auf null und zählt
--   social_logos_creator sowie social_backgrounds_creator; die Zeilen bleiben
--   stehen.
-- * Rechte: Purge nur service_role, Export nur authenticated mit Sitzung.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('96000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{"taktelio_profile":{"firstName":"Olaf","lastName":"Owner"}}'),
('96000000-0000-4000-8000-000000000002','target@example.invalid',now(),'{"taktelio_profile":{"firstName":"Tina","lastName":"Target"}}'),
('96000000-0000-4000-8000-000000000003','player@example.invalid',now(),'{}');

-- Inhaber legt den Verein an (macht ihn zum Inhaber).
select set_config('request.jwt.claims','{"sub":"96000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.wid',public.create_workspace('Socialverein')::text,true);
reset role;

insert into public.memberships(workspace_id,user_id,role) values
(current_setting('test.wid')::uuid,'96000000-0000-4000-8000-000000000002','trainer'),
(current_setting('test.wid')::uuid,'96000000-0000-4000-8000-000000000003','player');

insert into public.teams(id,workspace_id,name,created_by) values
('96000001-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'Social Purge','96000000-0000-4000-8000-000000000002');

insert into public.team_members(team_id,user_id,role) values
('96000001-0000-4000-8000-000000000001','96000000-0000-4000-8000-000000000002','coach'),
('96000001-0000-4000-8000-000000000001','96000000-0000-4000-8000-000000000003','player');

-- Logos: Vereinslogo und ein Gegnerlogo der Zielperson, ein Gegnerlogo des
-- Inhabers.
insert into public.social_logos(id,workspace_id,kind,opponent_key,opponent_name,storage_path,created_by,created_at,updated_at) values
('96000002-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'club','','','ws/logo/club.webp','96000000-0000-4000-8000-000000000002','2027-01-02T10:00:00Z','2027-01-02T10:00:00Z'),
('96000002-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'opponent','sv-gast','SV Gast','ws/logo/sv-gast.webp','96000000-0000-4000-8000-000000000002','2027-01-02T11:00:00Z','2027-01-02T11:30:00Z'),
('96000002-0000-4000-8000-000000000003',current_setting('test.wid')::uuid,'opponent','fc-owner','FC Owner','ws/logo/fc-owner.webp','96000000-0000-4000-8000-000000000001','2027-01-02T12:00:00Z','2027-01-02T12:00:00Z');

-- Hintergruende: Flutlicht der Zielperson, Spieltag des Inhabers.
insert into public.social_backgrounds(id,workspace_id,team_id,mood,prompt,storage_path,created_by,created_at,updated_at) values
('96000003-0000-4000-8000-000000000001',current_setting('test.wid')::uuid,'96000001-0000-4000-8000-000000000001','flutlicht','Flutlicht unter Flutlicht','ws/bg/flutlicht.webp','96000000-0000-4000-8000-000000000002','2027-01-02T10:00:00Z','2027-01-02T10:05:00Z'),
('96000003-0000-4000-8000-000000000002',current_setting('test.wid')::uuid,'96000001-0000-4000-8000-000000000001','spieltag','','ws/bg/spieltag.webp','96000000-0000-4000-8000-000000000001','2027-01-02T11:00:00Z','2027-01-02T11:00:00Z');

-- 1. Export der Zielperson vor der Löschung: zwei eigene Logos (club und
--    opponent) und ein eigener Hintergrund, keine fremden Zeilen.
select set_config('request.jwt.claims','{"sub":"96000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ declare r jsonb; txt text; begin
 r:=public.export_user_data();
 txt:=r::text;
 if jsonb_typeof(r->'socialLogos') is distinct from 'array' or jsonb_array_length(r->'socialLogos')<>2 then raise exception 'TEST: socialLogos im Export %',r->'socialLogos'; end if;
 if r->'socialLogos'->0->>'kind'<>'club' or r->'socialLogos'->0->>'opponentName'<>''
  or r->'socialLogos'->0->>'updatedAt' not like '2027-01-02T10:00:00%' then
  raise exception 'TEST: socialLogos Zeile 1 %',r->'socialLogos'->0;
 end if;
 if r->'socialLogos'->1->>'kind'<>'opponent' or r->'socialLogos'->1->>'opponentName'<>'SV Gast'
  or r->'socialLogos'->1->>'updatedAt' not like '2027-01-02T11:30:00%' then
  raise exception 'TEST: socialLogos Zeile 2 %',r->'socialLogos'->1;
 end if;
 if jsonb_typeof(r->'socialBackgrounds') is distinct from 'array' or jsonb_array_length(r->'socialBackgrounds')<>1 then raise exception 'TEST: socialBackgrounds im Export %',r->'socialBackgrounds'; end if;
 if r->'socialBackgrounds'->0->>'teamName'<>'Social Purge' or r->'socialBackgrounds'->0->>'mood'<>'flutlicht'
  or r->'socialBackgrounds'->0->>'updatedAt' not like '2027-01-02T10:05:00%' then
  raise exception 'TEST: socialBackgrounds Zeile %',r->'socialBackgrounds'->0;
 end if;
 if position('FC Owner' in txt)>0 or position('spieltag' in txt)>0 then raise exception 'TEST: fremde Social-Zeile im Export der Zielperson'; end if;
end $$;

-- 2. Export des Spielers: beide Schlüssel leer, keine Zeile der Zielperson.
select set_config('request.jwt.claims','{"sub":"96000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ declare r jsonb; txt text; begin
 r:=public.export_user_data();
 txt:=r::text;
 if jsonb_typeof(r->'socialLogos') is distinct from 'array' or jsonb_array_length(r->'socialLogos')<>0 then raise exception 'TEST: Spieler sah socialLogos %',r->'socialLogos'; end if;
 if jsonb_typeof(r->'socialBackgrounds') is distinct from 'array' or jsonb_array_length(r->'socialBackgrounds')<>0 then raise exception 'TEST: Spieler sah socialBackgrounds %',r->'socialBackgrounds'; end if;
 if position('SV Gast' in txt)>0 or position('FC Owner' in txt)>0 then raise exception 'TEST: fremde Social-Daten im Export des Spielers'; end if;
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
select set_config('request.jwt.claims','{"sub":"96000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ begin
 begin
  perform public.purge_account_data('96000000-0000-4000-8000-000000000002');
  raise exception 'TEST: authenticated purge allowed';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin
  perform public.purge_account_data('96000000-0000-4000-8000-000000000002');
  raise exception 'TEST: anon purge allowed';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;

-- 5. Purge der Zielperson als service_role.
set local role service_role;
select set_config('test.purge',public.purge_account_data('96000000-0000-4000-8000-000000000002')::text,true);
reset role;

do $$ declare r jsonb:=current_setting('test.purge')::jsonb; c jsonb; begin
 if (r->>'ok')::boolean is not true or (r->>'emailFound')::boolean is not true then raise exception 'TEST: Purge-Ergebnis %',r; end if;
 c:=r->'counts';
 if (c->>'social_logos_creator')::int<>2 or (c->>'social_backgrounds_creator')::int<>1 then
  raise exception 'TEST: Social-Zähler des Purge %',c;
 end if;
end $$;

do $$ declare n int; begin
 -- Zeilen der Zielperson bleiben, created_by ist entkoppelt.
 select count(*) into n from public.social_logos
  where id='96000002-0000-4000-8000-000000000001' and kind='club' and created_by is null and storage_path='ws/logo/club.webp';
 if n<>1 then raise exception 'TEST: Vereinslogo gelöscht oder nicht entkoppelt (%)',n; end if;
 select count(*) into n from public.social_logos
  where id='96000002-0000-4000-8000-000000000002' and kind='opponent' and opponent_key='sv-gast' and opponent_name='SV Gast' and created_by is null;
 if n<>1 then raise exception 'TEST: Gegnerlogo gelöscht oder nicht entkoppelt (%)',n; end if;
 select count(*) into n from public.social_logos where created_by='96000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: Logos mit Autor der Zielperson übrig (%)',n; end if;
 select count(*) into n from public.social_logos
  where id='96000002-0000-4000-8000-000000000003' and created_by='96000000-0000-4000-8000-000000000001' and opponent_name='FC Owner';
 if n<>1 then raise exception 'TEST: Logo des Inhabers verändert'; end if;

 select count(*) into n from public.social_backgrounds
  where id='96000003-0000-4000-8000-000000000001' and mood='flutlicht' and created_by is null and prompt='Flutlicht unter Flutlicht';
 if n<>1 then raise exception 'TEST: Hintergrund gelöscht oder nicht entkoppelt (%)',n; end if;
 select count(*) into n from public.social_backgrounds where created_by='96000000-0000-4000-8000-000000000002';
 if n<>0 then raise exception 'TEST: Hintergründe mit Autor der Zielperson übrig (%)',n; end if;
 select count(*) into n from public.social_backgrounds
  where id='96000003-0000-4000-8000-000000000002' and created_by='96000000-0000-4000-8000-000000000001' and mood='spieltag';
 if n<>1 then raise exception 'TEST: Hintergrund des Inhabers verändert'; end if;
end $$;

-- 6. Export der Zielperson nach dem Purge: beide Schlüssel bleiben als leere
--    Arrays erhalten.
select set_config('request.jwt.claims','{"sub":"96000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
do $$ declare r jsonb; k text; begin
 r:=public.export_user_data();
 foreach k in array array['socialLogos','socialBackgrounds'] loop
  if jsonb_typeof(r->k) is distinct from 'array' or jsonb_array_length(r->k)<>0 then
   raise exception 'TEST: % nach Purge nicht leer %',k,r->k;
  end if;
 end loop;
end $$;
reset role;

-- 7. Zweiter Lauf: alle Zähler 0. Danach lässt sich das Auth-Konto ohne
--    Fremdschlüsselfehler löschen; die Zeilen bleiben entkoppelt stehen.
set local role service_role;
select set_config('test.purge2',public.purge_account_data('96000000-0000-4000-8000-000000000002')::text,true);
reset role;
do $$ declare r jsonb:=current_setting('test.purge2')::jsonb; k text; begin
 if (r->>'ok')::boolean is not true then raise exception 'TEST: zweiter Purge fehlgeschlagen %',r; end if;
 for k in select jsonb_object_keys(r->'counts') loop
  if (r->'counts'->>k)::int<>0 then raise exception 'TEST: zweiter Purge änderte % = %',k,r->'counts'->>k; end if;
 end loop;
end $$;

do $$ declare n int; begin
 delete from auth.users where id='96000000-0000-4000-8000-000000000002';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: Auth-Konto der Zielperson nicht gelöscht (%)',n; end if;
 select count(*) into n from public.social_logos where workspace_id=current_setting('test.wid')::uuid;
 if n<>3 then raise exception 'TEST: Logos nach Kontolöschung verloren (%)',n; end if;
 select count(*) into n from public.social_backgrounds where workspace_id=current_setting('test.wid')::uuid;
 if n<>2 then raise exception 'TEST: Hintergründe nach Kontolöschung verloren (%)',n; end if;
end $$;

rollback;
select 'Social Media in Kontoloeschung und Datenexport: zwei Export-Schluessel, Purge-Zaehler, Entkopplung, Rechte und Idempotenz passed; transaction rolled back' as result;
