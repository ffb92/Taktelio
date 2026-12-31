# Serientermine: Datenmodell und Rückrollplan

## Additive Basismigration

[20261218210000_event_series.sql](../supabase/migrations/20261218210000_event_series.sql) legt `public.event_series` an. Die Serie enthält die Regel und die Vorlage für eine Mannschaft im Verein. Jedes Vorkommen ist ein echter Termin mit eigener `events.id`. So bleiben Rückmeldungen, Anwesenheit und Planbezug am jeweiligen Termin. Es gibt keine zweite, virtuelle Terminliste.

| Neue Spalte in `public.events` | Bedeutung |
| --- | --- |
| `series_id uuid` | `NULL` für Einzeltermine, sonst Serien-ID. Der Fremdschlüssel enthält auch `workspace_id` und verhindert vereinsfremde Verweise. |
| `series_date date` | `NULL` für Einzeltermine, sonst der ursprüngliche Kalendertag in der Serienzeitzone. Bleibt auch beim Verschieben erhalten. Der partielle Unique-Index erlaubt je Serie und Tag nur ein Vorkommen. |
| `series_status text NOT NULL DEFAULT 'regular'` | `regular` für Einzeltermine und reguläre Vorkommen, `modified` für Änderungen, `cancelled` für Absagen mit `cancelled_at`. |

Die Migration schreibt keine Bestandszeile um. Alte Inserts ohne Serienfelder bleiben gültig. Für eine Absage ist weiterhin `cancelled_at` maßgeblich, auch bei Einzelterminen. Als Ausnahme gilt ein Vorkommen mit abweichendem Status **oder** gesetztem `cancelled_at`. Änderungen, Absagen und Reaktivierungen (`modified`) betreffen nur diese Zeile, nicht die Regel. Nachtragen darf vorhandene Vorkommen nicht überschreiben.

## Regel und aktueller Schemastand

- `starts_on` ist das erste Vorkommen. Die Basis bindet `weekday` an dessen ISO-Wochentag (Montag = 1, Sonntag = 7). `weekly` wiederholt alle sieben, `biweekly` alle vierzehn Kalendertage. `ends_on` ist einschließlich, frühestens `starts_on`; `NULL` bedeutet unbegrenzt. `ended_at` stoppt das Nachtragen.
- `starts_time` und `time_zone` (Standard `Europe/Berlin`) bestimmen je Kalendertag den UTC-Beginn. Nicht einfach UTC-Wochen addieren: Die lokale Trainingszeit soll bei Zeitumstellungen gleich bleiben. Dauer, Treffpunkt und Rückmeldefrist sind Minutenabstände zum Beginn.
- **Nicht mit der Basismigration verwechseln:** [20261227140000_event_series_patterns.sql](../supabase/migrations/20261227140000_event_series_patterns.sql) überträgt `weekday` nach `weekdays` und entfernt die alte **Serien**spalte. Diese spätere Erweiterung ist nicht rein additiv. Sie unterstützt mehrere sortierte ISO-Tage und `monthly` mit `day_of_month`. Beim Zweiwochentakt zählt die Montag beginnende Woche des ersten Vorkommens als Woche null. `materialized_until` markiert den bearbeiteten Zeitraum, `client_request_id` schützt vor doppelter Anlage je Verein.
- Die aktuelle Anwendung benötigt beide Migrationen sowie die weiteren, in `scripts/database-schema.mjs` aufgeführten Terminspalten. Nicht die Basis erneut ausführen. RLS erlaubt Lesen für Vereinsadmins oder Mannschaftsmitglieder, Verwaltung für Vereinsadmins oder Trainer der Mannschaft. Seit der Erweiterung darf `authenticated` bei bestehenden Terminen den Status, aber nicht `series_id` oder `series_date` ändern.

## Lese- und Schreibwege

- `worker/api.mjs` → `worker/events.mjs`: Liste, Woche und Anwesenheit verwenden `load` und `eventRows` (Sortierung nach tatsächlichem `starts_at`). `seriesForEvents` lädt Regeln nur für referenzierte Serien. `Events.jsx` und `EventsWeek.jsx` verwenden dieselben Termin-IDs.
- `worker/events.mjs`: Einzelanlage und Spielplanimport (`MatchImportDialog.jsx`) brauchen keine Serienfelder. `update` und `cancel` setzen bei Serien den Ausnahmestatus. `delete` ist über die Einzeltermin-API nur ohne Serie erlaubt. `respond` schreibt `event_responses` pro Termin und Person. `open-responses.mjs`, `event-reminders.mjs`, `event-mail.mjs` und das Mailprotokoll arbeiten je Termin.
- `shared/event-series.mjs` berechnet die Tage. `worker/event-series.mjs` legt die Regel an, erzeugt Termine rollierend und verarbeitet `extend` und `end`. Beenden ab einem Datum entfernt auch geänderte und abgesagte Vorkommen ab diesem **ursprünglichen** Tag. Das ist keine Einzelabsage.
- Kontoexport und Kontolöschung lesen bzw. anonymisieren Termine und Serien (`export_user_data`, `purge_account_data`). Löschungen von Verein oder Mannschaft können Serien samt Terminen entfernen. Beim Löschen eines Termins entfallen seine Rückmeldungen; der Verweis im Mailprotokoll wird auf `NULL` gesetzt.

## Prüfen und zurückrollen

1. Vor dem Einspielen einen wiederherstellbaren Snapshot sichern. Auf einer isolierten Kopie vor und nach der Migration unter denselben Nutzerrollen alle bisherigen Terminspalten nach ID, die sortierte Liste und Rückmeldungen vergleichen. Für alle alten Termine `series_id IS NULL`, `series_date IS NULL` und `series_status = 'regular'` prüfen. Zusätzlich die aktuelle Worker-Spaltenliste nach allen Folgemigrationen testen.
2. Bei einem Fehler vor dem Commit die Transaktion einschließlich Migrationseintrag zurückrollen. `scripts/apply-migrations.mjs` verwendet eine Transaktion **je Datei**, nicht für die gesamte Kette.
3. Nach dem Commit zuerst Serien-Schreibzugriffe und Nachtragen stoppen. Die additive Struktur stehen lassen und nötigenfalls auf eine kompatible Anwendung zurückgehen. Alte Clients dürfen Serientermine nicht wie unabhängige Einzeltermine löschen. **Keine Serien zum Rückrollen löschen:** `ON DELETE CASCADE` entfernt Vorkommen und damit Rückmeldungen.
4. Ist die Rückkehr zum alten Schema zwingend, den Snapshot separat wiederherstellen, zwischenzeitliche Schreibvorgänge abgleichen und erst nach Prüfung von Liste, Antworten, RLS, Export und Kontolöschung umschalten. Nicht blind Spalten entfernen oder die History umschreiben. Mehrere Wochentage und Monatsregeln lassen sich nicht verlustfrei auf `weekday` reduzieren.
