-- E-Mail-Benachrichtigungen zu Terminen je Person abbestellbar (Opt-out).
-- Dokumentation: docs/benachrichtigungen-datenmodell.md
--
-- Ausgangslage
-- ------------
-- Profilangaben liegen in auth.users.raw_user_meta_data (Schluessel
-- taktelio_profile bzw. taktelio_visibility). Eine eigene Personentabelle gibt
-- es im bestehenden Schema nicht; Personen sind auth.users, ihre Vereinsrolle
-- steht in public.memberships, ihre Mannschaftsrolle in public.team_members.
--
-- Entscheidung
-- ------------
-- Der Schalter wird im Profil unter taktelio_notifications.emailNotificationsEnabled
-- gespeichert (API-Feld emailNotificationsEnabled, Default true). Zusaetzlich
-- fuehrt die Datenbank die Spalte email_notifications_enabled als eigene Zeile
-- je Person in public.notification_preferences. Diese Tabelle ist die Quelle
-- fuer Abfragen und den Mailversand; ein Trigger auf auth.users spiegelt jeden
-- Profil-Schreibvorgang sofort dorthin. Fehlt eine Zeile, gilt true.
--
-- Warum keine Spalte auf public.memberships: Eine Person kann in mehreren
-- Vereinen Mitglied sein, der Opt-out gilt aber fuer die Person, nicht je
-- Verein. Eine Zeile je user_id ist der bestehende Personenbegriff.
--
-- Additiv und reversibel: neue Tabelle, neue Funktionen, Trigger; bestehende
-- Tabellen und Daten bleiben unangetastet. workspace_roster erhaelt eine
-- zusaetzliche Spalte (Rueckgabeform, daher drop/create der beiden Wrapper).
--
-- Rueckbau:
--   drop trigger if exists on_auth_user_notification_preferences on auth.users;
--   drop function if exists private.sync_notification_preferences();
--   drop function if exists public.should_notify(uuid);
--   drop function if exists private.should_notify(uuid);
--   drop function if exists public.workspace_roster(uuid);
--   drop function if exists private.workspace_roster(uuid);
--   -- workspace_roster unveraendert wie in 20261205200000_account_lifecycle.sql neu anlegen
--   drop table if exists public.notification_preferences;
--   -- Profilfeld taktelio_notifications bleibt in raw_user_meta_data liegen und
--   -- wird von aelterem Code ignoriert; bei Bedarf separat entfernen.

-- 1. Schalter je Person. Bestehende Personen erhalten true (Default).
create table public.notification_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 email_notifications_enabled boolean not null default true,
 updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from anon,authenticated;
-- Jede Person liest und aendert nur die eigene Zeile. Abfragen ueber andere
-- Personen laufen ausschliesslich ueber die SECURITY-DEFINER-Funktionen unten.
grant select on public.notification_preferences to authenticated;
grant insert(user_id,email_notifications_enabled,updated_at) on public.notification_preferences to authenticated;
grant update(email_notifications_enabled,updated_at) on public.notification_preferences to authenticated;

create policy notification_preference_read on public.notification_preferences for select to authenticated
 using(user_id=(select auth.uid()));
create policy notification_preference_create on public.notification_preferences for insert to authenticated
 with check(user_id=(select auth.uid()));
create policy notification_preference_update on public.notification_preferences for update to authenticated
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

-- 2. Bestehende Konten: Zeile mit dem Wert aus dem Profil (Standard true).
insert into public.notification_preferences(user_id,email_notifications_enabled)
select u.id,
 case
  when jsonb_typeof(u.raw_user_meta_data->'taktelio_notifications'->'emailNotificationsEnabled')='boolean'
   then u.raw_user_meta_data->'taktelio_notifications'->>'emailNotificationsEnabled'='true'
  when jsonb_typeof(u.raw_user_meta_data->'taktelio_profile'->'emailNotificationsEnabled')='boolean'
   then u.raw_user_meta_data->'taktelio_profile'->>'emailNotificationsEnabled'='true'
  else true end
from auth.users u
on conflict(user_id) do nothing;

-- 3. Spiegelung: Jede Aenderung an raw_user_meta_data (also jedes Speichern des
-- Profils ueber die Supabase-Auth-API) aktualisiert die Schalterzeile in
-- derselben Transaktion. Neue Konten erhalten ihre Zeile beim Anlegen.
create function private.sync_notification_preferences()
returns trigger language plpgsql security definer set search_path='' as $$
declare enabled boolean;
begin
-- Regel: taktelio_notifications gilt, sonst taktelio_profile, sonst true.
-- Nur ein echter JSON-Wert false schaltet ab; Zeichenketten wie "false" nicht.
 enabled:=coalesce(
  case when jsonb_typeof(new.raw_user_meta_data->'taktelio_notifications'->'emailNotificationsEnabled')='boolean'
   then new.raw_user_meta_data->'taktelio_notifications'->>'emailNotificationsEnabled'='true' end,
  case when jsonb_typeof(new.raw_user_meta_data->'taktelio_profile'->'emailNotificationsEnabled')='boolean'
   then new.raw_user_meta_data->'taktelio_profile'->>'emailNotificationsEnabled'='true' end,
  true);
 insert into public.notification_preferences(user_id,email_notifications_enabled,updated_at)
 values(new.id,enabled,now())
 on conflict(user_id) do update set
  email_notifications_enabled=excluded.email_notifications_enabled,
  updated_at=now()
 where public.notification_preferences.email_notifications_enabled<>excluded.email_notifications_enabled;
 return new;
end $$;

drop trigger if exists on_auth_user_notification_preferences on auth.users;
create trigger on_auth_user_notification_preferences
 after insert or update of raw_user_meta_data on auth.users
 for each row execute function private.sync_notification_preferences();

-- 4. Hilfsfunktion fuer einzelne Personen: darf diese Person Termin-Mails
-- bekommen? Ohne Zeile oder ohne Aussage gilt true.
create function private.should_notify(uid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select email_notifications_enabled from public.notification_preferences where user_id=uid),true)
$$;
create function public.should_notify(uid uuid)
returns boolean language sql security invoker set search_path='' as $$ select private.should_notify(uid) $$;

revoke all on function private.should_notify(uuid),public.should_notify(uuid) from public,anon;
grant execute on function private.should_notify(uuid),public.should_notify(uuid) to authenticated;

-- 5. workspace_roster liefert den Schalter mit, damit der Mailversand die
-- Empfaenger ohne zusaetzliche Abfrage filtern kann (email_notifications_enabled
-- false = kein Versand). Die uebrigen Spalten und Sichtbarkeitsregeln bleiben
-- unveraendert; die Rueckgabeform aendert sich, daher drop/create.
drop function if exists public.workspace_roster(uuid);
drop function if exists private.workspace_roster(uuid);

create function private.workspace_roster(wid uuid)
returns table(team_id uuid,user_id uuid,name text,email text,phone text,team_role text,deleted boolean,email_notifications_enabled boolean)
language plpgsql security definer set search_path='' as $$
declare actor_role text;
begin
 if auth.uid() is null then raise exception 'Bitte anmelden'; end if;
 select m.role into actor_role from public.memberships m
  where m.workspace_id=wid and m.user_id=auth.uid();
 if actor_role is null then raise exception 'Keine Berechtigung'; end if;
 return query
  select tm.team_id,tm.user_id,
   case when u.raw_user_meta_data->>'taktelio_deleted_at' is not null then 'Gelöschtes Mitglied'
        else coalesce(
         nullif(left(trim(u.raw_user_meta_data->'taktelio_profile'->>'displayName'),80),''),
         nullif(left(trim(concat_ws(' ',u.raw_user_meta_data->'taktelio_profile'->>'firstName',u.raw_user_meta_data->'taktelio_profile'->>'lastName')),161),''),
         nullif(split_part(coalesce(u.email,''),'@',1),''),
         'Mitglied')::text end,
   case when u.raw_user_meta_data->>'taktelio_deleted_at' is not null then null
        when actor_role in('owner','admin','trainer') and private.is_team_coach(tm.team_id) then u.email::text
        when actor_role in('owner','admin') then u.email::text
        else null end,
   case when u.raw_user_meta_data->>'taktelio_deleted_at' is not null then null
        when tm.user_id=auth.uid()
          or private.is_team_coach(tm.team_id)
          or actor_role in('owner','admin')
          or u.raw_user_meta_data->'taktelio_visibility'->>'phone'='clubs'
        then nullif(left(trim(u.raw_user_meta_data->'taktelio_profile'->>'phone'),40),'')
        else null end,
   tm.role,
   u.raw_user_meta_data->>'taktelio_deleted_at' is not null,
   coalesce(np.email_notifications_enabled,true)
  from public.team_members tm
  join public.teams t on t.id=tm.team_id
  join auth.users u on u.id=tm.user_id
  left join public.notification_preferences np on np.user_id=tm.user_id
  where t.workspace_id=wid
   and (actor_role in('owner','admin') or private.is_team_member(tm.team_id))
  order by tm.role,u.email;
end $$;

revoke all on function private.workspace_roster(uuid) from public,anon;
grant execute on function private.workspace_roster(uuid) to authenticated;

create function public.workspace_roster(wid uuid)
returns table(team_id uuid,user_id uuid,name text,email text,phone text,team_role text,deleted boolean,email_notifications_enabled boolean)
language sql security invoker set search_path='' as $$ select * from private.workspace_roster(wid) $$;

revoke all on function public.workspace_roster(uuid) from public,anon;
grant execute on function public.workspace_roster(uuid) to authenticated;
