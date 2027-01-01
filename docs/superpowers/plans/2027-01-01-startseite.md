# Startseite mit Co-Trainer (Entwurf D) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Co-Trainer wird eine eigene Startseite (erster Navigationspunkt „Start“, Standardseite für Trainer) im freigegebenen Entwurf D; der Training-Tab bekommt seine Zwei-Karten-Auswahl zurück.

**Architecture:** Neue Seite `src/components/Start.jsx` (lädt Mannschaften und Katalog, hält die gewählte Mannschaft, gibt die Chat-Wege an `App` weiter). `CoachChat.jsx` wird auf Entwurf D umgebaut (dunkle Fläche, Composer-Mitte im Leerzustand, Starter-Liste, Hinweis-Karten, dunkler Verlauf). `App.jsx` bekommt `start` als Standardseite für Nicht-Spieler, ein `intent`-Objekt für Formular- und Bibliotheksziele aus der Startseite; `AppShell.jsx` bekommt den Nav-Punkt „Start“, die dunkle Kopfzeile/Fläche für die Startseite und sechs Punkte in der unteren Leiste. Backend und `/api/coach/*` bleiben unverändert.

**Tech Stack:** React/Vite, Tailwind v4, shadcn/ui (`Button`, `Textarea`, `NativeSelect`, `Card`), lucide-react, `node --import tsx --test`, jsdom + Testing Library.

**Spec:** `docs/superpowers/specs/2027-01-01-startseite-design.md` (Entwurf D freigegeben). Gestaltung verbindlich aus `docs/03-design/start-mock-d.html` und `docs/03-design/start-d-notizen.md` (Farben, Kontraste, Maße, Anschnitte).

## Global Constraints

- Branch `feature/startseite`, Worktree `/opt/data/workspace/Taktelio-start`. Bestehende Dateien nur an den genannten Stellen ändern; keine Backend-Dateien, keine neuen npm-Pakete.
- Farbwelt Startseite (nur Startseite dunkel, Training und übrige Seiten bleiben hell): Grund `#0b2a1c` → `#08261a`, Raster 44 px `rgba(255,255,255,.045)`, Text `#eff4ec`, gedämpft `rgba(239,244,236,.72)`, Limette `#c6f24e` (`text-brand-lime` / `bg-brand-lime`) für Aktives, Links, Fokus, Mono-Labels, Senden, Nutzerblase, „Übernehmen“; Karten `#143b29` bzw. `rgba(255,255,255,.05)`; dekorative Kante `rgba(255,255,255,.10)`, bedienbare Kante `rgba(239,244,236,.40)`; Composer-Kante `rgba(198,242,78,.55)`, Fokus `#c6f24e`.
- Mono-Labels (`font-mono text-[12px] font-semibold uppercase tracking-[.08em] text-brand-lime`): `START / CO-TRAINER`, `VORSCHLÄGE`, `HINWEISE`, `START / VERLAUF`, `TERMIN`, `SCHWERPUNKT`, Vorschlagsarten. Überschriften `font-display`, Begrüßung `text-[2.6rem] sm:text-[3.2rem] font-display font-semibold leading-[1.02]`.
- Lesespalte 46 rem (`max-w-[46rem]`), Verlaufsleiste 320 px rechts (Desktop) bzw. Blatt von unten (mobil), Composer im Gespräch `sticky bottom-0`.
- Alle Knöpfe/Eingaben/Chips ≥ 44 px (`min-h-11`), Senden 48 px, Fokusringe 3 px (Limette auf dunkel: `focus-visible:ring-brand-lime`, 2 px Offset; auf hellen Flächen Bestand `focus-visible:ring-ring/50`), Ringe nie entfernen. Keine JS-Dialoge für Löschen: Rückfrage in der Zeile mit rotem „Löschen“ und „Abbrechen“.
- Texte aus dem Mock D übernehmen (Begrüßung „Guten Tag, {Vorname}“, Untertitel `Ich kenne Kader, Termine und Pläne deiner Mannschaft. Sag, was ansteht – vorschlagen tue ich, entscheiden tust du.`, Platzhalter `Zum Beispiel: Plan für das Training am Dienstag, 60 Minuten, 12 Spieler, Schwerpunkt Passspiel unter Druck.`, vier Starter, Hinweis-Karten, Folge-Chips).
- Startseite hat KEINE Knöpfe „Genauer planen“/„Manuell“; diese Wege liegen im Training-Tab („Wie möchtest du planen?“ mit „Mit KI planen“ und „Selbst erstellen“, Wortlaut aus `git show 996740b:src/components/Training.jsx`).
- API-Verträge unverändert: `/api/coach/chat` (Body `{teamId?, conversationId?, message, requestId}`, Antwort `{conversationId, messageId, reply, proposal?}`), `/api/coach/apply` (`{messageId, action:'apply'|'discard'}` → `{ok:true, kind, record?}`), `/api/coach/conversations`, `/api/coach/messages?conversationId=`, `DELETE /api/coach/conversations?id=`, `/api/coach/suggestions?teamId=`, `/api/teams`, `/api/exercises`.
- Commits nur mit den genannten Pfaden: `git add -- <pfade> && git commit -m "…" -- <pfade>`, nie `git add -A`; `node_modules`-Symlink unberührt.
- Prüfbefehle: gezielt `node --import tsx --test tests/<datei>.test.mjs`; vor Abschluss `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`.

## Review Focus

1. Falsche Rolle/Seite: Spieler sehen „Start“ nicht und landen auf Termine; Trainer/Admins starten auf „Start“; nach Vereinswechsel und nach „Sitzung abgelaufen“ gilt dieselbe Regel; `openPlanId`-Wechsel aus Terminen bleibt unverändert.
2. Verlorene oder doppelte Generierungen: Starter-Klick und Folge-Chip dürfen nicht versehentlich doppelt senden (Starter füllt nur das Feld; Chip sendet genau eine Nachricht, blockiert solange `busy`); Fehler stellt Text und Feld wieder her.
3. Übergänge aus der Startseite: „Übernehmen“ eines Plans öffnet die gespeicherte Einheit im Training-Tab (auch nach `apply` mit `record`); „Plan erstellen“ öffnet das KI-Formular; Bibliotheks-Link öffnet den Übungen-Tab mit Suchbegriff/Übung; Zurück zur Startseite setzt keinen alten Formularzustand fort.
4. Dunkle Schrift auf dunklem Grund: alle Texte auf `#0b2a1c`/`#08261a`/`#143b29`/`rgba(255,255,255,.05)` erfüllen 4,5:1 (Limette und `#eff4ec` auf Karte), Platzhalter bleibt lesbar, Fehlermeldung auf Dunkel lesbar; `AppShell` bleibt auf allen anderen Seiten unverändert hell.
5. Mobile 390 px: untere Leiste mit sechs Punkten passt ohne Überlauf (`grid-cols-6`), Verlaufs-Blatt schließt per Knopf und Backdrop, kein horizontales Scrollen, Verlauf bleibt während einer laufenden Antwort bedienbar ohne Absturz.

---

### Task 1: Startseite und Chat nach Entwurf D

**Files:**
- Create: `src/components/Start.jsx`
- Rewrite: `src/components/CoachChat.jsx`
- Rewrite: `tests/coach-ui.test.mjs`

**Interfaces:**
- Consumes: `apiFetch`, `AI_REQUEST_TIMEOUT_MS` (`src/lib/api.js`), `notify` (`src/lib/toast.js`), `normalizeRecord` (`shared/training-plan.mjs`), `Button`/`Textarea`/`NativeSelect`/`Card`, lucide-react-Icons (`Home` bleibt AppShell), `cn`.
- Produces: `export default function Start({workspaceId, userName, onOpenPlan, onOpenLibrary, onExplainPlan})`; `export default function CoachChat({workspaceId, userName, teamId, teams, onTeamChange, catalog, onOpenPlan, onOpenLibrary, onExplainPlan})`; `onOpenPlan(record)` wird mit `{...normalizeRecord(record.payload), id, teamId}` aufgerufen, `onOpenLibrary({exerciseId}|{query})`, `onExplainPlan()`.

- [ ] **Step 1: Test schreiben (`tests/coach-ui.test.mjs` komplett ersetzen)**

Muster `tests/club-permissions-ui.test.mjs` (jsdom-Globals, `React`, `render`/`screen`/`fireEvent`/`waitFor`/`cleanup`). Importiere `Start` aus `../src/components/Start.jsx` und rendere direkt: `<Start workspaceId="11111111-1111-4111-8111-111111111111" userName="Benni" onOpenPlan={onOpenPlan} onOpenLibrary={onOpenLibrary} onExplainPlan={onExplainPlan}/>`. Fetch-Stub mit Zustand für: `/api/teams` (`{role:'trainer',teams:[{id:'t1',name:'U13',myRole:'coach',memberCount:12}]}` bzw. zwei Teams für den Wechsel-Fall), `/api/exercises` (`{exercises:[{id:'tk-001',title:'Passdreieck',topic:'Passspiel',duration:15},{id:'tk-002',title:'Dreierkette',topic:'Passspiel',duration:20}]}`), `/api/coach/conversations` (`{conversations:[{id:'c1',title:'Plan für Dienstag',teamId:'t1',createdAt:'2027-01-01T10:00:00Z',updatedAt:'2027-01-01T10:05:00Z'}]}`), `/api/coach/suggestions` (prüft Query `teamId=`: `{hints:[{id:'event',kind:'eventWithoutPlan',eventId:'e1',title:'Training U13',startsAt:'2027-01-05T17:30:00Z'},{id:'ideas',kind:'exerciseIdeas',topic:'Passspiel',exercises:[{id:'tk-001',title:'Passdreieck',duration:15,topic:'Passspiel'}]}]}`), `/api/coach/chat` (`{conversationId:'c9',messageId:'m1',reply:'Hier ist dein Plan.',proposal:{kind:'plan',record:<gültiger kleiner Record>,teamId:null}}`), `/api/coach/apply` (`{ok:true,kind:'plan',record:{id:'p9',payload:<derselbe Record>,teamId:null,mine:true}}`), `/api/coach/messages` (`{messages:[{id:'m1',role:'assistant',content:'Alt',proposalStatus:'open',proposal:null}]}`), `DELETE /api/coach/conversations` (`{ok:true}`). `window.confirm` wirft einen Fehler (darf nie aufgerufen werden).

Fälle:
- Leerzustand: Text „Guten Tag, Benni“ sichtbar, `textarea` mit aria-label „Nachricht an den Co-Trainer“, Platzhalter enthält „Plan für das Training am Dienstag, 60 Minuten“, vier Starter-Schaltflächen („Plan für das Training am Dienstag“, „Wer hat für Donnerstag zugesagt?“, „Übungsideen für Passspiel“, „Letzte Einheit leichter machen“), Hinweis-Karten „Training U13“ mit „Plan erstellen“ und „Letzter Schwerpunkt: Passspiel“ mit „Übungsideen ansehen“; Klick auf den ersten Starter füllt das Textarea und löst **keinen** `/api/coach/chat`-Aufruf aus; Klick auf „Plan erstellen“ ruft `onExplainPlan`; Klick auf „Übungsideen ansehen“ ruft `onOpenLibrary` mit `{query:'Passspiel'}`; Klick auf „Verwerfen“ an der Termin-Karte blendet sie aus.
- Senden: Nachricht tippen, Formular abschicken → `POST /api/coach/chat` mit `{teamId:'t1', message, requestId}`; Antworttext „Hier ist dein Plan.“ erscheint; Vorschlagskarte mit „Übernehmen“/„Verwerfen“; Klick „Übernehmen“ → `POST /api/coach/apply` mit `{messageId:'m1', action:'apply'}`, `onOpenPlan` wird mit `id:'p9'` gerufen; Statusvermerk „Übernommen“; zweiter Test mit `action:'discard'` → „Verworfen“, `onOpenPlan` nicht gerufen.
- Folge-Chips: nach der Antwort erscheinen mindestens zwei Chips (u. a. „Wer hat für Donnerstag zugesagt?“); Klick sendet eine neue Nachricht mit genau diesem Text (zweiter `/api/coach/chat`-Aufruf).
- Verlauf: Knopf „Verlauf öffnen“ (aria-label) öffnet den Bereich „Deine Unterhaltungen“ mit Zeile „Plan für Dienstag“; Klick auf Papierkorb zeigt die Rückfrage in der Zeile („… löschen?“ + „Löschen“ + „Abbrechen“), `window.confirm` bleibt unberührt; „Abbrechen“ schließt die Rückfrage; erneut Papierkorb → „Löschen“ sendet `DELETE /api/coach/conversations?id=c1`; „Neue Unterhaltung“ setzt Verlauf und Eingabe zurück.
- Mannschaftswechsel: mit zwei Teams erscheint `select` mit aria-label „Mannschaft wählen“ (Startwert erstes Team); Wechsel auf t2 → `/api/coach/suggestions?teamId=t2` wird geladen und die nächste Chat-Nachricht trägt `teamId:'t2'`.
- Fehler: `/api/coach/chat` antwortet 502 mit `{error:'Der Co-Trainer antwortet gerade nicht. Bitte erneut versuchen.'}` → `role="alert"` zeigt den Text, Textarea enthält die Nachricht wieder.
- Wartezustand: solange die Chat-Antwort aussteht, `role="status"` mit aria-live=polite und Text „Nach spätestens 60 Sekunden …“.
- Klassen: Composer-Textarea trägt `focus-visible:ring-3` und kein `ring-0`; alle sichtbaren `<button>` tragen `min-h-11` oder `size-11`/`size-12` (Klassenprüfung wie in der alten `coach-ui.test.mjs`).

- [ ] **Step 2: Test rot laufen lassen**

Run: `node --import tsx --test tests/coach-ui.test.mjs` — Expected: FAIL (`Start.jsx` fehlt).

- [ ] **Step 3: `Start.jsx` schreiben**

`Start({workspaceId,userName,onOpenPlan,onOpenLibrary,onExplainPlan})`: Zustände `teams` (nutzbare Liste `{id,name}`), `coachTeamId`, `catalog`. Beim Einhängen `apiFetch('/api/teams',{workspaceId})` → `usable=(d.teams||[]).filter(t=>t.myRole==='coach'||['owner','admin'].includes(d.role))`, `setTeams`, `setCoachTeamId(alt=>alt||usable[0]?.id||'')`; `apiFetch('/api/exercises',{workspaceId})` → `setCatalog(d.exercises||[])`; Fehler still. Rendert `<div className="relative">` mit dunkler Fläche (`bg-gradient-to-b from-[#0b2a1c] to-[#08261a] text-[#eff4ec]`) und Raster-Overlay (`aria-hidden`, `absolute inset-0`, `background-image: linear-gradient(rgba(255,255,255,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.045) 1px, transparent 1px)`, `background-size: 44px 44px`), darin `z-10` `<CoachChat …/>` mit `teamId={coachTeamId} teams={teams} onTeamChange={setCoachTeamId} catalog={catalog} userName={userName} workspaceId onOpenPlan onOpenLibrary onExplainPlan`. Die dunkle Fläche füllt die AppShell-Innenfläche (mindestens `min-h-[calc(100dvh-3.5rem)]` mobil bzw. volle Höhe ab `lg`).

- [ ] **Step 4: `CoachChat.jsx` auf Entwurf D umbauen**

Logik aus dem Bestand übernehmen (loadConversations, suggestions mit `?teamId=`, send mit requestId, openConversation, deleteConversation, decide, applying, alive-Ref); Darstellung nach `docs/03-design/start-mock-d.html` und `start-d-notizen.md`:
- [ ] Leerzustand (`messages.length===0 && !busy`): `<p className="font-mono text-[12px] font-semibold uppercase tracking-[.08em] text-brand-lime">START / CO-TRAINER</p>`, `<h2 className="mt-3 font-display text-[2.6rem] font-semibold leading-[1.02] tracking-[0.008em] text-[#eff4ec] sm:text-[3.2rem]">Guten Tag, {userName||'Trainer'}</h2>`, Untertitel, Composer mittig (`mx-auto max-w-[46rem]`, Radius 22, Karte `#143b29`, Kante `rgba(198,242,78,.55)`, Fokus `#c6f24e` + 3-px-Ring `rgba(198,242,78,.35)`), im Composer links der Mannschafts-Chip (bei `teams.length>1` als `NativeSelect aria-label="Mannschaft wählen"` mit `min-h-11`, dunkel gestylt; bei einem Team ein nicht bedienbarer Chip mit Namen; ohne Teams nichts), rechts Senden-Knopf 48 × 48 rund (`bg-brand-lime text-[#0b2a1c]`, `aria-label="Senden"`), Hinweiszeile „Antwort meist in 20 bis 30 Sekunden“ in `.72`-Weiß. Darunter `<p className="font-mono … text-brand-lime">VORSCHLÄGE</p>` und die vier Starter als Liste (jede Zeile `<button className="flex min-h-[60px] w-full items-center gap-3 rounded-[14px] border px-4 py-3 text-left … border-[rgba(239,244,236,.40)] bg-white/[0.05]">` mit Icon-Kachel, fettem Titel und kleiner Beschreibung, Texte aus dem Mock). Klick auf Starter: `setInput(titel + beschreibung? nein: die volle Anfrage aus dem Mock, z. B. „Plan für das Training am Dienstag, 60 Minuten, 12 Spieler, Schwerpunkt Passspiel unter Druck.“)` und `textareaRef.current?.focus()`; kein Senden.
- [ ] Hinweise: `<p className="font-mono …">HINWEISE</p>`, Karten `rounded-[14px] border border-white/[0.10] bg-white/[0.05]` mit Mono-Kategorie `TERMIN` bzw. `SCHWERPUNKT`, Titel, Meta, Aktion („Plan erstellen“ → `onExplainPlan`, „Übungsideen ansehen“ → `onOpenLibrary({query:topic})`) und „Verwerfen“ (blendet die Karte über einen Zustand `dismissed` aus, ohne Server).
- [ ] Gespräch: Spalte `max-w-[46rem]`, Nutzerblase `bg-brand-lime text-[#0b2a1c] rounded-[14px_14px_4px_14px] max-w-[min(100%,34rem)]`, Assistentenantwort `whitespace-pre-wrap text-base leading-relaxed text-[#eff4ec]` ohne Blase, Vorschlagskarten dunkel (`bg-[#143b29] border-white/[0.10]`, Art in Limette, Titel `font-display`, Blöcke/Zeilen mit `border-white/10`, „Übernehmen“ `bg-brand-lime text-[#0b2a1c]`, „Verwerfen“ Ghost hell, Statusvermerk „Übernommen“/„Verworfen“ mit Limetten-Haken; Übungs-Link limette unterstrichen). Folge-Chips unter der letzten Assistentenantwort: 2–3 Pillen (`rounded-full border border-[rgba(239,244,236,.40)] min-h-11 px-4 text-sm`), Auswahl je Vorschlagsart (`plan`: „Wer hat für Donnerstag zugesagt?“, „Plan kürzer machen“; `planChange`: „Zeig mir die Einheit“, „Noch eine Änderung“; `exerciseSuggestions`: „Plan mit diesen Übungen anpassen“, „Übungsideen für Passspiel“; sonst die ersten beiden); Klick sendet den Chip-Text als Nachricht (`sendText(text)`), blockiert bei `busy`.
- [ ] Wartezustand: Karte dunkel mit `role="status" aria-live="polite"`, Kopf „Co-Trainer arbeitet“, Mono-Schritte (die fünf `PROGRESS`-Texte als Liste, aktueller Schritt in Limette), 60-Sekunden-Hinweis.
- [ ] Fehler: `role="alert"` Block mit Kante `#b42318`, Text `#ffb4ab`, Hintergrund `rgba(180,35,24,.15)`.
- [ ] Composer im Gespräch: `sticky bottom-0` innerhalb der Spalte, gleiche dunkle Karte, darunter Abstand für die untere Leiste mobil (`pb-[max(5.5rem,env(safe-area-inset-bottom))]` auf der Seite).
- [ ] Verlauf: Knopf „Verlauf öffnen“/„Verlauf schließen“ (aria-expanded) oben in der Spalte; Desktop (`lg`): rechte Leiste `lg:w-[20rem]` mit `bg-white/[0.05] border-white/[0.10] rounded-[14px]`, Kopfzeile Mono `START / VERLAUF`, „Unterhaltungen“, „Neue Unterhaltung“ (Outline, `min-h-11`); Zeilen `min-h-14`, aktive Zeile `bg-[#143b29]` und Titel in Limette, Datum in `.72`-Weiß, Papierkorb 44 × 44; mobil (unter `lg`): festes Blatt von unten (`fixed inset-x-0 bottom-0 z-50 rounded-t-[22px] bg-[#0b2a1c] border-t border-white/[0.10] max-h-[80dvh] overflow-y-auto`) mit Backdrop (`fixed inset-0 bg-black/50`, Button `aria-label="Verlauf schließen"`) und Schließen-Knopf. Rückfrage in der Zeile: `Unterhaltung „Titel“ löschen? Die Unterhaltung und alle Vorschläge darin werden dauerhaft entfernt.` mit „Löschen“ (rot `bg-[#b42318] text-white min-h-11`) und „Abbrechen“; `deleteConversation` ohne `confirm`.

- [ ] **Step 5: Tests grün laufen lassen**

Run: `node --import tsx --test tests/coach-ui.test.mjs` — Expected: PASS. Danach `npm run lint` und `npm run typecheck` — Expected: Exit 0.

- [ ] **Step 6: Commit**

```bash
git add -- src/components/Start.jsx src/components/CoachChat.jsx tests/coach-ui.test.mjs
git commit -m "Startseite: Start-Komponente und Chat nach Entwurf D" -- src/components/Start.jsx src/components/CoachChat.jsx tests/coach-ui.test.mjs
```

---

### Task 2: Navigation, Standardseite und Training zurückgesetzt

**Files:**
- Modify: `src/components/AppShell.jsx`
- Modify: `src/App.jsx`
- Modify: `src/components/Training.jsx`
- Create: `tests/start-routing.test.mjs`
- Modify: `tests/react-app.test.mjs`, `tests/club-permissions-ui.test.mjs`, `tests/training-journey.test.mjs`, `tests/mobile-reliability.test.mjs`

**Interfaces:**
- Consumes: `Start` aus Task 1 (`Start({workspaceId, userName, onOpenPlan, onOpenLibrary, onExplainPlan})`), bisherige `Training`-Props plus `intent` und `onIntentHandled`, `openPlanId`/`onPlanOpened`.
- Produces: `AppShell({…, dark=false})` mit Nav-Eintrag `start` an erster Stelle und `grid-cols-6` bei sechs Punkten; `App` hält `trainingIntent` (`{kind:'library', focus}` | `{kind:'form', mode:'ai'}`) und übergibt `intent`/`onIntentHandled` an `Training`; `Training` rendert im Startzustand wieder die Zwei-Karten-Auswahl („Wie möchtest du planen?“, „Mit KI planen“, „Selbst erstellen“).

- [ ] **Step 1: Tests schreiben (`tests/start-routing.test.mjs`)**

jsdom-Muster wie `tests/club-permissions-ui.test.mjs`, `App` importieren, Login-Helfer wie dort. Fetch-Stub bedient `/api/auth/*`, `/api/workspaces` (Verein mit Rolle `trainer` bzw. `player`), `/api/teams`, `/api/exercises`, `/api/status`, `/api/coach/conversations`, `/api/coach/suggestions`, `/api/coach/chat` (Antwort mit `record`), `/api/coach/apply`, `/api/storage?id=…` (Plan für `openPlanId`, z. B. `{records:[{id:'p9',payload:<gültiger Record>,team_id:null,mine:true}]}`) und `DELETE /api/coach/conversations`. Fälle:
- Trainer nach Login: Seite „Start“ ist aktiv (`aria-current="page"` am Nav-Knopf „Start“), Begrüßung „Guten Tag, <Vorname>“ sichtbar; Navigation hat `Start` als ersten Eintrag; die untere Leiste trägt bei Nicht-Spielern sechs Einträge (`Start, Training, Termine, Social, Scouting, Taktik`) und die Klasse `grid-cols-6`.
- Training-Tab: Klick auf Nav „Training“ zeigt „Wie möchtest du planen?“ und die Knöpfe „Mit KI planen“ und „Selbst erstellen“; kein Eingabefeld „Nachricht an den Co-Trainer“ im Training-Tab; Klick „Mit KI planen“ zeigt „KI-Training erstellen“.
- Spieler: Login mit Rolle `player` → „Start“ nicht in der Navigation, sichtbar sind „Termine und Anwesenheit“ (bzw. die bestehende Termine-Ansicht).
- Hinweis-Aktion „Plan erstellen“ auf der Startseite öffnet den Training-Tab mit dem KI-Formular („KI-Training erstellen“ sichtbar, Nav „Training“ aktiv).
- Bibliotheks-Link („Übungsideen ansehen“ oder Übungsvorschlag) öffnet den Training-Tab im Übungen-Tab mit Suchfeldwert `Passspiel`.
- „Übernehmen“ eines Planvorschlags auf der Startseite öffnet die gespeicherte Einheit im Training-Tab (Plantitel aus dem `/api/storage?id=p9`-Stub sichtbar, Start-Seite nicht mehr sichtbar).
- Header/Fläche der Startseite trägt die dunkle Fläche (`bg-gradient-to-b`-Klasse bzw. `from-[#0b2a1c]`), nach Wechsel auf „Termine“ ist die dunkle Fläche weg (heller Bestand).

- [ ] **Step 2: Test rot laufen lassen**

Run: `node --import tsx --test tests/start-routing.test.mjs` — Expected: FAIL (kein Nav-Punkt „Start“, Default `training`).

- [ ] **Step 3: `AppShell.jsx` anpassen**

- `NAV_ITEMS`: neuen ersten Eintrag `{id:'start',label:'Start',shortLabel:'Start',icon:Home,coachOnly:true}` (Import `Home` aus lucide-react); `PAGE_TITLES` um `start:'Start'` ergänzen.
- Spalten: `items.length>=6?'grid-cols-6':` vor die bestehende Kette.
- Prop `dark=false`. Ist `dark`:
  - Kopfzeile `<header>`: `border-transparent bg-transparent` statt `border-border/75 bg-background/88 backdrop-blur-md`; mobil `<Brand inverted className="[&>span>span]:hidden"/>`; Desktop `Brand`-Bereich wie Bestand nur mit invertierter Wortmarke nicht nötig (Desktop zeigt Vereinsname/Titel): Titel `text-[#eff4ec]`, Vereinsname `text-white/60`, Balken `bg-brand-lime`.
  - Inhalts-Spalte (`<div className="flex min-w-0 flex-1 flex-col">`): bei `dark` zusätzlich `relative bg-gradient-to-b from-[#0b2a1c] to-[#08261a] text-[#eff4ec]`; darin Raster-Overlay `<div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{backgroundImage:'linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px)',backgroundSize:'44px 44px'}}/>`; `<header>` und `<main>` mit `relative z-10`.
  - Ohne `dark` bleibt alles unverändert.

- [ ] **Step 4: `App.jsx` anpassen**

- `ALL_PAGES=['start','training','events','social','scouting','taktik','profil','verein','mannschaft']`; `PLAYER_PAGES` unverändert.
- Standardseite für Nicht-Spieler: `useState('start')`, in `reset()` `setPage('start')`, in `choose()` Fallback `'start'` (Spieler weiter `'events'`), in `login()` `setPage('start')`.
- Neuer Zustand `trainingIntent` (`null`), Render:
  - `dark={currentPage==='start'}` an `AppShell` (effektiv nur für Nicht-Spieler, da Spieler nie auf `start` landen).
  - `{navigation&&currentPage==='start'&&role!=='player'&&<Start key={user.id+':'+workspaceId} workspaceId={workspaceId} userName={user.profile?.firstName||'Trainer'} onOpenPlan={record=>{if(record?.id){setOpenPlanId(record.id);setPage('training')}}} onOpenLibrary={focus=>{setTrainingIntent({kind:'library',focus});setPage('training')}} onExplainPlan={()=>{setTrainingIntent({kind:'form',mode:'ai'});setPage('training')}}/>}`
  - `<Training … intent={trainingIntent} onIntentHandled={()=>setTrainingIntent(null)}/>` ergänzen.

- [ ] **Step 5: `Training.jsx` zurücksetzen und `intent` ergänzen**

- Import `CoachChat` entfernen.
- Startansicht (`!record&&startMode===null`) durch den Block aus `git show 996740b:src/components/Training.jsx` ersetzen („Wie möchtest du planen?“, Karten „Mit KI planen“ und „Selbst erstellen“ mit ihren `onClick`-Handlern) — wortgleich übernehmen.
- Signatur `Training({workspaceId,userId,openPlanId,onPlanOpened,onBusy,intent,onIntentHandled})`; neuer Effekt:
```js
useEffect(()=>{
 if(!intent)return;
 if(intent.kind==='library'){setLibraryFocus(intent.focus||null);setView('library');}
 else if(intent.kind==='form'){setView('ai');setStartMode(intent.mode||'ai');setFormOpen(true);}
 onIntentHandled?.();
},[intent]);
```
  (Bestandsvariablen `setLibraryFocus`, `setView`, `setStartMode`, `setFormOpen` existieren dort bereits.)

- [ ] **Step 6: Bestehende UI-Tests anpassen**

In `tests/react-app.test.mjs`, `tests/club-permissions-ui.test.mjs`, `tests/training-journey.test.mjs`, `tests/mobile-reliability.test.mjs`:
- Login-/Start-Helfer: nach der Anmeldung zuerst auf den Nav-Knopf `Training` klicken (statt „Genauer planen“) und dort „Mit KI planen“ klicken, wo der Test das KI-Formular erwartet; `settled()` akzeptiert zusätzlich die Startseite (`Guten Tag, ` bzw. Nav-Knopf „Start“).
- `renderTraining()` direkt (Training ohne App) zeigt jetzt die Zwei-Karten-Auswahl: Klick auf „Mit KI planen“ statt „Genauer planen“.
- Fetch-Stubs um `/api/teams` (falls fehlend), `/api/coach/conversations` (`{conversations:[]}`), `/api/coach/suggestions` (`{hints:[]}`) und `/api/exercises` ergänzen, damit die Startseite nach dem Login nicht in Fehler läuft; unbekannte Pfade weiterhin werfen lassen, wo der Test das prüft.

- [ ] **Step 7: Tests grün laufen lassen**

Run: `node --import tsx --test tests/start-routing.test.mjs tests/react-app.test.mjs tests/club-permissions-ui.test.mjs tests/training-journey.test.mjs tests/mobile-reliability.test.mjs` — Expected: PASS. Danach `npm run lint` und `npm run typecheck` — Expected: Exit 0.

- [ ] **Step 8: Commit**

```bash
git add -- src/components/AppShell.jsx src/App.jsx src/components/Training.jsx tests/start-routing.test.mjs tests/react-app.test.mjs tests/club-permissions-ui.test.mjs tests/training-journey.test.mjs tests/mobile-reliability.test.mjs
git commit -m "Startseite: Start als Standardseite, Training mit Auswahl zurueck" -- src/components/AppShell.jsx src/App.jsx src/components/Training.jsx tests/start-routing.test.mjs tests/react-app.test.mjs tests/club-permissions-ui.test.mjs tests/training-journey.test.mjs tests/mobile-reliability.test.mjs
```

---

### Task 3: Projektbeschreibung und Gesamtprüfung

**Files:**
- Modify: `PROJEKT.md`

**Interfaces:**
- Consumes: alles aus Task 1 und 2.
- Produces: aktualisierte `PROJEKT.md`.

- [ ] **Step 1: `PROJEKT.md` anpassen**

Modulzeile „Co-Trainer“ auf eigene Startseite umformulieren (Navigationspunkt „Start“ als Standardseite für Trainer, Chat im Entwurf D, Training-Tab mit den zwei Wegen „Mit KI planen“/„Selbst erstellen“); Testzahl im Absatz „Qualität“ nach dem vollen Lauf setzen.

- [ ] **Step 2: Volle Prüfläufe**

`npm run test` (im Hintergrund starten, Ergebnis abwarten), `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build` — Expected: alles PASS; Testzahl aus `npm run test` in `PROJEKT.md` übernehmen.

- [ ] **Step 3: Commit**

```bash
git add -- PROJEKT.md
git commit -m "Startseite: Projektbeschreibung aktualisiert" -- PROJEKT.md
```
