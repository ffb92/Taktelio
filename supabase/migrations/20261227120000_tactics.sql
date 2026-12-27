-- Taktikboard und Aufstellung. Sichtbarkeit wie training_plans:
-- Ersteller schreibt; Trainer derselben Mannschaft und Vereinsadmins lesen;
-- ohne Mannschaft privat. Eintraege gehoeren der Person (Kontoloeschung kaskadiert).
create table public.tactic_boards (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id),
 created_by uuid not null references auth.users(id) on delete cascade,
 name text not null check(char_length(name) between 1 and 80),
 team_id uuid references public.teams(id) on delete set null,
 formation text not null check(formation in ('4-4-2','4-3-3','3-5-2','4-2-3-1')),
 diagram jsonb not null check(jsonb_typeof(diagram)='object'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index tactic_boards_team_updated on public.tactic_boards(team_id,updated_at desc);
create index tactic_boards_workspace_owner on public.tactic_boards(workspace_id,created_by,updated_at desc);

create table public.lineups (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id),
 created_by uuid not null references auth.users(id) on delete cascade,
 name text not null check(char_length(name) between 1 and 80),
 team_id uuid references public.teams(id) on delete set null,
 formation text not null check(formation in ('4-4-2','4-3-3','3-5-2','4-2-3-1')),
 slots jsonb not null check(jsonb_typeof(slots)='array' and jsonb_array_length(slots)=11),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index lineups_team_updated on public.lineups(team_id,updated_at desc);
create index lineups_workspace_owner on public.lineups(workspace_id,created_by,updated_at desc);

alter table public.tactic_boards enable row level security;
alter table public.lineups enable row level security;
grant select,insert,delete on public.tactic_boards,public.lineups to authenticated;
grant update(name,team_id,formation,diagram,updated_at) on public.tactic_boards to authenticated;
grant update(name,team_id,formation,slots,updated_at) on public.lineups to authenticated;

-- Policies wie plan_read/plan_create/plan_update/plan_delete:
-- Lesen: Ersteller im eigenen Verein, Trainer der Mannschaft bei passendem Verein,
-- Vereinsadministratoren. Schreiben: nur der Ersteller, Teambezug nur eigene
-- Mannschaft oder Verein. Loeschen: nur der Ersteller.
create policy tactic_boards_read on public.tactic_boards for select to authenticated
 using(
  (created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())))
  or (team_id is not null and private.team_workspace(team_id)=workspace_id and private.is_team_coach(team_id))
  or private.is_workspace_admin(workspace_id)
 );

create policy tactic_boards_create on public.tactic_boards for insert to authenticated
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and (team_id is null or (private.team_workspace(team_id)=workspace_id
       and (private.is_team_coach(team_id) or private.is_workspace_admin(workspace_id))))
 );

create policy tactic_boards_update on public.tactic_boards for update to authenticated
 using(created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())))
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and (team_id is null or (private.team_workspace(team_id)=workspace_id
       and (private.is_team_coach(team_id) or private.is_workspace_admin(workspace_id))))
 );

create policy tactic_boards_delete on public.tactic_boards for delete to authenticated
 using(created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())));

create policy lineups_read on public.lineups for select to authenticated
 using(
  (created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())))
  or (team_id is not null and private.team_workspace(team_id)=workspace_id and private.is_team_coach(team_id))
  or private.is_workspace_admin(workspace_id)
 );

create policy lineups_create on public.lineups for insert to authenticated
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and (team_id is null or (private.team_workspace(team_id)=workspace_id
       and (private.is_team_coach(team_id) or private.is_workspace_admin(workspace_id))))
 );

create policy lineups_update on public.lineups for update to authenticated
 using(created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())))
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and (team_id is null or (private.team_workspace(team_id)=workspace_id
       and (private.is_team_coach(team_id) or private.is_workspace_admin(workspace_id))))
 );

create policy lineups_delete on public.lineups for delete to authenticated
 using(created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())));
