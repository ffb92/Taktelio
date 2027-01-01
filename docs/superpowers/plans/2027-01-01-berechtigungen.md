# Berechtigungen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rechte zentral aus `shared/permissions.mjs` prüfen, die verstreuten Worker-Prüfungen darauf umstellen (verhaltensgleich) und Admins im Mitglieder-Reiter Zusatzrechte je Mannschaft (`cash.write` = Kassenwart) vergeben lassen, gestützt auf `team_permissions` in Postgres.

**Architecture:** Ein Katalogmodul in `shared/` mit rollen- und teambezogenen Rechten und `can()`/`canAnywhere()`; ein Worker-Helfer `loadAccess(ctx)` lädt Teamrollen und Zusatzrechte der Person; eine neue Tabelle `team_permissions` mit RLS und SQL-Helfern spiegelt die Zusatzrechte für RLS; die Oberfläche schaltet Kassenwart-Einträge über `POST /api/club/member` (Aktion `permission`) und zeigt sie aus `GET /api/club` (`memberTeams`).

**Tech Stack:** React/Vite, Tailwind, shadcn/ui, Worker-API (Vercel-kompatibel), Supabase REST/Postgres mit RLS, PGlite-SQL-Tests, `node --import tsx --test`.

**Spec:** `docs/superpowers/specs/2027-01-01-berechtigungen-design.md`

## Global Constraints

- Rechtequelle: `shared/permissions.mjs`. Schlüssel und Zuordnung exakt wie in Spec Abschnitt 5: workspace-weit `club.manage`, `invite.trainer`, `invite.player`, `invite.own`, `team.create`, `team.assign_coach`, `library.use`, `tactics.write`, `scouting.write`, `events.respond`, `cash.read_own`, `profile.edit_own`; teambezogen `team.manage_members`, `events.manage`, `events.delete`, `roster.read`, `images.manage`, `tactics.share`, `scouting.share`, `plans.share`, `cash.write`. `assignable` nur bei `cash.write`.
- Rollenrechte exakt: `owner` und `admin` alle Rechte; `trainer` workspace-weit `invite.player`, `invite.own`, `team.create`, `library.use`, `tactics.write`, `scouting.write`, `events.respond`, `cash.read_own`, `profile.edit_own`; `player` workspace-weit nur `events.respond`, `cash.read_own`, `profile.edit_own`; Teamrolle `coach` teambezogen `team.manage_members`, `events.manage`, `events.delete`, `roster.read`, `images.manage`, `tactics.share`, `scouting.share`, `plans.share`, `cash.write`; Teamrolle `player` teambezogen `roster.read`.
- Rollenpräzedenz: Vereinsrolle `player` bekommt keine Rechte aus Teamrolle `coach`, auch wenn eine Coach-Zeile existiert; Teamrolle `player` gilt weiter; Einträge in `team_permissions` gelten immer.
- Teambezogenes Recht braucht `teamId`; `can(access, perm)` ohne `teamId` prüft nur Vereinsrollenrechte; `canAnywhere(access, perm)` prüft Vereinsrolle oder irgendeine Mannschaft der Person.
- Strikt verhaltensgleich: keine Fehlermeldung, kein Statuscode und keine Berechtigung ändert sich ungewollt. Wo der zentrale Gate vorher erst die Datenbank ablehnte (Trainer ohne Mannschaft bei Terminen), bleibt es bei derselben 403-Meldung. Eigentumsprüfungen (`created_by===ctx.user.id`) bleiben eigene Vergleiche neben `can()`.
- Migration `supabase/migrations/20270101130000_berechtigungen.sql`: `revoke all … from public,anon,authenticated` vor den Grants; Policies mit `private.`-Helfern; neue SQL-Helfer `security definer`, `stable`, `set search_path=''`, `revoke all … from public,anon`, `grant execute … to authenticated`; am Listenende von `scripts/database-schema.mjs`; SQL-Test `permissions.sql` in der Liste in `tests/database.test.mjs`.
- Kein neues npm-Paket. Neue Bedienelemente mindestens `min-h-11` (44 px); Schalter-`aria-label` „Kassenwart für <Teamname>“.
- Commits nur mit den in der Aufgabe genannten Pfaden (`git add -- <pfade>`, `git commit -m "…" -- <pfade>`), nie `git add -A`; Commit-Betreff ohne Umlaute.
- Prüfbefehle: `node --import tsx --test tests/<datei>.test.mjs`, `npm run test:db`, `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build`.

## Review Focus

1. Vereinsrolle `player` mit Team-Coach-Zeile: `can()` liefert für jedes coach-gebundene Recht false, `canAnywhere('events.manage')` false; mit `team_permissions`-Eintrag `cash.write` auf Mannschaft A gilt `can('cash.write','A')` true und auf B false.
2. `can(access,'events.manage')` ohne `teamId` ist auch für Team-Coach false, `can(access,'events.manage','A')` true nur für Mannschaft A.
3. Entfernen eines Mitglieds (`remove_member`) löscht auch dessen `team_permissions`-Zeilen im Verein; Eintrag für person aus fremdem Verein oder Nicht-Mitglied der Mannschaft wird abgelehnt; Konto-Purge löscht die Zeilen und nullt `created_by`.
4. `POST /api/club/member` Aktion `permission`: Nicht-Admin 403 ohne Schreibzugriff, unbekanntes Recht 400, fremde Mannschaft 400, Person nicht in der Mannschaft 400, `enabled:false` löscht den Eintrag.
5. Mitglieder-Reiter: Schalter je Mannschaft der Person, Admin und Team-Coach zeigen wirksam an und sind gesperrt mit Hinweis, Schalter für Spieler bedienbar, `aria-label` gesetzt, Trefferfläche mindestens 44 px.

---

### Task 1: Rechtekatalog `shared/permissions.mjs`

**Files:**
- Create: `shared/permissions.mjs`
- Test: `tests/permissions.test.mjs`

**Interfaces:**
- Consumes: nichts.
- Produces (für alle weiteren Aufgaben verbindlich):
  - `WORKSPACE_ROLES`, `TEAM_ROLES`, `ROLE_LABELS` (`owner:'Vereinsinhaber'`, `admin:'Administrator'`, `trainer:'Trainer'`, `player:'Spieler'`), `TEAM_ROLE_LABELS` (`coach:'Trainer'`, `player:'Spieler'`).
  - `PERMISSIONS`: Array `{key,label,scope:'workspace'|'team',assignable:boolean}`.
  - `ROLE_PERMISSIONS`: `{owner:[…],admin:[…],trainer:[…],player:[…]}`; `TEAM_ROLE_PERMISSIONS`: `{coach:[…],player:[…]}`.
  - `ASSIGNABLE_PERMISSIONS`: `['cash.write']`.
  - `workspaceAccess(role)` → `{role,teams:[]}`.
  - `can(access, permission, teamId)` → boolean; `canAnywhere(access, permission)` → boolean; `teamPermissionsFor(access, teamId)` → Array<permission key>.

- [ ] **Step 1: Tests schreiben**

`tests/permissions.test.mjs` mit `node:test` und `node:assert/strict`; Import aus `../shared/permissions.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {PERMISSIONS,ROLE_PERMISSIONS,TEAM_ROLE_PERMISSIONS,ASSIGNABLE_PERMISSIONS,workspaceAccess,can,canAnywhere,teamPermissionsFor} from '../shared/permissions.mjs';

const KEYS=['club.manage','invite.trainer','invite.player','invite.own','team.create','team.assign_coach','library.use','tactics.write','scouting.write','events.respond','cash.read_own','profile.edit_own','team.manage_members','events.manage','events.delete','roster.read','images.manage','tactics.share','scouting.share','plans.share','cash.write'];

test('Katalog enthaelt alle Rechte einmal und nur cash.write ist vergebbar',()=>{
 assert.deepEqual(PERMISSIONS.map(p=>p.key).sort(),[...KEYS].sort());
 assert.deepEqual(ASSIGNABLE_PERMISSIONS,['cash.write']);
 assert.deepEqual(PERMISSIONS.filter(p=>p.assignable).map(p=>p.key),['cash.write']);
});

test('owner und admin duerfen alles, auch ohne teamId',()=>{
 for(const role of ['owner','admin'])for(const key of KEYS){
  assert.equal(can(workspaceAccess(role),key),true,role+' '+key);
 }
});

test('trainer ohne Mannschaft: Vereinsrechte ja, Team- und Adminrechte nein',()=>{
 const a=workspaceAccess('trainer');
 for(const key of ['invite.player','invite.own','team.create','library.use','tactics.write','scouting.write','events.respond','cash.read_own','profile.edit_own'])assert.equal(can(a,key),true,key);
 for(const key of ['club.manage','invite.trainer','team.assign_coach','events.manage','cash.write'])assert.equal(can(a,key),false,key);
 assert.equal(canAnywhere(a,'events.manage'),false);
});

test('trainer als Team-Coach: Teamrechte nur fuer seine Mannschaft',()=>{
 const a={role:'trainer',teams:[{teamId:'A',role:'coach',permissions:[]}]};
 for(const key of ['events.manage','events.delete','team.manage_members','roster.read','images.manage','tactics.share','scouting.share','plans.share','cash.write'])assert.equal(can(a,key,'A'),true,key);
 assert.equal(can(a,'events.manage','B'),false);
 assert.equal(can(a,'events.manage'),false);
 assert.equal(canAnywhere(a,'events.manage'),true);
 assert.equal(can(a,'cash.write'),false);
});

test('Spieler: nur eigene Rechte und Kader der eigenen Mannschaft',()=>{
 const solo=workspaceAccess('player');
 assert.equal(can(solo,'events.respond'),true);
 assert.equal(can(solo,'cash.read_own'),true);
 assert.equal(can(solo,'profile.edit_own'),true);
 for(const key of ['club.manage','invite.player','team.create','library.use','tactics.write','scouting.write','events.manage','cash.write'])assert.equal(can(solo,key),false,key);
 const p={role:'player',teams:[{teamId:'A',role:'player',permissions:[]}]};
 assert.equal(can(p,'roster.read','A'),true);
 assert.equal(can(p,'roster.read','B'),false);
});

test('Spieler mit Coach-Zeile bekommt keine Coach-Rechte, aber Team-Eintrag zaehlt',()=>{
 const a={role:'player',teams:[{teamId:'A',role:'coach',permissions:[]}]};
 assert.equal(can(a,'events.manage','A'),false);
 assert.equal(can(a,'cash.write','A'),false);
 assert.equal(canAnywhere(a,'events.manage'),false);
 const b={role:'player',teams:[{teamId:'A',role:'coach',permissions:['cash.write']},{teamId:'B',role:'player',permissions:[]}]};
 assert.equal(can(b,'cash.write','A'),true);
 assert.equal(can(b,'cash.write','B'),false);
 assert.equal(canAnywhere(b,'cash.write'),true);
 assert.equal(can(b,'roster.read','B'),true);
 assert.deepEqual(teamPermissionsFor(b,'A').filter(k=>k==='cash.write'),['cash.write']);
});

test('unbekanntes Recht, unbekannte Rolle, fehlende teamId ergeben false',()=>{
 assert.equal(can(workspaceAccess('admin'),'gibt.es.nicht'),false);
 assert.equal(can(workspaceAccess('gast'),'events.respond'),false);
 assert.equal(can({role:'trainer',teams:[{teamId:'A',role:'coach',permissions:[]}]},'events.manage'),false);
});
```

- [ ] **Step 2: Test rot laufen lassen**

Run: `node --import tsx --test tests/permissions.test.mjs`
Expected: FAIL, Modul fehlt.

- [ ] **Step 3: `shared/permissions.mjs` implementieren**

JSDoc auf `can`, `canAnywhere`, `teamPermissionsFor` und `workspaceAccess` mit `@param`/`@returns`, damit `npm run typecheck` (checkJs) zufrieden ist. Logik `can`:

```js
const def=PERMISSIONS.find(p=>p.key===permission);
if(!def)return false;
if((ROLE_PERMISSIONS[access?.role]||[]).includes(permission))return true;
if(def.scope!=='team'||!teamId)return false;
const team=(access?.teams||[]).find(t=>t.teamId===teamId);
if(!team)return false;
if(!(access.role==='player'&&team.role==='coach')&&(TEAM_ROLE_PERMISSIONS[team.role]||[]).includes(permission))return true;
return (team.permissions||[]).includes(permission);
```

`ROLE_PERMISSIONS.owner` und `.admin` sind `PERMISSIONS.map(p=>p.key)`. Deutsche Namen in der Spec-Tabelle übernehmen (label-Texte: „Verein und Mitglieder verwalten“, „Trainer einladen“, „Spieler einladen“, „Eigene Einladungen verwalten“, „Mannschaft anlegen“, „Trainer einer Mannschaft zuordnen“, „KI-Planung und Übungsberichte nutzen“, „Taktikbretter und Aufstellungen bearbeiten“, „Scouting-Einträge bearbeiten“, „Eigene Termin-Rückmeldung“, „Eigener Zahlungsstand“, „Eigenes Profil bearbeiten“, „Mannschaft und Kader pflegen“, „Termine und Serien verwalten“, „Termine löschen“, „Kader lesen“, „Bilder einer Mannschaft verwalten“, „Taktik einer Mannschaft zuordnen“, „Scouting einer Mannschaft zuordnen“, „Trainingsplan für eine Mannschaft freigeben“, „Kassenwart (Kasse schreiben)“). Bei unbekannter Rolle `ROLE_PERMISSIONS[role]` per `Object.hasOwn` prüfen (Object.prototype-Falle).

- [ ] **Step 4: Test grün laufen lassen**

Run: `node --import tsx --test tests/permissions.test.mjs`, danach `npm run typecheck`
Expected: alles grün.

- [ ] **Step 5: Commit**

```bash
git add -- shared/permissions.mjs tests/permissions.test.mjs
git commit -m "Berechtigungen: Rechtekatalog und zentrale Pruefung" -- shared/permissions.mjs tests/permissions.test.mjs
```

---

### Task 2: Worker-Zugriff und Prüfungen in `storage.mjs`, `teams.mjs`, `images.mjs`

**Files:**
- Create: `worker/permissions.mjs`
- Modify: `worker/storage.mjs`, `worker/teams.mjs`, `worker/images.mjs`
- Test: `tests/images.test.mjs`, `tests/teams-roster.test.mjs`, `tests/training-journey.test.mjs` (nur Stubs, wo der Lauf sie verlangt)

**Interfaces:**
- Consumes: `can`, `canAnywhere`, `workspaceAccess` aus `../shared/permissions.mjs`.
- Produces: `export async function loadAccess(ctx)` in `worker/permissions.mjs` → `{role: string, teams: Array<{teamId: string, role: string|null, permissions: string[]}>}`. Lädt per `cloudQuery(ctx, …)` in `Promise.all`: `teams?workspace_id=eq.${ctx.workspaceId}&select=id`, `team_members?user_id=eq.${ctx.user.id}&select=team_id,role`, `team_permissions?user_id=eq.${ctx.user.id}&select=team_id,permission`; behält nur Zeilen, deren `team_id` in den Vereinsmannschaften liegt; Team ohne `team_members`-Zeile (nur Zusatzrecht) bekommt `role:null`. Zirkulärer Import zu `storage.mjs` ist zulässig, weil `cloudQuery` erst zur Laufzeit aufgerufen wird.

- [ ] **Step 1: `worker/permissions.mjs` anlegen**

Funktion wie im Interfaces-Block; REST-Query-Strings exakt so bauen (Stubs in Tests hängen an den Parametern `user_id=eq.` und `team_permissions`).

- [ ] **Step 2: `worker/storage.mjs` (clubApi) umstellen**

In `clubApi` nach `const ctx=await cloudContext(request)` (Bereich `/api/club*`, heute Zeile ~157):
- `const admin=can(workspaceAccess(ctx.role),'club.manage')` statt `['owner','admin'].includes(ctx.role)`.
- Einladungsliste: `admin?cloudQuery(...):ctx.role==='trainer'?…:[]` → `admin?…:can(workspaceAccess(ctx.role),'invite.own')?…:[]`.
- `/api/club/invite`: `role==='trainer'&&!admin` → `role==='trainer'&&!can(workspaceAccess(ctx.role),'invite.trainer')`; `role==='player'&&ctx.role==='player'` → `role==='player'&&!can(workspaceAccess(ctx.role),'invite.player')`. Meldungen wortgleich.
- `/api/club/member` unverändert lassen (Aktion `permission` kommt in Task 6).

- [ ] **Step 3: `worker/storage.mjs` (storageApi) Freigabe umstellen**

Im Block `if(b.teamId!==undefined&&b.teamId!==null)` (heute Zeile ~97–105) die Prüfung `if(!['owner','admin'].includes(ctx.role)){…coached…}` samt Coach-Abfrage ersetzen durch:

```js
if(!can(await loadAccess(ctx),'plans.share',b.teamId))return dbJson({error:'Nur Trainer dieser Mannschaft können die Einheit für die Mannschaft freigeben.'},403);
```

Die UUID- und Teamprüfung davor bleibt. `loadAccess` nur hier (nicht auf jedem Aufruf) laden.

- [ ] **Step 4: `worker/teams.mjs` umstellen**

- `GET /api/teams`: `canManage:ctx.role!=='player'` → `canManage:can(workspaceAccess(ctx.role),'team.create')`.
- Spieler-Gate oben im POST-Zweig (`if(ctx.role==='player')return …'Nur Trainer können Mannschaften verwalten.'`): → `if(!can(workspaceAccess(ctx.role),'team.create'))…` (gleiche Meldung).
- `action==='delete'`: `!['owner','admin'].includes(ctx.role)` → `!can(workspaceAccess(ctx.role),'club.manage')` (Meldung bleibt).
- `addMember` Rolle `coach`: `role==='coach'&&!['owner','admin'].includes(ctx.role)` → `role==='coach'&&!can(workspaceAccess(ctx.role),'team.assign_coach')` (Meldung bleibt).
- `addMember`/`removeMember` sonst und der `ctx.role==='trainer'`-Auto-Coach beim Anlegen bleiben unverändert.

- [ ] **Step 5: `worker/images.mjs` umstellen**

`mayManage(ctx,scope,id)`:
- `scope==='workspace'` → `can(workspaceAccess(ctx.role),'club.manage')`.
- `scope==='team'` → `can(await loadAccess(ctx),'images.manage',id)` (die Admin-/Coach-Abfrage entfällt).
- `scope==='user'` unverändert.

- [ ] **Step 6: Tests laufen lassen und Stubs nachziehen**

Run: `node --import tsx --test tests/images.test.mjs tests/teams-roster.test.mjs tests/club-invitations.test.mjs` (falls vorhanden) und `node --import tsx --test tests/api.test.mjs`.
Stubs, die bei unbekannten Pfaden werfen, um Routen ergänzen: `/rest/v1/team_permissions` → `Response.json([])` (oder Einträge), `team_members?user_id=eq.…` → die Coach-/Spieler-Zeilen der Person aus dem Fixture, `teams?workspace_id=eq.…&select=id` → die Vereinsmannschaften. Erwartete Ergebnisse (Status, Meldungen, Aufrufzahlen für Schreibzugriffe) nicht ändern. Weitere betroffene Testdateien durch Suchlauf finden: `search_files pattern="Unexpected request" path="tests"` und die Dateien fahren, die `storageApi`, `teamsApi`, `imagesApi` oder `/api/club` testen.

- [ ] **Step 7: Prüfen und committen**

Run: die betroffenen Testdateien, `npm run lint`, `npm run typecheck`
Expected: grün.

```bash
git add -- worker/permissions.mjs worker/storage.mjs worker/teams.mjs worker/images.mjs tests/<geaenderte-testdateien>
git commit -m "Berechtigungen: Worker-Zugriff und Pruefung fuer Verein, Teams und Bilder" -- <dieselben Pfade>
```

---

### Task 3: Termine, Serien und Erinnerungen umstellen

**Files:**
- Modify: `worker/events.mjs`, `worker/event-series.mjs`, `worker/event-reminders.mjs`
- Test: `tests/events.test.mjs`, `tests/event-series.test.mjs`, `tests/event-reminders.test.mjs`, `tests/reminder-acceptance.test.mjs`, `tests/event-mail.test.mjs` (nur Stubs)

**Interfaces:**
- Consumes: `can`, `canAnywhere`, `workspaceAccess`, `loadAccess`.

- [ ] **Step 1: `worker/events.mjs`**

Jede der folgenden Stellen umstellen (Zeilen aus dem Stand `b3d05b9`, nach Verschiebung durch Task 2 selbst suchen):
- Zeilenaufbereitung mit `canManage` je Termin (heute Z. 111 `const isAdmin=…` und Z. 122 `const canManage=isAdmin||rosterRole?.team_role==='coach'`): vor `rows.map` einmal `const access=await loadAccess(ctx)` laden, `isAdmin` entfernen und im Map `const canManage=can(access,'events.manage',row.team_id)` setzen (`rosterRole` bleibt für `myTeamRole` erhalten).
- Gleiche Prüfung für den Terminbearbeitungszweig (heute Z. 148–149 `!['owner','admin'].includes(ctx.role)` + Coach-Abfrage) → `if(!can(await loadAccess(ctx),'events.manage',teamId))return json({error:<bisherige Meldung>},403)`.
- Listen GET `/api/events` und `/api/events/week` (heute Z. 210–211, 242–243): Coach-Abfrage und `isAdmin||coached.length>0` → `const canManage=canAnywhere(await loadAccess(ctx),'events.manage')`. Beachte die Präzedenz: `player` bekommt heute `coached=[]`, mit `can()` bleibt `canAnywhere` false.
- Spieler-Gate (heute Z. 275 `if(ctx.role==='player')return json({error:'Nur Trainer können Termine verwalten.'},403)`): → `if(!canAnywhere(await loadAccess(ctx),'events.manage'))return json({error:'Nur Trainer können Termine verwalten.'},403)`.
- Löschen (heute Z. 378): Select um `team_id` ergänzen: `events?id=eq.…&select=id,created_by,series_id,team_id`. Prüfung `if(rows[0].created_by!==ctx.user.id&&!can(await loadAccess(ctx),'events.delete',rows[0].team_id))return json({error:'Nur Ersteller oder Vereinsadministratoren können diesen Termin löschen.'},403)`.
- Rückmeldung (`event_responses`, heute Z. 267 `team_members?…select=user_id`): unverändert lassen.

- [ ] **Step 2: `worker/event-series.mjs`**

- `isAdmin`, `coachedTeams`, `canManage(ctx,coached,teamId)` entfernen; stattdessen `const canManageTeam=(access,teamId)=>can(access,'events.manage',teamId)`.
- `createSeriesEvent`, `endSeries`: `const access=await loadAccess(ctx)` und Prüfung `can(access,'events.manage',team_id)` (Meldung „Keine Berechtigung für diese Mannschaft.“ bleibt).
- `dueSeries(ctx,coached,now,fields)`: Signatur auf `(ctx,access,now,fields)` ändern, Filter `can(access,'events.manage',s.team_id)`.
- `needsExtend(ctx,coached,now)`: `coached` durch `access` ersetzen und `dueSeries` damit aufrufen; Aufrufer in `worker/events.mjs` und Tests prüfen, die `needsExtend` direkt rufen (`search_files needsExtend`).
- `extendSeries`: `const access=await loadAccess(ctx); dueSeries(ctx,access,now,…,)`. `endSeries` ruft `dueSeries` nicht, nutzt `can`.

- [ ] **Step 3: `worker/event-reminders.mjs`**

`assertCanRemind(ctx,teamId)`: Admin-Zweig und Coach-Abfrage → `if(!can(await loadAccess(ctx),'events.manage',teamId))throw Object.assign(Error('Nur Trainer dieser Mannschaft können erinnern.'),{status:403})`.

- [ ] **Step 4: Tests und Stubs**

Run: `node --import tsx --test tests/events.test.mjs tests/event-series.test.mjs tests/event-reminders.test.mjs tests/reminder-acceptance.test.mjs tests/event-mail.test.mjs`.
Stubs um `/rest/v1/team_permissions` (`Response.json([])` oder Fixture) und die neuen Query-Formen (`team_members?user_id=eq.…&select=team_id,role`, `teams?workspace_id=eq.…&select=id`) ergänzen. Aufrufzählungen, die auf die entfernte Coach-Einzelabfrage (`team_id=eq.…&user_id=eq.…&role=eq.coach`) prüfen, auf die neue Abfrage umstellen, ohne die getestete Aussage zu ändern (z. B. „kein Schreibaufruf für Spieler“ bleibt). Weitere Dateien mit `Unexpected request` per Suchlauf prüfen und fahren, wenn sie Termine nutzen (`tests/events-week.test.mjs`, `tests/api.test.mjs`, `tests/training-journey.test.mjs`).

- [ ] **Step 5: Prüfen und committen**

Run: die obigen Testdateien, `npm run lint`, `npm run typecheck`
Expected: grün.

```bash
git add -- worker/events.mjs worker/event-series.mjs worker/event-reminders.mjs tests/<geaenderte-testdateien>
git commit -m "Berechtigungen: Termine, Serien und Erinnerungen auf can() umgestellt" -- <dieselben Pfade>
```

---

### Task 4: Taktik, Scouting, KI-Bereiche und zentraler Spieler-Gate

**Files:**
- Modify: `worker/tactics.mjs`, `worker/scouting.mjs`, `worker/exercise-ai.mjs`, `worker/exercise-reports.mjs`, `worker/api.mjs`
- Test: `tests/tactics-api.test.mjs`, `tests/scouting-api.test.mjs`, `tests/exercise-ai.test.mjs`, `tests/exercise-reports.test.mjs`, `tests/api.test.mjs` (nur Stubs)

**Interfaces:**
- Consumes: `can`, `workspaceAccess`, `loadAccess`.

- [ ] **Step 1: `worker/tactics.mjs`**

- `if(ctx.role==='player')return json({error:PLAYER_FORBIDDEN},403)` → `if(!can(workspaceAccess(ctx.role),'tactics.write'))return json({error:PLAYER_FORBIDDEN},403)`.
- `const [coached,workspaceTeams]=…` und `isAdmin`/`writable` → `const access=await loadAccess(ctx); const workspaceTeams=await cloudQuery(ctx,'teams?workspace_id=eq.'+ctx.workspaceId+'&select=id,name'); const writable=new Set((workspaceTeams||[]).filter(t=>can(access,'tactics.share',t.id)).map(t=>t.id));` — die Coach-Abfrage entfällt. `writable` wird weiter für `teamId` beim Speichern benutzt; Eigentumsprüfung `created_by` bleibt.
- Lesen geteilter Einträge bleibt wie es ist.

- [ ] **Step 2: `worker/scouting.mjs`**

Gleiches Muster: Spieler-Gate → `!can(workspaceAccess(ctx.role),'scouting.write')` (Meldung `PLAYER_FORBIDDEN` bleibt); `writable` aus `can(access,'scouting.share',teamId)`; Coach-Abfrage entfällt; `isAdmin`-Zweig in `writable` ist in `can` enthalten (admin gilt für jede Mannschaft); Eigentumsprüfungen (`created_by`) bleiben.

- [ ] **Step 3: `worker/exercise-ai.mjs` und `worker/exercise-reports.mjs`**

`if(ctx.role==='player')return json({error:'Dieser Bereich ist Trainern vorbehalten.'},403)` → `if(!can(workspaceAccess(ctx.role),'library.use'))…` (Import aus `../shared/permissions.mjs`, Meldung bleibt; in `exercise-ai.mjs` steht der Gate in `try/catch`, unverändert lassen).

- [ ] **Step 4: `worker/api.mjs`**

In der Kette der Pfade `['/api/plan','/api/storage','/api/exercises','/api/status']` (Zeile 175, heute `if(ctx.role==='player')return json({error:'Dieser Bereich ist Trainern vorbehalten.'},403)`) → `if(!can(workspaceAccess(ctx.role),'library.use'))return json({error:'Dieser Bereich ist Trainern vorbehalten.'},403)`.

- [ ] **Step 5: Tests und Stubs**

Run: `node --import tsx --test tests/tactics-api.test.mjs tests/scouting-api.test.mjs tests/exercise-ai.test.mjs tests/exercise-reports.test.mjs tests/api.test.mjs`.
Stubs um `team_permissions` und die neuen Query-Formen ergänzen; Prüfungen auf die frühere `role=eq.coach`-Einzelabfrage auf die neue Abfrageform umstellen, Aussagen unverändert. Weitere Dateien mit `Unexpected request` per Suchlauf prüfen und fahren, wo sie betroffen sind (`tests/tactics.test.mjs`, `tests/scouting.test.mjs`, `tests/training-journey.test.mjs`).

- [ ] **Step 6: Prüfen und committen**

Run: die obigen Testdateien, `npm run lint`, `npm run typecheck`
Expected: grün.

```bash
git add -- worker/tactics.mjs worker/scouting.mjs worker/exercise-ai.mjs worker/exercise-reports.mjs worker/api.mjs tests/<geaenderte-testdateien>
git commit -m "Berechtigungen: Taktik, Scouting und KI-Bereiche auf can() umgestellt" -- <dieselben Pfade>
```

---

### Task 5: Migration `team_permissions`, SQL-Helfer, Export/Purge, SQL-Tests

**Files:**
- Create: `supabase/migrations/20270101130000_berechtigungen.sql`, `tests/permissions.sql`, `tests/permissions-parity.test.mjs`
- Modify: `scripts/database-schema.mjs` (Listenende), `tests/database.test.mjs` (SQL-Testliste)

**Interfaces:**
- Consumes: `ASSIGNABLE_PERMISSIONS` aus `shared/permissions.mjs` (im Parity-Test).
- Produces (SQL): Tabelle `public.team_permissions(team_id,user_id,permission,created_by,created_at)`; `private.has_team_permission(tid uuid, perm text)`; `private.can_manage_team_cash(tid uuid)`; Spalten-/Policy-Namen `team_permissions_read`, `team_permissions_insert`, `team_permissions_delete`.

- [ ] **Step 1: Migration schreiben**

Inhalt in dieser Reihenfolge:
1. `create table public.team_permissions` exakt wie im Spec-Abschnitt 7 (`permission text not null check(permission in ('cash.write'))`, PK `(team_id,user_id,permission)`, Index `team_permissions_user on (user_id)`, FKs mit `on delete cascade`/`set null`).
2. `alter table public.team_permissions enable row level security; revoke all on public.team_permissions from public,anon,authenticated; grant select,insert,delete on public.team_permissions to authenticated;`
3. Policies für `authenticated`: `team_permissions_read for select using(private.is_workspace_admin(private.team_workspace(team_id)) or user_id=(select auth.uid()))`; `team_permissions_insert for insert with check(private.is_workspace_admin(private.team_workspace(team_id)) and private.is_workspace_member(private.team_workspace(team_id),user_id))`; `team_permissions_delete for delete using(private.is_workspace_admin(private.team_workspace(team_id)))`.
4. Helfer:
```sql
create or replace function private.has_team_permission(tid uuid, perm text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.team_permissions where team_id=tid and user_id=auth.uid() and permission=perm)
$$;
create or replace function private.can_manage_team_cash(tid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select private.is_workspace_admin(private.team_workspace(tid))
  or private.is_team_coach(tid)
  or private.has_team_permission(tid,'cash.write')
$$;
revoke all on function private.has_team_permission(uuid,text),private.can_manage_team_cash(uuid) from public,anon;
grant execute on function private.has_team_permission(uuid,text),private.can_manage_team_cash(uuid) to authenticated;
```
5. `private.remove_member(uuid,uuid)`: Körper aus `20261206140000_club_member_admin.sql` wörtlich übernehmen und vor dem Ende `delete from public.team_permissions tp using public.teams t where t.id=tp.team_id and t.workspace_id=wid and tp.user_id=member;` einfügen; Wrapper `public.remove_member` und Grants (`revoke all … from public,anon; grant execute … to authenticated`) wie dort wiederholen. `set_member_role` nicht anfassen.
6. `private.purge_account_data(uuid)`: Körper aus `20261227181000_scouting_account.sql` wörtlich übernehmen; `team_permissions` der Person ausdrücklich löschen (`delete from public.team_permissions where user_id=p_user;`, Zähler `GET DIAGNOSTICS` und im zurückgegebenen Zähler-JSON-Schlüssel `team_permissions` mitführen) und `update public.team_permissions set created_by=null where created_by=p_user;`. Reihenfolge vor dem Löschen von `public.profiles`/`auth`-Bezügen wie in der Vorlage. Wrapper, `revoke/grant usage on schema private to service_role` und `grant execute … to service_role` wie in der Vorlage.
7. `private.export_user_data(uuid)` und `public.export_user_data(uuid)`: Körper aus `20261227181000_scouting_account.sql` wörtlich übernehmen (die jüngere Fassung enthält zusätzlich `scoutingPlayers`) und im Ergebnis-JSON einen Schlüssel `'teamPermissions'` ergänzen:
```sql
coalesce((select jsonb_agg(jsonb_build_object('teamId',t.id,'teamName',t.name,'permission',tp.permission) order by t.name)
 from public.team_permissions tp join public.teams t on t.id=tp.team_id where tp.user_id=p_user),'[]'::jsonb)
```
Wrapper und Grants wie in der Vorlage.

- [ ] **Step 2: Migration registrieren**

In `scripts/database-schema.mjs` die Zeile `'supabase/migrations/20270101130000_berechtigungen.sql',` unmittelbar vor der schließenden `];` der Migrationsliste einfügen. In `tests/database.test.mjs` in der SQL-Testliste (Array aus Dateinamen, das schon `'club-member-admin.sql'` enthält) `'permissions.sql',` anhängen.

- [ ] **Step 3: SQL-Test `tests/permissions.sql`**

Aufbau wie `tests/club-member-admin.sql` (PGlite, `set local role authenticated`, `request.jwt.claims`/`auth.uid()`-Muster der Datei übernehmen). Prüfen:
- Admin des Vereins legt Eintrag für eine Person in Mannschaft A an (INSERT erlaubt), Person liest den eigenen Eintrag, fremde Person liest ihn nicht, Team-Coach ohne Adminrecht darf nicht schreiben.
- INSERT für eine `user_id` ohne Vereinsmitgliedschaft wird von der Policy abgelehnt.
- `private.can_manage_team_cash(A)` als `authenticated`: Admin true, Team-Coach true, eingetragener Kassenwart (auch als Spielerzeile) true, Spieler ohne Eintrag false, Coach von Mannschaft B für A false.
- `anon` hat keine Rechte auf `team_permissions` (`has_table_privilege('anon','public.team_permissions','SELECT')` false) und kein UPDATE-Recht für `authenticated`.
- `remove_member` löscht den `team_permissions`-Eintrag der Person.
- Konto-Purge (wie in `tests/account-purge.sql` über `service_role`-Aufruf) entfernt `team_permissions`-Zeilen der Person und nullt `created_by` bei Zeilen anderer Personen; `export_user_data` enthält `teamPermissions`.
- Lauf über `npm run test:db`.

- [ ] **Step 4: Parity-Test `tests/permissions-parity.test.mjs`**

Liest `shared/permissions.mjs` und `supabase/migrations/20270101130000_berechtigungen.sql`: `ASSIGNABLE_PERMISSIONS` entspricht exakt der `check(permission in (…))`-Liste; die Migration enthält `grant execute on function private.has_team_permission(uuid,text),private.can_manage_team_cash(uuid) to authenticated` (Whitespace-tolerant vergleichen) und `revoke all` für beide; `private.can_manage_team_cash` nennt `is_workspace_admin`, `is_team_coach` und `has_team_permission(tid,'cash.write')`.

- [ ] **Step 5: Prüfen und committen**

Run: `node --import tsx --test tests/permissions-parity.test.mjs`, `npm run test:db`, `node --import tsx --test tests/database.test.mjs`
Expected: grün.

```bash
git add -- supabase/migrations/20270101130000_berechtigungen.sql tests/permissions.sql tests/permissions-parity.test.mjs scripts/database-schema.mjs tests/database.test.mjs
git commit -m "Berechtigungen: team_permissions, SQL-Helfer, Export und Purge" -- <dieselben Pfade>
```

---

### Task 6: RPC `club_member_teams` und API-Aktion `permission`

**Files:**
- Modify: `supabase/migrations/20270101130000_berechtigungen.sql`, `worker/storage.mjs`
- Test: `tests/club-permissions.test.mjs` (neu), `tests/club-member-admin.sql` (falls Funktionsliste geprüft)

**Interfaces:**
- Consumes: `can`, `workspaceAccess`, `ASSIGNABLE_PERMISSIONS`.
- Produces: RPC `public.club_member_teams(wid uuid)` → Zeilen `user_id uuid, team_id uuid, team_name text, team_role text, permission text`; `GET /api/club` Antwort zusätzlich `memberTeams: Array<row>`; `POST /api/club/member` Aktion `permission` mit `{userId, teamId, permission, enabled}`.

- [ ] **Step 1: SQL-Funktionen in die Migration ergänzen**

`private.club_member_teams(wid uuid)` `language plpgsql stable security definer set search_path=''`: prüft `auth.uid()` und Adminrolle wie `private.club_members` (`select … from public.memberships m where m.workspace_id=wid and m.user_id=auth.uid() and m.role in('owner','admin')`, sonst `raise exception 'Keine Berechtigung'`); `return query select tm.user_id, t.id, t.name::text, tm.role, tp.permission from public.team_members tm join public.teams t on t.id=tm.team_id left join public.team_permissions tp on tp.team_id=t.id and tp.user_id=tm.user_id where t.workspace_id=wid order by t.name, tm.user_id, tp.permission`. Dazu Wrapper `public.club_member_teams(wid uuid)` `language sql security invoker set search_path=''` mit `select * from private.club_member_teams(wid)`; Rechte wie bei `club_members` (`revoke all … from public,anon; grant execute … to authenticated`). Beide Funktionen in `tests/permissions.sql` mit einem Aufruf als Admin (zwei Zeilen erwartet: Mitgliedschaft + Kassenwart-Eintrag) und als Nicht-Admin (Exception) absichern.

- [ ] **Step 2: `worker/storage.mjs` clubApi erweitern**

Imports ergänzen: `ASSIGNABLE_PERMISSIONS` aus `../shared/permissions.mjs`.
- `GET /api/club`: parallel zu `members` und `invitations` zusätzlich `admin?cloudQuery(ctx,'rpc/club_member_teams','POST',{wid:ctx.workspaceId}):[]` laden und als `memberTeams` in die Antwort geben.
- `POST /api/club/member`: vor dem Block `role`/`remove` (nach der `userId`-UUID-Prüfung):
```js
if(b.action==='permission'){
 if(!can(workspaceAccess(ctx.role),'club.manage'))return dbJson({error:'Nur Vereinsadministratoren können Rechte vergeben.'},403);
 if(!ASSIGNABLE_PERMISSIONS.includes(b.permission))return dbJson({error:'Unbekanntes Recht.'},400);
 if(!/^[a-f0-9-]{36}$/.test(b.teamId||''))return dbJson({error:'Bitte eine Mannschaft wählen.'},400);
 if(typeof b.enabled!=='boolean')return dbJson({error:'Ungültige Anfrage.'},400);
 const team=await cloudQuery(ctx,'teams?id=eq.'+b.teamId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id');
 if(!team.length)return dbJson({error:'Mannschaft nicht gefunden.'},400);
 const member=await cloudQuery(ctx,'team_members?team_id=eq.'+b.teamId+'&user_id=eq.'+b.userId+'&select=user_id');
 if(!member.length)return dbJson({error:'Die Person ist kein Mitglied dieser Mannschaft.'},400);
 if(b.enabled)await cloudQuery(ctx,'team_permissions','POST',{team_id:b.teamId,user_id:b.userId,permission:b.permission,created_by:ctx.user.id},'resolution=ignore-duplicates,return=representation');
 else await cloudQuery(ctx,'team_permissions?team_id=eq.'+b.teamId+'&user_id=eq.'+b.userId+'&permission=eq.'+encodeURIComponent(b.permission),'DELETE');
 return dbJson({ok:true});
}
```

- [ ] **Step 3: API-Test `tests/club-permissions.test.mjs`**

Stub wie in `tests/club-invitations`-nahen Worker-Tests üblich (auth `/auth/v1/user`, `/rest/v1/memberships` mit Rolle, REST-Routen). Fälle:
- Admin mit `{action:'permission',userId,teamId,permission:'cash.write',enabled:true}`: 200, POST auf `/rest/v1/team_permissions` mit `team_id`, `user_id`, `permission:'cash.write'`, `created_by`; `enabled:false` → DELETE auf `/rest/v1/team_permissions?team_id=eq.…&user_id=eq.…&permission=eq.cash.write`.
- Trainer (Nicht-Admin): 403, kein Schreibaufruf.
- `permission:'foo'`: 400; `teamId` leer oder Team nicht im Verein: 400; Zielperson nicht im Team: 400.
- `GET /api/club` als Admin enthält `memberTeams` aus `rpc/club_member_teams`; als Trainer leeres Array und kein RPC-Aufruf.

- [ ] **Step 4: Prüfen und committen**

Run: `node --import tsx --test tests/club-permissions.test.mjs tests/club-invitations.test.mjs`, `npm run test:db`, `npm run lint`, `npm run typecheck`
Expected: grün.

```bash
git add -- supabase/migrations/20270101130000_berechtigungen.sql worker/storage.mjs tests/club-permissions.test.mjs tests/permissions.sql
git commit -m "Berechtigungen: Mitgliedsrechte ueber club_member_teams und API-Aktion permission" -- <dieselben Pfade>
```

---

### Task 7: Mitglieder-Reiter mit Teamliste und Kassenwart-Schalter

**Files:**
- Modify: `src/components/Club.jsx`
- Test: `tests/react-app.test.mjs` (Mock um `memberTeams:[]` ergänzen), `tests/club-permissions-ui.test.mjs` (neu)

**Interfaces:**
- Consumes: `ROLE_LABELS`, `TEAM_ROLE_LABELS` aus `../shared/permissions.mjs`; API-Antwort `memberTeams` (Task 6).
- Produces: Schalter mit `aria-label` „Kassenwart für <team_name>“, ruft `POST /api/club/member` mit `{action:'permission',userId,teamId,permission:'cash.write',enabled}`.

- [ ] **Step 1: `Club.jsx` anpassen**

- Import `TEAM_ROLE_LABELS` (und `ROLE_LABELS` als `roles` ersetzen oder beibehalten; die bisherige `roles`-Konstante durch `ROLE_LABELS` ersetzen, Texte gleich).
- `applyClub`: `memberTeams:d.memberTeams||[]` mit ablegen.
- Im Mitglieder-Block je Mitglied (`m`) die Zeilen für `club.memberTeams.filter(t=>t.user_id===m.user_id)` rendern, gruppiert nach `team_id`: `{team_name} · {TEAM_ROLE_LABELS[team_role]}` und ein Schalter. Als Schalter ein `<label className="flex min-h-11 cursor-pointer items-center gap-2">` mit `<input type="checkbox" className="size-5" aria-label={`Kassenwart für ${team_name}`} …>` und Text „Kassenwart“; bei wirksamem Recht aus Rolle (`m.role==='owner'||m.role==='admin'` oder `team_role==='coach'`) `checked` und `disabled` und ein Hinweis `darf als Vereinsadmin` bzw. `darf als Trainer`. Sonst `checked={t.permission==='cash.write'}`, `disabled={memberBusy===m.user_id}`.
- `onChange` legt `memberBusy` auf `m.user_id`, ruft `request('/api/club/member',{action:'permission',userId:m.user_id,teamId:t.team_id,permission:'cash.write',enabled:e.target.checked})`, danach `await reload()`, `notify.success('Kassenwart gespeichert.')`, bei Fehler `notify.error(error.message)`, `finally setMemberBusy('')`.
- Bestehende Anzeige `m.teams.join(' · ')` kann bleiben; die Teamliste darunter zeigt Rollen und Schalter.

- [ ] **Step 2: Bestehende UI-Tests anpassen**

In `tests/react-app.test.mjs` im `/api/club`-Mock `memberTeams:[]` ergänzen (alle Vorkommen von `members,invitations:[]` im Stub). Test fahren: `node --import tsx --test tests/react-app.test.mjs`.

- [ ] **Step 3: Neuer UI-Test `tests/club-permissions-ui.test.mjs`**

Aufbau wie der Club-Test in `tests/react-app.test.mjs` (jsdom, `render(React.createElement(App))`, `login()`, Konto-Menü → Verein). Mock `/api/club` mit `members`: `[{user_id:'owner-1',email:'owner@example.com',role:'owner',teams:[]},{user_id:'member-1',email:'coach@example.com',role:'trainer',teams:['U13']},{user_id:'member-2',email:'player@example.com',role:'player',teams:['U13']}]` und `memberTeams`: `[{user_id:'member-1',team_id:teamA.id,team_name:'U13',team_role:'coach',permission:null},{user_id:'member-2',team_id:teamA.id,team_name:'U13',team_role:'player',permission:null}]`. Prüfen:
- Schalter „Kassenwart für U13“ für Spieler ist vorhanden, nicht gesperrt, nicht angehakt; Klick sendet `action:'permission'`, `permission:'cash.write'`, `enabled:true`, `userId:'member-2'`, `teamId:teamA.id`.
- Schalter für Team-Coach ist angehakt und gesperrt, Hinweis „darf als Trainer“ sichtbar.
- Nach `reload` mit `permission:'cash.write'` ist der Spieler-Schalter angehakt.
- Schalter hat `min-h-11`-Zeile (Klasse des `<label>`) und `aria-label`.

- [ ] **Step 4: Prüfen und committen**

Run: `node --import tsx --test tests/club-permissions-ui.test.mjs tests/react-app.test.mjs`, `npm run lint`, `npm run typecheck`, `npm run build`
Expected: grün.

```bash
git add -- src/components/Club.jsx tests/react-app.test.mjs tests/club-permissions-ui.test.mjs
git commit -m "Berechtigungen: Mitglieder-Reiter mit Teamliste und Kassenwart-Schalter" -- <dieselben Pfade>
```
