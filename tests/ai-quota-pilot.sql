begin;
-- Pilot-Kontingent: 100 Generierungen je Verein. Der Spalten-Default ist 100
-- und eine neu angelegte Vereinsberechtigung startet bei 100.
insert into auth.users(id,email,email_confirmed_at) values
('93000000-0000-4000-8000-000000000011','quota-owner@example.invalid',now());

do $$ declare def text; begin
 select column_default into def from information_schema.columns
  where table_schema='public' and table_name='workspace_entitlements' and column_name='monthly_generations';
 if def is null then raise exception 'TEST: column_default von monthly_generations fehlt'; end if;
 if position('100' in def)=0 then raise exception 'TEST: column_default enthaelt nicht 100: %',def; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"93000000-0000-4000-8000-000000000011","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.club',public.create_workspace('Quota Test')::text,true);
reset role;
-- Die Vereinsberechtigung entsteht ohne Spaltenwert (Standard 100).
insert into public.workspace_entitlements(workspace_id) values(current_setting('test.club')::uuid) on conflict do nothing;
set local role authenticated;
do $$ declare n int; begin
 select monthly_generations into n from public.workspace_entitlements
  where workspace_id=current_setting('test.club')::uuid;
 if n is distinct from 100 then raise exception 'TEST: monthly_generations neuer Verein = %',n; end if;
end $$;
reset role;

-- Auch ein direkter Insert ohne Spaltenwert startet bei 100.
do $$ declare wid uuid; n int; begin
 insert into public.workspaces(name,owner_id) values('Quota Insert','93000000-0000-4000-8000-000000000011')
  returning id into wid;
 insert into public.workspace_entitlements(workspace_id) values(wid)
  returning monthly_generations into n;
 if n is distinct from 100 then raise exception 'TEST: monthly_generations bei Insert = %',n; end if;
end $$;

rollback;
select 'Pilot-Kontingent: Default 100 und neue Vereinsberechtigung mit 100 passed; transaction rolled back' as result;
