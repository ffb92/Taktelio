# Strafen für die Mannschaftskasse (02.01.2027)

## Ziel

Strafen wie bei SpielerPlus: ein pflegbarer Strafenkatalog je Mannschaft (Titel und Betrag, z. B. „Verspätung Training“ 5,00 €), Strafen werden per Katalog oder frei an einen Spieler vergeben, laufen als Forderung mit Status offen/bezahlt/befreit und zählen bei Bezahlung in Kassenstand und Kassenbericht. Spieler sehen ihre eigenen offenen Strafen in „Meine Kasse“ und im Profil.

Bennis Festlegungen (02.01.2027): Katalog pflegbar plus freie Vergabe; Strafe ist eine Forderung wie ein Beitrag (Status offen/bezahlt/befreit, zählt bei Bezahlung); eigene Sicht für Spieler ja; vergeben und löschen dürfen Vereinsadmin, Kassenwart und Trainer der Mannschaft (Kassenrecht `cash.write`).

## Datenmodell

- `public.team_penalty_catalog`: `id`, `workspace_id`, `team_id` (`on delete cascade`), `title text check (char_length(title) between 1 and 120)`, `amount_cents integer check (amount_cents > 0 and amount_cents <= 100000000)`, `created_by` (nullable, `on delete set null`), `created_at`, `updated_at`.
- `public.team_penalties`: `id`, `workspace_id`, `team_id` (`on delete cascade`), `catalog_id` (nullable, `on delete set null`), `user_id` (`auth.users`, `on delete cascade`), `title text` (1..120), `amount_cents integer` (> 0, <= 100000000), `status text check (status in ('open','paid','waived')) default 'open'`, `paid_on date`, `note text default '' check (char_length(note) <= 200)`, `created_by` (nullable, `on delete set null`), `created_at`, `updated_at`.
- Index: `team_penalties(team_id, created_at desc)`, `team_penalties(user_id)`, `team_penalty_catalog(team_id)`.
- Katalog löschen setzt bei vergebenen Strafen nur `catalog_id` auf null, Titel und Betrag der Strafe bleiben.

## Rechte

- RLS wie bei den Kassen-Tabellen: lesen/schreiben mit `private.can_manage_team_cash(team_id)` (Admin, Team-Coach, `cash.write`); Spieler lesen ausschließlich ihre eigenen Strafen (`user_id = auth.uid()`) und ändern nichts. Katalog nur für Kassenberechtigte sichtbar.
- Grants: `select, insert, delete` auf `team_penalties` und `team_penalty_catalog` für `authenticated`, Spalten-Updates auf `title`, `amount_cents`, `status`, `paid_on`, `note`, `updated_at` (beide Tabellen), unveränderliche Spalten (`workspace_id`, `team_id`, `user_id`, `created_by`, `created_at`; `catalog_id` nicht änderbar) ohne Update-Recht; kein `anon`.
- RPC `public.my_cash_penalties(p_workspace uuid)` (security invoker auf private) liefert eigene Strafen mit `id, title, team_name, amount_cents, status, paid_on, created_at`.

## Kassenstand, Bericht und Export

- Kassenstand: `stand` bekommt `penaltyPaidCents` (Summe `amount_cents` aller Strafen mit Status `paid`); `balanceCents = paidCents + penaltyPaidCents + incomeCents - expenseCents`. Kassenstand-Zeile in der UI zeigt zusätzlich „Strafen bezahlt“.
- Kassenbericht (Druck und CSV) bekommt einen Abschnitt „Strafen“ (Titel, Spieler, Status, bezahlt am, Betrag) und in der Stand-Zeile den Posten Strafen bezahlt; Druck: Stand im Kopf, Beiträge, Strafen, Ein-/Ausgaben, Abschluss; CSV-Reihenfolge: Kopfzeile, Beiträge, Strafen, Einnahmen, Ausgaben, Beiträge bezahlt, Strafen bezahlt, Stand.
- Kontolöschung: Purge löscht Strafen der Person (`user_id = p_user`, Zähler `team_penalties`) und entkoppelt `created_by` von `team_penalties` und `team_penalty_catalog` (Zähler `team_penalties_creator`, `team_penalty_catalog_creator`); Export bekommt die Schlüssel `team_penalties` (eigene Strafen) und `team_penalty_catalog` (selbst angelegte Katalogeinträge). `docs/datenexport.md` nachziehen.

## API (Worker, alle Routen mit vorhandener Rechteprüfung `teamAccess`)

- `GET /api/cash?teamId=…` liefert zusätzlich `penalties` (aufsteigend neueste zuerst: `{id,title,amountCents,status,paidOn,note,userId,name,catalogId,createdAt}`) und `penaltyCatalog` (`{id,title,amountCents}` alphabetisch).
- `POST /api/cash/penalties` `{teamId, userId, title, amountCents, catalogId?}`: legt Strafe an (Titel/Betrag aus Katalog, wenn `catalogId` gesetzt und kein Titel/Betrag mitkommt; sonst freie Werte). Antwort `{penalty}`.
- `PATCH /api/cash/penalties` `{id, status, paidOn, note}`: ändert Status/Zahldatum/Notiz; `paid` verlangt gültiges `paidOn` (heute, wenn leer), `open` setzt `paidOn` null.
- `DELETE /api/cash/penalties?id=…`: löscht Strafe.
- `POST /api/cash/penalty-catalog` `{teamId, title, amountCents}`; `PATCH /api/cash/penalty-catalog` `{id, title, amountCents}`; `DELETE /api/cash/penalty-catalog?id=…`.
- `GET /api/cash/mine` liefert zusätzlich `penalties` (eigene, Felder wie `my_cash_charges` ohne Saison/Fälligkeit).
- Meldungen wie bei der Kasse: ungültige Eingabe 400 „Ungültige Anfrage.“, fremde Mannschaft 403 „Keine Berechtigung für diese Mannschaft.“, nicht gefunden 404 „Eintrag nicht gefunden.“.

## Oberfläche

- Reiterleiste der Kasse: Beiträge | Strafen | Ein-/Ausgaben | Meine Kasse (Standard Beiträge).
- Strafen-Panel: oben zwei Knöpfe „Strafe vergeben“ (default) und „Strafenkatalog“ (outline), darunter Kennzahlen „Offene Strafen“ in Euro und „Bezahlt“ als x/y wie bei Beiträgen. Liste aller Strafen (neueste zuerst): Spieler, Titel, Betrag, Status-Auswahl (Offen/Bezahlt/Befreit wie bei Beiträgen, bei Bezahlt mit Bezahldatum heute), Notizfeld, „Löschen“. Leerzustand „Noch keine Strafen.“
- „Strafe vergeben“ (Dialog): Katalog-Auswahl (optional, füllt Titel und Betrag), Titel, Betrag, Spieler-Auswahl (Kaderspieler der Mannschaft). „Vergeben“ sendet POST und lädt neu.
- „Strafenkatalog“ (Dialog): Liste der Einträge mit Titel, Betrag, Bearbeiten (Titel/Betrag ändern) und Löschen; Formular „Neuer Eintrag“ mit Titel und Betrag. Leerzustand „Der Strafenkatalog ist leer.“
- Meine Kasse (Reiter und Profil-Karte): eigene Strafen erscheinen in der Liste (Kennzeichnung „Strafe“), Summe „X € offen“ enthält offene Strafen; Schalter „Nur offene anzeigen“ gilt für beide. Profil-Karte heißt weiter „Meine Beiträge“ und listet Beiträge und Strafen.
- Farben und Bausteine wie im Kassen-Umbau; Bedienelemente `min-h-11`, 360 px ohne horizontales Scrollen, keine Emojis, keine neuen Pakete.

## Prüfung

- SQL-Tests `tests/team-penalties.sql` (Spalten, RLS, Grants, Rechte je Rolle, Katalog löschen setzt `catalog_id` null, Kontolöschung kaskadiert, Team löschen kaskadiert) und `tests/team-penalties-account.sql` (Purge/Export).
- Unit-Tests `tests/cash.test.mjs` für Eingabe-Normalisierung, Strafen-Kennzahlen und `cashBalance` mit `penaltyPaidCents`.
- API-Tests `tests/cash-api.test.mjs`: alle neuen Routen, Rechte je Rolle, Fehlerfälle, `GET /api/cash` mit Strafen und Katalog, `/api/cash/mine` mit Strafen.
- UI-Tests `tests/cash-ui.test.mjs`, `tests/cash-profile-ui.test.mjs`, `tests/cash-report-ui.test.mjs`: Reiter, Liste, Vergabe-Dialog, Katalog-Dialog, Meine Kasse, Profil-Karte, Kassenbericht und CSV.
- `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`, Sichtprüfung 360/1280 px nach Deploy.
