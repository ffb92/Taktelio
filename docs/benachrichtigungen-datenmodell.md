# E-Mail-Benachrichtigungen: Opt-out je Person

Jede Person (Spieler oder Trainer) kann E-Mail-Benachrichtigungen zu Terminen
abbestellen. Der Schalter gilt für die Person, nicht je Verein oder Mannschaft.
Ohne Aussage oder ohne gespeicherten Wert wird benachrichtigt (Default true).

## Datenmodell

Migration `supabase/migrations/20261218213000_email_notification_optout.sql`.

- Tabelle `public.notification_preferences`: `user_id uuid` (Primärschlüssel,
  verweist auf `auth.users(id)` mit `on delete cascade`),
  `email_notifications_enabled boolean not null default true`,
  `updated_at timestamptz not null default now()`.
- Warum keine Spalte auf `public.memberships` oder `public.team_members`: Eine
  Person kann in mehreren Vereinen und Mannschaften sein, der Opt-out gilt aber
  für die Person. Eine eigene Personentabelle gibt es im Schema nicht, Personen
  sind `auth.users`. Eine Zeile je `user_id` ist der bestehende Personenbegriff.
- Fehlt eine Zeile, gilt `true` (siehe `should_notify` und Roster).

### Quelle der Wahrheit beim Schreiben

Der Schalter liegt im Profil unter
`auth.users.raw_user_meta_data.taktelio_notifications.emailNotificationsEnabled`.
Die API speichert ihn dort zusammen mit `taktelio_profile` und
`taktelio_visibility` über die Supabase-Auth-API.

Der Trigger `on_auth_user_notification_preferences` (Funktion
`private.sync_notification_preferences`) spiegelt jede Änderung an
`raw_user_meta_data` in derselben Transaktion nach
`public.notification_preferences`. Neue Konten bekommen ihre Zeile beim Anlegen.
Regel: `taktelio_notifications` gilt, sonst `taktelio_profile`, sonst `true`.
Nur ein echter JSON-Wert `false` schaltet ab, Zeichenketten wie `"false"` nicht.
Die Migration legt für alle bestehenden Konten Zeilen mit dem Wert aus dem
Profil an, sonst `true` (kein separater Backfill nötig).

### Rechte

Row Level Security auf `public.notification_preferences`: `authenticated` liest,
legt an und ändert nur die eigene Zeile (`user_id = auth.uid()`). `anon` und
`authenticated` haben kein `delete`-Recht. Abfragen über andere Personen laufen
ausschließlich über SECURITY-DEFINER-Funktionen.

### Reversibilität

Die Migration ist additiv: neue Tabelle, neue Funktionen, ein Trigger auf
`auth.users`, und `workspace_roster` wird wegen der geänderten Rückgabeform neu
angelegt. Bestehende Tabellen und Daten bleiben unangetastet. Die
Rückbau-Befehle stehen als Kommentar am Kopf der Migrationsdatei: Trigger,
Funktionen und Tabelle droppen, `workspace_roster` wie in
`20261205200000_account_lifecycle.sql` neu anlegen. Das Profilfeld
`taktelio_notifications` bleibt in `raw_user_meta_data` liegen und wird von
älterem Code ignoriert.

## Profil-API

- Lesen: `publicUser` (`worker/profile.mjs`) liefert `emailNotificationsEnabled`
  (boolean, Default true) neben `profile` und `visibility`, also in
  `GET /api/auth/me` und in der Antwort von `POST /api/auth/profile`.
- Schreiben: `POST /api/auth/profile` (`worker/auth.mjs`) akzeptiert optionales
  Top-Level-Feld `emailNotificationsEnabled: boolean`. Fehlt es, bleibt der
  gespeicherte Wert erhalten, damit ältere Aufrufe ihn nicht überschreiben.
  Ein Wert, der kein boolean ist, ergibt `400`
  (`validateEmailNotifications`).
- Wirksamkeit: Das Feld wird im selben PUT in die Profil-Metadaten geschrieben
  und vom Trigger sofort in `notification_preferences` gespiegelt; jede weitere
  Empfängerabfrage liest die neue Zeile.

## Empfänger filtern

- `shouldNotify(person)` und `notifyRecipients(people)` in `worker/profile.mjs`:
  akzeptieren Profilobjekte (`emailNotificationsEnabled`, auch in `profile`)
  und Roster-Zeilen aus `workspace_roster` (`email_notifications_enabled`).
  Unbekannt oder fehlend bedeutet benachrichtigen.
- `public.workspace_roster(wid)` liefert die Spalte `email_notifications_enabled`
  (`coalesce(np.email_notifications_enabled, true)`) mit. `worker/event-mail.mjs`
  filtert in `eligibleRecipients` auf `email_notifications_enabled !== false`,
  vorhandene Adresse, nicht gelöscht und passende Mannschaft.
- `worker/event-reminders.mjs` liest den Schalter aus demselben Roster und
  führt abgemeldete Spieler als `unreachable` mit Grund `opted_out`.
- Datenbankfunktion `public.should_notify(uid)` (Wrapper um
  `private.should_notify`) liefert den Schalter einer einzelnen Person; ohne
  Zeile `true`. Ausführbar für `authenticated`.

## Kontenexport

Der Kontenexport enthält den Schalter: `GET /api/account/export` unter
`account.emailNotificationsEnabled` (`worker/account.mjs`), der
Datenbankexport unter `notificationPreferences` (`public.export_user_data`).

## Oberfläche

Der Schalter „Termin-Mails“ liegt im Profil (`src/components/Profile.jsx`) und
sendet `{profile, visibility, emailNotificationsEnabled}` an
`POST /api/auth/profile`. Bei Fehler wird der Schalter zurückgesetzt.

## Tests

- `tests/notification-preferences.sql`: Migration, Bestandswerte, Trigger,
  Rechte, `should_notify`, Roster-Spalte, Konto-Löschung per Cascade.
- `tests/profile-notifications.test.mjs`: Profilroute speichert das Feld und
  behält es, wenn es fehlt; `shouldNotify` filtert abgemeldete Personen.
- `tests/profile.test.mjs`: `publicUser` und Profilvalidierung.
- `tests/event-mail.test.mjs`: Opt-out verhindert Versand, Claim und
  `mail_log`-Eintrag.
- `tests/event-reminders.test.mjs`: Erinnerungen überspringen `opted_out`.
- `tests/user-data-export.test.mjs`: Export enthält den Schalter.
