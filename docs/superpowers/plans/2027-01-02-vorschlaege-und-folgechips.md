# Startseite: Datenbasierte Vorschläge und Folge-Chips — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Die Vorschläge auf der Startseite und die Folge-Chips unter Antworten kommen aus echten Daten bzw. der Modellantwort; der wirkungslose „Übernehmen“-Knopf am Übungsvorschlag entfällt.

**Architecture:** `shared/coach.mjs` bekommt `normalizeCoachFollowUps` und `coachStarters`; `parseCoachAnswer` liefert `followUps`. `worker/coach-agent.mjs` reicht `followUps` durch, `worker/coach.mjs` ergänzt den Prompt, gibt `followUps` in der Chat-Antwort mit und liefert `starters` in `/api/coach/suggestions`. `src/components/CoachChat.jsx` rendert Vorschläge aus `starters`, Chips aus `followUps` der Antwort und zeigt bei `exerciseSuggestions` keinen Übernehmen-Knopf.

**Tech Stack:** Cloudflare Worker (ESM), React/Vite, Tailwind v4, `node --import tsx --test`.

**Spec:** `docs/superpowers/specs/2027-01-02-vorschlaege-und-folgechips-design.md` (bindend).

## Global Constraints

- Branch `feature/vorschlaege`, Worktree `/opt/data/workspace/Taktelio-vorschlaege`. Keine neuen npm-Pakete, keine Migration, keine Änderung an Reservierung/Kontingent/apply für `plan` und `planChange`.
- Texte deutsch, knapp; keine Emojis. `label`/`detail` ≤ 80 Zeichen, `prompt` ≤ 300 Zeichen; Kürzen mit `…` als letztem Zeichen (`s.slice(0, n-1)+'…'`).
- Wochentag, Datum, Uhrzeit in `Europe/Berlin`: `Intl.DateTimeFormat('de-DE', {weekday:'long', day:'numeric', month:'long', hour:'2-digit', minute:'2-digit', hour12:false, timeZone:'Europe/Berlin'})` → Teile über `formatToParts` (`weekday`, `day`, `month`, `hour`, `minute`); Datum `{day}. {month}`, Uhrzeit `{hour}:{minute}`. Keine festen Wochentage im Code.
- Vorschlags-IDs fest: `next-plan`, `attendance`, `ideas`, `lighter`, `overview`, in genau dieser Reihenfolge, höchstens 4 Einträge.
- `followUps`: Array von Strings, getrimmt, leer verworfen, > 80 Zeichen verworfen, dedupliziert, höchstens 3; alles andere → `[]`.
- CoachChat: Vorschlags-Klick füllt nur das Eingabefeld und fokussiert es (kein Senden); Chip-Klick sendet genau eine Nachricht (`busy` sperrt), getippter Entwurf bleibt stehen; kein `window.confirm`.
- API-Verträge: `/api/coach/chat` Antwort zusätzlich `followUps: string[]`; `/api/coach/suggestions` Antwort zusätzlich `starters: [{id,label,detail,prompt}]`; alles andere unverändert.
- Commits nur mit den genannten Pfaden: `git add -- <pfade> && git commit -m "…" -- <pfade>`, nie `git add -A`; `node_modules`-Symlink unberührt.
- Prüfbefehle: gezielt `node --import tsx --test tests/<datei>.test.mjs`; vor Abschluss `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`.

## Review Focus

1. Keine erfundenen Tage/Termine: `starters` nennen nur Wochentage aus vorhandenen Terminen; ohne Termine/Pläne bleibt nur `overview`; Teamfilter der Route wirkt auch auf `starters`; Fehlerfall (leere Liste) blendet den Abschnitt „VORSCHLÄGE“ aus, statt feste Texte zu zeigen.
2. `followUps` sind streng normalisiert (Länge, Anzahl, Dedup, Typ) und können die Antwort nicht sprengen; Replay liefert dieselben `followUps`; gespeicherte Unterhaltung zeigt keine Chips.
3. `exerciseSuggestions`: kein „Übernehmen“ mehr in der Oberfläche, kein `POST /api/coach/apply` aus dieser Karte; „Verwerfen“ und Bibliothekslinks funktionieren weiter; `plan`/`planChange` behalten Übernehmen/Verwerfen unverändert.
4. Genau eine Nachricht je Chip-Klick, Enter/Formular unverändert, Entwurf bleibt, Fehlerpfad unverändert.

---

### Task 1: Backend — `followUps` und `starters`

**Files:**
- Modify: `shared/coach.mjs`
- Modify: `worker/coach-agent.mjs`
- Modify: `worker/coach.mjs`
- Modify: `tests/coach-rules.test.mjs`, `tests/coach-agent.test.mjs`, `tests/coach-chat.test.mjs`

**Interfaces:**
- Consumes: bestehendes `coachSuggestions({events, plans, exercises, now})`, `parseCoachAnswer(text)`, `runCoachAgent({...})` (Antwort `{ok:true,reply,proposal,usage}`), `suggestionsRoute`, `chatRoute`/`finish`.
- Produces: `export function normalizeCoachFollowUps(value): string[]`; `parseCoachAnswer(text)` → `{reply, proposal, followUps}`; `export function coachStarters({events, plans}): {id,label,detail,prompt}[]`; `runCoachAgent` ok-Antwort mit `followUps`; `POST /api/coach/chat` mit `followUps` in Antwort und `ai_requests.result`; `GET /api/coach/suggestions` → `{hints, starters}`.

- [ ] **Step 1: Tests in `tests/coach-rules.test.mjs` ergänzen**

- `parseCoachAnswer('{"reply":"Ok","proposal":null,"followUps":[" Wer hat zugesagt? ","",123,"x".repeat(81),"Wer hat zugesagt?"]}')` → `followUps` `["Wer hat zugesagt?"]`; vier gültige Einträge → nur die ersten drei; `followUps` fehlt/kein Array → `[]`; reiner Text → `followUps: []`; bestehende Fälle (`reply`, `proposal`) unverändert. `normalizeCoachFollowUps` direkt mit Nicht-Array, Leerstrings, 81-Zeichen-String, Duplikaten.
- `coachStarters({events:[{id:'e1',title:'Training U13',startsAt:'2027-01-05T16:30:00Z',teamName:'U13',trainingPlanId:null}], plans:[{id:'p1',goal:'Passspiel unter Druck',updatedAt:'2027-01-01T10:00:00Z'}]})`: vier Einträge in Reihenfolge `next-plan, attendance, ideas, lighter`; `next-plan.label` = `Plan für Training U13 am Dienstag`, `detail` enthält `Dienstag, 5. Januar · 17:30 · U13`, `prompt` enthält `Dienstag, 5. Januar, 17:30 (U13)`; `attendance.label` = `Wer hat für Dienstag zugesagt?`; `ideas.label` = `Übungsideen für Passspiel unter Druck`; `lighter.detail` = `Passspiel unter Druck anpassen`.
- `coachStarters({events:[], plans:[{id:'p1',goal:'',updatedAt:'…'}]})` → `lighter` ohne Zielbezug (`detail` = `Letzte Einheit anpassen`) + `overview` (2 Einträge, keine Wochentage).
- `coachStarters({events:[], plans:[]})` → nur `overview`.
- `coachStarters({events:[{…title:'',…}], plans:[]})` → `next-plan.label` = `Plan für Training am Dienstag`, `attendance.detail` enthält `„Training“`; kein Eintrag mit `Donnerstag`, wenn der Termin ein Dienstag ist.
- Kürzung: Titel mit 100 Zeichen → `label` endet auf `…` und ist 80 Zeichen lang; `prompt` ≤ 300.

- [ ] **Step 2: Tests in `tests/coach-agent.test.mjs` ergänzen**

Fake-Modellantwort `{"reply":"Fertig.","proposal":null,"followUps":["Wer hat für Dienstag zugesagt?"]}` → `runCoachAgent` liefert `ok:true`, `followUps:['Wer hat für Dienstag zugesagt?']`; Antwort mit `followUps:"x"` → `followUps: []`; `too_large`- und Leer-Antwort-Pfade liefern `followUps: []`.

- [ ] **Step 3: Tests in `tests/coach-chat.test.mjs` ergänzen**

- Chat: Modellantwort mit `followUps` → `POST /api/coach/chat` antwortet `followUps: ['…']`; derselbe `requestId` (Replay) liefert dieselben `followUps`; `ai_requests`-Stub enthält `result.followUps`.
- Suggestions: Stub-Termin (`starts_at` in der Zukunft, z. B. `2027-01-05T16:30:00Z`) und Plan mit Ziel → Antwort enthält `starters` mit `next-plan` (Label mit `Dienstag`) und `attendance`; mit `?teamId=` der anderen Mannschaft → keine starters zu einem Termin der ersten Mannschaft (Teamfilter greift), nur `overview` oder leerer-Daten-Fall; ohne Termine/Pläne → nur `overview`.
- Bestehende Suggestions-Assertions auf `hints` bleiben grün (Antwort hat jetzt zusätzlich `starters`).

- [ ] **Step 4: Tests rot laufen lassen**

Run: `node --import tsx --test tests/coach-rules.test.mjs tests/coach-agent.test.mjs tests/coach-chat.test.mjs` — Expected: FAIL (`normalizeCoachFollowUps`/`coachStarters` fehlen, `followUps`/`starters` fehlen).

- [ ] **Step 5: `shared/coach.mjs` umsetzen**

- `export function normalizeCoachFollowUps(value)`: kein Array → `[]`; sonst je Eintrag nur Strings, `.trim()`, leer oder > 80 Zeichen verwerfen, Duplikate (nach trim) verwerfen, max. 3 zurückgeben (Reihenfolge erhalten).
- `parseCoachAnswer`: JSON-Kandidat mit `typeof parsed.reply==='string'` → `{reply:parsed.reply.trim(), proposal:normalizeCoachProposal(parsed.proposal), followUps:normalizeCoachFollowUps(parsed.followUps)}`; alle Rückgabewege (leer, reiner Text) mit `followUps: []`.
- `export function coachStarters({events,plans}={})`: Regeln und Texte aus Spec §1 (Global Constraints: Reihenfolge, Kürzung, Berlin-Zeit, Teamname optional, Fallback `overview` bei < 2 Einträgen, `slice(0,4)`). Hilfsfunktion `berlinParts(iso)` intern mit `formatToParts`, ungültiges Datum → Termin überspringen. Plan mit nicht leerem `goal` = erster Plan in `plans` mit nicht leerem String-`goal`.

- [ ] **Step 6: `worker/coach-agent.mjs` umsetzen**

- Zeile 120–122: `const parsed=parseCoachAnswer(text); if(!parsed.reply)return {ok:true,reply:EMPTY_REPLY,proposal:null,followUps:[],usage}; return {ok:true,reply:parsed.reply,proposal:parsed.proposal,followUps:parsed.followUps??[],usage};`
- `too_large`-Pfad (Zeile 71): `followUps:[]` ergänzen. `timedOut`/`upstream` unverändert.

- [ ] **Step 7: `worker/coach.mjs` umsetzen**

- Import aus `../shared/coach.mjs`: `coachStarters` ergänzen.
- `coachInstructions`: Form-Zeile auf `{"reply":"…","proposal":null,"followUps":[]}` ändern und eine Zeile ergänzen: `'followUps sind 0 bis 3 kurze Rückfragen oder Folgeaufträge (je höchstens 80 Zeichen), die genau zu deiner Antwort passen und nur auf Fakten aus deiner Antwort oder den Werkzeugen beruhen (z. B. das genannte Datum oder die genannte Einheit). Erfinde keine Tage oder Termine; wenn nichts passt, lass die Liste leer.'`
- `chatRoute`: `finish({conversationId,messageId,reply:result.reply,proposal:result.proposal??null,followUps:Array.isArray(result.followUps)?result.followUps:[]})`.
- `suggestionsRoute`: `const starters=coachStarters({events,plans}); return json({hints:coachSuggestions({events,plans,exercises,now:Date.now()}),starters});` (Pläne dort bleiben `{id,goal,updatedAt}`, Teamfilter bleibt wie er ist).

- [ ] **Step 8: Tests grün laufen lassen**

Run: `node --import tsx --test tests/coach-rules.test.mjs tests/coach-agent.test.mjs tests/coach-chat.test.mjs tests/coach-tools.test.mjs tests/coach-apply.test.mjs` — Expected: PASS. `npm run lint`, `npm run typecheck` — Expected: Exit 0.

- [ ] **Step 9: Commit**

```bash
git add -- shared/coach.mjs worker/coach-agent.mjs worker/coach.mjs tests/coach-rules.test.mjs tests/coach-agent.test.mjs tests/coach-chat.test.mjs
git commit -m "Co-Trainer: Vorschlaege aus Daten, Folge-Chips aus der Antwort" -- shared/coach.mjs worker/coach-agent.mjs worker/coach.mjs tests/coach-rules.test.mjs tests/coach-agent.test.mjs tests/coach-chat.test.mjs
```

---

### Task 2: Oberfläche — Vorschläge, Chips, Übungsvorschlag

**Files:**
- Modify: `src/components/CoachChat.jsx`
- Modify: `tests/coach-ui.test.mjs`

**Interfaces:**
- Consumes: `GET /api/coach/suggestions` → `{hints, starters}`, `POST /api/coach/chat` → `{conversationId, messageId, reply, proposal, followUps}`.
- Produces: `CoachChat` rendert `starters` statt der festen Liste, Chips aus `message.followUps`, `exerciseSuggestions`-Karte ohne „Übernehmen“.

- [ ] **Step 1: `tests/coach-ui.test.mjs` anpassen und erweitern**

- Fetch-Stub `/api/coach/suggestions`: `starters:[{id:'next-plan',label:'Plan für das Training am Dienstag',detail:'Dienstag, 5. Januar · 17:30 · U13',prompt:'Plan für das Training am Dienstag, 5. Januar, 17:30 (U13).'},{id:'attendance',label:'Wer hat für Dienstag zugesagt?',detail:'Zusagen und offene Rückmeldungen zu „Training U13“',prompt:'Wer hat für das Training am Dienstag zugesagt und wer fehlt?'}]`.
- Leerzustand-Test: die zwei Starter aus dem Stub erscheinen (nicht mehr vier feste), Klick auf den ersten füllt das Textarea mit dem `prompt` und löst keinen Chat-Aufruf aus; die alten festen Texte „Plan kürzer machen“/„Letzte Einheit leichter machen“ erscheinen nicht.
- Neuer Fall: `/api/coach/suggestions` → `{hints:[],starters:[]}` → kein Abschnitt „VORSCHLÄGE“ (kein `getByText('VORSCHLÄGE')`), Leerzustand zeigt weiter Begrüßung und Composer.
- Chat-Antwort-Stub: `followUps:['Wer hat für Dienstag zugesagt?']` → Chip erscheint unter der Antwort, Klick sendet genau diesen Text (zweiter Chat-Aufruf); Antwort ohne `followUps` (`undefined`/`[]`) → keine Chips; bei `proposal.kind==='plan'` erscheinen keine festen Chips wie „Plan kürzer machen“/„Wer hat für Donnerstag zugesagt?“.
- Übungsvorschlag: Chat-Stub liefert `proposal:{kind:'exerciseSuggestions',exerciseIds:['tk-001','tk-002'],note:'Drei Übungen'}` und der Katalog enthält beide Übungen → Karte zeigt „In der Bibliothek öffnen“-Links, „Verwerfen“, **kein** `Übernehmen`-Knopf; Klick auf „Verwerfen“ sendet `POST /api/coach/apply` mit `{messageId, action:'discard'}`; Klick auf einen Bibliothekslink ruft `onOpenLibrary({exerciseId:'tk-001'})`; kein Apply-Aufruf mit `action:'apply'` aus dieser Karte.
- Plan-Karte behält „Übernehmen“/„Verwerfen“ (bestehender Test bleibt).
- Verlauf geladen: gespeicherte Nachricht ohne `followUps` → keine Chips.

- [ ] **Step 2: Test rot laufen lassen**

Run: `node --import tsx --test tests/coach-ui.test.mjs` — Expected: FAIL (feste STARTERS, Chips aus Vorschlagsart, Übernehmen am Übungsvorschlag).

- [ ] **Step 3: `CoachChat.jsx` umsetzen**

- Konstante `STARTERS` und Funktion `followUps(proposal)` entfernen. Neuer Zustand `starters` (Array, Start `[]`), beim Laden der Hinweise aus `d.starters` (Array-Liste sonst `[]`) setzen, bei Fehlern `[]`.
- Leerzustand: Abschnitt „VORSCHLÄGE“ nur rendern, wenn `starters.length > 0`; je Eintrag Zeile wie im Bestand (Icon je `id`: `next-plan` Kalender-Plan, `attendance` Kalender, `ideas` Buch, `lighter` Pfeile, `overview` Funkeln), `label` fett, `detail` gedämpft; Klick `setInput(starter.prompt||starter.label); textareaRef.current?.focus()`.
- Nachrichten: beim Erfolg `{id:d.messageId, role:'assistant', content:d.reply, proposal:d.proposal??null, proposalStatus:d.proposal?'open':null, followUps:Array.isArray(d.followUps)?d.followUps:[]}`; aus dem Verlauf geladene Nachrichten ohne `followUps`.
- Chips: unter der letzten Assistentenantwort `followUps` dieser Nachricht (max 3, Strings) rendern (FOCUS_PAGE/CHIP-Klassen wie bisher), Klick `sendText(text)`; nicht rendern, wenn leer oder `busy`. Nach dem Senden einer neuen Nachricht verschwinden die Chips der alten Antwort (sie hängen an der letzten Assistentennachricht).
- Übungsvorschlagskarte: Zweig für `Übernehmen`/`Verwerfen` so ändern, dass `proposal.kind==='exerciseSuggestions'` nur „Verwerfen“ zeigt (kein `decide(...,'apply')`-Knopf), Bibliothekslinks unverändert; `plan`/`planChange` unverändert.

- [ ] **Step 4: Tests grün laufen lassen**

Run: `node --import tsx --test tests/coach-ui.test.mjs tests/start-routing.test.mjs` — Expected: PASS. `npm run lint`, `npm run typecheck` — Expected: Exit 0.

- [ ] **Step 5: Volle Kette**

Run: `npm run test` (im Hintergrund starten und Ergebnis abwarten), `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build` — Expected: alles PASS; Testzahl in `PROJEKT.md` im Absatz „Qualität“ auf das Ergebnis setzen.

- [ ] **Step 6: Commit**

```bash
git add -- src/components/CoachChat.jsx tests/coach-ui.test.mjs PROJEKT.md
git commit -m "Startseite: Vorschlaege und Folge-Chips aus Daten, Uebungsvorschlag ohne Uebernehmen" -- src/components/CoachChat.jsx tests/coach-ui.test.mjs PROJEKT.md
```
