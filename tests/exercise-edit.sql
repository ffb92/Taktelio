begin;
-- Eigene Übungen bearbeiten und löschen: nur die erstellende Person im Verein.
-- Der gemeinsame Grundstock und fremde Übungen bleiben unverändert.

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('90000000-0000-4000-8000-000000000001','owner@example.invalid',now(),'{}'),
('90000000-0000-4000-8000-000000000002','coach-a@example.invalid',now(),'{}'),
('90000000-0000-4000-8000-000000000003','coach-b@example.invalid',now(),'{}');

select set_config('request.jwt.claims','{"sub":"90000000-0000-4000-8000-000000000001","role":"authenticated"}',false);
set local role authenticated;
select set_config('test.club',public.create_workspace('Übungs Test')::text,false);
select set_config('test.invite_a',public.create_club_invitation(current_setting('test.club')::uuid,'coach-a@example.invalid','trainer',null)->>'token',false);
select set_config('test.invite_b',public.create_club_invitation(current_setting('test.club')::uuid,'coach-b@example.invalid','trainer',null)->>'token',false);
select set_config('request.jwt.claims','{"sub":"90000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.invite_a'));
select set_config('request.jwt.claims','{"sub":"90000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.invite_b'));

-- Trainer A legt eine eigene Übung an.
select set_config('request.jwt.claims','{"sub":"90000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
insert into public.exercises(id,payload,workspace_id,created_by) values(
 'ex-aaaaaaaaaaaaaaaaaaaaaaaa',
 '{"status":"unreviewed","title":"Passdreieck","version":1}'::jsonb,
 current_setting('test.club')::uuid,
 '90000000-0000-4000-8000-000000000002');

-- Trainer B ändert nichts, weil die Zeile für ihn nicht sichtbar ist.
select set_config('request.jwt.claims','{"sub":"90000000-0000-4000-8000-000000000003","role":"authenticated"}',false);
do $$ declare n int; begin
 update public.exercises set payload='{"status":"unreviewed","title":"Fremd"}'::jsonb where id='ex-aaaaaaaaaaaaaaaaaaaaaaaa';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: other trainer edited exercise';end if;
end $$;

-- Trainer B löscht nichts.
do $$ declare n int; begin
 delete from public.exercises where id='ex-aaaaaaaaaaaaaaaaaaaaaaaa';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: other trainer deleted exercise';end if;
end $$;

-- Trainer A ändert den Inhalt; der Status bleibt unreviewed.
select set_config('request.jwt.claims','{"sub":"90000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ declare n int; begin
 update public.exercises set payload='{"status":"unreviewed","title":"Passdreieck neu","version":1}'::jsonb where id='ex-aaaaaaaaaaaaaaaaaaaaaaaa';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: owner could not edit exercise %',n;end if;
end $$;

-- Eine fachliche Freigabe lässt sich nicht selbst setzen.
do $$ begin
 begin update public.exercises set payload='{"status":"approved","title":"Freigegeben"}'::jsonb where id='ex-aaaaaaaaaaaaaaaaaaaaaaaa';
  raise exception 'TEST: status approved by client';
 exception when others then if SQLERRM like 'TEST:%' then raise;end if;end;
end $$;

-- Der gemeinsame Grundstock bleibt unveränderlich.
reset role;
insert into public.exercises(id,payload,workspace_id,created_by) values('sc27-test','{"status":"reviewed","title":"Grundstock"}'::jsonb,null,null);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"90000000-0000-4000-8000-000000000002","role":"authenticated"}',false);
do $$ declare n int; begin
 update public.exercises set payload='{"status":"reviewed","title":"Geändert"}'::jsonb where id='sc27-test';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: catalog exercise edited';end if;
 delete from public.exercises where id='sc27-test';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: catalog exercise deleted';end if;
end $$;

-- Trainer A löscht seine Übung.
do $$ declare n int; begin
 delete from public.exercises where id='ex-aaaaaaaaaaaaaaaaaaaaaaaa';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: owner could not delete exercise %',n;end if;
end $$;

rollback;
