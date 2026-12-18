# Restore-Test Taktelio-Datenbank

Datum: 2026-12-18 (UTC)
Zweck: Nachweis, dass der wöchentliche pg_dump des Supabase-Projekts Taktelio wiederherstellbar ist.
Durchgeführt von: Hermes (Kanban-Task t_6d570c96)

## Ergebnis

Der Dump lässt sich in eine leere Postgres-17-Instanz einspielen. Alle geprüften Tabellen haben im Restore exakt die Zeilenzahlen der Produktion, Stichprobeninhalte sind identisch. `pg_restore` endet mit Exit-Code 1, weil drei Objekte aus der Supabase-Umgebung fehlen (`supabase_vault`-Extension und `vault.secrets`). Diese Fehler betreffen keine Anwendungsdaten. Zusätzlich schlagen ohne vorher angelegte Supabase-Rollen alle 35 RLS-Policies fehl; mit den Rollen `anon`, `authenticated`, `service_role` werden alle Policies angelegt.

## Getesteter Dump

| Merkmal | Wert |
|---|---|
| Datei | `taktelio-backup-2026-W51.dump` |
| Ablageort | `/opt/data/backups/taktelio-db/` (externer Ablageort außerhalb Supabase) |
| Größe | 478405 Bytes |
| SHA-256 | `9f86162a9240b3e0e774205a8768293d0e847a62ffe605eaaba3ddd3d6baf6e1` (Prüfdatei `.sha256` stimmt) |
| Erstellt | 2026-12-18 21:30:21 UTC durch `scripts/backup-db.sh` |
| Format | pg_dump Custom-Format, gzip, 611 TOC-Einträge (laut `pg_restore --list`) |
| pg_dump | PostgreSQL 17.12 (Debian 17.12-0+deb13u1) |
| Quelle | Supabase-Projekt Taktelio (`iyhyibjmfzjuypgybnno`), Postgres 17.12.0.002 |

Hinweis: Ein zweiter Lauf des Backup-Skripts um 21:28:30 UTC (`sha256 ed5fa240...`) wurde ebenfalls geprüft und lieferte dieselben Zeilenzahlen und Prüfsummen. Zwei Dumps derselben Woche sind nicht byte-identisch, weil sich Auth-Tabellen (Sessions, Refresh-Tokens) laufend ändern.

## Testumgebung

- Kein Docker-Daemon im Hermes-Container verfügbar. Stattdessen liefen die Postgres-17.12-Binaries aus den Debian-trixie-Paketen `postgresql-17`, `postgresql-client-17`, `libicu76`, `libpq5`, entpackt nach `/opt/data/cache/scratch/pgdeb/pgroot`.
- Eine Wegwerf-Cluster-Instanz, nur Unix-Socket, Port 55433, kein TCP-Listener:
  - `initdb -D $PGDATA -U hermes --auth=trust --encoding=UTF8 --locale=C`
  - `pg_ctl -D $PGDATA -o "-p 55433 -k $PGSOCK -c listen_addresses=''" start`
- Major und Minor entsprechen der Quelle (17.12).

## Ablauf

Dump vom Ablageort in ein Arbeitsverzeichnis kopiert und Prüfsumme geprüft:

```sh
cp /opt/data/backups/taktelio-db/taktelio-backup-2026-W51.dump* ./latest/
cd latest && sha256sum -c taktelio-backup-2026-W51.dump.sha256
# taktelio-backup-2026-W51.dump: OK
```

Ziel-Datenbank angelegt, Supabase-Rollen vorab angelegt (Cluster-weit, NOLOGIN):

```sh
psql -d postgres -c "create database taktelio_restore_latest;"
psql -d taktelio_restore_latest -c "create role anon nologin; create role authenticated nologin; create role service_role nologin;"
```

Restore, gemessen mit `date +%s%N`:

```sh
pg_restore --no-owner --no-privileges -d taktelio_restore_latest taktelio-backup-2026-W51.dump
# exit 1, Dauer 3.54 s, stderr: 3 Fehler (supabase_vault), 1 Warnung "errors ignored on restore: 3"
```

Produktionswerte wurden direkt vor dem Restore über die Supabase-Management-API gelesen (nur `select count(*)`), Stand 2026-12-18T21:32:05Z.

## Zeilenzahlen

| Tabelle | Inhalt | Produktion | Restore | OK |
|---|---|---:|---:|---|
| `public.workspaces` | Vereine | 6 | 6 | ja |
| `public.memberships` | Mitgliedschaften | 8 | 8 | ja |
| `public.training_plans` | Trainingspläne | 1 | 1 | ja |
| `public.teams` | Mannschaften | 2 | 2 | ja |
| `public.team_members` | Mannschaftsmitglieder | 2 | 2 | ja |
| `public.events` | Termine | 2 | 2 | ja |
| `public.event_responses` | Terminrückmeldungen | 1 | 1 | ja |
| `public.exercises` | Übungen (300 Katalog + 2 Vereinsübungen) | 302 | 302 | ja |
| `public.club_invitations` | Einladungen | 5 | 5 | ja |
| `public.workspace_entitlements` | Vereins-Kontingente | 6 | 6 | ja |
| `public.image_versions` | Bildversionen | 2 | 2 | ja |
| `private.ai_requests` | KI-Anfragen | 9 | 9 | ja |
| `private.ai_budget_periods` | KI-Budgetperioden | 1 | 1 | ja |
| `private.ai_gate_config` | KI-Gate-Konfiguration | 1 | 1 | ja |
| `auth.users` | Auth-Benutzer | 8 | 8 | ja |
| `auth.identities` | Auth-Identitäten | 8 | 8 | ja |
| `auth.sessions` | Auth-Sessions | 7 | 7 | ja |
| `auth.refresh_tokens` | Auth-Refresh-Tokens | 96 | 96 | ja |
| `auth.mfa_amr_claims` | MFA-Claims | 7 | 7 | ja |

Abweichungen: 0.

Objekte in `public` und `private` (Produktion und Restore gleich): Tabellen 11 + 3, Funktionen 14 + 22, Indexe 27 + 7, Trigger 2, Policies public 31.

## Stichproben Inhalt

Produktion und Restore liefern dieselben Werte:

| Prüfung | Wert (beide Seiten) |
|---|---|
| Übungs-Katalog: `md5(string_agg(id \|\| '\|' \|\| title))` | `8cd34d2f09de7b8be1f19c6690325b32` |
| Übungsbeispiel | `sc27-001 / Ballreise mit Richtungswechsel / topic=Dribbling` |
| Trainingsplan-Payload `md5(payload::text)` | `56acd173360eaa6e994ea4d25acea1fc` |
| Planfelder | `mode=hybrid source=ai plan_keys=blocks,summary,title` |
| Termine | `training Testspiel 2026-11-16 17:00 ; training Training 2027-01-12 18:15` |
| Mitgliedschaften nach Rolle | `owner=6, trainer=2` |
| Vereine nach Tarif | `starter=6` |

## Fehler und Ursachen

Erster Lauf ohne vorab angelegte Rollen (`pg_restore --no-owner --no-privileges -d taktelio_restore`), Dauer 2.89 s, Exit 1, 38 Fehler:

| Anzahl | Meldung | Ursache | Wirkung |
|---:|---|---|---|
| 35 | `role "authenticated" does not exist` | RLS-Policies im Dump verwenden `TO authenticated`. Die Rolle legt nur Supabase an, nicht eine leere Postgres-Instanz. | Alle 31 Policies in `public` und 4 in `storage` fehlen im Restore. Daten vollständig. |
| 1 | `extension "supabase_vault" is not available` | Supabase-eigene Extension, im Vanilla-Postgres nicht vorhanden. | Nur das Vault-Objekt fehlt. |
| 1 | `extension "supabase_vault" does not exist` | Folgefehler: Kommentar auf der Extension. | kosmetisch |
| 1 | `relation "vault.secrets" does not exist` | Folgefehler: `TABLE DATA vault.secrets` aus dem Dump. | Vault-Inhalt fehlt, Anwendungsdaten unberührt. |

Warnung `"wal_level" is insufficient to publish logical changes` (nur mit `-v` sichtbar): betrifft die Supabase-Replikationspublikation, für den Restore ohne Bedeutung.

Mit vorab angelegten Rollen (`anon`, `authenticated`, `service_role`): Exit 1, nur noch 3 Fehler, alle zu `supabase_vault`/`vault.secrets`. Policies: 31 public + 4 storage, identisch zur Produktion. Dauer 3.1 bis 3.5 s (ein Lauf mit `-v` brauchte 11.2 s).

## Sauberer Lauf ohne Fehler (verifiziert)

Mit zwei zusätzlichen Ausschlüssen im Dump-Kommando verschwinden die letzten drei Fehler:

```sh
pg_dump "$DSN" --no-owner --no-privileges --format=custom --compress=9 \
  --exclude-extension=supabase_vault --exclude-table-data=vault.secrets \
  --file=...
```

Getestet mit einem manuellen Dump unter diesen Flags: `pg_restore` Exit 0, leeres stderr, Dauer 2.90 s, Zeilenzahlen und Prüfsummen identisch, 31 Policies in `public`. Voraussetzung bleiben die drei vorab angelegten Rollen. Das Backup-Skript `scripts/backup-db.sh` enthält diese Flags zum Zeitpunkt dieses Tests noch nicht; Empfehlung ist als Kommentar am Skript-Task t_c6846e8b hinterlegt.

## Aufräumen

Wegwerf-Cluster gestoppt, Datenverzeichnis, Socket-Verzeichnis, entpackte Binaries und Testkopien gelöscht. Kontrolle: kein `postgres`-Prozess mehr, `$PGDATA` und `$PGSOCK` nicht mehr vorhanden, `/opt/data/cache/scratch/pgdeb` entfernt. Der Dump am Ablageort bleibt unverändert.

## Einordnung

- Der Dump ist wiederherstellbar; Datenverlust wäre im Ernstfall nicht zu erwarten.
- `pg_restore` liefert gegen Vanilla-Postgres kein Exit 0. Wer einen automatisierten Restore-Test baut, darf Exit-Code 1 nicht als Totalausfall werten, sondern muss auf die drei bekannten `supabase_vault`-Meldungen filtern oder die Ausschluss-Flags im Dump setzen.
- Der Dump enthält Supabase-interne Schemata (`auth`, `storage`, `vault`, `realtime`, `graphql`), also auch Auth-Hashes, Refresh-Tokens und Vault-Chiffrat. Der Ablageort muss entsprechend geschützt bleiben.
