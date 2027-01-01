# Mannschaftskasse – Design

Stand: 31.12.2026, ergänzt 01.01.2027 (Kassenwart je Mannschaft, Trainer trägt mit ein), Branch `feature/mannschaftskasse` (ab `origin/main`). Grundlage: Wunsch von Yannik SC (Kassenwart, 29.12.2026, im Chat nur als Überschrift „Thema mannschaftskasse Orga“) und Entscheidungen von Benni vom 31.12.2026. Bestand: Im Code gibt es dazu nichts. Vorhanden sind Rollen (`memberships.role`: `admin`, `trainer`, `player`, `team_members.team_role`: `coach`, `player`), Mailversand mit Vorlagen und Opt-out (`notification_preferences`, `worker/mail.mjs`, `worker/event-reminders.mjs`), Kader-RPC `workspace_roster`, RLS-Muster aus `training_plans`/`tactics`.

## 1. Ziel und Warum

Der Kassenwart einer Mannschaft soll Beiträge einfordern, den Zahlungsstand sehen, Ein- und Ausgaben erfassen, einen Kassenbericht erzeugen und an Offene erinnern können, in derselben App wie Termine und Kader. Kein Online-Bezahlen.

## 2. Marktvergleich

Recherchiert am 31.12.2026 aus der SpielerPlus-Hilfe.

| Anbieter | Was es gibt |
|---|---|
| SpielerPlus Teamkasse | Beiträge (regelmäßig oder einmalig) anlegen und Mitgliedern zuordnen; Status offen, befreit, bezahlt; Übersicht nach Spielern oder Beiträgen; Kassenstand aus Beiträgen, Einnahmen und Ausgaben; Bearbeiten nur solange niemand zugeordnet ist, danach archivieren; negative Beträge (Strafen) seit dem Update nicht mehr möglich; digitales Payment ist als Ausbaurichtung genannt, nicht Teil des beschriebenen Stands |

Quellen:
- https://support.spielerplus.de/hc/de/articles/53557204008465-Wie-funktioniert-der-Bereich-Beitr%C3%A4ge
- https://support.spielerplus.de/hc/de/articles/53556760389649-Wie-setzt-sich-der-Kassenstand-zusammen
- https://support.spielerplus.de/hc/de/articles/53344311972497-Das-neue-Update-unserer-Teamkasse
- https://support.spielerplus.de/hc/de/articles/53557270165265-Wie-bearbeite-l%C3%B6sche-oder-archiviere-ich-Beitr%C3%A4ge

Übernommen:
- Beiträge mit den Status offen, bezahlt, befreit.
- Kassenstand aus bezahlten Beiträgen plus Einnahmen minus Ausgaben.
- Keine negativen Beträge, keine Strafen.
- Übersicht einmal nach Spielern, einmal nach Beiträgen.

Nicht übernommen:
- Online-Zahlung (Benni: nur erfassen).
- Automatische Zuordnung an alle Spieler mit Archivierungssperre nach 14 Tagen; Taktelio ordnet bewusst allen Kaderspielern zu und lässt Korrekturen mit Protokoll zu.
- Beiträge für Funktionäre außerhalb des Kaders.

## 3. Entscheidungen (Benni, 31.12.2026)

- Modul in Taktelio, Bereich Verein/Mannschaft. Heute existiert nichts, das ist ein Neuaufbau mit eigener Migration.
- Kassenwart ist eine Berechtigung je Mannschaft, nicht auf Vereinsebene; wer sie hat, verwaltet die Kasse dieser Mannschaft. Vereinsadmin darf auch. Der Trainer der Mannschaft trägt ebenfalls ein (Beiträge, Zahlungen, Ein-/Ausgaben), er ist nicht auf Lesen beschränkt.
- Beiträge: Betrag je Spieler und Saison, alle Kaderspieler sind Schuldner.
- Ein- und Ausgaben erfassen, Kassenbericht/Export, Erinnerungen an Offene per E-Mail wie bei Termin-Rückmeldungen.
- Keine Online-Zahlung, nur Erfassen und Zahlungsstand.

## 4. Datenmodell (neue Migration)

Muster wie `training_plans`: RLS an, `revoke all on public.<tabelle> from public, anon, authenticated;` direkt nach `enable row level security` und vor den Grants, `created_by` mit `on delete cascade`, in einer Folgemigration `purge_account_data` und `export_user_data` aus der jüngsten Fassung erweitern, neue Tabellen in `scripts/database-schema.mjs` ans Listenende und in den SQL-Test.

- `public.team_fees`: `id`, `workspace_id`, `team_id` (Fremdschlüssel `teams`), `title`, `amount_cents integer check (amount_cents > 0)`, `season text` (z. B. „2026/27“), `due_on date`, `created_by`, `created_at`, `updated_at`.
- `public.team_fee_charges`: `fee_id` (`on delete cascade`), `user_id`, `status text check (status in ('open','paid','waived')) default 'open'`, `paid_on date`, `note text`, `unique (fee_id, user_id)`.
- `public.team_cash_entries`: `id`, `workspace_id`, `team_id`, `kind text check (kind in ('income','expense'))`, `amount_cents integer check (amount_cents > 0)`, `entry_date date`, `description text`, `created_by`, `created_at`.
- Kassenrecht: `public.team_permissions` (Tabelle aus dem Bereich Berechtigungen, Migration `20270101130000_berechtigungen.sql`) mit `permission='cash.write'`, `primary key (team_id, user_id, permission)`. Die Kasse-Berechtigung hängt an der Mannschaft und ist unabhängig von `memberships.role` und `team_members.role`; festlegen und entziehen darf sie der Vereinsadmin, Mitglieder ohne Kaderspieler-Eintrag sind erlaubt.
- Kassenstand je Mannschaft (Query, nicht gespeichert): Summe `amount_cents` aller `paid`-Charges der Mannschaft plus Summe `income` minus Summe `expense`.

## 5. Rechte

- Schreiben (Beiträge, Zahlungen, Ein-/Ausgaben, Erinnerungen): Vereinsadmin des Vereins der Mannschaft, Kassenwart der Mannschaft, Trainer der Mannschaft (`team_members.role='coach'`). Alle nur für Mannschaften ihres Vereins.
- Lesen: dieselben drei Gruppen (Zahlungsstand, damit Trainer und Kassenwart wissen, wer noch offen ist).
- Spieler: nur der eigene Zahlungsstand, keine Liste anderer.
- Kassenwart zuweisen und entziehen: nur Vereinsadmin.
- Server: neue Routen prüfen wie die bestehenden (`ctx.role==='player'` → 403, Mannschaftsbezug über den Vereinsmitgliedseintrag und `team_members`/`team_treasurers`).

## 6. API (Worker-Routen)

- `GET /api/cash?teamId=` – Übersicht: Beiträge mit Zählern, Kassenstand, letzte Einträge.
- `POST /api/cash/fees` – Beitrag anlegen und allen aktuellen Kaderspielern zuordnen (Charges in einer Transaktion/RPC). Body `{teamId, title, amountCents, season, dueOn}`.
- `PATCH /api/cash/fees` – Titel, Betrag, Fälligkeit ändern (nur solange keine Charge bezahlt ist; sonst 409 mit Hinweis, wie SpielerPlus).
- `DELETE /api/cash/fees` – nur ohne bezahlte Charge.
- `PATCH /api/cash/charges` – Body `{feeId, userId, status, paidOn?, note?}` (bezahlt, befreit, zurück auf offen).
- `POST /api/cash/entries`, `PATCH /api/cash/entries`, `DELETE /api/cash/entries` – Ein-/Ausgaben.
- `POST /api/cash/remind` – Body `{teamId, feeId?}`. Schickt an alle Offenen der Mannschaft eine Mail wie `event-reminders` (Vorlage in `worker/mail.mjs`, `mail_log`, Opt-out beachten, Rate begrenzen wie beim Terminversand).
- `PUT /api/teams/treasurer` und `DELETE /api/teams/treasurer` – Body `{teamId, userId}`, nur Vereinsadmin: Kassenwart der Mannschaft festlegen bzw. entfernen.
- `GET /api/cash/report?teamId=&season=` – Kassenbericht als Daten für die Druckansicht und als CSV (Beiträge je Spieler, Zahlungsstatus, Ein-/Ausgaben, Stand).

## 7. Oberfläche

- Der Reiter „Kasse“ sitzt auf der Verein-Seite (`Club.jsx`) und ist für Vereinsadmin, Kassenwart und Trainer der Mannschaft sichtbar und bearbeitbar: oben Kassenstand, darunter Beiträge (nach Beitrag und nach Spieler umschaltbar, Standard „Nach Beitrag“), Ein-/Ausgaben, Knopf „Erinnerung an Offene“.
- Kassenwart einstellen: im Mitglieder-Reiter der Verein-Seite (`Club.jsx`, Bereich Berechtigungen) schaltet der Vereinsadmin je Mannschaft das Recht `cash.write` für ein Mitglied; die Zuordnung liegt in `public.team_permissions`.
- Beitrag anlegen: Titel (z. B. „Jahresbeitrag 2026/27“), Betrag, Fälligkeit, Zuordnung an alle Kaderspieler; einzelne Spieler auf „befreit“.
- Kassenbericht drucken über eine Druckansicht wie die Taktik-Exporte (Browserdruck, keine PDF-Datei über einen Dienst), CSV per Knopfdruck.
- Die Gestaltung liefert das Designer-Profil mit zwei Entwürfen (Ablauf `webapp-projekt`).

## 8. Nicht-Ziele

- Online-Bezahlen, Lastschrift, Zahlungsdienstleister.
- Strafen oder negative Beträge.
- Vereinsschatzmeister-Buchhaltung mit Kontenrahmen, USt, mehreren Kassenkonten.
- Quittungen/Fotos als Belegablage (später möglich), Vereinsbeiträge über die Mannschaft hinaus.
- Automatische Mahnstufen; Erinnerung geht auf Knopfdruck.

## 9. Prüfung

- SQL-Tests: RLS je Berechtigung (Vereinsadmin, Kassenwart der Mannschaft, Trainer der Mannschaft, Spieler, fremde Mannschaft), `team_treasurers`-Pflege nur durch Vereinsadmin, Check-Constraints (Beträge positiv, Status erlaubt), `unique(fee_id, user_id)`, `has_table_privilege` für anon/authenticated (kein TRUNCATE/TRIGGER/REFERENCES), Export und Purge.
- API-Tests: Kassenwart der Mannschaft, Admin, Trainer und Spieler je Mannschaft, Trainer darf schreiben, Beitrag mit Zuordnung an alle Kaderspieler, Statuswechsel, Lösch- und Änderungssperre bei bezahlten Chargen, Erinnerung schreibt `mail_log` und respektiert Opt-out, Kassenwart setzen entfernen nur Admin.
- `npm run test`, `npm run test:db`, `npm run lint`, `npm run typecheck`, `npm run build`, Sichtprüfung 360/1280 px.

## 10. Offene Punkte

Geklärt am 01.01.2027 (Benni): Kassenwart gilt je Mannschaft, nicht auf Vereinsebene; der Trainer der Mannschaft darf ebenfalls eintragen.

Ohne Einwand gilt der Vorschlag (Benni kann anders entscheiden):
- Spieler sehen den eigenen Zahlungsstand, keine Liste anderer.
- Erinnerungsadresse bei Minderjährigen: die im Kader hinterlegte E-Mail-Adresse (Eltern haben kein eigenes Konto). Kein Extraverfahren in v1.
- Exportformat: CSV plus Druckansicht; falls eine bestimmte Buchhaltungsdatei gebraucht wird, erst nach Rückfrage mit dem Verein.

## Nachtrag 01.01.2027: Umstellung auf zentrale Rechte

Der Bereich Berechtigungen (`20270101130000_berechtigungen.sql`, `private.has_team_permission`, `private.can_manage_team_cash`) ist zuerst gemergt und ersetzt `team_treasurers`. Der Kassen-Branch wurde darauf umgestellt:
- Tabellen `team_fees`, `team_fee_charges`, `team_cash_entries`; Kassenrecht ist `cash.write` in `team_permissions`, `team_treasurers` und `private.is_team_treasurer` entfallen.
- Migrationen neu nummeriert: `20270101140000_team_cash.sql` (Tabellen, Policies, Funktionen, Rechte), `20270101141000_team_cash_account.sql` (Purge und Export, drei Schlüssel `team_fees`, `team_cash_entries`, `team_fee_charges`, Zähler `team_fee_charges`, `team_fees_creator`, `team_cash_entries_creator`), `20270101142000_cash_roster_treasurer.sql` (Roster für `cash.write`), `20270101143000_cash_team_visibility.sql` (`team_read`/`team_member_read` für `cash.write`).
- Worker prüft über `loadAccess` und `can(access,'cash.write',teamId)`; die Teams-Aktionen `addTreasurer`/`removeTreasurer` und die Kassenwart-Auswahl in `Teams.jsx` sind entfallen, weil der Mitglieder-Reiter in `Club.jsx` das Recht bereits setzt.
