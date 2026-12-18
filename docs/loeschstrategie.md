# Löschstrategie für Konten und FK-verknüpfte Inhalte

**Status:** Entscheidung für die Umsetzung (Grundlage für „Harten Lösch-Endpoint über Service-Role umsetzen“ und „Support- und Datenschutzseite bauen“). Rechtliche Einordnung ist technisch, keine Rechtsberatung; offene Prüfpunkte stehen in Abschnitt 9.
**Stand:** 18.12.2026
**Grundlage:** Taktelio `main` @ `3f61f15` (18.12.2026), Schema ermittelt mit PGlite aus `scripts/database-schema.mjs` (alle Migrationen bis `20261218230000_player_login_gate.sql`), Migrationen `20261205200000_account_lifecycle.sql`, `20261205190000_profile_visibility.sql`, `20261115130000_teams_events_attendance.sql`, `20261206120000_images.sql`, `20261218211500_mail_log.sql`, `20261218213000_email_notification_optout.sql`, `20261218230000_player_login_gate.sql`, `20261113074651_ai_usage_limits.sql`; `worker/account.mjs`; `db/workspace-foundation.sql`, `db/workspace-owner-constraint.sql`.

## 1. Was heute passiert

Die Kontolöschung ist heute weich (`private.soft_delete_account`): Profil- und Sichtbarkeitsdaten werden aus `auth.users.raw_user_meta_data` entfernt, `taktelio_deleted_at` gesetzt, die Sitzung beendet. Das Auth-Konto bleibt technisch bestehen. Der Verein ist die Einheit, der ein Konto gehört (`public.workspaces`, Inhaber in `owner_id`); eine Vereinslöschung gibt es nicht.

Eine harte Löschung (`delete from auth.users`) scheitert heute an 9 Fremdschlüsseln auf `auth.users` mit `NO ACTION`: `workspaces.owner_id` (soll blockieren) sowie `exercises.created_by`, `training_plans.created_by`, `teams.created_by`, `events.created_by`, `event_series.created_by`, `club_invitations.created_by`, `club_invitations.accepted_by` und `private.ai_requests.user_id`. Vier weitere (`memberships.user_id`, `team_members.user_id`, `notification_preferences.user_id`, `event_responses.user_id`) löschen kaskadierend mit; `exercise_reports.created_by` ist bereits `SET NULL`.

Alle Fremdschlüssel auf `auth.users` (14 Relationen, 13 Tabellen), mit aktuellem Verhalten:

| Tabelle.Spalte | NULL heute | FK heute |
|---|---|---|
| `workspaces.owner_id` | NOT NULL | NO ACTION |
| `memberships.user_id` | NOT NULL | CASCADE |
| `team_members.user_id` | NOT NULL | CASCADE |
| `notification_preferences.user_id` | NOT NULL | CASCADE |
| `event_responses.user_id` | NOT NULL | CASCADE |
| `exercises.created_by` | NULL | NO ACTION |
| `training_plans.created_by` | NOT NULL | NO ACTION |
| `teams.created_by` | NOT NULL | NO ACTION |
| `events.created_by` | NOT NULL | NO ACTION |
| `event_series.created_by` | NOT NULL | NO ACTION |
| `club_invitations.created_by` | NOT NULL | NO ACTION |
| `club_invitations.accepted_by` | NULL | NO ACTION |
| `exercise_reports.created_by` | NULL | SET NULL |
| `private.ai_requests.user_id` | NOT NULL | NO ACTION |

Personendaten liegen nicht nur in Fremdschlüsseln: `auth.users` (`email`, `raw_user_meta_data` mit `taktelio_profile`/`taktelio_visibility`/`taktelio_notifications`), Storage-Bucket `avatars` (`user/<userId>.webp`), `mail_log.recipient`, `club_invitations.email`, `player_login_requests.email_hash`, `exercise_reports.contact`, `exercises.reviewed_by`.

## 2. Leitlinien

1. **Personenbezug entfernen, Inhalt des Vereins erhalten.** Inhalte, die dem Verein gehören und ohne Person weiter nutzbar sind (Termine, Serien, Mannschaften, Vereinsübungen, offene Einladungen anderer Personen), bleiben; die Autorenspalte wird `NULL`. Rollenrechte hängen an `memberships`/`team_members`, die Anzeige zeigt keinen Autor (geprüft: kein Zugriff auf `created_by` in `src/`). Wo `created_by` eine Zusatzberechtigung trägt (eigenen Termin löschen, eigene Einladung widerrufen), entfällt sie mit der Löschung; Admins behalten sie.
2. **Alles, was nur der Person dient oder eine Aussage über sie ist, wird gelöscht.** Profil, Mitgliedschaften, Kader, Rückmeldungen, persönliche Trainingseinheiten, Avatar, Einladungen und Versandzeilen an die eigene Adresse.
3. **Zähl- und Abrechnungsdaten ohne Personenbezug bleiben.** `private.ai_requests` trägt das Monatsbudget des Vereins; die Zeile bleibt, `user_id` und `result` werden geleert. Die Zeile zu löschen würde das Budget nachträglich freigeben.
4. **Ein Verein wird nie mitgelöscht.** Der Inhaber muss vor der Löschung an eine andere Person übergeben (`transfer_workspace_owner`); sonst bricht die Löschung mit klarer Meldung ab.
5. **Kein `CASCADE` von `auth.users` auf Inhalte des Vereins.** `CASCADE` nur dort, wo die Zeile ohne Person sinnlos ist (Mitgliedschaften, Kader, Einstellungen, Rückmeldungen, eigene Pläne).

## 3. Entscheidung je Relation

| Nr. | Relation | Empfehlung | Begründung |
|---|---|---|---|
| 1 | `workspaces.owner_id` | **Sperre beibehalten** (keine Migration): Löschung nur zulässig, wenn kein `workspaces.owner_id = uid`. | Ein Verein ohne handlungsfähigen Inhaber wäre kaputt; der bestehende Weg ist die Übergabe. `SET NULL` würde den Verein verwaisen lassen, `CASCADE` Vereinsdaten mitreißen. |
| 2 | `memberships.user_id` | **Mitlöschen** (CASCADE beibehalten, zusätzlich explizit im Purge). | Personenbezogene Zuordnung Person↔Verein samt Rolle. Die Inhaberzeile ist über `membership_owner_fk (workspace_id, owner_check)` geschützt und wird durch Sperre 1 nie erreicht. |
| 3 | `team_members.user_id` | **Mitlöschen** (CASCADE beibehalten, explizit). | Kaderzuordnung ist personenbezogen; ein Roster mit gelöschter Person ist Nutzlast ohne Zweck. Trainer-/Adminrechte hängen an `memberships`, nicht am Kader. |
| 4 | `notification_preferences.user_id` | **Mitlöschen** (CASCADE beibehalten, explizit). | Reine Personeneinstellung ohne Vereinsbezug. |
| 5 | `event_responses.user_id` | **Mitlöschen** (CASCADE beibehalten, explizit). | Zusage/Absage plus Notiz ist eine Aussage über die Person. Termin und Serie bleiben; Anwesenheitszahlen vergangener Termine sinken entsprechend (siehe offener Punkt 3). |
| 6 | `exercises.created_by` | **Anonymisieren**: `created_by = NULL`, Übung bleibt. Migration: Spalte nullable, FK `ON DELETE SET NULL`, Check `exercises_check` entfällt. | Vereinsübungen (`workspace_id` gesetzt) sind Inhalt des Vereins und für alle Mitglieder lesbar (`catalog_read`). Für Anzeige und Nutzung ist der Autor irrelevant. Der Check `(workspace_id is null or created_by is not null)` würde die Anonymisierung blockieren und fällt deshalb weg. Trigger `exercises_reset_review` lässt `reviewed`/`reviewed_by` unangetastet, weil `payload` unverändert bleibt (getestet). Folge: Die Übung ist über die App danach nicht mehr bearbeit- oder löschbar (Policies verlangen `created_by = auth.uid()`) – siehe offener Punkt 2. |
| 7 | `training_plans.created_by` | **Mitlöschen.** Migration: FK `ON DELETE CASCADE`. | Eine Einheit ist nur für den Ersteller schreibbar (`plan_update`, `plan_delete`); als geteilte Einheit (`team_id`) für Mannschaftstrainer nur lesbar. Ohne Konto bleibt sie unwartbar und wäre ein toter Eintrag. Persönliche Trainingsinhalte sind außerdem personenbezogen. `events.training_plan_id` wird durch bestehendes `ON DELETE SET NULL` gelöst (getestet, Trigger `event_plan_ownership` akzeptiert `NULL`). |
| 8 | `teams.created_by` | **Anonymisieren**: `NULL`, Mannschaft bleibt. Migration: nullable, FK `ON DELETE SET NULL`. | Mannschaft gehört dem Verein. `created_by` wird nur bei der Anlage geschrieben und in einer Sonderregel gelesen (`team_member_create`: Selbst-Eintrag als Trainer nur beim Ersteller) – nach der Löschung gegenstandslos. |
| 9 | `events.created_by` | **Anonymisieren**: `NULL`, Termin bleibt. Migration: nullable, FK `ON DELETE SET NULL`. | Termin ist Vereinshistorie; `event_responses`, `mail_log.event_id` und Serien hängen daran. Löschen würde Rückmeldungen und Protokollzeilen mitreißen. Löschberechtigung der Admins bleibt (`event_delete` nutzt Rolle, nicht `created_by`). |
| 10 | `event_series.created_by` | **Anonymisieren**: `NULL`, Serie bleibt. Migration: nullable, FK `ON DELETE SET NULL`. | Laufende Serien müssen weiterlaufen; gleiche Begründung wie Termine. |
| 11 | `club_invitations.created_by` | **Anonymisieren**: `NULL`, Einladung bleibt. Migration: nullable, FK `ON DELETE SET NULL`. | Offene Einladungen anderer Personen bleiben sonst nicht einlösbar. Vorschau `public_invitation_preview`/`preview_club_invitation` von `inner join auth.users` auf `left join` umstellen, dann greift vorhandenes `coalesce(...,'Ein Vereinsadministrator')` (getestet). Widerruf durch Trainer entfällt danach (nur Admins, `private.revoke_club_invitation`); Trainer sehen Einladungen ohne Ersteller nicht mehr (`invitation_read` prüft `created_by = auth.uid()`, die Trainerliste filtert danach), Admins sehen alle. |
| 12 | `club_invitations.accepted_by` | **`NULL` setzen** (FK `ON DELETE SET NULL`); zusätzlich alle Einladungszeilen löschen, deren `email` die gelöschte Adresse ist. | `accepted_by` ist ein Personenbezug. Zeilen mit der Klartext-E-Mail der gelöschten Person werden komplett entfernt (Abschnitt 4). Für andere Personen bleiben Zeilen und Nachweis erhalten (ohne Bezug auf die gelöschte Person). |
| 13 | `exercise_reports.created_by` | **`SET NULL` beibehalten**; im Purge zusätzlich `contact = NULL`. | Die Meldung ist Qualitätsfeedback zur Übung, kein Personenbezug nötig. `contact` enthält freiwillig eingetragene Fremd-/Kontaktdaten und muss weg. `message` bleibt (kann Namen enthalten, siehe offener Punkt 1). |
| 14 | `private.ai_requests.user_id` | **Anonymisieren**: `user_id = NULL`, `result = NULL`, Zeile bleibt. Migration: nullable, FK `ON DELETE SET NULL`. | Zeile trägt Status, Kosten und Tokens und zählt in das Monatsbudget des Vereins (`private.ai_gate`). Löschen würde das Budget freigeben (Missbrauch: Konto anlegen, KI nutzen, löschen). `result` (Planinhalt) ist Inhalt für die Person und wird geleert; `fingerprint` (Hash) bleibt, Replay greift nach `user_id NULL` nicht mehr. |

Zusammengefasst: 8 Relationen werden anonymisiert (6, 8, 9, 10, 11, 12, 13, 14), 5 mitgelöscht (2, 3, 4, 5, 7), 1 sperrt (1).

## 4. Personenbezug ohne Fremdschlüssel

| Ort | Inhalt | Empfehlung | Begründung |
|---|---|---|---|
| `auth.users` inkl. `raw_user_meta_data` (`taktelio_profile`, `taktelio_visibility`, `taktelio_notifications`) | E-Mail, Passwort-Hash, Name, Telefon, Sichtbarkeit | **Zuletzt löschen** über GoTrue-Admin-API `DELETE /auth/v1/admin/users/{id}` (Service-Role). | Entfernt Konto samt Sitzungen/Identitäten (Supabase-managed). Alle vorherigen Schritte sind darauf vorbereitet (Abschnitt 6). |
| `storage.objects`, Bucket `avatars` | `user/<userId>.webp` | **Datei löschen** über Storage-API mit Service-Role (404 tolerieren). | Eigenes Profilbild, öffentlich lesbar. Trigger `avatars_version` (`private.touch_image_version`) löscht die `image_versions`-Zeile bei `DELETE`. |
| `public.image_versions`, `scope='user'` | Versionseintrag | Im Purge zusätzlich `delete ... where scope='user' and ref_id=uid`. | Sicherheitsnetz, falls die Storage-Löschung fehlschlägt oder der Trigger fehlt. |
| `public.mail_log.recipient` | E-Mail-Adresse | **Zeilen löschen**, `lower(recipient) = lower(email)`. | Einziger Träger der Adresse im Versandprotokoll (auch in `last_error` möglich). Keine Aufbewahrungspflicht ersichtlich; Doppelsendeschutz für diese Adresse entfällt gewollt (neue Anmeldung = neuer Versand). |
| `public.club_invitations.email` der gelöschten Adresse | Klartext-E-Mail | **Zeilen löschen** (`lower(email) = lower(email des Kontos)`), offen und angenommen. | Annahme-Nachweis und offene Einladung sind ohne Person wertlos; die Adresse ist der Personenbezug. |
| `public.exercise_reports.contact` | Freitext (E-Mail/Telefon) | **`NULL` setzen** (nur bei `created_by = uid`). | Kontaktdaten gehören zur meldenden Person. |
| `public.player_login_requests` (`email_hash`, `ip_hash`) | gepefferte Hashes | **Kein Eingriff**; Tabelle räumt sich in `private.player_login_gate` selbst ab (`created_at < now() - interval '1 day'`). Optional sofort löschen mit `sha256('player-email:'||lower(email)||':'||secret)`; nur wenn das Servergeheimnis im Löschpfad vorliegt. | Hashes sind ohne Servergeheimnis nicht rückführbar, Höchstaufbewahrung 24 h. Kein Klartext. |
| `public.exercises.reviewed_by` | redaktionelle Quelle (z. B. „Trainerteam“) | **Bleibt.** | Kein Konto-Bezug, nur Service-Role schreibt. Falls dort ein Klarname einer gelöschten Person steht: offener Punkt 9. |
| `public.workspaces.name`, `teams.name`, `events.notes`, `exercises.payload`, `exercise_reports.message` | Freitext, Vereinsinhalt | **Bleibt** (soweit nicht Zeile nach Abschnitt 3 gelöscht). | Inhalt des Vereins. Freitext kann Namen der gelöschten Person enthalten; technisch nicht automatisch bereinigbar (offener Punkt 1). |

## 5. Datenschutzrechtliche Einordnung (technisch)

**Muss entfernt werden** (personenbezogen oder direkt identifizierend): `auth.users`-Zeile mit E-Mail, Passwort-Hash und Metadaten (Name, Telefon, Sichtbarkeit); Sitzungen des Kontos; `memberships`; `team_members`; `notification_preferences`; `event_responses` (Status und Notiz); persönliche `training_plans`; Avatar und dessen Versionseintrag; `exercise_reports.contact`; `club_invitations` mit der eigenen E-Mail; `mail_log`-Zeilen an die eigene E-Mail; `private.ai_requests.user_id` und `.result`.

**Darf bleiben, weil ohne Personenbezug oder Vereinsinhalt** (Nachvollziehbarkeit/Integrität): Termine, Terminserien und deren Status (mit `created_by NULL`); Mannschaften; Verein, Mitgliedschaften anderer Personen, Rollen Weitergabe; Vereinsübungen (mit `created_by NULL`); offene Einladungen anderer Personen (mit `created_by NULL`); Übungsmeldungen ohne Kontakt (mit `created_by NULL`); KI-Abrechnungszeilen ohne `user_id` und ohne `result` (Kosten, Tokens, Status für das Vereinsbudget); `image_versions` für Verein und Mannschaft.

**Grenzfälle, ausdrücklich offen:** Freitextinhalte mit Namen (offener Punkt 1), historische Anwesenheitsquoten (3), Aufbewahrung Versandprotokoll (5), rechtliche Bewertung insgesamt (6).

## 6. Reihenfolge der Löschung

Einstieg: bestehender Pfad `POST /api/account/delete` mit `{confirm:true}` (bestehende Prüfungen in `worker/account.mjs` bleiben: nur POST, eigener Origin, bestätigte Sitzung, `verifiedUser(request)` → `uid`; **niemals** eine Konto-ID aus dem Request-Body). Ein separater Pfad `/api/account/purge` ist nicht nötig.

| Schritt | Aktion | Aufruf / Rolle | Bei Fehler |
|---|---|---|---|
| 1 | Bestätigung prüfen (Body `confirm === true`, optional Tippbestätigung, Origin, Größe) | Worker, nutzt `verifiedUser` (Nutzer-JWT) | 400/401/403, nichts geändert |
| 2 | Inhaberschaft prüfen: `rpc/account_deletion_status` → `ownedClubs` nicht leer? | Nutzer-JWT | 409 mit Namen des Vereins („zuerst übergeben“) |
| 3 | Weiches Löschen: Markierung setzen, Profil-Metadaten leeren | `rpc/soft_delete_account`, Nutzer-JWT | 4xx/5xx, nichts weiter |
| 4 | Daten-Purge in **einer** Transaktion (Abschnitt 7, `purge_account_data`) | `rpc/purge_account_data` mit Service-Role, `{p_user: uid}` | 500; Konto bleibt weich gelöscht, Wiederholung möglich und idempotent |
| 5 | Avatar entfernen: `DELETE {SUPABASE_URL}/storage/v1/object/avatars/user/{uid}.webp` | Service-Role; 404/„not found“ = ok | 500; Wiederholung ab Schritt 4 ist idempotent |
| 6 | Auth-Konto löschen: `DELETE {SUPABASE_URL}/auth/v1/admin/users/{uid}` | Service-Role; 404 = ok | 500; Konto bleibt weich gelöscht; Wiederholung ab Schritt 4 idempotent |
| 7 | Sitzung beenden (`/auth/v1/logout`) und Cookies `__Host-trainer-access`/`-refresh` löschen, Antwort `{ok:true}` | wie heute | – |

Begründungen für die Reihenfolge:

- Schritt 3 vor 4: `soft_delete_account` braucht `auth.uid()` und die E-Mail in `auth.users` (für Schritt 4). Beides ist nach Schritt 6 weg.
- Schritt 4 vor 6: `purge_account_data` liest die E-Mail aus `auth.users` (Räumung von Einladungen und `mail_log`). Nach Schritt 6 wäre die Adresse unbekannt; die Routine wäre für Reste nicht mehr vollständig.
- Schritt 4 räumt alle Fremdschlüssel, sodass `DELETE`/Admin-Delete in Schritt 6 nicht mehr an `NO ACTION`-Constraints scheitert.
- Schritt 5 vor 6: falls `storage.objects` in Produktion eine Beziehung auf `auth.users` führt (`owner`/`owner_id`), ist das Objekt vorher entfernt. Der Bucket `avatars` bleibt für Verein/Mannschaft bestehen.
- Idempotenz: zweiter Aufruf liefert überall 0 betroffene Zeilen bzw. 404 und endet mit `{ok:true}`. Fehlt der Auth-Nutzer bereits, ist der Purge ein No-op (`emailFound:false`), weil Schritt 4 immer vor Schritt 6 lief.
- Logging: nur `userId`, Schritt, Zähler aus der Rückgabe (keine E-Mail, kein Name, kein Freitext).

Was der Purge nicht anfasst: `workspaces`, `workspace_entitlements`, `teams`, `events`, `event_series`, `exercises`-Zeilen, `mail_log`-Zeilen anderer Empfänger, `club_invitations` anderer Empfänger, `private.ai_requests`-Zeilen anderer Personen, Storage-Objekte `workspace/…` und `team/…`.

## 7. Migrationsskizze

Vorschlag: `supabase/migrations/20261218233000_account_hard_delete.sql` (nächste freie Nummer nach `20261218230000_player_login_gate.sql`). Danach in `scripts/database-schema.mjs` in die Liste `files` aufnehmen; `tests/database.test.mjs` prüft, dass jede Migration im Frischaufbau vorkommt. SQL-Testdatei als `tests/account-purge.sql` anlegen und in die Dateiliste in `tests/database.test.mjs` eintragen.

```sql
-- Harte Kontolöschung: Autoren entkoppeln, persönliche Einheiten mitlöschen,
-- KI-Abrechnung anonymisieren, Purge-Funktion für service_role.
-- Entscheidung und Begründung: docs/loeschstrategie.md

-- 1. Autorenspalten: nullable + ON DELETE SET NULL
alter table public.teams alter column created_by drop not null;
alter table public.teams drop constraint teams_created_by_fkey;
alter table public.teams add constraint teams_created_by_fkey
 foreign key(created_by) references auth.users(id) on delete set null;

alter table public.events alter column created_by drop not null;
alter table public.events drop constraint events_created_by_fkey;
alter table public.events add constraint events_created_by_fkey
 foreign key(created_by) references auth.users(id) on delete set null;

alter table public.event_series alter column created_by drop not null;
alter table public.event_series drop constraint event_series_created_by_fkey;
alter table public.event_series add constraint event_series_created_by_fkey
 foreign key(created_by) references auth.users(id) on delete set null;

alter table public.club_invitations alter column created_by drop not null;
alter table public.club_invitations drop constraint club_invitations_created_by_fkey;
alter table public.club_invitations add constraint club_invitations_created_by_fkey
 foreign key(created_by) references auth.users(id) on delete set null;
alter table public.club_invitations drop constraint club_invitations_accepted_by_fkey;
alter table public.club_invitations add constraint club_invitations_accepted_by_fkey
 foreign key(accepted_by) references auth.users(id) on delete set null;

alter table public.exercises alter column created_by drop not null;
alter table public.exercises drop constraint exercises_created_by_fkey;
alter table public.exercises add constraint exercises_created_by_fkey
 foreign key(created_by) references auth.users(id) on delete set null;
-- War "workspace_id is null or created_by is not null"; anonymisierte Vereinsübungen
-- haben workspace_id gesetzt und created_by null.
alter table public.exercises drop constraint exercises_check;

-- 2. Trainingseinheiten gehören der Person -> mitlöschen
alter table public.training_plans drop constraint training_plans_created_by_fkey;
alter table public.training_plans add constraint training_plans_created_by_fkey
 foreign key(created_by) references auth.users(id) on delete cascade;

-- 3. KI-Abrechnung: Zeile bleibt (Vereinsbudget), Personenbezug entfällt
alter table private.ai_requests alter column user_id drop not null;
alter table private.ai_requests drop constraint ai_requests_user_id_fkey;
alter table private.ai_requests add constraint ai_requests_user_id_fkey
 foreign key(user_id) references auth.users(id) on delete set null;

-- 4. Einladungsvorschauen überstehen einen gelöschten Ersteller (left join;
--    vorhandenes coalesce(...,'Ein Vereinsadministrator') greift dann).
create or replace function private.public_invitation_preview(invite_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if invite_token is null or invite_token !~ '^[a-f0-9-]{72}$' then return null; end if;
 select jsonb_build_object('club',w.name,'inviter',coalesce(nullif(left(trim(u.raw_user_meta_data->'taktelio_profile'->>'displayName'),80),''),nullif(left(trim(concat_ws(' ',u.raw_user_meta_data->'taktelio_profile'->>'firstName',u.raw_user_meta_data->'taktelio_profile'->>'lastName')),161),''),'Ein Vereinsadministrator'),'role',i.role,'team',t.name)
 into result from public.club_invitations i
 join public.workspaces w on w.id=i.workspace_id
 left join auth.users u on u.id=i.created_by
 left join public.teams t on t.id=i.team_id
 where i.token_hash=encode(sha256(convert_to(invite_token,'UTF8')),'hex')
 and i.revoked_at is null and i.accepted_at is null and i.expires_at>now();
 return result;
end $$;

create or replace function private.preview_club_invitation(invite_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null then return null; end if;
 if invite_token is null or invite_token !~ '^[a-f0-9-]{72}$' then return null; end if;
 select jsonb_build_object('club',w.name,'inviter',coalesce(nullif(left(trim(u.raw_user_meta_data->'taktelio_profile'->>'displayName'),80),''),nullif(left(trim(concat_ws(' ',u.raw_user_meta_data->'taktelio_profile'->>'firstName',u.raw_user_meta_data->'taktelio_profile'->>'lastName')),161),''),'Ein Vereinsadministrator'),'email',i.email,'expiresAt',i.expires_at,'role',i.role,'team',t.name)
 into result from public.club_invitations i
 join public.workspaces w on w.id=i.workspace_id
 left join auth.users u on u.id=i.created_by
 left join public.teams t on t.id=i.team_id
 where i.token_hash=encode(sha256(convert_to(invite_token,'UTF8')),'hex')
 and i.email=(select lower(email) from auth.users where id=auth.uid() and email_confirmed_at is not null)
 and i.revoked_at is null and i.accepted_at is null and i.expires_at>now();
 return result;
end $$;

-- 5. Purge-Funktion. Nur service_role; der Worker prüft vorher die Sitzung
--    und übergibt die ID des angemeldeten Kontos.
create or replace function private.purge_account_data(p_user uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_email text;
 v_clubs jsonb;
 v_counts jsonb:='{}'::jsonb;
 n integer;
begin
 if p_user is null then raise exception 'Benutzer-ID fehlt.'; end if;

 -- 1. Inhaber-Sperre
 select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'name',w.name) order by w.name),'[]'::jsonb)
  into v_clubs from public.workspaces w where w.owner_id=p_user;
 if jsonb_array_length(v_clubs)>0 then
  raise exception 'Verein muss zuerst an eine andere Person übergeben werden.' using errcode='P0001';
 end if;

 select nullif(btrim(lower(u.email)),'') into v_email from auth.users u where u.id=p_user;

 -- 2. Zuordnungen und Rückmeldungen der Person
 delete from public.event_responses where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('event_responses',n);
 delete from public.team_members where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('team_members',n);
 delete from public.memberships where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('memberships',n);
 delete from public.notification_preferences where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('notification_preferences',n);

 -- 3. Persönliche Trainingseinheiten
 delete from public.training_plans where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('training_plans',n);

 -- 4. Inhalte des Vereins bleiben, Autor wird entkoppelt
 update public.exercises set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('exercises',n);
 update public.teams set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('teams',n);
 update public.events set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('events',n);
 update public.event_series set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('event_series',n);
 update public.exercise_reports set created_by=null, contact=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('exercise_reports',n);
 update public.club_invitations set created_by=null where created_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('club_invitations_creator',n);
 update public.club_invitations set accepted_by=null where accepted_by=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('club_invitations_accepted_by',n);

 -- 5. Einladungen und Versandzeilen an die gelöschte Adresse
 if v_email is not null then
  delete from public.club_invitations where lower(email)=v_email;
  get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('club_invitations_email',n);
  delete from public.mail_log where lower(recipient)=v_email;
  get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('mail_log',n);
 end if;

 -- 6. KI-Abrechnung ohne Personenbezug und ohne Planinhalt
 update private.ai_requests set user_id=null, result=null where user_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('ai_requests',n);

 -- 7. Sicherheitsnetz Avatar-Version
 delete from public.image_versions where scope='user' and ref_id=p_user;
 get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('image_versions',n);

 return jsonb_build_object('ok',true,'userId',p_user,'emailFound',v_email is not null,'counts',v_counts);
end $$;

create or replace function public.purge_account_data(p_user uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select private.purge_account_data(p_user)
$$;

revoke all on function private.purge_account_data(uuid),public.purge_account_data(uuid) from public,anon,authenticated;
grant execute on function private.purge_account_data(uuid),public.purge_account_data(uuid) to service_role;
```

Hinweise zur Skizze:

- Alle Anweisungen sind einzeln wiederholbar; ein zweiter Lauf ändert nichts.
- Die Funktion arbeitet in einer Transaktion. Schlägt etwas fehl, bleibt der Auth-Nutzer unangetastet und der Endpoint kann erneut aufgerufen werden.
- `events.training_plan_id` wird beim Löschen der Einheit durch den bestehenden FK `ON DELETE SET NULL` gelöst; Trigger `event_plan_ownership` bricht bei `NULL` nicht ab.
- `exercises` behält `reviewed`/`reviewed_at`/`reviewed_by`; `exercises_reset_review` reagiert nur auf geändertes `payload`.
- Keine Änderung an Policies nötig: Der Purge läuft als Service-Role, RLS wird nicht ausgewertet. Die neuen `NULL`-Autoren erfüllen alle bestehenden Policies (keine Policy verlangt `created_by is not null` für Lesen).

## 8. Nachweis (PGlite, 18.12.2026)

Die Skizze aus Abschnitt 7 wurde mit dem Frischaufbau aus `scripts/database-schema.mjs` in PGlite ausgeführt: drei Konten (Inhaber, Trainer, Spieler), Verein, Mannschaft, Termin mit Rückmeldungen, Serie, geteilte Trainingseinheit am Termin, zwei Vereinsübungen (eine davon `reviewed`), Übungsmeldung mit Kontakt, Einladungen (offen, angenommen, an die Traineradresse), `mail_log`-Zeilen, `notification_preferences`, `image_versions`, `ai_requests`.

Ergebnis: 19 Prüfungen bestanden, keine Fremdschlüsselfehler.

- Purge durch Inhaber bricht ab („Verein muss zuerst … übergeben werden“); `authenticated` darf `purge_account_data` nicht ausführen (`permission denied`).
- Lauf als `service_role`: `event_responses` 1, `team_members` 1, `memberships` 1, `notification_preferences` 1, `training_plans` 1, `exercises` 2, `teams` 1, `events` 1, `event_series` 1, `exercise_reports` 1, `club_invitations_creator` 2, `club_invitations_accepted_by` 1, `club_invitations_email` 1, `mail_log` 1, `ai_requests` 1, `image_versions` 1.
- Zweiter Lauf: alle Zähler 0; anschließendes `delete from auth.users where id=…` ohne Fremdschlüsselfehler möglich.
- Zustand danach: Termin, Serie, Mannschaft mit `created_by NULL`; Vereinsübungen erhalten mit `created_by NULL`, die geprüfte Übung weiter `reviewed`; Trainingseinheit gelöscht, `events.training_plan_id NULL`; Rückmeldung des Spielers unverändert, die des Trainers entfernt; Übungsmeldung erhalten, `contact NULL`; Einladung für eine andere Person erhalten mit `created_by NULL`; Einladung an die Traineradresse entfernt; `mail_log`-Zeile an die Traineradresse entfernt, die an die Spieleradresse erhalten; `ai_requests`-Zeile erhalten mit `user_id NULL` und `result NULL`; Avatar-Version entfernt; Inhaber-Mitgliedschaft unverändert.
- `public.public_invitation_preview(token)` liefert nach dem Löschen des Erstellers `inviter: "Ein Vereinsadministrator"`.

Nicht in PGlite prüfbar (in Produktion verifizieren): Storage-API-Löschung des Avatars und Trigger auf `storage.objects`, GoTrue-Admin-Delete samt Sitzungen/Identitäten, tatsächliche `service_role`-Rechte auf `public.purge_account_data` per PostgREST.

## 9. Offene Punkte

1. **Freitext mit Namen** (`events.notes`, `exercises.payload`, `exercise_reports.message`, `teams.name`): Diese Inhalte bleiben mit dem Verein; sie können den Namen der gelöschten Person enthalten und werden nicht automatisch bereinigt. Es braucht eine benannte Person und einen Ablauf für die manuelle Sichtung bei begründetem Verlangen (Betreiberentscheidung, kein Code).
2. **Vereinsübungen nach Anonymisierung**: Über die App sind sie nicht mehr bearbeit- oder löschbar (Policies verlangen `created_by = auth.uid()`). Entscheidung nötig, ob Admins eigene Übungen verwalten dürfen (Policy-Erweiterung) oder ob ein Service-Role-Skript sie pflegt. Nicht Teil dieser Migration.
3. **Anwesenheitsquoten**: Mitlöschen der `event_responses` senkt rückwirkend die Zähler vergangener Termine. Falls der Verein historische Quoten braucht, ist die Alternative `user_id NULL` + Platzhalter-Autor; sie wurde bewusst nicht gewählt (Aussage über Person).
4. **Bestand weich gelöschter Konten** (`taktelio_deleted_at` gesetzt): Der Purge funktioniert für sie genauso. Ob ein Bestandslauf gewünscht ist (welche Konten, wann, durch wen), ist eine Betreiberentscheidung.
5. **Versandprotokoll `mail_log`**: Entschieden wird gelöscht. Falls Vereine Versandnachweise bei Bedarf aufbewahren müssen, ist die Alternative, `recipient` zu pseudonymisieren; das ist rechtlich zu prüfen.
6. **Rechtliche Prüfung** der Einordnung insgesamt (Art. 17 DSGVO, berechtigtes Interesse an Vereinshistorie, minderjährige Spieler, Aufbewahrungsfristen) steht aus. Dieses Dokument ist eine technische Einordnung.
7. **GoTrue-Admin-Delete** muss am Testkonto bestätigt werden: Sitzungen, `auth.identities`, Rate-Limit-Zeilen und ein eventuelles Auth-Audit-Log werden von Supabase entfernt bzw. nicht entfernt. Der Smoke-Test der Umsetzung muss prüfen, dass das Testkonto danach nicht mehr anmeldbar ist.
8. **`player_login_requests`**: Sofortlöschung per `email_hash` (braucht `AI_LIMIT_SECRET` im Löschpfad) oder Akzeptanz der 24-h-Selbstbereinigung. Empfehlung: Selbstbereinigung, kein zusätzlicher Geheimnispfad im Lösch-Endpoint.
9. **`exercises.reviewed_by`**: Kann bei manueller Pflege einen Klarnamen enthalten; bleibt technisch stehen. Bei Bedarf manuell leeren.
10. **Verein mit nur einem Mitglied**: Der Inhaber kann nicht löschen, solange niemand anderes Mitglied ist. Ablauf: Person einladen, annehmen lassen, Verein übergeben, dann löschen. Der Endpoint muss das über `ownedClubs` verständlich melden.
11. **Weiche Löschung als eigener Weg**: `soft_delete_account` bleibt Vorstufe der harten Löschung. Ob „Konto deaktivieren“ zusätzlich als eigener Nutzerweg angeboten wird, ist offen; derzeit ist `/api/account/delete` der einzige Weg.

## 10. Nicht Teil dieser Entscheidung

Datenexport (`t_de82b23b`), Bau des Endpoints und der Migration (`t_e932bc0c`), Support- und Datenschutzseite (`t_f32e9287`), Entfernung der weichen Löschung, Vereinslöschung, Aufbewahrungsfristen für Vereinsdaten, Backup-Aufbewahrung (dort gelten die Fristen aus `docs/runbook-backup-restore.md`).
