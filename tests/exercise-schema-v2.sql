begin;
-- Kennzeichnung „fachlich geprüft“ ist entfernt; Übungen brauchen kein status-Feld mehr.

do $$ begin
 if exists(select 1 from information_schema.columns where table_schema='public' and table_name='exercises' and column_name in('reviewed','reviewed_at','reviewed_by')) then
  raise exception 'TEST: Prüfspalten noch vorhanden';
 end if;
 if exists(select 1 from pg_trigger where tgname='exercises_reset_review') then
  raise exception 'TEST: Review-Trigger noch vorhanden';
 end if;
end $$;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('90000000-0000-4000-8000-000000000031','schema-owner@example.invalid',now(),'{}'),
 ('90000000-0000-4000-8000-000000000032','schema-trainer@example.invalid',now(),'{}');

select set_config('request.jwt.claims','{"sub":"90000000-0000-4000-8000-000000000031","role":"authenticated"}',false);
set local role authenticated;
select set_config('test.club',public.create_workspace('Schema V2')::text,false);
select set_config('test.invite',public.create_club_invitation(current_setting('test.club')::uuid,'schema-trainer@example.invalid','trainer',null)->>'token',false);
select set_config('request.jwt.claims','{"sub":"90000000-0000-4000-8000-000000000032","role":"authenticated"}',false);
select public.accept_club_invitation(current_setting('test.invite'));

-- Eigene Übung ohne status-Feld anlegen und ändern.
insert into public.exercises(id,payload,workspace_id,created_by) values(
 'ex-aaaaaaaaaaaaaaaaaaaaaaaa','{"title":"Passdreieck","version":1}'::jsonb,
 current_setting('test.club')::uuid,'90000000-0000-4000-8000-000000000032');
update public.exercises set payload='{"title":"Passdreieck neu","version":1}'::jsonb where id='ex-aaaaaaaaaaaaaaaaaaaaaaaa';

-- Der gemeinsame Grundstock bleibt für Angemeldete unveränderlich.
do $$ declare n int; begin
 update public.exercises set payload='{"title":"Geändert"}'::jsonb where id='tk-001';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Grundstock bearbeitet';end if;
end $$;

rollback;
