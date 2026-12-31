# Feedback Feinschliff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fünf Punkte aus dem Trainerfeedback umsetzen: Zusagen-Filter in der Kader-Auswahl, dunkle Kontur für Tor und Ball, Begriff „Fertige Übungen“, Druck kompakt/ausführlich, Nachweis der Spielerrolle.

**Architecture:** Reine Text- und Darstellungsänderungen in bestehenden Komponenten, eine Erweiterung des Roster-Endpunkts um Zusagen, eine neue Druckansicht nach dem Muster der Taktik-Druckansicht. Keine neuen Tabellen, keine neuen Abhängigkeiten.

**Tech Stack:** React/Vite, Tailwind, shadcn/ui, Worker-API (Cloudflare/Vercel-kompatibel), Supabase REST, `node --import tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-31-feedback-feinschliff-design.md`

## Global Constraints

- Texte exakt: Planungsmodus „Fertige Übungen + neue Ideen“, „Nur fertige Übungen“, „Neue Übungen entwerfen“; Bibliothek „Fertige Übungen“ (statt „Gemeinsamer Grundstock“); Plan „Fertige Übung · angepasst“ (statt „Grundstock · angepasst“); Servermeldung „Bitte den Modus Fertige Übungen + neue Ideen wählen.“
- Optik: Tor (`goal`) und Ball (`ball`) bekommen `stroke="#0b1220"`, `strokeWidth="1.8"`; Spieler Team A bleibt `#ffffff`, Team B und Hütchen bleiben `#c6f24e`. Keine Farbänderung an Spielern.
- Druck: Umschalter „Kompakt (4 pro Seite)“ / „Ausführlich“, Standard kompakt. Kompakt: 4 Blöcke je Seite, je Block Nummer, Titel, Dauer, Skizze (falls vorhanden), 2 Zeilen (Aufbau/Organisation und erste zwei Ablaufschritte). Ausführlich: unverändert der bisherige Druck.
- Neue Bedienelemente mindestens `min-h-11` (44 px), auch ab 768 px.
- Kein neues npm-Paket. Keine Änderung an Datenbankfeldern, Rollen oder Rechten.
- Commits nur mit den in der Aufgabe genannten Pfaden (`git add -- <pfade>`, `git commit -m "…" -- <pfade>`), nie `git add -A`.
- Prüfbefehle im Worktree: `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build`.

## Review Focus

1. Roster mit Zusagen bei Mannschaft ohne kommenden Termin: Antwort `eventId:null`, alle `response:null`, Oberfläche zeigt „Zugesagt“ leer ohne Fehler.
2. Roster mit `eventId`-Parameter: nur Termine der eigenen `workspace_id` und der angefragten `team_id`; fremde oder unbekannte `eventId` wird ignoriert und auf den nächsten kommenden Termin zurückgefallen; Rolle `player` bleibt ausgeschlossen.
3. Kompaktdruck bei Blockzahlen 0, 1, 3, 4, 5, 12: letzte Seite 1–4 Blöcke, kein leerer Rest, keine Übung geht verloren, keine Übung doppelt.
4. Ball mit Kontur auf dunklem Feld und am weißen Spieler: Ball bleibt sichtbar; Testselektor `circle[fill="#ffffff"]` trifft weiterhin nur Spieler (Ball hat `fill="white"`).
5. Begriffswechsel: kein sichtbarer Rest von „Grundstock“ in Planungsmodus, Bibliothek, Plan und der 422-Servermeldung.

---

### Task 1: Begriff „Fertige Übungen“

**Files:**
- Modify: `src/components/Training.jsx` (Optionstexte um Zeile 303–305)
- Modify: `src/components/Library.jsx` (Zeile 50, 97)
- Modify: `src/components/Plan.jsx` (Zeile 124)
- Modify: `worker/api.mjs` (Zeile ~168, Meldung `Die KI konnte die Übungen nicht gültig dem gewählten Grundstock zuordnen.` und ~177, `Bitte den Modus Grundstock + neue Ideen wählen.`; sichtbare Prompt-Wörter „Grundstock“ mitziehen)
- Test: `tests/training-journey.test.mjs` (Optionsnamen)

**Interfaces:**
- Consumes: nichts.
- Produces: keine neuen Namen; Optionswerte `hybrid`, `library`, `new` bleiben unverändert.

- [ ] **Step 1: Test für die Optionsnamen ergänzen**

Im vorhandenen Testaufbau von `tests/training-journey.test.mjs`, der die Trainingsseite mit dem Formular rendert, einen Test ergänzen, der die drei Optionsnamen der `select` im Felde „Planungsmodus“ prüft:

```js
test('Planungsmodus nennt die fertigen Übungen',async()=>{
 // vorhandenen Mount der Trainingsseite nutzen
 const select=await screen.findByLabelText('Planungsmodus');
 assert.deepEqual(Array.from(select.options).map(o=>o.textContent),[
  'Fertige Übungen + neue Ideen','Nur fertige Übungen','Neue Übungen entwerfen',
 ]);
});
```

- [ ] **Step 2: Test rot laufen lassen**

Run: `node --import tsx --test tests/training-journey.test.mjs`
Expected: FAIL, weil die Optionen noch „Grundstock + neue Ideen“ und „Nur auf Basis des Grundstocks“ heißen.

- [ ] **Step 3: Texte umstellen**

`src/components/Training.jsx`: Optionstexte auf „Fertige Übungen + neue Ideen“, „Nur fertige Übungen“, „Neue Übungen entwerfen“.
`src/components/Library.jsx`: Beschreibung „Übungen als Grundstock für eure Planung.“ → „Fertige Übungen als Auswahl für eure Planung.“; Label `Gemeinsamer Grundstock` → `Fertige Übungen`.
`src/components/Plan.jsx:124`: `Grundstock · angepasst` → `Fertige Übung · angepasst`.
`worker/api.mjs`: Meldungen auf „…nicht gültig den gewählten fertigen Übungen zuordnen.“ und „Bitte den Modus Fertige Übungen + neue Ideen wählen.“; die Prompt-Texte, die dem Modell den Planungsmodus erklären, sprechen von „fertigen Übungen“ statt „Grundstock“. Keine Bedingung, kein Schlüssel und keine Validierung ändern.

- [ ] **Step 4: Tests grün laufen lassen**

Run: `npm run test && npm run lint && npm run typecheck`
Expected: alle grün. Vorhandene Tests, die optisch „Grundstock“ als Testdatenwort tragen (`tests/exercise-*-wal`, `tests/training-journey.test.mjs` Fixture `origin:'Grundstock'`), bleiben unverändert, weil es Datenwerte sind.

- [ ] **Step 5: Commit**

```bash
git add -- src/components/Training.jsx src/components/Library.jsx src/components/Plan.jsx worker/api.mjs tests/training-journey.test.mjs
git commit -m "Begriff: Grundstock heisst Fertige Uebungen" -- src/components/Training.jsx src/components/Library.jsx src/components/Plan.jsx worker/api.mjs tests/training-journey.test.mjs
```

---

### Task 2: Dunkle Kontur für Tor und Ball

**Files:**
- Modify: `src/components/DiagramEditor.jsx` (Zeile 142)
- Modify: `src/components/Plan.jsx` (Zeile 31, in `Diagram`)
- Test: `tests/tactics-ui.test.mjs`

**Interfaces:**
- Consumes: nichts.
- Produces: nichts Exportiertes; nur SVG-Attribute.

- [ ] **Step 1: Test schreiben**

In `tests/tactics-ui.test.mjs` einen Test ergänzen, der ein Taktikboard mit Ball und Tor rendert (bestehende `mountBoard`-Hilfe und Diagramm-Fixture nutzen, Objekte `{kind:'ball'}` und `{kind:'goal'}` in die Serverantwort legen):

```js
test('Tor und Ball tragen eine dunkle Kontur, Spieler bleiben weiss',async()=>{
 // mountBoard mit Diagramm: ein Spieler Team 1, ein Ball, ein Tor
 const ball=svg.querySelector('circle[r="4"]');
 const goal=svg.querySelector('rect[stroke="#0b1220"]');
 assert.equal(ball.getAttribute('fill'),'white');
 assert.equal(ball.getAttribute('stroke'),'#0b1220');
 assert.equal(ball.getAttribute('stroke-width'),'1.8');
 assert.ok(goal);
 assert.equal(svg.querySelectorAll('circle[fill="#ffffff"][stroke="#0b1220"]').length,0);
});
```

- [ ] **Step 2: Test rot laufen lassen**

Run: `node --import tsx --test tests/tactics-ui.test.mjs`
Expected: FAIL, `stroke` am Ball ist null.

- [ ] **Step 3: Attribute setzen**

`src/components/DiagramEditor.jsx:142`: Tor-Rechteck bekommt `stroke="#0b1220" strokeWidth="1.8"`, Ball-Kreis (`r=4`) bekommt `stroke="#0b1220" strokeWidth="1.8"` und behält `fill="white"`. `fill` der Spielerkreise nicht anfassen.
`src/components/Plan.jsx:31`: dieselben zwei Attribute in der `Diagram`-Funktion. Wenn `src/lib/tactic-export.js` Tor oder Ball zeichnet, dieselben Attribute dort.

- [ ] **Step 4: Tests grün laufen lassen**

Run: `npm run test && npm run lint && npm run typecheck && npm run build`
Expected: alle grün.

- [ ] **Step 5: Commit**

```bash
git add -- src/components/DiagramEditor.jsx src/components/Plan.jsx tests/tactics-ui.test.mjs
git commit -m "Skizzen: Tor und Ball mit dunkler Kontur" -- src/components/DiagramEditor.jsx src/components/Plan.jsx tests/tactics-ui.test.mjs
```

---

### Task 3: Zusagen-Filter in der Kader-Auswahl

**Files:**
- Modify: `worker/teams.mjs` (Zweig `/api/teams/roster`, Zeile 31–36)
- Modify: `src/components/TacticBoardEditor.jsx` (Kader laden, Zeile 43–60, Prop an `DiagramEditor` Zeile 140)
- Modify: `src/components/LineupEditor.jsx` (Kader laden, Zeile 53, Prop an `DiagramEditor`)
- Modify: `src/components/DiagramEditor.jsx` (Feld „Aus Kader“, Zeile 166)
- Test: `tests/tactics-ui.test.mjs`, `tests/api.test.mjs` (oder vorhandene teams-Testdatei)

**Interfaces:**
- Consumes: `/api/teams/roster?teamId=` (bestamend).
- Produces: Roster-Antwort `{eventId: string|null, members:[{userId,name,email,phone,deleted,role,response:'accepted'|'declined'|'maybe'|null}]}`; `DiagramEditor` bekommt optionale Prop `zugesagt` (`string[]` der Namen; Standard `[]`).

- [ ] **Step 1: Worker-Test schreiben**

In der vorhandenen Testdatei für `/api/teams` (sonst neu `tests/teams-roster.test.mjs` nach dem Muster von `tests/api.test.mjs` mit gestubbtem `fetch`): zwei Fälle: (a) Mannschaft mit kommendem Termin und einer Zusage → `eventId` gesetzt, `members[i].response==='accepted'`; (b) ohne kommenden Termin → `eventId:null`, alle `response:null`; (c) `eventId` eines Termins einer anderen Mannschaft → wird ignoriert, nächster eigener Termin verwendet.

- [ ] **Step 2: Worker-Test rot laufen lassen**

Run: `node --import tsx --test tests/teams-roster.test.mjs`
Expected: FAIL, `eventId` fehlt in der Antwort.

- [ ] **Step 3: Endpunkt erweitern**

`worker/teams.mjs`, Zweig `/api/teams/roster`: optionalen Query-Parameter `eventId` lesen. Termin bestimmen: `events?workspace_id=eq.<wid>&team_id=eq.<teamId>&starts_at=gte.<now ISO>&select=id&order=starts_at.asc&limit=1`; ist eine gültige, zum Verein und zur Mannschaft passende `eventId` angegeben, diesen Termin verwenden. Antworten laden: `event_responses?event_id=eq.<eventId>&select=user_id,status`. Je Mitglied `response` zuordnen (`null` ohne Antwort oder ohne Termin). Antwort `{eventId, members:[…]}`. Rolle `player` bleibt wie bisher ausgeschlossen.

- [ ] **Step 4: Worker-Test grün, UI-Test schreiben**

Run: `node --import tsx --test tests/teams-roster.test.mjs` → PASS.
In `tests/tactics-ui.test.mjs` die Roster-Stubs um `response`-Felder erweitern (`Anna` accepted, `Bastian` null) und einen Test ergänzen: nach Mannschaftswahl erscheint ein Umschalter „Zugesagt / Alle“ (zwei Knöpfe, `aria-pressed`); mit „Alle“ stehen `['Aus Kader wählen …','Anna','Bastian']` im Select, mit „Zugesagt“ nur `['Aus Kader wählen …','Anna']`.

- [ ] **Step 5: UI-Test rot laufen lassen**

Run: `node --import tsx --test tests/tactics-ui.test.mjs`
Expected: FAIL, kein Umschalter.

- [ ] **Step 6: Oberfläche umsetzen**

`TacticBoardEditor.jsx` und `LineupEditor.jsx`: aus der Roster-Antwort zusätzlich `members.map(m=>m.response)` festhalten und `zugesagt={members.filter(m=>!m.deleted&&m.response==='accepted').map(m=>m.name)}` an `DiagramEditor` geben.
`DiagramEditor.jsx` bei der „Aus Kader“-Auswahl (Zeile 166): über dem Select eine Gruppe aus zwei Knöpfen „Zugesagt“ und „Alle“ (`type="button"`, `aria-pressed`, `min-h-11`), Zustand lokal (Standard „Alle“); „Zugesagt“ filtert die Optionsliste auf Namen aus `zugesagt`; ist die gefilterte Liste leer, bleibt nur „Aus Kader wählen …“ und ein Text „Niemand zugesagt“ steht daneben. Das Select und seine Optionswerte bleiben sonst unverändert.

- [ ] **Step 7: Tests grün laufen lassen**

Run: `npm run test && npm run lint && npm run typecheck && npm run build`
Expected: alle grün. Bestehende Tests, die `circle[fill="#ffffff"]` als Platzselektor nutzen, bleiben grün (Spieler unverändert).

- [ ] **Step 8: Commit**

```bash
git add -- worker/teams.mjs src/components/TacticBoardEditor.jsx src/components/LineupEditor.jsx src/components/DiagramEditor.jsx tests/tactics-ui.test.mjs tests/teams-roster.test.mjs
git commit -m "Taktik: Zusagen im Kaderfilter der Aufstellung" -- worker/teams.mjs src/components/TacticBoardEditor.jsx src/components/LineupEditor.jsx src/components/DiagramEditor.jsx tests/tactics-ui.test.mjs tests/teams-roster.test.mjs
```

---

### Task 4: Druck kompakt oder ausführlich

**Files:**
- Create: `src/lib/plan-print.js`
- Create: `src/components/PlanPrint.jsx`
- Modify: `src/components/Training.jsx` (Knopfzeile ab Zeile 416, Zustand, `window.print`)
- Modify: `src/index.css` (neue Druckregeln nach dem `.tactic-print`-Block, Zeile ~242)
- Test: `tests/plan-print.test.mjs` (neu)

**Interfaces:**
- Consumes: `Diagram` aus `src/components/Plan.jsx` (`export function Diagram({diagram:d})`), `record` wie an `<Plan record={record} … />` (Felder `record.plan.blocks[]` mit `title`, `minutes`, `diagram`, `organization`, `steps`, `groups`).
- Produces: `export function printPages(blocks, perPage=4)` in `src/lib/plan-print.js` (Array von Arrays, letzte Seite 1–4, leer bleibt leer) und `export default function PlanPrint({record})` in `src/components/PlanPrint.jsx`.

- [ ] **Step 1: Test für `printPages` schreiben**

`tests/plan-print.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {printPages} from '../src/lib/plan-print.js';

test('vier Bloecke je Seite, letzte Seite gefuellt, leer bleibt leer',()=>{
 assert.deepEqual(printPages([1,2,3,4,5]).map(p=>p.length),[4,1]);
 assert.deepEqual(printPages([1,2,3]).map(p=>p.length),[3]);
 assert.deepEqual(printPages([1,2,3,4]).map(p=>p.length),[4]);
 assert.equal(printPages([]).length,0);
 assert.equal(printPages(Array.from({length:12},(_,i)=>i)).length,3);
});
```

- [ ] **Step 2: Test rot laufen lassen**

Run: `node --import tsx --test tests/plan-print.test.mjs`
Expected: FAIL, Modul fehlt.

- [ ] **Step 3: `plan-print.js` anlegen**

`src/lib/plan-print.js`: reine Funktion `printPages` wie im Test, ohne React-Import.

- [ ] **Step 4: Test grün laufen lassen**

Run: `node --import tsx --test tests/plan-print.test.mjs`
Expected: PASS.

- [ ] **Step 5: `PlanPrint.jsx` anlegen**

`src/components/PlanPrint.jsx`: importiert `printPages` und `Diagram`; `PlanPrint({record})` rendert `<div className="plan-print">`, je Seite `<section className="plan-print-page">`, je Block eine kompakte Zeile: Nummer, `block.title`, `${block.minutes} Minuten`, `<Diagram diagram={block.diagram}/>` (nur wenn `block.diagram`), `block.organization` und `block.steps.slice(0,2)`. Keine Bedienelemente im Druck.

- [ ] **Step 6: CSS und Umschalter einbauen**

`src/index.css`: `.plan-print{display:none}`; im `@media print` nach dem `.tactic-print`-Block:
```css
body:has(.plan-print) #root > * { visibility: hidden; }
body:has(.plan-print) .plan-print,
body:has(.plan-print) .plan-print * { visibility: visible !important; }
.plan-print{position:absolute;inset:0;background:#fff;display:block;}
.plan-print-page{break-after:page;page-break-after:always;}
.plan-print-page:last-child{break-after:auto;page-break-after:auto;}
```
(Die Taktikregel deckt `body:has(.tactic-print) *` ab; die Planregel nur greifen lassen, wenn kein `.tactic-print` im Dokument ist, also `body:has(.plan-print):not(:has(.tactic-print))` verwenden.)

`src/components/Training.jsx`: Zustand `const [printMode,setPrintMode]=useState('compact')` und `const [printing,setPrinting]=useState(false)`. In der Knopfzeile (Zeile 416 ff.) eine Gruppe:
```jsx
<div role="group" aria-label="Druckumfang" className="flex gap-1 print-hidden">
 <Button type="button" variant={printMode==='compact'?'default':'outline'} className="min-h-11" aria-pressed={printMode==='compact'} onClick={()=>setPrintMode('compact')}>Kompakt (4 pro Seite)</Button>
 <Button type="button" variant={printMode==='ausführlich'?'default':'outline'} className="min-h-11" aria-pressed={printMode==='ausführlich'} onClick={()=>setPrintMode('ausführlich')}>Ausführlich</Button>
</div>
```
Der Knopf „Drucken / PDF“ ruft `printPlan()`: bei `ausführlich` direkt `window.print()`; bei `compact` `setPrinting(true)`, dann in einem `useEffect` (auf `printing`) nach `requestAnimationFrame(() => window.print())` drucken und auf `afterprint` `setPrinting(false)`. Gebunden mit `window.addEventListener('afterprint', …)` plus Aufräumen. `PlanPrint` wird nur gerendert, wenn `printing && record` (`{printing&&record&&<PlanPrint record={record}/>}`), außerhalb des `print-hidden`-Wrappers.

- [ ] **Step 7: UI-Test im bestehenden Training-Mount ergänzen**

In `tests/training-journey.test.mjs`: Knopfgruppe „Druckumfang“ vorhanden, „Kompakt (4 pro Seite)“ hat `aria-pressed="true"`, nach Klick auf „Ausführlich“ wechselt `aria-pressed`.

- [ ] **Step 8: Tests grün laufen lassen**

Run: `npm run test && npm run lint && npm run typecheck && npm run build`
Expected: alle grün.

- [ ] **Step 9: Commit**

```bash
git add -- src/lib/plan-print.js src/components/PlanPrint.jsx src/components/Training.jsx src/index.css tests/plan-print.test.mjs tests/training-journey.test.mjs
git commit -m "Plan: Druck kompakt oder ausfuehrlich" -- src/lib/plan-print.js src/components/PlanPrint.jsx src/components/Training.jsx src/index.css tests/plan-print.test.mjs tests/training-journey.test.mjs
```

---

### Task 5: Sichtprüfung im Browser (keine Codeänderung)

**Files:** keine; Protokoll im Abschlussbericht.

- [ ] Mit Trainerkonto anmelden, Taktik → Aufstellung → Mannschaft mit kommendem Termin wählen: Umschalter „Zugesagt / Alle“ sichtbar, „Zugesagt“ zeigt nur zugesagte Spieler.
- [ ] Übungsskizze im Plan öffnen: Ball mit dunkler Kontur auf dem weißen Spieler und auf dem dunklen Feld sichtbar, Tor mit dunkler Kontur.
- [ ] Plan → „Kompakt (4 pro Seite)“ drucken (Druckemulation): vier Übungen auf einer Seite, letzte Seite ohne leere Blätter; danach „Ausführlich“: wie bisher.
- [ ] Alle vier Stellen mit „Fertige Übungen“ sichtbar, kein „Grundstock“ mehr (Planungsmodus, Bibliothek, Plan, Servermeldung).
- [ ] Spieler-Login (Konto mit Rolle `player`): Start landet auf Termine, Menü ohne Scouting, Taktik, Training; direkter Aufruf `/api/scouting`, `/api/tactics`, `/api/plan` antwortet 403. Ergebnis mit Datum an Benni.

## Offen nach dem Plan

- Sichtprüfung Spielerrolle braucht ein echtes Spielerkonto. Ist keins verfügbar, bleibt der Punkt offen benannt, statt ihn als erledigt zu verbuchen.
