-- Gespeicherte Trainingseinheiten durchsuchen und duplizieren.
--
-- Beide Funktionen laufen als invoker, damit die bestehenden RLS-Policies auf
-- public.training_plans und public.teams unverändert greifen: sichtbar bleibt,
-- was der Ersteller, die Trainer der Mannschaft oder ein Administrator sehen darf.

-- Sucht case-insensitiv nach einem Teilstring in Titel, Zusammenfassung,
-- Trainingsziel, Altersgruppe und Mannschaftsname. Ohne Suchbegriff liefert die
-- Funktion alle sichtbaren Einheiten. Sortiert wird wie in der Liste nach
-- updated_at absteigend; Grenze und Versatz greifen erst nach dem Filter, damit
-- Seiten auch während einer Suche konsistent bleiben.
create function public.search_training_plans(wid uuid, search text default '', page_offset integer default 0, page_limit integer default 50)
returns table(id uuid, payload jsonb, created_at timestamptz, updated_at timestamptz, team_id uuid, created_by uuid, team_name text)
language sql stable security invoker set search_path='' as $$
 with term as (select lower(btrim(coalesce(search, ''))) as q)
 select p.id, p.payload, p.created_at, p.updated_at, p.team_id, p.created_by, t.name as team_name
 from public.training_plans p
 left join public.teams t on t.id = p.team_id
 cross join term
 where p.workspace_id = wid
  and (
   term.q = ''
   or strpos(lower(coalesce(p.payload -> 'plan' ->> 'title', '')), term.q) > 0
   or strpos(lower(coalesce(p.payload -> 'plan' ->> 'summary', '')), term.q) > 0
   or strpos(lower(coalesce(p.payload -> 'criteria' ->> 'goal', '')), term.q) > 0
   or strpos(lower(coalesce(p.payload -> 'criteria' ->> 'age', '')), term.q) > 0
   or strpos(lower(coalesce(t.name, '')), term.q) > 0
  )
 order by p.updated_at desc, p.id
 limit greatest(1, least(coalesce(page_limit, 50), 100))
 offset greatest(0, coalesce(page_offset, 0))
$$;

-- Kopiert eine sichtbare Einheit in eine neue, private Einheit desselben
-- Vereins. Der Aufrufer wird Ersteller; eine Mannschaftsfreigabe wird nicht
-- übernommen, damit die Kopie nicht versehentlich für andere sichtbar wird.
-- Alle Blöcke stehen im selben payload; Einlesen und Einfügen passieren in
-- einer Anweisung, die Kopie entsteht also vollständig oder gar nicht. Die
-- Blockinhalte bleiben unverändert, nur plan.title erhält einen Kopie-Zusatz:
-- "Name (Kopie)", bei Namenskollision "Name (Kopie 2)", "Name (Kopie 3)" usw.
-- Es findet kein KI- oder Kontingentaufruf statt.
create function public.duplicate_training_plan(plan_id uuid) returns setof public.training_plans
language plpgsql security invoker set search_path='' as $$
declare
 src public.training_plans;
 base_title text;
 suffix text;
 candidate text;
 counter integer := 1;
 new_payload jsonb;
 new_id uuid;
begin
 if auth.uid() is null then raise exception 'Bitte anmelden.' using errcode = '42501'; end if;
 select p.* into src from public.training_plans p where p.id = plan_id;
 if not found then raise exception 'Diese Einheit ist nicht mehr vorhanden.' using errcode = 'P0002'; end if;
 base_title := coalesce(nullif(btrim(src.payload -> 'plan' ->> 'title'), ''), 'Training');
 -- Gleichzeitige Kopien derselben Ausgangseinheit sollen nicht denselben Namen erhalten.
 perform pg_advisory_xact_lock(hashtext(src.workspace_id::text || ':' || lower(base_title)));
 loop
  suffix := case when counter = 1 then ' (Kopie)' else ' (Kopie ' || counter || ')' end;
  -- Der Titel ist laut Datenvertrag höchstens 2000 Zeichen lang; der Zusatz passt hinein.
  candidate := left(base_title, greatest(1, 2000 - length(suffix))) || suffix;
  exit when not exists (
   select 1 from public.training_plans p
   where p.workspace_id = src.workspace_id
    and lower(coalesce(p.payload -> 'plan' ->> 'title', '')) = lower(candidate)
  );
  counter := counter + 1;
 end loop;
 -- jsonb_set legt fehlende Zwischenobjekte nicht an; deshalb plan zuerst sicherstellen.
 new_payload := case when jsonb_typeof(src.payload -> 'plan') = 'object' then src.payload
                     else jsonb_set(src.payload, '{plan}', '{}'::jsonb, true) end;
 new_payload := jsonb_set(new_payload, '{plan,title}', to_jsonb(candidate), true);
 new_payload := new_payload - 'id' - 'created_at' - 'updated_at';
 insert into public.training_plans(workspace_id, created_by, payload, team_id)
  values(src.workspace_id, auth.uid(), new_payload, null)
  returning id into new_id;
 return query select p.* from public.training_plans p where p.id = new_id;
end $$;

revoke all on function public.search_training_plans(uuid,text,integer,integer),public.duplicate_training_plan(uuid) from public,anon;
grant execute on function public.search_training_plans(uuid,text,integer,integer),public.duplicate_training_plan(uuid) to authenticated;
