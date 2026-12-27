# Taktikseite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die Taktikseite in Taktelio bekommt ein Taktikboard und eine Aufstellung mit Speichern, Teilen als Bild/PDF und Sichtbarkeit wie bei Trainingseinheiten.

**Architecture:** Zwei neue Tabellen `tactic_boards` und `lineups` mit RLS wie `training_plans`, gemeinsame Regeln und Formationsdaten in `shared/tactics.mjs`, eine Worker-API unter `/api/tactics/boards` und `/api/tactics/lineups`. Im Frontend hängt der bestehende `DiagramEditor` (um `showCaption` und Rückgängig erweitert) im Brett, die Aufstellung ist eine eigene Feldkomponente mit denselben Koordinaten; Export und Druck kommen aus `src/lib/tactic-export.js`.

**Tech Stack:** React/Vite, Tailwind, shadcn/ui, Cloudflare Worker (ESM, `worker/storage.mjs`), Supabase/Postgres (RLS, Migrationen), node --test, JSDOM/React Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-27-taktikseite-design.md` (verbindlich; beim Planen mitlesen).

## Global Constraints

- Keine neuen Abhängigkeiten (Paketliste `package.json` bleibt unverändert).
- UI-Texte, Meldungen und Kommentare auf Deutsch, knapp, ohne Emojis.
- Diagrammformat aus `shared/diagram-edit.mjs`: `objects {x,y,label,kind,team}`, `arrows {x1,y1,x2,y2,kind}`, Koordinaten 0–100 ganzzahlig, max. 60 Objekte, 20 Pfeile, Label max. 20 Zeichen.
- Formationen genau `'4-4-2','4-3-3','3-5-2','4-2-3-1'`. Name 1–80 Zeichen getrimmt. Aufstellung genau 11 Plätze.
- Rolle `player` bekommt auf der Taktikseite und der API 403 „Dieser Bereich ist Trainern vorbehalten.“
- Sichtbarkeit wie `training_plans`: Ersteller schreibt; Trainer derselben Mannschaft und Vereinsadmins lesen; ohne Mannschaft privat.
- Geteilte Einträge sind nur lesbar und werden als statische Zeichnung gezeigt.
- Feldobjekte und Aufstellungsplätze nur per Pointer (Touch/Maus); Knöpfe, Eingabefelder und Aktionen mindestens 44 × 44 px, Tastaturbedienung, sichtbarer Fokus, kein horizontales Scrollen bei 360 px.
- Prüfbefehle: `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build`. Bestehende Tests zu Diagramm, Plan, Terminen, Kontolöschung und Export müssen grün bleiben.
- Commits klein, deutsch, ohne Umlaute in der Betreffzeile (Repo-Konvention, Identity aus Repo-`git config`). Kein Push, kein Deployment.

## Review Focus

Diese fünf Fälle sind im Dokument nur mittelbar enthalten; jede Zeile ist in der genannten Task mit Test abgesichert.

1. Leere, nur aus Leerzeichen bestehende, zu lange Namen und kaputte Zeichnungen oder Platzlisten von einem manipulierten Client: verständlicher 400er, nie 500, nie halb gespeichert (Task 1, Task 4).
2. Teilen auf einem Gerät ohne `navigator.share` oder mit abgebrochener Freigabe: Download-Fallback, Abbruch ohne Fehlermeldung (Task 7).
3. Geteilter Eintrag eines anderen Trainers: Ändern oder Löschen per API ergibt 403; wird die Mannschaft gelöscht, bleibt der Eintrag privat beim Ersteller erhalten (Task 2, Task 4).
4. Kaputte Daten aus der Datenbank (Plätze nicht 11, unbekannte Formation): Oberfläche normalisiert und stürzt nicht ab (Task 1, Task 9).
5. Konto löschen oder Datenexport mit vorhandenen Brettern und Aufstellungen: kein Fremdschlüsselfehler, Export enthält beide (Task 3).

---

### Task 1: Gemeinsame Regeln und Formationen

**Files:**
- Create: `shared/tactics.mjs`
- Test: `tests/tactics.test.mjs`

**Interfaces:**
- Consumes: `normalizeDiagram` aus `shared/diagram-edit.mjs`, `isUuid` aus `shared/events.mjs`.
- Produces:
  - `TACTIC_FORMATIONS: string[]`, `TACTIC_NAME_MAX = 80`, `LINEUP_SLOTS = 11`, `SLOT_LABEL_MAX = 20`
  - `TACTIC_MESSAGES = {name, formation, team, diagram, slots}` (Texte unten)
  - `formationPositions(formation): {x,y}[]` (11, unbekannte Formation → wie `'4-4-2'`)
  - `formationDiagram(formation): {caption,objects,arrows}` (11 Spieler, `team: 1`, Labels `'1'`…`'11'`, Angriff nach rechts)
  - `withFormation(formation, slots): {x,y,label}[]` (Koordinaten neu, Labels bleiben, Platz i bleibt Platz i)
  - `normalizeSlots(slots): {x,y,label}[]` (immer 11 gültige Plätze, fehlende aus `4-4-2`, Klammung 0–100, Label max. 20)
  - `normalizeBoardInput(value): {ok:true,value:{name,teamId,formation,diagram}} | {ok:false,error}`
  - `normalizeLineupInput(value): {ok:true,value:{name,teamId,formation,slots}} | {ok:false,error}`

Meldungen: `name: 'Bitte einen Namen mit höchstens 80 Zeichen angeben.'`, `formation: 'Bitte eine Formation wählen.'`, `team: 'Ungültige Mannschaft.'`, `diagram: 'Die Zeichnung fehlt.'`, `slots: 'Die Aufstellung braucht genau 11 Plätze.'`.

Regeln: `teamId` darf `null`, `undefined` oder `''` sein (→ `null`), sonst `isUuid`; `normalizeBoardInput` verlangt `diagram` als Objekt; `normalizeLineupInput` verlangt `slots` als Array mit genau 11 Einträgen (Koordinaten klemmt es, Labels kürzt es nicht still auf 20, sondern kürzt auf 20). Reihenfolge der Prüfung: Name, Formation, Mannschaft, Zeichnung/Plätze.

- [ ] **Step 1: Failing test schreiben**

```js
// tests/tactics.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {TACTIC_FORMATIONS,TACTIC_MESSAGES,formationPositions,formationDiagram,withFormation,normalizeSlots,normalizeBoardInput,normalizeLineupInput} from '../shared/tactics.mjs';

test('jede Formation hat elf verschiedene ganzzahlige Positionen im Feld',()=>{
  for(const f of TACTIC_FORMATIONS){
    const p=formationPositions(f);
    assert.equal(p.length,11);
    for(const s of p){assert.ok(Number.isInteger(s.x)&&s.x>=0&&s.x<=100);assert.ok(Number.isInteger(s.y)&&s.y>=0&&s.y<=100);}
    assert.equal(new Set(p.map(s=>s.x+':'+s.y)).size,11);
  }
  assert.deepEqual(formationPositions('4-4-4'),formationPositions('4-4-2'));
});

test('formationDiagram liefert elf Spieler mit Nummern 1 bis 11 und keine Pfeile',()=>{
  const d=formationDiagram('4-3-3');
  assert.equal(d.objects.length,11);
  assert.deepEqual(d.objects.map(o=>o.label),['1','2','3','4','5','6','7','8','9','10','11']);
  assert.ok(d.objects.every(o=>o.kind==='player'&&o.team===1));
  assert.equal(d.arrows.length,0);
});

test('withFormation verschiebt Plaetze und behaelt Bezeichnungen',()=>{
  const slots=formationPositions('4-4-2').map((p,i)=>({...p,label:i===0?'Max':''}));
  const next=withFormation('3-5-2',slots);
  assert.equal(next.length,11);
  assert.equal(next[0].label,'Max');
  assert.deepEqual(next.map(s=>({x:s.x,y:s.y})),formationPositions('3-5-2'));
});

test('normalizeSlots liefert auch bei kaputten Daten elf gueltige Plaetze',()=>{
  for(const bad of [null,'x',[],{},{x:1},[{x:999,y:-5,label:123}]]){
    const slots=normalizeSlots(bad);
    assert.equal(slots.length,11);
    assert.ok(slots.every(s=>Number.isInteger(s.x)&&s.x>=0&&s.x<=100&&Number.isInteger(s.y)&&s.y>=0&&s.y<=100));
    assert.ok(slots.every(s=>typeof s.label==='string'&&s.label.length<=20));
  }
});

test('normalizeBoardInput prueft Name, Formation, Mannschaft und Zeichnung',()=>{
  const ok=normalizeBoardInput({name:'  Spielzug A  ',formation:'4-4-2',teamId:null,diagram:{objects:[{x:10,y:20,label:'A',kind:'player',team:1}],arrows:[]}});
  assert.equal(ok.ok,true);
  assert.equal(ok.value.name,'Spielzug A');
  assert.equal(ok.value.teamId,null);
  assert.equal(ok.value.diagram.objects.length,1);
  assert.deepEqual(normalizeBoardInput({name:'   ',formation:'4-4-2',diagram:{}}),{ok:false,error:TACTIC_MESSAGES.name});
  assert.deepEqual(normalizeBoardInput({name:'X'.repeat(81),formation:'4-4-2',diagram:{}}),{ok:false,error:TACTIC_MESSAGES.name});
  assert.deepEqual(normalizeBoardInput({name:'X',formation:'5-5-5',diagram:{}}),{ok:false,error:TACTIC_MESSAGES.formation});
  assert.deepEqual(normalizeBoardInput({name:'X',formation:'4-4-2',diagram:null}),{ok:false,error:TACTIC_MESSAGES.diagram});
  assert.deepEqual(normalizeBoardInput({name:'X',formation:'4-4-2',teamId:'nope',diagram:{}}),{ok:false,error:TACTIC_MESSAGES.team});
  assert.deepEqual(normalizeBoardInput(null),{ok:false,error:TACTIC_MESSAGES.name});
});

test('normalizeLineupInput verlangt genau elf Plaetze und kuerzt Bezeichnungen',()=>{
  const slots=Array.from({length:11},(_,i)=>({x:10+i,y:20,label:'A'.repeat(30)}));
  const ok=normalizeLineupInput({name:'Startelf',formation:'4-4-2',teamId:'',slots});
  assert.equal(ok.ok,true);
  assert.equal(ok.value.teamId,null);
  assert.equal(ok.value.slots.length,11);
  assert.equal(ok.value.slots[0].label.length,20);
  assert.deepEqual(normalizeLineupInput({name:'Startelf',formation:'4-4-2',slots:slots.slice(0,10)}),{ok:false,error:TACTIC_MESSAGES.slots});
  assert.deepEqual(normalizeLineupInput({name:'Startelf',formation:'4-4-2',slots:'x'}),{ok:false,error:TACTIC_MESSAGES.slots});
});
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag sehen**

Run: `node --import tsx --test tests/tactics.test.mjs`
Expected: FAIL mit „Cannot find module '../shared/tactics.mjs'“.

- [ ] **Step 3: `shared/tactics.mjs` implementieren**

Exporte wie im Interfaces-Block. `FORMATIONS` intern als Objekt je Formation mit 11 `{x,y}`; Torwart links (`x≈8`, `y=50`), Angriff nach rechts; konkrete Koordinaten frei wählbar, solange 11 verschiedene ganzzahlige Punkte in 0–100 je Formation entstehen. `formationDiagram` baut über `normalizeDiagram`. `normalizeSlots` füllt fehlende Plätze aus `formationPositions('4-4-2')` und klemmt/säubert wie `shared/diagram-edit.mjs`. `normalizeBoardInput`/`normalizeLineupInput` liefern die Fehlerobjekte aus dem Test, Zeichnung über `normalizeDiagram`.

- [ ] **Step 4: Test grün**

Run: `node --import tsx --test tests/tactics.test.mjs`
Expected: PASS, 6 Tests.

- [ ] **Step 5: Commit**

```bash
git add shared/tactics.mjs tests/tactics.test.mjs
git commit -m "Taktik: gemeinsame Formationen und Eingabepruefung"
```

---

### Task 2: Datenbanktabellen `tactic_boards` und `lineups` mit RLS

**Files:**
- Create: `supabase/migrations/20261227120000_tactics.sql`
- Create: `tests/tactics.sql`
- Modify: `scripts/database-schema.mjs` (Migrationsliste der frischen Installation)
- Modify: `tests/database.test.mjs` (SQL-Prüfliste)

**Interfaces:**
- Consumes: `private.team_workspace(uuid)`, `private.is_team_coach(uuid)`, `private.is_workspace_admin(uuid)`, `public.memberships`, `public.teams`, `public.workspaces` (alle vorhanden).
- Produces: Tabellen `public.tactic_boards(id, workspace_id, created_by, name, team_id, formation, diagram, created_at, updated_at)` und `public.lineups(id, workspace_id, created_by, name, team_id, formation, slots, created_at, updated_at)`.

- [ ] **Step 1: `tests/tactics.sql` schreiben (failing)**

Aufbau und Nutzer wie `tests/plan-sharing.sql` (Inhaber, Coach A für U13, Coach B für U15, Spieler in U13). Prüfungen:
- Coach A legt ein Brett für U13 an (`test.board_shared`) und eine Aufstellung ohne Mannschaft (`test.lineup_private`).
- Coach B (fremde Mannschaft) sieht `test.board_shared` nicht und `test.lineup_private` nicht; ein `insert` mit `team_id = team_a` durch Coach B schlägt fehl (`raise exception` wie in `plan-sharing.sql`).
- Coach B kann `update public.tactic_boards set name='x' where id=test.board_shared` ausführen, ohne Zeile zu treffen (count 0 danach unverändert), und `delete` trifft keine Zeile.
- Löscht der Inhaber die Mannschaft U13 danach testweise (`delete from public.teams where id=team_a`, danach neu anlegen oder Prüfung vor dem Löschen einschieben), bleibt das Brett erhalten, `team_id` ist `null`, Coach A sieht es weiter, Coach B nicht.
- Spieler sieht `test.board_shared` nicht.
- Inhaber (Admin) sieht beide.
- Coach A sieht eigenes Brett; Einfügen mit 11 Plätzen in `lineups` klappt; `insert` mit 10 Plätzen in `slots` wirft einen Constraint-Fehler (`check`), mit `formation='5-5-5'` ebenso.
- `rollback;` am Ende.

- [ ] **Step 2: Testlauf, Fehlschlag sehen**

Run: `node --test tests/database.test.mjs`
Expected: FAIL, „relation public.tactic_boards does not exist“ (oder Migrationsliste prüft fehlenden Eintrag).

- [ ] **Step 3: Migration schreiben**

```sql
-- Taktikboard und Aufstellung. Sichtbarkeit wie training_plans:
-- Ersteller schreibt; Trainer derselben Mannschaft und Vereinsadmins lesen;
-- ohne Mannschaft privat. Eintraege gehoeren der Person (Kontoloeschung kaskadiert).
create table public.tactic_boards (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id),
 created_by uuid not null references auth.users(id) on delete cascade,
 name text not null check(char_length(name) between 1 and 80),
 team_id uuid references public.teams(id) on delete set null,
 formation text not null check(formation in ('4-4-2','4-3-3','3-5-2','4-2-3-1')),
 diagram jsonb not null check(jsonb_typeof(diagram)='object'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index tactic_boards_team_updated on public.tactic_boards(team_id,updated_at desc);
create index tactic_boards_workspace_owner on public.tactic_boards(workspace_id,created_by,updated_at desc);

create table public.lineups (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id),
 created_by uuid not null references auth.users(id) on delete cascade,
 name text not null check(char_length(name) between 1 and 80),
 team_id uuid references public.teams(id) on delete set null,
 formation text not null check(formation in ('4-4-2','4-3-3','3-5-2','4-2-3-1')),
 slots jsonb not null check(jsonb_typeof(slots)='array' and jsonb_array_length(slots)=11),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index lineups_team_updated on public.lineups(team_id,updated_at desc);
create index lineups_workspace_owner on public.lineups(workspace_id,created_by,updated_at desc);

alter table public.tactic_boards enable row level security;
alter table public.lineups enable row level security;
grant select,insert,delete on public.tactic_boards,public.lineups to authenticated;
grant update(name,team_id,formation,diagram,updated_at) on public.tactic_boards to authenticated;
grant update(name,team_id,formation,slots,updated_at) on public.lineups to authenticated;
```

Danach für beide Tabellen je vier Policies (`*_read`, `*_create`, `*_update`, `*_delete`) mit exakt dem Wortlaut der Policies `plan_read`, `plan_create`, `plan_update`, `plan_delete` aus `20261206160000_plan_team_sharing.sql` und `20261112211629_add_workspace_foundation.sql` (nur Tabellenname und `payload` gegen `diagram` bzw. `slots` getauscht; die `update`-Policies prüfen `created_by` in `using` und `with check` wie `plan_update`). Kein Trigger; `updated_at` setzt der Worker.

- [ ] **Step 4: Registrierung in den Prüflisten**

`scripts/database-schema.mjs`: Pfad `'supabase/migrations/20261227120000_tactics.sql'` in dieselbe Liste wie die Scouting-Migration aufnehmen. `tests/database.test.mjs`: `'tactics.sql'` in die SQL-Liste aufnehmen.

- [ ] **Step 5: Datenbanktests grün**

Run: `node --test tests/database.test.mjs`
Expected: PASS, alle „Postgres security regression“-Tests grün, inklusive `tactics.sql`.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20261227120000_tactics.sql tests/tactics.sql scripts/database-schema.mjs tests/database.test.mjs
git commit -m "Taktik: Tabellen tactic_boards und lineups mit RLS"
```

---

### Task 3: Kontolöschung und Datenexport

**Files:**
- Create: `supabase/migrations/20261227121000_tactics_account.sql`
- Modify: `tests/account-purge.sql`, `tests/user-data-export.sql`
- Modify: `scripts/database-schema.mjs`, `tests/database.test.mjs` (neue Migration in beide Listen)

**Interfaces:**
- Consumes: `public.purge_account_data(uuid)` aus `20261219000000_account_hard_delete.sql`, `public.export_user_data(uuid)` aus `20261218233000_user_data_export.sql`.
- Produces: beide Funktionen kennen `tactic_boards` und `lineups`.

- [ ] **Step 1: Failing-Erweiterung der SQL-Tests**

In `tests/account-purge.sql`: für das zu löschende Konto vor dem Aufruf je ein Brett und eine Aufstellung einfügen (Coach A, U13, gültige Formation/Plätze), nach `purge_account_data` prüfen: `count(*)=0` in beiden Tabellen und `v_counts` enthält `tactic_boards` und `lineups` (so wie der Test schon `training_plans` prüft). In `tests/user-data-export.sql`: zwei Einträge einfügen und prüfen, dass der Export `tacticBoards` und `lineups` als Arrays mit dem jeweiligen Namen enthält.

- [ ] **Step 2: Testlauf, Fehlschlag sehen**

Run: `node --test tests/database.test.mjs`
Expected: FAIL in `account-purge.sql` bzw. `user-data-export.sql`.

- [ ] **Step 3: Migration schreiben**

`create or replace function public.purge_account_data(p_user uuid)` mit dem vollständigen Körper aus `20261219000000_account_hard_delete.sql` (Signatur, Rückgabetyp und Rechte `revoke`/`grant` identisch übernehmen), direkt nach dem `training_plans`-Block ergänzt:

```sql
  -- 3b. Persoenliche Taktikbretter und Aufstellungen
  delete from public.tactic_boards where created_by=p_user;
  get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('tactic_boards',n);
  delete from public.lineups where created_by=p_user;
  get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('lineups',n);
```

`create or replace function public.export_user_data(p_user uuid)` mit dem vollständigen Körper aus `20261218233000_user_data_export.sql`, im JSON-Ergebnis neben dem Einheiten-Abschnitt:

```sql
     'tacticBoards',(select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'teamId',b.team_id,'formation',b.formation,'diagram',b.diagram,'createdAt',b.created_at,'updatedAt',b.updated_at) order by b.created_at,b.id),'[]'::jsonb) from public.tactic_boards b where b.created_by=p_user),
     'lineups',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'name',l.name,'teamId',l.team_id,'formation',l.formation,'slots',l.slots,'createdAt',l.created_at,'updatedAt',l.updated_at) order by l.created_at,l.id),'[]'::jsonb) from public.lineups l where l.created_by=p_user),
```

Rechte (`revoke execute ... from public; grant execute ... to service_role` oder wie in der Quellmigration) mit übernehmen. Reihenfolge im Export-JSON ist frei, die Namen `tacticBoards` und `lineups` sind verbindlich.

- [ ] **Step 4: Registrierung und Testlauf**

Neue Migration in `scripts/database-schema.mjs` und (falls dort als Datei geführt) in `tests/database.test.mjs` aufnehmen. Run: `node --test tests/database.test.mjs` und `node --import tsx --test tests/account.test.mjs tests/user-data-export.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261227121000_tactics_account.sql tests/account-purge.sql tests/user-data-export.sql scripts/database-schema.mjs tests/database.test.mjs
git commit -m "Taktik: Kontoloeschung und Datenexport um Bretter und Aufstellungen erweitern"
```

---

### Task 4: Worker-API `/api/tactics/...`

**Files:**
- Create: `worker/tactics.mjs`
- Create: `tests/tactics-api.test.mjs`
- Modify: `worker/api.mjs`

**Interfaces:**
- Consumes: `cloudContext`, `cloudQuery` aus `worker/storage.mjs`; `isUuid` aus `shared/events.mjs`; `normalizeBoardInput`, `normalizeLineupInput` aus `shared/tactics.mjs`.
- Produces:
  - `export async function tacticsApi(request: Request): Promise<Response>`
  - Routen: `/api/tactics/boards` und `/api/tactics/lineups`; Einzeleintrag über Query `?id=<uuid>`; `PUT` mit `id` im Body; `DELETE` mit `?id=`.
  - Antworten: Liste `{boards:[...]}` bzw. `{lineups:[...]}`; Eintrag `{board:{...}}` bzw. `{lineup:{...}}`; Löschen `{ok:true}`.
  - Listeneintrag `{id,name,teamId,teamName,formation,updatedAt,createdBy,isOwner}`; Einzeleintrag zusätzlich `diagram` (Brett) bzw. `slots` (Aufstellung).
  - Fehlertexte (exakt): 403 Spieler `'Dieser Bereich ist Trainern vorbehalten.'`; 403 Team `'Keine Berechtigung für diese Mannschaft.'`; 404 `'Eintrag nicht gefunden.'`; 403 Nicht-Ersteller `'Nur der Ersteller kann diesen Eintrag ändern.'`; 503 Schema fehlt `'Taktik ist noch nicht freigeschaltet.'`; 413 `'Anfrage zu groß.'`; 405 `'Methode nicht erlaubt.'`; 403 Origin `'Anfrage nicht erlaubt.'`; Schreibfehler sonst 500 `'Taktik konnte nicht gespeichert werden. Bitte erneut versuchen.'`.

- [ ] **Step 1: Failing-Test schreiben (`tests/tactics-api.test.mjs`)**

Stub wie `tests/scouting.test.mjs` (Auth `/auth/v1/user`, `memberships`, `team_members`, `teams`, dazu `/rest/v1/tactic_boards` und `/rest/v1/lineups` mit GET/POST/PATCH/DELETE). Anfragen mit `origin`, `cookie: '__Host-trainer-access=token'`, `x-workspace-id: ws`. Tests:
- `GET /api/tactics/boards` als Trainer: Liste wird mit `isOwner: true` für eigene und `isOwner: false` für fremde Zeile geliefert, `teamName` aus `teams` gesetzt, `diagram` fehlt in der Liste.
- `GET /api/tactics/boards?id=<uuid>` als Trainer auf fremdes geteiltes Brett (Stub liefert Zeile): `board.diagram` vorhanden, `isOwner:false`; fehlt die Zeile (Stub `getRows:[]`): 404 `'Eintrag nicht gefunden.'`.
- `POST /api/tactics/boards` mit Name mit Leerzeichen, `teamId: teamA` (coached), `formation:'4-4-2'`, `diagram:{objects:[],arrows:[]}`: Stub prüft gesendeten Body `{workspace_id:ws,created_by:'user-a',name:'Spielzug',team_id:teamA,formation:'4-4-2',diagram:{...}}` und Antwort `{board:{...}}`.
- `POST` mit `teamId: teamB` (nicht coached): 403 `'Keine Berechtigung für diese Mannschaft.'`, kein Insert.
- `POST` mit leerem Namen: 400 `'Bitte einen Namen mit höchstens 80 Zeichen angeben.'`; mit `formation:'5-5-5'`: 400 `'Bitte eine Formation wählen.'`; mit `diagram:'x'`: 400 `'Die Zeichnung fehlt.'`; mit 20001 Zeichen Rumpf: 413 `'Anfrage zu groß.'` (Review Focus 1).
- `POST /api/tactics/lineups` mit 10 Plätzen: 400 `'Die Aufstellung braucht genau 11 Plätze.'`.
- `PUT /api/tactics/boards` auf fremdes Brett (`created_by:'user-b'`): 403 `'Nur der Ersteller kann diesen Eintrag ändern.'`, kein PATCH.
- `PUT` auf eigenes: Body enthält `updated_at` (ISO) und die neuen Felder; Antwort `{board}`.
- `DELETE /api/tactics/boards?id=` auf fremdes: 403; auf eigenes: `{ok:true}`, DELETE abgesetzt.
- Rolle `player` (Stub `role:'player'`): jeder Aufruf 403 `'Dieser Bereich ist Trainern vorbehalten.'`; zusätzlich über `api()` aus `worker/api.mjs` mit `pathname `/api/tactics/boards``: 403.
- Tabelle fehlt (`PGRST205` beim GET): 503 `'Taktik ist noch nicht freigeschaltet.'`.
- `POST` mit `origin` ungleich eigener Origin: 403 `'Anfrage nicht erlaubt.'`.

- [ ] **Step 2: Test laufen lassen, Fehlschlag sehen**

Run: `node --import tsx --test tests/tactics-api.test.mjs`
Expected: FAIL, Modul `../worker/tactics.mjs` fehlt.

- [ ] **Step 3: `worker/tactics.mjs` implementieren**

Eine Tabelle `KINDS` mit `boards: {table:'tactic_boards', payloadKey:'diagram', listKey:'boards', itemKey:'board', normalize:normalizeBoardInput}` und `lineups: {table:'lineups', payloadKey:'slots', listKey:'lineups', itemKey:'lineup', normalize:normalizeLineupInput}`. Ablauf je Anfrage: Methode prüfen (GET/POST/PUT/DELETE), Pfad auf eines der beiden Kinds abbilden (sonst 404), Schreibmethoden nur mit `sameOrigin`; `cloudContext(request)` (Fehler `'Bitte anmelden.'` → 401, sonst 403); `ctx.role==='player'` → 403 Spielertext; schreibbare Teams laden: `teams?workspace_id=eq.<ws>&select=id,name` und `team_members?user_id=eq.<ctx.user.id>&role=eq.coach&select=team_id`; bei `['owner','admin'].includes(ctx.role)` alle Teams, sonst die gecoachten. `teamName` aus dieser Map (fehlt sie: `null`). Body lesen mit Limit 20000. Anlegen/Ändern: Normalisierung, `teamId` gegen schreibbare Teams, `updated_at: new Date().toISOString()` beim PATCH, `Prefer`-Standard von `cloudQuery`. Sichtbarkeit und Rechte prüft die Datenbank; der Worker prüft vor `PUT`/`DELETE` per GET, ob die Zeile sichtbar ist (404) und ob `created_by` der Nutzer ist (403). Datenbankfehler über `missingSchema` (Codes `PGRST202`,`PGRST205`,`42P01`,`42883`) → 503, `42501` → 403 Teamtext, sonst Logger + 500 Schreibfehlertext. Antworten wie im Interfaces-Block, `Cache-Control: no-store`.

- [ ] **Step 4: `worker/api.mjs` anbinden**

Import `import {tacticsApi} from './tactics.mjs';` und in der Kette nach `await verifiedUser(request)` vor den Vereinsrouten: `if(url.pathname==='/api/tactics'||url.pathname.startsWith('/api/tactics/'))return tacticsApi(request);`.

- [ ] **Step 5: Tests grün**

Run: `node --import tsx --test tests/tactics-api.test.mjs tests/api.test.mjs`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add worker/tactics.mjs worker/api.mjs tests/tactics-api.test.mjs
git commit -m "Taktik-API: Bretter und Aufstellungen speichern, lesen, loeschen"
```

---

### Task 5: Designer-Entwürfe (zwei Richtungen, Benni wählt)

**Files:**
- Create: `docs/03-design/taktik-mock-a.html`, `docs/03-design/taktik-mock-b.html`, Screenshots bei 390 px und 1280 px, `docs/03-design.md` (gewählte Richtung, drei Sätze je Entwurf)

**Interfaces:**
- Consumes: `docs/superpowers/specs/2026-12-27-taktikseite-design.md`, vorhandene Optik `src/components/AppShell.jsx`, `DiagramEditor.jsx`, `SavedPlans.jsx`.
- Produces: `docs/03-design.md` mit gewähltem Entwurf und den übernommenen Farb-/Abstands-/Komponentenregeln.

- [ ] **Step 1: Designer-Profil im Projektordner starten**

Run: `cd /opt/data/workspace/Taktelio && timeout 600 hermes -p designer -z "$(cat docs/auftrag-designer-taktik.md)" > docs/designer.log 2>&1` (Auftrag vorher als Datei anlegen: zwei eigenständige Entwürfe für Taktikseite mit Reitern, Liste, Brett-Editor und Aufstellung, mobil 390 und Desktop 1280, Skills `frontend-design`, `claude-design`, `popular-web-designs`, `accessibility`, `web-quality-audit`; IDs/Verhalten aus dem Designdokument; keine neuen Abhängigkeiten, keine externen Webfonts, Kontrast ≥ 4.5:1, Fokus sichtbar, Touch-Ziele ≥ 44 px, 320 px ohne horizontales Scrollen; Ablage `docs/03-design/`).
Expected: zwei Mocks plus Screenshots, Log ohne Fehler.

- [ ] **Step 2: Benni wählt**

Beide Mocks im Browser ansehen, Benni zeigt auf einen, Ergebnis in `docs/03-design.md` festhalten (Richtung, Unterschiede, übernommene Regeln). Erst danach Tasks 6–10 gestalten.

- [ ] **Step 3: Commit**

```bash
git add docs/03-design docs/03-design.md docs/designer.log
git commit -m "Design Taktikseite: zwei Entwuerfe und Auswahl"
```

---

### Task 6: `DiagramEditor` um Rückgängig und `showCaption` erweitern

**Files:**
- Modify: `src/components/DiagramEditor.jsx`
- Create: `tests/diagram-editor-ui.test.mjs`

**Interfaces:**
- Consumes: bestehende Props `{value,onChange,captionLabel,className}`.
- Produces: `DiagramEditor({value,onChange,captionLabel='Bildunterschrift',className='',showCaption=true})`; neuer Knopf `Rückgängig` (`aria-label="Rückgängig"`, Icon `Undo2`), Verlauf maximal 30 Zustände, `showCaption={false}` blendet das Feld `Bildunterschrift` aus. Bestehende Aufrufer in `Training.jsx` und `ExerciseForm.jsx` bleiben unverändert.

- [ ] **Step 1: Failing-Test schreiben (`tests/diagram-editor-ui.test.mjs`)**

JSDOM-Setup wie `tests/scouting-ui.test.mjs`, Import des Editors. Tests:
- Mit `value={{caption:'',objects:[{x:10,y:20,label:'A',kind:'player',team:1}],arrows:[]}}`, `globalThis.confirm=()=>true`: Klick auf `Leeren` → `onChange` mit `objects:[]`; danach Klick auf `Rückgängig` → `onChange` mit dem vorherigen Objekt (Review: Verlauf nimmt jede Änderung auf).
- `showCaption={false}`: `queryByLabelText('Bildunterschrift')` ist `null`; ohne Prop vorhanden.
- `Rückgängig` ist ohne Verlauf `disabled`.

- [ ] **Step 2: Test laufen lassen, Fehlschlag sehen**

Run: `node --import tsx --test tests/diagram-editor-ui.test.mjs`
Expected: FAIL (`Rückgängig` nicht gefunden).

- [ ] **Step 3: Editor erweitern**

In `DiagramEditor`: Prop `showCaption=true`; `const history=useRef([])`; `change(next)` legt `normalizeDiagram(diagram)` vorher ab (`if(history.current.length>=30)history.current.shift()`), dann `onChange?.(next)`; `undo()` nimmt letzten Eintrag, ruft `onChange(last)` und leert, wenn `history.current` leer. Knopf im Aktionsbereich neben `Pfeil zurück` und `Leeren`: `<Button type="button" variant="ghost" size="xs" disabled={!history.current.length} aria-label="Rückgängig" onClick={undo}><Undo2/>Rückgängig</Button>`. `history.current.length` in einem State spiegeln (`const [canUndo,setCanUndo]=useState(false)`), damit der Knopf umschaltet. Caption-Block nur rendern, wenn `showCaption`.

- [ ] **Step 4: Tests grün, bestehende Tests unverändert grün**

Run: `node --import tsx --test tests/diagram-editor-ui.test.mjs tests/plan-edit.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/DiagramEditor.jsx tests/diagram-editor-ui.test.mjs
git commit -m "Diagramm-Editor: Rueckgaengig und Bildunterschrift abschaltbar"
```

---

### Task 7: Export und Druck (`src/lib/tactic-export.js`)

**Files:**
- Create: `src/lib/tactic-export.js`
- Create: `tests/tactic-export.test.mjs`
- Modify: `src/index.css` (Druckregel für `.tactic-print`)

**Interfaces:**
- Consumes: `normalizeDiagram` aus `shared/diagram-edit.mjs`.
- Produces:
  - `boardSvg({title, subtitle, diagram}): string` — eigenständiges SVG `viewBox="0 0 640 480" width="1280" height="960"`, Rasen `#0b2f1f`, Linien `#c6f24e`, Spieler weiß (Team 1) / `#c6f24e` (Team 2), Pfeile weiß (Pass gestrichelt, Laufweg durchgezogen), Titel und Untertitel oben.
  - `lineupSvg({title, subtitle, slots}): string` — gleiche Optik, 11 Plätze als Kreise mit Bezeichnung.
  - `tacticFilename(name, iso = new Date().toISOString()): string` — `taktik-<slug>-<JJJJ-MM-TT>.png`; Slug klein, `ä→ae ö→oe ü→ue ß→ss`, sonst Nicht-Alphanumerisches zu `-`, getrimmt, max. 40 Zeichen, leer → `taktik`.
  - `async sharePng(svg, filename): Promise<'shared'|'downloaded'|'cancelled'>` — SVG als data-URL in `Image`, auf Canvas 1280×960, `toBlob('image/png')`; mit `navigator.canShare?.({files})` → `navigator.share`, `AbortError` → `'cancelled'`; sonst `<a download>` → `'downloaded'`.
  - `printSvg(svg): void` — hängt `<div class="tactic-print">` mit SVG an `document.body`, ruft `window.print()`, entfernt es bei `afterprint` und spätestens nach 2000 ms.

- [ ] **Step 1: Failing-Test schreiben**

```js
// tests/tactic-export.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {boardSvg,lineupSvg,tacticFilename} from '../src/lib/tactic-export.js';

test('boardSvg enthaelt Titel, Untertitel, Objekte, Pfeile und maskiert Sonderzeichen',()=>{
  const svg=boardSvg({title:'Spielzug <A> & B',subtitle:'U13 · 4-4-2',diagram:{caption:'',objects:[{x:10,y:20,label:'Stürmer',kind:'player',team:1},{x:50,y:50,label:'',kind:'cone',team:0}],arrows:[{x1:10,y1:20,x2:80,y2:40,kind:'pass'},{x1:10,y1:20,x2:60,y2:60,kind:'run'}]}});
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('Spielzug &lt;A&gt; &amp; B'));
  assert.ok(svg.includes('U13 · 4-4-2'));
  assert.ok(svg.includes('Stürmer'));
  assert.equal((svg.match(/stroke-dasharray/g)||[]).length,1);
  assert.ok(!svg.includes('<script'));
});

test('lineupSvg zeigt elf Plaetze mit Bezeichnungen',()=>{
  const slots=Array.from({length:11},(_,i)=>({x:10+i*7,y:30+i,label:i===0?'Tor':'P'+(i+1)}));
  const svg=lineupSvg({title:'Startelf',subtitle:'U13 · 4-4-2',slots});
  assert.ok(svg.includes('Startelf'));
  assert.ok(svg.includes('>Tor<'));
  assert.ok(svg.includes('>P11<'));
  assert.equal((svg.match(/<circle/g)||[]).length>=11,true);
});

test('tacticFilename macht einen sauberen Dateinamen mit Datum',()=>{
  assert.equal(tacticFilename('Spielzug Übung / A','2026-12-27T10:00:00.000Z'),'taktik-spielzug-uebung-a-2026-12-27.png');
  assert.equal(tacticFilename('   ','2026-12-27T10:00:00.000Z'),'taktik-2026-12-27.png');
  assert.equal(tacticFilename('ß','2026-12-27T10:00:00.000Z'),'taktik-ss-2026-12-27.png');
});

test('sharePng faellt ohne navigator.share auf Download zurueck und meldet Abbruch',async()=>{
  let clicked=0;
  globalThis.document={createElement:tag=>tag==='canvas'?{width:0,height:0,getContext:()=>({drawImage(){}}),toBlob:cb=>cb(new Blob(['x'],{type:'image/png'}))}:{click(){clicked++},setAttribute(){}},body:{appendChild(){},removeChild(){}}};
  globalThis.Image=class{set src(v){queueMicrotask(()=>this.onload?.())}};
  Object.defineProperty(globalThis,'navigator',{value:{},configurable:true});
  const {sharePng}=await import('../src/lib/tactic-export.js');
  assert.equal(await sharePng('<svg xmlns="http://www.w3.org/2000/svg"/>','taktik-x.png'),'downloaded');
  assert.equal(clicked,1);
  Object.defineProperty(globalThis,'navigator',{value:{canShare:()=>true,share:()=>Promise.reject(Object.assign(Error('abort'),{name:'AbortError'}))},configurable:true});
  assert.equal(await sharePng('<svg xmlns="http://www.w3.org/2000/svg"/>','taktik-x.png'),'cancelled');
});
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag sehen**

Run: `node --import tsx --test tests/tactic-export.test.mjs`
Expected: FAIL, Modul fehlt.

- [ ] **Step 3: Implementieren**

Module wie im Interfaces-Block; `escapeXml` ersetzt `& < > " '`. Feldgeometrie wie `DiagramEditor` (`440 × 280`, Paddings 20, Umrechnung `x*4`, `y*2.4`) in einen `<g transform="translate(...)">`-Block gesetzt. `sharePng`: `Image` mit `src=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))` oder data-URL; `canvas.getContext('2d').drawImage`; `canvas.toBlob` als Promise; `navigator.canShare?.({files:[file]})` nur aufrufen, wenn `navigator.share` existiert. `index.css` in einem `@media print`-Block: `body *{visibility:hidden}` und `.tactic-print,.tactic-print *{visibility:visible}` und `.tactic-print{position:absolute;inset:0;margin:0;background:#fff}`.

- [ ] **Step 4: Test grün**

Run: `node --import tsx --test tests/tactic-export.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/tactic-export.js tests/tactic-export.test.mjs src/index.css
git commit -m "Taktik: SVG-Export, PNG-Teilen mit Fallback und Druckansicht"
```

---

### Task 8: Brett-Editor (`TacticBoardEditor.jsx`)

**Files:**
- Create: `src/components/TacticBoardEditor.jsx`
- Create: `tests/tactics-ui.test.mjs` (Brett-Teil)

**Interfaces:**
- Consumes: `DiagramEditor` (Task 6), `shared/tactics.mjs` (`TACTIC_FORMATIONS`, `formationDiagram`, `normalizeBoardInput`), `src/lib/api.js` `apiFetch`, `src/lib/toast.js` `notify`, `src/lib/tactic-export.js` (Task 7), shadcn `Button`, `Input`, `Label`, `NativeSelect`, `Card`.
- Produces: `export default function TacticBoardEditor({workspaceId, teams = [], initial = null, onSaved, onBack})`; `initial` = `{id?, name, teamId, formation, diagram}` oder `null`; `onSaved(entry)` erhält `data.board` der API.

- [ ] **Step 1: Failing-Test schreiben (Brett-Teil in `tests/tactics-ui.test.mjs`)**

JSDOM/RTL wie `tests/scouting-ui.test.mjs`; `globalThis.fetch`-Stub, der `POST /api/tactics/boards` mit `{board:{id:'b1',name:'Spielzug',...}}` und `PUT` ebenso beantwortet und die Aufrufe protokolliert. Tests:
- `initial={null}`: Eingabefeld „Name“ ausfüllen, „Speichern“ klicken → genau ein `POST /api/tactics/boards`, Body enthält `name:'Spielzug'`, `formation:'4-4-2'`, `teamId:null`, `diagram.objects` als Array; `onSaved` mit dem Brett.
- Leerer Name: `notify`-Fehlertext `'Bitte einen Namen mit höchstens 80 Zeichen angeben.'` sichtbar, kein `fetch`.
- `initial` mit `id`: „Speichern“ sendet `PUT` mit `id` im Body.
- Formationswechsel auf `4-3-3` mit leerer Zeichnung: keine Rückfrage, Zählertext enthält `11/60` (Review Focus 4: kaputte Anfangswerte wie `formation:'unbekannt'` werden ohne Absturz als `4-4-2` angezeigt).
- „Drucken“ bei gestubbtem `globalThis.print` (Zähler): `print` wird aufgerufen und ein Element mit Klasse `tactic-print` samt `<svg` steckt im DOM.

- [ ] **Step 2: Test laufen lassen, Fehlschlag sehen**

Run: `node --import tsx --test tests/tactics-ui.test.mjs`
Expected: FAIL, Modul fehlt.

- [ ] **Step 3: Komponente implementieren**

Zustand: `name`, `teamId` (`''` = keine), `formation` (Start: `initial?.formation` falls in `TACTIC_FORMATIONS`, sonst `'4-4-2'`), `diagram` (`normalizeDiagram(initial?.diagram)`), `editorKey` (Zähler), `saved`-Marker für Dirty-Vergleich. Aufbau: Kopfzeile mit Zurück-Knopf (`aria-label="Zurück zur Liste"`), `Input` „Name“ (`maxLength={80}`), `NativeSelect` „Mannschaft“ (Option `''` „Keine Mannschaft“, dann `teams`), `NativeSelect` „Formation“ (`TACTIC_FORMATIONS`). Formationswechsel: wenn `diagram.objects.length || diagram.arrows.length` → `confirm('Zeichnung durch die Formation ersetzen?')`, bei Abbruch Auswahl zurücksetzen; sonst `setDiagram(formationDiagram(formation))`, `setEditorKey(k=>k+1)` (Verlauf startet leer). Editor: `<DiagramEditor key={editorKey} value={diagram} onChange={setDiagram} showCaption={false}/>`. Aktionen (`min-h-11`): „Speichern“ (`normalizeBoardInput`, bei `!ok` `notify.error(error)`, sonst `apiFetch('/api/tactics/boards',{workspaceId,method:initial?.id?'PUT':'POST',body:{...(initial?.id?{id:initial.id}:{}) ,name:value.name,teamId:value.teamId,formation:value.formation,diagram:value.diagram}})` → `notify.success('Taktikboard gespeichert.')`, `onSaved(data.board)`; Fehler `notify.error(error.message)`), „Teilen“ (`boardSvg({title:name||'Taktikboard',subtitle:[teamName,formation,new Date().toLocaleDateString('de-DE')].filter(Boolean).join(' · '),diagram})`, `sharePng`, Ergebnis `'cancelled'` ohne Meldung, sonst `notify.success('Bild erstellt.')`), „Drucken“ (`printSvg`). Zurück bei ungespeicherten Änderungen: `confirm('Änderungen verwerfen?')`.

- [ ] **Step 4: Tests grün**

Run: `node --import tsx --test tests/tactics-ui.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/TacticBoardEditor.jsx tests/tactics-ui.test.mjs
git commit -m "Taktikboard-Editor: Name, Mannschaft, Formation, Speichern und Teilen"
```

---

### Task 9: Aufstellungs-Editor (`LineupEditor.jsx`)

**Files:**
- Create: `src/components/LineupEditor.jsx`
- Modify: `tests/tactics-ui.test.mjs` (Aufstellungs-Teil)

**Interfaces:**
- Consumes: `shared/tactics.mjs` (`TACTIC_FORMATIONS`, `formationPositions('4-4-2')` als Start, `withFormation`, `normalizeSlots`, `normalizeLineupInput`), `apiFetch` (`/api/teams/roster?teamId=<id>` liefert `{members:[{userId,name,...}]}`), `tactic-export.js` (`lineupSvg`, `sharePng`, `printSvg`, `tacticFilename`), `notify`, UI-Bausteine wie Task 8.
- Produces: `export default function LineupEditor({workspaceId, teams = [], initial = null, onSaved, onBack})`; `initial` = `{id?, name, teamId, formation, slots}` oder `null`; `onSaved(entry)` erhält `data.lineup`.

- [ ] **Step 1: Failing-Test ergänzen**

Tests:
- `initial={null}`: Feld zeigt 11 Kreise (SVG `aria-label="Spielfeld Aufstellung"`), „Speichern“ mit Name sendet `POST /api/tactics/lineups` mit `slots.length===11`.
- Mannschaft wählen (fetch-Stub liefert `roster` mit `members:[{name:'Anna'}]`): Kader-Auswahl „Aus Kader“ erscheint, Wahl setzt die Bezeichnung des gewählten Platzes auf `'Anna'`.
- Formationswechsel `4-3-3` bei beschriftetem Platz 1: `confirm` wird aufgerufen (Stub zählt Aufrufe), Bezeichnung bleibt danach erhalten, Koordinaten entsprechen `formationPositions('4-3-3')` (Review Focus 4: `initial.slots` mit 3 oder kaputten Einträgen wird über `normalizeSlots` auf 11 gebracht, kein Absturz).
- Leere/zu lange Bezeichnung wird auf 20 Zeichen gekürzt; Name leer → Fehlertext wie Task 8, kein `fetch`.

- [ ] **Step 2: Test laufen lassen, Fehlschlag sehen**

Run: `node --import tsx --test tests/tactics-ui.test.mjs`
Expected: FAIL, Modul fehlt.

- [ ] **Step 3: Komponente implementieren**

SVG wie `DiagramEditor` (`viewBox="0 0 440 280"`, Rasen und Linien identisch, `role="img"`, `aria-label="Spielfeld Aufstellung"`). 11 Kreise (`r=12`, `fill="#ffffff"`), Bezeichnung als Text darüber (max. 20 Zeichen), aktiver Platz mit Ring. Pointer: `pointerdown` auf Kreis merkt Index und setzt `PointerCapture`, `pointermove` verschiebt (gleiche `pointOf`-Umrechnung wie `DiagramEditor`, `touch-none`), `pointerup` beendet; Tippen ohne Bewegung öffnet unter dem Feld `Input` „Bezeichnung“ (`maxLength={20}`) für den gewählten Platz. Mannschaft wählen lädt `apiFetch('/api/teams/roster?teamId='+teamId,{workspaceId})` (Fehler still mit `notify.error`, Kader leer). „Aus Kader“ `NativeSelect` nur sichtbar, wenn `teamId` und Mitglieder geladen und ein Platz gewählt: Optionen Mitgliedsnamen, Wahl setzt `label.slice(0,20)`. Formation `NativeSelect`: bei `slots.some(s=>s.label)` `confirm('Namen bleiben erhalten, Plätze werden verschoben?')`, bei Abbruch zurücksetzen; sonst `setSlots(withFormation(formation, slots))`. Speichern wie Task 8 mit `normalizeLineupInput`, `apiFetch('/api/tactics/lineups', ...)`, `notify.success('Aufstellung gespeichert.')`. Teilen `lineupSvg({title,subtitle,slots})`, Datei `tacticFilename(name||'Aufstellung')`. Rückfragen und Dirty-Logik wie Task 8.

- [ ] **Step 4: Tests grün**

Run: `node --import tsx --test tests/tactics-ui.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/LineupEditor.jsx tests/tactics-ui.test.mjs
git commit -m "Aufstellung: Feld mit elf Plaetzen, Kaderauswahl, Formationen"
```

---

### Task 10: Taktikseite (`Tactics.jsx`) und Anbindung in `App.jsx`

**Files:**
- Create: `src/components/Tactics.jsx`
- Modify: `src/App.jsx`
- Modify: `tests/react-app.test.mjs`
- Modify: `tests/tactics-ui.test.mjs` (Seiten-Teil)

**Interfaces:**
- Consumes: `TacticBoardEditor` (Task 8), `LineupEditor` (Task 9), `boardSvg`/`lineupSvg`/`sharePng`/`printSvg`/`tacticFilename` (Task 7), `apiFetch`, `notify`, `Badge`, `Button`, `Card`, `Input`.
- Produces: `export default function Tactics({workspaceId})`; `GET /api/tactics/boards` und `/api/tactics/lineups` liefern `{boards}`/`{lineups}`; `GET ?id=` liefert `{board}`/`{lineup}`; `PUT`/`DELETE` wie Task 4.

- [ ] **Step 1: Failing-Tests schreiben**

In `tests/tactics-ui.test.mjs`: fetch-Stub mit Liste (ein eigenes Brett `isOwner:true`, ein fremdes `isOwner:false`), Detail-GET, PUT, DELETE. Tests:
- Seite zeigt zwei Reiter „Taktikboard“ und „Aufstellung“; Liste mit beiden Brettern, fremdes trägt `Geteilt`, nur das eigene hat Knöpfe „Umbenennen“ und „Löschen“.
- Leere Liste: Text erscheint, „Neu“ legt Editor an; „Löschen“ fragt nach (`confirm`-Stub), sendet `DELETE /api/tactics/boards?id=...` und lädt neu.
- „Umbenennen“ auf dem eigenen: erst `GET ?id=`, dann `PUT` mit vollständigem Eintrag und neuem Namen (Review: PUT ersetzt alles).
- Öffnen des fremden Bretts: kein Speichern-Knopf, statische Zeichnung (`svg` im DOM), Knöpfe „Teilen“ und „Drucken“ vorhanden (Review Focus: geteilt nur lesbar).
- Fehler beim Laden: Meldung und „Erneut“-Knopf.
- Reiter „Aufstellung“ ruft `/api/tactics/lineups` und zeigt die Aufstellungsliste.

In `tests/react-app.test.mjs`: Stub um `{boards:[]}` für `/api/tactics/boards` erweitern; die Prüfung bei Klick auf „Taktik“ erwartet die Reiter „Taktikboard“/„Aufstellung“ statt der Überschrift „Taktik und Aufstellung.“; der Spieler-Test (kein Knopf „Taktik“) bleibt.

- [ ] **Step 2: Tests laufen lassen, Fehlschlag sehen**

Run: `node --import tsx --test tests/tactics-ui.test.mjs tests/react-app.test.mjs`
Expected: FAIL.

- [ ] **Step 3: `Tactics.jsx` implementieren**

Zustand: `tab` (`'board'` Start), `list` (`{status:'loading'|'ready'|'error', items, error}`), `view` (`{mode:'list'}` | `{mode:'edit', initial}` | `{mode:'read', entry}`), `teams` (aus `apiFetch('/api/teams',{workspaceId})` → `d.teams`), `renaming` (`{id, value}`). Laden der Liste je Reiter und nach jeder Änderung; `AbortController` beim Wechsel wie in `TeamsPage.jsx`. Kopf: Überschrift „Taktik“, Reiter als zwei `Button`-artige Tabs mit `aria-pressed`, `min-h-11`. Liste als Karten (`Card`): Name, `teamName || 'Privat'`, Formation, `Geteilt`-Badge bei `!isOwner`, Knöpfe „Öffnen“; für eigene „Umbenennen“ (öffnet Zeile mit `Input` und „Speichern“ → `GET ?id=` dann `PUT`) und „Löschen“ (`confirm('Eintrag wirklich löschen?')`, `DELETE`, `notify.success('Eintrag gelöscht.')`, neu laden). „Neu“ öffnet Editor mit `initial=null`; „Öffnen“ lädt `GET ?id=` → eigene Einträge an den Editor (`initial:entry`), fremde in die Lesansicht: Name, statisches SVG via `dangerouslySetInnerHTML` aus `boardSvg`/`lineupSvg`, „Teilen“, „Drucken“, „Zurück zur Liste“. Leerzustand: Satz plus „Neu“. Fehlerzustand: Meldung plus „Erneut“. `onSaved` führt zurück zur Liste und lädt neu.

- [ ] **Step 4: `App.jsx` anbinden**

`ComingSoon`: Taktik-Zweig entfernen (Funktion bleibt für `social`), nicht mehr genutzte Imports (`PenTool` nur noch in `AppShell`, `LayoutGrid`/`Users`/`Badge` prüfen) entfernen, damit `npm run lint` grün bleibt. In der Navigation: `{navigation&&currentPage==='social'&&<ComingSoon module="social"/>}` und `{navigation&&currentPage==='taktik'&&role!=='player'&&<Tactics key={workspaceId} workspaceId={workspaceId}/>}`; `import Tactics from './components/Tactics.jsx';`.

- [ ] **Step 5: Tests grün**

Run: `node --import tsx --test tests/tactics-ui.test.mjs tests/react-app.test.mjs`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/components/Tactics.jsx src/App.jsx tests/tactics-ui.test.mjs tests/react-app.test.mjs
git commit -m "Taktikseite: Reiter Taktikboard und Aufstellung, Liste, Teilen, Lesansicht"
```

---

### Task 11: Abnahme und Doku

**Files:**
- Modify: `PROJEKT.md`, `STATUS.md`

**Interfaces:**
- Consumes: alles aus Tasks 1–10.
- Produces: grüne Prüfung, Browser-Abnahme, aktualisierte Projektdoku.

- [ ] **Step 1: Alle Prüfungen**

Run: `npm run test && npm run lint && npm run typecheck && npm run build`
Expected: alles grün, Testzahl über dem Stand vor der Arbeit.

- [ ] **Step 2: Browser-Abnahme auf der lokalen App**

`npm run dev` starten, bei 360, 390, 768 und 1280 px mit einem Trainerkonto (lokal) prüfen: Brett anlegen, Spieler setzen und ziehen, Pass und Laufweg setzen, Rückgängig, Formation wechseln mit Rückfrage, Speichern, zurück zur Liste, wieder öffnen, umbenennen, löschen mit Rückfrage, teilen (Download-Fallback ohne Handy-Freigabe), drucken; Aufstellung mit Kaderwahl und Formationswechsel; geteiltes Brett eines zweiten Trainers nur lesbar. Kein horizontales Scrollen, sichtbare Fokusringe, keine Konsolenfehler. Screenshots ablegen.

- [ ] **Step 3: Migrationen einspielen (nur nach Bennis Freigabe)**

Run: `node scripts/apply-migrations.mjs` (Probelauf zuerst, dann einspielen wie im Skript vorgesehen). Erst danach gegen das Testprojekt die zwei neuen Migrationen prüfen; Veröffentlichung und Push nur auf ausdrückliche Freigabe.

- [ ] **Step 4: Doku aktualisieren**

`PROJEKT.md` Abschnitt 4: Zeile „Weitere Module“ um Taktik kürzen (Taktik vorhanden mit Umfang, Grenzen: keine Zonen, keine Bank/Nummern, kein Freigabelink); neue Zeile „Taktik“ mit vorhandenem Umfang und Grenzen. `STATUS.md`: Eintrag unter „Zuletzt gemacht“ mit Datum, Testzahl, Commits; Offen: Migration einspielen, Sichtprüfung Benni.

- [ ] **Step 5: Commit**

```bash
git add PROJEKT.md STATUS.md
git commit -m "Doku: Taktikseite im Projektstand und Status"
```

---

## Execution Handoff

Nach Freigabe des Plans durch Benni: Ausführung mit `superpowers:subagent-driven-development` (frische Umsetzung je Task, Prüfung davor) oder `superpowers:executing-plans` (Umsetzung in dieser Sitzung, eine Schlussprüfung). Designer-Schritt Task 5 braucht Bennis Auswahl, bevor Tasks 6–10 gestaltet werden.
