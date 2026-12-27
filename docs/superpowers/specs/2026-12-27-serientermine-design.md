# Serientermine – Design

Stand: 27.12.2026, Branch `feature/termine`. Grundlage: Bestand in `worker/events.mjs`, `src/components/Events.jsx`, `EventsWeek.jsx`, `shared/events.mjs`, Migration `20261218210000_event_series.sql` und Produktentscheidungen von Benni vom 27.12.2026.

## 1. Ziel und Warum

Trainer sollen wiederkehrende Termine (wöchentliches Training, zweiwöchentliche Einheiten, monatliche Treffen, mehrere Wochentage in einer Serie) einmal anlegen und nicht jede Woche einzeln tippen. Spieler sagen wie gewohnt je Termin zu oder ab, Trainer sehen Anwesenheit und können je Termin erinnern.

Die Datenbank enthält dafür seit `20261218210000_event_series.sql` bereits das Serienmodell (`event_series`, `events.series_id/series_date/series_status`, RLS). Es fehlen API und Oberfläche. Außerdem deckt das vorhandene Modell nur `weekly`/`biweekly` mit genau einem Wochentag ab; gewünscht sind mehrere Wochentage und monatlich.

## 2. Marktvergleich (SpielerPlus, Spond, TeamSnap)

Recherchiert am 27.12.2026 aus den Hilfeseiten der Anbieter:

| Anbieter | Regeln | Ende | Ändern/Löschen einer Serie | Weitere Punkte |
|---|---|---|---|---|
| SpielerPlus | Wochentag, Intervall, Zeitraum (Hilfe: „Wochentag, Intervall und den Zeitraum“) | Zeitraum bei Anlage | Bearbeiten → Löschen → „Nur dieses Training“ oder „Alle Trainings“; „Alle Trainings“ löscht den gewählten und alle folgenden Termine, frühere bleiben | Einstellung „Spieler müssen zusagen“ (Standard) oder „Spieler müssen absagen“ (alle stehen auf zugesagt), Zu-/Absagefrist, Trainer-Antworten abschaltbar |
| Spond | Jede Woche, jede zweite Woche, jeden Monat; monatlich am selben Kalendertag unabhängig vom Wochentag | ohne Enddatum oder mit Datum | „Nur dieses Event“ oder „Dieses und alle zukünftigen Events“ bearbeiten oder löschen | Einladungen bis 14 Tage vor jedem Termin automatisch, „Jetzt senden“ je Termin; Frist: nach Ablauf nur noch Absage möglich; Warteliste, Höchstteilnehmer |
| TeamSnap | Wiederholungsfrequenz, „Until“-Datum | Datum | Wiederholte Termine verwalten (`Manage Repeating Events`) | Spiele und Events getrennt |

Quellen:
- https://support.spielerplus.de/hc/de/articles/4402731742737-Wie-erstelle-ich-einen-Serientermin
- https://support.spielerplus.de/hc/de/articles/9632102478353-Wie-kann-ich-einen-Serientermin-verk%C3%BCrzen
- https://support.spielerplus.de/hc/de/articles/10432637475217-Wie-kann-ich-einen-Termin-aus-einer-Terminserie-l%C3%B6schen
- https://support.spielerplus.de/hc/de/articles/8294249861393-Wie-kann-ich-einstellen-dass-Mitglieder-bei-einem-Termin-aktiv-absagen-m%C3%BCssen
- https://help.spond.com/app/de/articles/127163-erstellen-und-verwalten-von-events-in-spond-gruppen
- https://help.spond.com/app/de/articles/129730-funktionen-von-events
- https://help.spond.com/app/de/articles/140738-wiederkehrendes-event
- https://helpme.teamsnap.com/article/307-manage-repeating-events

Übernommen:
- Mehrere Wochentage je Serie (geht über SpielerPlus hinaus, gewünscht von Benni).
- Monatlich am selben Kalendertag (wie Spond).
- Ende optional, unbegrenzte Serie möglich (wie Spond); Termine werden rollierend erzeugt.
- Einzeltermin ändern/absagen wie ein Einzeltermin; Serie über eigenes Menü beenden, das den gewählten und alle folgenden Termine entfernt und frühere stehen lässt (wie „Alle Trainings“ bei SpielerPlus, „ab hier“).
- Detailansicht nennt die Wiederholung in Worten („Jede Woche Mo und Do · bis 31.03.2027“).

Nicht übernommen (bewusst, eigener späterer Auftrag):
- Automatische Einladungsmails vor jedem Termin (Spond). Taktelio hat keinen Einladungsflow je Termin; Mails gehen nur bei ausdrücklichen Änderungen.
- „Spieler müssen absagen“ als Standard, Zu-/Absagefrist nur noch für Absage, Warteliste, Höchstteilnehmer.
- „Dieses und alle zukünftigen Termine bearbeiten“ (Benni: Einzeltermin bearbeiten, Serie nur über Menü beenden).

## 3. Ziele, Nicht-Ziele, Anti-Ziele

Ziele:
- Serie mit Regeln anlegen: jede Woche, alle zwei Wochen (mehrere Wochentage) oder monatlich (Tag im Monat); Ende optional.
- Materialisierte Einzeltermine, damit Rückmeldungen, Anwesenheit, Planbezug, Erinnerungen und Mails unverändert je Termin funktionieren.
- Einzeltermin in einer Serie bearbeiten/absagen/erinnern wie jeden Termin.
- „Serie ab hier beenden“ im Detaildialog: löscht gewählten Termin und alle folgenden, frühere bleiben.
- Serienkennzeichnung in Liste, Woche und Detail.

Nicht-Ziele:
- Serie nachträglich umbauen („alle ab hier ändern“), einzelne Ausnahmen-Regeln, beliebige RRULE-Muster (z. B. „jeden 2. Dienstag“).
- Automatische Mails oder Erinnerungen für erzeugte Folgetermine.
- Wartelisten, Teilnehmerlimits, Standard-Zusage.
- Eigene Serienseite oder Kalender-Monatsansicht.

Anti-Ziele:
- Erzeugte Termine dürfen bestehende Rückmeldungen oder manuelle Änderungen an einem Vorkommen nie überschreiben.
- Kein Mail-Spam durch das Anlegen oder Beenden einer Serie.

## 4. Ansätze

A (gewählt): Vorhandenes Modell `event_series` erweitern (mehrere Wochentage, monatlich, `materialized_until`) und Vorkommen als echte `events`-Zeilen materialisieren. Passt zum bestehenden Schema und allen abhängigen Tabellen.
B: Vorkommen erst beim Lesen virtuell expandieren. Abgelehnt: Rückmeldung, Anwesenheit, Planbezug, Mails und `events.id` hängen an echten Zeilen.
C: Serie im Frontend als viele Einzeltermine anlegen. Abgelehnt: keine Serienverwaltung, kein „ab hier beenden“, kein Wiedererkennen.

Schema-Detail: Wochentage als `smallint[]` an `event_series`, keine Hilfstabelle. Höchstens sieben Werte, keine Joins nötig, per Check-Constraint prüfbar.

## 5. Datenmodell (neue Migration `20261227120000_event_series_patterns.sql`)

Die Tabelle `event_series` ist leer (kein Code legt Zeilen an; Stand 27.12.2026). Die Migration ändert sie deshalb ohne Datenübernahme.

Neue/geänderte Spalten `public.event_series`:
- `frequency text not null check (frequency in ('weekly','biweekly','monthly'))` (bisher `weekly`,`biweekly`).
- `weekdays smallint[] not null default '{}'` – ISO-Wochentage 1–7, aufsteigend, ohne Dubletten; nur bei `weekly`/`biweekly`, nicht leer.
- `day_of_month smallint` – 1–31; nur bei `monthly` gesetzt.
- `weekday` entfällt (Spalte samt altem Check `extract(isodow from starts_on)::int=weekday`).
- `materialized_until date` – letzter Slot-Tag, bis zu dem Vorkommen erzeugt sind (null = noch nichts erzeugt).
- `client_request_id uuid` – Anfragekennung wie bei `events` (`20261122180000_event_idempotency.sql`), unique je `workspace_id` (`where client_request_id is not null`), Grant für `authenticated`.
- `ends_on date` – Ende einschließlich, optional; `ends_on >= starts_on` bleibt.
- Frequenz-Form: `check ((frequency in ('weekly','biweekly') and day_of_month is null and cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]) or (frequency='monthly' and weekdays='{}' and day_of_month between 1 and 31))`.
- `starts_on` ist immer der Tag des ersten Vorkommens; bei `weekly`/`biweekly` muss `isodow(starts_on)` in `weekdays` liegen (Check). Der Server verschiebt `starts_on` dazu auf das erste passende Datum `>=` dem im Formular gewählten Beginn-Datum (Beispiel: Beginn 27.12., monatlich am 5. → erstes Vorkommen und `starts_on` = 5.1.; Beginn Dienstag, Wochentage nur Montag → erster Montag). Die Uhrzeit bleibt `starts_time`.
- `meet_offset_minutes`: `0..1440`; `response_offset_minutes` `0..10080`; `duration_minutes` `1..1440` (bisher schon so).

Slot-Berechnung (eine Quelle: `shared/event-series.mjs`):
- `weekly`/`biweekly`: Kandidaten sind alle Tage `d >= starts_on` mit `isodow(d) in weekdays`. Wochenblock `k = floor((montag(d) - montag(starts_on)) / 7 Tage)` (Montag-basiert). Bei `biweekly` nur gerade `k`.
- `monthly`: je Monat ab dem Monat von `starts_on`, Datum = `min(day_of_month, letzter Tag des Monats)`.
- Ein Slot gilt, solange `ends_on` null ist oder `slot <= ends_on`; außerdem `slot <= horizon`.
- Beginn in UTC: `zonedTimeToUtc(slot + starts_time, time_zone)` (vorhandene Funktion in `shared/events.mjs`; Wanduhrzeit bleibt über Sommer-/Winterzeit gleich). `ends_at = starts_at + duration_minutes`, `meet_at = starts_at - meet_offset_minutes`, `response_deadline = starts_at - response_offset_minutes`.

Horizont: rollierend 12 Wochen, gerundet auf den Sonntag der laufenden Woche in der Zeitzone der Serie (`localDate(now, time_zone)`). Höchstens 366 Slots je Lauf und Serie; `ends_on` höchstens 2 Jahre nach `starts_on` (422 sonst).

Vorkommen (`events`): wie Einzeltermine, zusätzlich `series_id`, `series_date = slot`, `series_status='regular'`, `created_by = aufrufende Person`, `training_plan_id` zunächst null. Erzeugung per Insert mit `resolution=ignore-duplicates` (vorhandener Unique-Index `(series_id, series_date)`), bestehende Zeilen werden nie geändert.

RLS/Rechte: Policies aus `20261218210000_event_series.sql` bleiben; `event_series` Sichtbarkeit wie Termine (Admin oder Mannschaftsmitglied), Schreiben nur Admin oder Coach der Mannschaft. `event_delete` wird für Serientermine geöffnet: zusätzlich `or (series_id is not null and private.is_team_coach(team_id))`, damit jeder Coach der Mannschaft „Serie ab hier beenden“ ausführen kann, auch wenn ein anderer Coach die Serie angelegt hat. Für Einzeltermine bleibt es beim Ersteller bzw. Admin.

Rückrollen: neue Spalten und Constraints zurücknehmen, `weekday` wiederherstellen; die alte Spalte ist ohne Datenverlust wiederherstellbar, weil keine Serien bestehen. Bestehende Einzeltermine bleiben unberührt, weil `series_id` null bleibt.

## 6. API (worker/events.mjs, neues Modul worker/event-series.mjs)

Alle Wege unter `/api/events` mit den bestehenden Prüfungen (Anmeldung, Same-Origin bei POST, RLS mit Nutzer-JWT, `canManage` je Mannschaft).

Anlegen: `POST /api/events` `action:'create'` erhält optional
```
repeat: {frequency:'weekly'|'biweekly'|'monthly', weekdays:[1..7], dayOfMonth?, endsOn?:'JJJJ-MM-TT', timeZone:'Europe/Berlin'}
```
- `startsAt`/`endsAt`/`meetAt`/`responseDeadline` bleiben wie heute; aus ihnen werden `starts_time`, `starts_on` (Ortsdatum der Serie), `duration_minutes`, `meet_offset_minutes`, `response_offset_minutes` abgeleitet (Ende vor Beginn usw. wie `validEventInput`).
- Validierung in `shared/event-series.mjs`: Frequenz, Wochentage (mindestens einer, nur bei weekly/biweekly, `isodow(starts_on)` enthalten), `dayOfMonth` (nur monthly, 1–31), `endsOn >= starts_on`, höchstens 2 Jahre, gültige Zeitzone.
- Ohne `repeat` verhält sich create wie heute. Mit `repeat`: `event_series`-Zeile anlegen (mit `client_request_id = requestId`, `resolution=ignore-duplicates`; bei bereits vergebener Kennung Serie und ersten Termin nachschlagen und dieselbe Antwort liefern), Horizon erzeugen, Antwort `{event:{id: ersterTerminId}, series:{id}}`.
- Mail: Eine `notifyEventCreated`-Mail für den ersten Termin (wie bei der Einzelanlage); die erzeugten Folgetermine lösen keine Mail aus.

Liste/Woche: `load()` liefert je Termin zusätzlich `seriesId`, `seriesDate`, `seriesStatus` und `series: {id, frequency, weekdays, dayOfMonth, endsOn, endedAt}` oder null. Keine zusätzliche Abfrage je Termin (Serien in einer Abfrage über `id=in.(…)`).

Bearbeiten: `action:'update'` unverändert für Einzeltermine; bei Termin mit `series_id` setzt der Server zusätzlich `series_status='modified'`. Serienregel bleibt unberührt.

Absagen: `action:'cancel'` wie heute; bei Serientermin zusätzlich `series_status = cancelled ? 'cancelled' : 'modified'` (Datenbank verlangt bei `cancelled` ein gesetztes `cancelled_at`).

Löschen: `action:'delete'` bleibt Einzeltermin-Löschen (Serie behält den Slot; Wiedererzeugen verhindert der Unique-Index nicht, weil die Zeile fehlt – deshalb beim Löschen eines Serientermins stattdessen `series_status='cancelled'` + `cancelled_at`? Nein: Löschen entfernt die Zeile; siehe Entscheidung unten). Entscheidung: Einzeltermin in einer Serie wird über „Absagen“ stillgelegt, nicht gelöscht; „Löschen“ bleibt nur für Einzeltermine ohne Serie sichtbar. Damit kann der Materialisierer keinen gelöschten Slot wieder anlegen.

Serie beenden: `POST /api/events/series` `{action:'end', id, fromDate:'JJJJ-MM-TT'}`
- `id` Serien-ID, `fromDate` = `series_date` des gewählten Termins. Rechte über RLS (`event_series`-Update sowie `events`-Delete nur Coach/Admin).
- Löscht alle `events` der Serie mit `series_date >= fromDate` (auch abgesagte/geänderte).
- Ist `fromDate <= starts_on`: Serie und damit alle Vorkommen löschen. Sonst `ends_on = min(ends_on, fromDate - 1 Tag)`, `ended_at = now()`, `updated_at = now()`.
- Antwort `{ok:true, removed: Anzahl}`. Keine Mails.

Verlängern: `POST /api/events/series` `{action:'extend'}`
- Lädt sichtbare aktive Serien (`ended_at is null`, `ends_on is null or ends_on >= heute`), für die die Person Coach der Mannschaft oder Admin ist, erzeugt fehlende Slots bis zum Horizont, setzt `materialized_until`, Antwort `{extended: Anzahl neuer Termine}`.
- Aufruf: einmal beim Laden der Termine-Seite, nur wenn `canManage` true ist und die Antwort `seriesCount > 0` oder einfach immer (billig: eine Abfrage auf `event_series`). Nach `extended > 0` lädt die Seite die Termine neu.

Fehlerantworten wie heute: 400/403/404/409 mit verständlichem deutschen Text, 413 bei zu großem Body.

## 7. Oberfläche

Termin-Formular (`EventForm` in `Events.jsx`):
- Beim Anlegen hinter „Beginn/Ende“ ein Schalter „Wiederholen“ (Standard aus).
- Eingeschaltet: „Rhythmus“ (Auswahl: Jede Woche, Alle zwei Wochen, Jeden Monat); bei Woche/alle zwei Wochen Wochentagsschalter Mo–So (Vorauswahl: Wochentag des Beginns, mindestens einer); bei monatlich „Tag im Monat“ (1–31, Vorauswahl: Tag des Beginns, Hinweis „Kürzere Monate enden am letzten Tag.“); „Ende“ optionales Datum (leer = unbegrenzt, Hinweis „Ohne Ende werden Termine rollierend für zwölf Wochen im Voraus angelegt.“).
- Beim Bearbeiten eines bestehenden Termins kein Wiederholungs-Abschnitt; ein Serientermin wird als Einzeltermin bearbeitet.
- Validierung im Formular und serverseitig identisch (gemeinsame Funktionen aus `shared/event-series.mjs`); Fehler erscheinen als Toast wie heute.

Detaildialog:
- Bei Serientermin: Badge „Serientermin“ und Zeile mit Regel in Worten (`serienLabel`: „Jede Woche Mo und Do“, „Alle zwei Wochen Di“, „Jeden Monat am 15.“, dazu „· bis 31.03.2027“ oder „· unbegrenzt“).
- Fußzeile für `canManage`: „Bearbeiten“ (Einzeltermin), „Absagen/Reaktivieren“ (Einzeltermin), „Löschen“ nur ohne Serie; bei Serie zusätzlich „Serie“-Menü mit „Serie ab hier beenden“ → Bestätigungsdialog: „Dieser und alle folgenden Termine der Serie werden entfernt (N). Frühere Termine bleiben.“
- „Serie ab hier beenden“ nur für nicht vergangene Termine.

Liste und Wochenansicht:
- Karten bleiben wie heute; bei Serientermin kleines Wiederholungssymbol (`Repeat` aus lucide) neben der Art, `aria-label="Serientermin"` am Symbol. Keine Layoutänderung.

Termin-Seite lädt beim Öffnen für `canManage` einmal `extend` und lädt bei `extended > 0` die Liste/Woche neu.

## 8. Tests

- `tests/event-series.test.mjs`: Slot-Berechnung (wöchentlich mit mehreren Wochentagen, zweiwöchentlich über Wochenwechsel, monatlich mit 31 in kurzen Monaten, Ende einschließlich, Horizont, Zeitzone/Sommerzeit), Validierung von `repeat`.
- `tests/events.test.mjs`: Serie anlegen (Antwort, erstes Vorkommen, keine Mails), Liste enthält Serienfelder, `extend` idempotent (zweiter Lauf 0 neue), `end` löscht ab Datum und setzt `ends_on`/`ended_at`, `end` ab erstem Termin löscht Serie, Update/Cancel setzt `series_status`, Löschen eines Serientermins abgelehnt (400).
- `tests/events-browser.test.mjs` / `events-week-ui.test.mjs`: Formular zeigt Wiederholungsfelder, sendet `repeat`, Detail zeigt Serienhinweis und Menü, Bestätigung ruft `/api/events/series` mit `action:'end'`.
- `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build`.

## 9. Festlegungen aus dem Reviewer-Check

- Löschrecht für Serientermine: jeder Coach der Mannschaft (Policy `event_delete` erweitert), nicht nur der Ersteller. Begründung: `event_update` erlaubt bereits jedem Coach der Mannschaft das Ändern/Absagen; die Serie gehört der Mannschaft.
- Monatlich/Wochentage: `starts_on` wird serverseitig auf den ersten passenden Slot nach dem gewählten Beginn geschoben, statt Eingaben abzulehnen.
- Mail: genau eine Mail für den ersten Termin, keine für die erzeugten Folgetermine.
- Idempotenz: Serie anlegen nutzt dieselbe `requestId` wie Termin anlegen; `event_series.client_request_id` verhindert Dubletten nach Wiederholung.

## 10. Offene Punkte für den Bau

- Genaue Constraint-Namen der alten `event_series`-Checks beim Schreiben der Migration aus der angewendeten Migration übernehmen (Postgres vergibt `event_series_check`, `event_series_weekday_check` o. ä.); im Zweifel per `drop constraint if exists` mit den tatsächlichen Namen.
- `shared/event-series.mjs` als neue gemeinsame Quelle; `shared/events.mjs` bleibt für Einzeltermine unverändert.
- Icon `Repeat` in lucide-react vorhanden (prüfen).
