-- Mannschaftskasse: Beitraege mit Zahlungsstand je Kaderspieler, Ein-/Ausgaben
-- und Kassenwarte je Mannschaft.
--
-- Lesen und Schreiben duerfen Vereinsadmins, der Trainer der Mannschaft
-- (team_members.role='coach') und der Kassenwart der Mannschaft
-- (team_treasurers). Die Berechtigung haengt nur an der Mannschaft, nicht an
-- memberships.role. Spieler lesen ausschliesslich ihren eigenen Zahlungsstand.
-- Beitraege und Eintraege sind Vereinsdaten: created_by bleibt bei
-- Kontoloeschung als null erhalten, Chargen und Kassenwart-Zuordnungen
-- kaskadieren.

create table public.team_fees (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 team_id uuid not null,
 title text not null check(char_length(title) between 1 and 120),
 amount_cents integer not null check(amount_cents>0 and amount_cents<=100000000),
 season text not null default '' check(char_length(season)<=20),
 due_on date,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(team_id,workspace_id) references public.teams(id,workspace_id) on delete cascade
);
create index team_fees_team on public.team_fees(team_id,created_at desc);

create table public.team_fee_charges (
 fee_id uuid not null references public.team_fees(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'open' check(status in ('open','paid','waived')),
 paid_on date,
 note text not null default '' check(char_length(note)<=200),
 updated_at timestamptz not null default now(),
 primary key(fee_id,user_id)
);
create index team_fee_charges_user on public.team_fee_charges(user_id);

create table public.team_cash_entries (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 team_id uuid not null,
 kind text not null check(kind in ('income','expense')),
 amount_cents integer not null check(amount_cents>0 and amount_cents<=100000000),
 entry_date date not null default ((now() at time zone 'Europe/Berlin')::date),
 description text not null check(char_length(description) between 1 and 200),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(team_id,workspace_id) references public.teams(id,workspace_id) on delete cascade
);
create index team_cash_entries_team on public.team_cash_entries(team_id,entry_date desc);

create table public.team_treasurers (
 team_id uuid not null references public.teams(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 primary key(team_id,user_id)
);
create index team_treasurers_user on public.team_treasurers(user_id);

alter table public.team_fees enable row level security;
alter table public.team_fee_charges enable row level security;
alter table public.team_cash_entries enable row level security;
alter table public.team_treasurers enable row level security;
revoke all on public.team_fees,public.team_fee_charges,public.team_cash_entries,public.team_treasurers from public,anon,authenticated;
grant select,insert,delete on public.team_fees,public.team_cash_entries,public.team_treasurers to authenticated;
grant select on public.team_fee_charges to authenticated;
grant update(title,amount_cents,season,due_on,updated_at) on public.team_fees to authenticated;
grant update(status,paid_on,note,updated_at) on public.team_fee_charges to authenticated;
grant update(kind,amount_cents,entry_date,description,updated_at) on public.team_cash_entries to authenticated;

-- 1. Hilfsfunktionen. Security definer, damit Policies nicht rekursiv auf
-- team_fees oder team_treasurers zugreifen muessen.
create or replace function private.is_team_treasurer(tid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.team_treasurers where team_id=tid and user_id=auth.uid())
$$;

create or replace function private.can_manage_team_cash(tid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select private.is_workspace_admin(private.team_workspace(tid))
  or private.is_team_coach(tid)
  or private.is_team_treasurer(tid)
$$;

create or replace function private.can_manage_fee(p_fee uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select private.can_manage_team_cash(team_id) from public.team_fees where id=p_fee),false)
$$;

-- 2. Beitrag samt Zuordnung an alle Kaderspieler in einer Transaktion.
create or replace function private.create_team_fee(p_team uuid,p_title text,p_amount_cents integer,p_season text,p_due_on date)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_ws uuid; v_fee uuid;
begin
 if auth.uid() is null then raise exception 'Bitte anmelden.'; end if;
 if not private.can_manage_team_cash(p_team) then
  raise exception 'Keine Berechtigung für diese Mannschaft.';
 end if;
 select private.team_workspace(p_team) into v_ws;
 if v_ws is null then raise exception 'Mannschaft nicht gefunden.'; end if;
 insert into public.team_fees(workspace_id,team_id,title,amount_cents,season,due_on,created_by)
  values(v_ws,p_team,p_title,p_amount_cents,coalesce(p_season,''),p_due_on,auth.uid())
  returning id into v_fee;
 insert into public.team_fee_charges(fee_id,user_id)
  select v_fee,tm.user_id from public.team_members tm
  where tm.team_id=p_team and tm.role='player'
  on conflict do nothing;
 return v_fee;
end $$;

-- 3. Eigener Zahlungsstand fuer jede angemeldete Person.
create or replace function private.my_cash_charges(p_workspace uuid)
returns table(fee_id uuid,title text,team_name text,season text,amount_cents integer,due_on date,status text,paid_on date)
language sql stable security definer set search_path='' as $$
 select c.fee_id,f.title,t.name,f.season,f.amount_cents,f.due_on,c.status,c.paid_on
 from public.team_fee_charges c
 join public.team_fees f on f.id=c.fee_id
 join public.teams t on t.id=f.team_id
 where c.user_id=auth.uid() and f.workspace_id=p_workspace
 order by f.due_on nulls last,f.created_at desc
$$;

revoke all on function private.is_team_treasurer(uuid),private.can_manage_team_cash(uuid),private.can_manage_fee(uuid) from public,anon;
grant execute on function private.is_team_treasurer(uuid),private.can_manage_team_cash(uuid),private.can_manage_fee(uuid) to authenticated;
revoke all on function private.create_team_fee(uuid,text,integer,text,date),private.my_cash_charges(uuid) from public,anon;
grant execute on function private.create_team_fee(uuid,text,integer,text,date),private.my_cash_charges(uuid) to authenticated;

create or replace function public.create_team_fee(p_team uuid,p_title text,p_amount_cents integer,p_season text,p_due_on date)
returns uuid language sql security invoker set search_path='' as $$
 select private.create_team_fee(p_team,p_title,p_amount_cents,p_season,p_due_on)
$$;

create or replace function public.my_cash_charges(p_workspace uuid)
returns table(fee_id uuid,title text,team_name text,season text,amount_cents integer,due_on date,status text,paid_on date)
language sql stable security invoker set search_path='' as $$
 select * from private.my_cash_charges(p_workspace)
$$;

revoke all on function public.create_team_fee(uuid,text,integer,text,date),public.my_cash_charges(uuid) from public,anon;
grant execute on function public.create_team_fee(uuid,text,integer,text,date),public.my_cash_charges(uuid) to authenticated;

-- 4. Policies.
create policy team_fees_read on public.team_fees for select to authenticated
 using(private.can_manage_team_cash(team_id));

create policy team_fees_create on public.team_fees for insert to authenticated
 with check(private.can_manage_team_cash(team_id) and workspace_id=private.team_workspace(team_id));

create policy team_fees_update on public.team_fees for update to authenticated
 using(private.can_manage_team_cash(team_id))
 with check(private.can_manage_team_cash(team_id));

create policy team_fees_delete on public.team_fees for delete to authenticated
 using(private.can_manage_team_cash(team_id));

create policy team_fee_charges_read on public.team_fee_charges for select to authenticated
 using(user_id=(select auth.uid()) or private.can_manage_fee(fee_id));

create policy team_fee_charges_update on public.team_fee_charges for update to authenticated
 using(private.can_manage_fee(fee_id))
 with check(private.can_manage_fee(fee_id));

create policy team_cash_entries_read on public.team_cash_entries for select to authenticated
 using(private.can_manage_team_cash(team_id));

create policy team_cash_entries_create on public.team_cash_entries for insert to authenticated
 with check(private.can_manage_team_cash(team_id) and workspace_id=private.team_workspace(team_id));

create policy team_cash_entries_update on public.team_cash_entries for update to authenticated
 using(private.can_manage_team_cash(team_id))
 with check(private.can_manage_team_cash(team_id));

create policy team_cash_entries_delete on public.team_cash_entries for delete to authenticated
 using(private.can_manage_team_cash(team_id));

create policy team_treasurers_read on public.team_treasurers for select to authenticated
 using(user_id=(select auth.uid()) or private.can_manage_team_cash(team_id));

create policy team_treasurers_create on public.team_treasurers for insert to authenticated
 with check(
  private.is_workspace_admin(private.team_workspace(team_id))
  and private.is_workspace_member(private.team_workspace(team_id),team_treasurers.user_id)
 );

create policy team_treasurers_delete on public.team_treasurers for delete to authenticated
 using(private.is_workspace_admin(private.team_workspace(team_id)));
