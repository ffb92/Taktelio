begin;
-- Die neuen Spalten dürfen die geschützte Serienzuordnung nicht freigeben.
do $$ declare field text; begin
 foreach field in array array['opponent','is_home','competition','match_number'] loop
  if not has_column_privilege('authenticated','public.events',field,'UPDATE')
   or not has_column_privilege('authenticated','public.events',field,'INSERT') then
   raise exception 'TEST: Schreibrechte fehlen für %',field;
  end if;
 end loop;
 if has_column_privilege('authenticated','public.events','series_date','UPDATE') then
  raise exception 'TEST: series_date beschreibbar';
 end if;
end $$;

insert into auth.users(id,email,email_confirmed_at) values
 ('82000000-0000-4000-8000-000000000001','owner@example.invalid',now()),
 ('82000000-0000-4000-8000-000000000002','coach@example.invalid',now()),
 ('82000000-0000-4000-8000-000000000003','player@example.invalid',now());
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select set_config('test.club',public.create_workspace('Import Test')::text,true);
insert into public.memberships(workspace_id,user_id,role) values
 (current_setting('test.club')::uuid,'82000000-0000-4000-8000-000000000002','trainer'),
 (current_setting('test.club')::uuid,'82000000-0000-4000-8000-000000000003','player');
insert into public.teams(id,workspace_id,name,created_by) values
 ('83000000-0000-4000-8000-000000000001',current_setting('test.club')::uuid,'U13',auth.uid());
insert into public.team_members(team_id,user_id,role) values
 ('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000002','coach'),
 ('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000003','player');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ declare wid uuid:=current_setting('test.club')::uuid; tid uuid:='83000000-0000-4000-8000-000000000001'; begin
 insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at,opponent,is_home,competition,match_number)
 values(wid,tid,auth.uid(),'match','Gast – U13',now(),'Gast',false,'Pokal','260007374');
 begin
  insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at,match_number)
  values(wid,tid,auth.uid(),'match','Duplikat',now(),'260007374');
  raise exception 'TEST: doppelte Spielnummer akzeptiert';
 exception when unique_violation then null; end;
 -- Termine ohne Spielnummer bleiben unabhängig voneinander.
 insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at) values
  (wid,tid,auth.uid(),'match','Testspiel A',now()),(wid,tid,auth.uid(),'match','Testspiel B',now());
 if (private.export_user_data()->'events' @> '[{"opponent":"Gast","isHome":false,"competition":"Pokal","matchNumber":"260007374"}]'::jsonb) is not true then
  raise exception 'TEST: Spielangaben im Export fehlen';
 end if;
end $$;

select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ begin
 insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at,opponent,is_home,competition,match_number)
 values(current_setting('test.club')::uuid,'83000000-0000-4000-8000-000000000001',auth.uid(),'match','U13 – Gast',now(),'Gast',true,'Liga','260007375');
 raise exception 'TEST: Spieler konnte Spiel anlegen';
exception when insufficient_privilege then null; end $$;
rollback;
