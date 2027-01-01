# Co-Trainer – Design

Stand: 01.01.2027, Branch `feature/co-trainer` ab `main` (c95f967). Fassung vom 31.12.2026; am 01.01.2027 nach Builder-Check gegen den Ist-Stand korrigiert (seit 31.12. gemergt: Berechtigungen mit `shared/permissions.mjs`/`loadAccess`, Mannschaftskasse, `scripts/seed-testclub.mjs`). Grundlage: Wunsch von Yannik SC vom 29.12.2026 („virtueller Co-Trainer in der App, auf der Startseite wie bei Linear“), Bennis Richtung (Screenshot-Prioritäten: Mannschaftsgedächtnis, persönlicher KI-Co-Trainer, Spieler- und Kaderintelligenz sehr hoch) und Entscheidungen aus der Grill-Runde vom 31.12.2026. Bestand geprüft in `worker/api.mjs`, `worker/exercise-ai.mjs`, `worker/limits.mjs`, `worker/storage.mjs`, `worker/teams.mjs`, `worker/events.mjs`, `worker/scouting.mjs`, `worker/tactics.mjs`, `worker/catalog.mjs`, `worker/permissions.mjs`, `shared/permissions.mjs`, `shared/training-plan.mjs`, `src/App.jsx`, `src/components/Training.jsx`, `src/components/Library.jsx`, `supabase/migrations/`.

## 1. Ziel und Warum

Der Trainer startet die App und hat einen Ansprechpartner, der den Verein kennt: Kader, Termine mit Zusagen, Trainingspläne, Übungen, Taktik. Er kann fragen, planen lassen und Pläne ändern lassen, in normaler Sprache, im Chat. Es soll sich wie ein Co-Trainer anfühlen, nicht wie ein Formular mit Freitextfeld.

Bestehend: `POST /api/plan` erzeugt aus einem Formular (Altersgruppe, Teilnehmerzahl, Minuten, Schwerpunkt, Material, Fläche, Modus) einen Trainingsplan, `POST /api/exercise` eine Einzelübung. Beides sind Einzelaufrufe ohne Werkzeuge und ohne Wissen über Verein und Trainer. Beide rufen OpenAI (`https://api.openai.com/v1/responses`) ohne `tools`; function calling gibt es im Worker bisher nirgends.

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
- Wissen: App-Daten des Vereins automatisch, dazu Angaben des Trainers (Material, Platz, Vorlieben), Vorbelegung aus der gewählten Mannschaft (Kaderzahl aus `team_members` mit Rolle `player`, nicht gelöscht, begrenzt auf 6–24; die Mannschaft trägt kein Alter, Alter kommt aus der letzten Trainingsvorgabe oder als sichtbare Annahme), Rest als sichtbare Annahme, änderbar.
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
- Stufen: 1) Chat mit App-Wissen, Plan, Änderung, Übungsfragen, Hinweise; 2) Websuche; 3) Gedächtnis und Trainer-Angaben. Gebaut wird zuerst Stufe 1.

## 4. Leitplanken (zur Freigabe)

- Rechte: Das Chat-Gate ist `can(access,'library.use')` (wie `/api/plan`, `/api/storage`, `/api/exercises`, `/api/status`; `worker/api.mjs:177`, `worker/exercise-ai.mjs:20`). `owner`, `admin`, `trainer` haben das Recht, `player` nicht (403). Ein eigener Rechteschlüssel wird nicht angelegt. Werkzeuge, die einen eigenen Bereich betreffen, prüfen zusätzlich `can(access,'tactics.write')` (Taktik) bzw. `can(access,'scouting.write')` (Scouting); fehlt das Recht, lässt der Agent das Werkzeug weg und antwortet ohne diese Daten, statt die Nachricht mit 403 abzubrechen.
- Werkzeuge laufen mit dem Nutzer-Token; RLS gilt (eigener Ersteller, Team-Coach der Mannschaft, Workspace-Admin). Zusätzlich gilt: alles bleibt auf `ctx.workspaceId` beschränkt, gelöschte Mitglieder (`deleted=true`) und fremde Vereine fallen heraus.
- Höchstens drei Werkzeugrunden je Nachricht, danach antwortet er mit dem, was er hat.
- Zeitlimit 60 Sekunden je Nachricht (eine Gesamtdeadline im Worker, an die alle Modell- und Werkzeugaufrufe gebunden sind; ein Plan braucht heute rund 25). Wartezeit sichtbar als Fortschritt. Die Reservierung wird sicher binnen 2 Minuten abgeschlossen, sonst gilt sie als `unknown` und belastet das Budget voll.
- Keine Schreibwerkzeuge: er liest nur. Speichern passiert ausschließlich über „Übernehmen“ in der Oberfläche durch bestehende Endpunkte. Das Gedächtnis (Stufe 3) schreibt der Server nach der Antwort selbst, nicht als Werkzeug.
- Kontingent und Budget: eine Reservierung je Nachricht (`requestId` = Nachricht, UUIDv4); alle Werkzeugrunden laufen darunter, eine `finish`-Buchung mit Summen-Tokens und Summenkosten. Die Reservierung ist fest 100000 microUSD (0,10 USD) und ein Puffer, kein Anfragepreis; die Budgetprüfung in `private.ai_gate` rechnet hart mit 100000. Die Budgetgrenze ist der globale Pilotdeckel (5 USD gesamt über alle Vereine), die eigentliche Kostengrenze. Das Monatskontingent wird für die Pilotphase von 30 auf 100 Generierungen je Verein angehoben (Entscheidung Benni 01.01.2027; eigene Migration setzt den Default von `workspace_entitlements.monthly_generations` und bestehende Zeilen unter 100 auf 100). Mit `gpt-6-luna` kostet ein Aufruf höchstens rund 15500 microUSD (100k Eingabe + 11k Ausgabe), vier Aufrufe passen also in die Reservierung; vor jedem weiteren Modellaufruf prüft der Loop die kumulierten Kosten gegen 100000 (`cost + maxCostMicroUsd(...) <= 100000`, Muster `worker/api.mjs:202-204`) und bricht sonst mit einer ehrlichen Antwort ab. Die Funktion `private.ai_gate` wird dafür nicht geändert.
- Rolle `player`: kein Zugriff (403), wie die übrigen Trainerbereiche.

## 5. Ansätze

A (gewählt): Agent im Worker mit festen Werkzeugen auf die vorhandenen Tabellen, Modell aus `env.AI_MODEL` (heute `gpt-6-luna`; die Kostenregel steht in `AI_MODELS` in `worker/limits.mjs`, das Modell ist nicht im Code verdrahtet), Chatverlauf in der Datenbank. Der Agent-Loop entsteht als neues Modul `worker/coach.mjs` mit eigenem Fetch an `/v1/responses` und `tools`; `worker/open-responses.mjs` ist Terminlogik (offene Rückmeldungen) und hat mit der OpenAI-Responses-API nichts zu tun.
B: Einzelanfrage mit vorab geladenem Kontext (Kader, Termine, Pläne komplett in den Prompt). Abgelehnt: Kontext wächst unbegrenzt, kein Nachschlagen, teuer.
C: Client ruft das Modell direkt. Abgelehnt: API-Key gehört nicht ins Frontend, Kontingent und Datenschutz bleiben im Worker.

## 6. Werkzeuge (Stufe 1, alle lesen, immer auf `ctx.workspaceId` und die Rechte des angemeldeten Trainers beschränkt)

- `getClub()` – Verein, Mannschaften, eigene Rolle je Mannschaft (aus `loadAccess`/`can`), Kaderzahl je Mannschaft (`team_members` mit Rolle `player`, nicht gelöscht).
- `getRoster(teamId)` – Kader aus `workspace_roster` (Team-Mitgliedschaft plus Kontodaten), gelöschte Zeilen (`deleted=true`) herausgefiltert; Felder Name, `team_role`, E-Mail (kann `null` sein, E-Mail sehen nur Admin oder Coach der Mannschaft), kein Telefon.
- `listEvents(teamId, from, to)` – Termine im Zeitraum, Art, Spielangaben (`opponent`, `isHome`, `competition`, `matchNumber`), Antworten. Die Zählwerte bildet das Werkzeug selbst aus `responses` und `team_role='player'` (die gespeicherte `summary` zählt auch Coaches mit).
- `getEvent(eventId)` – Termin mit Antworten je Spieler und verknüpfter Aufstellung/Taktik (nur `{id,name}`) und eigenem Plan (nur wenn er dem Trainer gehört oder für seine Mannschaft freigegeben ist).
- `listPlans(teamId, limit)` – Pläne der Mannschaft (Titel, Datum, Schwerpunkt, Bezug zum Termin); `search_training_plans` kennt keinen `teamId`-Filter, der Worker filtert selbst. Sichtbarkeit wie `storageApi`: eigener, Team-Coach, Admin.
- `getPlan(planId)` – Plan mit allen Blöcken und Übungen.
- `searchExercises({query, topic, age, players, duration})` – gemeinsamer Katalog plus Vereinsübungen (`cloudCatalog`), nutzt `selectExercises` aus `worker/catalog.mjs` (erwartet `criteria` mit `age`, `goal`, `notes`, `players`, liefert höchstens 12, phasensortiert); `query`/`topic` werden auf `goal`/`notes` abgebildet, `duration` bleibt ungenutzt.
- `getExercise(id)` – Einzelübung aus `cloudCatalog` (einen Einzel-Endpunkt gibt es nicht).
- `getTactics(teamId)` – Aufstellungen und Taktikbretter der Mannschaft (lesen); Liste aus `/api/tactics/boards|lineups` im Worker auf `teamId` filtern, Inhalt je Eintrag per `?id=` nachladen; zusätzlich `can(access,'tactics.write')`, RLS: Ersteller, Team-Coach, Admin.
- `listScouting({query})` – Scouting-Liste (nur `id, name, birth_year, position, current_club, current_team, status, rating, shared_team_id`), Details (Telefon, E-Mail, Social Media, Notizen) nur per Einzelabruf auf ausdrückliche Frage; zusätzlich `can(access,'scouting.write')`, RLS: Ersteller, Coach der geteilten Mannschaft, Admin.

Stufe 2 ergänzt ein Werkzeug `webSearch(query)` mit Belegliste im Antwortkontext (keine Quellenzeile in der Oberfläche). Stufe 3 ergänzt `getMemories()`; das Gedächtnis schreibt der Server nach der Antwort (kein `saveMemory()`-Werkzeug).

## 7. Datenmodell (Stufe 1, neue Migration)

Muster wie `tactic_boards` (`20261227120000_tactics.sql`): `revoke all on public.<tabelle> from public,anon,authenticated;` vor den Grants, `created_at`/`updated_at`, RLS nur eigene Zeilen, `user_id`/`conversation_id` mit `on delete cascade`. Zeitstempel größer als die höchste vorhandene Migration (`20270101150000_remove_member_guard.sql`) und Eintrag in `scripts/database-schema.mjs`.

- `public.coach_conversations`: `id`, `workspace_id`, `user_id`, `team_id` (nullable, Bezug der Unterhaltung), `title`, `created_at`, `updated_at`.
- `public.coach_messages`: `id`, `conversation_id` (`on delete cascade`), `role` (`user`, `assistant`), `content text`, `proposal jsonb` (null oder Vorschlagsobjekt), `proposal_status` (`open`, `applied`, `discarded`), `input_tokens`, `output_tokens`, `cost_microusd`, `created_at`.
- RLS: „je Person“ heißt hier wörtlich `user_id = auth.uid()` für Lesen, Schreiben und Löschen; keine Leserechte für Admins auf fremde Chats. Der `player`-Ausschluss ist das Worker-Gate (`library.use`), keine RLS-Bedingung.
- Export/Purge: Die jüngsten Fassungen von `private.export_user_data` und `private.purge_account_data` stehen in `20270101141000_team_cash_account.sql` (nicht in `20261227181000` oder `20261227181000_scouting_account.sql`). Die neue Migration übernimmt beide Körper wörtlich, erweitert den Export um die Schlüssel `coachConversations` und `coachMessages` (Stufe 3 `coachMemories`), den Purge um das Löschen dieser Zeilen, und zieht Wrapper und Rechtezeilen mit. Neue Schlüssel zusätzlich in `docs/datenexport.md` nachtragen.

Proposal-Objekt (jsonb):
- `{kind:'plan', plan:{…}}` – neuer Plan im Format des bestehenden Plan-POST.
- `{kind:'planChange', planId, changes:[{blockIndex, field, from, to}]}` – Änderung an einem bestehenden Plan; angewendet über `POST /api/storage` `{action:'save', id, payload, teamId}` mit dem vollständigen, geänderten Record (`storageApi` kennt nur GET und POST, kein PUT; `normalizeRecord` in `shared/training-plan.mjs` prüft Dauer und Gruppensummen, Teamfreigabe braucht `can(access,'plans.share',teamId)`).
- `{kind:'exerciseSuggestions', exerciseIds:[…], note}` – Übungen aus dem Katalog; „Übernehmen“ setzt nur den Status (nichts wird gespeichert), der Link führt in die Bibliothek.

Stufe 3 ergänzt `public.coach_memories` (`id`, `workspace_id`, `user_id`, `kind`, `content`, `source_message_id`, `created_at`).

## 8. API (Worker-Routen, alle hinter `can(access,'library.use')`)

- `POST /api/coach/chat` – Body `{teamId?, conversationId?, message, requestId}`. Antwort `{conversationId, reply, proposal?}`. Intern: Kontext laden (letzte Nachrichten der Unterhaltung, Vereins-/Trainerangaben), Modellaufruf mit Werkzeugen (Responses API, function calling), bis zu drei Werkzeugrunden, dann Endantwort. Eine Nachricht = eine Reservierung: `requestId` (UUIDv4) einmal je Nachricht, Fingerprint über `{conversationId, message, teamId}`; `reserve` vor dem ersten Modellaufruf, `finish` nach der Endantwort mit Summen-Tokens/-Kosten (`usageCost`/`maxCostMicroUsd`) und `result:{conversationId, reply, proposal}`. Ein Replay mit derselben `requestId` liefert `result` unverändert zurück. Die 60-Sekunden-Deadline gilt für Modell- und Werkzeugaufrufe gemeinsam.
- `POST /api/coach/apply` – Body `{messageId, action:'apply'|'discard'}`. „apply“ speichert über die bestehenden Routen/Tabellen (Plan: `POST /api/storage` `{action:'save', …}`; Planänderung: geänderten Record über denselben Weg) und setzt `proposal_status='applied'`, „discard“ nur den Status. Die Rechte des bestehenden Endpunkts gelten dabei voll (keine Umgehung).
- `GET /api/coach/conversations?teamId=` – Liste der eigenen Unterhaltungen.
- `GET /api/coach/messages?conversationId=` – Verlauf.
- `DELETE /api/coach/conversations?id=` – eigene Unterhaltung löschen.
- `GET /api/coach/suggestions?teamId=` – feste Regeln ohne KI: (1) nächster Termin ohne Trainingsplan, (2) letzter Schwerpunkt plus drei passende Übungen aus dem Katalog als Link in die Bibliothek. Antwort ohne Modellaufruf und ohne Kontingent.

## 9. Oberfläche

- Ist-Zustand: `Training.jsx` zeigt nach Anmeldung die Zwei-Karten-Auswahl „Wie möchtest du planen?“ (KI planen / Manuell); das Formular erscheint erst nach der Wahl (`startMode`) und wird aus Terminen über `openPlanId` geöffnet. `Training` ist Standardseite nur für Nicht-Spieler (`src/App.jsx`), Spieler starten auf Termine.
- Neu: oben ein Chatbereich im Stil moderner Assistenten (großes Eingabefeld, Verlauf darunter). Die bisherigen Wege bleiben darüber erreichbar: „Genauer planen“ öffnet das bestehende KI-Formular (`setStartMode('ai')` plus Formular), „Manuell“ die manuelle Auswahl; der Inhalt des Formulars bleibt unverändert. Die zwei proaktiven Hinweise erscheinen unter dem Chat als Zeilen mit Knopf.
- Antworten mit Vorschlag zeigen den Vorschlag als Karte mit zwei Knöpfen „Übernehmen“ und „Verwerfen“; bei Planänderungen mit alter und neuer Stelle (`from`/`to`), bei Übungsvorschlägen Titel, Dauer, Schwerpunkt und Link in die Bibliothek. Die Bibliothek ist heute ein lokaler Tab ohne URL-Zustand; der Link braucht einen neuen Zustand in `App.jsx` (Tab wechseln plus Suchbegriff/Übungsdialog).
- Wartezeit: Fortschritt („schaut in den Kader …“) statt leerer Fläche. Mobil 44-px-Ziele, wie im Bestand.
- Die genaue Gestaltung liefert das Designer-Profil mit zwei Entwürfen zur Wahl (Ablauf `webapp-projekt`).

## 10. Datenschutz und Datenminimierung

- Personennamen aus Kader und Scouting dürfen an OpenAI gehen (Benni). Voraussetzung im Betrieb: Auftragsverarbeitungsvertrag mit OpenAI und Hinweis in der Datenschutzerklärung; das Dokument nennt den Punkt, entschieden wird er außerhalb des Codes.
- Werkzeuge laufen mit dem Nutzer-Token (RLS) und geben nur die Felder, die zur Frage passen; E-Mail im Kader nur, wenn sie das Recht liefert (sonst `null`); Telefon und Social Media aus dem Scouting nicht standardmäßig, nur auf ausdrückliche Frage.
- Chatverlauf und Gedächtnis sind personenbezogen und gehören in Export und Löschung.

## 11. Nicht-Ziele

- Proaktive KI-Hinweise, KI-generierte Zusammenfassungen.
- Schreibende Werkzeuge, Änderungen ohne Bestätigung.
- Planänderung direkt im geöffneten Plan (nur über Startseite).
- Websuche und Gedächtnis in Stufe 1.
- Rollen für Spieler, eigene Assistenten-Persona („Trainer-DNA“ ist Stufe 3+).
- Sprachsteuerung, Spielanalyse (eigene Themen aus der Prioritätenliste).

## 12. Prüfung

- Tests: Agent-Loop mit gestubbtem Modell (Werkzeugaufruf, Endantwort, Abbruch nach drei Runden, Deadline, kumulierte Kostengrenze vor dem Folgeaufruf), Rechte (`player` 403, fehlende `tactics.write`/`scouting.write` blendet Werkzeug aus), Kontingent (eine Nachricht = eine Reservierung, `reserve`/`finish`, Replay), Apply/Discard, Regeln der Hinweise, Verlauf speichern/löschen, Export und Purge. Muster: `tests/limits.test.mjs`, `tests/exercise-ai.test.mjs`, `tests/api.test.mjs`, `tests/api-timeout.test.mjs`, `tests/permissions.test.mjs`, SQL `tests/ai-limits.sql`, `tests/permissions.sql`.
- `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`.
- Sichtprüfung: Startseite mit Chat, Formular über „Genauer planen“ erreichbar, Vorschlag übernehmen/verwerfen, Hinweise korrekt, mobil 360 px.
- Kostenmessung nach dem ersten Live-Lauf aus `private.ai_requests` (echte Tokens je Nachricht), Reservierung danach nachziehen.

## 13. Offene Punkte

- Monatskontingent für die Pilotphase auf 100 Generierungen je Verein angehoben (Benni, 01.01.2027); ein Chat verbraucht davon mehr als das Formular. Nach dem ersten Messlauf bewerten, ob der Wert bleibt; der globale Pilotdeckel (5 USD) bleibt die eigentliche Kostengrenze.
- AVV/OpenAI-Hinweis (siehe 10) liegt bei Benni.
- Formulierung der Trainer-Angaben (Stufe 3): freies Feld oder feste Felder (Material, Platz, Trainingszeiten, Vorlieben).
