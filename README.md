# Taktelio

Virtueller Trainingsassistent für Fußballvereine. React-Oberfläche (Vite, Tailwind CSS, shadcn/ui) mit Anmeldung, Vereinseinrichtung, Mitgliederverwaltung, Profilen mit Sichtbarkeit je Feld, Mannschaften und Terminen mit Rückmeldung, Übungsbibliothek und KI-Trainingsplanung.

Produktziel, vorhandene Funktionen und priorisierte nächste Schritte stehen in [PROJEKT.md](PROJEKT.md).

## Entwicklung

Voraussetzung: Node.js 22.

```sh
npm ci
npm run dev
npm test
npm run build
```

`npm run dev` startet das Vite-Frontend und dieselben serverseitigen `/api/*`-Handler wie das Deployment. Im Browser `http://localhost:5173` verwenden. Die Sitzungscookies bleiben auch lokal `HttpOnly`, `Secure` und `__Host-`-gebunden; Zugriffe über eine unverschlüsselte LAN-IP unterstützen diese Cookies nicht. Der Build schreibt die statischen Dateien nach `dist/client`; `npm run preview` liefert nur die gebauten Dateien aus.

Die Bild-Assets unter `public/images/` wurden mit fal AI erzeugt: das Login-Foto mit Flux, die Illustrationen mit Recraft V3. Mit `FAL_KEY` in `.env.local` lassen sich die Illustrationen über `npm run images:generate` neu erzeugen; Prompts, Stil und Farbpalette stehen in `scripts/generate-images.mjs`. Der Prompt für das Login-Foto ist dort ebenfalls dokumentiert.

Für eine getrennte Testumgebung `.env.example` nach `.env.local` kopieren und `SUPABASE_URL` sowie `SUPABASE_PUBLISHABLE_KEY` gemeinsam auf ein separates Supabase-Projekt setzen. Beide Werte sind ausschließlich serverseitig; ohne diese Angaben bleibt das bestehende Taktelio-Projekt aktiv. KI-Schlüssel sind für Tests, Build und die Anmeldeseite nicht erforderlich. Der lokale API-Adapter befindet sich in `scripts/dev-api.mjs`.

## Scouting-Prototyp (Beobachtungen)

Prototyp des Scouting-Moduls: Spielbeobachtungen mit Datum, Gegner und Freitext. Datenmodell, Schnittstelle, Rechte und Aufbewahrung stehen in [docs/scouting-beobachtungen-spezifikation.md](docs/scouting-beobachtungen-spezifikation.md), die Oberfläche folgt dem UI-Konzept unter `docs/design/scouting/`.

Lokal starten:

1. Migration `supabase/migrations/20261219090000_scouting_observations.sql` in das Supabase-Projekt einspielen, auf das `.env.local` zeigt (Supabase CLI oder SQL-Editor). In Produktion erst nach Freigabe; ohne die Migration antworten die Scouting-Endpunkte mit 503 und dem Hinweis, dass das Modul noch nicht freigeschaltet ist.
2. `.env.local` mit `SUPABASE_URL` und `SUPABASE_PUBLISHABLE_KEY` dieses Projekts füllen (siehe `.env.example`).
3. `npm ci`, dann `npm run dev` und `http://localhost:5173` öffnen.
4. Als Trainer mit `coach`-Zeile für eine Mannschaft oder als `owner`/`admin` anmelden und in der Navigation „Scouting“ öffnen. Andere Rollen sehen die Meldung, dass Scouting Trainern der Mannschaft und der Vereinsadministration vorbehalten ist.
5. Beobachtung erfassen (Datum ist mit heute vorbelegt, Gegner und Freitext sind optional), in der Liste wiederfinden, nach Gegner filtern, im Freitext suchen, öffnen, bearbeiten und löschen. Die Einträge liegen in `public.scouting_observations` und bleiben nach einem Neuladen erhalten.

Automatische Prüfungen: `npm test` enthält `tests/scouting.sql` (PGlite: Spalten, Trigger, Frist, Rechte, Suche, Löschfunktion, Kontolöschung), `tests/scouting.test.mjs` (API mit simuliertem PostgREST), `tests/scouting-ui.test.mjs` (Formular, Liste, Suche, Filter, Detail, Bearbeiten, Löschen) und `tests/purge-scouting.test.mjs`.

Aufräumjob für abgelaufene Beobachtungen: `node scripts/purge-scouting.mjs --verbose` mit `TAKTELIO_SUPABASE_URL` und `TAKTELIO_SERVICE_ROLE_KEY` in der Umgebung. Log und Host-Einrichtung stehen in [docs/runbook-backup-restore.md](docs/runbook-backup-restore.md), Abschnitt 9; Cron-Job und Secret-Datei sind Host-Aktionen und noch nicht eingerichtet.

## Struktur

- `src/App.jsx`: Sitzung, Verein und Navigation.
- `src/components/`: Anmeldung, Profil, Planung, Bibliothek und gespeicherte Einheiten.
- `src/lib/`: gemeinsamer API-Client und Übernahme früherer lokaler Entwürfe.
- `api/index.mjs`: Vercel-Serverfunktion.
- `worker/`: vorhandene Serverlogik für Auth, Datenzugriffe und KI-Limits.
- `shared/training-plan.mjs`: gemeinsamer Datenvertrag für KI-Ausgabe, gespeicherte Pläne und ältere Entwürfe.
- `tests/`: Server- und React-Integrationstests mit simulierten Diensten.

Die Benutzeroberfläche wird vollständig von React gerendert. Gestaltung und Komponenten basieren auf Tailwind CSS und shadcn/ui. Auf dem Handy führt eine feste untere Navigation durch Training, Social Media und Scouting, das Profil erreichst du oben rechts; auf dem Desktop liegt die Navigation in einer linken Sidebar mit dem Profil unten links. Der Server prüft Identität und Vereinsmitgliedschaft; Datenzugriffe unterliegen den Datenbank-Zugriffsregeln. Ein Vereinswechsel oder eine Abmeldung verwirft den zugehörigen Trainingszustand.

Ohne Anmeldung erreichbar sind die öffentlichen Seiten `/hilfe` (FAQ, Export, Kontolöschung, Kontakt) und `/datenschutz` (Entwurf, rechtliche Prüfung ausstehend); `/support` ist ein Alias auf `/hilfe`. Sie werden aus der Fußzeile der Anmeldung, dem Konto-Menü und dem Profil verlinkt. Aufbau, Textquellen und offene Punkte stehen in [docs/support-und-datenschutz.md](docs/support-und-datenschutz.md).

## Übungskatalog

`data/exercises.json` ist die Quelle des gemeinsamen Übungsgrundstocks. Der Server liest den Katalog zur Laufzeit aus der Datenbank; das JSON wird beim Frischaufbau einer leeren Datenbank eingespielt und über den Sync in eine bestehende Datenbank übernommen.

```sh
npm run catalog:validate   # Schema und fachliche Grundregeln
npm run catalog:coverage   # Abdeckung je Altersgruppe, Teilnehmerzahl und Phase
npm run catalog:sync       # Probelauf gegen die Datenbank (nur lesend)
```

Für das Schreiben wird der Service-Role-Key benötigt, nicht der Publishable Key. Der Sync ändert ausschließlich Zeilen des gemeinsamen Katalogs (`workspace_id is null`), niemals Vereinsübungen.

```powershell
$env:SUPABASE_SERVICE_ROLE_KEY = "…"
npm run catalog:sync -- --apply           # neu und geändert schreiben
npm run catalog:sync -- --apply --prune   # zusätzlich entfernte Einträge löschen
```

Neue Übungen übernehmen dieselbe Struktur wie der bestehende Grundstock. `npm test` prüft den Katalog mit; eine ungültige oder doppelte Übung lässt die Prüfung fehlschlagen.

### Kennzeichnung „fachlich geprüft“

Einzelne Übungen lassen sich redaktionell als „fachlich geprüft“ markieren. Die Markierung steht in den Spalten `reviewed`, `reviewed_at` und `reviewed_by` von `public.exercises` (Default: nicht geprüft, der Bestand bleibt ungeprüft) und erscheint in der Bibliothek als Abzeichen an Kachel und Detailansicht. Ungeprüfte Übungen bleiben normal nutzbar.

```sh
npm run exercise:review -- --list                                              # markierte Übungen anzeigen
npm run exercise:review -- --ids sc27-001,sc27-007 --by "Trainerteam"          # Probelauf, schreibt nichts
npm run exercise:review -- --ids sc27-001,sc27-007 --by "Trainerteam" --apply  # markieren
npm run exercise:review -- --file pruef-ids.txt --by "Trainerteam" --apply     # Stapel aus Datei (eine ID pro Zeile, # Kommentar)
npm run exercise:review -- --ids sc27-001,sc27-007 --undo --apply              # Markierung entfernen
```

`--at JJJJ-MM-TT` setzt das Prüfdatum (Standard: heutiger Berliner Kalendertag). Ohne `--apply` bleibt es bei einem Probelauf. Der Service-Role-Key wird wie beim Katalog-Sync über `SUPABASE_SERVICE_ROLE_KEY` gesetzt; unbekannte IDs brechen den Lauf ab, bevor geschrieben wird. Wird der Inhalt einer markierten Übung später geändert, entfernt die Datenbank die Markierung automatisch.

## Deployment

GitHub `main` ist mit Vercel verbunden. `vercel.json` definiert Build, Ausgabeordner und API-Routing. Die bestehende Datenbank wird weiterverwendet.

### Reihenfolge bei Schemaänderungen

Code und Datenbank werden getrennt ausgeliefert. Ein Merge auf `main` startet über Vercel automatisch einen Produktionsstand; die Datenbankmigrationen werden dabei **nicht** angewendet. Die CI prüft nur (`npm test`, `npm run build`) und hat mit `contents: read` keinen Datenbankzugriff.

Daraus folgt eine feste Reihenfolge:

1. Migration schreiben und lokal prüfen (`npm run test:db`, Dry-Run gegen das Zielprojekt).
2. Migration anwenden: `npx supabase db push --remote --dry-run`, danach ohne `--dry-run`.
3. Erst dann den Stand ausrollen (Merge oder Vercel-Deploy).

Wird zuerst der Code ausgeliefert, fehlen Tabellen, Spalten und Policies, bis die Migration nachgezogen ist. Neue Bereiche und jede Seite, die sie lädt, zeigen in dieser Zeit einen Fehler. Umgekehrt ist eine bereits angewendete, rein additive Migration unschädlich.

Migrationen deshalb additiv halten: neue Tabellen, Spalten mit Default und neue Policies. Bestehende Spalten und Daten nicht im selben Schritt ändern, in dem der Code sie nicht mehr erwartet.

Servervariablen werden ausschließlich in den Vercel-Projekteinstellungen gesetzt, siehe `.env.example`. Keine API-Schlüssel in Git eintragen. Die KI bleibt ohne vollständige Serverkonfiguration deaktiviert. E-Mail-Bestätigung und Passwort-Wiederherstellung benötigen passende Auth-Redirects und funktionierenden Mailversand.

Historische Datenbankdateien bleiben unverändert. Für eine leere Supabase-Testdatenbank lässt sich ein vollständiges Schema einschließlich Übungsgrundstock erzeugen; siehe [Datenbankentwicklung](docs/database-development.md). Das Schema verweigert die Ausführung, sobald im öffentlichen Schema Tabellen existieren. Bereits angewandte Migrationen nicht erneut ausführen.

Der Datenexport des eigenen Kontos liegt unter `GET /api/account/export`; Route, Format, Berechtigung und Grenzen stehen in [Datenexport](docs/datenexport.md).

## Prüfungen

`npm run lint` (ESLint) und `npm run typecheck` (tsc mit `checkJs` für `shared`, `worker` und `api`) prüfen Codestil und Typen; beide laufen in der CI. `npm test` prüft unter anderem Anmeldung, Vereinseinrichtung, Vereinswechsel, Abmeldung, idempotente KI-Anfragen und Speichern. Es werden keine kostenpflichtigen Modellaufrufe ausgeführt. Ein vollständig angemeldeter Produktionsablauf ist zusätzlich manuell zu prüfen.

Die SQL-Tests laufen ebenfalls in `npm test` und separat mit `npm run test:db`. Sie erzeugen eine isolierte PostgreSQL-Datenbank im Arbeitsspeicher mit PGlite. Nur die für Policies benötigte Auth-Schnittstelle wird simuliert; Tabellen, Funktionen, Grants und RLS werden tatsächlich durch PostgreSQL ausgeführt. Keine Netzwerkverbindung und keine Produktionszugänge sind dafür nötig. GitHub Actions führt bei Push und Pull Request Installation, Tests und Build unter Node 22 aus.

## Datensicherung

Die Supabase-Datenbank wird wöchentlich sonntags per `pg_dump` außerhalb Supabase gesichert. Ablageort, Zeitplan, Credentials, Fehlerfall und die Restore-Anleitung stehen im [Runbook Backup und Restore](docs/runbook-backup-restore.md). Der letzte Restore-Test ist im [Protokoll vom 18.12.2026](docs/backup-restore-test-2026-12-18.md) dokumentiert.

## Anbindungen

Vercel und Supabase sind als gepinnte devDependencies eingebunden (`npx vercel`, `npx supabase`). Nach einem frischen Checkout einmalig `npx vercel link` und `npx supabase link --project-ref iyhyibjmfzjuypgybnno` ausführen; die Login-Tokens liegen außerhalb des Repositories. `supabase/config.toml` enthält lokale Standardwerte und darf nicht per `supabase config push` gegen die Produktion geschrieben werden.

## Lizenz

Proprietär — alle Rechte vorbehalten. Details siehe [LICENSE](LICENSE).
