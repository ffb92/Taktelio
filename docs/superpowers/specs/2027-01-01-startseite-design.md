# Startseite mit Co-Trainer – Design (Umbau)

Stand: 01.01.2027, Branch `feature/startseite` ab `main` (f4bd243). Ersetzt die Platzierung aus `2026-12-31-co-trainer-design.md` §9: Der Chat ist nicht mehr Teil der Trainingsseite, sondern eine eigene Startseite.

## 1. Warum

Die erste Umsetzung steckte den Chat in die Trainingsseite hinein (statt der zwei Startkarten). Benni: „Optisch gefällt mir das noch nicht so … nicht im Trainingsthread integriert, sondern als Startseite, wenn man die App öffnet.“

## 2. Vorbilder (Recherche 01.01.2027)

- **Glean** (Enterprise-Assistent): Homepage ist der eine Einstieg für Suche und Chat; darunter Vorschlagskarten als Stapel für das, was als Nächstes ansteht (Terminvorbereitung, offene Punkte), je mit Aktion und Verwerfen. Quelle: https://docs.glean.com/user-guide/knowledge/home-page
- **ChatGPT, Claude, Gemini, Perplexity, v0**: Composer steht im leeren Start mittig als Hero und ist im Gespräch am unteren Rand fixiert; Verlauf in seitlicher Leiste mit „Neue Unterhaltung“; jede zeigt Beispielanfragen im Leerzustand. Quellen: https://northbase.design/patterns/ai-input (Auszug über Suche), https://saasframe.io/blog/prompt-input-design-ai-ux
- **Firecrawl, v0, Lightdash**: 3–4 echte Beispielanfragen in voller Sprache statt Kategorien; Platzhalter als Beispielsatz; Kontext-Chip zeigt, was die KI sieht (Mannschaft); nach Antworten Folge-Chips. Quelle: https://saasframe.io/blog/prompt-input-design-ai-ux
- **Mobil**: Chips untereinander statt Karussell. Quelle: https://lazarev.agency/articles/ai-chatbot-ui-design

## 3. Entscheidungen

- Eigener Navigationspunkt **„Start“**, erster Eintrag (Icon Haus oder Funkeln), nur für Nicht-Spieler (`role !== 'player'`). Spieler starten weiter auf Termine und sehen „Start“ nicht.
- `page` startet für Nicht-Spieler auf `start` (nach Anmelden, `choose`, `reset`, `switchClub`); `PAGE_TITLES` und `ALL_PAGES` in `App.jsx`/`AppShell.jsx` ergänzt. Training wird wieder normaler Tab.
- **Training** bekommt seine frühere Startansicht zurück: zwei Karten „Mit KI planen“ / „Selbst erstellen“; kein Chat, keine Mannschaftswahl, keine Hinweise dort. Formular, Tabs, `openPlanId` bleiben.
- **Startseite** (`Start.jsx` neu, Chat-Logik in `CoachChat.jsx` neu aufgebaut):
  - Leerzustand: Begrüßung mit Vorname, ein Satz zum Können („Kennt Kader, Termine und Pläne deines Vereins.“), großer Composer mittig mit Mannschafts-Chip (NativeSelect, bei einer Mannschaft nur Anzeige), Platzhalter als Beispielsatz, 3–4 Starter-Chips in voller Sprache aus dem, was die Seite wirklich kann (Plan für den nächsten Termin, Übungsideen zum letzten Schwerpunkt, wer zugesagt hat, letzte Einheit ändern), darunter die Hinweis-Karten (nächster Termin ohne Plan; Übungsideen) als Stapel mit Aktion und Verwerfen (Ausblenden nur für die Sitzung).
  - Gespräch: Verlauf in zentrierter Spalte (rund 46rem), Composer unten fixiert (sticky), Vorschlagskarten wie bisher (Übernehmen/Verwerfen, Planänderung alt → neu, Übungsvorschläge mit Bibliotheks-Link), Fortschritt als Schritte, Fehler als Alert. Nach jeder Antwort 2–3 Folge-Chips passend zur Antwort (statisch je Vorschlagsart, kein neuer Modellaufruf).
  - Verlauf: aufklappbare Leiste (Desktop links neben der Spalte, mobil als Blatt von unten): Unterhaltungen mit Titel und „Neue Unterhaltung“, Löschen mit Rückfrage.
- Funktion und Schnittstellen bleiben: `/api/coach/chat|apply|conversations|messages|suggestions`, eine Reservierung je Nachricht, Team-Kontext über `teamId`, Plan öffnen übernimmt `onOpenPlan` und springt danach in den Training-Tab, Bibliotheks-Link springt in den Training-Tab mit Fokus (Training bekommt dafür einen Prop `focus` oder bleibt in `App.jsx` gesetzt und wechselt `page` auf `training`).
  - Entscheidung: `onOpenPlan`/`onOpenLibrary` laufen über `App.jsx`: `setOpenPlanId` + `setPage('training')`, Bibliothek über neuen `libraryFocus`-Zustand in `App.jsx`, der an `Training` weitergereicht wird.
- Keine neuen Backend-Funktionen. Kein Streaming; Antwort kommt als Ganzes mit Fortschrittsschritten.

## 4. Nicht-Ziele

Spracheingabe, Dateiupload, Modellwahl, Quellenzeile, Gedächtnis-Bereich, Streaming, Antwort-Feedback, Verlauf über Geräte hinweg (bleibt wie umgesetzt), Mannschaftswechsel-Erkennung der Konversation (bleibt ein `teamId`).

## 5. Gestaltung

Benni hat den bisherigen Entwurf A abgelehnt („zu wenig nach großer App“). Der Designer liefert drei unterscheidbare Entwürfe mit benannten Vorbildern; Benni wählt, danach wird gebaut:

- **Entwurf A „Mitte“** nach Claude/ChatGPT: Composer groß in der Mitte, ruhige helle Fläche, Starter-Chips als Liste unter dem Feld, Gespräch in enger Spalte.
- **Entwurf B „Arbeitsfläche“** nach Glean/Copilot: Begrüßung linksbündig, Hinweis- und Starter-Karten als Raster/Stapel, Composer als markante Karte mit Kontext-Chip, Verlauf als feste schmale Leiste.
- **Entwurf C „Kommandozeile“** nach Raycast/Linear: dunkler Kopfbereich mit Composer, Mono-Labels, zweispaltige Vorschlags-Karten, Gespräch als Overlay-Panel.

Farben und Typo aus `src/index.css` (heller Inhalt `#f1f3ee`, Karten `#ffffff`, Aktion `#0f3b26`, Limette `#c6f24e`, dunkle Sidebar `#0b2a1c`, Text `#14251b`, gedämpft `#58685e`, Rand `#d6ded3`, Barlow / Barlow Condensed).

## 6. Prüfung

- Tests: Startseite erscheint nach Login für Trainer als Standardseite und als erster Nav-Eintrag; Spieler sieht „Start“ nicht und landet auf Termine; Training zeigt wieder „Mit KI planen“/„Selbst erstellen“ und keinen Chat; CoachChat übernimmt Routen und Vorschlagskarten unverändert; „Übernehmen“ öffnet den Plan im Training-Tab; Bibliotheks-Link öffnet die Bibliothek mit Suchbegriff; Mannschafts-Chip ändert `teamId` in Chat und Hinweisen; mobile Breite 390 px ohne horizontales Scrollen, alle Knöpfe min-h-11, Fokus sichtbar.
- `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`.
- Sichtprüfung im Browser mit Trainerkonto.
