# Serientermine: API und manuelle Prüfung

Stand: 31.12.2026. Gilt für `worker/events.mjs`, `worker/event-series.mjs`,
`shared/event-series.mjs`. Vertrag und Entscheidungen:
`docs/superpowers/specs/2026-12-27-serientermine-design.md`.

Serientermine werden materialisiert: Jeder Slot ist eine echte Zeile in
`events` mit `series_id`, `series_date` und `series_status`. Liste,
Wochenansicht, Rückmeldung, Anwesenheit und Erinnerungen laufen deshalb
unverändert über `events`. Es gibt keine zweite Expansionsschicht beim
Lesen und damit keine Dubletten.

## Endpunkte

Alle Aufrufe brauchen Anmeldung (Cookie), `x-workspace-id` und bei POST
`Origin` gleich dem Host (Same-Origin-Prüfung). Antworten sind JSON; Fehler
kommen als `{error}` mit 400, 401, 403, 404, 409 oder 413.

### Serie anlegen: `POST /api/events`, `action: "create"` mit `repeat`

```json
{
  "action": "create",
  "teamId": "<team>",
  "kind": "training",
  "title": "Training",
  "startsAt": "2027-01-04T17:00:00.000Z",
  "endsAt": "2027-01-04T18:30:00.000Z",
  "location": "Sportplatz",
  "notes": "",
  "repeat": {"frequency": "weekly", "weekdays": [1, 4], "endsOn": "2027-03-31", "timeZone": "Europe/Berlin"},
  "requestId": "<uuid>"
}
```

- `frequency`: `weekly`, `biweekly` oder `monthly`.
- `weekdays`: ISO-Wochentage 1–7, nur bei `weekly`/`biweekly`, mindestens einer.
- `dayOfMonth`: 1–31, nur bei `monthly`.
- `endsOn`: optional, frühestens erster Termin, höchstens 730 Tage danach.
- `startsAt` bleibt die erste Wanduhrzeit; `starts_on` wird auf das erste
  passende Datum verschoben (Beginn Di, Wochentag Mo → nächster Mo).
- Erzeugt Termine bis zum rollierenden Horizont (12 Wochen, gerundet auf den
  Sonntag der laufenden Woche, höchstens 366 Slots je Lauf). Ohne `endsOn`
  entstehen weitere Termine beim späteren `extend`.
- `requestId` ist idempotent: gleiche Kennung → gleiche Serie, gleicher
  erster Termin. Eine Mail geht nur für den ersten Termin raus.
- Antwort: `{"event":{"id":"<ersterTermin>"},"series":{"id":"<serie>"}}`.

### Termine lesen: `GET /api/events?from=…&to=…` und `GET /api/events/week?week=…`

Jeder Serientermin kommt mit `seriesId`, `seriesDate`, `seriesStatus`
(`regular`, `modified`, `cancelled`) und
`series: {id, frequency, weekdays, dayOfMonth, endsOn, endedAt}`.
Die Wochenansicht liefert dieselben Felder in `days[].events[]`.
Absagen sind `cancelledAt != null`; die Zeile bleibt in der Liste.

`GET /api/events` liefert zusätzlich `needsExtend`; ist es `true`, fehlen
Slots bis zum Horizont und `extend` füllt sie nach.

### Einzeltermin ändern: `POST /api/events`, `action: "update"`

Gleicher Body wie beim Anlegen eines Einzeltermins plus `id`. Bei einem
Serientermin bleibt die Serienregel unangetastet; der Server setzt
`series_status` auf `modified` (bei einem abgesagten Termin auf `cancelled`).

### Einzeltermin absagen: `POST /api/events`, `action: "cancel"`

```json
{"action": "cancel", "id": "<termin>", "cancelled": true}
```

Setzt `cancelledAt` und `series_status: "cancelled"`. `cancelled: false`
reaktiviert und setzt `modified`. Andere Termine der Serie bleiben
unverändert bestehen. Ein Serientermin kann nicht gelöscht werden
(`action: "delete"` → 400); vorgesehen sind Absagen oder Serie beenden.

### Serie beenden: `POST /api/events/series`

```json
{"action": "end", "id": "<serie>", "fromDate": "2027-02-01"}
```

- `fromDate` ist das `seriesDate` des gewählten Termins und muss heute oder
  später in der Zeitzone der Serie sein (sonst 400). `series_date` bleibt ein
  Kalenderdatum in dieser Zeitzone, auch bei der Umstellung auf Sommerzeit.
- Entfernt Termine mit `series_date >= fromDate` und `starts_at >= jetzt`.
  Vorverlegte Termine mit `series_date >= fromDate`, deren Beginn schon
  vorbei ist, bleiben als Historie stehen.
- Setzt `ends_on` auf `fromDate - 1 Tag` (nie später als ein bestehendes
  Kürzungsdatum) und `ended_at`, damit kein `extend` nachträglich Termine
  erzeugt. Vergangene Termine werden nie gelöscht.
- `fromDate <= starts_on`: Sind noch keine Termine vergangen, wird die Serie
  per Kaskade samt Terminen gelöscht. Gibt es vergangene Termine, wird die
  Serie nur beendet (`ends_on = starts_on`, `ended_at`) und künftige Termine
  ab `fromDate` entfernt.
- Antwort `{"ok":true,"removed":N}`. Keine Mail.

### Verlängern: `POST /api/events/series`, `action: "extend"`

Erzeugt für Sichtbare, von der Person betreute, nicht beendete Serien die
fehlenden Slots bis zum Horizont und setzt `materialized_until`. Bestehende
Termine, auch `modified`/`cancelled`, werden nicht überschrieben oder
gelöscht (Insert mit `ignore-duplicates` gegen den Unique-Index
`(series_id, series_date)`). Antwort `{"extended":N}`; ein zweiter Lauf ist
idempotent (`0`). Für Spieler 403.

### Bewusst nicht Teil dieser API

- Frequenz, Wochentage, Uhrzeit oder Startdatum einer bestehenden Serie
  ändern: kein Endpunkt. Laut Design vom 27.12.2026 ist das ein Nicht-Ziel
  („Serie nachträglich umbauen“); Einzeländerungen bleiben Einzeltermine,
  die Serie wird nur beendet.
- Einzelne Ausnahmen in der Regel oder RRULE-Muster: nicht vorgesehen.

## Manueller Request

Lokal: `npm run dev`, dann `http://localhost:5173`. In Produktion:
`https://www.taktelio.app`. Cookie und Verein-ID gehören in eine Datei
außerhalb des Repos (z. B. `headers.txt` mit den Zeilen `cookie: …` und
`x-workspace-id: …`), damit keine Zugangsdaten in Shell-Historien oder Commits
landen. Für POST zusätzlich `-H 'Content-Type: application/json'` und
`-H 'Origin: http://localhost:5173'` (bzw. `https://www.taktelio.app`).

```bash
# Liste mit Serienfeldern und needsExtend
curl -sS 'http://localhost:5173/api/events?from=2027-01-01T00:00:00Z&to=2027-03-01T00:00:00Z' -H @headers.txt

# Serie anlegen
curl -sS -X POST http://localhost:5173/api/events -H @headers.txt -H 'Content-Type: application/json' \
  -H 'Origin: http://localhost:5173' -d @serie.json

# Einzeltermin absagen und Liste erneut prüfen (Folgeterme unverändert vorhanden)
curl -sS -X POST http://localhost:5173/api/events -H @headers.txt -H 'Content-Type: application/json' \
  -H 'Origin: http://localhost:5173' -d '{"action":"cancel","id":"<termin>","cancelled":true}'

# Serie ab dem zweiten Termin beenden
curl -sS -X POST http://localhost:5173/api/events/series -H @headers.txt -H 'Content-Type: application/json' \
  -H 'Origin: http://localhost:5173' -d '{"action":"end","id":"<serie>","fromDate":"2027-01-11"}'
```

Automatisierte Prüfung der Fälle:
`node --import tsx --test tests/event-series.test.mjs tests/events.test.mjs`
deckt Regeln, Serienanlage, Idempotenz, Lesen mit Serienfeldern, Absagen,
Serienende ab einem Termin und ab dem ersten Termin, Vergangenheitsschutz
und Ablehnung von Löschen/Rechten ab.
