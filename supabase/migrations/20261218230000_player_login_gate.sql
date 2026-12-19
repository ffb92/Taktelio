-- Anmeldelink (Magic Link) für Spielerkonten.
--
-- Spieler melden sich mit ihrer E-Mail-Adresse an und bekommen einen
-- Einmal-Link. Trainer- und Adminkonten bleiben beim Passwort-Login.
--
-- public.player_login_gate entscheidet, ob eine Adresse einen Link bekommen
-- darf: nur reine Spielerkonten oder neue Konten mit gültiger Spieler-
-- Einladung. Konten mit Trainer-, Admin- oder Inhaberrolle, unbekannte
-- Adressen und gelöschte Konten erhalten keinen Link.
--
-- Anfragen werden je E-Mail und je IP begrenzt (höchstens eine Anfrage je
-- 60 Sekunden, drei je E-Mail in 15 Minuten, zehn je IP in 15 Minuten).
-- Gespeichert werden ausschließlich Hashes: die E-Mail mit dem Servergeheimnis
-- gepeffert, die IP ebenfalls. Klartextadressen und IPs landen nicht in der
-- Tabelle. Direkter Tabellenzugriff ist für anon und authenticated gesperrt;
-- die Funktion verlangt das Servergeheimnis (AI_LIMIT_SECRET, Hash in
-- private.ai_gate_config) wie public.mail_claim.

create table public.player_login_requests (
 id bigint generated always as identity primary key,
 email_hash text not null check(email_hash ~ '^[a-f0-9]{64}$'),
 ip_hash text not null check(ip_hash ~ '^[a-f0-9]{64}$'),
 outcome text not null check(outcome in ('allowed_new','allowed_existing','unknown','password_only','invite_mismatch','invite_invalid')),
 created_at timestamptz not null default now()
);
create index player_login_requests_email on public.player_login_requests(email_hash,created_at desc);
create index player_login_requests_ip on public.player_login_requests(ip_hash,created_at desc);
create index player_login_requests_created on public.player_login_requests(created_at);
alter table public.player_login_requests enable row level security;
revoke all on public.player_login_requests from public,anon,authenticated;

create or replace function private.player_login_gate(
 p_email text,p_ip_hash text,p_invite text,p_gate_secret text
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_email text:=lower(btrim(coalesce(p_email,'')));
 v_secret text:=coalesce(p_gate_secret,'');
 v_email_hash text;
 v_uid uuid;
 v_deleted boolean:=false;
 v_has_membership boolean:=false;
 v_privileged boolean:=false;
 v_invite_state text:='none';
 v_inv public.club_invitations%rowtype;
 v_code text;
 v_email_recent integer;
 v_ip_recent integer;
 v_last_email timestamptz;
 v_oldest_email timestamptz;
 v_oldest_ip timestamptz;
 v_retry integer:=0;
begin
 if not private.mail_gate_ok(p_gate_secret) then return jsonb_build_object('code','unavailable'); end if;
 if v_email='' or length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
  return jsonb_build_object('code','invalid_email');
 end if;
 if p_ip_hash is null or p_ip_hash !~ '^[a-f0-9]{64}$' then return jsonb_build_object('code','invalid'); end if;

 v_email_hash:=encode(sha256(convert_to('player-email:'||v_email||':'||v_secret,'UTF8')),'hex');

 -- Sperren je E-Mail und IP, damit parallele Anfragen die Grenze nicht umgehen.
 perform pg_advisory_xact_lock(hashtext('player_email:'||v_email_hash));
 perform pg_advisory_xact_lock(hashtext('player_ip:'||p_ip_hash));

 -- Alte Nachweise regelmäßig aufräumen; die Tabelle bleibt klein.
 delete from public.player_login_requests where created_at < now()-interval '1 day';

 select count(*),min(created_at) into v_email_recent,v_oldest_email
  from public.player_login_requests
  where email_hash=v_email_hash and created_at > now()-interval '15 minutes';
 select max(created_at) into v_last_email
  from public.player_login_requests where email_hash=v_email_hash;
 select count(*),min(created_at) into v_ip_recent,v_oldest_ip
  from public.player_login_requests
  where ip_hash=p_ip_hash and created_at > now()-interval '15 minutes';

 if v_last_email is not null and v_last_email > now()-interval '60 seconds' then
  v_retry:=greatest(v_retry,ceil(extract(epoch from (v_last_email+interval '60 seconds'-now())))::int);
 end if;
 if v_email_recent>=3 and v_oldest_email is not null then
  v_retry:=greatest(v_retry,ceil(extract(epoch from (v_oldest_email+interval '15 minutes'-now())))::int);
 end if;
 if v_ip_recent>=10 and v_oldest_ip is not null then
  v_retry:=greatest(v_retry,ceil(extract(epoch from (v_oldest_ip+interval '15 minutes'-now())))::int);
 end if;
 if v_retry>0 then
  return jsonb_build_object('code','rate_limited','retry_after',greatest(v_retry,1));
 end if;

 -- Einladung: nur offene Spieler-Einladungen zählen. Abgelaufene, widerrufene,
 -- verwendete oder Trainer-Einladungen bleiben 'invalid', fremde Adressen
 -- 'mismatch'. Die eingeladene Adresse selbst wird nicht ausgegeben.
 if p_invite is not null and p_invite<>'' then
  if p_invite !~ '^[a-f0-9-]{72}$' then
   v_invite_state:='invalid';
  else
   select * into v_inv from public.club_invitations
    where token_hash=encode(sha256(convert_to(p_invite,'UTF8')),'hex');
   if v_inv.id is null or v_inv.revoked_at is not null or v_inv.accepted_at is not null
    or v_inv.expires_at<=now() or v_inv.role<>'player' then
    v_invite_state:='invalid';
   elsif lower(v_inv.email)<>v_email then
    v_invite_state:='mismatch';
   else
    v_invite_state:='valid';
   end if;
  end if;
 end if;

 select u.id,(u.raw_user_meta_data->>'taktelio_deleted_at') is not null into v_uid,v_deleted
  from auth.users u where lower(u.email)=v_email limit 1;

 if v_uid is not null and v_deleted then
  -- Weich gelöschte Konten bekommen keinen neuen Link.
  v_code:='unknown';
 elsif v_uid is not null then
  select exists(select 1 from public.memberships m where m.user_id=v_uid),
         exists(select 1 from public.memberships m where m.user_id=v_uid and m.role<>'player')
   into v_has_membership,v_privileged;
  if v_privileged then
   v_code:='password_only';
  elsif v_has_membership or v_invite_state='valid' then
   v_code:='allowed_existing';
  elsif v_invite_state='mismatch' then
   v_code:='invite_mismatch';
  elsif v_invite_state='invalid' then
   v_code:='invite_invalid';
  else
   -- Konto ohne Verein (etwa Trainer vor dem ersten Verein): Passwort-Login.
   v_code:='password_only';
  end if;
 else
  v_code:=case v_invite_state
   when 'valid' then 'allowed_new'
   when 'mismatch' then 'invite_mismatch'
   when 'invalid' then 'invite_invalid'
   else 'unknown'
  end;
 end if;

 insert into public.player_login_requests(email_hash,ip_hash,outcome) values(v_email_hash,p_ip_hash,v_code);
 return jsonb_build_object('code',v_code,'invite_ok',v_invite_state='valid');
end $$;

create or replace function public.player_login_gate(
 p_email text,p_ip_hash text,p_invite text,p_gate_secret text
)
returns jsonb language sql security invoker set search_path='' as $$
 select private.player_login_gate(p_email,p_ip_hash,p_invite,p_gate_secret)
$$;

revoke all on function private.player_login_gate(text,text,text,text),public.player_login_gate(text,text,text,text) from public,authenticated;
grant execute on function private.player_login_gate(text,text,text,text),public.player_login_gate(text,text,text,text) to anon;
