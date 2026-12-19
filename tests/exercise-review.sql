begin;
-- Kennzeichnung „fachlich geprüft“: Bestand ungeprüft, nur Service-Role
-- schreibt die Prüfspalten, ein Inhaltswechsel entfernt die Markierung.

-- Der gesamte Bestand (gemeinsamer Katalog) startet ungeprüft.
do $$ declare n int; begin
 select count(*) into n from public.exercises where reviewed or reviewed_at is not null or reviewed_by is not null;
 if n<>0 then raise exception 'TEST: Bestand ist nicht ungeprüft (%)',n;end if;
end $$;

-- Konsistenzregeln der Prüfspalten.
do $$ begin
 begin update public.exercises set reviewed=true, reviewed_at=null, reviewed_by='Trainerteam' where id='sc27-001';
  raise exception 'TEST: reviewed ohne Datum akzeptiert';
 exception when check_violation then null;end;
 begin update public.exercises set reviewed=true, reviewed_at='2026-12-18', reviewed_by='   ' where id='sc27-001';
  raise exception 'TEST: reviewed ohne Quelle akzeptiert';
 exception when check_violation then null;end;
 begin update public.exercises set reviewed=false, reviewed_at='2026-12-18', reviewed_by=null where id='sc27-001';
  raise exception 'TEST: ungeprüft mit Prüfdatum akzeptiert';
 exception when check_violation then null;end;
end $$;

-- Service-Role setzt die Markierung.
update public.exercises set reviewed=true, reviewed_at='2026-12-18', reviewed_by='Trainerteam' where id='sc27-001';
do $$ declare r record; begin
 select reviewed,reviewed_at::text as day,reviewed_by into r from public.exercises where id='sc27-001';
 if not r.reviewed or r.day<>'2026-12-18' or r.reviewed_by<>'Trainerteam' then raise exception 'TEST: Markierung nicht gespeichert';end if;
end $$;

-- Eine gewöhnliche Änderung der Prüfspalten (ohne payload) lässt die Markierung stehen.
update public.exercises set reviewed_by='Trainerteam Nachprüfung' where id='sc27-001';
do $$ declare r record; begin
 select reviewed,reviewed_by into r from public.exercises where id='sc27-001';
 if not r.reviewed or r.reviewed_by<>'Trainerteam Nachprüfung' then raise exception 'TEST: reine Prüfspalten-Änderung wurde zurückgesetzt';end if;
end $$;

-- Angemeldete Person im Verein.
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('90000000-0000-4000-8000-000000000011','coach@example.invalid',now(),'{}');
select set_config('request.jwt.claims','{"sub":"90000000-0000-4000-8000-000000000011","role":"authenticated"}',false);
set local role authenticated;
select set_config('test.club',public.create_workspace('Prüf Test')::text,false);

-- Sie kann die Prüfspalten weder an einer bestehenden noch an einer neuen Übung setzen.
do $$ begin
 begin update public.exercises set reviewed=false where id='sc27-001';
  raise exception 'TEST: Prüfspalte per Update gesetzt';
 exception when insufficient_privilege then null;end;
 begin insert into public.exercises(id,payload,workspace_id,created_by,reviewed,reviewed_at,reviewed_by) values(
   'ex-aaaaaaaaaaaaaaaaaaaaaaaa','{"status":"unreviewed","title":"Geschummelt"}'::jsonb,
   current_setting('test.club')::uuid,'90000000-0000-4000-8000-000000000011',true,'2026-12-18','Selbst');
  raise exception 'TEST: Prüfspalte beim Insert gesetzt';
 exception when insufficient_privilege then null;end;
end $$;

-- Eigene Übung anlegen bleibt möglich; sie startet ungeprüft.
insert into public.exercises(id,payload,workspace_id,created_by) values(
 'ex-aaaaaaaaaaaaaaaaaaaaaaaa','{"status":"unreviewed","title":"Passdreieck","version":1}'::jsonb,
 current_setting('test.club')::uuid,'90000000-0000-4000-8000-000000000011');
do $$ declare r record; begin
 select reviewed,reviewed_at,reviewed_by into r from public.exercises where id='ex-aaaaaaaaaaaaaaaaaaaaaaaa';
 if r.reviewed or r.reviewed_at is not null or r.reviewed_by is not null then raise exception 'TEST: neue Übung startet nicht ungeprüft';end if;
end $$;

-- Selbst eine Freigabe im payload bleibt verboten.
do $$ begin
 begin update public.exercises set payload='{"status":"reviewed","title":"Freigegeben"}'::jsonb where id='ex-aaaaaaaaaaaaaaaaaaaaaaaa';
  raise exception 'TEST: payload-Status reviewed vom Client gesetzt';
 exception when others then if SQLERRM like 'TEST:%' then raise;end if;end;
end $$;

-- Service-Role markiert die Vereinsübung; der Inhalt bleibt unverändert.
reset role;
update public.exercises set reviewed=true, reviewed_at='2026-12-18', reviewed_by='Trainerteam' where id='ex-aaaaaaaaaaaaaaaaaaaaaaaa';

-- Ändert die erstellende Person den Inhalt, verliert die Übung die Markierung.
set local role authenticated;
do $$ declare n int; begin
 update public.exercises set payload='{"status":"unreviewed","title":"Passdreieck neu","version":1}'::jsonb where id='ex-aaaaaaaaaaaaaaaaaaaaaaaa';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TEST: eigene Übung nicht bearbeitbar (%)',n;end if;
end $$;
reset role;
do $$ declare r record; begin
 select reviewed,reviewed_at,reviewed_by into r from public.exercises where id='ex-aaaaaaaaaaaaaaaaaaaaaaaa';
 if r.reviewed or r.reviewed_at is not null or r.reviewed_by is not null then raise exception 'TEST: Markierung überlebte Inhaltsänderung';end if;
end $$;

-- Der gemeinsame Grundstock bleibt für Angemeldete unveränderlich.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"90000000-0000-4000-8000-000000000011","role":"authenticated"}',false);
do $$ declare n int; begin
 update public.exercises set payload='{"status":"unreviewed","title":"Geändert"}'::jsonb where id='sc27-001';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'TEST: Grundstock bearbeitet';end if;
end $$;
reset role;

-- Service-Role entfernt die Markierung wieder.
update public.exercises set reviewed=false, reviewed_at=null, reviewed_by=null where id='sc27-001';
do $$ declare n int; begin
 select count(*) into n from public.exercises where id='sc27-001' and (reviewed or reviewed_at is not null or reviewed_by is not null);
 if n<>0 then raise exception 'TEST: Markierung nicht entfernt';end if;
end $$;

rollback;
