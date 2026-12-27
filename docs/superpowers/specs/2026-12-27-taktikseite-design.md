# Taktikseite: Design

Stand: 27. Dezember 2026. Branch `feature/taktik`. Grundlage: `docs/entscheidung-taktikboard-aufstellung.md` (Rückfrage F1–F7 entfällt laut Benni, Vorschläge gelten als bestätigt), Bestand `src/App.jsx` (Platzhalter `ComingSoon`), `src/components/DiagramEditor.jsx`, `shared/diagram-edit.mjs`, `supabase/migrations/20261206160000_plan_team_sharing.sql`.

## 1. Absicht und Warum

Taktelio hilft Trainern, Training vorzubereiten und am Platz durchzuführen. Die Taktikseite ist in der Navigation schon vorhanden, aber nur ein Platzhalter. Sie bekommt zwei Werkzeuge: ein Taktikboard für Spielzüge, Laufwege und Pässe, und eine Aufstellung mit Startelf. Trainer bereiten damit den Spieltag auf dem Handy vor und geben Bild oder PDF an die Mannschaft weiter.

## 2. Ziele

- Taktikboard: Spieler und Objekte per Tippen ablegen, per Ziehen verschieben, Pass- und Laufwegpfeile als Zwei-Punkt-Werkzeug; vier Formationsvorlagen als Startbelegung; allgemeines Rückgängig; Löschen einzelner Objekte; Speichern, Wiederöffnen, Umbenennen, Löschen eigener Bretter.
- Aufstellung: Feld mit 11 Plätzen, Bezeichnung frei (max. 20 Zeichen) oder aus dem Mannschaftskader, Position per Ziehen, Formation als Startbelegung; Speichern, Wiederöffnen, Umbenennen, Löschen eigener Aufstellungen.
- Teilen ist fester Bestandteil von v1: Bild (PNG) über die Handy-Freigabe mit Fallback Download, PDF über Browserdruck.
- Sichtbarkeit und Rechte wie bei Trainingseinheiten: Ersteller schreibt; Trainer derselben Mannschaft und Vereinsadmins lesen; ohne Mannschaft privat. Geteilte Einträge sind nur lesbar.
- Bedienung auf dem Handy zuerst: 360, 390, 768, 1280 Pixel ohne horizontales Scrollen, Berührungsflächen mindestens 44 × 44 Pixel, Tastaturbedienung und sichtbarer Fokus. Für das Feld selbst gilt dasselbe wie im bestehenden Planformular: Objekte und Plätze werden per Pointer (Touch/Maus) bewegt, die Trefferfläche wird dabei etwas größer als der sichtbare Kreis gewählt; Tastaturbedienung und 44 Pixel gelten für Werkzeugknöpfe, Eingabefelder und Aktionen.

## 3. Nicht-Ziele (v1)

- Freihandzeichnen, Animation, Video, Zoom und Verschieben der Feldansicht.
- Zonen (Rechteck, Kreis).
- Eigene Formationen speichern, Formationsbibliothek, gegnerische Formation, feste Positionsnamen (RV, IV, ZM).
- Bank als Liste, Trikotnummern, Kapitänsmarkierung, Gegnerzeile, Wechselplan. (Waren im Entscheidungsdokument Kann und bleiben es.)
- Öffentlicher Link, Freigabelink, Spielerzugang in der App, Kommentare, Lesebestätigung.
- Lokale Entwurfsspeicherung für ungespeicherte Bretter. Nur Rückfrage vor Verwerfen.
- Verknüpfung mit Spielerkonten, Kaderpflege, Statistik.

## 4. Gegen-Ziele

- Ein zweites Datenformat neben dem Diagrammvertrag, das den bestehenden Planeditor oder die Planprüfung berührt.
- Neue Abhängigkeiten (keine Canvas-Bibliothek, kein Share-Paket).
- Ein freies Textfeld, das personenbezogene Daten erzwingt: Auf dem Feld steht nur, was der Trainer selbst einträgt. Keine automatische Kaderliste im Export, keine weiteren Daten.
- Spielerrolle bekommt keinen Zugriff auf die Taktikseite.

## 5. Vorgehen (entschieden)

| Weg | Was | Bewertung |
|---|---|---|
| 1. Zwei eigene Tabellen | `tactic_boards` und `lineups`, RLS wie `training_plans` | gewählt |
| 2. Eine Tabelle `tactics` mit `kind` und JSON | weniger Code, Prüfung nur im Anwendungscode | verworfen: keine klaren Spalten |
| 3. Aufstellung als Diagramm-Sonderfall | ein Editor | verworfen: Name, Bank, Kaderwahl passen nicht ins Diagrammformat |

Benni hat Weg 1 gewählt. Dazu: Taktikboard zuerst, Aufstellung als zweiter Schritt im selben Plan; Designer-Profil liefert zwei Entwürfe zur Wahl; Teilen (Bild und PDF) ist fester Bestandteil von v1.

## 6. Aufbau

### 6.1 Datenbank

Neue Migration `supabase/migrations/20261227120000_tactics.sql` (Zeitstempel beim Anlegen auf den aktuellen Stand setzen). Zwei Tabellen nach dem Muster von `training_plans`:

```
public.tactic_boards
  id uuid primary key default gen_random_uuid()
  workspace_id uuid not null references public.workspaces(id)
  created_by uuid not null references auth.users(id) on delete cascade
  name text not null check (char_length(name) between 1 and 80)
  team_id uuid references public.teams(id) on delete set null
  formation text not null check (formation in ('4-4-2','4-3-3','3-5-2','4-2-3-1'))
  diagram jsonb not null check (jsonb_typeof(diagram)='object')
  created_at timestamptz not null default now()
  updated_at timestamptz not null default now()

public.lineups
  id uuid primary key default gen_random_uuid()
  workspace_id uuid not null references public.workspaces(id)
  created_by uuid not null references auth.users(id) on delete cascade
  name text not null check (char_length(name) between 1 and 80)
  team_id uuid references public.teams(id) on delete set null
  formation text not null check (formation in ('4-4-2','4-3-3','3-5-2','4-2-3-1'))
  slots jsonb not null check (jsonb_typeof(slots)='array' and jsonb_array_length(slots)=11)
  created_at timestamptz not null default now()
  updated_at timestamptz not null default now()
```

Index je Tabelle auf `(team_id, updated_at desc)` und `(workspace_id, created_by, updated_at desc)`.

RLS: Lesen wie `plan_read` (Ersteller im eigenen Verein, Trainer der Mannschaft bei passendem Verein, Vereinsadmin). Anlegen und Ändern wie `plan_create`/`plan_update` (nur Ersteller, `team_id` null oder Mannschaft, in der man Trainer oder Admin ist). Löschen nur Ersteller. `updated_at` setzt der Worker oder ein Trigger; Variante wie bei den bestehenden Tabellen übernehmen.

`scripts/database-schema.mjs`: Migration in die Liste der frischen Installation aufnehmen. `tests/database.test.mjs`: `tests/tactics.sql` in die SQL-Prüfliste aufnehmen.

Kontolöschung und Datenexport folgen dem Muster von `training_plans`: Bretter und Aufstellungen gehören der Person. Die Migration erweitert `purge_account_data` (Funktion aus `20261219000000_account_hard_delete.sql`) um beide Tabellen wie dort `training_plans` (Zeile löschen, Zähler `tactic_boards` und `lineups` im Ergebnis) und `export_user_data` (Funktion aus `20261218233000_user_data_export.sql`) um beide Tabellen an der Stelle der Einheiten. Die vorhandenen SQL- und Worker-Tests zu Kontolöschung und Export werden um Bretter und Aufstellungen erweitert. Löscht ein Konto, verschwinden auch geteilte Bretter und Aufstellungen dieser Person; das ist bei Einheiten schon so.

### 6.2 Gemeinsame Regeln: `shared/tactics.mjs`

- `FORMATIONS`: Schlüssel `4-4-2`, `4-3-3`, `3-5-2`, `4-2-3-1`; je Formation 11 Positionen `{x, y}` in 0–100 (ganzzahlig) plus Torwart separat oder als erstes Element. Aufstellung von links nach rechts wie im Feld von `DiagramEditor` (Angriff nach rechts).
- `formationPositions(formation)`: liefert die 11 Positionen.
- `formationDiagram(formation)`: daraus ein Diagramm im Format von `shared/diagram-edit.mjs` (11 Spieler, Team 1, fortlaufende Nummern 1–11 als Bezeichnung, leere Pfeile). Bestehende Zeichnung wird ersetzt.
- `normalizeBoardInput(value)`: `name` 1–80 Zeichen getrimmt, `formation` aus der Liste, `diagram` über `normalizeDiagram`.
- `normalizeLineupInput(value)`: `name` 1–80, `formation` aus der Liste, `slots` genau 11 Einträge `{x, y, label}` (Koordinaten geklemmt, Bezeichnung max. 20 Zeichen, leer erlaubt).
- Meldungstexte für ungültige Eingaben an einer Stelle.

### 6.3 API: `worker/tactics.mjs`

Anbindung in `worker/api.mjs` neben `/api/scouting`: `/api/tactics/boards` und `/api/tactics/lineups` (jeweils mit und ohne `/:id`). Vorher Anmeldung prüfen; Spielerrolle bekommt 403 mit dem vorhandenen Text „Dieser Bereich ist Trainern vorbehalten.“. Die Punkte werden in die Spieler-Sperre in `api.mjs` aufgenommen.

- `GET /api/tactics/boards` und `/lineups`: Liste aller sichtbaren Einträge (RLS filtert), sortiert nach `updated_at` absteigend; Felder `id, name, teamId, teamName, formation, updatedAt, createdBy, isOwner`. Kein Payload in der Liste.
- `GET /api/tactics/boards/:id` bzw. `/lineups/:id`: vollständiger Eintrag inklusive `diagram` bzw. `slots`. Geteilte Einträge kommen mit `isOwner: false`.
- `POST` ohne Id: anlegen; `PUT` mit Id: ändern (nur Ersteller, sonst 403); `DELETE` mit Id: löschen (nur Ersteller). Eingaben mit `shared/tactics.mjs` prüfen, Fehler als verständliche 400er.
- Teambezug: `teamId` leer oder eine Mannschaft, in der der Nutzer Trainer oder Admin ist; sonst 403 mit dem Muster aus `worker/events.mjs`/`scouting.mjs`. Vereinszuordnung kommt aus dem Kontext wie dort.
- Prüfung der Datenbank-Fehler wie in `worker/scouting.mjs` (RLS-Verweigerung 403, Schema fehlt 503 mit verständlichem Text).

### 6.4 Oberfläche

`src/App.jsx`: Der Zweig `ComingSoon` für `taktik` wird durch `<Tactics key={workspaceId} workspaceId={workspaceId} userId={user.id}/>` ersetzt, nur für Trainer und Administration (Rolle nicht `player`). `ComingSoon` bleibt für `social`. Navigationspunkt und Icon bleiben wie vorhanden.

`src/components/Tactics.jsx` (Seite):

- Zwei Reiter oben: „Taktikboard“ und „Aufstellung“, jeweils mit Anzahl. Reiter- und Listenmuster wie im Einheiten-Tab (`src/components/Training.jsx`/`SavedPlans.jsx`): Laden, Leer, Fehler, Suche nicht nötig.
- Liste: Name, Mannschaft, Formation, geändert am; Kennzeichnung „Geteilt“ bei `isOwner: false`; Aktionen Öffnen, Neu, für eigene Einträge Umbenennen und Löschen mit Rückfrage.
- Öffnen eines Eintrags zeigt den Editor; „Zurück zur Liste“. Beim Verlassen mit ungespeicherten Änderungen Rückfrage.

`src/components/TacticBoardEditor.jsx` (Brett):

- Name, Mannschaftsauswahl (eigene Mannschaften oder keine), Formationsauswahl (vier Vorlagen).
- Formationswechsel fragt nach, wenn schon Objekte auf dem Feld sind, und ersetzt die Zeichnung durch `formationDiagram(formation)`.
- Feld und Werkzeuge aus `DiagramEditor.jsx`. Dafür den Editor um zwei optionale Eigenschaften erweitern, ohne das Verhalten im Planformular zu ändern: `showCaption` (Standard `true`; im Brett eigener Name statt Bildunterschrift) und ein allgemeines Rückgängig (interner Verlauf der letzten 30 Zustände, Knopf „Zurück“, zusätzlich zur bestehenden „Pfeil zurück“-und-„Leeren“-Aktion). Bestehende Aufrufer bleiben unverändert.
- Bezeichnung eines Objekts tippen (max. 20 Zeichen, vorhandenes Feld), Art und Mannschaft wie vorhanden.
- Speichern nur möglich bei eigenem Eintrag oder neuem. Geteilte Bretter werden ohne Werkzeuge als statische Zeichnung gezeigt (`boardSvg` aus 6.5, dieselbe Optik ohne Bedienelemente), dazu nur Name, Mannschaft, Formation, Teilen und Drucken. Kein dritter Modus im `DiagramEditor`.
- Umbenennen in der Liste lädt den vollständigen Eintrag und schickt ihn mit neuem Namen als `PUT` zurück; `PUT` ersetzt immer den ganzen Eintrag (Name, Mannschaft, Formation, Zeichnung bzw. Plätze).
- Teilen-Knopf und Drucken-Knopf (siehe 6.5).

`src/components/LineupEditor.jsx` (Aufstellung):

- Gleiche Feldgeometrie wie `DiagramEditor` (viewBox 440 × 280, Umrechnung 0–100 wie dort), aber nur die 11 Plätze der Aufstellung: Kreise mit Bezeichnung, per Ziehen verschiebbar, Tippen öffnet ein Feld für die Bezeichnung.
- Kaderauswahl: wenn eine Mannschaft gewählt ist, Liste der Mannschaftsmitglieder aus dem vorhandenen Mannschaftsaufruf (`/api/teams`, wie in `TeamsPage.jsx`); Auswahl übernimmt den Namen auf 20 Zeichen gekürzt. Ohne Mannschaft nur Freitext.
- Formation wählen verschiebt die 11 Plätze auf die neue Formation; einmal vergebene Bezeichnungen bleiben erhalten (Platz 1 bleibt Platz 1). Rückfrage, sobald mindestens ein Platz eine Bezeichnung trägt.
- Geteilte Aufstellungen erscheinen wie geteilte Bretter als statische Zeichnung (`lineupSvg`) ohne Bearbeitung.
- Name, Mannschaft, Speichern, Teilen, Drucken wie beim Brett.

Zustände: Laden (Spinner + Text), Leer (Satz + Neu-Knopf), Fehler (verständlicher Text + Erneut), Erfolg über `notify` (bestehendes Toast-Modul). Alle Meldungen kurz und in Bennis Ton.

### 6.5 Teilen und Drucken: `src/lib/tactic-export.js`

- `boardSvg({title, subtitle, diagram})` und `lineupSvg({title, subtitle, slots})`: eigenständige SVG-Zeichenkette in derselben Optik wie das Feld im Editor (Rasen `#0b2f1f`, Linien `#c6f24e`, Spieler weiß/grün, Pfeile weiß, Beschriftungen), oben Titel (Name, darunter Mannschaft und Formation), ohne Bedienelemente. Keine externen Bilder oder Schriften.
- `exportPng(svg)`: SVG als Blob-URL in ein `Image` laden, auf ein Canvas in doppelter Größe zeichnen (mindestens 1320 × 840 plus Titelbereich), `toBlob('image/png')`. Ergebnis als `File` (`taktik-<name>-JJJJ-MM-TT.png`) an `navigator.share({files})`, wenn `navigator.canShare` das kann; sonst Download über `<a download>`.
- Drucken/PDF: dasselbe SVG plus Überschrift in einem nur beim Druck sichtbaren Bereich mit `print-hidden`/`print-avoid-break` (bestehende Druck-CSS in `AppShell.jsx`/`Plan.jsx`), dann `window.print()`. Ein eigener PDF-Erzeuger wird nicht gebaut.
- Titel und Untertitel enthalten nur Name, Mannschaftsname, Formation und Datum; keine Namen aus dem Kader, außer sie stehen als Bezeichnung auf dem Feld.

### 6.6 Tests

- `tests/tactics.test.mjs`: `shared/tactics.mjs` (Formationen 11 Positionen in 0–100, freie Bezeichnungen, Normalisierung, Grenzen) und `worker/tactics.mjs` gegen den gemockten Supabase-Aufruf wie `tests/scouting.test.mjs` (Liste, Anlegen, Ändern, Löschen, Rollen- und Teamfehler, geteilt nur lesbar).
- `tests/tactics.sql`: RLS wie `tests/plan-sharing.sql` (Ersteller liest und schreibt, Trainer derselben Mannschaft liest aber schreibt nicht, Admin liest, fremde Mannschaft und fremder Verein nicht, ohne Mannschaft privat).
- `tests/tactics-ui.test.mjs`: JSDOM/React Testing Library wie `tests/scouting-ui.test.mjs`: Reiterwechsel, Listen- und Leerzustand, Speichern sendet normalisierten Inhalt, Löschen mit Rückfrage, geteilter Eintrag ohne Speichern, Formationswechsel setzt 11 Spieler, Rückgängig stellt Zustand wieder her, Export-SVG enthält Titel und Objekte.
- Bestehende Tests zu Diagramm und Plan müssen unverändert grün bleiben.

### 6.7 Abnahme

`npm run test`, `npm run lint`, `npm run typecheck`, `npm run build` grün. Browserprüfung bei 360, 390, 768 und 1280 Pixel auf der lokalen App: Anlegen, Ziehen, Pfeil setzen, Rückgängig, Speichern, Wiederöffnen, Formation wechseln, Aufstellung setzen und Kaderwahl, Löschen mit Rückfrage, geteilter Eintrag lesbar. Migration über den Migrations-Runner einspielen und Gegenprobe in der Datenbank. Veröffentlichung erst nach Bennis Freigabe.

## 7. Was dem Bau überlassen bleibt

- Genaue Texte von Meldungen und Rückfragen, soweit oben nicht festgelegt.
- Reihenfolge und Aufteilung der Arbeitsschritte im Plan.
- Aufbau der Formationskoordinaten im Einzelnen (welche Spieler wo stehen, solange es die genannte Formation ergibt und ins Feld 0–100 passt).
- Technische Namen von Hilfsfunktionen innerhalb der genannten Dateien.
- Gestaltung im Rahmen der zwei Entwürfe des Designers und der vorhandenen Komponenten (Tailwind, shadcn/ui).
