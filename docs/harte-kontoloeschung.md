# Harte Kontolöschung über die Service-Rolle

Umsetzung der Entscheidung aus [loeschstrategie.md](loeschstrategie.md). Stand 19.12.2026: Code und Migration sind in Produktion ausgerollt und angewendet (`20261219000000_account_hard_delete`). Ohne `SUPABASE_SERVICE_ROLE_KEY` in Vercel scheitert die Kontolöschung weiterhin mit 503.

## Bestandteile

| Teil | Datei | Inhalt |
| --- | --- | --- |
| Migration | `supabase/migrations/20261219000000_account_hard_delete.sql` | Fremdschlüssel auf `auth.users` gemäß Strategie (§3), Einladungsvorschauen mit `left join`, Funktionen `private.purge_account_data(uuid)` und `public.purge_account_data(uuid)`, Rechte nur für `service_role` |
| Worker | `worker/account.mjs` | `POST /api/account/delete` führt die Schritte 1–7 der Strategie aus; `deleteAccount` nutzt den Service-Role-Key ausschließlich serverseitig |
| API-Einstieg | `worker/api.mjs` | reicht `env` an `accountApi` durch |
| Oberfläche | `src/components/Profile.jsx` | Bestätigung per Tippwort `LÖSCHEN`, Beschreibung der endgültigen Löschung |
| Konfiguration | `.env.example` | `SUPABASE_SERVICE_ROLE_KEY` als reine Servervariable dokumentiert |

Die Migrationsnummer weicht von der Skizze in `loeschstrategie.md` (§7 schlug `20261218233000` vor) ab, weil diese Nummer inzwischen von `20261218233000_user_data_export.sql` belegt ist. Die Migration ist in `scripts/database-schema.mjs` eingetragen.

## Migration im Einzelnen

- `exercises.created_by`, `teams.created_by`, `events.created_by`, `event_series.created_by`, `club_invitations.created_by/accepted_by`: nullable, Fremdschlüssel `on delete set null`. Der Check `exercises_check` entfällt, weil anonymisierte Vereinsübungen `workspace_id` gesetzt und `created_by NULL` haben.
- `training_plans.created_by`: `on delete cascade`, weil persönliche Einheiten mitgelöscht werden. `events.training_plan_id` bleibt über den bestehenden `on delete set null` gelöst.
- `private.ai_requests.user_id`: nullable, `on delete set null`; die Abrechnungszeile bleibt für das Vereinsbudget erhalten.
- `private.public_invitation_preview` und `private.preview_club_invitation` verwenden `left join auth.users`; nach Anonymisierung des Erstellers greift das vorhandene `coalesce(..., 'Ein Vereinsadministrator')`.
- `purge_account_data` arbeitet in einer Transaktion und ist wiederholbar:
  1. Inhaber-Sperre: existiert ein `workspaces.owner_id = p_user`, bricht die Funktion mit `Verein muss zuerst an eine andere Person übergeben werden.` ab.
  2. Löscht `event_responses`, `team_members`, `memberships`, `notification_preferences`, `training_plans` der Person.
  3. Setzt Autoren auf `NULL`: `exercises`, `teams`, `events`, `event_series`, `club_invitations.created_by/accepted_by`, `exercise_reports.created_by` (zusätzlich `contact = NULL`).
  4. Löscht `club_invitations` und `mail_log`-Zeilen mit der E-Mail-Adresse des Kontos (aus `auth.users`).
  5. Leert `private.ai_requests.user_id` und `result`.
  6. Löscht `image_versions` mit `scope='user'` als Sicherheitsnetz zum Storage-Delete.
- `grant usage on schema private to service_role` und `grant execute` auf beide Funktionsvarianten; `public`, `anon` und `authenticated` haben kein Ausführungsrecht.

## Endpoint `POST /api/account/delete`

Reihenfolge (wie Strategie §6):

1. Nur `POST`, eigener `Origin`, bestätigte Sitzung (`verifiedUser`), Größenlimit 2000 Byte.
2. Body muss `{confirm: true, confirmation: "LÖSCHEN"}` enthalten; ohne Tippwort `400`. Eine Konto-ID aus Body, Query oder Headern wird nicht gelesen; verwendet wird ausschließlich `user.id` aus dem geprüften Token.
3. Prüft den Service-Role-Key aus `env.SUPABASE_SERVICE_ROLE_KEY`. Fehlt er, antwortet der Endpoint `503`, ohne Daten zu ändern.
4. `rpc/account_deletion_status` mit Nutzer-Token. Ist `ownedClubs` nicht leer, antwortet der Endpoint `409` mit den Vereinsnamen („zuerst übergeben“) und ändert nichts.
5. `rpc/soft_delete_account` mit Nutzer-Token (Markierung, Profilmetadaten leeren).
6. `rpc/purge_account_data` mit Service-Rolle und `{p_user: user.id}`.
7. `DELETE /storage/v1/object/avatars/user/{user.id}.webp` mit Service-Rolle; `404` oder „not found“ gilt als erledigt.
8. `DELETE /auth/v1/admin/users/{user.id}` mit Service-Rolle; `404` gilt als erledigt.
9. `POST /auth/v1/logout` (best effort) und Cookies `__Host-trainer-access`/`-refresh` mit `Max-Age=0` löschen; Antwort `{ok:true}`.

Fehlerbehandlung und Idempotenz:

- Fehler in Schritt 6–8 beenden den Aufruf mit `503` und verständlicher Meldung. Das Konto bleibt weich gelöscht; ein erneuter Aufruf setzt ab Schritt 4 idempotent fort (Purge-Zähler 0, Avatar/Auth-Delete `404` toleriert).
- Nach erfolgreichem Abschluss liefert ein zweiter Aufruf mit demselben Cookie `401` („Bitte anmelden.“), weil der Auth-Nutzer nicht mehr existiert. Kein `500`.
- Logging enthält nur `userId`, Schritt und Status-/Fehlercode bzw. bei Erfolg `userId` und die Zähler des Purges (`account_delete_failed` / `account_deleted`). Keine E-Mail, kein Name, kein Freitext, kein Secret.

## Nachweis

- `tests/account-purge.sql` (läuft in `npm run test:db` und `npm test` über `tests/database.test.mjs`): Seed mit Inhaber, Zielkonto und Spieler; prüft Ausführungsverbot für `authenticated`, Inhaber-Sperre für `service_role`, Purge-Zähler, verbliebene/anonymisierte Zeilen je Relation, unveränderte Prüfkennzeichnung einer Übung, Einladungsvorschau ohne Ersteller, zweiten und dritten Lauf mit Zähler 0 sowie anschließendes `delete from auth.users` ohne Fremdschlüsselfehler.
- `tests/account.test.mjs`: Prüft Sitzungs-/Origin-/Bestätigungspflicht, Reihenfolge der Aufrufe, Trennung von Nutzer-Token und Service-Rolle, Ignorieren fremder IDs, Inhaber-Ablehnung, fehlenden Key, Teilfehler samt Log-Inhalt und Wiederholung, `404`-Toleranz sowie den zweiten Aufruf ohne `500`.
- `tests/account-delete-ui.test.mjs`: bestätigt, dass der destruktive Button erst nach getipptem `LÖSCHEN` aktiv ist und der Request `{confirm:true,confirmation:"LÖSCHEN"}` sendet; Inhaber sehen weiterhin nur den Übergabehinweis.
- `tests/fixtures/database.mjs`: PGlite-Testadapter legt jetzt `service_role` (nologin, `bypassrls`) an, damit die Rechte der Migration wie in Supabase geprüft werden.

Nicht in PGlite geprüft und in Produktion zu bestätigen:

- Storage-API-Löschung des Avatars mit Service-Rolle und ein eventueller Trigger auf `storage.objects`.
- GoTrue-Admin-Delete: dass Sitzungen und `auth.identities` entfernt werden und das Konto danach nicht mehr anmeldbar ist.
- Tatsächliche `service_role`-Rechte auf `public.purge_account_data` über PostgREST (Schema-Usage, Header `apikey`/`Authorization`).
- Die Migration wurde nicht auf die Produktionsdatenbank angewendet; `npm test` ist lokal gelaufen.

## Ausrollen

1. Vor dem Worker-Deploy `npx supabase db push --remote` ausführen (lässt die Funktion erst nach dem Push existieren).
2. In Vercel `SUPABASE_SERVICE_ROLE_KEY` als Servervariable (Production/Preview) setzen; nicht als `VITE_`-Variable und nicht in `.env.local` committen.
3. Smoke-Test mit einem Testkonto ohne Verein: löschen, danach Anmeldung schlägt fehl, Roster/Mitgliederliste ohne den Eintrag, Termine/Übungen ohne Autor, `ai_requests`-Zeile ohne `user_id`/`result`.
4. Offene Punkte aus `loeschstrategie.md` §9 bleiben bestehen (u. a. Freitext mit Namen, Vereinsübungen nach Anonymisierung nicht mehr über die App bearbeitbar, Anwesenheitsquoten, Bestandslauf weich gelöschter Konten).
