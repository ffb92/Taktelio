-- Scouting: Beobachtungen (Datum, Gegner, Freitext) je Mannschaft.
-- Grundlage: docs/scouting-beobachtungen-spezifikation.md §2 bis §6.
-- Rechte: Coach der Mannschaft (team_members.role='coach') und Vereinsadministration
-- (memberships.role in owner/admin), durchgesetzt über RLS und Spaltenrechte.
-- Aufbewahrung: harte Löschung 12 Monate nach Erstellung (delete_after).

create table public.scouting_observations (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 team_id uuid not null,
 observed_on date not null default ((now() at time zone 'Europe/Berlin')::date),
 opponent text not null default '' check(char_length(opponent)<=120),
 note text not null default '' check(char_length(note)<=1000),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 delete_after timestamptz not null,
 foreign key(team_id,workspace_id) references public.teams(id,workspace_id) on delete cascade,
 check(observed_on>=date '2020-01-01')
);
create index scouting_observations_team_date on public.scouting_observations(team_id,observed_on desc,created_at desc);
create index scouting_observations_workspace_date on public.scouting_observations(workspace_id,observed_on desc,created_at desc);
create index scouting_observations_delete_after on public.scouting_observations(delete_after);

alter table public.scouting_observations enable row level security;
revoke all on public.scouting_observations from public,anon,authenticated;
grant select on public.scouting_observations to authenticated;
grant insert(workspace_id,team_id,created_by,observed_on,opponent,note) on public.scouting_observations to authenticated;
-- Spaltenrecht sperrt team_id, workspace_id, created_by, created_at, updated_at und delete_after.
grant update(observed_on,opponent,note) on public.scouting_observations to authenticated;
grant delete on public.scouting_observations to authenticated;

create policy scouting_observation_read on public.scouting_observations for select to authenticated
 using((private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id)) and delete_after>now());
create policy scouting_observation_create on public.scouting_observations for insert to authenticated
 with check(created_by=(select auth.uid()) and (private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id)));
create policy scouting_observation_update on public.scouting_observations for update to authenticated
 using((private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id)) and delete_after>now())
 with check(private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id));
create policy scouting_observation_delete on public.scouting_observations for delete to authenticated
 using(private.is_workspace_admin(workspace_id) or private.is_team_coach(team_id));

-- Frist, Datumsgrenzen und Unveränderlichkeit. delete_after hat keinen Default
-- und ist nicht von außen schreibbar; es entsteht ausschließlich hier.
create or replace function private.guard_scouting_observation() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.observed_on<date '2020-01-01' or new.observed_on>(now() at time zone 'Europe/Berlin')::date then
  raise exception 'Ungültiges Beobachtungsdatum.' using errcode='23514';
 end if;
 if tg_op='INSERT' then
  new.delete_after:=new.created_at+interval '12 months';
  new.updated_at:=new.created_at;
 else
  if new.created_at is distinct from old.created_at
   or new.workspace_id is distinct from old.workspace_id
   or new.team_id is distinct from old.team_id
   or new.delete_after is distinct from old.delete_after
   or (new.created_by is distinct from old.created_by and new.created_by is not null) then
   raise exception 'Unveränderliches Feld einer Beobachtung.' using errcode='42501';
  end if;
  new.updated_at:=now();
 end if;
 return new;
end $$;
create trigger scouting_observation_guard before insert or update on public.scouting_observations
 for each row execute function private.guard_scouting_observation();

-- Liste mit Suche (nur note), Gegnerfilter (nur opponent), Mannschaftsfilter
-- und Sortierung. security invoker, damit die RLS-Policies greifen.
create function public.search_scouting_observations(
 wid uuid, search text default '', opponent text default '', team uuid default null,
 sort text default 'datum_ab', page_offset integer default 0, page_limit integer default 50)
returns table(id uuid, team_id uuid, team_name text, observed_on date, opponent text, note text,
 created_by uuid, created_at timestamptz, updated_at timestamptz, delete_after timestamptz)
language sql stable security invoker set search_path='' as $$
 with term as (select lower(btrim(coalesce(search,''))) as q, lower(btrim(coalesce(opponent,''))) as g)
 select o.id,o.team_id,t.name,o.observed_on,o.opponent,o.note,o.created_by,o.created_at,o.updated_at,o.delete_after
 from public.scouting_observations o
 join public.teams t on t.id=o.team_id
 cross join term
 where o.workspace_id=wid
  and o.delete_after>now()
  and (team is null or o.team_id=team)
  and (term.q='' or strpos(lower(o.note),term.q)>0)
  and (term.g='' or strpos(lower(o.opponent),term.g)>0)
 order by
  case when sort='datum_auf' then o.observed_on end asc,
  case when sort not in ('datum_auf','erstellt_neu') then o.observed_on end desc,
  case when sort='erstellt_neu' then o.created_at end desc,
  case when sort<>'erstellt_neu' then o.created_at end desc,
  o.id
 limit greatest(1,least(coalesce(page_limit,50),100))
 offset greatest(0,coalesce(page_offset,0))
$$;
revoke all on function public.search_scouting_observations(uuid,text,text,uuid,text,integer,integer) from public,anon;
grant execute on function public.search_scouting_observations(uuid,text,text,uuid,text,integer,integer) to authenticated;

-- Wöchentlicher Löschjob (Host-Cron, service_role): entfernt abgelaufene Zeilen.
-- Der öffentliche Wrapper ist security invoker und nur für service_role aufrufbar.
create or replace function private.purge_expired_scouting_observations() returns integer
language plpgsql security definer set search_path='' as $$
declare removed integer;
begin
 delete from public.scouting_observations where delete_after<=now();
 get diagnostics removed = row_count;
 return removed;
end $$;
create function public.purge_expired_scouting_observations() returns integer
language sql security invoker set search_path='' as $$ select private.purge_expired_scouting_observations() $$;
revoke all on function private.purge_expired_scouting_observations(),public.purge_expired_scouting_observations() from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_roles where rolname='service_role') then
  grant usage on schema private to service_role;
  grant execute on function private.purge_expired_scouting_observations(),public.purge_expired_scouting_observations() to service_role;
 end if;
end $$;
