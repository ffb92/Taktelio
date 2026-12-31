# Co-Trainer – Design

Stand: 31.12.2026, Branch `feature/feedback-2026-12` (ab `origin/main`). Grundlage: Wunsch von Yannik SC vom 29.12.2026 („virtueller Co-Trainer in der App, auf der Startseite wie bei Linear“), Bennis Richtung (Screenshot-Prioritäten: Mannschaftsgedächtnis, persönlicher KI-Co-Trainer, Spieler- und Kaderintelligenz sehr hoch) und Entscheidungen aus der Grill-Runde vom 31.12.2026. Bestand geprüft in `worker/api.mjs`, `worker/exercise-ai.mjs`, `worker/limits.mjs`, `worker/open-responses.mjs`, `worker/teams.mjs`, `worker/events.mjs`, `worker/scouting.mjs`, `worker/tactics.mjs`, `src/App.jsx`, `src/components/Training.jsx`, `references/ki-kosten.md`.

## 1. Ziel und Warum

Der Trainer startet die App und hat einen Ansprechpartner, der den Verein kennt: Kader, Termine mit Zusagen, Trainingspläne, Übungen, Taktik. Er kann fragen, planen lassen und Pläne ändern lassen, in normaler Sprache, im Chat. Es soll sich wie ein Co-Trainer anfühlen, nicht wie ein Formular mit Freitextfeld.

Bestehend: `POST /api/plan` erzeugt aus einem Formular (Altersgruppe, Teilnehmerzahl, Minuten, Schwerpunkt, Material, Fläche, Modus) einen Trainingsplan, `POST /api/exercise` eine Einzelübung. Beides sind Einzelaufrufe ohne Werkzeuge und ohne Wissen über Verein und Trainer.

## 2. Marktvergleich

Recherchiert am 31.12.2026.

| Anbieter | Was es gibt |
|---|---|
| CoachPlus (SPM Sportplatz Media, SpielerPlus-Ökosystem) | „KI-Co-Trainer“ als Assistent: beantwortet Fragen zu Training, Fitness und Ernährung, empfiehlt Übungen, unterstützt bei individuellen Herausforderungen; über 3.000 Übungen mit Skizzen; direkt mit SpielerPlus verbunden. Launch Q4 2026 |
| Coach OS (App Store „Ai Co-Trainer Fußballtraining“) | KI plant Einheiten aus 850+ Übungen, versteht Teamkontext (Alter, Stärke, Platzbedingungen), verwaltet Zu-/Absagen, Bewertungen je Spieler |
| SpielerPlus | Aufstellung und Zu-/Absagen am Termin; Teamkasse mit Beiträgen (siehe Mannschaftskassen-Papier) |

Quellen:
- https://cms.coachplus.sport
- https://esb-online.com/news/artikel/spm-sportplatz-media-launcht-coachplus-ki-trainingsplanung-fuer-amateur-und-breitensport
- https://spm.sport/en
- https://apps.apple.com/at/app/ai-co-trainer-fu%C3%9Fballtraining/id6754270806

Übernommen:
- Assistent als Unterhaltung mit Rückfragen, nicht als Formular.
- Teamkontext im Zugriff (Kader, Termine, Zusagen, Pläne, Übungen).
- Übungsvorschläge aus dem eigenen Katalog, nicht aus fremden Texten.

Nicht übernommen:
- Fremde Übungsdatenbanken, Fitness- und Ernährungsberatung.
- Spielerbewertungen und Belastungsstatistik (eigenes Thema, Später).
- Direkte Automatik ohne Bestätigung; Taktelio zeigt Vorschläge, der Trainer übernimmt.

## 3. Entscheidungen (Benni, 31.12.2026)

- Ort: Startseite. Ein Chat als Einstieg. Das bisherige Planungsformular bleibt als zweiter Weg erreichbar („Genauer planen“).
- Der Co-Trainer ist ein Agent mit Werkzeugen, kein reines Textfeld: er schlägt selbst nach, was er für eine Antwort braucht.
- Wissen: App-Daten des Vereins automatisch, dazu Angaben des Trainers (Material, Platz, Vorlieben), Vorbelegung aus der gewählten Mannschaft (Alter, Kaderzahl), Rest als sichtbare Annahme, änderbar.
- Er beantwortet Planwünsche, Übungsfragen und Änderungen an bestehenden Plänen.
- Er erkennt automatisch, ob ein Plan oder eine Frage gemeint ist; bei Unklarheit Plan.
- Ergebnisse sind Vorschläge: übernehmen oder verwerfen, nichts wird ungefragt gespeichert.
- Planänderung: nur auf der Startseite mit Bezug auf einen bestehenden Plan; erlaubt sind Übung austauschen, leichter/schwerer, Text anpassen. Dauer und Zeiten, komplett neue Einheit: nicht.
- Übungsfrage: 3 bis 5 Übungen aus dem Katalog mit je einem Satz und Link in die Bibliothek.
- Antwort ohne Quellenzeile. Websuche (Stufe 2) mit Quellenangabe intern, keine Fremdtexte übernehmen.
- Proaktive Hinweise auf der Startseite, aus festen Regeln ohne KI: nächster Termin ohne Trainingsplan, neue Übungsideen passend zum letzten Schwerpunkt.
- Chatverlauf über Sitzungen hinweg gespeichert, pro Person und Verein, einsehbar und löschbar, in Datenexport und Kontolöschung.
- Gedächtnis: automatisch aus Gesprächen abgeleitet, Trainer sieht alles und kann löschen oder berichtigen.
- Jede Nachricht zählt als eine Generierung im Kontingent, auch wenn intern mehrere Modellaufrufe nötig sind.
- Zuordnung: Personendaten (Namen aus Kader, Scouting) dürfen wie beim Trainer selbst an das KI-Modell gehen.
- Stufen: 1) Chat mit App-Wissen, Plan, Änderung, Übungsfragen, Hinweise; 2) Websuche; 3) Gedächtnis und Trainer-Angaben.

## 4. Leitplanken (Vorschlag, im Papier zur Freigabe)

- Höchstens drei Werkzeugrunden je Nachricht, danach antwortet er mit dem, was er hat.
- Zeitlimit 60 Sekunden je Nachricht (ein Plan braucht heute rund 25). Wartezeit sichtbar als Fortschritt.
- Keine Schreibwerkzeuge: er liest nur. Speichern passiert ausschließlich über „Übernehmen“ in der Oberfläche durch bestehende Endpunkte.
- Rolle `player`: kein Zugriff (403), wie die übrigen Trainerbereiche.

## 5. Ansätze

A (gewählt): Agent im Worker mit festen Werkzeugen auf die vorhandenen Tabellen, Modell `gpt-6-luna` (wie heute in `worker/api.mjs`), Chatverlauf in der Datenbank.
B: Einzelanfrage mit vorab geladenem Kontext (Kader, Termine, Pläne komplett in den Prompt). Abgelehnt: Kontext wächst unbegrenzt, kein Nachschlagen, teuer.
C: Client ruft das Modell direkt. Abgelehnt: API-Key gehört nicht ins Frontend, Kontingent und Datenschutz bleiben im Worker.

## 6. Werkzeuge (Stufe 1, alle lesen, immer auf `ctx.workspaceId` und die Rechte des angemeldeten Trainers beschränkt)

- `getClub()` – Verein, Mannschaften, eigene Rolle je Mannschaft.
- `getRoster(teamId)` – Kader der Mannschaft (Name, team_role, E-Mail), ohne gelöschte.
- `listEvents(teamId, from, to)` – Termine im Zeitraum, Art, Spielangaben (`opponent`, `isHome`, `competition`, `matchNumber`), Zählwerte der Antworten.
- `getEvent(eventId)` – Termin mit Antworten je Spieler und verknüpfter Aufstellung/Taktik.
- `listPlans(teamId, limit)` – Pläne der Mannschaft (Titel, Datum, Schwerpunkt, Bezug zum Termin).
- `getPlan(planId)` – Plan mit allen Blöcken und Übungen.
- `searchExercises({query, topic, age, players, duration})` – gemeinsamer Katalog plus Vereinsübungen, nutzt `selectExercises` bzw. die Katalogsuche.
- `getExercise(id)` – Einzelübung.
- `getTactics(teamId)` – Aufstellungen und Taktikbretter der Mannschaft (lesen).
- `listScouting({query})` – Scouting-Einträge, die der Trainer sehen darf (eigene und für seine Mannschaften geteilte). Personendaten nur, soweit zur Frage nötig; Telefon und Social Media nur auf ausdrückliche Frage.

Stufe 2 ergänzt ein Werkzeug `webSearch(query)` mit Belegliste im Antwortkontext (keine Quellenzeile in der Oberfläche). Stufe 3 ergänzt `getMemories()` und `saveMemory()` (siehe 8).

## 7. Datenmodell (Stufe 1, neue Migration)

Muster wie `training_plans`/`tactics` (RLS, `revoke all` vor den Grants, `created_by` mit `on delete cascade`).

- `public.coach_conversations`: `id`, `workspace_id`, `user_id`, `team_id` (nullable, Bezug der Unterhaltung), `title`, `created_at`, `updated_at`.
- `public.coach_messages`: `id`, `conversation_id` (`on delete cascade`), `role` (`user`, `assistant`), `content text`, `proposal jsonb` (null oder Vorschlagsobjekt), `proposal_status` (`open`, `applied`, `discarded`), `input_tokens`, `output_tokens`, `cost_microusd`, `created_at`.
- RLS: je Person (nur `user_id = auth.uid()`), Trainer/Admin des Vereins, Rolle `player` ohne Zugriff. `purge_account_data` und `export_user_data` in derselben Folgemigration erweitern (jüngste Fassung aus dem Migrationsordner kopieren, nicht die älteste).

Proposal-Objekt (jsonb):
- `{kind:'plan', plan:{…}}` – neuer Plan im Format des bestehenden Plan-POST.
- `{kind:'planChange', planId, changes:[{blockIndex, field, from, to}]}` – Änderung an einem bestehenden Plan, angewendet über den bestehenden PUT-Vertrag.
- `{kind:'exerciseSuggestions', exerciseIds:[…], note}` – Übungen aus dem Katalog, Link in die Bibliothek.

Stufe 3 ergänzt `public.coach_memories` (`id`, `workspace_id`, `user_id`, `kind`, `content`, `source_message_id`, `created_at`).

## 8. API (Worker-Routen, alle nur Trainer/Admin)

- `POST /api/coach/chat` – Body `{teamId?, conversationId?, message}`. Antwort `{conversationId, reply, proposal?}`. Intern: Kontext laden (letzte Nachrichten der Unterhaltung, Vereins-/Trainerangaben), Modellaufruf mit Werkzeugen (Responses API, function calling), bis zu drei Werkzeugrunden, dann Endantwort. Ein erfolgreicher Aufruf = eine Generierung im Kontingent (`limitGate`, `ai_requests`). Reservierung und Budgetgrenze an die Werkzeugrunden anpassen (heute 0,10 USD je Anfrage; mit drei Runden und Plan kann das knapp sein, in `worker/limits.mjs` nachrechnen, Werte je Modell).
- `POST /api/coach/apply` – Body `{messageId, action:'apply'|'discard'}`. „apply“ speichert über die bestehenden Plan-Routen/Tabellen und setzt `proposal_status='applied'`, „discard“ nur den Status.
- `GET /api/coach/conversations?teamId=` – Liste der eigenen Unterhaltungen.
- `GET /api/coach/messages?conversationId=` – Verlauf.
- `DELETE /api/coach/conversations?id=` – eigene Unterhaltung löschen.
- `GET /api/coach/suggestions?teamId=` – feste Regeln ohne KI: (1) nächster Termin ohne Trainingsplan, (2) letzter Schwerpunkt plus drei passende Übungen aus dem Katalog als Link in die Bibliothek. Antwort ohne Modellaufruf und ohne Kontingent.

## 9. Oberfläche

- Startseite (`Training.jsx`, Standardseite nach Anmeldung): oben ein Chatbereich im Stil moderner Assistenten (großes Eingabefeld, Verlauf darunter). Die zwei proaktiven Hinweise erscheinen darunter als Zeilen mit Knopf. Das bisherige Formular bleibt erreichbar über „Genauer planen“ (Klappbereich oder Dialog), Inhalt unverändert.
- Antworten mit Vorschlag zeigen den Vorschlag als Karte mit zwei Knöpfen „Übernehmen“ und „Verwerfen“; bei Planänderungen mit alter und neuer Stelle (`from`/`to`), bei Übungsvorschlägen Titel, Dauer, Schwerpunkt und Link in die Bibliothek.
- Wartezeit: Fortschritt („schaut in den Kader …“) statt leerer Fläche. Mobil 44-px-Ziele, wie im Bestand.
- Die genaue Gestaltung liefert das Designer-Profil mit zwei Entwürfen zur Wahl (Ablauf `webapp-projekt`).

## 10. Datenschutz und Datenminimierung

- Personennamen aus Kader und Scouting dürfen an OpenAI gehen (Benni). Voraussetzung im Betrieb: Auftragsverarbeitungsvertrag mit OpenAI und Hinweis in der Datenschutzerklärung; das Dokument nennt den Punkt, entschieden wird er außerhalb des Codes.
- Werkzeuge geben nur die Felder, die zur Frage passen; Telefon und Social Media aus dem Scouting nicht standardmäßig.
- Chatverlauf und Gedächtnis sind personenbezogen und gehören in Export und Löschung.

## 11. Nicht-Ziele

- Proaktive KI-Hinweise, KI-generierte Zusammenfassungen.
- Schreibende Werkzeuge, Änderungen ohne Bestätigung.
- Planänderung direkt im geöffneten Plan (nur über Startseite).
- Websuche und Gedächtnis in Stufe 1.
- Rollen für Spieler, eigene Assistenten-Persona („Trainer-DNA“ ist Stufe 3+).
- Sprachsteuerung, Spielanalyse (eigene Themen aus der Prioritätenliste).

## 12. Prüfung

- Tests: Agent-Loop mit gestubbtem Modell (Werkzeugaufruf, Endantwort, Abbruch nach drei Runden), Rechte (player 403), Kontingent (eine Nachricht = eine Generierung), Apply/Discard, Regeln der Hinweise, Verlauf speichern/löschen, Export und Purge.
- `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`.
- Sichtprüfung: Startseite mit Chat, Formular über „Genauer planen“ erreichbar, Vorschlag übernehmen/verwerfen, Hinweise korrekt, mobil 360 px.
- Kostenmessung nach dem ersten Live-Lauf aus `private.ai_requests` (echte Tokens je Nachricht), Reservierung danach nachziehen.

## 13. Offene Punkte

- Kontingentgrenze 30 Generierungen pro Verein und Monat gilt unverändert; ein Chat verbraucht davon mehr als das Formular. Nach dem ersten Messlauf bewerten, ob die Grenze für die Pilotphase bleibt.
- AVV/OpenAI-Hinweis (siehe 10) liegt bei Benni.
- Formulierung der Trainer-Angaben (Stufe 3): freies Feld oder feste Felder (Material, Platz, Trainingszeiten, Vorlieben).
