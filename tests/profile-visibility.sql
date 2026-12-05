begin;
-- Telefonnummer im Roster: Sichtbarkeit je Feld.
-- Standard 'coaches': Spieler sieht die Nummer der Mitspieler nicht, Trainer der
-- Mannschaft und Administratoren schon. 'clubs' gibt sie für die eigene
-- Mannschaft frei. Die eigene Nummer bleibt immer lesbar.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('40000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{"taktelio_profile":{"firstName":"Olaf","lastName":"Owner"}}'),
('40000000-0000-4000-8000-000000000002','coach@example.invalid',now(),'{"taktelio_profile":{"firstName":"Carla","lastName":"Coach"}}'),
('40000000-0000-4000-8000-000000000003','quiet@example.invalid',now(),'{"taktelio_profile":{"firstName":"Quin","lastName":"Quiet","phone":"+49 170 1111111"}}'),
('40000000-0000-4000-8000-000000000004','shared@example.invalid',now(),'{"taktelio_profile":{"firstName":"Sam","lastName":"Shared","phone":"+49 170 2222222"},"taktelio_visibility":{"phone":"clubs"}}');

-- Inhaber legt Verein, Mannschaft und Einladungen an.
select set_config('request.jwt.claims','{"sub":"40000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
set local role authenticated;
select set_config('test.club',public.create_workspace('Telefon Test')::text,false);
do $$ declare tid uuid; begin
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'U13','40000000-0000-4000-8000-000000000001') returning id into tid;
 perform set_config('test.team',tid::text,false);
end $$;
select set_config('test.coach_invite',public.create_club_invitation(current_setting('test.club')::uuid,'coach@example.invalid','trainer',null)->>'token',false);
select set_config('test.quiet_invite',public.create_club_invitation(current_setting('test.club')::uuid,'quiet@example.invalid','player',current_setting('test.team')::uuid)->>'token',false);
select set_config('test.shared_invite',public.create_club_invitation(current_setting('test.club')::uuid,'shared@example.invalid','player',current_setting('test.team')::uuid)->>'token',false);

select set_config('request.jwt.claims','{"sub":"40000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.coach_invite'));
select set_config('request.jwt.claims','{"sub":"40000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.quiet_invite'));
select set_config('request.jwt.claims','{"sub":"40000000-0000-4000-8000-000000000004","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.shared_invite'));

-- Inhaber ordnet den Trainer der Mannschaft zu.
select set_config('request.jwt.claims','{"sub":"40000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
insert into public.team_members(team_id,user_id,role) values(current_setting('test.team')::uuid,'40000000-0000-4000-8000-000000000002','coach');

-- Spieler: eigene Nummer sichtbar, fremde Standard-Nummer verborgen,
-- freigegebene 'clubs'-Nummer sichtbar.
select set_config('request.jwt.claims','{"sub":"40000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
do $$ declare owner_phone text; shared_phone text; begin
 select phone into owner_phone from public.workspace_roster(current_setting('test.club')::uuid) where user_id='40000000-0000-4000-8000-000000000004';
 if owner_phone is distinct from '+49 170 2222222' then raise exception 'TEST: player missed shared phone %',owner_phone;end if;
 select phone into shared_phone from public.workspace_roster(current_setting('test.club')::uuid) where user_id='40000000-0000-4000-8000-000000000003';
 if shared_phone is distinct from '+49 170 1111111' then raise exception 'TEST: player missed own phone';end if;
 select phone into shared_phone from public.workspace_roster(current_setting('test.club')::uuid) where user_id='40000000-0000-4000-8000-000000000002';
 if shared_phone is not null then raise exception 'TEST: player saw coach phone';end if;
end $$;

-- Trainer der Mannschaft sieht beide Nummern.
select set_config('request.jwt.claims','{"sub":"40000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ declare n int; begin
 select count(*) into n from public.workspace_roster(current_setting('test.club')::uuid) where phone is not null;
 if n<2 then raise exception 'TEST: coach saw % phones',n;end if;
end $$;

-- Administrator sieht beide Nummern ebenfalls.
select set_config('request.jwt.claims','{"sub":"40000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
do $$ declare n int; begin
 select count(*) into n from public.workspace_roster(current_setting('test.club')::uuid) where phone is not null;
 if n<2 then raise exception 'TEST: owner saw % phones',n;end if;
end $$;

-- Fremder Nutzer ohne Verein erhält keine Auskunft.
select set_config('request.jwt.claims','{"sub":"40000000-0000-4000-8000-000000000009","role":"authenticated"}',false);
do $$ begin
 begin perform public.workspace_roster(current_setting('test.club')::uuid);raise exception 'TEST: outsider read roster';exception when raise_exception then if SQLERRM like 'TEST:%' then raise;end if;end;
end $$;

rollback;
