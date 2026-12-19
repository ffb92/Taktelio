# Spezifikation: Lernziel, Progression, Torwartrolle und Zeitpuffer im Trainingsplan

Stand: 18.12.2026. Gilt für den Trainingsplan-Datenvertrag in `shared/training-plan.mjs` und die Planprüfung in `worker/api.mjs` / `shared/plan-edit.mjs`.
Bezug: PROJEKT.md P1 „Lernziel und Progression“ und „Torwart und Zeitpuffer“.
Alle Felder sind **Blockfelder** in `plan.blocks[]` (Granularität: pro Block, nicht global).

## 0. Entscheidungen vorab

- **Schreibweise:** Das bestehende Schema nutzt camelCase (`netPlayingMinutes`, `workRest`, `sourceExerciseId`, `fieldSize`). Die neuen Feldnamen folgen deshalb camelCase, nicht snake_case.
- **Additiv:** Alle neuen Felder sind im gespeicherten Schema optional und werden wie `optionalBlock` (`shared/training-plan.mjs` Z. 9–10) an `block.properties` gehängt, **nicht** an `required`. `additionalProperties:false` bleibt. Alte Pläne ohne diese Felder bleiben unverändert gültig.
- **KI-Ausgabe:** Für das Modell-Ausgabeschema (`timedPlanSchema`) gelten die Felder bei Nicht-Pause-Blöcken als Pflicht (der Prompt verlangt sie). Alte Pläne werden nie gegen `timedPlanSchema` geprüft.
- **Altpläne in der Prüfung:** `planIssues` (frische KI-Ausgabe) meldet fehlende neue Felder als Fehler; `planProblems` (gespeicherte Pläne, Editor) nur als Warnung. Kein Migrationszwang.
- **Pausenblöcke** (`phase === 'Pause'`): Felder weglassen; `bufferMinutes` ist 0 oder fehlt (Default 0). Alle Regeln unten gelten nur für Nicht-Pause-Blöcke.

## 1. Felddefinitionen

| Feld | Typ | Schema | Werte / Grenzen | Bedeutung |
|---|---|---|---|---|
| `learningGoal` | string | optional | 5–300 Zeichen, Freitext | Lernziel des Blocks, konkret und beobachtbar formuliert |
| `successCriteria` | string | optional | 12–300 Zeichen; enthält mindestens eine Ziffer; keine Floskel | Beobachtbares Erfolgskriterium passend zum Lernziel |
| `progressionType` | string (enum) | optional | `einstieg`, `isoliert`, `spielform`, `spiel`, `abschluss` | Methodische Stufe des Blocks |
| `progressionNote` | string | optional | 10–300 Zeichen | Verbale Beschreibung der Steigerung gegenüber dem vorherigen Block |
| `goalkeeperRole` | string (enum) | optional | `eigene_torwartuebung`, `integriert_aktiv`, `integriert_passiv`, `nicht_beteiligt` | Rolle des Torwarts in diesem Block |
| `goalkeeperNote` | string | optional | 8–300 Zeichen | Konkrete Torwartaufgabe; bei `nicht_beteiligt` die parallele Torwartbeschäftigung |
| `bufferMinutes` | integer | optional | 0 bis `minutes`; ganzzahlig | Zeitpuffer innerhalb der Blockzeit (siehe 2.4) |

### 2.1 Lernziel und Erfolgskriterium

- Jeder Nicht-Pause-Block hat **beide** Felder. `learningGoal` beschreibt, was der Spieler nach dem Block können soll; `successCriteria` beschreibt, woran der Trainer **während des Blocks** erkennt, dass das Ziel erreicht ist.
- Formel für `successCriteria`: `[Anzahl] von [Versuchen] [Handlung] [Bedingung: Distanz/Gegnerdruck/Raum] in [Zeit]` oder eine äquivalente messbare Angabe (Quote, Wiederholungszahl, Zeit). Keine Messgeräte nötig, nur Zählen/Beobachten.
- Floskel-Liste (normalisiert, Kleinschreibung; `successCriteria` wird abgelehnt, wenn sie eine Phrase enthält oder keine Ziffer hat): `verbesserung der technik`, `technik verbessern`, `spielverständnis verbessern`, `besseres zusammenspiel`, `besser zusammenspielen`, `gutes passspiel`, `richtig passen`, `sicher stehen`, `motivation steigern`.

| Jugend | `learningGoal` (Beispiel) | `successCriteria` (Beispiel) |
|---|---|---|
| E (U11, 12 Spieler, 60 min) | „Freilaufen und auf kurzer Distanz sicher passen“ | „6 von 8 Pässen über 8 m erreichen in 3 Minuten einen freien Mitspieler“ |
| D (U13, 16 Spieler, 75 min) | „Passspiel über 15 m unter leichtem Zeitdruck“ | „8 von 10 Pässen über 15 m kommen in 4 Minuten zum Mitspieler“ |
| C (U15, 18 Spieler, 90 min) | „Nach Ballgewinn sofort auf die freie Seite verlagern“ | „6 von 8 Verlagerungen über 20 m erreichen in 5 Minuten die freie Zone“ |

### 2.2 Methodische Progression

- `progressionType` bildet die Stufe ab, `progressionNote` erklärt die Steigerung gegenüber dem vorherigen Block (nicht den Ablauf wiederholen). `phase` bleibt die organisatorische Einordnung (Einstieg/Hauptteil/Spielform/Abschluss); ein `Hauptteil`-Block kann z. B. `isoliert` oder `spielform` sein.
- Rangfolge: `einstieg` (0) → `isoliert` (1) → `spielform` (2) → `spiel` (3) → `abschluss` (4).
- Regeln:
  1. Jeder Nicht-Pause-Block hat `progressionType` und `progressionNote`.
  2. Über alle Nicht-Pause-Blöcke kommen **mindestens zwei verschiedene** `progressionType`-Werte vor (Code `progression_variety`, Fehler).
  3. Die Rangfolge soll nicht sinken (Code `progression_order`, nur Warnung; z. B. `isoliert` → `spielform` → `spiel` → `abschluss`).
- Beispiel E: `isoliert` „Erst Passen im Stand auf 6 m, dann dieselbe Aufgabe mit Zeitlimit 3 Sekunden.“ → `spielform` „Passspiel im 4-gegen-4 auf kleinem Feld, jeder Ballgewinn zählt.“
- Beispiel C: `isoliert` „Steigert Block 1: längere Distanz (15 m), Gegnerdruck und maximal zwei Kontakte.“ → `spielform` „Überträgt das Passspiel aus Block 2 in die Spielform 4 gegen 4 plus Torwart; Tore nach Verlagerung zählen doppelt.“ → `abschluss` „Wendet die Verlagerung im freien Spiel 9 gegen 9 an; kein neuer Schwerpunkt.“

### 2.3 Torwartrolle

- Werte für `goalkeeperRole`:
  - `eigene_torwartuebung`: Torwart übt separat (eigener Block oder parallel mit Betreuer).
  - `integriert_aktiv`: Torwart nimmt aktiv teil, wird angespielt oder schließt ab.
  - `integriert_passiv`: Torwart ist im Feld/Tor beteiligt, aber ohne aktive Torwartsituation (z. B. Anspielstation).
  - `nicht_beteiligt`: reine Feldspielerübung ohne Torwart.
- `goalkeeperNote` ist immer gesetzt. Bei `nicht_beteiligt` nennt sie ausdrücklich, was der Torwart parallel macht (z. B. „Torwart macht parallel 10 Minuten Fang- und Fußspieltechnik mit dem Co-Trainer.“).
- **Wann der Torwart einzubeziehen ist:**
  1. Jeder Block mit `phase === 'Spielform'` **oder** `progressionType === 'spiel'` muss `integriert_aktiv` oder `integriert_passiv` sein; `eigene_torwartuebung` und `nicht_beteiligt` sind dort unzulässig (Code `goalkeeper_game`, Fehler).
  2. Über die Einheit muss mindestens ein Block den Torwart einbeziehen (`goalkeeperRole !== 'nicht_beteiligt'`); sonst Code `goalkeeper_session` (Fehler).
  3. Reine Feldspielerblöcke (`Einstieg`, `Hauptteil`, `Abschluss` ohne Spielform/Spiel) dürfen `nicht_beteiligt` sein, müssen dann aber die parallele Torwartbeschäftigung in `goalkeeperNote` nennen.

### 2.4 Zeitpuffer

- **Semantik:** `minutes` bleibt die Gesamtzeit des Blocks **inklusive** Puffer. Der Puffer ist kein Zusatz: die bestehende Regel `sum(blocks[].minutes) === criteria.minutes` bleibt unverändert, und `netPlayingMinutes + bufferMinutes <= minutes` (neue Prüfung; alte Pläne ohne Puffer verhalten sich wie `bufferMinutes = 0`).
- Regeln:
  1. `bufferMinutes` ist Integer, 0 ≤ `bufferMinutes` ≤ `minutes`; Pausenblöcke haben 0.
  2. Nicht-Pause-Block: `bufferMinutes` ≤ `floor(0.25 × minutes)`; ab `minutes >= 10` mindestens 1 Minute.
  3. Richtwert: **15 % der Blockzeit** (z. B. 15 min → 2–3, 30 min → 4–5, 10 min → 1–2, 5 min → 0–1).
  4. Gesamteinheit: `sum(bufferMinutes)` zwischen `ceil(0.08 × criteria.minutes)` und `floor(0.25 × criteria.minutes)` (Code `buffer_session`). Für 90 min: 8 bis 22 Minuten, empfohlen 12–14.

## 3. Prüfcodes (Vorschlag, konsistent zur bestehenden Benennung `block_<n>:<code>`)

| Code | Schwere in `planIssues` | Schwere in `planProblems` | Bedingung (Nicht-Pause-Blöcke) |
|---|---|---|---|
| `learning_goal` | Fehler | Warnung | `learningGoal` fehlt oder < 5 Zeichen |
| `success_criteria` | Fehler | Warnung | `successCriteria` fehlt, < 12 Zeichen, ohne Ziffer oder mit Floskel |
| `progression_type` | Fehler | Warnung | `progressionType` fehlt oder nicht im Enum |
| `progression_note` | Fehler | Warnung | `progressionNote` fehlt oder < 10 Zeichen |
| `progression_variety` (Plan) | Fehler | Warnung | weniger als zwei verschiedene `progressionType`-Werte |
| `progression_order` (Plan) | Warnung | Warnung | Rangfolge fällt ab |
| `goalkeeper_role` | Fehler | Warnung | `goalkeeperRole` fehlt oder nicht im Enum |
| `goalkeeper_note` | Fehler | Warnung | `goalkeeperNote` fehlt oder < 8 Zeichen |
| `goalkeeper_game` | Fehler | Warnung | `phase === 'Spielform'` oder `progressionType === 'spiel'`, Rolle aber nicht `integriert_aktiv`/`integriert_passiv` |
| `goalkeeper_session` (Plan) | Fehler | Warnung | kein Block mit Rolle ≠ `nicht_beteiligt` |
| `buffer` | Fehler | Warnung | kein Integer, < 0, > `minutes`, Pause ≠ 0, > `floor(0.25 × minutes)` oder `minutes >= 10` und < 1 |
| `buffer_session` (Plan) | Fehler | Warnung | Summe außerhalb `ceil(0.08 × criteria.minutes)` bis `floor(0.25 × criteria.minutes)` |
| `net_play` (erweitert) | Fehler | Warnung | `netPlayingMinutes + bufferMinutes > minutes` |

Deutsche Meldungen (Beispiele): „Block 2 hat kein beobachtbares Erfolgskriterium. Nenne eine Zahl, z. B. ‚8 von 10 Pässen über 15 m‘.“ / „Block 3 ist eine Spielform ohne Torwart. Beteilige den Torwart aktiv oder passiv.“ / „Der Plan enthält keinen Zeitpuffer; plane insgesamt mindestens 8 % der Trainingszeit als Puffer ein.“

## 4. Prompt-Vorgaben (Mindestinhalt)

Für jeden Nicht-Pause-Block: (1) `learningGoal` und `successCriteria` nach der Formel oben, keine Floskeln; (2) `progressionType` aus dem Enum und `progressionNote`, die die Steigerung gegenüber dem vorherigen Block nennt, mindestens zwei verschiedene Typen über die Einheit; (3) `goalkeeperRole` und `goalkeeperNote`, in Spielform/Spiel den Torwart integriert; (4) `bufferMinutes` nach dem 15-%-Richtwert, Summe 8–25 % der Gesamtzeit, `netPlayingMinutes + bufferMinutes <= minutes`. Pausenblöcke: Felder weglassen, `bufferMinutes` 0. Im Reparaturprompt die Codes aus Abschnitt 3 mit je einem Satz Korrekturhinweis ergänzen.

## 5. Beispiel: vollständiger Plan (C-Jugend U15, 18 Spieler, 90 Minuten)

Rahmen: `criteria = {"age":"U15","players":18,"minutes":90,"goal":"Passspiel und Verlagerung","material":"Bälle, Hütchen, 2 Tore","space":"Großfeld, zwei Kleinfelder","notes":""}`

```json
{
  "title": "Passspiel und Verlagerung unter Zeitdruck",
  "summary": "Vom Passen über 15 m zur Verlagerung im Spiel; Torwart in allen Blöcken eingebunden, Zeitpuffer je Block eingeplant.",
  "blocks": [
    {
      "sourceExerciseId": "",
      "title": "Einstieg: Passen in Bewegung",
      "phase": "Einstieg",
      "minutes": 15,
      "groups": [18],
      "organization": "Ein Feld 30 × 20 m, 18 Spieler in zwei Aufstellungsreihen, ein Ball pro Paar",
      "materials": "9 Bälle, 8 Hütchen, 2 Leibchenfarben",
      "fieldSize": "30 × 20 m",
      "steps": ["Passen über 8 m in der Bewegung", "Nach dem Pass sofort in die nächste freie Position laufen"],
      "coaching": ["Ballmitte treffen", "Erster Kontakt in Laufrichtung"],
      "easier": "Distanz auf 6 m verkürzen",
      "harder": "Nur zwei Kontakte erlauben",
      "intensity": "niedrig",
      "workRest": "3 × 3 Min. Passen, dazwischen 1 Min. Lockerung",
      "netPlayingMinutes": 0,
      "learningGoal": "Freilaufen und auf kurzer Distanz sicher passen",
      "successCriteria": "6 von 8 Pässen über 8 m erreichen in 3 Minuten einen freien Mitspieler",
      "progressionType": "einstieg",
      "progressionNote": "Einstieg ohne Gegnerdruck; bereitet das Passen über 8 m in Bewegung vor.",
      "goalkeeperRole": "integriert_passiv",
      "goalkeeperNote": "Torwart ist als Anspielstation im Passdreieck beteiligt, ohne Torabschluss.",
      "bufferMinutes": 2,
      "diagram": {"caption": "18 Spieler in zwei Reihen auf 30 × 20 m", "objects": [], "arrows": []}
    },
    {
      "sourceExerciseId": "",
      "title": "Passspiel über 15 m unter Druck",
      "phase": "Hauptteil",
      "minutes": 30,
      "groups": [9, 9],
      "organization": "Zwei Felder 35 × 25 m, je 4 gegen 4 plus ein Anspieler", "materials": "4 Bälle, 16 Hütchen, 4 Leibchenfarben", "fieldSize": "35 × 25 m",
      "steps": ["Passen über 15 m zum Mitspieler", "Anspieler nach jedem Pass wechseln", "Maximal zwei Kontakte"],
      "coaching": ["Vor dem Ball Kontakt zur freien Seite", "Pass mit der Innenseite flach halten"],
      "easier": "Anspieler darf den Ball annehmen",
      "harder": "Direktpass erzwingen",
      "intensity": "mittel",
      "workRest": "4 × 3 Min. Passspiel, dazwischen 90 Sek. Pause",
      "netPlayingMinutes": 12,
      "learningGoal": "Passspiel über 15 m unter Gegnerdruck",
      "successCriteria": "8 von 10 Pässen über 15 m gelangen in 4 Minuten zum Mitspieler",
      "progressionType": "isoliert",
      "progressionNote": "Steigert Block 1: längere Distanz (15 m), Gegnerdruck und maximal zwei Kontakte.",
      "goalkeeperRole": "eigene_torwartuebung",
      "goalkeeperNote": "Torwart absolviert parallel 10 Minuten Fang- und Fußspieltechnik mit dem Co-Trainer.",
      "bufferMinutes": 4,
      "diagram": {"caption": "Zwei Felder 35 × 25 m mit je 4 gegen 4 plus Anspieler", "objects": [], "arrows": []}
    },
    {
      "sourceExerciseId": "",
      "title": "Spielform: Verlagerung nach Ballgewinn",
      "phase": "Spielform",
      "minutes": 35,
      "groups": [9, 9],
      "organization": "Zwei Felder 40 × 30 m, je 4 gegen 4 plus Torwart, Tore nach Verlagerung zählen doppelt",
      "materials": "4 Bälle, 16 Hütchen, 4 Leibchenfarben, 4 Minitore",
      "fieldSize": "40 × 30 m",
      "steps": ["Nach Ballgewinn sofort auf die freie Seite verlagern", "Verlagerung über die Mittellinie zählt doppelt"],
      "coaching": ["Breite halten", "Erster Blick nach Ballgewinn nach vorn"],
      "easier": "Verlagerung muss nur über die Mittellinie gelangen",
      "harder": "Verlagerung muss direkt zum freien Mitspieler kommen",
      "intensity": "hoch",
      "workRest": "4 × 5 Min. Spiel, dazwischen 1 Min. Trinken",
      "netPlayingMinutes": 20,
      "learningGoal": "Nach Ballgewinn sofort auf die freie Seite verlagern",
      "successCriteria": "6 von 8 Verlagerungen über 20 m erreichen in 5 Minuten die freie Zone",
      "progressionType": "spielform",
      "progressionNote": "Überträgt das Passspiel aus Block 2 in die Spielform 4 gegen 4 plus Torwart; Tore nach Verlagerung zählen doppelt.",
      "goalkeeperRole": "integriert_aktiv",
      "goalkeeperNote": "Torwart spielt auf beiden Feldern aktiv mit und startet nach Ballgewinn die Verlagerung.",
      "bufferMinutes": 5,
      "diagram": {"caption": "Zwei Felder 40 × 30 m mit je 4 gegen 4 plus Torwart", "objects": [], "arrows": []}
    },
    {
      "sourceExerciseId": "",
      "title": "Abschluss: Freies Spiel 9 gegen 9",
      "phase": "Abschluss",
      "minutes": 10,
      "groups": [18],
      "organization": "Ein Feld 60 × 45 m, 9 gegen 9 mit Torwart", "materials": "2 Bälle, 4 Hütchen, 2 Tore", "fieldSize": "60 × 45 m",
      "steps": ["Freies Spiel 9 gegen 9", "Verlagerung nach Ballgewinn anwenden"],
      "coaching": ["Lauter Ruf bei Ballgewinn", "Torwart als ersten Anspieler nutzen"],
      "easier": "Feld auf 50 × 40 m verkleinern",
      "harder": "Tore nur nach Verlagerung über die Mittellinie anerkennen",
      "intensity": "mittel",
      "workRest": "2 × 4 Min. freies Spiel, dazwischen 1 Min. Trinken",
      "netPlayingMinutes": 8,
      "learningGoal": "Verlagerung im freien Spiel anwenden",
      "successCriteria": "3 von 5 Ballgewinnen leiten in 5 Minuten eine Verlagerung über die Mittellinie ein",
      "progressionType": "abschluss",
      "progressionNote": "Wendet die Verlagerung im freien Spiel 9 gegen 9 an; kein neuer Schwerpunkt.",
      "goalkeeperRole": "integriert_passiv",
      "goalkeeperNote": "Torwart spielt mit und agiert nur mit dem Fuß; keine harten Abschlüsse aufs Tor.",
      "bufferMinutes": 1,
      "diagram": {"caption": "18 Spieler als 9 gegen 9 mit Torwart auf 60 × 45 m", "objects": [], "arrows": []}
    }
  ]
}
```

Kontrolle des Beispiels: Minuten 15 + 30 + 35 + 10 = 90; Puffer 2 + 4 + 5 + 1 = 12 (8–22 erlaubt); Spielzeit netto 0 + 12 + 20 + 8 = 40 ≥ 24 (Ziel U15); `netPlayingMinutes + bufferMinutes` je Block ≤ `minutes`.
