# Mannschaftskasse Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mannschaftskasse in Taktelio: Beiträge mit Zahlungsstand je Kaderspieler, Ein-/Ausgaben, Kassenstand, Erinnerungen an Offene per E-Mail, Kassenbericht als Druck und CSV. Kassenwart je Mannschaft, Trainer und Vereinsadmin mit gleichen Rechten beim Eintragen.

**Architecture:** Neue Tabellen `team_fees`, `team_fee_charges`, `team_cash_entries`, `team_treasurers` mit RLS nach dem Taktik-/Scouting-Muster, Zugriffsfunktionen im privaten Schema; Worker-Routen `/api/cash*` mit Rechteprüfung im Worker und in der Datenbank, eine RPC für das Anlegen eines Beitrags samt Zuordnung; Erinnerung über den bestehenden Mailpfad (`worker/mail.mjs`, `mail_log`); Oberfläche als Reiter „Kasse“ auf der Verein-Seite, Kassenwart-Zuordnung in der Mannschaftsliste, eigene Karte im Profil für Spieler, Kassenbericht als Druckansicht nach dem Muster von `PlanPrint.jsx`.

**Tech Stack:** Postgres/Supabase (RLS, security-definer-RPC), Worker-API (ESM, `fetch` auf PostgREST), React/Vite, Tailwind, shadcn/ui, `node --import tsx --test`, PGlite für SQL-Tests.

**Spec:** `docs/superpowers/specs/2026-12-31-mannschaftskasse-design.md`

**Abweichungen von der Spec (mit Begründung):**
- Spec §7 nennt zwei Designer-Entwürfe. Entfallen: der Reiter wird in bestehende Seiten (`Club.jsx`) mit vorhandenen Bausteinen (Card, Input, Button, Dialog) eingebettet, Benni hat mit „leg los“ die Umsetzung freigegeben.
- Spec §4 nennt `created_by on delete cascade` für alle Tabellen. Beiträge und Ein-/Ausgaben sind Vereinsdaten wie Termine: `created_by` ist nullable mit `on delete set null`, die Purge-Funktion entkoppelt den Autor (`update … set created_by=null`). Nur `team_fee_charges.user_id` und `team_treasurers.user_id` kaskadieren auf `auth.users`.
- Spec §6 nennt `PUT/DELETE /api/teams/treasurer`; gebaut wird stattdessen als Aktionen `addTreasurer`/`removeTreasurer` auf dem bestehenden `POST /api/teams`, weil die Teams-API alle Schreibaktionen so führt.
- Nachtrag 01.01.2027 nach Merge des Bereichs Berechtigungen: `team_treasurers` entfällt, Kassenrecht ist `cash.write` in `team_permissions`; Migrationen neu als `20270101140000_team_cash.sql` bis `20270101143000_cash_team_visibility.sql`; Kassenwart-Auswahl in `Teams.jsx` sowie `addTreasurer`/`removeTreasurer` in `worker/teams.mjs` entfallen zugunsten des Mitglieder-Reiters in `Club.jsx` (Berechtigungen); Export hat drei Kassenschlüssel.
- Spec §7 nennt „Bereich Verein/Mannschaft“; der Reiter „Kasse“ sitzt auf der Verein-Seite (`Club.jsx`), weil Spieler mit Kassenwart-Berechtigung nur die Seiten Termine, Profil und Verein sehen und dort Zugang brauchen.
- Spec §7 nennt die Kassenwart-Auswahl in den Mannschaftseinstellungen; gebaut ist sie in der Mannschaftsliste (`Teams.jsx`) und führt genau einen Kassenwart je Mannschaft (ein Wechsel entfernt den bisherigen Eintrag).

## Global Constraints

- Migrationen: `supabase/migrations/20270101120000_team_cash.sql` (Tabellen, Funktionen, Policies) und `supabase/migrations/20270101121000_team_cash_account.sql` (Purge/Export). Basis für die Funktionskörper der zweiten Migration ist die jüngste Fassung in `supabase/migrations/20261227181000_scouting_account.sql` (dort stehen `private.purge_account_data`, `private.export_user_data` und die Wrapper). Beide Dateien ans Listenende von `scripts/database-schema.mjs` und die SQL-Testliste in `tests/database.test.mjs` (`'team-cash.sql','team-cash-account.sql'`).
- Jede Tabelle: `alter table … enable row level security;` dann `revoke all on public.<tabelle> from public,anon,authenticated;` vor den Grants. Tests prüfen `has_table_privilege` für anon (nichts) und authenticated (kein TRUNCATE/TRIGGER/REFERENCES).
- Geldbeträge sind ganze Cent (integer, `> 0`, `<= 100000000`). Keine negativen Beträge, keine Strafen.
- Status: `open`, `paid`, `waived`; Anzeige „Offen“, „Bezahlt“, „Befreit“. Art: `income` / `expense`; Anzeige „Einnahme“ / „Ausgabe“.
- Felder: Titel 1–120 Zeichen, Saison 0–20, Beschreibung 1–200, Notiz 0–200. Datum `JJJJ-MM-TT`, echtes Kalenderdatum.
- Rechte: lesen und schreiben (Beiträge, Zahlungen, Ein-/Ausgaben, Erinnerungen) dürfen Vereinsadmin (`owner`/`admin`), Trainer der Mannschaft (`team_members.role='coach'`) und Kassenwart der Mannschaft (`team_treasurers`). Kassenwart zuweisen/entziehen nur Vereinsadmin. Die Rechteprüfung hängt nur an der Mannschaft, nicht an `memberships.role`: ein Spieler, der Kassenwart ist, darf dessen Mannschaft pflegen; ein Spieler ohne Kassenrecht bekommt auf Mannschafts-Routen 403 `Keine Berechtigung für diese Mannschaft.` und von `GET /api/cash` ohne `teamId` `{teams:[]}`. `GET /api/cash/mine` liefert jeder angemeldeten Person die eigenen Charges.
- Fehlermeldungen im Worker wörtlich: `Keine Berechtigung für diese Mannschaft.` (fremde/nicht verwaltete Mannschaft), `Eintrag nicht gefunden.`, `Der Beitrag hat schon bezahlte Zahlungen und lässt sich nicht mehr ändern.` (PATCH Beitrag), `Der Beitrag hat schon bezahlte Zahlungen und lässt sich nicht löschen.` (DELETE Beitrag), `Die Mannschaftskasse konnte nicht geladen oder gespeichert werden. Bitte erneut versuchen.`, `Die Mannschaftskasse ist noch nicht freigeschaltet.` (Schema fehlt, Code `unavailable`), `Ungültige Anfrage.`, `Methode nicht erlaubt.`, `Anfrage nicht erlaubt.` (Origin).
- Neue Bedienelemente mindestens `min-h-11` (44 px), auch ab 768 px; Selects `NativeSelect` mit `min-h-11`.
- Kein neues npm-Paket. Keine Änderung an Rollen in `memberships.role`; `kassenwart` ist keine Vereinsrolle.
- Live-URL ist `https://www.taktelio.app` mit App unter `/app`.
- Commits nur mit den in der Aufgabe genannten Pfaden (`git add -- <pfade> && git commit -m "…" -- <pfade>`), nie `git add -A`.
- Prüfbefehle je Aufgabe im Branch `feature/mannschaftskasse`: gezielt `node --import tsx --test tests/<datei>.test.mjs`; `npm run test:db` nur für Datenbankaufgaben; vor Abschluss `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`.

## Review Focus

1. Zwei Vereine, gleiche Mannschaftsnamen: jede Abfrage im Worker filtert `workspace_id=eq.<ctx.workspaceId>`, fremde `teamId`/`feeId`/`entryId` enden in 403 `Keine Berechtigung für diese Mannschaft.` oder 404 `Eintrag nicht gefunden.`, nie in Daten des anderen Vereins.
2. Kassenwart mit `memberships.role='player'`: darf Beiträge/Zahlungen/Ein-/Ausgaben seiner Mannschaft pflegen und die Kasse-Seite öffnen (Menü „Verein“), bekommt aber auf fremden Mannschaften 403 und auf `/api/cash/mine` nur die eigenen Charges.
3. Beitrag mit bezahlter Charge: PATCH und DELETE antworten 409 mit der festen Meldung, der Datensatz bleibt unverändert; nach Zurückstellen auf `open` sind beide wieder erlaubt.
4. Team ohne Kaderspieler oder Team mit gelöschtem Spieler: `create_team_fee` legt null Charges an bzw. listet gelöschte Spieler weiter auf (Name „Unbekannt“), Kassenstand bleibt korrekt 0, Erinnerung überspringt Empfänger ohne gültige Adresse als `unreachable`.
5. Erinnerung doppelt am selben Tag: zweiter Aufruf sendet nichts (`skipped`), Folgetag sendet erneut (Dedup-Schlüssel enthält Berliner Kalendertag).

---

### Task 1: Datenbank – Tabellen, Funktionen, RLS, SQL-Test

**Files:**
- Create: `supabase/migrations/20270101120000_team_cash.sql`
- Create: `tests/team-cash.sql`
- Modify: `scripts/database-schema.mjs` (Eintrag ans Listenende)
- Modify: `tests/database.test.mjs` (SQL-Testliste erweitern)

**Interfaces:**
- Consumes: `private.is_workspace_admin(uuid)`, `private.is_team_coach(uuid)`, `private.team_workspace(uuid)` aus `20261122170000_team_coach_scope.sql`.
- Produces: Tabellen `public.team_fees`, `public.team_fee_charges`, `public.team_cash_entries`, `public.team_treasurers`; `private.is_team_treasurer(uuid) returns boolean`, `private.can_manage_team_cash(uuid) returns boolean`, `private.can_manage_fee(uuid) returns boolean`; `public.create_team_fee(p_team uuid, p_title text, p_amount_cents integer, p_season text, p_due_on date) returns uuid`; `public.my_cash_charges(p_workspace uuid) returns table(fee_id uuid, title text, team_name text, season text, amount_cents integer, due_on date, status text, paid_on date)`.

- [ ] **Step 1: SQL-Test schreiben (`tests/team-cash.sql`)**

Beginnt mit `begin;` und `do $$ … end $$;`-Blöcken wie `tests/scouting.sql`. Geprüft wird:
- Exakte Spaltenlisten per `string_agg(column_name,',' order by column_name)`: `team_fees` = `amount_cents,created_at,created_by,due_on,id,season,team_id,title,updated_at,workspace_id`; `team_fee_charges` = `fee_id,note,paid_on,status,updated_at,user_id`; `team_cash_entries` = `amount_cents,created_at,created_by,description,entry_date,id,kind,team_id,updated_at,workspace_id`; `team_treasurers` = `created_at,created_by,team_id,user_id`.
- RLS an auf allen vier Tabellen; Policies: `team_fees` 4, `team_fee_charges` 2, `team_cash_entries` 4, `team_treasurers` 3.
- Rechte: authenticated hat SELECT/INSERT/DELETE auf `team_fees`, `team_cash_entries`, `team_treasurers`, SELECT+UPDATE auf `team_fee_charges`; `has_table_privilege('authenticated', …, 'UPDATE')` ist auf `team_fees`/`team_cash_entries`/`team_treasurers` false (Spalten-Grants additiv); TRUNCATE/TRIGGER/REFERENCES überall false; anon hat nichts.
- Check-Constraints: `amount_cents` 0 und negativ abgelehnt, Status `bogus` abgelehnt, `unique(fee_id,user_id)` doppelt abgelehnt.
- Rollenverhalten mit `set local role authenticated` und `set local request.jwt.claims` wie in `tests/scouting.sql`: Admin legt Beitrag an, Coach und Kassenwart (`team_treasurers`-Zeile) sehen ihn, Spieler sieht in `team_fees` keine Zeile, fremder Verein nichts; `team_fee_charges`: Spieler liest nur die eigene Zeile; `team_treasurers`: Einfügen nur als Admin, als Coach abgelehnt; `create_team_fee` als Kassenwart legt Beitrag und genau eine Charge je `team_members.role='player'` an und lehnt als Spieler mit `Keine Berechtigung für diese Mannschaft.` ab; `my_cash_charges` liefert dem Spieler nur eigene Zeilen.

- [ ] **Step 2: Test rot laufen lassen**

Run: `npm run test:db` — Expected: FAIL mit `relation public.team_fees does not exist` (bzw. eigener TEST-Meldung).

- [ ] **Step 3: Migration schreiben (`20270101120000_team_cash.sql`)**

Tabellen wie in Interfaces, Felder und Grenzen aus den Global Constraints, dazu `create index team_fees_team on public.team_fees(team_id,created_at desc)`, `create index team_fee_charges_user on public.team_fee_charges(user_id)`, `create index team_cash_entries_team on public.team_cash_entries(team_id,entry_date desc)`, `create index team_treasurers_user on public.team_treasurers(user_id)`.

Funktionen (Logik jeweils in `private.*` mit `security definer set search_path=''`, `public.*` als dünner `security invoker set search_path=''`-Wrapper wie `private.workspace_roster`/`public.workspace_roster`):
- `private.is_team_treasurer(tid uuid)`: `exists`-Abfrage auf `team_treasurers` für `auth.uid()`.
- `private.can_manage_team_cash(tid uuid)`: `is_workspace_admin(team_workspace(tid)) or is_team_coach(tid) or is_team_treasurer(tid)`.
- `private.can_manage_fee(p_fee uuid)`: `coalesce((select private.can_manage_team_cash(team_id) from public.team_fees where id=p_fee), false)`.
- `private.create_team_fee(...)`: prüft `auth.uid()` („Bitte anmelden.“), `can_manage_team_cash(p_team)` („Keine Berechtigung für diese Mannschaft.“), liest `v_ws = team_workspace(p_team)` (sonst „Mannschaft nicht gefunden.“), fügt `team_fees` ein (`workspace_id=v_ws`, `created_by=auth.uid()`, `season=coalesce(p_season,'')`) und danach `insert into public.team_fee_charges(fee_id,user_id) select v_fee, tm.user_id from public.team_members tm where tm.team_id=p_team and tm.role='player' on conflict do nothing;` gibt `v_fee` zurück.
- `private.my_cash_charges(p_workspace uuid)`: Join `team_fee_charges`→`team_fees`→`teams`, `where c.user_id=auth.uid() and f.workspace_id=p_workspace`, `order by f.due_on nulls last, f.created_at desc`.

Grants für alle fünf Funktionspaare: `revoke all on function private.x,public.x from public,anon; grant execute on function private.x,public.x to authenticated;` (bei den drei privaten Helfern nur `private.x`).

Policies:
- `team_fees_read/create/update/delete`: `can_manage_team_cash(team_id)`, beim Insert zusätzlich `workspace_id=private.team_workspace(team_id)`.
- `team_fee_charges_read`: `user_id=(select auth.uid()) or private.can_manage_fee(fee_id)`; `team_fee_charges_update`: `using`/`with check` `private.can_manage_fee(fee_id)`.
- `team_cash_entries_read/create/update/delete`: `can_manage_team_cash(team_id)`, Insert zusätzlich `workspace_id=private.team_workspace(team_id)`.
- `team_treasurers_read`: `user_id=(select auth.uid()) or private.can_manage_team_cash(team_id)`; `team_treasurers_create`: `with check(private.is_workspace_admin(private.team_workspace(team_id)) and exists(select 1 from public.memberships m where m.workspace_id=private.team_workspace(team_id) and m.user_id=team_treasurers.user_id))`; `team_treasurers_delete`: `using(private.is_workspace_admin(private.team_workspace(team_id)))`.

Grants an Tabellen wie in Global Constraints; `team_fee_charges` bekommt nur `select` und `update(status,paid_on,note,updated_at)`.

- [ ] **Step 4: Migration registrieren**

`scripts/database-schema.mjs`: Dateiname ans Listenende. `tests/database.test.mjs`: `'team-cash.sql'` in die SQL-Testliste.

- [ ] **Step 5: Tests grün laufen lassen**

Run: `npm run test:db` — Expected: PASS. Zusätzlich `node --import tsx --test tests/apply-migrations.test.mjs` — Expected: PASS (die Liste der Pending-Versionen im Test bleibt unverändert).

- [ ] **Step 6: Commit**

```bash
git add -- supabase/migrations/20270101120000_team_cash.sql tests/team-cash.sql scripts/database-schema.mjs tests/database.test.mjs
git commit -m "Kasse: Tabellen, Rechte, Betraege je Spieler als Migration und SQL-Test" -- supabase/migrations/20270101120000_team_cash.sql tests/team-cash.sql scripts/database-schema.mjs tests/database.test.mjs
```

---

### Task 2: Kontolöschung und Datenexport um die Kasse erweitern

**Files:**
- Create: `supabase/migrations/20270101121000_team_cash_account.sql`
- Create: `tests/team-cash-account.sql`
- Modify: `scripts/database-schema.mjs` (ans Listenende nach Task 1)
- Modify: `tests/database.test.mjs` (`'team-cash-account.sql'` in die Liste)

**Interfaces:**
- Consumes: Tabellen aus Task 1; `private.purge_account_data(uuid)`, `private.export_user_data()` und die beiden `public.*`-Wrapper im Wortlaut aus `20261227181000_scouting_account.sql`.
- Produces: Purge löscht `team_fee_charges` (`user_id=p_user`) und `team_treasurers` (`user_id=p_user`), entkoppelt `team_fees`/`team_cash_entries` per `update … set created_by=null where created_by=p_user`; Zähler `team_fee_charges`, `team_treasurers`, `team_fees_creator`, `team_cash_entries_creator`. Export enthält die Schlüssel `team_fees`, `team_cash_entries`, `team_fee_charges`, `team_treasurers` (jeweils Zeilen der Person, wie die vorhandenen Exportblöcke aufgebaut sind).

- [ ] **Step 1: SQL-Test schreiben (`tests/team-cash-account.sql`)**

Anlage wie in `tests/account-purge.sql` (Nutzer, Verein, Mannschaft, `memberships`, `team_members`, `team_fees`/`team_cash_entries`/`team_fee_charges`/`team_treasurers` als `postgres`). Geprüft: `private.purge_account_data(<user>)` hinterlässt 0 Zeilen in `team_fee_charges` und `team_treasurers` für die Person, Beitrag und Ein-/Ausgabe bleiben mit `created_by is null` bestehen, Rückgabe-jsonb enthält die vier Zähler; `private.export_user_data()` des Nutzers vor der Löschung enthält die vier Schlüssel mit den erwarteten Zeilen.

- [ ] **Step 2: Test rot laufen lassen**

Run: `npm run test:db` — Expected: FAIL (exportierte Schlüssel fehlen bzw. Purge lässt Zeilen stehen).

- [ ] **Step 3: Migration schreiben**

Kopfkommentar nennt die Quelle `20261227181000_scouting_account.sql`. Beide Funktionskörper vollständig übernehmen (nicht nur die neuen Zeilen), an den markierten Stellen erweitern:
- Purge nach dem Scouting-Block: `delete from public.team_fee_charges where user_id=p_user;`, `delete from public.team_treasurers where user_id=p_user;` (Zähler), dann im Abschnitt „Inhalte des Vereins bleiben“ `update public.team_fees set created_by=null where created_by=p_user;` und `update public.team_cash_entries set created_by=null where created_by=p_user;`.
- Export: vier neue Arrays nach dem Muster von `scouting_players`/`scouting_notes`, gefiltert `created_by=p_user` (Beiträge, Ein-/Ausgaben) bzw. `user_id=p_user` (Charges, Kassenwart-Zeilen).
- Rechtezeilen (revoke/grant auf die Funktionspaare) mitkopieren.

- [ ] **Step 4: Tests grün laufen lassen**

Run: `npm run test:db` — Expected: PASS, auch `account-purge.sql`, `account-lifecycle.sql`, `user-data-export.sql`, `scouting.sql`.

- [ ] **Step 5: Commit**

```bash
git add -- supabase/migrations/20270101121000_team_cash_account.sql tests/team-cash-account.sql scripts/database-schema.mjs tests/database.test.mjs
git commit -m "Kasse: Kontoloeschung und Datenexport um die Mannschaftskasse erweitern" -- supabase/migrations/20270101121000_team_cash_account.sql tests/team-cash-account.sql scripts/database-schema.mjs tests/database.test.mjs
```

---

### Task 3: Gemeinsame Kasse-Logik (`shared/cash.mjs`)

**Files:**
- Create: `shared/cash.mjs`
- Create: `tests/cash.test.mjs`

**Interfaces:**
- Consumes: nichts (eigene Datumsprüfung; Muster `shared/scouting.mjs`).
- Produces:
  - Konstanten `CASH_STATUSES=['open','paid','waived']`, `CASH_STATUS_LABELS={open:'Offen',paid:'Bezahlt',waived:'Befreit'}`, `CASH_KINDS=['income','expense']`, `CASH_KIND_LABELS={income:'Einnahme',expense:'Ausgabe'}`, `CASH_LIMITS={titleMax:120,seasonMax:20,descriptionMax:200,noteMax:200,amountCentsMax:100000000}`, `CASH_TIME_ZONE='Europe/Berlin'`.
  - `validCashDate(value) -> boolean` (echtes Kalenderdatum `JJJJ-MM-TT`, Jahr 2000–2100), `todayBerlinDate(now=new Date()) -> 'JJJJ-MM-TT'`.
  - `parseEuroToCents(text) -> number|null` („12,50“/„12.50“/„12“ → 1250/1250/1200; 0, 0,001, Buchstaben, mehr als 7 Vorkommastellen → null).
  - `formatEuro(cents) -> string` über `Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'})`.
  - `normalizeFeeInput(input) -> {ok:true,value:{teamId,title,amountCents,season,dueOn}} | {ok:false,error}` (teamId muss UUID-Form `^[a-f0-9-]{36}$` haben; `amountCents` ganzzahlig 1..CASH_LIMITS.amountCentsMax; `dueOn` null oder gültiges Datum; Titel/Saison getrimmt).
  - `normalizeFeeEdit(input) -> {ok:true,value:{title,amountCents,season,dueOn}} | {ok:false,error}`.
  - `normalizeEntryInput(input) -> {ok:true,value:{teamId,kind,amountCents,entryDate,description}} | {ok:false,error}` (entryDate leer → `todayBerlinDate()`).
  - `normalizeEntryEdit(input) -> {ok:true,value:{kind,amountCents,entryDate,description}} | {ok:false,error}`.
  - `normalizeChargeInput(input) -> {ok:true,value:{feeId,userId,status,paidOn,note}} | {ok:false,error}` (`paid` verlangt gültiges `paidOn`; `open`/`waived` erzwingen `paidOn:null`; `note` getrimmt).
  - `cashBalance({paidCents,incomeCents,expenseCents}) -> number` (`paid+income-expense`).
  - `cashReportCsv(report) -> string`: BOM `\uFEFF`, Trenner `;`, `\r\n`, erste Zeile `Mannschaft;Saison;Beitrag;Spieler;Betrag (EUR);Status;Bezahlt am;Notiz`. Je Charge eine Zeile (Betrag mit Komma, 2 Nachkommastellen wie `50,00`), danach zwei Abschlusszeilen `Kassenstand;;;Einnahmen;…`, `Kassenstand;;;Ausgaben;…`, `Kassenstand;;;Beiträge bezahlt;…`, `Kassenstand;;;Stand;…`; Felder mit `;`, `"` oder Zeilenumbruch werden in `"` eingefasst (verdoppelte `"`).

Fehlermeldungen wörtlich: `Ungültige Mannschaft.` (teamId), `Titel: 1 bis 120 Zeichen.`, `Betrag in Euro angeben, z. B. 12,50.`, `Saison: höchstens 20 Zeichen.`, `Fällig am: bitte ein gültiges Datum angeben (JJJJ-MM-TT).`, `Art: Einnahme oder Ausgabe.`, `Beschreibung: 1 bis 200 Zeichen.`, `Datum: bitte ein gültiges Datum angeben (JJJJ-MM-TT).`, `Status: offen, bezahlt oder befreit.`, `Bezahlt am: bitte ein gültiges Datum angeben (JJJJ-MM-TT).`, `Notiz: höchstens 200 Zeichen.`

- [ ] **Step 1: Tests schreiben (`tests/cash.test.mjs`)** — je Export ein `test(...)`: Konstanten und Beschriftungen, `parseEuroToCents`-Tabelle (inkl. `'0'`, `'12,345'`, `'abc'`, `'12345678'`), `formatEuro(5050)==='50,50\u00a0€'`, Datumsprüfung (2026-02-31 ungültig, 2026-12-31 gültig), alle `normalize*`-Erfolgs- und Fehlerfälle mit den wörtlichen Meldungen, `cashBalance`, `cashReportCsv` für ein Beispiel-Report-Objekt: BOM vorhanden, Kopfzeile exakt, Zeilen mit `;`-Escape für ein Feld `Bier; Kasten "kalt"`, Summenzeilen.

- [ ] **Step 2: Test rot laufen lassen** — Run: `node --import tsx --test tests/cash.test.mjs` — Expected: FAIL (`shared/cash.mjs` fehlt).

- [ ] **Step 3: `shared/cash.mjs` implementieren** — Exporte exakt wie in Interfaces; alle Optionen-Objekte mit JSDoc (`@param`), damit `npm run typecheck` grün bleibt.

- [ ] **Step 4: Tests und Typecheck**

Run: `node --import tsx --test tests/cash.test.mjs` und `npm run typecheck` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- shared/cash.mjs tests/cash.test.mjs
git commit -m "Kasse: gemeinsame Regeln fuer Beitraege, Betraege und Kassenbericht-CSV" -- shared/cash.mjs tests/cash.test.mjs
```

---

### Task 4: Worker-API Kern (`worker/cash.mjs`: Übersicht, Beiträge, Zahlungen, Ein-/Ausgaben)

**Files:**
- Create: `worker/cash.mjs`
- Create: `tests/cash-api.test.mjs`
- Modify: `worker/api.mjs` (Route registrieren und Import)

**Interfaces:**
- Consumes: `cloudContext`, `cloudQuery` aus `worker/storage.mjs`; `isUuid` aus `shared/events.mjs`; Normalisierer und `cashBalance` aus `shared/cash.mjs`.
- Produces: `export async function cashApi(request)`; `export async function cashTeamIds(ctx)` (Set der Mannschafts-IDs mit Kassenrecht im aktiven Verein: Admin alle Teams des Vereins, sonst Vereinigung aus `team_members.role='coach'` und `team_treasurers` für `ctx.user.id`, geschnitten mit den Teams des Vereins); `export function cashFailure(error)` (Abbildung wie `failure` in `tactics.mjs`: fehlendes Schema → 503 `Die Mannschaftskasse ist noch nicht freigeschaltet.` mit `code:'unavailable'`; upstream `42501` → 403 `Keine Berechtigung für diese Mannschaft.`; sonst 500 `Die Mannschaftskasse konnte nicht geladen oder gespeichert werden. Bitte erneut versuchen.`).

Routen in `cashApi` (Reihenfolge der Prüfungen: Methode in `['GET','POST','PATCH','DELETE']` sonst 405 `Methode nicht erlaubt.`; Pfad unbekannt → 404 `Nicht gefunden.`; Nicht-GET mit falschem Origin → 403 `Anfrage nicht erlaubt.`; `cloudContext`; kein Rollenverbot — `requireTeam(ids, teamId)` entscheidet, `GET /api/cash/mine` folgt in Task 6):
- `GET /api/cash` ohne `teamId`: `{teams:[{id,name}]}` (aus `cashTeamIds`, sortiert nach Name).
- `GET /api/cash?teamId=<uuid>`: `{teamId,teamName,stand:{paidCents,incomeCents,expenseCents,balanceCents},fees:[…],entries:[…]}`.
  Fee-Form: `{id,title,season,amountCents,dueOn,createdAt,counts:{open,paid,waived},paidCents,openCents,charges:[{userId,name,status,paidOn,note}]}`; Charges alphabetisch nach `name`. Namen aus `rpc/workspace_roster` (`POST {wid:ctx.workspaceId}`, Schlüssel `user_id` → `name`), fehlend → `Unbekannt`.
  Entry-Form: `{id,kind,amountCents,entryDate,description,createdAt}`.
  Sortierung: Fees `created_at` absteigend, Entries `entry_date` absteigend dann `created_at` absteigend. Alle Abfragen mit `workspace_id=eq.<ctx.workspaceId>`.
- `POST /api/cash/fees` Body per `normalizeFeeInput`; nach `requireTeam`: `cloudQuery(ctx,'rpc/create_team_fee','POST',{p_team:teamId,p_title:title,p_amount_cents:amountCents,p_season:season,p_due_on:dueOn})` → Antwort `{fee:{id:<uuid>}}` (id ist der Rückgabewert der RPC).
- `PATCH /api/cash/fees` Body `{id,…}` mit `normalizeFeeEdit`; `id` muss UUID sein (400 `Ungültige Anfrage.`); Fee per `id`+`workspace_id` laden (`id,team_id,workspace_id`), nicht gefunden → 404 `Eintrag nicht gefunden.`; `requireTeam(team_id)`; dann `team_fee_charges?fee_id=eq.<id>&status=eq.paid&select=fee_id&limit=1`: Treffer → 409 `Der Beitrag hat schon bezahlte Zahlungen und lässt sich nicht mehr ändern.`; sonst `PATCH team_fees?id=eq.<id>&workspace_id=eq.<ws>` mit den Feldern und `updated_at:new Date().toISOString()`, Antwort `{fee:{…}}` (Felder wie in Fee-Form ohne Charges).
- `DELETE /api/cash/fees?id=<uuid>`: gleiche Lade- und Rechteprüfung, bezahlte Charge → 409 `Der Beitrag hat schon bezahlte Zahlungen und lässt sich nicht löschen.`; sonst `DELETE team_fees?id=eq.<id>&workspace_id=eq.<ws>` (`return=minimal`), Antwort `{ok:true}`.
- `PATCH /api/cash/charges` Body per `normalizeChargeInput`; Fee laden (`id,team_id,workspace_id`), 404/`requireTeam`; `PATCH team_fee_charges?fee_id=eq.<feeId>&user_id=eq.<userId>` mit `{status,paid_on:paidOn,note,updated_at}`; leere Antwort → 404 `Eintrag nicht gefunden.`; Antwort `{charge:{feeId,userId,status,paidOn,note}}`.
- `POST /api/cash/entries` Body per `normalizeEntryInput`, `requireTeam`, `POST team_cash_entries` mit `workspace_id:ctx.workspaceId,team_id,kind,amount_cents,entry_date,description,created_by:ctx.user.id`; Antwort `{entry:{…}}`.
- `PATCH /api/cash/entries` Body `{id,…}` per `normalizeEntryEdit`; Entry laden (`id,team_id,workspace_id`), 404/`requireTeam`, `PATCH team_cash_entries?id=eq.<id>&workspace_id=eq.<ws>` mit Feldern+`updated_at`; Antwort `{entry:{…}}`.
- `DELETE /api/cash/entries?id=<uuid>`: Entry laden, 404/`requireTeam`, `DELETE …&workspace_id=eq.<ws>` (`return=minimal`), Antwort `{ok:true}`.

`worker/api.mjs`: `import {cashApi} from './cash.mjs';` und nach der `verifiedUser`-Prüfung vor `teamsApi`: `if(url.pathname==='/api/cash'||url.pathname.startsWith('/api/cash/'))return cashApi(request);`.

- [ ] **Step 1: API-Tests schreiben (`tests/cash-api.test.mjs`)** — Aufbau wie `tests/scouting-api.test.mjs` (Stub von `globalThis.fetch`, `req()`-Helfer mit Cookie `__Host-trainer-access=token`, Header `x-workspace-id`). Abgedeckt: Admin, Coach, Kassenwart, Spieler (Teams-Liste leer, Mannschafts-Route 403 `Keine Berechtigung für diese Mannschaft.`), Spieler als Kassenwart darf schreiben, fremde Mannschaft (403), fremder Verein (404/leer); `GET /api/cash` Teams-Liste je Rolle; Übersicht rechnet Kassenstand (`paid+income-expense`) und Zähler korrekt; `POST /api/cash/fees` ruft `rpc/create_team_fee` mit den erwarteten Parametern und validiert Eingaben (400 mit wörtlicher Meldung); `PATCH`/`DELETE /api/cash/fees` mit bezahlter Charge → 409 mit wörtlicher Meldung und keinem schreibenden Aufruf, ohne bezahlte Charge → erfolgreich; `PATCH /api/cash/charges` setzt `paid_on`/`note`/`status` und erzwingt `paid_on:null` bei `open`; Ein-/Ausgaben POST/PATCH/DELETE inklusive `Ungültige Anfrage.` bei kaputter ID; falscher Origin → 403; `PUT` → 405; unbekannter Pfad `/api/cash/feez` → 404; upstream-Fehler `PGRST205` → 503 mit `code:'unavailable'`, `42501` → 403.

- [ ] **Step 2: Test rot laufen lassen** — Run: `node --import tsx --test tests/cash-api.test.mjs` — Expected: FAIL (Modul fehlt).

- [ ] **Step 3: `worker/cash.mjs` und die Registrierung in `worker/api.mjs` implementieren** — wie in Interfaces.

- [ ] **Step 4: Tests, Lint, Typecheck** — Run: `node --import tsx --test tests/cash-api.test.mjs tests/api.test.mjs && npm run lint && npm run typecheck` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- worker/cash.mjs worker/api.mjs tests/cash-api.test.mjs
git commit -m "Kasse: Worker-API fuer Beitraege, Zahlungen und Ein-/Ausgaben" -- worker/cash.mjs worker/api.mjs tests/cash-api.test.mjs
```

---

### Task 5: Erinnerung an Offene per E-Mail

**Files:**
- Create: `worker/cash-reminders.mjs`
- Create: `emails/cash_reminder.html`
- Create: `tests/cash-reminders.test.mjs`
- Modify: `worker/mail.mjs` (Eintrag `cash_reminder` in `SUBJECTS`)
- Modify: `worker/cash.mjs` (Route `POST /api/cash/remind`)

**Interfaces:**
- Consumes: `berlinDay` aus `worker/event-reminders.mjs`; `validRecipient` aus `worker/mail.mjs`; `cashTeamIds`, `cashFailure` aus `worker/cash.mjs`; `formatEuro`, `validCashDate` aus `shared/cash.mjs`.
- Produces: `export async function remindOpenCharges(ctx, teamId, feeId=null, options={})` mit `options={origin, now, deliver}`; Rückgabe `{teamId, day, sent, skipped:[{userId,name}], failed:[{userId,name,reason}], unreachable:[{userId,name,reason}]}`; Dedup-Schlüssel `cash_reminder:${teamId}:${feeId||'all'}:${userId}:${day}` (Tag aus `berlinDay(now)`).

- [ ] **Step 1: Tests schreiben (`tests/cash-reminders.test.mjs`)** — Stub-Fetch wie `tests/event-reminders.test.mjs`; Fälle: nur Spieler der Mannschaft (`team_members.role='player'`) mit mindestens einer offenen Charge (bei `feeId` nur diese, sonst alle offenen der Mannschaft); bezahlte/befreite werden nicht erinnert; Opt-out (`workspace_roster.email_notifications_enabled===false`) und ungültige Adresse landen in `unreachable` mit `opted_out`/`no_email`; Versand über `deliver`-Option mit Template `cash_reminder`, Dedup-Schlüssel wie oben sowie Variablen `greeting` („Hallo Max,“ / „Hallo,“), `teamName`, `lines` (eine Zeile je offenem Beitrag im Format `Jahresbeitrag 2026/27: 50,00 €`), `amountText` (Summe offen), `url`; zweiter Aufruf am selben Tag mit Rückgabe `{ok:true,skipped:true,code:'sent'}` → `skipped`, Folgetag (`now` +1 Tag) → wieder versendet; Einzelfehler landet in `failed` und bricht den Rest nicht ab. Zusätzlich `renderMail('cash_reminder',vars)` aus `worker/mail.mjs` rendert HTML ohne „Variable fehlt“ und Betreff `Zahlungserinnerung: SC Muster`.

- [ ] **Step 2: Test rot laufen lassen** — Run: `node --import tsx --test tests/cash-reminders.test.mjs` — Expected: FAIL.

- [ ] **Step 3: Implementieren**

`emails/cash_reminder.html` nach dem Aufbau von `emails/exercise_report.html` (Tabelle, Logo, `#b0f800`-Balken, Fußzeile mit `www.taktelio.app`), Platzhalter `{{greeting}}`, `{{teamName}}`, `{{lines}}`, `{{amountText}}`, `{{url}}` (Linktext „Kasse öffnen“). `worker/mail.mjs` in `SUBJECTS`: `cash_reminder:vars=>\`Zahlungserinnerung: ${vars.teamName}\`,`.

`worker/cash-reminders.mjs` nach dem Vorbild von `worker/event-reminders.mjs`: Roster (`rpc/workspace_roster`) für Name/E-Mail/Opt-out, `team_members` der Mannschaft für Spieler, offene Charges über `team_fee_charges?fee_id=...(bzw. in.(liste))&status=eq.open&select=fee_id,user_id`; Beiträge der Mannschaft (`team_fees?team_id=eq.…&workspace_id=eq.…&select=id,title,season,amount_cents`); Versand je Person gebündelt wie `remindOne` (Fehler abfangen, `mail_log`-Codes `sent`/`pending` → skipped).

Route `POST /api/cash/remind` in `worker/cash.mjs`: Body `{teamId, feeId?}` (feeId optional, UUID prüfen sonst 400 `Ungültige Anfrage.`), `requireTeam`, bei gesetzter `feeId` prüfen, dass der Beitrag zur Mannschaft und zum Verein gehört (404 `Eintrag nicht gefunden.`), dann `remindOpenCharges(ctx, teamId, feeId, {origin:new URL(request.url).origin})`; Antwort das Ergebnisobjekt. Fehler über `cashFailure`.

- [ ] **Step 4: Tests grün laufen lassen** — Run: `node --import tsx --test tests/cash-reminders.test.mjs tests/cash-api.test.mjs tests/mail.test.mjs` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- worker/cash-reminders.mjs emails/cash_reminder.html worker/mail.mjs worker/cash.mjs tests/cash-reminders.test.mjs
git commit -m "Kasse: Erinnerung an offene Beitraege per Mail" -- worker/cash-reminders.mjs emails/cash_reminder.html worker/mail.mjs worker/cash.mjs tests/cash-reminders.test.mjs
```

---

### Task 6: Kassenbericht, eigener Zahlungsstand, Kassenwart-Zuordnung (Worker)

**Files:**
- Modify: `worker/cash.mjs` (Routen `GET /api/cash/report`, `GET /api/cash/mine`)
- Modify: `worker/teams.mjs` (`GET /api/teams` liefert `treasurers`; Aktionen `addTreasurer`/`removeTreasurer`)
- Modify: `tests/cash-api.test.mjs`
- Modify: `tests/teams-roster.test.mjs` (dort liegen die `teamsApi`-Tests; Schreibaktionen zusätzlich in `tests/events.test.mjs`, weil dort `addMember` getestet wird)

**Interfaces:**
- Consumes: `normalize*`, `cashBalance` aus `shared/cash.mjs`; Aufbau von `overview` aus Task 4.
- Produces:
  - `GET /api/cash/report?teamId=<uuid>&season=<text>`: `{teamId,teamName,season,stand:{paidCents,incomeCents,expenseCents,balanceCents},fees:[…wie Übersicht…],entries:[…]}`; `season` nicht leer filtert die Fees auf `season=eq.<wert>`; Entries bleiben alle der Mannschaft.
  - `GET /api/cash/mine`: für jede Rolle mit Verein zugänglich (auch Spieler ohne Kassenrecht): `{charges:[{feeId,title,teamName,season,amountCents,dueOn,status,paidOn}]}` über `cloudQuery(ctx,'rpc/my_cash_charges','POST',{p_workspace:ctx.workspaceId})`.
  - `GET /api/teams`: jede Mannschaft bekommt zusätzlich `treasurers:[userId,…]` — nur für `owner`/`admin` gefüllt, sonst `[]`.
  - `POST /api/teams` mit `{action:'addTreasurer'|'removeTreasurer', teamId, userId}`: nur `owner`/`admin` (sonst 403 `Nur Vereinsadministratoren können Kassenwarte zuordnen.`), IDs müssen UUID sein (400 `Bitte Mannschaft und Person angeben.`), `addTreasurer` fügt `team_treasurers` ein (`team_id,user_id,created_by:ctx.user.id`), `removeTreasurer` löscht die Zeile; Antwort `{ok:true}`.

- [ ] **Step 1: Tests erweitern** — in `tests/cash-api.test.mjs`: Report mit Season-Filter (nur passende Fees), Report-Rechte (Spieler 403), `mine` als Spieler liefert nur eigene Charges in camelCase, Rechte- und Validierungsfälle; in der Teams-Testdatei: `treasurers` für Admin gefüllt und für Trainer `[]`, `addTreasurer` als Admin ok, als Trainer 403 mit wörtlicher Meldung, kaputte IDs 400, `removeTreasurer` löscht nur die Zeile des Vereins.

- [ ] **Step 2: Tests rot laufen lassen** — Run: `node --import tsx --test tests/cash-api.test.mjs` — Expected: FAIL.

- [ ] **Step 3: Implementieren** — Routen in `worker/cash.mjs` (`mine` und `report` vor der generischen `teamId`-Behandlung), Aktionen in `worker/teams.mjs`. In `teamsApi` die `treasurers`-Abfrage nur für Admins mit `team_treasurers?team_id=in.(…)&select=team_id,user_id`. Bestehende Mock-Team-Objekte in UI-Tests haben kein `treasurers`-Feld; die Oberfläche nutzt `team.treasurers||[]`.

- [ ] **Step 4: Tests und Prüfläufe** — Run: `node --import tsx --test tests/cash-api.test.mjs && npm run test` (im Hintergrund, volle Suite) und `npm run lint && npm run typecheck` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- worker/cash.mjs worker/teams.mjs tests/cash-api.test.mjs tests/teams-roster.test.mjs
git commit -m "Kasse: Kassenbericht, eigener Zahlungsstand und Kassenwart je Mannschaft" -- worker/cash.mjs worker/teams.mjs tests/cash-api.test.mjs tests/teams-roster.test.mjs
```

---

### Task 7: Oberfläche Kasse-Reiter (`src/components/Cash.jsx`)

**Files:**
- Create: `src/components/Cash.jsx`
- Create: `tests/cash-ui.test.mjs`

**Interfaces:**
- Consumes: `apiFetch` aus `src/lib/api.js`, `notify` aus `src/lib/toast.js`, `parseEuroToCents`, `formatEuro`, `CASH_STATUS_LABELS`, `CASH_KIND_LABELS`, `todayBerlinDate` aus `shared/cash.mjs`, UI-Bausteine `Card`, `Button`, `Input`, `Label`, `NativeSelect`, Dialoge wie in `src/components/Events.jsx`/`Scouting.jsx`.
- Produces: `export default function Cash({workspaceId})` und `export default function CashReportPrint`? Nein — Print kommt in Task 9. Cash.jsx Props `{workspaceId}`; lädt beim Mount `GET /api/cash` (`{teams}`): ist die Liste leer → `null` rendern; sonst Team-Auswahl (`NativeSelect aria-label="Mannschaft"`, `min-h-11`), Standard erstes Team, danach `GET /api/cash?teamId=…`.

- [ ] **Step 1: UI-Test schreiben (`tests/cash-ui.test.mjs`)** — jsdom + React Testing Library wie `tests/scouting-ui.test.mjs`/`tests/tactics-ui.test.mjs` (vorher dort abschauen). Abgedeckt: leerer Zustand bei `{teams:[]}` rendert nichts; Übersicht zeigt „Kassenstand“ mit `formatEuro(balance)` und Beiträge; Statuswechsel im Select („Offen“/„Bezahlt“/„Befreit“) sendet `PATCH /api/cash/charges` mit `{feeId,userId,status}` (bei „Bezahlt“ mit `paidOn: todayBerlinDate()`); Bezahlt-Zeile zeigt Datumsfeld `aria-label="Bezahlt am"`; „Beitrag anlegen“ öffnet Dialog (Felder „Titel“, „Betrag in Euro“, „Saison“, „Fällig am“), sendet `POST /api/cash/fees` mit Cent-Betrag und schließt; ungültiger Betrag zeigt Meldung `Betrag in Euro angeben, z. B. 12,50.` ohne Request; „Einnahme/Ausgabe erfassen“ sendet `POST /api/cash/entries`; Löschen einer Ausgabe schickt `DELETE /api/cash/entries?id=…` nach `confirm`; „Erinnerung an Offene“ sendet `POST /api/cash/remind` und zeigt Erfolgs-Toast mit gesendeter Zahl; Fehlerantwort 409 zeigt die Servermeldung als Toast.

- [ ] **Step 2: Test rot laufen lassen** — Run: `node --import tsx --test tests/cash-ui.test.mjs` — Expected: FAIL (Modul fehlt).

- [ ] **Step 3: `src/components/Cash.jsx` implementieren**

Aufbau: Karte „Kasse“ mit Team-Auswahl; Kopfzeile „Kassenstand“ + großer Betrag (`font-display`), darunter Zeile „Beiträge bezahlt · Einnahmen · Ausgaben“. Abschnitt „Beiträge“ mit Knopf „Beitrag anlegen“ und je Beitrag eine Karte: Titel, `season`, `formatEuro(amountCents)`, Fälligkeit, Zähler (`paidCount` von Gesamtzahl), Liste der Charges (Name, `NativeSelect` Status mit `min-h-11`, Datumsfeld „Bezahlt am“ nur bei `paid`, Notizfeld optional) — Änderung sendet sofort `PATCH /api/cash/charges` und lädt die Übersicht neu. Leerer Zustand „Noch keine Beiträge.“ Abschnitt „Ein-/Ausgaben“ mit Knopf „Einnahme/Ausgabe erfassen“, Liste (Datum, Beschreibung, `formatEuro`, Art) mit Löschen-Knopf (Rückfrage `confirm('Eintrag löschen?')`). Fußzeile mit Knopf „Erinnerung an Offene“ (nur wenn es offene Charges gibt; sendet `POST /api/cash/remind`, Toast `Erinnerung gesendet: N`, bei 0/Meldungen Hinweis). Alle Bedienelemente `min-h-11`. Betragsfelder als Text (`inputMode="decimal"`) mit `parseEuroToCents`, Fehlermeldung aus `shared/cash.mjs` unter dem Feld.

- [ ] **Step 4: Tests und Lint** — Run: `node --import tsx --test tests/cash-ui.test.mjs && npm run lint` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- src/components/Cash.jsx tests/cash-ui.test.mjs
git commit -m "Kasse: Reiter mit Kassenstand, Beitraegen und Ein-/Ausgaben" -- src/components/Cash.jsx tests/cash-ui.test.mjs
```

---

### Task 8: Einbindung in Verein-Seite und Kassenwart-Zuordnung

**Files:**
- Modify: `src/components/Club.jsx` (Reiter „Verein“ / „Kasse“)
- Modify: `src/components/Teams.jsx` (Kassenwart-Auswahl je Mannschaft, nur Admin)
- Modify: `tests/react-app.test.mjs` (bestehende Club-Tests: Fetch-Stub um `/api/cash` ergänzen, falls er sonst „Unexpected request“ wirft)
- Create: `tests/cash-club-ui.test.mjs` (Reiter, Kassenwart-Zuordnung)

**Interfaces:**
- Consumes: `Cash` aus Task 7; `apiFetch`; `GET /api/teams` mit `treasurers` und `POST /api/teams` `addTreasurer`/`removeTreasurer` aus Task 6; `workspace_roster`-Daten im Club (`club.members` mit `user_id,email`).
- Produces: `Club.jsx` zeigt unter dem Kopf (nach der Kopfzeile, vor der ersten Karte) eine Reiterleiste mit zwei Buttons „Verein“ und „Kasse“ (`min-h-11`, Rolle `tablist`/`tab`, aktiver Reiter `aria-selected`), sobald `GET /api/cash` mindestens eine Mannschaft liefert; Kasse-Reiter rendert `<Cash workspaceId={workspaceId}/>` und blendet die Verein-Karten aus. `Teams.jsx` zeigt im aufgeklappten Mitgliederbereich (nur `admin`) einen Select „Kassenwart“ (`aria-label={'Kassenwart für '+team.name}`) mit Option „Kein Kassenwart“ plus allen `club.members` außer bereits eingetragenen; Änderung sendet `addTreasurer`/`removeTreasurer`, danach `onReload()`.

- [ ] **Step 1: Tests schreiben** — `tests/cash-club-ui.test.mjs`: (1) Club-Rendering als Admin mit `GET /api/cash`→`{teams:[{id,name}]}` zeigt Reiter „Kasse“; Klick zeigt „Kassenstand“ und versteckt „Vereinsname“; als Nutzer mit `{teams:[]}` keine Reiterleiste. (2) Teams-Rendering als Admin mit eingetragenem Kassenwart zeigt Select „Kein Kassenwart“ + Personen, Auswahl einer Person sendet `POST /api/teams` `{action:'addTreasurer',teamId,userId}`, Auswahl von „Kein Kassenwart“ sendet `removeTreasurer`; als Trainer ist der Select nicht da. `tests/react-app.test.mjs`: Mock beantwortet `GET /api/cash` mit `{teams:[]}`.

- [ ] **Step 2: Test rot laufen lassen** — Run: `node --import tsx --test tests/cash-club-ui.test.mjs` — Expected: FAIL.

- [ ] **Step 3: Implementieren** — `Club.jsx` und `Teams.jsx` wie in Interfaces; Reiterzustand lokal (`useState('verein')`), `GET /api/cash` einmal beim Mount (Fehler stumm, Leiste bleibt aus). Keine Änderung an Rollen oder Navigation.

- [ ] **Step 4: Tests und Prüfläufe** — Run: `node --import tsx --test tests/cash-club-ui.test.mjs tests/react-app.test.mjs && npm run lint && npm run typecheck` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- src/components/Club.jsx src/components/Teams.jsx tests/cash-club-ui.test.mjs tests/react-app.test.mjs
git commit -m "Kasse: Reiter auf der Verein-Seite und Kassenwart je Mannschaft zuordnen" -- src/components/Club.jsx src/components/Teams.jsx tests/cash-club-ui.test.mjs tests/react-app.test.mjs
```

---

### Task 9: Kassenbericht drucken und CSV herunterladen

**Files:**
- Create: `src/components/CashReportPrint.jsx`
- Create: `tests/cash-report-ui.test.mjs`
- Modify: `src/components/Cash.jsx` (Knöpfe „Kassenbericht drucken“ und „CSV herunterladen“)
- Modify: `src/index.css` (Druckregeln `.cash-print`, nach dem Muster von `.plan-print`)

**Interfaces:**
- Consumes: `GET /api/cash/report?teamId=&season=` aus Task 6; `cashReportCsv`, `formatEuro`, `CASH_STATUS_LABELS`, `CASH_KIND_LABELS` aus `shared/cash.mjs`; Portal- und Afterprint-Muster aus `src/components/PlanPrint.jsx` und `src/lib/tactic-export.js`.
- Produces: `export default function CashReportPrint({report,onDone})` — rendert per `createPortal` an `document.body` einen `<div className="cash-print">` mit Kopf (Teamname, „Kassenbericht“, Saison, Datum), Tabelle „Beiträge“ (Beitrag, Spieler, Betrag, Status, Bezahlt am), Tabelle „Ein-/Ausgaben“ (Datum, Art, Beschreibung, Betrag) und Abschluss (Beiträge bezahlt, Einnahmen, Ausgaben, Kassenstand); `useEffect` druckt nach Mount (`window.print()`) und ruft `onDone` nach `afterprint` oder 2000 ms Timeout. In `Cash.jsx`: „Kassenbericht drucken“ lädt den Report (bei gesetzter Saison-Auswahl der Übersicht, sonst alle), öffnet die Druckansicht; „CSV herunterladen“ lädt denselben Report und lädt `kasse-<teamname>-<datum>.csv` per Blob/`URL.createObjectURL` herunter (Muster `exportData` in `Profile.jsx`).

- [ ] **Step 1: Test schreiben (`tests/cash-report-ui.test.mjs`)** — Test 1: `CashReportPrint` per `renderToStaticMarkup` (ohne Portal: Komponente exportiert zusätzlich `export function CashReportMarkup({report})`, die `CashReportPrint` innerhalb des Portals rendert; Test prüft die Markup-Funktion) — Kopf, beide Tabellen, Status „Bezahlt“/„Offen“, Abschlusszeilen, `formatEuro`-Werte; Report ohne Einträge rendert „Keine Ein-/Ausgaben.“. Test 2 (jsdom): `Cash` mit gestubbtem `window.print` — Klick auf „Kassenbericht drucken“ ruft `GET /api/cash/report?teamId=…` und `window.print`; Klick auf „CSV herunterladen“ erzeugt einen Download mit Dateiname `kasse-sc-muster-2027-01-01.csv` (Stub für `URL.createObjectURL` und `HTMLAnchorElement.prototype.click`).

- [ ] **Step 2: Test rot laufen lassen** — Run: `node --import tsx --test tests/cash-report-ui.test.mjs` — Expected: FAIL.

- [ ] **Step 3: Implementieren** — `CashReportPrint.jsx`, Knöpfe in `Cash.jsx`, Druckregeln in `src/index.css`: `@media print { body:has(.cash-print) * { visibility: hidden !important; } .cash-print, .cash-print * { visibility: visible !important; } .cash-print { position: absolute; inset: 0; background: #fff; color: #000; padding: 24px; } body:has(.cash-print) #root { display: none !important; } }` — `#root` wird ausgeblendet, weil das Portal an `document.body` hängt; bestehende `.tactic-print`/`.plan-print`-Regeln bleiben unberührt.

- [ ] **Step 4: Tests und Build** — Run: `node --import tsx --test tests/cash-report-ui.test.mjs tests/cash.test.mjs && npm run lint && npm run typecheck && npm run build` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- src/components/CashReportPrint.jsx src/components/Cash.jsx src/index.css tests/cash-report-ui.test.mjs
git commit -m "Kasse: Kassenbericht drucken und CSV herunterladen" -- src/components/CashReportPrint.jsx src/components/Cash.jsx src/index.css tests/cash-report-ui.test.mjs
```

---

### Task 10: Eigener Zahlungsstand für Spieler im Profil, Doku

**Files:**
- Modify: `src/components/Profile.jsx` (Karte „Meine Beiträge“)
- Create: `tests/cash-profile-ui.test.mjs`
- Modify: `PROJEKT.md`, `STATUS.md` (Modulzeile, Stand; STATUS.md ist lokal ausgeschlossen)

**Interfaces:**
- Consumes: `GET /api/cash/mine` aus Task 6; `formatEuro`, `CASH_STATUS_LABELS` aus `shared/cash.mjs`.
- Produces: `Profile.jsx` lädt beim Mount `apiFetch('/api/cash/mine',{workspaceId})`, zeigt die Karte „Meine Beiträge“ nur bei mindestens einer Charge: je Zeile Titel, Saison, Mannschaft, `formatEuro(amountCents)`, Status-Badge, Fälligkeit, bei bezahlt das Datum. Fehler beim Laden bleiben stumm (Karte entfällt).

- [ ] **Step 1: Test schreiben (`tests/cash-profile-ui.test.mjs`)** — jsdom: Profil mit `GET /api/cash/mine`→eine offene Charge zeigt „Meine Beiträge“, Titel, „Offen“, Betrag; leere Liste → keine Karte; bestehende Profil-Requests (`/api/teams`, `/api/account/status`, `/api/auth/me` falls aufgerufen) im Stub bedienen. Bestehende Tests (`tests/profile.test.mjs`, `tests/profile-notifications.test.mjs`, `tests/react-app.test.mjs`) auf „Unexpected request“ prüfen und Stub ergänzen.

- [ ] **Step 2: Test rot laufen lassen** — Run: `node --import tsx --test tests/cash-profile-ui.test.mjs` — Expected: FAIL.

- [ ] **Step 3: Implementieren** — Karte in `Profile.jsx` nach dem Muster der vorhandenen Karten (Card + Kopfzeile mit Icon); `PROJEKT.md`: Modulzeile Mannschaftskasse mit Umfang und Testzahl aus dem echten Lauf; `STATUS.md`: Eintrag zu Branch, Commits, was noch offen ist (Migrationen einspielen, Push, Deploy, Sichtprüfung).

- [ ] **Step 4: Volle Prüfläufe** — Run: `npm run test` (im Hintergrund starten, dauert über zehn Minuten), `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build` — Expected: alles PASS. Testzahl in `PROJEKT.md` aus dem echten Lauf eintragen.

- [ ] **Step 5: Commit**

```bash
git add -- src/components/Profile.jsx tests/cash-profile-ui.test.mjs tests/profile.test.mjs tests/profile-notifications.test.mjs tests/react-app.test.mjs PROJEKT.md
git commit -m "Kasse: eigener Zahlungsstand im Profil und Projektstand" -- src/components/Profile.jsx tests/cash-profile-ui.test.mjs tests/profile.test.mjs tests/profile-notifications.test.mjs tests/react-app.test.mjs PROJEKT.md
```

---

## Offen nach dem Plan (nicht Code)

- Migrationen `20270101120000_team_cash.sql` und `20270101121000_team_cash_account.sql` sind lokal getestet, aber noch nicht eingespielt; Einspielen über `scripts/apply-migrations.mjs` mit `SUPABASE_ACCESS_TOKEN` aus `/opt/data/profiles/developer/.env` erst nach Bennis Freigabe, zusammen mit Push und Vercel-Deploy.
- Sichtprüfung live mit Trainerkonto (Reiter Kasse, Beiträge, Zahlung, Erinnerung, Druck, CSV) bei 360 und 1280 px; dafür ein Testkonto mit Kader in einer Mannschaft nutzen und Testdaten danach löschen.
- Offene Grenzfälle, bewusst nicht in v1: Beitrag rückwirkend auf andere Spieler zuordnen, Teilzahlungen, PDF-Datei-Export, Belegfotos.
