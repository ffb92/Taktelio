-- Co-Trainer: Chatverlauf. Unterhaltungen und Nachrichten gehoeren der Person
-- (Kontoloeschung kaskadiert). RLS laesst nur die eigenen Zeilen zu; die
-- Unterhaltung muss im Verein eines Mitglieds liegen. Vereinsloeschung nimmt
-- die Unterhaltungen mit, Mannschaftsloeschung leert team_id.
create table public.coach_conversations (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 team_id uuid references public.teams(id) on delete set null,
 title text not null check(char_length(title) between 1 and 120),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index coach_conversations_user on public.coach_conversations(user_id, updated_at desc);

create table public.coach_messages (
 id uuid primary key default gen_random_uuid(),
 conversation_id uuid not null references public.coach_conversations(id) on delete cascade,
 role text not null check(role in ('user','assistant')),
 content text not null check(char_length(content)<=12000),
 proposal jsonb,
 proposal_status text not null default 'open' check(proposal_status in ('open','applied','discarded')),
 input_tokens integer,
 output_tokens integer,
 cost_microusd bigint,
 created_at timestamptz not null default now(),
 check(proposal_status='open' or proposal is not null)
);
create index coach_messages_conversation on public.coach_messages(conversation_id, created_at);

alter table public.coach_conversations enable row level security;
alter table public.coach_messages enable row level security;
revoke all on public.coach_conversations,public.coach_messages from public,anon,authenticated;
grant select,insert,update,delete on public.coach_conversations,public.coach_messages to authenticated;

create policy coach_conversations_select on public.coach_conversations for select to authenticated
 using(user_id=(select auth.uid()));

create policy coach_conversations_insert on public.coach_conversations for insert to authenticated
 with check(user_id=(select auth.uid()) and workspace_id in (select workspace_id from public.memberships where user_id=(select auth.uid())));

create policy coach_conversations_update on public.coach_conversations for update to authenticated
 using(user_id=(select auth.uid()))
 with check(user_id=(select auth.uid()) and workspace_id in (select workspace_id from public.memberships where user_id=(select auth.uid())));

create policy coach_conversations_delete on public.coach_conversations for delete to authenticated
 using(user_id=(select auth.uid()));

create policy coach_messages_select on public.coach_messages for select to authenticated
 using(exists(select 1 from public.coach_conversations c where c.id=conversation_id and c.user_id=(select auth.uid())));

create policy coach_messages_insert on public.coach_messages for insert to authenticated
 with check(exists(select 1 from public.coach_conversations c where c.id=conversation_id and c.user_id=(select auth.uid())));

create policy coach_messages_update on public.coach_messages for update to authenticated
 using(exists(select 1 from public.coach_conversations c where c.id=conversation_id and c.user_id=(select auth.uid())))
 with check(exists(select 1 from public.coach_conversations c where c.id=conversation_id and c.user_id=(select auth.uid())));

create policy coach_messages_delete on public.coach_messages for delete to authenticated
 using(exists(select 1 from public.coach_conversations c where c.id=conversation_id and c.user_id=(select auth.uid())));
