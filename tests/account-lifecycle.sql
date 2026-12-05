begin;
-- Kontolebenszyklus: Vereinsübertragung und weiches Löschen.
-- * Nur der Inhaber überträgt, Ziel muss Vereinsmitglied sein.
-- * Ein Inhaber kann sein Konto erst nach erfolgreicher Übergabe löschen.
-- * Gelöschte Konten erscheinen als "Gelöschtes Mitglied" ohne Name, E-Mail,
--   Telefon und ohne Rollen- oder Entfernungsmöglichkeit.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('50000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{"taktelio_profile":{"firstName":"Olaf","lastName":"Owner"}}'),
('50000000-0000-4000-8000-000000000002','coach@example.invalid',now(),'{"taktelio_profile":{"firstName":"Carla","lastName":"Coach"}}'),
('50000000-0000-4000-8000-000000000003','player@example.invalid',now(),'{"taktelio_profile":{"firstName":"Pia","lastName":"Player","phone":"+49 170 3333333"}}');

-- Inhaber legt Verein und Mannschaft an, lädt Trainer und Spieler ein.
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
set local role authenticated;
select set_config('test.club',public.create_workspace('Übergabe Test')::text,false);
do $$ declare tid uuid; begin
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'U13','50000000-0000-4000-8000-000000000001') returning id into tid;
 perform set_config('test.team',tid::text,false);
end $$;
select set_config('test.coach_invite',public.create_club_invitation(current_setting('test.club')::uuid,'coach@example.invalid','trainer',null)->>'token',false);
select set_config('test.player_invite',public.create_club_invitation(current_setting('test.club')::uuid,'player@example.invalid','player',current_setting('test.team')::uuid)->>'token',false);

select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.coach_invite'));
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.player_invite'));

-- Trainer ist nicht Inhaber: Übergabe wird abgelehnt.
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ begin
 begin perform public.transfer_workspace_owner(current_setting('test.club')::uuid,'50000000-0000-4000-8000-000000000003');raise exception 'TEST: trainer transferred club';exception when raise_exception then if SQLERRM like 'TEST:%' then raise;end if;end;
end $$;

-- Inhaber kann nicht an sich selbst übergeben.
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
do $$ begin
 begin perform public.transfer_workspace_owner(current_setting('test.club')::uuid,'50000000-0000-4000-8000-000000000001');raise exception 'TEST: transferred to self';exception when raise_exception then if SQLERRM like 'TEST:%' then raise;end if;end;
end $$;

-- Inhaber kann sein Konto nicht löschen, solange er den Verein besitzt.
do $$ begin
 begin perform public.soft_delete_account();raise exception 'TEST: owner deleted account';exception when raise_exception then if SQLERRM like 'TEST:%' then raise;end if;end;
end $$;

-- Übergabe an den Trainer. memberships ist für Nutzer nur zeilenweise lesbar,
-- deshalb wird das Ergebnis ohne Nutzerrolle geprüft.
do $$ begin
 perform public.transfer_workspace_owner(current_setting('test.club')::uuid,'50000000-0000-4000-8000-000000000002');
end $$;
reset role;
do $$ declare m1 text; m2 text; o uuid; begin
 select owner_id into o from public.workspaces where id=current_setting('test.club')::uuid;
 if o<>'50000000-0000-4000-8000-000000000002' then raise exception 'TEST: workspace owner unchanged';end if;
 select role into m1 from public.memberships where workspace_id=current_setting('test.club')::uuid and user_id='50000000-0000-4000-8000-000000000001';
 select role into m2 from public.memberships where workspace_id=current_setting('test.club')::uuid and user_id='50000000-0000-4000-8000-000000000002';
 if m2 is distinct from 'owner' then raise exception 'TEST: new owner membership % (old %)',m2,m1;end if;
 if m1 is distinct from 'trainer' then raise exception 'TEST: old owner not demoted %',m1;end if;
end $$;
set local role authenticated;

-- Jetzt darf der alte Inhaber sein Konto löschen. Vorher wird er als Coach
-- der Mannschaft eingetragen, damit die Neutralisierung im Roster prüfbar ist.
-- Die Zeile setzt ein Administrator, wie bei jeder Trainernachzuordnung.
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
insert into public.team_members(team_id,user_id,role) values(current_setting('test.team')::uuid,'50000000-0000-4000-8000-000000000001','coach') on conflict do nothing;
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
do $$ begin
 perform public.soft_delete_account();
end $$;
reset role;
do $$ begin
 if not exists(select 1 from auth.users where id='50000000-0000-4000-8000-000000000001' and raw_user_meta_data->>'taktelio_deleted_at' is not null) then raise exception 'TEST: deletion marker missing';end if;
 if exists(select 1 from auth.users where id='50000000-0000-4000-8000-000000000001' and raw_user_meta_data ? 'taktelio_profile') then raise exception 'TEST: profile not removed';end if;
end $$;
do $$ begin
 if (select jsonb_array_length(public.account_deletion_status()->'ownedClubs'))<>0 then raise exception 'TEST: deleted account still owns clubs';end if;
end $$;
set local role authenticated;

-- Der gelöschte Kontoinhaber erscheint im Roster ohne Namen, E-Mail und Telefon.
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ declare n int; begin
 select count(*) into n from public.workspace_roster(current_setting('test.club')::uuid)
  where user_id='50000000-0000-4000-8000-000000000001' and name='Gelöschtes Mitglied' and email is null and phone is null and deleted;
 if n<>1 then raise exception 'TEST: deleted member not neutralized %',n;end if;
end $$;

-- Und in der Mitgliederliste ohne E-Mail-Adresse.
do $$ declare n int; begin
 select count(*) into n from public.club_members(current_setting('test.club')::uuid)
  where user_id='50000000-0000-4000-8000-000000000001' and email='Gelöschtes Mitglied';
 if n<>1 then raise exception 'TEST: club_members leaked deleted email';end if;
end $$;

-- Ein gelöschtes Konto kann keine Inhaberschaft übernehmen.
do $$ begin
 begin perform public.transfer_workspace_owner(current_setting('test.club')::uuid,'50000000-0000-4000-8000-000000000001');raise exception 'TEST: deleted account received club';exception when raise_exception then if SQLERRM like 'TEST:%' then raise;end if;end;
end $$;

-- Die Statusabfrage meldet die Vereine, in denen die Person Inhaber ist.
do $$ declare owned jsonb; begin
 select status->'ownedClubs' into owned from (select public.account_deletion_status() as status) s;
 if jsonb_array_length(owned)<>1 then raise exception 'TEST: owner status %',owned;end if;
end $$;

rollback;
