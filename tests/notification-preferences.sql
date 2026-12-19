begin;
-- E-Mail-Opt-out je Person: Schalter, Spiegelung aus dem Profil, RLS, Roster.
-- * Default true fuer jede Person, nur explizites false schaltet ab.
-- * Profil-Speichern (raw_user_meta_data) aktualisiert die Zeile sofort.
-- * Niemand liest oder aendert fremde Schalterzeilen.
-- * workspace_roster liefert email_notifications_enabled mit.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('80000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{}'),
('80000000-0000-4000-8000-000000000002','quiet@example.invalid',now(),'{"taktelio_notifications":{"emailNotificationsEnabled":false}}'),
('80000000-0000-4000-8000-000000000003','loud@example.invalid',now(),'{}');

-- 1. Anlegen: bestehende/neue Konten haben true, ausdrueckliches false wird uebernommen.
do $$ begin
 if not exists(select 1 from public.notification_preferences where user_id='80000000-0000-4000-8000-000000000001' and email_notifications_enabled) then raise exception 'TEST: default not true';end if;
 if (select email_notifications_enabled from public.notification_preferences where user_id='80000000-0000-4000-8000-000000000002') is distinct from false then raise exception 'TEST: initial opt-out lost';end if;
 if not exists(select 1 from public.notification_preferences where user_id='80000000-0000-4000-8000-000000000003' and email_notifications_enabled) then raise exception 'TEST: preference row missing';end if;
end $$;

-- 2. Profil speichern schaltet sofort um und wieder an.
update auth.users set raw_user_meta_data=raw_user_meta_data||'{"taktelio_notifications":{"emailNotificationsEnabled":false}}'::jsonb where id='80000000-0000-4000-8000-000000000003';
do $$ begin
 if (select email_notifications_enabled from public.notification_preferences where user_id='80000000-0000-4000-8000-000000000003') then raise exception 'TEST: opt-out not mirrored';end if;
 if public.should_notify('80000000-0000-4000-8000-000000000003') then raise exception 'TEST: should_notify ignored opt-out';end if;
 if not public.should_notify('80000000-0000-4000-8000-000000000001') then raise exception 'TEST: should_notify denied default';end if;
 if not public.should_notify(gen_random_uuid()) then raise exception 'TEST: should_notify denied unknown person';end if;
end $$;
update auth.users set raw_user_meta_data=raw_user_meta_data||'{"taktelio_notifications":{"emailNotificationsEnabled":true}}'::jsonb where id='80000000-0000-4000-8000-000000000003';
do $$ begin
 if not (select email_notifications_enabled from public.notification_preferences where user_id='80000000-0000-4000-8000-000000000003') then raise exception 'TEST: opt-in not mirrored';end if;
end $$;
-- Ungueltige Werte (Zeichenkette statt JSON-Wahrheitswert) schalten nicht ab.
update auth.users set raw_user_meta_data=raw_user_meta_data||'{"taktelio_notifications":{"emailNotificationsEnabled":"false"}}'::jsonb where id='80000000-0000-4000-8000-000000000003';
do $$ begin
 if not (select email_notifications_enabled from public.notification_preferences where user_id='80000000-0000-4000-8000-000000000003') then raise exception 'TEST: string value disabled notifications';end if;
end $$;

-- 3. Verein, Mannschaft und zwei Spieler anlegen.
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
set local role authenticated;
select set_config('test.club',public.create_workspace('Opt-out Test')::text,false);
do $$ declare tid uuid; begin
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'U13','80000000-0000-4000-8000-000000000001') returning id into tid;
 perform set_config('test.team',tid::text,false);
end $$;
select set_config('test.quiet_invite',public.create_club_invitation(current_setting('test.club')::uuid,'quiet@example.invalid','player',current_setting('test.team')::uuid)->>'token',false);
select set_config('test.loud_invite',public.create_club_invitation(current_setting('test.club')::uuid,'loud@example.invalid','player',current_setting('test.team')::uuid)->>'token',false);

select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.quiet_invite'));
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.loud_invite'));

-- 4. RLS: Jede Person sieht nur die eigene Zeile und aendert nur diese.
do $$ declare n int; begin
 select count(*) into n from public.notification_preferences;
 if n<>1 then raise exception 'TEST: saw foreign preference rows %',n;end if;
 update public.notification_preferences set email_notifications_enabled=true where user_id='80000000-0000-4000-8000-000000000002';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: changed foreign preference';end if;
 update public.notification_preferences set email_notifications_enabled=true where user_id='80000000-0000-4000-8000-000000000003';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: could not change own preference';end if;
end $$;

-- 5. Roster zeigt den Schalter je Person. Der Inhaber ist Coach der Mannschaft.
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
insert into public.team_members(team_id,user_id,role) values(current_setting('test.team')::uuid,'80000000-0000-4000-8000-000000000001','coach');
do $$ declare quiet boolean; loud boolean; begin
 select r.email_notifications_enabled into quiet from public.workspace_roster(current_setting('test.club')::uuid) r where r.user_id='80000000-0000-4000-8000-000000000002';
 select r.email_notifications_enabled into loud from public.workspace_roster(current_setting('test.club')::uuid) r where r.user_id='80000000-0000-4000-8000-000000000003';
 if quiet is distinct from false then raise exception 'TEST: roster ignored opt-out %',quiet;end if;
 if loud is distinct from true then raise exception 'TEST: roster lost default %',loud;end if;
end $$;
reset role;

-- 6. Anonyme Rolle hat keinen Zugriff.
set local role anon;
do $$ begin
 begin
  perform count(*) from public.notification_preferences;
  raise exception 'TEST: anon read preferences';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
-- Schritt 4 hat die eigene Zeile auf true gesetzt; der Wert muss erhalten sein.
do $$ begin
 if not exists(select 1 from public.notification_preferences where user_id='80000000-0000-4000-8000-000000000003' and email_notifications_enabled) then raise exception 'TEST: own change not stored';end if;
end $$;

-- 7. Kontoloeschung entfernt den Schalter mit. Ein frisches Konto ohne
-- angenommene Einladungen, damit nur der Schalter-On-Delete geprueft wird.
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('80000000-0000-4000-8000-000000000004','delete@example.invalid',now(),'{}');
do $$ begin
 if not exists(select 1 from public.notification_preferences where user_id='80000000-0000-4000-8000-000000000004') then raise exception 'TEST: preference row missing for new account';end if;
end $$;
delete from auth.users where id='80000000-0000-4000-8000-000000000004';
do $$ begin
 if exists(select 1 from public.notification_preferences where user_id='80000000-0000-4000-8000-000000000004') then raise exception 'TEST: preference survived account deletion';end if;
end $$;
commit;
