begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('50000000-0000-4000-8000-000000000001','pia@example.invalid',now(),'{}'),
('50000000-0000-4000-8000-000000000002','coach@example.invalid',now(),'{}'),
('50000000-0000-4000-8000-000000000003','neu@example.invalid',now(),'{}'),
('50000000-0000-4000-8000-000000000004','geloescht@example.invalid',now(),'{"taktelio_deleted_at":"2026-12-01T00:00:00Z"}'),
('50000000-0000-4000-8000-000000000005','ohne@example.invalid',now(),'{}');

insert into public.workspaces(id,name,owner_id) values
('60000000-0000-4000-8000-000000000001','Club', '50000000-0000-4000-8000-000000000002');
insert into public.memberships(workspace_id,user_id,role) values
('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','owner'),
('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','player');
insert into public.teams(id,workspace_id,name,created_by) values
('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','U13','50000000-0000-4000-8000-000000000002');

-- offene Spieler-Einladungen für neu@example.invalid (Konto ohne Verein) und
-- frisch@example.invalid (neue Adresse), abgelaufene für spaet@example.invalid,
-- offene Trainer-Einladung für trainer-neu@example.invalid
insert into public.club_invitations(workspace_id,email,token_hash,created_by,role,team_id) values
('60000000-0000-4000-8000-000000000001','neu@example.invalid',encode(sha256(convert_to(repeat('e',72),'UTF8')),'hex'),'50000000-0000-4000-8000-000000000002','player','70000000-0000-4000-8000-000000000001'),
('60000000-0000-4000-8000-000000000001','frisch@example.invalid',encode(sha256(convert_to(repeat('9',72),'UTF8')),'hex'),'50000000-0000-4000-8000-000000000002','player','70000000-0000-4000-8000-000000000001'),
('60000000-0000-4000-8000-000000000001','spaet@example.invalid',encode(sha256(convert_to(repeat('f',72),'UTF8')),'hex'),'50000000-0000-4000-8000-000000000002','player','70000000-0000-4000-8000-000000000001'),
('60000000-0000-4000-8000-000000000001','trainer-neu@example.invalid',encode(sha256(convert_to(repeat('d',72),'UTF8')),'hex'),'50000000-0000-4000-8000-000000000002','trainer',null);
update public.club_invitations set expires_at=now()-interval '1 minute' where email='spaet@example.invalid';

insert into private.ai_gate_config(id,secret_hash) values(true,encode(sha256(convert_to('player-test-secret','UTF8')),'hex')) on conflict(id) do update set secret_hash=excluded.secret_hash;

-- Direkter Tabellenzugriff ist für anon gesperrt.
set local role anon;
do $$ begin
 begin perform count(*) from public.player_login_requests;raise exception 'TEST: anon read player_login_requests';exception when insufficient_privilege then null;end;
end $$;

-- Falsches Geheimnis und ungültige Adresse werden abgelehnt, ohne etwas zu speichern.
do $$ declare r jsonb; h text:=repeat('1',64); begin
 r:=public.player_login_gate('pia@example.invalid',h,null,'wrong-secret');
 if r->>'code'<>'unavailable' then raise exception 'TEST: wrong secret accepted %',r; end if;
 r:=public.player_login_gate('kein-at',h,null,'player-test-secret');
 if r->>'code'<>'invalid_email' then raise exception 'TEST: invalid email accepted %',r; end if;
 r:=public.player_login_gate('pia@example.invalid','kurz',null,'player-test-secret');
 if r->>'code'<>'invalid' then raise exception 'TEST: invalid ip hash accepted %',r; end if;
end $$;

-- Bestehendes Spielerkonto: Link erlaubt. Zweite Anfrage sofort wird begrenzt.
do $$ declare r jsonb; begin
 r:=public.player_login_gate('Pia@Example.invalid',repeat('2',64),null,'player-test-secret');
 if r->>'code'<>'allowed_existing' or (r->>'invite_ok')::boolean then raise exception 'TEST: existing player refused %',r; end if;
 r:=public.player_login_gate('pia@example.invalid',repeat('2',64),null,'player-test-secret');
 if r->>'code'<>'rate_limited' or (r->>'retry_after')::int not between 1 and 60 then raise exception 'TEST: immediate resend allowed %',r; end if;
end $$;

-- Neue Adresse mit gültiger Spieler-Einladung: Konto wird angelegt (allowed_new).
-- Falsche Adresse zur Einladung und abgelaufene Einladung werden getrennt gemeldet.
do $$ declare r jsonb; begin
 r:=public.player_login_gate('frisch@example.invalid',repeat('3',64),repeat('9',72),'player-test-secret');
 if r->>'code'<>'allowed_new' or not (r->>'invite_ok')::boolean then raise exception 'TEST: invited player refused %',r; end if;
 r:=public.player_login_gate('fremd@example.invalid',repeat('4',64),repeat('e',72),'player-test-secret');
 if r->>'code'<>'invite_mismatch' then raise exception 'TEST: foreign email accepted %',r; end if;
 r:=public.player_login_gate('spaet@example.invalid',repeat('5',64),repeat('f',72),'player-test-secret');
 if r->>'code'<>'invite_invalid' then raise exception 'TEST: expired invitation accepted %',r; end if;
 r:=public.player_login_gate('trainer-neu@example.invalid',repeat('6',64),repeat('d',72),'player-test-secret');
 if r->>'code'<>'invite_invalid' then raise exception 'TEST: trainer invitation opened player link %',r; end if;
end $$;

-- Unbekannte Adresse, Trainer/Admin, Konto ohne Verein und gelöschtes Konto erhalten keinen Link.
do $$ declare r jsonb; begin
 r:=public.player_login_gate('niemand@example.invalid',repeat('7',64),null,'player-test-secret');
 if r->>'code'<>'unknown' then raise exception 'TEST: unknown email accepted %',r; end if;
 r:=public.player_login_gate('coach@example.invalid',repeat('8',64),null,'player-test-secret');
 if r->>'code'<>'password_only' then raise exception 'TEST: trainer email allowed magic link %',r; end if;
 r:=public.player_login_gate('ohne@example.invalid',repeat('9',64),null,'player-test-secret');
 if r->>'code'<>'password_only' then raise exception 'TEST: account without club allowed %',r; end if;
 r:=public.player_login_gate('geloescht@example.invalid',repeat('a',64),null,'player-test-secret');
 if r->>'code'<>'unknown' then raise exception 'TEST: deleted account allowed %',r; end if;
 -- Bestehendes Konto ohne Verein mit gültiger Spieler-Einladung, Schreibweise
 -- mit Leerzeichen und Großbuchstaben: erlaubt, Einladung bleibt im Redirect.
 r:=public.player_login_gate(' NEU@example.invalid ',repeat('b',64),repeat('e',72),'player-test-secret');
 if r->>'code'<>'allowed_existing' or not (r->>'invite_ok')::boolean then raise exception 'TEST: normalized existing player refused %',r; end if;
end $$;

-- Grenze je IP: zehn Anfragen in 15 Minuten, die elfte wird begrenzt.
do $$ declare r jsonb; i int; begin
 for i in 1..10 loop
  r:=public.player_login_gate('ip'||i||'@example.invalid',repeat('c',64),null,'player-test-secret');
  if r->>'code'<>'unknown' then raise exception 'TEST: request % refused early %',i,r; end if;
 end loop;
 r:=public.player_login_gate('ip11@example.invalid',repeat('c',64),null,'player-test-secret');
 if r->>'code'<>'rate_limited' then raise exception 'TEST: ip limit not enforced %',r; end if;
end $$;

-- Grenze je E-Mail: drei Anfragen in 15 Minuten. Nach 60 Sekunden ist die nächste erlaubt.
reset role;
update public.player_login_requests set created_at=created_at-interval '2 minutes' where email_hash=encode(sha256(convert_to('player-email:pia@example.invalid:player-test-secret','UTF8')),'hex');
set local role anon;
do $$ declare r jsonb; begin
 r:=public.player_login_gate('pia@example.invalid',repeat('2',64),null,'player-test-secret');
 if r->>'code'<>'allowed_existing' then raise exception 'TEST: second request after a pause refused %',r; end if;
end $$;
reset role;
update public.player_login_requests set created_at=created_at-interval '2 minutes' where email_hash=encode(sha256(convert_to('player-email:pia@example.invalid:player-test-secret','UTF8')),'hex');
set local role anon;
do $$ declare r jsonb; begin
 r:=public.player_login_gate('pia@example.invalid',repeat('2',64),null,'player-test-secret');
 if r->>'code'<>'allowed_existing' then raise exception 'TEST: third request after a pause refused %',r; end if;
end $$;
reset role;
update public.player_login_requests set created_at=created_at-interval '2 minutes' where email_hash=encode(sha256(convert_to('player-email:pia@example.invalid:player-test-secret','UTF8')),'hex');
set local role anon;
do $$ declare r jsonb; begin
 r:=public.player_login_gate('pia@example.invalid',repeat('2',64),null,'player-test-secret');
 if r->>'code'<>'rate_limited' or (r->>'retry_after')::int < 1 then raise exception 'TEST: email limit not enforced %',r; end if;
end $$;

reset role;
do $$ begin
 if (select count(*) from public.player_login_requests where email_hash='player-email:pia@example.invalid:player-test-secret')<>0 then raise exception 'TEST: plaintext email stored'; end if;
 if (select count(*) from public.player_login_requests where email_hash=encode(sha256(convert_to('player-email:pia@example.invalid:player-test-secret','UTF8')),'hex'))<>3 then raise exception 'TEST: unexpected email request count'; end if;
 if (select count(*) from public.player_login_requests where outcome='allowed_new')<>1 then raise exception 'TEST: allowed_new not recorded once'; end if;
 if (select count(*) from public.player_login_requests where outcome='password_only')<>2 then raise exception 'TEST: password_only attempts not recorded'; end if;
end $$;
rollback;
