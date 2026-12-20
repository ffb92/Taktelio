-- Gesamtzahl der Treffer fuer das Zaehler-Abzeichen im Tab "Einheiten".
-- search_training_plans liefert je Zeile total_count (Fensterfunktion vor
-- LIMIT/OFFSET). Die Spaltenliste erweitert sich, daher wird die Funktion
-- neu angelegt; RLS (security invoker), Filter und Sortierung bleiben gleich.
drop function if exists public.search_training_plans(uuid,text,integer,integer);
create function public.search_training_plans(wid uuid, search text default '', page_offset integer default 0, page_limit integer default 50)
returns table(id uuid, payload jsonb, created_at timestamptz, updated_at timestamptz, team_id uuid, created_by uuid, team_name text, total_count bigint)
language sql stable security invoker set search_path='' as $$
 with term as (select lower(btrim(coalesce(search, ''))) as q)
 select p.id, p.payload, p.created_at, p.updated_at, p.team_id, p.created_by, t.name as team_name, count(*) over() as total_count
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
revoke all on function public.search_training_plans(uuid,text,integer,integer) from public,anon;
grant execute on function public.search_training_plans(uuid,text,integer,integer) to authenticated;
