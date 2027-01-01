# Datenbankentwicklung und technische Prüfung

## Lokale Sicherheitsprüfungen

```sh
npm ci
npm run test:db
```

Die Tests erstellen für jeden SQL-Test eine neue PGlite-Datenbank im Arbeitsspeicher und schließen sie anschließend. Sie verwenden das echte Anwendungsschema, die PostgreSQL-Zugriffsrechte und RLS-Policies. Die Rollen `anon` und `authenticated` besitzen kein `BYPASSRLS`. Ein kleiner Testadapter stellt `auth.users` und `auth.uid()` bereit; er simuliert weder JWT-Signaturprüfung noch Mailversand oder PostgREST. PGlite ist ausschließlich eine Entwicklungsabhängigkeit.

Geprüft werden:

- Aufbau aus leerem Anwendungsschema einschließlich 300 Katalogübungen und RLS auf allen Anwendungstabellen.
- Einmaliger Bootstrap; bestehende Tabellen verhindern eine erneute Installation.
- Vereinserstellung, Umbenennung, Mitgliedseinladung, Empfängerbindung, Wiederholung und Widerruf.
- KI-Gate-Secret, Kontingente, Budget, Wiederholungen, laufende Anfragen, Abrechnung und Monatswechsel.
- Trennung zwischen zwei Vereinen, Verhinderung gefälschter Eigentümerschaft und Schreibschutz des globalen Katalogs.
- Persönliche Pläne bleiben auch gegenüber anderen Mitgliedern desselben Vereins privat; eigene Vereinsübungen sind innerhalb des Vereins sichtbar.
- Ein Plan darf nur vom Eigentümer aktualisiert werden; Vereinsfremde und anonyme Rollen können weder lesen noch ändern. Die Spaltenrechte erlauben nur `payload` und `updated_at`.
- Anonyme Rollen dürfen keine Pläne oder Mitgliedschaften auslesen.

Mehrere parallele Datenbankverbindungen werden mit PGlite nicht geprüft. Sperrverhalten unter Last sowie die tatsächlich aktivierten Policies der gehosteten Datenbank brauchen eine separate Integrationstestumgebung.

## Migration auf die Produktionsdatenbank anwenden

Code und Schema werden getrennt ausgeliefert. Vercel veröffentlicht bei einem Merge auf `main` den Code; die Migration bleibt ein eigener Schritt. Die CI prüft nur Tests und Build und hat keinen Datenbankschlüssel.

Deshalb zuerst die Migration, dann der Rollout:

```sh
npx supabase db push --remote --dry-run   # zeigt an, welche Migrationen ausstehen
npx supabase db push --remote             # wendet sie an
```

Ein Dry-Run allein garantiert nichts über den Inhalt der Produktionsdatenbank. Prüfungen, die auf vorhandene Objekte zugreifen, gehören vorher ins Dashboard. Betrifft eine Migration eine bestehende Constraint, ihren Namen dort bestätigen:

```sql
select conname from pg_constraint
where conrelid = 'public.memberships'::regclass and contype = 'c';
```

Läuft eine Migration in einer Transaktion in einen Fehler, wird sie vollständig zurückgerollt; die Datenbank bleibt auf dem vorherigen Stand. Ein fehlgeschlagener Push ist deshalb ein sichtbarer Abbruch und kein halber Zustand.

Migrationen additiv halten: neue Tabellen, neue Spalten mit Default, neue Policies. So bleibt ein bereits angewendetes Schema für den noch laufenden alten Code unschädlich.

## Leere Supabase-Testdatenbank aufbauen

Ein separates, frisches Supabase-Projekt verwenden. Das bestehende Produktionsprojekt ist dafür ungeeignet.

```sh
node scripts/database-schema.mjs > fresh-install.sql
```

Alternativ gibt `npm run --silent db:schema` denselben SQL-Text aus. Die erzeugte Datei kann im SQL-Editor der **leeren Testdatenbank** ausgeführt werden. Sie enthält eine Transaktion, prüft das Vorhandensein von Supabase Auth und bricht ab, wenn `public` bereits Tabellen enthält. Das Skript führt selbst keine Datenbankanfrage aus.

Der Generator setzt die vorhandenen Dateien aus `db/` und die anwendbaren Migrationen in ihrer notwendigen Reihenfolge zusammen. Nur das Kopieren aus dem alten Prototyp-Katalog wird durch `data/exercises.json` ersetzt. Die Migration zum Löschen ehemaliger Prototyp-Tabellen entfällt, da diese in einer frischen Datenbank nicht angelegt werden. Ein Test verlangt, dass jede weitere Migration ausdrücklich im Generator berücksichtigt wird. Die historische Migrationsfolge wird nicht umgeschrieben.

## Übungskatalog in eine bestehende Datenbank übernehmen

Der Frischaufbau ist der einzige Weg, der den Katalog mitsät. Für eine bereits laufende Datenbank dient `scripts/catalog-sync.mjs`. Das Skript liest `data/exercises.json`, vergleicht mit den gemeinsamen Zeilen (`workspace_id is null`) und schreibt nur Unterschiede. Ohne `--apply` bleibt es bei einem Probelauf. `--prune` entfernt gemeinsame Zeilen, die nicht mehr im JSON stehen; Vereinsübungen sind von allen Aktionen ausgeschlossen.

```sh
node scripts/catalog-sync.mjs
node scripts/catalog-sync.mjs --apply
```

Der Service-Role-Key wird ausschließlich über die Umgebung gesetzt und nicht im Repository abgelegt. Die Skripte `catalog:validate` und `catalog:coverage` brauchen keinen Datenbankzugang.

Das ist ein Schema-Bootstrap, kein Import produktiver Benutzer, Daten oder Migrationshistorie. Er setzt keine Supabase-Migrationshistorie. Vor späterem Einsatz von CLI-Migrationsbefehlen auf dieser Testdatenbank muss deren Historie separat mit dem Bootstrap abgeglichen werden. Keine Änderungen an der Historie einer bestehenden Produktionsdatenbank aus dieser Anleitung ableiten.

## Übungsobjekt ohne Prüf-Kennzeichnung

Die Migration `20261218223000_exercise_review.sql` führte die Spalten `reviewed`, `reviewed_at` und `reviewed_by` samt Trigger ein. Die Kennzeichnung „fachlich geprüft“ ist wieder entfernt: `20261227130000_exercise_review_removal.sql` löscht Trigger, Funktion, Constraint und Spalten und ersetzt die Insert- und Update-Policy für eigene Übungen, die vorher `payload->>'status'='unreviewed'` verlangten. `status`, `origin` und `notes` sind nicht mehr Teil des Übungsobjekts; der Datenexport liest die Prüfspalten nicht mehr.

> `supabase/config.toml` enthält lokale Standardwerte. `supabase config push` würde diese gegen das verlinkte Projekt schreiben und dabei unter anderem E-Mail-Bestätigung, OTP-Länge, MFA und Redirect-Allowlist der Produktion überschreiben. Nicht gegen das Produktionsprojekt ausführen; Live-Einstellungen ausschließlich im Dashboard oder gezielt über die Management-API ändern.

Die neun vor der CLI-Einführung manuell angewendeten Migrationen wurden aus `supabase_migrations.schema_migrations` rekonstruiert und mit `-- taktelio:pre-cli` markiert. Der Test zur Fresh-Install-Zusammenstellung überspringt markierte Dateien, weil `db/*.sql` diese Änderungen abbildet; neue Migrationen dürfen die Markierung nicht tragen. Zwei markierte Dateien sind absichtliche No-Op-Duplikate älterer Versionen. `supabase db push --dry-run` meldet damit „Remote database is up to date".

Das KI-Gate erhält absichtlich kein Secret. Ohne eigenen Serverzugang, passend eingerichteten Gate-Secret-Hash und freigegebenes Budget bleibt KI deaktiviert. Auth-Redirects, SMTP, Mailvorlagen und Data-API-Konfiguration sind Projekteinstellungen und werden durch diesen Bootstrap nicht eingerichtet. Ihre Anleitung steht in [Domain und Auth-Mails](domain-and-email-setup.md).

## Lokale Oberfläche mit Testprojekt

1. `.env.example` nach `.env.local` kopieren.
2. `SUPABASE_URL` und `SUPABASE_PUBLISHABLE_KEY` gemeinsam vom separaten Testprojekt übernehmen.
3. Die lokale Adresse in der Redirect-Allowlist dieses Testprojekts erlauben.
4. `npm run dev` starten und `http://localhost:5173` öffnen.

Server und Client laufen dabei unter derselben lokalen Adresse. Die Umgebungsvariablen werden beim Serverstart gelesen; nach Änderungen neu starten. Keine Secret- oder Service-Role-Keys als Publishable Key verwenden. Die lokale API verändert keine Authentifizierungs- oder Autorisierungsregeln.

## Testverein für die Rechteprüfung

`npm run testclub:seed` legt in der Produktionsdatenbank den Verein „Rollen-Test“ mit neun Testkonten (`testclub-*@example.com`) und Grunddaten an: zwei Mannschaften, je ein kommender Termin mit Zusagen/Absagen, ein Kassenbeitrag mit bezahltem und offenem Posten, eine Ausgabe. Rollen: Inhaber, Admin, Team-Trainer A-Jugend, Team-Trainer B-Jugend, Vereins-Trainer ohne Mannschaft, Spieler A-Jugend, Spieler A-Jugend mit Kassenwart-Recht (`cash.write`), Spieler B-Jugend und ein Konto ohne Verein für Einladung/Onboarding. Alle Testkonten teilen ein Passwort, das beim Lauf verdeckt abgefragt oder über `TESTCLUB_PASSWORD` gesetzt wird; es wird nicht gespeichert und nie ausgegeben. Ein erneuter Lauf setzt den Verein neu auf (alte Zeilen werden gelöscht). `npm run testclub:delete` entfernt den Verein und die Testkonten wieder. Beides braucht `SUPABASE_ACCESS_TOKEN` für das Projekt „Taktelio“ (wie `apply-migrations.mjs`); der Service-Role-Key wird über die Management-API geholt. Die Testkonten liegen in `scripts/seed-testclub.mjs` (`TEST_ACCOUNTS`).

## KI-Limits

Die Limits liegen in der Datenbank, nicht im Anwendungscode. Änderungen erfolgen ausschließlich per Migration.

| Tabelle/Feld | Zweck | Pilotwert |
|---|---|---|
| `private.ai_budget_periods.limit_microusd` (`pilot`) | Gesamtbudget aller KI-Anfragen | 5.000.000 µUSD = 5,00 USD, **kein Monatsreset** |
| `public.workspace_entitlements.monthly_generations` | Kontingent pro Verein und Monat | 30 |
| `private.ai_requests.reserved_microusd` | Reservierung pro Anfrage | 100.000 µUSD = 0,10 USD |
| `private.ai_gate_config.secret_hash` | SHA-256 des `AI_LIMIT_SECRET` | muss zum Vercel-Secret passen |

Zusätzlich begrenzt die Funktion `private.ai_gate` auf drei Starts pro Nutzer und Minute sowie eine gleichzeitig laufende Anfrage pro Nutzer. Das Budget ist ein Lebenszeitbetrag: Ist es ausgeschöpft, bleibt KI deaktiviert, bis die Migration den Wert erhöht. `AI_LIMIT_SECRET` in Vercel und der Hash in `private.ai_gate_config` müssen zusammenpassen; ein neuer Secret-Wert ohne Hash-Update deaktiviert KI.
