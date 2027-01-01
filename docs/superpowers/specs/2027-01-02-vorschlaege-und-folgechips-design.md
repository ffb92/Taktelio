# Startseite: Datenbasierte Vorschläge und Folge-Chips (Nachtrag)

Stand 01.01.2027/02.01.2027, Branch `feature/vorschlaege` ab `main` 29f2ba6. Nachtrag zu `2027-01-01-startseite-design.md`. Benni nach dem ersten Live-Test: „Unten sind immer die gleichen Vorschläge, plan kürzer machen macht zb 0 Sinn und Donnerstag ist kein Training. In der Hauptübersicht sind das auch immer die gleichen Vorschläge? Ich hab jetzt übernommen geklickt mit dem Übungsvorschlag und was passiert dann?“

## Befund

- Die vier Zeilen unter „VORSCHLÄGE“ in `CoachChat.jsx` (`STARTERS`) und die Folge-Chips (`followUps(proposal)`) sind fest verdrahtet, unabhängig von Terminen, Wochentagen und Antwortinhalt. Nur die Hinweise (`/api/coach/suggestions` → `hints`) kommen aus echten Daten.
- „Übernehmen“ bei einem Übungsvorschlag setzt serverseitig nur `proposal_status` auf `applied`; es wird nichts gespeichert. Der Knopf ist dort wirkungslos.

## Entscheidungen

### 1. Vorschläge aus echten Daten (`starters`)

`GET /api/coach/suggestions` liefert zusätzlich `starters`: höchstens 4 Einträge `{id, label, detail, prompt}` in dieser Reihenfolge, `label`/`detail` ≤ 80 Zeichen, `prompt` ≤ 300 Zeichen, berechnet in `shared/coach.mjs` (`coachStarters({events, plans})`) aus denselben Daten wie die Hinweise (nächste nicht abgesagte Termine, die der Nutzer verwalten darf, Teamfilter der Route; letzte Pläne). Wochentag, Datum und Uhrzeit in Europe/Berlin, Format wie `Intl.DateTimeFormat('de-DE', …)`: `Dienstag`, `5. Januar`, `17:30`. Keine erfundenen Tage.

- `next-plan` (wenn ein Termin existiert): label `Plan für {title||Training} am {Wochentag}`, detail `{Wochentag}, {Datum} · {Uhrzeit}[ · {teamName}]`, prompt `Plan für {title||Training} am {Wochentag}, {Datum}, {Uhrzeit}[ ({teamName})].`
- `attendance` (wenn ein Termin existiert): label `Wer hat für {Wochentag} zugesagt?`, detail `Zusagen und offene Rückmeldungen zu „{title||Training}“`, prompt `Wer hat für {title||Training} am {Wochentag} zugesagt und wer fehlt?`
- `ideas` (wenn ein Plan mit nicht leerem `criteria.goal` existiert): label `Übungsideen für {goal}`, detail `Drei Übungen aus der Bibliothek`, prompt `Drei Übungsideen zum Schwerpunkt {goal}.`
- `lighter` (wenn ein Plan existiert; mit Ziel mit Zielbezug): label `Letzte Einheit leichter machen`, detail `{goal} anpassen` bzw. `Letzte Einheit anpassen`, prompt `Mach die letzte Einheit leichter[ ({goal})].`
- `overview` (Fallback, wenn danach weniger als 2 Einträge stehen): label `Was steht als Nächstes an?`, detail `Termine, offene Planungen und letzte Einheit`, prompt `Was steht als Nächstes an: nächste Termine, offene Planungen und die letzte Einheit?`
- Die Hinweise (`hints`) bleiben unverändert. Die Startseite zeigt die Vorschläge aus `starters`; ist die Liste leer (Fehler oder keine Daten), entfällt der Abschnitt „VORSCHLÄGE“. Klick füllt wie bisher nur das Eingabefeld.

### 2. Folge-Chips aus der Modellantwort (`followUps`)

- Modell-JSON: `{"reply":"…","proposal":null,"followUps":["…"]}`. Prompt: 0 bis 3 kurze Rückfragen oder Folgeaufträge (je ≤ 80 Zeichen), die genau zur Antwort passen und nur auf Fakten aus Antwort oder Werkzeugen beruhen; keine erfundenen Tage oder Termine; sonst leer.
- `parseCoachAnswer` liefert `{reply, proposal, followUps}`; Normalisierung `normalizeCoachFollowUps`: Array, Strings trimmen, leere und > 80 Zeichen verwerfen, dedupliziert, höchstens 3, sonst `[]`.
- `/api/coach/chat` gibt `followUps` in der Antwort mit; `ai_requests.result` speichert sie (Replay liefert sie unverändert). In `coach_messages` werden sie nicht gespeichert: beim Laden einer gespeicherten Unterhaltung gibt es keine Chips.
- Oberfläche: Chips nur aus `followUps` der jeweiligen Antwort, keine statische Zuordnung nach Vorschlagsart. Klick sendet (wie bisher genau eine Nachricht, busy-Sperre, getippter Entwurf bleibt stehen).

### 3. Übungsvorschlag ohne wirkungsloses Übernehmen

- Karte `exerciseSuggestions`: kein „Übernehmen“-Knopf; „Verwerfen“, Überschrift/Notiz und „In der Bibliothek öffnen“ je Übung bleiben.
- Serverseitig bleibt `action:'apply'` für `exerciseSuggestions` erreichbar (alte offene Vorschläge aus der ersten Version).

## Nicht-Ziele

Keine neue Tabelle, keine Änderung an Reservierung, Kontingent, apply-Ablauf für `plan`/`planChange`, keine Verlaufs-Chips, keine Vorschläge für Spieler.

## Prüfung

Tests in `tests/coach-rules.test.mjs` (`normalizeCoachFollowUps`, `parseCoachAnswer`, `coachStarters` mit/ohne Termine, Wochentag, Trunkierung), `tests/coach-agent.test.mjs` (Durchreichen), `tests/coach-chat.test.mjs` (Antwort mit `followUps`, Replay, `starters` in suggestions), `tests/coach-ui.test.mjs` (Startseite rendert `starters`, kein Abschnitt bei leerer Liste, Chips aus Antwort, keine Chips bei leerer Liste, Übungsvorschlag ohne Übernehmen, kein apply-Aufruf). Volle Kette `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`.
