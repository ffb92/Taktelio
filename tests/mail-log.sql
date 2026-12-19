begin;
insert into auth.users(id,email,email_confirmed_at) values
('40000000-0000-4000-8000-000000000001','coach@example.invalid',now()),
('40000000-0000-4000-8000-000000000002','outsider@example.invalid',now());

insert into private.ai_gate_config(id,secret_hash) values(true,encode(sha256(convert_to('mail-test-secret','UTF8')),'hex')) on conflict(id) do update set secret_hash=excluded.secret_hash;

select set_config('request.jwt.claims','{"sub":"40000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select set_config('test.wid',public.create_workspace('Mail Test')::text,true);
do $$ declare tid uuid; eid uuid; begin
 insert into public.teams(workspace_id,name,created_by) values(current_setting('test.wid')::uuid,'U13','40000000-0000-4000-8000-000000000001') returning id into tid;
 insert into public.events(workspace_id,team_id,created_by,kind,title,starts_at)
 values(current_setting('test.wid')::uuid,tid,'40000000-0000-4000-8000-000000000001','training','Training',now()+interval '1 day') returning id into eid;
 perform set_config('test.event',eid::text,true);
end $$;

-- Direkter Tabellenzugriff ist für Anwendungsrollen gesperrt.
do $$ begin
 begin perform count(*) from public.mail_log;raise exception 'TEST: authenticated read mail_log';exception when insufficient_privilege then null;end;
end $$;

-- Falsches Geheimnis, erste Beanspruchung, Dublette und erfolgreicher Abschluss.
do $$ declare r jsonb; key text:=repeat('a',64); begin
 r:=public.mail_claim(key,'event_created','Pia@Example.invalid',current_setting('test.event')::uuid,current_setting('test.wid')::uuid,'wrong-secret');
 if r->>'code'<>'unavailable' then raise exception 'TEST: wrong secret accepted'; end if;
 r:=public.mail_claim(key,'event_created','Pia@Example.invalid',current_setting('test.event')::uuid,current_setting('test.wid')::uuid,'mail-test-secret');
 if r->>'code'<>'claimed' or r->>'attempt'<>'1' then raise exception 'TEST: first claim failed %',r; end if;
 perform set_config('test.mail_a',r->>'id',true);
 r:=public.mail_claim(key,'event_created','pia@example.invalid',current_setting('test.event')::uuid,current_setting('test.wid')::uuid,'mail-test-secret');
 if r->>'code'<>'pending' then raise exception 'TEST: duplicate claim allowed %',r; end if;
 r:=public.mail_finish(current_setting('test.mail_a')::uuid,true,null,'mail-test-secret');
 if r->>'code'<>'ok' then raise exception 'TEST: finish failed %',r; end if;
 r:=public.mail_claim(key,'event_created','pia@example.invalid',current_setting('test.event')::uuid,current_setting('test.wid')::uuid,'mail-test-secret');
 if r->>'code'<>'sent' then raise exception 'TEST: sent key claimed twice %',r; end if;
 r:=public.mail_finish(current_setting('test.mail_a')::uuid,false,null,'mail-test-secret');
 if r->>'code'<>'done' then raise exception 'TEST: finish changed a sent row %',r; end if;
end $$;

-- Fehlversand lässt Wiederholung zu, höchstens fünf Versuche je Schlüssel.
do $$ declare r jsonb; key text:=repeat('b',64); i int; cid uuid; begin
 r:=public.mail_claim(key,'event_updated','max@example.invalid',current_setting('test.event')::uuid,current_setting('test.wid')::uuid,'mail-test-secret');
 if r->>'code'<>'claimed' then raise exception 'TEST: retry key not claimed'; end if;
 cid:=(r->>'id')::uuid;
 for i in 1..4 loop
  r:=public.mail_finish(cid,false,'Versandstatus 500','mail-test-secret');
  if r->>'code'<>'ok' then raise exception 'TEST: failure not logged'; end if;
  r:=public.mail_claim(key,'event_updated','max@example.invalid',current_setting('test.event')::uuid,current_setting('test.wid')::uuid,'mail-test-secret');
  if r->>'code'<>'claimed' or (r->>'attempt')::int<>i+1 then raise exception 'TEST: retry % refused %',i,r; end if;
  cid:=(r->>'id')::uuid;
 end loop;
 perform public.mail_finish(cid,false,'Versandstatus 500','mail-test-secret');
 r:=public.mail_claim(key,'event_updated','max@example.invalid',current_setting('test.event')::uuid,current_setting('test.wid')::uuid,'mail-test-secret');
 if r->>'code'<>'exhausted' then raise exception 'TEST: retry limit not enforced %',r; end if;
end $$;

-- Termin-Mails ohne Termin und fremde Vereine werden abgelehnt.
do $$ declare r jsonb; wid2 uuid; begin
 r:=public.mail_claim(repeat('c',64),'event_created','pia@example.invalid',null,current_setting('test.wid')::uuid,'mail-test-secret');
 if r->>'code'<>'invalid' then raise exception 'TEST: event mail without event accepted'; end if;
 perform set_config('request.jwt.claims','{"sub":"40000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
 wid2:=public.create_workspace('Anderer Verein');
 r:=public.mail_claim(repeat('d',64),'event_created','pia@example.invalid',current_setting('test.event')::uuid,wid2,'mail-test-secret');
 if r->>'code'<>'invalid' then raise exception 'TEST: cross-workspace claim accepted %',r; end if;
end $$;

reset role;
do $$ begin
 if (select count(*) from public.mail_log)<>2 then raise exception 'TEST: unexpected mail_log rows'; end if;
 if (select status from public.mail_log where dedup_key=repeat('a',64))<>'sent' then raise exception 'TEST: finished row not sent'; end if;
 if (select recipient from public.mail_log where dedup_key=repeat('a',64))<>'pia@example.invalid' then raise exception 'TEST: recipient not normalized'; end if;
 if (select attempts from public.mail_log where dedup_key=repeat('b',64))<>5 then raise exception 'TEST: attempts not counted'; end if;
 if (select status from public.mail_log where dedup_key=repeat('b',64))<>'failed' then raise exception 'TEST: exhausted row not failed'; end if;
end $$;
rollback;
