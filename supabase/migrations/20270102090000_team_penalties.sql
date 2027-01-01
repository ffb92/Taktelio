-- Strafen: Strafenkatalog je Mannschaft und vergebene Strafen mit
-- Zahlungsstand je Spieler.
--
-- Lesen und Schreiben duerfen laut zentraler Rechtepruefung alle mit
-- cash.write je Mannschaft: Vereinsadmin, Trainer der Mannschaft
-- (team_members.role='coach') und Kassenwarte ueber team_permissions
-- (private.can_manage_team_cash aus 20270101130000_berechtigungen.sql).
-- Spieler lesen ausschliesslich ihre eigenen Strafen. Der Katalog ist nur
-- fuer Kassenberechtigte sichtbar. Strafen und Katalog sind Vereinsdaten:
-- created_by bleibt bei Kontoloeschung als null erhalten, Strafen einer
-- Person kaskadieren mit dem Konto. Katalog loeschen setzt bei vergebenen
-- Strafen nur catalog_id auf null, Titel und Betrag bleiben stehen.

create table public.team_penalty_catalog (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 team_id uuid not null,
 title text not null check(char_length(title) between 1 and 120),
 amount_cents integer not null check(amount_cents>0 and amount_cents<=100000000),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(team_id,workspace_id) references public.teams(id,workspace_id) on delete cascade
);
create index team_penalty_catalog_team on public.team_penalty_catalog(team_id);

create table public.team_penalties (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 team_id uuid not null,
 catalog_id uuid references public.team_penalty_catalog(id) on delete set null,
 user_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(char_length(title) between 1 and 120),
 amount_cents integer not null check(amount_cents>0 and amount_cents<=100000000),
 status text not null default 'open' check(status in ('open','paid','waived')),
 paid_on date,
 note text not null default '' check(char_length(note)<=200),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(team_id,workspace_id) references public.teams(id,workspace_id) on delete cascade
);
create index team_penalties_team on public.team_penalties(team_id,created_at desc);
create index team_penalties_user on public.team_penalties(user_id);

alter table public.team_penalty_catalog enable row level security;
alter table public.team_penalties enable row level security;
revoke all on public.team_penalty_catalog,public.team_penalties from public,anon,authenticated;
grant select,insert,delete on public.team_penalty_catalog,public.team_penalties to authenticated;
grant update(title,amount_cents,updated_at) on public.team_penalty_catalog to authenticated;
grant update(title,amount_cents,status,paid_on,note,updated_at) on public.team_penalties to authenticated;

-- 1. Eigene Strafen fuer jede angemeldete Person.
create or replace function private.my_cash_penalties(p_workspace uuid)
returns table(id uuid,title text,team_name text,amount_cents integer,status text,paid_on date,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select p.id,p.title,t.name,p.amount_cents,p.status,p.paid_on,p.created_at
 from public.team_penalties p
 join public.teams t on t.id=p.team_id
 where p.user_id=auth.uid() and p.workspace_id=p_workspace
 order by p.created_at desc,p.id
$$;

revoke all on function private.my_cash_penalties(uuid) from public,anon;
grant execute on function private.my_cash_penalties(uuid) to authenticated;

create or replace function public.my_cash_penalties(p_workspace uuid)
returns table(id uuid,title text,team_name text,amount_cents integer,status text,paid_on date,created_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select * from private.my_cash_penalties(p_workspace)
$$;

revoke all on function public.my_cash_penalties(uuid) from public,anon;
grant execute on function public.my_cash_penalties(uuid) to authenticated;

-- 2. Policies.
create policy team_penalty_catalog_read on public.team_penalty_catalog for select to authenticated
 using(private.can_manage_team_cash(team_id));

create policy team_penalty_catalog_create on public.team_penalty_catalog for insert to authenticated
 with check(private.can_manage_team_cash(team_id));

create policy team_penalty_catalog_update on public.team_penalty_catalog for update to authenticated
 using(private.can_manage_team_cash(team_id))
 with check(private.can_manage_team_cash(team_id));

create policy team_penalty_catalog_delete on public.team_penalty_catalog for delete to authenticated
 using(private.can_manage_team_cash(team_id));

create policy team_penalties_read on public.team_penalties for select to authenticated
 using(private.can_manage_team_cash(team_id) or user_id=(select auth.uid()));

create policy team_penalties_create on public.team_penalties for insert to authenticated
 with check(private.can_manage_team_cash(team_id) and workspace_id=private.team_workspace(team_id));

create policy team_penalties_update on public.team_penalties for update to authenticated
 using(private.can_manage_team_cash(team_id))
 with check(private.can_manage_team_cash(team_id));

create policy team_penalties_delete on public.team_penalties for delete to authenticated
 using(private.can_manage_team_cash(team_id) and workspace_id=private.team_workspace(team_id));
