-- Scouting: Spielerprofil und datierte Notizen. Der Ersteller schreibt und
-- teilt per Mannschaft; Trainer der geteilten Mannschaft und Vereinsadmins
-- lesen. Eintraege gehoeren der Person (Kontoloeschung kaskadiert).
create table public.scouting_players (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id),
 created_by uuid not null references auth.users(id) on delete cascade,
 shared_team_id uuid references public.teams(id) on delete set null,
 name text not null check(char_length(name) between 1 and 120),
 birth_year smallint check(birth_year is null or birth_year between 1940 and 2100),
 position text not null default '' check(char_length(position)<=60),
 foot text not null default '' check(foot in ('','left','right','both')),
 height_cm smallint check(height_cm is null or height_cm between 100 and 250),
 current_club text not null default '' check(char_length(current_club)<=120),
 current_team text not null default '' check(char_length(current_team)<=80),
 phone text not null default '' check(char_length(phone)<=40),
 email text not null default '' check(char_length(email)<=120),
 social_media text not null default '' check(char_length(social_media)<=300),
 status text not null default 'new' check(status in ('new','watching','contact','trial','signed','declined')),
 rating smallint check(rating is null or rating between 1 and 5),
 source text not null default '' check(char_length(source)<=120),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index scouting_players_owner_updated on public.scouting_players(workspace_id,created_by,updated_at desc);
create index scouting_players_shared_updated on public.scouting_players(shared_team_id,updated_at desc);

create table public.scouting_notes (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id),
 player_id uuid not null references public.scouting_players(id) on delete cascade,
 created_by uuid not null references auth.users(id) on delete cascade,
 observed_on date not null default ((now() at time zone 'Europe/Berlin')::date)
  check(observed_on>=date '2020-01-01' and observed_on<=((now() at time zone 'Europe/Berlin')::date)),
 opponent text not null default '' check(char_length(opponent)<=120),
 note text not null default '' check(char_length(note)<=1000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index scouting_notes_player_date on public.scouting_notes(player_id,observed_on desc,created_at desc);

alter table public.scouting_players enable row level security;
alter table public.scouting_notes enable row level security;
revoke all on public.scouting_players, public.scouting_notes from public,anon,authenticated;
grant select,insert,delete on public.scouting_players,public.scouting_notes to authenticated;
grant update(name,birth_year,position,foot,height_cm,current_club,current_team,phone,email,social_media,status,rating,source,shared_team_id,updated_at) on public.scouting_players to authenticated;
grant update(observed_on,opponent,note,updated_at) on public.scouting_notes to authenticated;

create policy scouting_players_read on public.scouting_players for select to authenticated
 using(
  (created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())))
  or (shared_team_id is not null and private.team_workspace(shared_team_id)=workspace_id and private.is_team_coach(shared_team_id))
  or private.is_workspace_admin(workspace_id)
 );

create policy scouting_players_create on public.scouting_players for insert to authenticated
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and (shared_team_id is null or (private.team_workspace(shared_team_id)=workspace_id
       and (private.is_team_coach(shared_team_id) or private.is_workspace_admin(workspace_id))))
 );

create policy scouting_players_update on public.scouting_players for update to authenticated
 using(created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())))
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and (shared_team_id is null or (private.team_workspace(shared_team_id)=workspace_id
       and (private.is_team_coach(shared_team_id) or private.is_workspace_admin(workspace_id))))
 );

create policy scouting_players_delete on public.scouting_players for delete to authenticated
 using(created_by=(select auth.uid()) and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid())));

create policy scouting_notes_read on public.scouting_notes for select to authenticated
 using(exists(select 1 from public.scouting_players p where p.id=scouting_notes.player_id and p.workspace_id=scouting_notes.workspace_id));

create policy scouting_notes_create on public.scouting_notes for insert to authenticated
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and exists(select 1 from public.scouting_players p where p.id=scouting_notes.player_id and p.workspace_id=scouting_notes.workspace_id and p.created_by=(select auth.uid()))
 );

create policy scouting_notes_update on public.scouting_notes for update to authenticated
 using(created_by=(select auth.uid()) and exists(select 1 from public.scouting_players p where p.id=scouting_notes.player_id and p.workspace_id=scouting_notes.workspace_id and p.created_by=(select auth.uid())))
 with check(created_by=(select auth.uid()) and exists(select 1 from public.scouting_players p where p.id=scouting_notes.player_id and p.workspace_id=scouting_notes.workspace_id and p.created_by=(select auth.uid())));

create policy scouting_notes_delete on public.scouting_notes for delete to authenticated
 using(created_by=(select auth.uid()) and exists(select 1 from public.scouting_players p where p.id=scouting_notes.player_id and p.workspace_id=scouting_notes.workspace_id and p.created_by=(select auth.uid())));
