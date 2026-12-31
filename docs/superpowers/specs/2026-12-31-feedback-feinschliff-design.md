# Feedback Feinschliff – Design

Stand: 31.12.2026, Branch `feature/feedback-2026-12` (ab `origin/main`). Grundlage: Feedback von Yannik SC vom 29.12.2026 und Entscheidungen von Benni vom 31.12.2026. Bestand geprüft in `src/components/Training.jsx`, `Library.jsx`, `Plan.jsx`, `DiagramEditor.jsx`, `TacticBoardEditor.jsx`, `LineupEditor.jsx`, `worker/tactics.mjs`, `worker/api.mjs`, `src/App.jsx`.

## 1. Ziel und Warum

Fünf kleine Änderungen aus dem Trainer-Feedback. Sie gehören zu einem Paket und werden vor dem Co-Trainer gebaut (eigene Papiere: `2026-12-31-co-trainer-design.md`, `2026-12-31-mannschaftskasse-design.md`).

## 2. Marktvergleich

Recherchiert am 31.12.2026.

- SpielerPlus: Aufstellung wird direkt im Termin angelegt und gespeichert („Aufstellungen“ im Termin, Hinzufügen/Ändern). Zu-/Absagen der Spieler stehen am Termin; Sichtbarkeit über Rollen/Berechtigungen einstellbar.
  Quellen: https://support.spielerplus.de/hc/de/articles/10849233023249-Wie-kann-ich-eine-Aufstellung-erstellen
  https://support.spielerplus.de/hc/de/articles/5262076668561-Wie-kann-ich-Zu-Absagen-verbergen
- Yanniks Vorbild beim Taktikpunkt war SpielerPlus: Zusagen sind dort am Termin sichtbar, Aufstellung und Taktik hängen am Termin.

Übernommen: Aufstellung/Taktik am Termin mit den Zusagen des Termins verknüpfen (Filter in der Kader-Auswahl).
Nicht übernommen: automatische Standard-Zusage, Zu-/Absagen ausblenden je Rolle.

## 3. Die fünf Punkte und ihre Entscheidungen

### 3.1 Taktik: Zusagen in der Kader-Auswahl

- Die Auswahl „Aus Kader“ in `TacticBoardEditor` und `LineupEditor` bekommt einen Filter „Zugesagt / Alle“.
- „Zugesagt“ zeigt die Spieler mit Antwort `accepted` zum verknüpften Termin der Mannschaft.
- Welcher Termin: der nächste kommende Termin der gewählten Mannschaft (ab heute, laufend oder später). Die Editoren kennen heute keinen Terminbezug (`initialOpen` in `Tactics.jsx` trägt nur `kind` und `id`); eine Öffnung aus dem Termin reicht den Termin in v1 nicht durch.
- Spieler ohne Antwort und Absagen erscheinen im Filter „Alle“ wie bisher. Automatisch gefüllte Plätze gibt es nicht (Benni: Trainer entscheidet).
- Datenquelle: `event_responses` (`event_id`, `user_id`, `status`) und `/api/teams/roster?teamId=`. Gewählt: Erweiterung des Roster-Endpunkts (`worker/teams.mjs`, Zweig `/api/teams/roster`) um optionale `eventId`; ohne `eventId` nimmt der Server den nächsten kommenden Termin der Mannschaft. Antwort bleibt `{members:[…]}`, ergänzt um `eventId` (verwendeter Termin oder null) und je Mitglied `response: 'accepted'|'declined'|'maybe'|null`. Ein Aufruf, keine zweite Route.
- Anzeige: gleiche Liste wie heute; im Filter „Zugesagt“ nur `accepted`, zugesagte zuerst, Status als kleiner Vermerk hinter dem Namen.

### 3.2 Skizzen: Tor und Ball mit dunkler Umrandung

- Problem: Ball und Team A sind beide weiß (`fill white` in `DiagramEditor.jsx:142` und `Plan.jsx:31`), das Tor ist ein weißer Rahmen ohne Füllung. Ein weißer Ball am weißen Spieler ist nicht auszumachen. Yannik: „das Spielgerät ist weiß … wenn der ballführende das Spielgerät hat“.
- Änderung: Tor und Ball bekommen eine dunkle Kontur (z. B. `#0b1220` oder `#111827`, `strokeWidth` 1.5–2). Spielerfiguren Team A bleiben weiß, Team B und Hütchen bleiben limette.
- Betroffen sind die zwei Darstellungen in `DiagramEditor.jsx` (Editor und Taktikboard) und `Plan.jsx` (Übungsskizze im Plan). Der Export der Taktikseite (`src/lib/tactic-export.js`) nutzt eigene SVGs mit Spielerkreisen; prüfen, ob Ball/Tor dort vorkommen, und angleichen.
- Gespeicherte Daten ändern sich nicht, nur die Darstellung.

### 3.3 Begriff: „Grundstock“ wird „Fertige Übungen“

- Planungsmodus in `Training.jsx:303-305`: „Fertige Übungen + neue Ideen“, „Nur fertige Übungen“, „Neue Übungen entwerfen“. Werte `hybrid`, `library`, `new` bleiben.
- Bibliothek: „Fertige Übungen“ statt „Gemeinsamer Grundstock“ (`Library.jsx:97`), Beschreibung in `Library.jsx:50` anpassen.
- Plan: „Fertige Übung · angepasst“ statt „Grundstock · angepasst“ (`Plan.jsx:124`).
- Auch die Stellen, die der Trainer nur bei Fehlern sieht: die Servermeldung in `worker/api.mjs` („Bitte den Modus Grundstock + neue Ideen wählen“) und die Prompt-Texte in `worker/api.mjs` (der Modusname ist dort nur Beschreibung, keine Funktionslogik).
- Nicht geändert: interne Bezeichner, Spalten, Tests, die „Grundstock“ als Testdatenwort nutzen.

### 3.4 Druck: Kompakt oder ausführlich

- Im Plan (Drucken) ein Umschalter mit zwei Optionen: „Kompakt (4 pro Seite)“ und „Ausführlich“. Standard: kompakt.
- Ausführlich: wie heute, eine Übung pro Karte (`Card` mit `print-avoid-break` in `Plan.jsx`), alle Felder.
- Kompakt: vier Übungen auf einer A4-Seite, je Übung Titel, Dauer, Skizze, 2–3 Zeilen Ablauf. Ohne Aufbau, Material, Coaching, leichter/schwerer.
- Umsetzung: eigene Druckansicht (Overlay wie die Taktik-Druckansicht `.tactic-print` in `index.css:215`), nicht die normale Seite umschalten; so bleibt die Bildschirmansicht unverändert und der bestehende Ausdruckweg heil.
- Kein `body *`-Verdecken verwenden (Pitfall aus der Taktikseite: `body:has(.overlay) *` hat höhere Spezifität, eigene Bereichsregel braucht `!important`).

### 3.5 Spielerrolle: Nachweis, kein Bau

- Der Server blockt die Rolle `player` bereits: `/api/plan`, `/api/storage`, `/api/exercises`, `/api/status`, `/api/tactics`, `/api/scouting`, `/api/exercise`, `/api/exercise-report`, Teamverwaltung und Terminverwaltung antworten 403. Die App zeigt Spielern nur `events`, `profil`, `verein` (`PLAYER_PAGES`, `src/App.jsx:22`).
- Aufgabe ist eine Sichtprüfung mit einem echten Spieler-Login (Ablauf in `references/sichtpruefung-live.md`): Start landet auf Termine, kein Menüpunkt Scouting/Taktik/Training, direkter Aufruf der Seiten und API-Routen scheitert mit 403/Weiterleitung.
- Ergebnis wird im Abschluss als Prüfprotokoll genannt, es gibt keine Codeänderung.

## 4. Nicht-Ziele

- Automatisches Füllen der Aufstellung mit Zugesagten.
- Farbwechsel für Team A.
- Neue Dateiformate beim Druck, Export des Plans als PDF-Datei (weiterhin Browserdruck).
- Änderungen an Zugriffsregeln der Spielerrolle.
- Die Begriffsänderung auch in Datenbankfeldern oder in der Bibliothekssuche.

## 5. Offene Punkte

- Ob Yannik mit „Spielgerät“ den Ball oder das Tor meinte, ist nicht geklärt. Die Lösung (dunkle Kontur für beide) deckt beide Fälle ab, deshalb keine Rückfrage nötig.
- Konturfarbe und Stärke werden bei der Sichtprüfung gegen den dunklen Feldhintergrund festgelegt.

## 6. Prüfung

- `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build`.
- UI-Tests: Filter „Zugesagt“ mit gestubbtem Roster inklusive `response`; Begriffswechsel in den Tests, die Optionsnamen prüfen; Druckansicht Kompakt (4 Übungen, umschaltbar).
- Sichtprüfung im Browser bei 360 und 1280 px: Taktik-Filter mit Zusagen, Skizze mit Ball am Spieler, Plan kompakt drucken (Druckemulation), Plan ausführlich weiter heil, Spieler-Login.
