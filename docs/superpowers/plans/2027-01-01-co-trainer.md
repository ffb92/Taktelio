# Co-Trainer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Co-Trainer Stufe 1 in Taktelio: Chat-Agent auf der Startseite mit zehn Lesewerkzeugen auf Verein, Kader, Termine, Pläne, Übungen, Taktik und Scouting, Plan- und Änderungsvorschläge mit „Übernehmen/Verwerfen“, feste proaktive Hinweise, Chatverlauf in der Datenbank, eine Kontingent-Reservierung je Nachricht.

**Architecture:** Neue Tabellen `coach_conversations`/`coach_messages` mit RLS nur für die eigene Person; Worker-Routen `/api/coach/*` hinter `can(access,'library.use')`. Der Agent-Loop (`worker/coach-agent.mjs`) ruft die Responses-API mit `tools` und höchstens drei Werkzeugrunden; Werkzeuge (`worker/coach-tools.mjs`) lesen mit dem Nutzer-Token (RLS) über `cloudQuery`. Vorschläge werden als jsonb an der Assistenten-Nachricht gespeichert und über den bestehenden Speicherweg (`POST /api/storage`-Logik) angewendet. Oberfläche: `CoachChat.jsx` auf der Startseite in `Training.jsx`, Gestaltung aus dem gewählten Designer-Entwurf.

**Tech Stack:** Postgres/Supabase (RLS, security invoker), Cloudflare Worker (ESM, `fetch` auf PostgREST und OpenAI Responses API), React/Vite, Tailwind, shadcn/ui, `node --import tsx --test`, PGlite für SQL-Tests, jsdom + Testing Library für UI-Tests.

**Spec:** `docs/superpowers/specs/2026-12-31-co-trainer-design.md`

**Abweichungen von der Spec (mit Begründung):**
- Spec §7 nennt den Planvorschlag `{kind:'plan', plan:{…}}`. Gebaut wird `{kind:'plan', record:{criteria, mode, plan}, teamId}`: „Übernehmen“ speichert über denselben Weg wie `POST /api/storage` `{action:'save'}`, und `normalizeRecord` verlangt den vollständigen Record (criteria, mode, plan).
- Spec §7 nennt bei `planChange` nur `{planId, changes}`. Der Vorschlag trägt zusätzlich `record` (vollständiger, geänderter Record), damit „Übernehmen“ ohne erneuten Modellaufruf speichern kann; der Server prüft beim Anwenden, dass `criteria`, `mode`, Blockzahl, `minutes`, `bufferMinutes`, `netPlayingMinutes`, `phase` und `groups` unverändert sind.
- Spec §8 nennt als Antwort `{conversationId, reply, proposal?}`. Dazu kommt `messageId` (die Oberfläche braucht sie für `POST /api/coach/apply`).
- Spec §6 `getTactics(teamId)` liefert die Liste (id, name); Inhalt eines Eintrags nur mit `id` und `kind` (`board`/`lineup`).
- Spec §9: Die zwei Startkarten „Mit KI planen“/„Selbst erstellen“ werden durch den Chat mit zwei Knöpfen „Genauer planen“ und „Manuell“ ersetzt; das bisherige Formular bleibt unverändert. Gestaltung aus dem Designer-Entwurf (`docs/03-design/co-trainer-mock-a|b.html`, Wahl durch Benni, Notizen `docs/03-design/co-trainer-notizen.md`). Designer-Entwürfe entstehen parallel; Aufgaben 1–7 laufen unabhängig davon, Aufgabe 8 wartet auf die Wahl.
- Spec §4: Monatskontingent 100 je Verein für die Pilotphase (Entscheidung Benni 01.01.2027) als eigene Migration `20270101162000_ai_quota_pilot.sql`.
- Spec §7 nennt `exerciseSuggestions` mit `exerciseIds`; „Übernehmen“ setzt dort nur `proposal_status='applied'`.

## Global Constraints

- Branch `feature/co-trainer` ab `main` (c95f967). Bestehende Dateien nur an den in der Aufgabe genannten Stellen ändern.
- Migrationen (Zeitstempel > 20270101150000): `supabase/migrations/20270101160000_coach_chat.sql`, `20270101161000_coach_account.sql`, `20270101162000_ai_quota_pilot.sql`; alle drei ans Listenende von `scripts/database-schema.mjs` in dieser Reihenfolge; SQL-Tests `'coach.sql'`, `'coach-account.sql'`, `'ai-quota-pilot.sql'` in die Liste in `tests/database.test.mjs` (nach `'team-cash-roster.sql'`).
- Jede neue Tabelle: `alter table public.<tabelle> enable row level security;` dann `revoke all on public.<tabelle> from public,anon,authenticated;` vor den Grants.
- Export/Purge wörtlich aus `supabase/migrations/20270101141000_team_cash_account.sql` übernehmen (jüngste Fassung von `private.export_user_data`, `private.purge_account_data` und der beiden `public.*`-Wrapper) und um die Chat-Schlüssel erweitern.
- Chat-Gate: `can(workspaceAccess(ctx.role),'library.use')`; ohne Recht 403 `Dieser Bereich ist Trainern vorbehalten.`
- Feste Meldungen: `Bitte anmelden.` (401), `Ungültige Anfrage.` (400), `Gültige Anfragekennung erforderlich.` (400), `Bitte eine Nachricht eingeben.` (400), `Methode nicht erlaubt.` (405), `Anfrage nicht erlaubt.` (Origin, 403), `Unterhaltung nicht gefunden.` (404), `Vorschlag nicht gefunden.` (404), `Dieser Vorschlag ist nicht mehr offen.` (409), `Diese Einheit ist nicht mehr vorhanden.` (404), `Diese Änderung ist nicht erlaubt.` (422), `Nur Trainer dieser Mannschaft können die Einheit für die Mannschaft freigeben.` (403), `Der Modellzugang ist noch nicht eingerichtet. Es wurde keine KI-Anfrage ausgeführt.` (503), `Für dieses Modell ist keine Kostenregel freigegeben.` (503), `Der Co-Trainer antwortet gerade nicht. Bitte erneut versuchen.` (502), `Der Co-Trainer braucht gerade zu lange. Bitte erneut versuchen.` (504); Kontingent-Codes wie in `worker/api.mjs:183` (`LIMIT_MESSAGES`, Status 429 für quota/budget/rate/running/disabled, sonst 409).
- Modell aus `env.AI_MODEL` mit Regel aus `AI_MODELS` (`worker/limits.mjs`); eine Reservierung je Nachricht (`limitGate` reserve/finish, `requestFingerprint`), Reservierungspuffer 100000 microUSD, `max_output_tokens` 2500 je Aufruf, höchstens drei Werkzeugrunden, Gesamtdeadline 60 Sekunden.
- Keine Schreibwerkzeuge; Werkzeuge lesen mit Nutzer-Token (RLS) und filtern `workspace_id=eq.<ctx.workspaceId>`; gelöschte Kaderzeilen (`deleted=true`) nie an das Modell.
- Kein neues npm-Paket. Neue Bedienelemente mindestens `min-h-11` (44 px), sichtbarer Fokus, Kontrast ≥ 4,5:1.
- Commits nur mit den in der Aufgabe genannten Pfaden: `git add -- <pfade> && git commit -m "…" -- <pfade>`, nie `git add -A`. `STATUS.md` ist lokal ausgeschlossen und wird nicht committet.
- Prüfbefehle: gezielt `node --import tsx --test tests/<datei>.test.mjs`; `npm run test:db` (nur `tests/database.test.mjs`, PGlite); vor Abschluss `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`. Die volle Suite dauert lange: im Hintergrund starten oder gezielt fahren.
- Live-URL `https://www.taktelio.app`, App unter `/app`.

## Review Focus

1. Fremde Kennungen: `conversationId`, `teamId`, `eventId`, `planId`, `messageId` eines anderen Vereins oder einer anderen Person liefern 404 `Unterhaltung nicht gefunden.`/`Vorschlag nicht gefunden.`/`Diese Einheit ist nicht mehr vorhanden.` oder leere Listen — nie Daten des anderen.
2. Rechte: `player` bekommt auf jeder `/api/coach/*`-Route 403, ohne Modellaufruf und ohne Reservierung; ohne `tactics.write` fehlt `get_tactics` in der Werkzeugliste des Modellaufrufs, ohne `scouting.write` fehlt `list_scouting`, direkte Aufrufe liefern `{error:'Keine Berechtigung.'}`.
3. Agent-Grenzen: mehr als drei Werkzeugrunden enden nach Runde 3 mit einer Antwort ohne Werkzeuge; Deadline 60 s endet in 504 ohne gespeicherte Nachrichten; vor einem Folgeaufruf mit `usage + maxCostMicroUsd(...) > 100000` bricht der Loop mit einer Antwort ab, ohne weiterzurufen.
4. Manipulierter Vorschlag: `planChange` mit geänderten `criteria`, `mode`, Blockzahl, `minutes`/`bufferMinutes`/`netPlayingMinutes`/`phase`/`groups` oder fremder `planId` endet in 422/404, der gespeicherte Plan bleibt unverändert, `proposal_status` bleibt `open`.
5. Doppeltes Übernehmen: zweiter `apply`-Aufruf auf einen bereits angewendeten oder verworfenen Vorschlag endet in 409, kein zweiter Plan.

---

### Task 1: Datenbank – Tabellen, RLS, SQL-Test

**Files:**
- Create: `supabase/migrations/20270101160000_coach_chat.sql`
- Create: `tests/coach.sql`
- Modify: `scripts/database-schema.mjs` (Eintrag ans Listenende)
- Modify: `tests/database.test.mjs` (SQL-Testliste `'coach.sql'`)

**Interfaces:**
- Consumes: `public.workspaces`, `public.teams`, `public.memberships`, `auth.users`, `auth.uid()`.
- Produces: Tabellen `public.coach_conversations` (`id uuid pk default gen_random_uuid()`, `workspace_id uuid not null references public.workspaces(id) on delete cascade`, `user_id uuid not null references auth.users(id) on delete cascade`, `team_id uuid references public.teams(id) on delete set null`, `title text not null check(char_length(title) between 1 and 120)`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`) und `public.coach_messages` (`id uuid pk default gen_random_uuid()`, `conversation_id uuid not null references public.coach_conversations(id) on delete cascade`, `role text not null check(role in ('user','assistant'))`, `content text not null check(char_length(content)<=12000)`, `proposal jsonb`, `proposal_status text not null default 'open' check(proposal_status in ('open','applied','discarded'))`, `input_tokens integer`, `output_tokens integer`, `cost_microusd bigint`, `created_at timestamptz not null default now()`, Check `proposal_status='open' or proposal is not null`).

- [ ] **Step 1: SQL-Test schreiben (`tests/coach.sql`)**

Beginnt mit `begin;` und `do $$ … end $$;`-Blöcken wie `tests/team-cash.sql`. Geprüft wird:
- Exakte Spaltenlisten per `string_agg(column_name,',' order by column_name)`: `coach_conversations` = `created_at,id,team_id,title,updated_at,user_id,workspace_id`; `coach_messages` = `content,conversation_id,cost_microusd,created_at,id,input_tokens,output_tokens,proposal,proposal_status,role`.
- RLS an auf beiden Tabellen; Policies `coach_conversations_select/insert/update/delete`, `coach_messages_select/insert/update/delete` vorhanden (8 Insgesamt).
- Rechte: authenticated hat SELECT/INSERT/UPDATE/DELETE auf beiden Tabellen; TRUNCATE/TRIGGER/REFERENCES false; anon hat nichts.
- Rollenverhalten mit `set local role authenticated` und `set local request.jwt.claims` wie `tests/scouting.sql`: Person A (Mitglied eines Vereins) legt Unterhaltung und Nachricht an; Person B (Mitglied desselben Vereins) sieht in beiden Tabellen keine Zeile von A und ihr INSERT in A's Unterhaltung scheitert (`insufficient_privilege` oder 0 Zeilen); Person A sieht eigene Zeilen, aktualisiert `proposal_status` und löscht die Unterhaltung; danach sind die Nachrichten weg (Kaskade); Check `proposal_status='bogus'` und `role='system'` schlagen fehl; `proposal` null mit `proposal_status='applied'` schlägt fehl.

- [ ] **Step 2: Test rot laufen lassen**

Run: `npm run test:db` — Expected: FAIL mit `relation public.coach_conversations does not exist`.

- [ ] **Step 3: Migration schreiben (`20270101160000_coach_chat.sql`)**

Tabellen und Checks wie in Interfaces; Indizes `create index coach_conversations_user on public.coach_conversations(user_id, updated_at desc);` und `create index coach_messages_conversation on public.coach_messages(conversation_id, created_at);`. Dann `enable row level security` für beide, `revoke all on public.coach_conversations,public.coach_messages from public,anon,authenticated;`, danach `grant select,insert,update,delete on public.coach_conversations,public.coach_messages to authenticated;`.

Policies (alle `to authenticated`):
- `coach_conversations_select`: `using(user_id=(select auth.uid()))`.
- `coach_conversations_insert`: `with check(user_id=(select auth.uid()) and workspace_id in (select workspace_id from public.memberships where user_id=(select auth.uid())))`.
- `coach_conversations_update`: `using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()) and workspace_id in (select workspace_id from public.memberships where user_id=(select auth.uid())))`.
- `coach_conversations_delete`: `using(user_id=(select auth.uid()))`.
- `coach_messages_select/update/delete`: `using(exists(select 1 from public.coach_conversations c where c.id=conversation_id and c.user_id=(select auth.uid())))` (Update zusätzlich `with check` mit derselben Bedingung).
- `coach_messages_insert`: `with check(exists(select 1 from public.coach_conversations c where c.id=conversation_id and c.user_id=(select auth.uid())))`.

- [ ] **Step 4: Migration registrieren**

`scripts/database-schema.mjs`: `'supabase/migrations/20270101160000_coach_chat.sql'` ans Listenende. `tests/database.test.mjs`: `'coach.sql'` ans Ende der SQL-Testliste in der `for`-Schleife.

- [ ] **Step 5: Tests grün laufen lassen**

Run: `npm run test:db` — Expected: PASS. Zusätzlich `node --import tsx --test tests/apply-migrations.test.mjs` — Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -- supabase/migrations/20270101160000_coach_chat.sql tests/coach.sql scripts/database-schema.mjs tests/database.test.mjs
git commit -m "Co-Trainer: Chatverlauf-Tabellen mit RLS als Migration und SQL-Test" -- supabase/migrations/20270101160000_coach_chat.sql tests/coach.sql scripts/database-schema.mjs tests/database.test.mjs
```

---

### Task 2: Kontolöschung, Datenexport, Pilot-Kontingent

**Files:**
- Create: `supabase/migrations/20270101161000_coach_account.sql`
- Create: `supabase/migrations/20270101162000_ai_quota_pilot.sql`
- Create: `tests/coach-account.sql`
- Create: `tests/ai-quota-pilot.sql`
- Modify: `scripts/database-schema.mjs` (beide ans Listenende, nach Task 1)
- Modify: `tests/database.test.mjs` (`'coach-account.sql','ai-quota-pilot.sql'` in die Liste)
- Modify: `docs/datenexport.md` (Export-Schlüssel)

**Interfaces:**
- Consumes: Tabellen aus Task 1; `private.purge_account_data(uuid)`, `private.export_user_data()` und die beiden `public.*`-Wrapper wörtlich aus `supabase/migrations/20270101141000_team_cash_account.sql`; `public.workspace_entitlements.monthly_generations`.
- Produces: Purge löscht `coach_messages` über die eigenen Unterhaltungen und `coach_conversations` der Person, Zähler `coach_messages`, `coach_conversations`; Export enthält `coachConversations` und `coachMessages`; `workspace_entitlements.monthly_generations` Default 100, bestehende Zeilen unter 100 auf 100.

- [ ] **Step 1: SQL-Tests schreiben**

`tests/coach-account.sql` (Muster `tests/team-cash-account.sql`): Nutzer mit Unterhaltung, Nachricht (mit Vorschlag) und je einer Zeile fremder Person; `select private.purge_account_data(p_user)` löscht nur die eigenen zwei Tabellenzeilen, Zähler `coach_messages`/`coach_conversations` stimmen, fremde Zeilen bleiben; `select private.export_user_data()` enthält die Schlüssel `coachConversations` (eigene Unterhaltung, Titel, team_id, Zeitstempel) und `coachMessages` (Rolle, Inhalt, proposal, proposal_status) und keine Nachricht der fremden Person.
`tests/ai-quota-pilot.sql` (Muster `tests/ai-limits.sql`): Nutzer anlegen, `public.create_workspace('Quota Test')` als authenticated, dann ist `select monthly_generations from public.workspace_entitlements where workspace_id=current_setting('test.club')::uuid` = 100; `column_default` von `workspace_entitlements.monthly_generations` enthält `100`.

- [ ] **Step 2: Tests rot laufen lassen**

Run: `npm run test:db` — Expected: FAIL (fehlende Schlüssel bzw. Default 30).

- [ ] **Step 3: Migrationen schreiben**

`20270101161000_coach_account.sql`: Kopfkommentar nennt die Basis `20270101141000_team_cash_account.sql`; beide Funktionen und Wrapper wörtlich übernehmen und ergänzen:
- Purge vor dem Ende: `delete from public.coach_messages m using public.coach_conversations c where m.conversation_id=c.id and c.user_id=p_user; get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('coach_messages',n); delete from public.coach_conversations where user_id=p_user; get diagnostics n=row_count; v_counts:=v_counts||jsonb_build_object('coach_conversations',n);`
- Export: zwei neue Schlüssel im selben Stil wie der `scoutingPlayers`-Block (`jsonb_agg(jsonb_build_object(...) order by …)`): `coachConversations` aus `coach_conversations where user_id=auth.uid()` und `coachMessages` aus `coach_messages m join coach_conversations c on c.id=m.conversation_id where c.user_id=auth.uid()`.
- `revoke all on function …` und `grant execute … to authenticated` für beide Funktionen und Wrapper wie in der Basis.

`20270101162000_ai_quota_pilot.sql`:
```sql
-- Monatskontingent fuer die Pilotphase (Entscheidung 01.01.2027): 100 Generierungen je Verein.
alter table public.workspace_entitlements alter column monthly_generations set default 100;
update public.workspace_entitlements set monthly_generations = 100 where monthly_generations < 100;
```

- [ ] **Step 4: Registrieren und Doku**

Beide Dateien ans Listenende von `scripts/database-schema.mjs`; beide SQL-Tests in `tests/database.test.mjs`. In `docs/datenexport.md` die Export-Schlüssel `coachConversations` und `coachMessages` in der Schlüsseltabelle nachtragen (Beschreibung: eigene Chat-Unterhaltungen und Nachrichten des Co-Trainers inklusive Vorschlägen).

- [ ] **Step 5: Tests grün laufen lassen**

Run: `npm run test:db` — Expected: PASS. `node --import tsx --test tests/apply-migrations.test.mjs` — Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -- supabase/migrations/20270101161000_coach_account.sql supabase/migrations/20270101162000_ai_quota_pilot.sql tests/coach-account.sql tests/ai-quota-pilot.sql scripts/database-schema.mjs tests/database.test.mjs docs/datenexport.md
git commit -m "Co-Trainer: Export, Purge und Pilot-Kontingent 100 als Migrationen" -- supabase/migrations/20270101161000_coach_account.sql supabase/migrations/20270101162000_ai_quota_pilot.sql tests/coach-account.sql tests/ai-quota-pilot.sql scripts/database-schema.mjs tests/database.test.mjs docs/datenexport.md
```

---

### Task 3: Gemeinsame Regeln – `shared/coach.mjs`

**Files:**
- Create: `shared/coach.mjs`
- Create: `tests/coach-rules.test.mjs`

**Interfaces:**
- Consumes: `normalizeRecord` aus `shared/training-plan.mjs`; `EXERCISE_TOPICS` aus `shared/exercise-schema.mjs`.
- Produces: `COACH_MESSAGE_MAX=4000`, `COACH_HISTORY_LIMIT=20`; `coachConversationTitle(message) → string` (erste Zeile zusammengezogen, ≤60 Zeichen, bei Kürzung `…` am Ende, leer → `Neue Unterhaltung`); `isCoachUuid(value) → boolean` (UUID-Muster `/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i`); `validCoachMessage(value) → boolean` (getrimmt 1..4000 Zeichen, Typ string); `normalizeCoachProposal(value) → object|null`; `parseCoachAnswer(text) → {reply, proposal}`; `validPlanChange(existingPayload, nextRecord) → boolean`; `coachSuggestions({events, plans, exercises, now}) → hints[]`.

- [ ] **Step 1: Test schreiben (`tests/coach-rules.test.mjs`)**

Fälle:
- `coachConversationTitle`: langer Text mit Zeilenumbrüchen wird einzeilig und auf 60 Zeichen mit `…` gekürzt; leer → `Neue Unterhaltung`.
- `validCoachMessage`: `'Hallo'` true, `''` und `'   '` false, 4001 Zeichen false.
- `normalizeCoachProposal`:
  - `{kind:'plan', record:{criteria:<gültig players 12 minutes 60 age U13 goal Pässe material Bälle space Platz notes ''>, mode:'hybrid', plan:{title:'T',summary:'S',blocks:[zwei gültige Blöcke mit minutes 30+30 und groups summing 12]}}}` → `{kind:'plan', record:{…}, teamId:null}`.
  - gleicher Record mit `criteria.players=2` → `null`; `mode:'x'` → `null`; `proposal` null → `null`.
  - `planChange` mit gültiger `planId`, `changes:[{blockIndex:0,field:'Titel',from:'A',to:'B'}]`, `record` → normalisiert; `planId:'x'` → `null`; `changes:[]` → `null`; mehr als 12 changes → `null`.
  - `exerciseSuggestions` mit 3 IDs `['tk-001','tk-002','ex-abcdefabcdefabcdefabcdef']` → normalisiert, Duplikate entfernt; 6 IDs → `null`; leere Liste → `null`.
- `parseCoachAnswer`: gültiges JSON `{"reply":"Text","proposal":null}` → reply Text, proposal null; `{"reply":"Text","proposal":<ungültig>}` → proposal null, reply Text; reiner Text `'Hallo'` → reply Hallo, proposal null.
- `validPlanChange`: Basis-Plan (criteria `{age:'U13',players:12,minutes:60,goal:'Passspiel',material:'',space:'',notes:''}`, mode hybrid, zwei Blöcke je 30 Minuten, groups `[12]`/`[12]`, phase Hauptteil/Spielform, bufferMinutes 2/2, netPlayingMinutes 20/20) und Kopie mit geändertem `blocks[0].title`/`easier`/`sourceExerciseId` → true; Kopie mit `criteria.goal` geändert → false; `minutes` eines Blocks geändert → false; dritter Block → false; `groups` geändert → false; `phase` geändert → false.
- `coachSuggestions`: Events `[{id:'e1',title:'Training',startsAt:<morgen>,teamName:'U13',trainingPlanId:null},{id:'e2',…,trainingPlanId:'p1'}]`, `now` fest → erster Hinweis `{id:'event', kind:'eventWithoutPlan', eventId:'e1', title:'Training'}`; Pläne `[{id:'p1',goal:'Passspiel',updatedAt:'2027-01-01T00:00:00Z'}]`, Katalog mit drei `topic:'Passspiel'`-Übungen und einer anderen → zweiter Hinweis `{id:'ideas', kind:'exerciseIdeas', topic:'Passspiel'}` mit genau diesen drei `exerciseIds` (Objekte `{id,title,duration,topic}`); ohne Events/Pläne → `[]`.

- [ ] **Step 2: Test rot laufen lassen**

Run: `node --import tsx --test tests/coach-rules.test.mjs` — Expected: FAIL (Modul fehlt).

- [ ] **Step 3: Implementieren (`shared/coach.mjs`)**

Exporte wie in Interfaces. `normalizeCoachProposal` prüft `kind` per `===` und gibt nur die definierten Felder zurück:
- `plan`: `normalizeRecord(value.record)` muss gültig sein; `teamId` nur wenn `isCoachUuid(value.teamId)`, sonst `null`.
- `planChange`: `isCoachUuid(value.planId)`; `changes` Array 1..12, jedes `{blockIndex: integer ≥0, field: string 1..40, from: string ≤400, to: string ≤400}`; `record` über `normalizeRecord`.
- `exerciseSuggestions`: `exerciseIds` Array 1..5 aus Strings `/^(tk-|ex-)[a-zA-Z0-9-]{1,40}$/`, dedupliziert; `note` String auf 300 Zeichen gekürzt (fehlend → `''`).
`validPlanChange`: beide über `normalizeRecord`; `JSON.stringify(criteria)` und `mode` gleich; `blocks.length` gleich; je Block `minutes`, `bufferMinutes`, `netPlayingMinutes`, `phase`, `groups` (tief) gleich — übrige Blockfelder und `plan.title`/`plan.summary` dürfen abweichen.
`coachSuggestions`: erster kommender, nicht abgesagter Termin ohne `trainingPlanId` (nach `startsAt` sortiert, `startsAt >= now`); letzter Plan mit nichtleerem `goal` (nach `updatedAt` absteigend) → `goal.toLowerCase()` in Wörter zerlegen, ersten Treffer aus `EXERCISE_TOPICS` suchen (`topic.toLowerCase()` im `goal` enthalten), passende Übungen `e.topic===topic` bis 3 nehmen, sonst die ersten drei Katalogübungen; Hinweis `{id:'ideas', kind:'exerciseIdeas', topic: topic||goal.slice(0,60), exercises:[{id,title,duration,topic}]}`.

- [ ] **Step 4: Test grün laufen lassen**

Run: `node --import tsx --test tests/coach-rules.test.mjs` — Expected: PASS. Danach `npm run typecheck` — Expected: PASS (JSDoc an exportierten Funktionen mit Optionsobjekten nicht vergessen).

- [ ] **Step 5: Commit**

```bash
git add -- shared/coach.mjs tests/coach-rules.test.mjs
git commit -m "Co-Trainer: Vorschlags- und Hinweisregeln in shared/coach.mjs" -- shared/coach.mjs tests/coach-rules.test.mjs
```

---

### Task 4: Werkzeuge – `worker/coach-tools.mjs`

**Files:**
- Create: `worker/coach-tools.mjs`
- Modify: `worker/storage.mjs` (`loadCatalog(ctx)` herausziehen, `cloudCatalog(request)` ruft sie)
- Create: `tests/coach-tools.test.mjs`

**Interfaces:**
- Consumes: `cloudQuery` und neu `loadCatalog(ctx)` aus `worker/storage.mjs`; `selectExercises` aus `worker/catalog.mjs`; `can` aus `shared/permissions.mjs`; `isUuid` aus `shared/events.mjs`; `EXERCISE_TOPICS` aus `shared/exercise-schema.mjs`.
- Produces: `coachToolSchemasFor(access) → tool[]` (OpenAI-Responses-Format `{type:'function', name, description, parameters}`); Werkzeugnamen `get_club`, `get_roster`, `list_events`, `get_event`, `list_plans`, `get_plan`, `search_exercises`, `get_exercise`, `get_tactics`, `list_scouting`; `runCoachTool(ctx, access, name, args) → Promise<object>`.

- [ ] **Step 1: Test schreiben (`tests/coach-tools.test.mjs`)**

Stubt `globalThis.fetch` wie `tests/exercise-ai.test.mjs` (Routen `/rest/v1/...`). Geprüft wird:
- `coachToolSchemasFor` mit Trainer-Access (`{role:'trainer',teams:[]}`) enthält alle 10 Werkzeuge; mit `{role:'player',teams:[]}` (kein `tactics.write`, kein `scouting.write`) fehlen `get_tactics` und `list_scouting`; direkter `runCoachTool(..., 'get_tactics', …)` bzw. `'list_scouting'` liefert `{error:'Keine Berechtigung.'}`. Rollenmatrix (`shared/permissions.mjs`): `owner`/`admin`/`trainer` haben `library.use`, `tactics.write`, `scouting.write`; `player` keins davon.
- `get_roster`: Stub liefert `workspace_roster`-Zeilen inkl. einer Zeile mit `deleted:true` und einer Coach-Zeile; Antwort enthält nur nicht gelöschte Personen, `teamRole`, `email` (null bleibt null), kein Telefon, keine fremde Mannschaft; ungültige `teamId` → `{error:'Ungültige Anfrage.'}`; fremde Mannschaft (nicht in `teams`-Antwort des Stubs) → `{error:'Mannschaft nicht gefunden.'}`.
- `list_events`: Stub liefert zwei Termine und Antworten inkl. einer Antwort einer Coach-Person; Zählung zählt nur Antworten von `team_role='player'`, `open` = Spieler ohne Antwort, `total` = Zahl der Spieler.
- `search_exercises`: liefert höchstens 8 Übungen aus dem Stub-Katalog, nur Felder `{id,title,topic,phase,duration,playersMin,playersMax,ageMin,ageMax}`; ohne `age`/`players` greift Standard (`U15`, 12) und kein Absturz.
- `list_plans` mit `teamId`: filtert die Stub-Zeilen auf `team_id===teamId`; `get_plan` mit fremder/unbekannter ID → `{error:'Diese Einheit ist nicht mehr vorhanden.'}`.
- `list_scouting` ohne `id`: nur Basisfelder, kein `phone`/`email`/`social_media`; mit `id` (UUID): enthält Details und Notizen.
- Unbekanntes Werkzeug → `{error:'Unbekanntes Werkzeug.'}`; `args` als Nicht-Objekt → `{error:'Ungültige Anfrage.'}`.

- [ ] **Step 2: Test rot laufen lassen**

Run: `node --import tsx --test tests/coach-tools.test.mjs` — Expected: FAIL (Modul fehlt).

- [ ] **Step 3: `loadCatalog` in `worker/storage.mjs` herausziehen**

Den Rumpf von `cloudCatalog(request)` in `export async function loadCatalog(ctx){…}` verschieben (gleicher Code, `ctx` statt `await cloudContext(request)`), `cloudCatalog(request)` wird zu `export async function cloudCatalog(request){return loadCatalog(await cloudContext(request))}`. Verhalten unverändert.

- [ ] **Step 4: Werkzeuge implementieren (`worker/coach-tools.mjs`)**

`coachToolSchemasFor(access)`: Basisliste aller zehn Definitionen, `get_tactics` nur wenn `can(access,'tactics.write')`, `list_scouting` nur wenn `can(access,'scouting.write')`. Parameter (alle `additionalProperties:false`, Pflichtfelder wie beschrieben):
- `get_club` `{}`: Verein (Name aus `workspaces?id=eq.<wid>`), `teams:[{id,name,myRole (aus access.teams), playerCount}]` (playerCount = `team_members` mit `role=eq.player` der Mannschaften).
- `get_roster` `{teamId}`: Mannschaftsprüfung `teams?id=eq.<teamId>&workspace_id=eq.<wid>&select=id` (sonst `{error:'Mannschaft nicht gefunden.'}`), `rpc/workspace_roster` `{wid}`, Zeilen der Mannschaft ohne `deleted`, `{name, teamRole: team_role, email: email||null}`.
- `list_events` `{teamId?, from?, to?}`: Standard `from=jetzt`, `to=jetzt+8 Wochen` (ISO); `events?workspace_id=eq.<wid>[&team_id=eq.<teamId>]&cancelled_at=is.null&starts_at=gte.<from>&starts_at=lt.<to>&select=id,team_id,title,kind,starts_at,ends_at,opponent,is_home,competition,match_number,training_plan_id&order=starts_at.asc&limit=50`; Antworten `event_responses?event_id=in.(…)&select=event_id,user_id,status`; Spieler-IDs aus `workspace_roster` mit `team_role==='player' && !deleted`; Ausgabe je Termin `{id, teamId, title, kind, startsAt, endsAt, opponent, isHome, competition, matchNumber, hasPlan: Boolean(training_plan_id), counts:{accepted,declined,maybe,open,total}}` (nur Spielerantworten zählen).
- `get_event` `{eventId}`: `events?id=eq.<eventId>&workspace_id=eq.<wid>&select=…` (sonst `{error:'Termin nicht gefunden.'}`), Antworten mit Namen aus `workspace_roster`, verknüpfte Aufstellung/Taktik als `{id,name}` (`lineups`/`tactic_boards` per `id=eq.`, RLS), eigener Plan als `{id,title}` aus `training_plans?id=eq.<training_plan_id>&select=id,payload` (nur wenn RLS die Zeile liefert).
- `list_plans` `{teamId?, limit?}`: `training_plans?workspace_id=eq.<wid>&select=id,payload,updated_at,team_id&order=updated_at.desc&limit=50`, optional `team_id===teamId` filtern, max `limit` (Standard 10, höchstens 20), Ausgabe `{id,title,minutes,goal,updatedAt,teamId,name: payload.plan.title}`.
- `get_plan` `{planId}`: `training_plans?id=eq.<planId>&workspace_id=eq.<wid>&select=id,payload,team_id,updated_at`; leer → `{error:'Diese Einheit ist nicht mehr vorhanden.'}`; sonst `{id, record: payload, teamId}`.
- `search_exercises` `{query?, topic?, age?, players?}`: `age` aus `['U9','U11','U13','U15','U17 / U19','Senioren']`, sonst `'U15'`; `players` clamp 6..24, sonst 12; `topic` muss in `EXERCISE_TOPICS` sein (sonst leer); `criteria={age, players, goal: topic||query||'', notes: query||'', material:'', space:''}`; `selectExercises(criteria, await loadCatalog(ctx))`, erste 8 als oben genannte Felder.
- `get_exercise` `{id}`: `loadCatalog(ctx)` und `find(e=>e.id===id)` → Übung (ohne `scope`/`mine`? mit), sonst `{error:'Übung nicht gefunden.'}`.
- `get_tactics` `{teamId?, id?, kind?}`: ohne `id` Listen `tactic_boards`/`lineups` `?workspace_id=eq.<wid>[&team_id=eq.<teamId>]&select=id,name,updated_at` → `{boards:[{id,name}], lineups:[{id,name}]}`; mit `id` und `kind` (`'board'|'lineup'`) Einzeleintrag `?id=eq.<id>&workspace_id=eq.<wid>&select=id,name,payload` → `{id,name,payload}` oder `{error:'Eintrag nicht gefunden.'}`.
- `list_scouting` `{query?, id?}`: ohne `id` `scouting_players?workspace_id=eq.<wid>&select=id,created_by,shared_team_id,name,birth_year,position,current_club,current_team,status,rating,updated_at&order=updated_at.desc&limit=50`, optional in JS auf `query` filtern (Name, Verein, Mannschaft, case-insensitiv), max 20 ausgeben; mit `id` (UUID) `scouting_players?id=eq.<id>&workspace_id=eq.<wid>&select=…phone,email,social_media…` plus `scouting_notes?player_id=eq.<id>&select=observed_on,opponent,note&order=observed_on.desc` → `{player, notes}` oder `{error:'Spieler nicht gefunden.'}`.
Alle Werkzeuge: `args` kein Objekt → `{error:'Ungültige Anfrage.'}`; `workspace_id=eq.<ctx.workspaceId>` in jeder Abfrage.

- [ ] **Step 5: Tests grün laufen lassen**

Run: `node --import tsx --test tests/coach-tools.test.mjs tests/exercise-ai.test.mjs tests/api.test.mjs` — Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -- worker/coach-tools.mjs worker/storage.mjs tests/coach-tools.test.mjs
git commit -m "Co-Trainer: Lesewerkzeuge mit Rechtepruefung und Katalog-Helfer" -- worker/coach-tools.mjs worker/storage.mjs tests/coach-tools.test.mjs
```

---

### Task 5: Agent-Loop – `worker/coach-agent.mjs`

**Files:**
- Create: `worker/coach-agent.mjs`
- Create: `tests/coach-agent.test.mjs`

**Interfaces:**
- Consumes: `usageCost`, `maxCostMicroUsd`, `aiModelRule` aus `worker/limits.mjs`; `parseCoachAnswer` aus `shared/coach.mjs`.
- Produces: `COACH_MAX_TOOL_ROUNDS=3`, `COACH_DEADLINE_MS=60000`, `COACH_MAX_OUTPUT_TOKENS=2500`, `COACH_RESERVE_MICROUSD=100000`; `runCoachAgent({env, modelRule, instructions, messages, tools, runTool, now?, fetchImpl?}) → Promise<{ok:true, reply, proposal, usage} | {ok:true, timedOut:true, usage} | {ok:false, failure:'upstream'|'incomplete'|'too_large', usage}>`; `usage` ist `{cost_microusd,input_tokens,output_tokens}|null`; `messages` ist `[{role:'user'|'assistant', content:string}]`; `runTool(name, args) → Promise<object>`.

- [ ] **Step 1: Test schreiben (`tests/coach-agent.test.mjs`)**

Stubt `globalThis.fetch` mit einer Antwortfolge für `https://api.openai.com/v1/responses` (Status `completed`, `usage:{input_tokens,output_tokens}`, `output:[…]`). Geprüft wird:
- Ein Werkzeugaufruf, dann Textantwort: erste Antwort `output:[{type:'function_call',call_id:'c1',name:'get_roster',arguments:'{"teamId":"…"}'}]`, zweite Antwort `output:[{type:'message',content:[{type:'output_text',text:'{"reply":"12 Spieler.","proposal":null}'}]}]`; `runTool` wird einmal mit `get_roster` und den Argumenten gerufen; zweiter Request enthält `{type:'function_call_output',call_id:'c1',output:<JSON des Ergebnisses>}` in `input`; Ergebnis `{ok:true, reply:'12 Spieler.', proposal:null}`, usage summiert beide Aufrufe.
- Drei Werkzeugrunden, vierte Antwort ruft weiter Werkzeuge → vierter Aufruf (ohne `tools`) wird gemacht, Werkzeuge nur 3-mal ausgeführt, Antworttext übernommen.
- Deadline: `now` liefert Werte, mit denen vor dem ersten oder zweiten Aufruf die Restzeit ≤ 0 ist → `{ok:true, timedOut:true}`, kein Fetch nach Ablauf.
- Kostengrenze: `usage` nach erstem Aufruf so hoch, dass `cost + maxCostMicroUsd(...) > 100000` → zweiter Aufruf nicht mehr, Antwort `{ok:true, reply:…}` ohne Werkzeugrunde (Fehlertext der Abbruchantwort, siehe Schritt 3).
- Modell `gpt-6-luna` → Request enthält `reasoning:{effort:'low'}`, `store:false`, `tool_choice:'auto'`, `tools`; `max_output_tokens:2500`; nie `Authorization` mit leerem Key prüfen.
- Upstream 500 → `{ok:false, failure:'upstream'}`, `data.status!=='completed'` → `{ok:false, failure:'incomplete'}`.
- Ungültiges JSON als `arguments` → Werkzeug wird mit `{}` gerufen, kein Absturz.

- [ ] **Step 2: Test rot laufen lassen**

Run: `node --import tsx --test tests/coach-agent.test.mjs` — Expected: FAIL (Modul fehlt).

- [ ] **Step 3: Implementieren (`worker/coach-agent.mjs`)**

Schleife wie in Interfaces: Start `input=[...messages]`, `deadline=now()+COACH_DEADLINE_MS`, `usage=null`, `toolRounds=0`, `finalOnly=false`.
Je Runde: Restzeit prüfen (`deadline-now()<=1000` → `{ok:true, timedOut:true, usage}`); Request-Payload `{model:env.AI_MODEL, service_tier:'default', store:false, max_output_tokens:COACH_MAX_OUTPUT_TOKENS, ...(modelRule.reasoningEffort?{reasoning:{effort:modelRule.reasoningEffort}}:{}), instructions, input, ...(finalOnly?{}:{tools, tool_choice:'auto'})}`; Bytes ≤ 100000, sonst `{ok:false, failure:'too_large', usage}`; wenn `usage` besteht: `usage.cost_microusd + maxCostMicroUsd(env.AI_MODEL, bytes, COACH_MAX_OUTPUT_TOKENS) > COACH_RESERVE_MICROUSD` → `{ok:true, reply:'Die Anfrage war zu umfangreich für eine Antwort. Bitte die Frage kürzen.', proposal:null, usage}`.
Fetch mit `AbortSignal.timeout(Math.max(1, deadline-now()))`; Abort/Netzfehler → bei Timeout `{ok:true, timedOut:true, usage}`, sonst `{ok:false, failure:'upstream', usage}`; `!response.ok` → `upstream`; `data.status!=='completed'` → `incomplete`; Usage summieren wie `worker/api.mjs:194`.
`output`-Items: `function_call`-Einträge sammeln. Wenn Aufrufe und `toolRounds<COACH_MAX_TOOL_ROUNDS`: `toolRounds++`, `input=[...input,...output]`, je Aufruf `runTool(name, args)` (Fehler des Werkzeugs werden als `{error:...}`-Objekt übergeben), `input.push({type:'function_call_output', call_id, output: JSON.stringify(result)})`, weiter. Wenn Aufrufe und `toolRounds===COACH_MAX_TOOL_ROUNDS`: `finalOnly=true`, `input=[...input,...output,{role:'user',content:'Werkzeugrunden erschöpft. Antworte jetzt mit dem, was du hast, ohne weitere Werkzeuge.'}]`, weiter. Sonst Text aus `type==='message'`-Items (`content` mit `type==='output_text'`) sammeln, `parseCoachAnswer(text)`; leerer Text → `reply:'Dazu habe ich gerade keine Antwort.'`, `proposal:null`; Ergebnis `{ok:true, reply, proposal, usage}`. Bei `finalOnly` und erneutem Werkzeugaufruf: ohne weitere Runde mit derselben Antwort abbrechen.

- [ ] **Step 4: Test grün laufen lassen**

Run: `node --import tsx --test tests/coach-agent.test.mjs` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- worker/coach-agent.mjs tests/coach-agent.test.mjs
git commit -m "Co-Trainer: Agent-Loop mit Werkzeugrunden, Deadline und Kostengrenze" -- worker/coach-agent.mjs tests/coach-agent.test.mjs
```

---

### Task 6: Chat-Route und Verlauf – `worker/coach.mjs`, Verdrahtung in `worker/api.mjs`

**Files:**
- Create: `worker/coach.mjs`
- Modify: `worker/api.mjs` (Import `coachApi` und Dispatch `/api/coach/`)
- Create: `tests/coach-chat.test.mjs`

**Interfaces:**
- Consumes: `cloudContext`, `cloudQuery` aus `worker/storage.mjs`; `loadAccess` aus `worker/permissions.mjs`; `can`, `workspaceAccess` aus `shared/permissions.mjs`; `limitGate`, `requestFingerprint`, `LIMIT_MESSAGES`, `aiModelRule`, `usageCost` aus `worker/limits.mjs`; `coachToolSchemasFor`, `runCoachTool` aus `worker/coach-tools.mjs`; `runCoachAgent`, `COACH_DEADLINE_MS` aus `worker/coach-agent.mjs`; `coachConversationTitle`, `isCoachUuid`, `validCoachMessage`, `COACH_HISTORY_LIMIT` aus `shared/coach.mjs`; `verifiedUser` aus `worker/auth.mjs` (nur für 401-Vorprüfung, falls nötig).
- Produces: `export async function coachApi(request, env)`; Routen `POST /api/coach/chat`, `GET /api/coach/conversations?teamId=`, `GET /api/coach/messages?conversationId=`, `DELETE /api/coach/conversations?id=`; Antwort Chat `{conversationId, messageId, reply, proposal}`.

- [ ] **Step 1: Test schreiben (`tests/coach-chat.test.mjs`)**

Stubt `globalThis.fetch` wie `tests/exercise-ai.test.mjs` (Auth `/auth/v1/user`, `/rest/v1/memberships` mit Rolle, `/rpc/ai_gate`, OpenAI). Zusätzlich REST-Stubs für `workspaces`, `teams`, `team_members`, `team_permissions`, `coach_conversations`, `coach_messages`, `workspace_roster`. Ein kleiner Zustands-Stub speichert eingefügte/aktualisierte Zeilen (wie `tests/club-permissions-ui.test.mjs` für Club). Geprüft wird:
- Erfolgreicher Chat ohne Werkzeug: Modell antwortet `{"reply":"Hallo zurück.","proposal":null}` → 200 `{conversationId, messageId, reply:'Hallo zurück.', proposal:null}`; `reserve` einmal, `finish` einmal mit `outcome:'succeeded'`, `result` enthält `reply`; User- und Assistenz-Nachricht in `coach_messages` gespeichert; Unterhaltung mit Titel = Kürzung der Nachricht angelegt; Request-Fingerprint über `{conversationId:null, message, teamId}`.
- Mit Werkzeug: Modell ruft `get_roster`, danach Textantwort → `workspace_roster`-Aufruf im Stub sichtbar, Werkzeugausgabe im zweiten Modell-Request.
- `player`: 403 `Dieser Bereich ist Trainern vorbehalten.`, kein `reserve`, kein OpenAI-Aufruf.
- Ungültige `requestId` → 400 `Gültige Anfragekennung erforderlich.`; leere Nachricht → 400 `Bitte eine Nachricht eingeben.`; Body > 20000 Zeichen → 413.
- Fehlender Modellzugang (`env` ohne `AI_MODEL`) → 503, keine Reservierung.
- `reserve` liefert `replay` mit gespeichertem `result` → Antwort kommt aus `result`, kein OpenAI-Aufruf; `reserve` liefert `quota` → 429 mit `LIMIT_MESSAGES.quota`.
- Upstream-Fehler (OpenAI 500) → 502 `Der Co-Trainer antwortet gerade nicht. Bitte erneut versuchen.`, `finish` mit `outcome:'failed'` (wenn Tokens bekannt) oder `'unknown'`, keine Nachricht gespeichert.
- Timeout (Agent liefert `timedOut`) → 504 `Der Co-Trainer braucht gerade zu lange. Bitte erneut versuchen.`, keine Nachricht gespeichert.
- Fremde `conversationId` (nicht in der Stub-Antwort) → 404 `Unterhaltung nicht gefunden.`; keine Reservierung.
- `GET /api/coach/conversations` liefert nur Zeilen mit `user_id=eq.<user>` in der Stub-URL und die Felder `{id,title,teamId,createdAt,updatedAt}`; `GET /api/coach/messages?conversationId=` liefert `{messages:[…]}` mit `proposalStatus`; `DELETE /api/coach/conversations?id=` löscht und antwortet `{ok:true}`, unbekannte ID → 404; `GET` auf `/api/coach/chat` → 405.
- Origin-Prüfung: POST ohne passenden `origin`-Header → 403 `Anfrage nicht erlaubt.`.

- [ ] **Step 2: Test rot laufen lassen**

Run: `node --import tsx --test tests/coach-chat.test.mjs` — Expected: FAIL (`worker/coach.mjs` fehlt).

- [ ] **Step 3: `worker/coach.mjs` implementieren**

Aufbau:
- `const json=…` wie in `worker/exercise-ai.mjs`; `const sameOrigin=…`.
- `coachApi(request, env)`: try/catch; `ctx=await cloudContext(request)`; 401 `Bitte anmelden.` bei fehlender Sitzung (Fehlermeldung aus `cloudContext`); `access=await loadAccess(ctx)`; Gate `can(access,'library.use')` (Achtung: `access.role` aus ctx, `can(access,'library.use')` prüft die Vereinsrolle) → sonst 403 `Dieser Bereich ist Trainern vorbehalten.`; Methoden prüfen (GET/POST/DELETE; sonst 405 `Methode nicht erlaubt.`); für Nicht-GET `sameOrigin` → sonst 403 `Anfrage nicht erlaubt.`.
- `POST /api/coach/chat`: Body-Limit 20000 (`413` `Anfrage zu groß.`), JSON-Fehler 400 `Ungültige Anfrage.`; `requestId` UUIDv4-Muster wie `worker/api.mjs:178`; `validCoachMessage(body.message)` sonst 400 `Bitte eine Nachricht eingeben.`; `teamId` optional UUID (`isCoachUuid`) und Mannschaft im Verein (`teams?id=eq.…`); `conversationId` optional UUID, laden `coach_conversations?id=eq.<id>&workspace_id=eq.<wid>&user_id=eq.<uid>&select=id,team_id,title` → leer 404 `Unterhaltung nicht gefunden.`; Modellprüfung (`env.OPENAI_API_KEY`, `env.AI_MODEL`, `aiModelRule`) → 503 Meldungen wie `api.mjs:178-179`.
- `reserve`: `limitGate(request,env,'reserve',requestId, await requestFingerprint({conversationId: body.conversationId||null, message: body.message, teamId: body.teamId||null}))`; `replay` → `json(reservation.result)`; kein `reserved` → Status wie `api.mjs:183`.
- `finish(result,status=200)` wortgleich zum Muster in `worker/api.mjs:185` (nutzt `cost`).
- Unterhaltung: wenn keine `conversationId`, `coach_conversations` POST `{workspace_id: ctx.workspaceId, user_id: ctx.user.id, team_id: teamId||null, title: coachConversationTitle(body.message)}` mit `Prefer: return=representation` → Zeile mit `id`; sonst bestehende (team_id = body.teamId||conversation.team_id).
- Verlauf: `coach_messages?conversation_id=eq.<cid>&select=role,content&order=created_at.desc&limit=20` umdrehen → `messages`; Vereinsname `workspaces?id=eq.<wid>&select=name`; Mannschaftsliste `access.workspaceTeams`; wenn `teamId` gesetzt: Kadergröße der Spieler (team_members `role=eq.player`) für den Hinweis „Kadergröße“.
- `instructions` (deutscher Systemtext, in `coach.mjs` als Funktion `coachInstructions({clubName, teams, team, today})`): Rolle „Co-Trainer in Taktelio“, Sprache Deutsch, knapp und direkt, keine Quellenzeile, keine erfundenen Daten, Daten nur über Werkzeuge, Personennamen nur aus Werkzeugen, bei Unklarheit zwischen Plan und Frage → Plan; Antwortformat **nur** JSON `{"reply":"…","proposal":null}`; Vorschlagsformen und Pflichtfelder von `record` (criteria: `age` eins von `U9`,`U11`,`U13`,`U15`,`U17 / U19`,`Senioren`, `players` 6–24, `minutes` 30–120, `goal`/`material`/`space`/`notes` Strings; `mode` eins von `hybrid`,`library`,`new`; `plan` mit `title`, `summary`, `blocks` 2–12 mit je `sourceExerciseId`, `title`, `phase` eins von `Einstieg`,`Hauptteil`,`Spielform`,`Pause`,`Abschluss`, `minutes`, `groups` (Summe = players), `organization`, `materials`, `fieldSize`, `steps` 1–8, `coaching` 1–5, `easier`, `harder`, `diagram:{caption,objects,arrows}`); Planänderung: nur Blocktexte/Varianten/Übungstausch, `criteria`/`mode`/Blockzahl/`minutes`/`bufferMinutes`/`netPlayingMinutes`/`phase`/`groups` bleiben gleich, `record` vollständig mitgeben; Übungsvorschläge: 3–5 IDs aus `search_exercises`/`get_exercise`; aktuelle Angaben zu Verein, heute (Datum Europe/Berlin) und Mannschaften einsetzen.
- Agent: `const result=await runCoachAgent({env, modelRule, instructions, messages, tools: coachToolSchemasFor(access), runTool: (name,args)=>runCoachTool(ctx,access,name,args)})`; Auswertung: `result.ok===false && result.failure==='upstream'|'incomplete'` → `finish({error:'Der Co-Trainer antwortet gerade nicht. Bitte erneut versuchen.'},502)` (vorher `cost=result.usage||null`); `result.timedOut` → `cost=result.usage||null`, `finish({error:'Der Co-Trainer braucht gerade zu lange. Bitte erneut versuchen.'},504)`; `result.usage` → `cost=result.usage`; `too_large` → 413 `Die Anfrage ist zu umfangreich. Bitte die Frage kürzen.` (outcome failed).
- Erfolg: `coach_messages` POST User-Nachricht `{conversation_id, role:'user', content: body.message}`; Assistent `{conversation_id, role:'assistant', content: result.reply, proposal: result.proposal, proposal_status:'open', input_tokens: cost?.input_tokens??null, output_tokens: cost?.output_tokens??null, cost_microusd: cost?.cost_microusd??null}` mit `Prefer: return=representation`; `coach_conversations` PATCH `{updated_at: new Date().toISOString()}`; `finish({conversationId, messageId, reply: result.reply, proposal: result.proposal})`.
- `GET /api/coach/conversations`: `teamId` optional UUID; Query `coach_conversations?workspace_id=eq.<wid>&user_id=eq.<uid>[&team_id=eq.<teamId>]&select=id,title,team_id,created_at,updated_at&order=updated_at.desc&limit=50`; Antwort `{conversations:[{id,title,teamId:team_id,createdAt:created_at,updatedAt:updated_at}]}`.
- `GET /api/coach/messages`: `conversationId` UUID erforderlich (sonst 400 `Ungültige Anfrage.`); Unterhaltung prüfen (404); `coach_messages?conversation_id=eq.<cid>&select=id,role,content,proposal,proposal_status,created_at&order=created_at.asc&limit=200`; Antwort `{messages:[{id,role,content,proposal,proposalStatus:proposal_status,createdAt:created_at}]}`.
- `DELETE /api/coach/conversations`: `id` UUID (400/404); Unterhaltung prüfen; `coach_conversations?id=eq.<id>&user_id=eq.<uid>` DELETE (`prefer:'return=minimal'`); `{ok:true}`.
- Unbekannter Pfad → 404 `Nicht gefunden.`.

- [ ] **Step 4: Route in `worker/api.mjs` verdrahten**

Import `import {coachApi} from './coach.mjs';` ergänzen. In `api(request,env)` nach `if(!await verifiedUser(request))return json({error:'Bitte anmelden.'},401);` einfügen: `if(url.pathname==='/api/coach'||url.pathname.startsWith('/api/coach/'))return coachApi(request,env);`. Sonst nichts an `api.mjs` ändern.

- [ ] **Step 5: Tests grün laufen lassen**

Run: `node --import tsx --test tests/coach-chat.test.mjs tests/limits.test.mjs tests/api.test.mjs` — Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -- worker/coach.mjs worker/api.mjs tests/coach-chat.test.mjs
git commit -m "Co-Trainer: Chat-Route, Verlauf und Agent-Anbindung im Worker" -- worker/coach.mjs worker/api.mjs tests/coach-chat.test.mjs
```

---

### Task 7: Übernehmen/Verwerfen und Hinweise – `worker/coach.mjs`

**Files:**
- Modify: `worker/coach.mjs` (Routen `POST /api/coach/apply`, `GET /api/coach/suggestions`, Helfer `validPlanChange`/`coachSuggestions` nutzen)
- Create: `tests/coach-apply.test.mjs`

**Interfaces:**
- Consumes: `validPlanChange`, `coachSuggestions`, `isCoachUuid` aus `shared/coach.mjs`; `normalizeRecord` aus `shared/training-plan.mjs`; `loadCatalog` aus `worker/storage.mjs`; `can` aus `shared/permissions.mjs`; Routen/Helfer aus Task 6.
- Produces: `POST /api/coach/apply` Body `{messageId, action:'apply'|'discard'}` → `{ok:true, kind, record?}`; `GET /api/coach/suggestions?teamId=` → `{hints}`.

- [ ] **Step 1: Test schreiben (`tests/coach-apply.test.mjs`)**

Zustands-Stub wie Task 6 (trainingspläne, Nachrichten, Unterhaltungen). Geprüft wird:
- `discard` auf offenen Vorschlag: `proposal_status` wird `discarded`, Antwort `{ok:true}`, kein Schreibzugriff auf `training_plans`.
- `apply` auf `{kind:'plan', record, teamId:null}`: legt in `training_plans` eine Zeile an (`workspace_id`, `created_by`, `payload` ohne `id/created_at/updated_at`, `team_id:null`), Antwort enthält `record` mit `{id,payload,teamId,mine:true}`, `proposal_status='applied'`.
- `apply` auf `{kind:'plan', record, teamId:<team>}` ohne `plans.share`: 403 `Nur Trainer dieser Mannschaft können die Einheit für die Mannschaft freigeben.`, kein Insert, Status bleibt `open`.
- `apply` auf `planChange`: bestehender Plan (Stub) + Vorschlag mit geändertem `blocks[0].title` → PATCH `training_plans?id=eq.<planId>` mit neuer payload, `team_id` bleibt, Antwort `{ok:true, kind:'planChange', record}`; Vorschlag mit geändertem `criteria.goal` oder Block-`minutes` → 422 `Diese Änderung ist nicht erlaubt.`, kein PATCH, Status bleibt `open`; unbekannte/fremde `planId` → 404 `Diese Einheit ist nicht mehr vorhanden.`.
- `apply` auf `exerciseSuggestions`: kein `training_plans`-Aufruf, Status `applied`, `{ok:true, kind:'exerciseSuggestions'}`.
- Zweiter `apply` auf denselben Vorschlag → 409 `Dieser Vorschlag ist nicht mehr offen.`, kein zweiter Insert.
- `messageId` einer User-Nachricht oder unbekannt → 404 `Vorschlag nicht gefunden.`; fremde Unterhaltung (Stub liefert sie nicht) → 404.
- `player` → 403; ungültige `action` → 400 `Ungültige Anfrage.`.
- `GET /api/coach/suggestions`: Stub mit einem kommenden Termin ohne `training_plan_id`, einem Termin einer nicht verwalteten Mannschaft (Trainer-Access nur Team A), einem letzten Plan mit `criteria.goal:'Passspiel'` und Katalog mit drei Passspiel-Übungen → `{hints:[{id:'event',…eventId…},{id:'ideas',…topic:'Passspiel', exercises 3}]}`; kein OpenAI-Aufruf, kein `ai_gate`; `teamId`-Filter wirkt; `player` 403.

- [ ] **Step 2: Test rot laufen lassen**

Run: `node --import tsx --test tests/coach-apply.test.mjs` — Expected: FAIL (Routen fehlen).

- [ ] **Step 3: Routen in `worker/coach.mjs` implementieren**

`POST /api/coach/apply`: Body-Limit 4000; `messageId` und `action` prüfen (`action` in `apply`/`discard`, sonst 400 `Ungültige Anfrage.`); Nachricht `coach_messages?id=eq.<id>&select=id,conversation_id,role,proposal,proposal_status`; fehlt oder `role!=='assistant'` oder `proposal` null → 404 `Vorschlag nicht gefunden.`; Unterhaltung über `conversation_id` mit `workspace_id=eq.` und `user_id=eq.` prüfen (fehlt → 404 `Vorschlag nicht gefunden.`); Status `!=='open'` → 409 `Dieser Vorschlag ist nicht mehr offen.`.
`discard`: PATCH `coach_messages?id=eq.<id>` `{proposal_status:'discarded'}`; `json({ok:true})`.
`apply`: nach `kind`:
- `plan`: `payload=normalizeRecord(proposal.record)` (ungültig → 422 `Diese Änderung ist nicht erlaubt.`); `delete payload.id/created_at/updated_at`; `teamId=proposal.teamId||null`; wenn `teamId`: Teamprüfung im Verein und `can(access,'plans.share',teamId)` (sonst 403 Meldung oben); Insert `training_plans` `{workspace_id: ctx.workspaceId, created_by: ctx.user.id, payload, team_id: teamId}` (`return=representation`); `record={id: row.id, payload: row.payload, teamId: row.team_id??null, mine: true}`.
- `planChange`: `training_plans?id=eq.<planId>&workspace_id=eq.<wid>&select=id,payload,team_id,created_by,created_at,updated_at`; leer → 404 `Diese Einheit ist nicht mehr vorhanden.`; `validPlanChange(row.payload, proposal.record)` false → 422 `Diese Änderung ist nicht erlaubt.`; `payload=normalizeRecord(proposal.record)`; PATCH `training_plans?id=eq.<planId>` `{payload}` (`return=representation`); `record={id: row.id, payload: updated.payload, teamId: updated.team_id??null, mine: updated.created_by===ctx.user.id}`.
- `exerciseSuggestions`: nichts speichern.
Danach PATCH `coach_messages` `{proposal_status:'applied'}`; Antwort `{ok:true, kind:proposal.kind, ...(record?{record}:{})}`.

`GET /api/coach/suggestions`: `teamId` optional UUID; `events?workspace_id=eq.<wid>&cancelled_at=is.null&starts_at=gte.<encodeURIComponent(nowIso)>&select=id,team_id,title,starts_at,training_plan_id&order=starts_at.asc&limit=50`; je Zeile `can(access,'events.manage',row.team_id)` prüfen, optional `teamId`, mappen `{id, title, startsAt: starts_at, teamName: Name aus access.workspaceTeams, trainingPlanId: training_plan_id}`; `plans` aus `training_plans?workspace_id=eq.<wid>&select=id,payload,updated_at&order=updated_at.desc&limit=20` → `{id, goal: payload?.criteria?.goal||'', updatedAt: updated_at}`; `exercises=await loadCatalog(ctx)`; `json({hints: coachSuggestions({events, plans, exercises, now: Date.now()})})`.

- [ ] **Step 4: Tests grün laufen lassen**

Run: `node --import tsx --test tests/coach-apply.test.mjs tests/coach-chat.test.mjs` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- worker/coach.mjs tests/coach-apply.test.mjs
git commit -m "Co-Trainer: Vorschlaege uebernehmen oder verwerfen, feste Hinweise" -- worker/coach.mjs tests/coach-apply.test.mjs
```

---

### Task 8: Oberfläche – Chat auf der Startseite

**Files:**
- Create: `src/components/CoachChat.jsx`
- Modify: `src/components/Training.jsx` (Startansicht mit Chat, `libraryFocus`, `onOpenPlan`)
- Modify: `src/components/Library.jsx` (Prop `focus` für Suche/Dialog)
- Create: `tests/coach-ui.test.mjs`
- Modify: `tests/react-app.test.mjs`, `tests/club-permissions-ui.test.mjs`, `tests/training-journey.test.mjs`, `tests/mobile-reliability.test.mjs` (Startknopf und Coach-Stubs)

**Interfaces:**
- Consumes: `apiFetch`, `AI_REQUEST_TIMEOUT_MS` aus `src/lib/api.js`; `normalizeRecord` aus `shared/training-plan.mjs`; Bausteine `Button`, `Card`, `Textarea`, `Input`, `Dialog` aus `src/components/ui/`; `toast`/`notify` wie im Bestand; Gestaltung aus `docs/03-design/co-trainer-mock-a.html` oder `-b.html` (Bennis Wahl) und `docs/03-design/co-trainer-notizen.md`.
- Produces: `CoachChat({workspaceId, teamId, catalog, onOpenPlan, onOpenLibrary, onExplainPlan, onManual})`; Training-Startansicht zeigt `CoachChat` plus Knöpfe „Genauer planen“ und „Manuell“; `Training` hält `libraryFocus` und gibt `focus` an `Library` weiter.

- [ ] **Step 1: `CoachChat.jsx` implementieren**

Zustand: `conversations`, `conversationId`, `messages` (je `{id?, role, content, proposal, proposalStatus, pending?}`), `input`, `busy`, `progress`, `error`, `loading`, `historyOpen`.
- Beim Einhängen: `GET /api/coach/conversations` (Fehler still) und `GET /api/coach/suggestions` (Fehler still); Vorschlag-Objekte des Servers unverändert übernehmen.
- Senden (Formular, Enter sendet, Shift+Enter neue Zeile; Textarea `aria-label="Nachricht an den Co-Trainer"`, `min-h-11`, Senden-Knopf `min-h-11` mit `aria-label="Senden"`): `requestId=crypto.randomUUID()`, `POST /api/coach/chat` mit `{workspaceId, body:{teamId: teamId||undefined, conversationId: conversationId||undefined, message, requestId}, timeoutMs: AI_REQUEST_TIMEOUT_MS}`; während `busy` Fortschrittstext anzeigen („schaut in den Kader …“, „denkt nach …“ im Wechsel oder aus dem gewählten Mock, `role="status"`, `aria-live="polite"`); Erfolg: User- und Assistenten-Nachricht mit `id: d.messageId, proposal: d.proposal, proposalStatus:'open'` anhängen, `conversationId=d.conversationId`, `conversations` neu laden; Fehler: `error` mit `d.error`-Meldung anzeigen (`role="alert"`), Eingabe wieder aktiv.
- Neuer Chat: Knopf „Neue Unterhaltung“ setzt `conversationId=null`, `messages=[]`.
- Verlauf: Liste der Unterhaltungen (Titel, Löschen-Knopf `aria-label="Unterhaltung löschen"` mit Bestätigungsdialog oder `confirm`), Klick lädt `GET /api/coach/messages?conversationId=`.
- Vorschlagskarten auf Assistenten-Nachrichten mit `proposal`:
  - `plan`: Titel und Zusammenfassung aus `record.plan`, Zeile „x Blöcke · y Minuten“, Knöpfe „Übernehmen“ und „Verwerfen“ (`min-h-11`).
  - `planChange`: je Eintrag in `changes` „Block n+1 · field: from → to“, Knöpfe „Übernehmen“/„Verwerfen“.
  - `exerciseSuggestions`: Liste der Übungen (Titel aus der zuletzt geladenen `/api/exercises`-Liste über `props.catalog` oder eigene Abfrage; Dauer, Schwerpunkt) mit Knopf „In der Bibliothek öffnen“ (`onOpenLibrary({exerciseId})`), Knöpfe „Übernehmen“/„Verwerfen“; „Übernehmen“ nur Status.
  - `apply`-Aufruf: `POST /api/coach/apply` `{workspaceId, body:{messageId, action}}`; bei `apply` mit `record`: `onOpenPlan({...normalizeRecord(record.payload), id: record.id, teamId: record.teamId||null})`; `proposalStatus` der Nachricht auf `applied`/`discarded` setzen, Knöpfe danach durch Statusvermerk ersetzen („Übernommen“/„Verworfen“) und deaktivieren.
- Hinweise: Zeilen mit Knopf; `eventWithoutPlan`: Termin-Titel mit Datum und Knopf „Plan erstellen“ → `onExplainPlan()`; `exerciseIdeas`: „Letzter Schwerpunkt: <topic>“ und Knopf „Übungsideen ansehen“ → `onOpenLibrary({query: topic})`.
- Unten zwei Knöpfe `min-h-11`: „Genauer planen“ → `onExplainPlan()`, „Manuell“ → `onManual()`.
- Touch und Kontrast: alle Knöpfe/Eingaben `min-h-11`, Fokusringe wie im Bestand (`focus-visible:ring-3 focus-visible:ring-ring/50`), Farben nur aus den vorhandenen Tokens (`bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary`, `text-primary-foreground`, `bg-secondary`, `text-brand-lime`).

- [ ] **Step 2: `Training.jsx` einbauen**

- Neuer Zustand `const [libraryFocus,setLibraryFocus]=useState(null)`.
- In der Startansicht (`!record && startMode===null`) die zwei Karten durch `<CoachChat …/>` ersetzen (Aufbau laut gewähltem Mock; die Knöpfe „Genauer planen“/„Manuell“ ersetzen die Karten): props `workspaceId`, `teamId={teamId}`, `catalog={catalog}`, `onOpenPlan={input=>{if(confirmDiscard())load(input)}}`, `onOpenLibrary={focus=>{setLibraryFocus(focus);setView('library')}}`, `onExplainPlan={()=>{setStartMode('ai');setFormOpen(true)}}`, `onManual={()=>{setStartMode('manual');setFormOpen(true)}}`.
- Library-Aufruf: `<Library … focus={libraryFocus} onFocusHandled={()=>setLibraryFocus(null)} />`.
- Formular, Tab-Wechsel, `openPlanId`, `startMode`-Flows unverändert.

- [ ] **Step 3: `Library.jsx` Fokus-Prop**

Signatur `Library({catalog, message, workspaceId, onCreated, onPlan, focus, onFocusHandled})`; `useEffect` auf `focus`: bei `focus?.query` → `setQuery(focus.query)`, `setTopic('')`, `setAge('')`; bei `focus?.exerciseId` → `setDetail(catalog.find(e=>e.id===focus.exerciseId)||null)`; danach `onFocusHandled?.()`.

- [ ] **Step 4: Bestehende UI-Tests anpassen**

In `tests/react-app.test.mjs`, `tests/club-permissions-ui.test.mjs`, `tests/training-journey.test.mjs`, `tests/mobile-reliability.test.mjs`: Klicks auf „Mit KI planen“/„Selbst erstellen“ durch „Genauer planen“ (bzw. „Manuell“) ersetzen; in den `fetch`-Stubs die Routen `/api/coach/conversations` → `{conversations:[]}` und `/api/coach/suggestions` → `{hints:[]}` bedienen, wo der Stub unbekannte Pfade mit Fehler beantwortet.

- [ ] **Step 5: UI-Test schreiben (`tests/coach-ui.test.mjs`)**

Muster `tests/club-permissions-ui.test.mjs` (jsdom-Globals, `App`, `render`/`screen`/`fireEvent`/`waitFor`). Stub bedient Auth, Workspaces, `/api/teams`, `/api/status`, `/api/exercises`, `/api/coach/conversations`, `/api/coach/suggestions` (`{hints:[{id:'event', kind:'eventWithoutPlan', eventId, title:'Training U13', startsAt}]}`), `/api/coach/chat` (Antwort `{conversationId, messageId:'m1', reply:'Hier ist dein Vorschlag.', proposal:{kind:'plan', record:<gültiger kleiner Record>, teamId:null}}`), `/api/coach/apply` (`{ok:true, kind:'plan', record:{id:'p9', payload:<record>, teamId:null, mine:true}}`), `/api/storage` (`{record:{id:'p9', payload}}`).
Prüft: Startseite zeigt „Nachricht an den Co-Trainer“ und „Genauer planen“; Hinweiszeile „Training U13“ mit Knopf sichtbar; Nachricht tippen und senden → Antworttext erscheint, Vorschlagskarte mit „Übernehmen“ und „Verwerfen“; Klick „Übernehmen“ → `POST /api/coach/apply` mit `{messageId:'m1', action:'apply'}` und Plan aus dem Record erscheint im Editor (Plantitel sichtbar, Startansicht weg); „Verwerfen“ im zweiten Fall (Neu-Laden mit offenem Vorschlag) → Status „Verworfen“; „Genauer planen“ öffnet das KI-Formular („KI-Training erstellen“ sichtbar); alle Knöpfe der Startansicht haben Höhe ≥ 44 px (kein `<button>` ohne `min-h-11`/`min-h-12`/`size-11` über die Klassensuche `className` prüfen).

- [ ] **Step 6: Tests grün laufen lassen**

Run: `node --import tsx --test tests/coach-ui.test.mjs tests/react-app.test.mjs tests/club-permissions-ui.test.mjs tests/training-journey.test.mjs tests/mobile-reliability.test.mjs` — Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add -- src/components/CoachChat.jsx src/components/Training.jsx src/components/Library.jsx tests/coach-ui.test.mjs tests/react-app.test.mjs tests/club-permissions-ui.test.mjs tests/training-journey.test.mjs tests/mobile-reliability.test.mjs
git commit -m "Co-Trainer: Chat auf der Startseite mit Vorschlagskarten und Hinweisen" -- src/components/CoachChat.jsx src/components/Training.jsx src/components/Library.jsx tests/coach-ui.test.mjs tests/react-app.test.mjs tests/club-permissions-ui.test.mjs tests/training-journey.test.mjs tests/mobile-reliability.test.mjs
```

---

### Task 9: Projektbeschreibung und Gesamtprüfung

**Files:**
- Modify: `PROJEKT.md` (Modulzeile Co-Trainer, Qualitätszahl nach Testlauf)

**Interfaces:**
- Consumes: alles aus Aufgaben 1–8.
- Produces: aktualisierte `PROJEKT.md`.

- [ ] **Step 1: `PROJEKT.md` ergänzen**

In der Modultabelle eine Zeile „Co-Trainer“ (Chat auf der Startseite, zehn Lesewerkzeuge auf Verein/Kader/Termine/Pläne/Übungen/Taktik/Scouting, Vorschläge mit Übernehmen/Verwerfen, feste Hinweise, Verlauf in der Datenbank, pro Nachricht eine Generierung; Nicht-Ziele: Websuche, Gedächtnis, Schreibwerkzeuge, Spielerzugang). Abschnitt zu KI-Kosten/Kontingent um 100 Generierungen je Verein (Pilotphase), 0,10-USD-Reservierungspuffer je Nachricht und globale 5-USD-Budgetgrenze ergänzen, soweit dort Zahlen stehen. Testzahl im Absatz „Qualität“ nach dem vollen Lauf setzen.

- [ ] **Step 2: Volle Prüfläufe**

`npm run test` (im Hintergrund starten, Ergebnis abwarten), `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build` — Expected: alles PASS. Testzahl aus `npm run test` in `PROJEKT.md` übernehmen, falls abweichend.

- [ ] **Step 3: Commit**

```bash
git add -- PROJEKT.md
git commit -m "Co-Trainer: Projektbeschreibung aktualisiert" -- PROJEKT.md
```
