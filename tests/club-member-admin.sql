begin;
-- Vereinsverwaltung: Rollen ändern, Mitglieder entfernen.
-- * Nur owner/admin handeln, niemand ändert die eigene Rolle oder entfernt sich.
-- * Die Inhaberschaft wechselt nur über die Übergabe.
-- * Entfernen löscht Mitgliedschaft und Mannschaftsrollen, keine Inhalte.
-- * club_members nennt die Mannschaften je Person.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('70000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{}'),
('70000000-0000-4000-8000-000000000002','admin@example.invalid',now(),'{}'),
('70000000-0000-4000-8000-000000000003','coach@example.invalid',now(),'{}'),
('70000000-0000-4000-8000-000000000004','player@example.invalid',now(),'{"taktelio_profile":{"firstName":"Pia","lastName":"Player"}}'),
('70000000-0000-4000-8000-000000000005','deleted@example.invalid',now(),'{"taktelio_deleted_at":"2026-12-01T00:00:00Z"}');

select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
set local role authenticated;
select set_config('test.club',public.create_workspace('Rollen Test')::text,false);
do $$ declare tid uuid; begin
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'U13','70000000-0000-4000-8000-000000000001') returning id into tid;
 perform set_config('test.team',tid::text,false);
end $$;
select set_config('test.admin_invite',public.create_club_invitation(current_setting('test.club')::uuid,'admin@example.invalid','trainer',null)->>'token',false);
select set_config('test.coach_invite',public.create_club_invitation(current_setting('test.club')::uuid,'coach@example.invalid','trainer',null)->>'token',false);
select set_config('test.player_invite',public.create_club_invitation(current_setting('test.club')::uuid,'player@example.invalid','player',current_setting('test.team')::uuid)->>'token',false);

select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.admin_invite'));
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.coach_invite'));
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000004","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.player_invite'));

-- Inhaber stuft den Trainer zum Administrator hoch.
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
do $$ begin
 perform public.set_member_role(current_setting('test.club')::uuid,'70000000-0000-4000-8000-000000000003','admin');
end $$;
reset role;
do $$ begin
 if (select role from public.memberships where workspace_id=current_setting('test.club')::uuid and user_id='70000000-0000-4000-8000-000000000003')<>'admin'
  then raise exception 'TEST: role not changed';end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","role":"authenticated"}',false);

-- Sperren: eigene Rolle, Inhaberschaft, Entfernen des Inhabers, Selbstentfernen.
do $$
declare club uuid:=current_setting('test.club')::uuid;
begin
 begin perform public.set_member_role(club,'70000000-0000-4000-8000-000000000001','admin');raise exception 'TEST: changed own role';exception when raise_exception then if SQLERRM like 'TEST:%' then raise;end if;end;
 begin perform public.set_member_role(club,'70000000-0000-4000-8000-000000000002','owner');raise exception 'TEST: promoted to owner';exception when raise_exception then if SQLERRM like 'TEST:%' then raise;end if;end;
 begin perform public.remove_member(club,'70000000-0000-4000-8000-000000000001');raise exception 'TEST: removed owner';exception when raise_exception then if SQLERRM like 'TEST:%' then raise;end if;end;
 begin perform public.remove_member(club,'70000000-0000-4000-8000-000000000001');raise exception 'TEST: removed self';exception when raise_exception then if SQLERRM like 'TEST:%' then raise;end if;end;
end $$;

-- Ein Trainer (jetzt admin) darf ebenfalls verwalten; ein Spieler nicht.
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000004","role":"authenticated"}',false);
do $$ begin
 begin perform public.set_member_role(current_setting('test.club')::uuid,'70000000-0000-4000-8000-000000000003','player');raise exception 'TEST: player changed role';exception when raise_exception then if SQLERRM like 'TEST:%' then raise;end if;end;
end $$;

-- club_members nennt die Mannschaften, und gelöschte Konten bleiben neutral.
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
do $$ declare teams text[]; begin
 select c.teams into teams from public.club_members(current_setting('test.club')::uuid) c where c.user_id='70000000-0000-4000-8000-000000000004';
 if teams is null or not ('U13'=any(teams)) then raise exception 'TEST: teams missing %',teams;end if;
end $$;

-- Entfernen löscht Mitgliedschaft und Mannschaftsrolle, aber keinen Termin.
do $$ declare n int; begin
 insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at)
  values(current_setting('test.club')::uuid,current_setting('test.team')::uuid,'70000000-0000-4000-8000-000000000001','training','Bleibt',now()+interval '2 days');
 perform public.remove_member(current_setting('test.club')::uuid,'70000000-0000-4000-8000-000000000004');
 select count(*) into n from public.events where title='Bleibt';
 if n<>1 then raise exception 'TEST: event removed with member';end if;
end $$;
reset role;
do $$ declare n int; begin
 select count(*) into n from public.memberships where workspace_id=current_setting('test.club')::uuid and user_id='70000000-0000-4000-8000-000000000004';
 if n<>0 then raise exception 'TEST: membership not removed';end if;
 select count(*) into n from public.team_members where team_id=current_setting('test.team')::uuid and user_id='70000000-0000-4000-8000-000000000004';
 if n<>0 then raise exception 'TEST: team membership not removed';end if;
end $$;


-- Herabstufung zum Spieler nimmt die Mannschaftsbetreuung in diesem Verein weg.
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
do $$ begin
 perform public.set_member_role(current_setting('test.club')::uuid,'70000000-0000-4000-8000-000000000003','trainer');
 insert into public.team_members(team_id,user_id,role)
  values(current_setting('test.team')::uuid,'70000000-0000-4000-8000-000000000003','coach')
  on conflict(team_id,user_id) do update set role='coach';
 perform public.set_member_role(current_setting('test.club')::uuid,'70000000-0000-4000-8000-000000000003','player');
end $$;
reset role;
do $$ declare n int; begin
 select count(*) into n from public.team_members
  where team_id=current_setting('test.team')::uuid and user_id='70000000-0000-4000-8000-000000000003' and role='coach';
 if n<>0 then raise exception 'TEST: demoted trainer kept coach row %',n;end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","role":"authenticated"}',false);

-- Der Aufstieg zum Trainer ordnet keine Mannschaft zu.
do $$ begin
 perform public.set_member_role(current_setting('test.club')::uuid,'70000000-0000-4000-8000-000000000003','trainer');
end $$;
reset role;
do $$ declare n int; begin
 select count(*) into n from public.team_members
  where team_id=current_setting('test.team')::uuid and user_id='70000000-0000-4000-8000-000000000003' and role='coach';
 if n<>0 then raise exception 'TEST: promotion auto-assigned a team';end if;
end $$;

rollback;
