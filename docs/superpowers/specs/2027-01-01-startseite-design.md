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
  - Entscheidung: `onOpenPlan`/`onOpenLibrary`/`onExplainPlan` laufen über `App.jsx`: `openPlanId` + `setPage('training')` für Pläne, ein `intent`-Objekt `{kind:'library', focus}` bzw. `{kind:'form', mode:'ai'}` für Bibliothek und Formular, das `Training` per Prop erhält und abarbeitet. `Start.jsx` lädt Mannschaften (`/api/teams`, nutzbar: `myRole === 'coach'` oder Rolle `owner`/`admin`) und den Übungskatalog (`/api/exercises`) selbst.
- Keine neuen Backend-Funktionen. Kein Streaming; Antwort kommt als Ganzes mit Fortschrittsschritten.

## 4. Nicht-Ziele

Spracheingabe, Dateiupload, Modellwahl, Quellenzeile, Gedächtnis-Bereich, Streaming, Antwort-Feedback, Verlauf über Geräte hinweg (bleibt wie umgesetzt), Mannschaftswechsel-Erkennung der Konversation (bleibt ein `teamId`).

## 5. Gestaltung (gewählt: Entwurf D „Dunkle Mitte“)

Benni hat nach drei Entwürfen (A „Mitte“, B „Arbeitsfläche“, C „Kommandozeile“) und einem kombinerten Entwurf **D „Dunkle Mitte“** freigegeben: A-Aufbau (Mitte, großer Composer, 46-rem-Spalte) auf dunklem Platzgrün wie in C. Verbindlich sind `docs/03-design/start-mock-d.html` und `docs/03-design/start-d-notizen.md` (Farben, Kontraste, Maße, Zustände).

- Grundfläche der Startseite dunkelgrün (`#0b2a1c` → `#08261a`, feines Platzlinien-Raster 44 px, `rgba(255,255,255,.045)`), Text `#eff4ec`, gedämpft `rgba(239,244,236,.72)`, Limette `#c6f24e` (Tokens `--brand-lime`) für Aktives, Links, Fokus, Mono-Labels, Senden, Nutzerblase und „Übernehmen“. Karten `#143b29` bzw. `rgba(255,255,255,.05)`, dekorative Kanten `rgba(255,255,255,.10)`, bedienbare Kanten `rgba(239,244,236,.40)`.
- Kopfzeile der Startseite dunkel (Marke invertiert, Vereinsname gedämpft, Titel weiß, 2-px-Limette-Balken), Sidebar und untere Leiste wie im Bestand dunkel (Token `bg-sidebar`), untere Leiste mit sechs Punkten (`grid-cols-6`). Training-Tab und übrige Seiten bleiben hell.
- Leerzustand: dunkler Composer mittig mit Mannschafts-Chip (NativeSelect, bei einer Mannschaft nur Anzeige), darunter vier Starter-Zeilen (`Plan für das Training am Dienstag`, `Wer hat für Donnerstag zugesagt?`, `Übungsideen für Passspiel`, `Letzte Einheit leichter machen`); Klick auf einen Starter übernimmt den Text ins Eingabefeld und fokussiert es, sendet nicht. Zwei Hinweis-Karten (`TERMIN`, `SCHWERPUNKT`) mit Aktion und Verwerfen (Verwerfen blendet die Karte für die Sitzung aus; „Plan erstellen“ öffnet das Trainingsformular, „Übungsideen ansehen“ die Bibliothek mit Suchbegriff).
- Gespräch: zentrierte Spalte 46 rem, Nutzerblase Limette mit dunklem Text (`#0b2a1c`), Assistentenantwort Text auf Dunkel, Vorschlagskarten dunkel mit Limetten-„Übernehmen“ und Ghost-„Verwerfen“, Planänderung alt → neu, Übungsvorschlag mit Bibliotheks-Link, nach jeder Antwort 2–3 Folge-Chips (Klick sendet die Frage als neue Nachricht), Composer unten fixiert (`sticky bottom-0`) in derselben dunklen Optik.
- Verlauf: Desktop als Leiste rechts (320 px) neben der Spalte, mobil als Blatt von unten mit Rückfrage in der Zeile (rotes „Löschen“ / „Abbrechen“, kein `confirm`-Dialog); „Neue Unterhaltung“ oben.
- Wartezustand: Karte mit Mono-Schritten (Fortschrittstexte) und Hinweis „Nach spätestens 60 Sekunden …“.
- Auf der Startseite gibt es keine Knöpfe „Genauer planen“/„Manuell“ mehr; diese Wege stehen im Training-Tab (dort die zwei Karten „Mit KI planen“/„Selbst erstellen“). „Übernehmen“ eines Plans öffnet die gespeicherte Einheit im Training-Tab (über `openPlanId`), Bibliotheks-Links öffnen den Übungen-Tab mit Fokus.
- Fokusringe: 3 px Limette mit 2 px Offset auf dunklen Flächen, Bestand auf hellen. Touch-Ziele ≥ 44 × 44 px, Senden 48 × 48 px.

## 6. Prüfung

- Tests: Startseite erscheint nach Login für Trainer als Standardseite und als erster Nav-Eintrag; Spieler sieht „Start“ nicht und landet auf Termine; Training zeigt wieder „Mit KI planen“/„Selbst erstellen“ und keinen Chat; CoachChat übernimmt Routen und Vorschlagskarten unverändert; „Übernehmen“ öffnet den Plan im Training-Tab; Bibliotheks-Link öffnet die Bibliothek mit Suchbegriff; Mannschafts-Chip ändert `teamId` in Chat und Hinweisen; mobile Breite 390 px ohne horizontales Scrollen, alle Knöpfe min-h-11, Fokus sichtbar.
- `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`.
- Sichtprüfung im Browser mit Trainerkonto.
