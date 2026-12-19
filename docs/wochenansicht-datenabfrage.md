# Wochenansicht: Datenabfrage für Termine inkl. Rückmeldestand

Stand: 18. Dezember 2026. Neue, rein additive Datenquelle für die Wochenansicht.
Bestehende Endpunkte (`GET /api/events`, `/api/events/attendance`, `/api/events/open`)
und ihre Felder bleiben unverändert.

## Endpunkt

```
GET /api/events/week?week=2026-W51&tz=Europe/Berlin
```

Anmeldung und Verein wie bei allen `/api/*`-Endpunkten: Session-Cookie und
Header `x-workspace-id`. Sichtbarkeit und Rechte kommen aus denselben
Datenbankregeln wie die Terminliste (Spieler sehen nur ihre Mannschaft).

| Parameter | Pflicht | Bedeutung |
|---|---|---|
| `week` | nein | `JJJJ-MM-TT` (beliebiger Tag der Woche, z. B. `2026-12-17`) oder ISO-Woche `JJJJ-Www` (z. B. `2026-W51`). Ohne Angabe gilt die laufende Woche in der Zeitzone. |
| `tz` | nein | IANA-Zeitzone (`Europe/Berlin`, `UTC`, `America/New_York`, …). Standard `Europe/Berlin`. |

Woche heißt: **Montag 00:00:00.000 bis Sonntag 23:59:59.999** der Zeitzone,
umgerechnet nach UTC. Wochen mit Zeitumstellung werden korrekt begrenzt
(Montag in Winterzeit, Sonntag in Sommerzeit).

Fehler: `400` bei ungültiger Woche oder Zeitzone (mit deutscher Meldung),
`405` bei anderer Methode als `GET`, sonst wie bei den übrigen Termin-Endpunkten
(`401` ohne Anmeldung, `403` ohne Vereinszugriff).

## Antwort

```jsonc
{
  "role": "trainer",            // Rolle im Verein (wie GET /api/events)
  "canManage": true,            // darf Termine verwalten (wie GET /api/events)
  "week": {
    "isoYear": 2026,
    "isoWeek": 51,
    "startDate": "2026-12-14",  // Montag (Kalendertag in der Zeitzone)
    "endDate": "2026-12-20",    // Sonntag
    "timeZone": "Europe/Berlin",
    "from": "2026-12-13T23:00:00.000Z", // Montag 00:00 lokal als UTC-Zeitpunkt
    "to": "2026-12-20T22:59:59.999Z"    // Sonntag 23:59:59.999 lokal
  },
  "eventCount": 5,
  "days": [                     // immer sieben Einträge, Montag bis Sonntag
    {
      "date": "2026-12-14",     // Kalendertag in der Zeitzone
      "weekday": 1,             // ISO-Wochentag (1 = Montag … 7 = Sonntag)
      "events": [ /* Termine dieses Tages, aufsteigend nach startsAt */ ]
    }
    // … sechs weitere Tage; Tage ohne Termine haben "events": []
  ]
}
```

Jeder Eintrag in `days[].events` ist ein Terminobjekt **wie in `GET /api/events`**
(`id`, `teamId`, `teamName`, `kind`, `title`, `startsAt`, `endsAt`, `meetAt`,
`location`, `notes`, `responseDeadline`, `cancelledAt`, `canManage`, `myResponse`,
`myTeamRole`, `myUserId`, `myTrainingPlan`, `roster`, `responses`, `summary`),
zusätzlich:

| Feld | Inhalt |
|---|---|
| `trainers` | `[{userId, name}]` der Trainer dieser Mannschaft (Roster-Personen mit `teamRole: "coach"`). Die Tabelle `events` speichert keine Trainerperson; die Zuordnung kommt aus der Mannschaft. |
| `summary` | Aggregierter Rückmeldestand, identisch zur Terminliste: `{accepted, declined, maybe, open, total}`. `open` = Roster-Personen ohne Rückmeldung, `total` = Roster-Größe. |

Das Feld `trainers` gibt es **nur** in dieser Antwort; `summary` wird mit
derselben Berechnung wie in der Liste erzeugt (Test: gleicher Termin, gleiche
Werte in beiden Endpunkten).

Kein `allDay`-Feld: Das Datenmodell kennt keinen Ganztagstermin (`starts_at`
ist Pflicht). Die UI-Spezifikation (`wochenansicht-spezifikation.md`, Z7)
behandelt `allDay` als optionales, reserviertes Feld und gilt ohne es als
`false`; ein konstant geliefertes `false` würde nur einen nie erreichbaren
Zustand vortäuschen.

Gruppierung: Ein Termin gehört zu dem Tag, an dem er in der Zeitzone **beginnt**
(`startsAt`). Ein Termin über Mitternacht bleibt komplett beim Starttag.
Termine außerhalb der Woche erscheinen nicht. Innerhalb eines Tages ist die
Reihenfolge aufsteigend nach `startsAt`.

## Beispielantworten

Alle Beispiele sind mit den Stub-Daten aus `tests/fixtures/week-events.mjs`
erzeugt (Roster, `responses` und übrige Terminfelder sind hier gekürzt; die
Tests in `tests/events-week.test.mjs` prüfen dieselben Daten vollständig).

### Woche mit mehreren Terminen und gemischten Rückmeldungen

`GET /api/events/week?week=2026-W51`

```jsonc
{
  "role": "trainer", "canManage": true,
  "week": {"isoYear": 2026, "isoWeek": 51, "startDate": "2026-12-14", "endDate": "2026-12-20",
           "timeZone": "Europe/Berlin", "from": "2026-12-13T23:00:00.000Z", "to": "2026-12-20T22:59:59.999Z"},
  "eventCount": 5,
  "days": [
    {"date": "2026-12-14", "weekday": 1, "events": [
      {"id": "44444444-4444-4444-8444-444444444405", "title": "Mitternachtslauf", "kind": "training",
       "startsAt": "2026-12-13T23:30:00.000Z", "endsAt": "2026-12-14T01:00:00.000Z", "location": "Waldweg",
       "teamName": "U13", "trainers": [{"userId": "c0000000-0000-4000-8000-000000000001", "name": "Carla Coach"}],
       "summary": {"accepted": 0, "declined": 0, "maybe": 0, "open": 5, "total": 5}},
      {"id": "44444444-4444-4444-8444-444444444402", "title": "Aufwärmtraining", "kind": "training",
       "startsAt": "2026-12-14T15:00:00.000Z", "endsAt": "2026-12-14T16:30:00.000Z", "location": "Sportplatz Nord",
       "teamName": "U13", "trainers": [{"userId": "c0000000-0000-4000-8000-000000000001", "name": "Carla Coach"}],
       "summary": {"accepted": 0, "declined": 0, "maybe": 0, "open": 5, "total": 5}},
      {"id": "44444444-4444-4444-8444-444444444401", "title": "Abschlusstraining", "kind": "training",
       "startsAt": "2026-12-14T17:00:00.000Z", "endsAt": "2026-12-14T18:30:00.000Z", "location": "Sportplatz Nord",
       "teamName": "U13", "trainers": [{"userId": "c0000000-0000-4000-8000-000000000001", "name": "Carla Coach"}],
       "summary": {"accepted": 1, "declined": 1, "maybe": 1, "open": 2, "total": 5}}
    ]},
    {"date": "2026-12-15", "weekday": 2, "events": [
      {"id": "44444444-4444-4444-8444-444444444403", "title": "Spiel gegen FC Test", "kind": "match",
       "startsAt": "2026-12-15T18:30:00.000Z", "endsAt": "2026-12-15T20:15:00.000Z", "location": "Sportzentrum Süd",
       "teamName": "U13", "trainers": [{"userId": "c0000000-0000-4000-8000-000000000001", "name": "Carla Coach"}],
       "summary": {"accepted": 0, "declined": 0, "maybe": 0, "open": 5, "total": 5}}
    ]},
    {"date": "2026-12-16", "weekday": 3, "events": []},
    {"date": "2026-12-17", "weekday": 4, "events": []},
    {"date": "2026-12-18", "weekday": 5, "events": []},
    {"date": "2026-12-19", "weekday": 6, "events": []},
    {"date": "2026-12-20", "weekday": 7, "events": [
      {"id": "44444444-4444-4444-8444-444444444404", "title": "Wochenabschluss", "kind": "training",
       "startsAt": "2026-12-20T22:30:00.000Z", "endsAt": "2026-12-20T23:15:00.000Z", "location": "",
       "teamName": "U13", "trainers": [{"userId": "c0000000-0000-4000-8000-000000000001", "name": "Carla Coach"}],
       "summary": {"accepted": 0, "declined": 0, "maybe": 0, "open": 5, "total": 5}}
    ]}
  ]
}
```

Der Termin „Abschlusstraining“ hat gemischte Rückmeldungen: Pia zugesagt, Bea
abgesagt, Deniz vielleicht; Ede und die Trainerin (im Roster enthalten) sind
offen → `accepted 1, declined 1, maybe 1, open 2, total 5`.
„Mitternachtslauf“ beginnt am 13.12. um 23:30 UTC, in Berlin also am Montag
14.12. um 00:30 – er gehört deshalb zu Montag, obwohl das UTC-Datum ein Sonntag
ist. Termine vom Sonntag der Vorwoche und vom Montag der Folgewoche fehlen.

### Leere Woche

`GET /api/events/week?week=2027-W01`

```jsonc
{
  "role": "trainer", "canManage": true,
  "week": {"isoYear": 2027, "isoWeek": 1, "startDate": "2027-01-04", "endDate": "2027-01-10",
           "timeZone": "Europe/Berlin", "from": "2027-01-03T23:00:00.000Z", "to": "2027-01-10T22:59:59.999Z"},
  "eventCount": 0,
  "days": [
    {"date": "2027-01-04", "weekday": 1, "events": []},
    {"date": "2027-01-05", "weekday": 2, "events": []},
    {"date": "2027-01-06", "weekday": 3, "events": []},
    {"date": "2027-01-07", "weekday": 4, "events": []},
    {"date": "2027-01-08", "weekday": 5, "events": []},
    {"date": "2027-01-09", "weekday": 6, "events": []},
    {"date": "2027-01-10", "weekday": 7, "events": []}
  ]
}
```

### Andere Zeitzone

`GET /api/events/week?week=2026-W51&tz=UTC`

Die Woche läuft von `2026-12-14T00:00:00.000Z` bis `2026-12-20T23:59:59.999Z`.
„Mitternachtslauf“ (Start 13.12. 23:30 UTC) fällt jetzt in die Vorwoche und
fehlt am Montag; „Nächste Woche“ (20.12. 23:30 UTC) erscheint am Sonntag.

### Ungültige Eingabe

`GET /api/events/week?week=2026-W54` → `400`

```json
{"error":"Ungültige Woche. Bitte Startdatum (JJJJ-MM-TT) oder ISO-Woche (JJJJ-Www) angeben."}
```

## Abfragen und Indizes

Die Route nutzt denselben Ladepfad wie `GET /api/events` (`load()` in
`worker/events.mjs`). Die Zahl der Datenbankabfragen hängt deshalb nur an der
Terminanzahl in 40er-Blöcken, nicht an Terminen einzeln (Test
„the number of queries stays fixed …“: 1 Termin und 5 Termine ergeben dieselben
Abfragen).

| Abfrage | Anzahl | Index |
|---|---|---|
| `events?workspace_id=eq.…&starts_at=gte.…&starts_at=lte.…&order=starts_at.asc&limit=500` | 1 | `events_workspace_start (workspace_id, starts_at)` |
| `teams?workspace_id=eq.…` | 1 | `teams_workspace (workspace_id, name)` |
| `rpc/workspace_roster` (Namen, Rollen, Telefon) | 1 | interne Abfrage auf `team_members`/`teams` |
| `event_responses?event_id=in.(…40…)` | 1 je 40 Termine | `event_responses_pkey (event_id, user_id)` |
| `training_plans?id=in.(…)` für verknüpfte Einheiten | 0 oder 1 je 40 | `training_plans_pkey` |
| `image_versions?scope=eq.user&ref_id=in.(…)` | 1 | `image_versions_pkey (scope, ref_id)` |
| `team_members?user_id=eq.…&role=eq.coach` (nur `canManage`) | 0 (Spieler) oder 1 | `team_members_user` |

`EXPLAIN` gegen das Schema (PGlite, `set enable_seqscan=off`, damit der Plan
sichtbar wird) bestätigt die Indizes:

```
Limit
  ->  Index Scan using events_workspace_start on events
        Index Cond: ((workspace_id = '…'::uuid) AND (starts_at >= '2026-12-13 23:00:00+00'::timestamptz)
                     AND (starts_at <= '2026-12-20 22:59:59.999+00'::timestamptz))
```

```
Bitmap Heap Scan on event_responses
  Recheck Cond: (event_id = ANY ('{…}'::uuid[]))
  ->  Bitmap Index Scan on event_responses_pkey
        Index Cond: (event_id = ANY ('{…}'::uuid[]))
```

Eine neue Migration ist nicht nötig: Beide Indizes bestehen seit
`20261115130000_teams_events_attendance.sql`.

## Wie das Frontend die Daten abruft

```js
import {apiFetch} from '../lib/api.js';
import {weekRange,addDays} from '../../shared/events.mjs';

// Zeitzone des Geräts; ohne tz rechnet der Server mit Europe/Berlin.
const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone;

// Aktuelle Woche, Vor- oder Folgewoche als Startdatum (Montag) oder ISO-Woche.
const week=weekRange(storedWeek||null,{timeZone});
const data=await apiFetch('/api/events/week?week='+encodeURIComponent(week.startDate)+'&tz='+encodeURIComponent(timeZone),{workspaceId,signal});
```

- `data.days` kommt bereits als Montag–Sonntag in Reihenfolge; ein leerer Tag
  ist `day.events.length === 0`, eine leere Woche `data.eventCount === 0`.
- Datum und Uhrzeit werden im Frontend aus `day.date` (Kalendertag) und
  `event.startsAt`/`event.endsAt` (UTC-Zeitstempel) mit einem
  `Intl.DateTimeFormat` in derselben Zeitzone formatiert wie bisher in
  `src/components/Events.jsx`.
- `summary` liefert `accepted`, `declined`, `maybe`, `open`, `total` direkt für
  Badges/Zähler; `trainers` liefert die Namen für die Terminkarte.
- Die Terminobjekte enthalten alle Felder der Terminliste (inkl. `roster`,
  `responses`, `myResponse`, `canManage`), deshalb kann die Wochenansicht die
  bestehende Detailansicht (`EventDetail` in `src/components/Events.jsx`)
  unverändert öffnen.
- Wochenwechsel: `weekRange(addDays(week.startDate, 7))` bzw.
  `weekRange(addDays(week.startDate, -7))`; „Diese Woche“ ist `weekRange(null)`.
  Für einen Teamfilter reicht `event.teamId` aus der Antwort, ein eigener
  Parameter ist nicht nötig.
- `GET /api/events` (Liste) bleibt unverändert und wird von der Wochenansicht
  nicht ersetzt.

## Tests

`tests/events-week.test.mjs` (Stub-Daten in `tests/fixtures/week-events.mjs`):

| Test | Inhalt |
|---|---|
| week range helper resolves … | Startdatum, ISO-Woche, Mittel der Woche, Default „jetzt“, `America/New_York`, Woche mit Zeitumstellung (`2026-W13`), Woche 53 |
| week range helper rejects … | `2026-02-30`, `2026-W54`, `2025-W53`, `14.12.2026`, ungültige Zeitzone, zu langer Name |
| weekDays keeps seven days … | sieben Tage Mo–So, Sortierung nach Startzeit, Termine außerhalb fallen raus |
| a week with several events … | Gruppierung nach Tag, Sortierung, Felder `id/title/startsAt/endsAt/location/trainers/summary`, Nachbarwochen fehlen |
| a week without events … | sieben leere Tage, `eventCount: 0`, korrekte Grenzen |
| an event with mixed responses … | `accepted 1 / declined 1 / maybe 1 / open 2 / total 5`, Trainername, offener Termin `open 5 / total 5` |
| the week summary matches the existing events list … | `summary` und `roster` identisch zu `GET /api/events` |
| the requested time zone decides … | Berlin vs. UTC verschiebt Tag und Woche (00:30-Termin) |
| invalid week or time zone … | `400` ohne Termin-/Rückmeldungsabfrage |
| the week endpoint is read-only | `POST` → `405`, kein Schreibaufruf |
| the number of queries stays fixed … | 1 vs. 5 Termine: gleiche Abfragen, keine Einzelabfrage je Termin, Filter auf `starts_at` |

Gegenprobe: Tageszuordnung probeweise auf UTC-Datum umgestellt → die Tests
„several events“ und „time zone decides“ schlagen fehl.
