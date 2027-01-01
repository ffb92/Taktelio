# Datenexport des eigenen Kontos

Nutzer laden ihre eigenen personenbezogenen Daten als Datei herunter
(DSGVO-Auskunft/Art.-20-Export). Der Export ist rein serverseitig; eine
Oberfläche im Profil ist nicht Teil dieser Änderung.

## Route und Berechtigung

- `GET /api/account/export` (nur `GET`; alles andere `405`).
- Die Person wird ausschließlich aus dem bestätigten Sitzungs-Cookie
  `__Host-trainer-access` bestimmt (`verifiedUser`: gültiges Supabase-Token,
  bestätigte E-Mail-Adresse, kein Recovery-Token). Ohne Sitzung `401`.
- Es gibt keinen Parameter und keinen Header für eine Nutzer-ID. `?userId=…`
  oder `x-user-id` werden ignoriert. Die Datenbankfunktion
  `public.export_user_data()` ruft `private.export_user_data()` auf und liest
  dort `auth.uid()`; alle Abfragen filtern auf diese Kennung. Fremde Zeilen
  sind damit auch dann ausgeschlossen, wenn die Person sie im Verein sehen
  darf (z. B. geteilte Pläne oder Termine anderer).
- Wer eine eigene Sitzung hat, erhält nur die eigenen Daten. Es gibt keinen
  Weg, den Export einer anderen Person abzurufen.

## Antwort

| Kopf | Wert |
| --- | --- |
| Status | `200` |
| `Content-Type` | `application/json; charset=utf-8` |
| `Content-Disposition` | `attachment; filename="taktelio-datenexport-YYYY-MM-DD.json"` (Datum in UTC) |
| `Cache-Control` | `no-store` |
| `X-Content-Type-Options` | `nosniff` |

Fehler kommen als JSON ohne Datei:

| Status | Grund |
| --- | --- |
| `401` | keine, ungültige oder unbestätigte Sitzung |
| `403` | Datenbank verweigert den Zugriff |
| `405` | andere Methode als `GET` |
| `413` | Datei größer als 10 MB (`EXPORT_LIMIT_BYTES` in `worker/account.mjs`) |
| `503` | Datenbank nicht erreichbar, Zeitüberschreitung (15 s) oder unerwartete Antwort |

## Format

JSON mit `format: "taktelio-datenexport"`, `version: 1`, `exportedAt`,
`account` und den Datenbankbereichen. `account` kommt aus der bestätigten
Sitzung (Profil, Sichtbarkeit, Benachrichtigung); alles andere liefert
`private.export_user_data()` als JSON.

| Schlüssel | Inhalt | Quelle |
| --- | --- | --- |
| `account` | ID, E-Mail, Profil (Name, Qualifikation, Telefon), Sichtbarkeit, E-Mail-Benachrichtigung, Kontoanlage, letzte Anmeldung, Löschmarkierung | Supabase Auth (`verifiedUser`) |
| `ownedWorkspaces` | Vereine, deren Inhaber die Person ist | `public.workspaces.owner_id` |
| `memberships` | Vereinszugehörigkeiten mit Rolle und Vereinsname | `public.memberships` |
| `teams` | Mannschaftszugehörigkeiten mit Rolle und Beitritt | `public.team_members` |
| `teamPermissions` | Zusatzrechte je Mannschaft (`teamId`, `teamName`, `permission`, z. B. `cash.write`) | `public.team_permissions.user_id` |
| `clubInvitations` | Einladungen an die eigene Adresse oder von ihr angenommen | `public.club_invitations` |
| `trainingPlans` | eigene Trainingspläne samt `payload`, Verein und Mannschaft | `public.training_plans.created_by` |
| `exercises` | eigene Übungsentwürfe samt Prüfkennzeichnung | `public.exercises.created_by` |
| `events` | selbst angelegte Termine | `public.events.created_by` |
| `eventSeries` | selbst angelegte Terminserien | `public.event_series.created_by` |
| `eventResponses` | eigene Rückmeldungen mit Termin, Titel, Team und Notiz | `public.event_responses.user_id` |
| `exerciseReports` | eigene Problem-Meldungen samt Kontaktfeld und Bearbeitungsstand | `public.exercise_reports.created_by` |
| `notificationPreferences` | E-Mail-Benachrichtigung an/aus | `public.notification_preferences.user_id` |
| `emailLog` | Versandprotokoll an die eigene Adresse (Vorlage, Status, Versuche, Termin, Zeiten) | `public.mail_log.recipient` |
| `avatar` | Zeitpunkt der letzten Änderung des Profilbilds | `public.image_versions` (Scope `user`) |
| `team_fees` | selbst angelegte Beiträge mit Verein, Mannschaft, Titel, Betrag, Saison und Fälligkeit | `public.team_fees.created_by` |
| `team_cash_entries` | selbst angelegte Ein-/Ausgaben mit Verein, Mannschaft, Art, Betrag, Datum und Beschreibung | `public.team_cash_entries.created_by` |
| `team_fee_charges` | eigener Zahlungsstand je Beitrag (Status, bezahlt am, Notiz); die Zuordnung anderer Spieler desselben Beitrags ist nicht enthalten | `public.team_fee_charges.user_id` |
| `coachConversations` | eigene Chat-Unterhaltungen des Co-Trainers (Titel, Verein, Mannschaft, Zeiten) | `public.coach_conversations.user_id` |
| `coachMessages` | eigene Chat-Nachrichten des Co-Trainers inklusive Vorschlag und Bearbeitungsstand (Rolle, Inhalt, `proposal`, `proposalStatus`) | `public.coach_messages` über `public.coach_conversations.user_id` |
| `team_penalties` | eigene Strafen mit Verein, Mannschaft, Titel, Betrag, Status, bezahlt am, Notiz und Anlagezeitpunkt; Strafen anderer Spieler sind nicht enthalten | `public.team_penalties.user_id` |
| `team_penalty_catalog` | selbst angelegte Einträge des Strafenkatalogs mit Verein, Mannschaft, Titel, Betrag und Zeitstempeln | `public.team_penalty_catalog.created_by` |
| `socialLogos` | selbst angelegte Logos des Vereins (Vereinslogo und Gegnerlogos) mit Art, Gegnerschlüssel und Gegnername | `public.social_logos.created_by` |
| `socialBackgrounds` | selbst angelegte KI-Hintergründe mit Mannschaft, Stimmung und Zeitstempeln | `public.social_backgrounds.created_by` |

Die Datei wird mit 2 Leerzeichen eingerückt. Avatar-Dateien selbst liegen im
Storage-Bucket `avatars` und sind über ihre öffentliche URL erreichbar; die
Datei enthält nur den Änderungszeitpunkt, kein Bild (kein ZIP).

## Bewusst nicht enthalten

- Antworten anderer Personen auf eigene Termine (fremde Namen, Notizen).
- Einladungen, die die Person an Dritte verschickt hat, und die dort
  gespeicherte fremde E-Mail-Adresse. Bei angenommener eigener Einladung wird
  die eingeladene Adresse nur ausgegeben, wenn sie der eigenen E-Mail
  entspricht.
- `private.ai_requests`: nur Kennzahlen, Kosten und ein Fingerprint, kein
  Inhalt; Zugriff läuft über das Gate-Geheimnis.
- `public.player_login_requests`: nur Hashes von E-Mail und IP, werden nach
  einem Tag gelöscht.
- Passwörter, Sitzungstoken, `app_metadata` und `dedup_key`/Fehlertexte des
  Versandprotokolls.

## Grenzen

- Gesamtgröße höchstens 10 MB; darüber `413`, es wird keine Teilmenge
  ausgeliefert.
- Datenbankabfrage mit 15 s Zeitlimit (`query` in `worker/account.mjs`).
- Der Export ist eine Momentaufnahme in einer einzigen Datenbankfunktion, damit
  die Bereiche zueinander passen.

## Betrieb und Tests

- Migration `supabase/migrations/20261218233000_user_data_export.sql` vor dem
  Ausrollen des Workers anwenden (`npx supabase db push --remote`). Sie legt
  `private.export_user_data()` und den Wrapper `public.export_user_data()` an
  und vergibt `execute` nur an `authenticated`.
- `tests/user-data-export.sql` prüft in PGlite (Teil von `npm test` und
  `npm run test:db`): eigene Daten enthalten, Daten anderer Personen im selben
  Verein ausgeschlossen, an Dritte gerichtete Einladungen ausgeschlossen,
  Ablehnung ohne Sitzung und für `anon`.
- `tests/user-data-export.test.mjs` prüft den Worker: Sitzungspflicht (auch
  bestätigte E-Mail und kein Recovery-Token), Header und Dateiname, ignorierte
  Nutzer-ID-Parameter, keine Secrets in der Datei, Fehler- und Größenlimit.
