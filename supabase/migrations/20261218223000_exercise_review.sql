-- Kennzeichnung „fachlich geprüft“ je Übung.
--
-- Bisher trug jede Übung nur den Status im payload ('unreviewed'/'reviewed'/
-- 'deprecated'), gesetzt vom Kataloggenerator. Für die redaktionelle Prüfung
-- einzelner Übungen kommen eigene Spalten hinzu. Default ist „nicht geprüft“;
-- alle Bestandszeilen bleiben ungeprüft und damit normal nutzbar.
--
-- Gepflegt werden die Spalten ausschließlich mit Service-Role über
-- scripts/exercise-review.mjs. Die vorhandenen Grants und Policies erlauben
-- angemeldeten Personen weiterhin nur Änderungen am payload eigener Übungen;
-- eine fachliche Freigabe lässt sich von dort nicht setzen.
--
-- Ändert sich der Inhalt (payload), verliert die Übung die Kennzeichnung,
-- damit kein Abzeichen an einem geänderten Text stehen bleibt.

alter table public.exercises
 add column if not exists reviewed boolean not null default false,
 add column if not exists reviewed_at date,
 add column if not exists reviewed_by text;

alter table public.exercises drop constraint if exists exercises_review_state;
alter table public.exercises add constraint exercises_review_state check (
 (reviewed and reviewed_at is not null and reviewed_by is not null and char_length(btrim(reviewed_by)) between 1 and 120)
 or (not reviewed and reviewed_at is null and reviewed_by is null)
);

comment on column public.exercises.reviewed is 'Fachlich geprüft; Default false. Nur Service-Role schreibt diese Spalte.';
comment on column public.exercises.reviewed_at is 'Kalendertag der fachlichen Prüfung.';
comment on column public.exercises.reviewed_by is 'Prüfende Person oder Quelle (1–120 Zeichen).';

-- Bisher erlaubte grant insert (tabellenweit) auch die Prüfspalten; ein
-- angemeldeter Client hätte seine eigene Übung gleich als geprüft anlegen
-- können. Insert ist daher auf die Spalten eigener Entwürfe begrenzt, und die
-- Policy prüft die Prüfspalten zusätzlich.
revoke insert on public.exercises from authenticated;
grant insert(id,payload,workspace_id,created_by) on public.exercises to authenticated;

drop policy if exists draft_create on public.exercises;
create policy draft_create on public.exercises for insert to authenticated
 with check(
  created_by=(select auth.uid())
  and workspace_id in(select workspace_id from public.memberships where user_id=(select auth.uid()))
  and payload->>'status'='unreviewed'
  and not reviewed and reviewed_at is null and reviewed_by is null
 );

create or replace function public.reset_exercise_review() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.payload is distinct from old.payload then
  new.reviewed := false;
  new.reviewed_at := null;
  new.reviewed_by := null;
 end if;
 return new;
end;
$$;
revoke all on function public.reset_exercise_review() from public, anon, authenticated;

drop trigger if exists exercises_reset_review on public.exercises;
create trigger exercises_reset_review before update on public.exercises
 for each row execute function public.reset_exercise_review();
