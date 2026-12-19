-- Fachliche Problem-Meldungen zu Übungen aus der Übungsansicht.
--
-- Die Zeile entsteht ausschließlich über public.create_exercise_report:
-- Die Funktion prüft Anmeldung, Trainerrolle im Verein, Sichtbarkeit der
-- Übung (gemeinsamer Grundstock oder eigener Verein), Längen und Kategorien
-- sowie ein einfaches Zeitfenster-Limit (höchstens fünf Meldungen pro Person
-- in zehn Minuten). Direkter Tabellenzugriff ist für anon und authenticated
-- gesperrt; die Auswertung erfolgt über service_role im Dashboard oder per SQL.
--
-- Status: 'offen' für neue Meldungen, 'erledigt' und 'verworfen' für die
-- spätere Bearbeitung. exercise_id hat bewusst keinen Fremdschlüssel, damit
-- Meldungen auch nach dem Löschen einer eigenen Übung erhalten bleiben.

create table public.exercise_reports (
 id uuid primary key default gen_random_uuid(),
 exercise_id text not null check(exercise_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 exercise_title text not null default '' check(char_length(exercise_title)<=200),
 category text not null default 'Sonstiges' check(category in ('Feldgröße','Spielerzahl','Zeit','Material','Sonstiges')),
 message text not null check(char_length(message) between 10 and 2000),
 contact text check(contact is null or char_length(contact) between 3 and 200),
 status text not null default 'offen' check(status in ('offen','erledigt','verworfen')),
 workspace_id uuid references public.workspaces(id) on delete set null,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create index exercise_reports_created_at on public.exercise_reports(created_at desc);
create index exercise_reports_exercise on public.exercise_reports(exercise_id,created_at desc);
create index exercise_reports_reporter on public.exercise_reports(created_by,created_at desc);

alter table public.exercise_reports enable row level security;
revoke all on public.exercise_reports from public,anon,authenticated;

create or replace function public.create_exercise_report(
 p_exercise_id text,p_category text,p_message text,p_contact text,p_workspace uuid
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_uid uuid:=auth.uid();
 v_message text:=btrim(coalesce(p_message,''));
 v_category text:=coalesce(nullif(btrim(coalesce(p_category,'')),''),'Sonstiges');
 v_contact text:=nullif(btrim(coalesce(p_contact,'')),'');
 v_title text;
 v_recent integer;
 v_id uuid;
 v_created timestamptz;
begin
 if v_uid is null then return jsonb_build_object('code','unauthorized'); end if;
 if not exists(
  select 1 from public.memberships m
  where m.workspace_id=p_workspace and m.user_id=v_uid and m.role in ('owner','admin','trainer')
 ) then return jsonb_build_object('code','unauthorized'); end if;
 if p_exercise_id is null or p_exercise_id !~ '^[A-Za-z0-9_-]{1,100}$' then
  return jsonb_build_object('code','invalid_exercise');
 end if;
 select left(coalesce(e.payload->>'title',''),200) into v_title
 from public.exercises e
 where e.id=p_exercise_id and (e.workspace_id is null or e.workspace_id=p_workspace);
 if not found then return jsonb_build_object('code','invalid_exercise'); end if;
 if char_length(v_message) not between 10 and 2000 then return jsonb_build_object('code','invalid_message'); end if;
 if v_category not in ('Feldgröße','Spielerzahl','Zeit','Material','Sonstiges') then
  return jsonb_build_object('code','invalid_category');
 end if;
 if v_contact is not null and char_length(v_contact) not between 3 and 200 then
  return jsonb_build_object('code','invalid_contact');
 end if;
 select count(*) into v_recent from public.exercise_reports r
 where r.created_by=v_uid and r.created_at>now()-interval '10 minutes';
 if v_recent>=5 then return jsonb_build_object('code','rate_limited'); end if;
 insert into public.exercise_reports(exercise_id,exercise_title,category,message,contact,workspace_id,created_by)
 values(p_exercise_id,v_title,v_category,v_message,v_contact,p_workspace,v_uid)
 returning id,created_at into v_id,v_created;
 return jsonb_build_object('code','created','id',v_id,'created_at',v_created,'exercise_title',v_title);
end $$;

revoke all on function public.create_exercise_report(text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.create_exercise_report(text,text,text,text,uuid) to authenticated;
