begin;
-- Trainingseinheiten gehören optional einer Mannschaft.
-- Sichtbar sind sie für den Ersteller, die Trainer dieser Mannschaft und
-- Vereinsadministratoren. Einheiten ohne Mannschaft bleiben privat.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('80000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{}'),
('80000000-0000-4000-8000-000000000002','coach-a@example.invalid',now(),'{}'),
('80000000-0000-4000-8000-000000000003','coach-b@example.invalid',now(),'{}'),
('80000000-0000-4000-8000-000000000004','player@example.invalid',now(),'{}');

select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
set local role authenticated;
select set_config('test.club',public.create_workspace('Plan Test')::text,false);
do $$ declare t1 uuid; t2 uuid; begin
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'U13','80000000-0000-4000-8000-000000000001') returning id into t1;
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.club')::uuid,'U15','80000000-0000-4000-8000-000000000001') returning id into t2;
 perform set_config('test.team_a',t1::text,false);
 perform set_config('test.team_b',t2::text,false);
end $$;
select set_config('test.invite_a',public.create_club_invitation(current_setting('test.club')::uuid,'coach-a@example.invalid','trainer',null)->>'token',false);
select set_config('test.invite_b',public.create_club_invitation(current_setting('test.club')::uuid,'coach-b@example.invalid','trainer',null)->>'token',false);
select set_config('test.invite_p',public.create_club_invitation(current_setting('test.club')::uuid,'player@example.invalid','player',current_setting('test.team_a')::uuid)->>'token',false);

select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.invite_a'));
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.invite_b'));
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000004","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.invite_p'));

-- Inhaber ordnet die Trainer den Mannschaften zu.
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
insert into public.team_members(team_id,user_id,role) values(current_setting('test.team_a')::uuid,'80000000-0000-4000-8000-000000000002','coach');
insert into public.team_members(team_id,user_id,role) values(current_setting('test.team_b')::uuid,'80000000-0000-4000-8000-000000000003','coach');

-- Coach A speichert eine Einheit für U13.
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ declare plan_id uuid; begin
 insert into public.training_plans(workspace_id,created_by,payload,team_id)
  values(current_setting('test.club')::uuid,'80000000-0000-4000-8000-000000000002','{"plan":{"title":"U13 Einheit"}}'::jsonb,current_setting('test.team_a')::uuid)
  returning id into plan_id;
 perform set_config('test.plan_shared',plan_id::text,false);
end $$;

-- Coach B (U15) sieht die Einheit nicht.
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
do $$ declare n int; begin
 select count(*) into n from public.training_plans where id=current_setting('test.plan_shared')::uuid;
 if n<>0 then raise exception 'TEST: other coach saw shared plan';end if;
end $$;

-- Ein Spieler der Mannschaft sieht sie ebenfalls nicht.
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000004","role":"authenticated"}',false);
do $$ declare n int; begin
 select count(*) into n from public.training_plans where id=current_setting('test.plan_shared')::uuid;
 if n<>0 then raise exception 'TEST: player saw shared plan';end if;
end $$;

-- Der Ersteller und ein Administrator sehen sie.
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ declare n int; begin
 select count(*) into n from public.training_plans where id=current_setting('test.plan_shared')::uuid;
 if n<>1 then raise exception 'TEST: owner of plan cannot see it';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
do $$ declare n int; begin
 select count(*) into n from public.training_plans where id=current_setting('test.plan_shared')::uuid;
 if n<>1 then raise exception 'TEST: admin cannot see shared plan';end if;
end $$;

-- Eine Einheit ohne Mannschaft bleibt privat.
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
do $$ declare plan_id uuid; begin
 insert into public.training_plans(workspace_id,created_by,payload)
  values(current_setting('test.club')::uuid,'80000000-0000-4000-8000-000000000003','{"plan":{"title":"Privat"}}'::jsonb)
  returning id into plan_id;
 perform set_config('test.plan_private',plan_id::text,false);
end $$;
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ declare n int; begin
 select count(*) into n from public.training_plans where id=current_setting('test.plan_private')::uuid;
 if n<>0 then raise exception 'TEST: private plan visible';end if;
end $$;

-- Eine fremde Mannschaft darf beim Anlegen nicht eingetragen werden.
do $$ begin
 begin insert into public.training_plans(workspace_id,created_by,payload,team_id)
  values(current_setting('test.club')::uuid,'80000000-0000-4000-8000-000000000002','{"plan":{"title":"Fremd"}}'::jsonb,current_setting('test.team_b')::uuid);
  raise exception 'TEST: coach shared to foreign team';
 exception when others then if SQLERRM like 'TEST:%' then raise;end if;end;
end $$;

rollback;
