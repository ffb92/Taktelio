-- Versandprotokoll für App-Mails mit Doppelversand-Schutz.
--
-- Jede Mail trägt einen eindeutigen Schlüssel aus Termin, Vorfall-Typ,
-- Empfänger und Versionsstand. Vor dem Versand wird die Zeile atomar
-- beansprucht: Ein zweiter Aufruf mit demselben Schlüssel insertet nicht
-- erneut, sondern liefert den Zustand der bestehenden Zeile.
--
-- Zugriff nur über die beiden Gate-Funktionen mit dem Servergeheimnis
-- (AI_LIMIT_SECRET, Hash in private.ai_gate_config). Direkte Tabellenrechte
-- gibt es nicht; Empfängeradressen bleiben damit außerhalb der API.
--
-- Fehlgeschlagene Versände lassen sich durch einen erneuten Aufruf mit
-- demselben Schlüssel wiederholen, höchstens fünf Versuche je Schlüssel.
-- Eine seit über fünf Minuten offene Zeile gilt als abgebrochener Versuch
-- und darf neu beansprucht werden.

create table public.mail_log (
 id uuid primary key default gen_random_uuid(),
 dedup_key text not null unique check(dedup_key ~ '^[a-f0-9]{64}$'),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 event_id uuid references public.events(id) on delete set null,
 template text not null check(template ~ '^[a-z][a-z0-9_]{1,40}$'),
 recipient text not null check(length(recipient) between 3 and 254),
 status text not null default 'pending' check(status in ('pending','sent','failed')),
 attempts integer not null default 1 check(attempts between 1 and 5),
 last_error text check(last_error is null or length(last_error)<=300),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 sent_at timestamptz
);
create index mail_log_workspace_created on public.mail_log(workspace_id,created_at desc);
create index mail_log_event on public.mail_log(event_id);
alter table public.mail_log enable row level security;
revoke all on public.mail_log from public,anon,authenticated;

create or replace function private.mail_gate_ok(gate_secret text)
returns boolean language sql stable security definer set search_path='' as $$
 select gate_secret is not null and exists(
  select 1 from private.ai_gate_config c
  where c.secret_hash=encode(sha256(convert_to(gate_secret,'UTF8')),'hex')
 );
$$;

create or replace function private.mail_claim(
 p_dedup_key text,p_template text,p_recipient text,p_event uuid,p_workspace uuid,p_gate_secret text
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_row public.mail_log%rowtype; v_workspace uuid; v_attempts integer;
begin
 if not private.mail_gate_ok(p_gate_secret) then return jsonb_build_object('code','unavailable'); end if;
 if p_template is null or p_template !~ '^[a-z][a-z0-9_]{1,40}$' then return jsonb_build_object('code','invalid'); end if;
 if p_dedup_key is null or p_dedup_key !~ '^[a-f0-9]{64}$' then return jsonb_build_object('code','invalid'); end if;
 if p_recipient is null or length(trim(p_recipient)) not between 3 and 254 or position('@' in p_recipient)=0 then
  return jsonb_build_object('code','invalid');
 end if;
 if p_event is not null then
  select e.workspace_id into v_workspace from public.events e where e.id=p_event;
  if v_workspace is null then return jsonb_build_object('code','invalid'); end if;
  if p_workspace is not null and p_workspace<>v_workspace then return jsonb_build_object('code','invalid'); end if;
 elsif left(p_template,6)='event_' then
  -- Termin-Mails brauchen einen existierenden Termin im richtigen Verein.
  return jsonb_build_object('code','invalid');
 else
  if p_workspace is null or not exists(select 1 from public.workspaces w where w.id=p_workspace) then
   return jsonb_build_object('code','invalid');
  end if;
  v_workspace:=p_workspace;
 end if;
 insert into public.mail_log(dedup_key,workspace_id,event_id,template,recipient)
 values(p_dedup_key,v_workspace,p_event,p_template,lower(trim(p_recipient)))
 on conflict(dedup_key) do nothing returning id into v_id;
 if v_id is not null then
  return jsonb_build_object('code','claimed','id',v_id,'attempt',1);
 end if;
 select * into v_row from public.mail_log where dedup_key=p_dedup_key for update;
 if v_row.id is null or v_row.workspace_id<>v_workspace then return jsonb_build_object('code','invalid'); end if;
 if v_row.status='sent' then return jsonb_build_object('code','sent'); end if;
 if v_row.status='failed' or (v_row.status='pending' and v_row.updated_at<now()-interval '5 minutes') then
  if v_row.attempts>=5 then return jsonb_build_object('code','exhausted'); end if;
  v_attempts:=v_row.attempts+1;
  update public.mail_log set status='pending',attempts=v_attempts,updated_at=now(),last_error=null where id=v_row.id;
  return jsonb_build_object('code','claimed','id',v_row.id,'attempt',v_attempts);
 end if;
 return jsonb_build_object('code','pending');
end $$;

create or replace function public.mail_claim(
 p_dedup_key text,p_template text,p_recipient text,p_event uuid,p_workspace uuid,p_gate_secret text
)
returns jsonb language sql security invoker set search_path='' as $$
 select private.mail_claim(p_dedup_key,p_template,p_recipient,p_event,p_workspace,p_gate_secret)
$$;

create or replace function private.mail_finish(p_id uuid,p_ok boolean,p_error text,p_gate_secret text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_row public.mail_log%rowtype;
begin
 if not private.mail_gate_ok(p_gate_secret) then return jsonb_build_object('code','unavailable'); end if;
 select * into v_row from public.mail_log where id=p_id for update;
 if v_row.id is null then return jsonb_build_object('code','invalid'); end if;
 if v_row.status<>'pending' then return jsonb_build_object('code','done'); end if;
 if p_ok then
  update public.mail_log set status='sent',sent_at=now(),updated_at=now(),last_error=null where id=p_id;
 else
  update public.mail_log set status='failed',updated_at=now(),
   last_error=left(coalesce(nullif(trim(p_error),''),'Versand fehlgeschlagen.'),300) where id=p_id;
 end if;
 return jsonb_build_object('code','ok');
end $$;

create or replace function public.mail_finish(p_id uuid,p_ok boolean,p_error text,p_gate_secret text)
returns jsonb language sql security invoker set search_path='' as $$
 select private.mail_finish(p_id,p_ok,p_error,p_gate_secret)
$$;

revoke all on function private.mail_gate_ok(text) from public,anon,authenticated;
revoke all on function private.mail_claim(text,text,text,uuid,uuid,text),public.mail_claim(text,text,text,uuid,uuid,text) from public,anon,authenticated;
revoke all on function private.mail_finish(uuid,boolean,text,text),public.mail_finish(uuid,boolean,text,text) from public,anon,authenticated;
grant execute on function private.mail_claim(text,text,text,uuid,uuid,text),public.mail_claim(text,text,text,uuid,uuid,text) to anon,authenticated;
grant execute on function private.mail_finish(uuid,boolean,text,text),public.mail_finish(uuid,boolean,text,text) to anon,authenticated;
