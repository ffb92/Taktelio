# Runbook: Backup und Restore der Taktelio-Datenbank

Stand: 2026-12-18

Dieses Runbook beschreibt, wie der wöchentliche Datenbank-Dump der Taktelio-Datenbank geprüft, manuell ausgelöst und wieder eingespielt wird. Es richtet sich an eine Person, die das Repository und den Hermes-Server nicht kennt.

## 1. Zweck und Umfang

Das Supabase-Projekt Taktelio (`iyhyibjmfzjuypgybnno`, Postgres 17.12) läuft im Free-Tarif. Supabase Free enthält keine täglichen Backups und keine Wiederherstellung zu einem Zeitpunkt. Alle Vereinsdaten, Trainingspläne, Übungen und Auth-Konten hängen an diesem einen Projekt.

Deshalb zieht ein Skript jeden Sonntag einen vollständigen logischen Dump mit `pg_dump` (`--no-owner --no-privileges --format=custom --compress=9`) und legt ihn außerhalb von Supabase auf dem Hermes-Server ab. Der Dump enthält alle Schemata des Projekts, also auch `auth`, `storage` und `private`, und damit Auth-Hashes, Refresh-Tokens und Vault-Chiffrat. Der Ablageort muss entsprechend geschützt bleiben.

Derzeit liegt der Dump auf demselben Server wie Hermes. Es gibt noch kein Offsite-Ziel. Im Fehlerfall eines Servers sind damit Backup und Produktivsystem zusammen verloren.

Kennzahlen:

| Merkmal | Wert |
|---|---|
| Datenbank | Supabase-Projekt Taktelio, `iyhyibjmfzjuypgybnno`, Postgres 17.12.0.002 |
| Werkzeug | `pg_dump` / `pg_restore` 17.12 (Debian 17.12-0+deb13u1) |
| Rhythmus | wöchentlich, sonntags 03:00 Europe/Berlin |
| Aufbewahrung | 8 Wochen |
| geschätzte Datenmenge | rund 13 MB Datenbank, Dump etwa 480 KB |

## 2. Ablageort und Dateien

Ablageverzeichnis auf dem Hermes-Server (persistentes Volume `/opt/data`):

```
/opt/data/backups/taktelio-db/
```

Namensschema:

```
taktelio-backup-<ISO-Woche>.dump
taktelio-backup-<ISO-Woche>.dump.sha256
```

Die Woche kommt aus `date +%G-W%V`, Beispiel: `taktelio-backup-2026-W51.dump`. Ein zweiter Lauf in derselben Woche überschreibt den Dump der Woche. Ein Dump derselben Woche ist nicht byte-identisch mit einem früheren Lauf, weil sich Auth-Sessions und Refresh-Tokens laufend ändern.

Die Datei ist im PostgreSQL-Custom-Format mit gzip gespeichert und enthält rund 600 TOC-Einträge. Die `.sha256`-Datei enthält die Prüfsumme und den Dateinamen.

Rotation: Nach einem erfolgreichen Lauf bleiben die letzten 8 wöchentlichen Dumps stehen, ältere werden samt Prüfsumme gelöscht. Das Löschen steht als `ROTATE geloescht <datei>` im Log.

Offsite: Das Skript kann zusätzlich per `rclone` an ein Remote kopieren (`TAKTELIO_BACKUP_REMOTE` in der Secret-Datei). Es ist derzeit kein Remote konfiguriert und `rclone` nicht installiert.

Zugriff: `/opt/data` gehört dem Benutzer `hermes` und hat Rechte `700`. Der Ablageordner darunter ist damit nur für `hermes` und `root` erreichbar.

## 3. Zeitplan, Log und manueller Lauf

Der Lauf wird von einem Hermes-Cron-Job ausgelöst:

| Merkmal | Wert |
|---|---|
| Job-ID | `cdbdf510fc9a` |
| Name | Taktelio DB-Backup wöchentlich (pg_dump) |
| Schedule | `0 3 * * 0` (Sonntag 03:00, Zeitzone Europe/Berlin) |
| Modus | no_agent, Skriptausgabe geht direkt an den Local-Chat |
| Wrapper | `/opt/data/scripts/taktelio-db-backup.sh` |
| eigentliches Skript | `/opt/data/workspace/Taktelio/scripts/backup-db.sh` (Repo, Commit `d203d50` auf `main`) |
| Log | `/opt/data/logs/taktelio-db-backup.log` |

Der Wrapper `taktelio-db-backup.sh` ruft nur `scripts/backup-db.sh` im Taktelio-Repository auf. Bei Erfolg ist der Lauf still, es kommt keine Nachricht. Bei einem Fehler gibt das Skript eine Meldung auf stderr aus und endet mit Exit-Code ungleich 0; der Hermes-Cron-Job meldet das dann an den Local-Chat.

Logformat: eine Zeile pro Ereignis, Zeitstempel in UTC. Erwartete Zeilen für einen erfolgreichen Lauf (Prüfsumme hier gekürzt):

```
2026-12-18T21:30:18Z START taktelio-backup-2026-W51.dump target=local:/opt/data/backups/taktelio-db
2026-12-18T21:30:21Z OK taktelio-backup-2026-W51.dump size=478405 toc=611 sha256=9f86... duration=3s kept=1 deleted=0
```

`START` beginnt den Lauf, `OK` schließt ihn ab und nennt Größe, TOC-Einträge, SHA-256, Dauer und Anzahl behaltener und gelöschter Dumps. Fehler stehen als `ERROR <datei> <meldung>` im Log.

Manueller Lauf (gleiche Umgebung, gleiche Secret-Datei):

```sh
/opt/data/scripts/taktelio-db-backup.sh --verbose
```

Mit `--verbose` gibt das Skript am Ende zusätzlich eine OK-Zeile mit Pfad, Größe, TOC-Zahl, Prüfsumme und Dauer auf stdout aus. Am Logfile ändert das nichts.

Cron-Job sofort über den Scheduler auslösen:

```sh
hermes cron run cdbdf510fc9a
```

Danach prüfen:

```sh
tail -n 5 /opt/data/logs/taktelio-db-backup.log
ls -la /opt/data/backups/taktelio-db/
cd /opt/data/backups/taktelio-db && sha256sum -c taktelio-backup-2026-W51.dump.sha256
```

Das Skript prüft nach dem Dump selbst: Datei größer 1 KB, `pg_restore --list` liest mindestens 20 Einträge, Größe und Prüfsumme am Zielort stimmen. Ein abgebrochener Lauf hinterlässt keine Datei in `/opt/data/backups/taktelio-db/`.

## 4. Credentials

Die Verbindungsdaten liegen ausschließlich in:

```
/opt/data/secrets/taktelio-backup.env
```

Die Datei hat Rechte `600` und gehört dem Hermes-Benutzer. Sie enthält `TAKTELIO_BACKUP_DSN` für die Datenbankrolle `backup_dump`. Die Rolle hat LOGIN, `BYPASSRLS` und `pg_read_all_data`, ist kein Superuser und darf nur lesen. Die Verbindung läuft über den Supavisor-Session-Pooler `aws-1-eu-central-1.pooler.supabase.com:5432`, weil der direkte Supabase-Host nur IPv6 spricht und der Server kein IPv6 hat.

Secrets gehören weder ins Repository noch ins Log noch in dieses Dokument. Die Backup-Skripte lesen die Datei, geben die DSN nicht aus und ersetzen Passwörter in Fehlermeldungen durch `<dsn>` beziehungsweise `<password=<redacted>>`.

Wer ein Restore durchführt, braucht keinen Zugriff auf die Produktions-DSN. Er braucht nur die Dump-Datei und eine lokale Postgres-17.12-Instanz.

Die Postgres-Binaries 17.12 liegen ohne Root-Installation unter:

```
/opt/data/opt/pg17/usr/lib/postgresql/17/bin
```

Dazu gehören `pg_dump`, `pg_restore`, `psql`, `initdb` und `pg_ctl`. Die Bibliotheken liegen unter `/opt/data/opt/pg17/usr/lib/x86_64-linux-gnu` und müssen im `LD_LIBRARY_PATH` stehen.

## 5. Restore-Anleitung

Ziel: Dump in eine leere Wegwerf-Instanz mit Postgres 17.12 einspielen und die Daten prüfen. Die Produktionsdatenbank bleibt unberührt.

Major- und Minor-Version der Ziel-Instanz müssen zur Quelle passen (PostgreSQL 17.12). Ein `pg_restore` 17 kann Dumps von 17 lesen, aber eine 16er-Instanz kann Objekte aus 17 nicht immer anlegen.

### 5.1 Dump holen und Prüfsumme prüfen

```sh
mkdir -p /tmp/taktelio-restore
cd /tmp/taktelio-restore
cp /opt/data/backups/taktelio-db/taktelio-backup-2026-W51.dump .
cp /opt/data/backups/taktelio-db/taktelio-backup-2026-W51.dump.sha256 .
sha256sum -c taktelio-backup-2026-W51.dump.sha256
```

Erwartete Ausgabe: `taktelio-backup-2026-W51.dump: OK`. Schlägt die Prüfung fehl, ist die Datei beschädigt oder unvollständig. Dann einen anderen Wochendump nehmen und den Fehler prüfen. Nicht weiterarbeiten.

### 5.2 Wegwerf-Datenbank starten

Im Hermes-Container gibt es keinen Docker-Daemon. Der Restore-Test vom 18.12.2026 lief deshalb mit lokal entpackten Debian-Paketen und einem Cluster nur über Unix-Socket. Dieser Weg ist unten vollständig beschrieben und getestet.

Auf einem Rechner mit Docker geht es alternativ einfacher:

```sh
docker run --rm -d --name taktelio-restore -e POSTGRES_PASSWORD=restore -p 55433:5432 postgres:17
```

Die Docker-Variante wurde im Test nicht ausgeführt, weil im Hermes-Container kein Docker läuft. Wer sie nutzt, muss die Rolle `anon`, `authenticated`, `service_role` ebenfalls vor dem Restore anlegen und `pg_restore` in Version 17 verwenden.

Getesteter Weg im Hermes-Container (ohne Docker, ohne Root):

```sh
# Postgres 17.12 einmalig entpacken, falls /opt/data/cache/scratch/pgdeb nicht mehr existiert
mkdir -p /opt/data/cache/scratch/pgdeb/pkgs /opt/data/cache/scratch/pgdeb/pgroot
cd /opt/data/cache/scratch/pgdeb/pkgs
apt-get download postgresql-17 postgresql-client-17 libicu76 libpq5
for f in *.deb; do dpkg-deb -x "$f" /opt/data/cache/scratch/pgdeb/pgroot; done
```

Dann die Binaries in den PATH legen und eine Wegwerf-Instanz starten:

```sh
export PGROOT=/opt/data/cache/scratch/pgdeb/pgroot
export PATH="$PGROOT/usr/lib/postgresql/17/bin:$PATH"
export LD_LIBRARY_PATH="$PGROOT/usr/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
export PGDATA=/tmp/taktelio-restore-pgdata
export PGSOCK=/tmp/taktelio-restore-sock

mkdir -p "$PGSOCK"
initdb -D "$PGDATA" -U hermes --auth=trust --encoding=UTF8 --locale=C
pg_ctl -D "$PGDATA" -o "-p 55433 -k $PGSOCK -c listen_addresses=''" -l "$PGSOCK/pg.log" start
```

Die Instanz lauscht nur auf dem Unix-Socket in `/tmp/taktelio-restore-sock` auf Port 55433, nicht auf TCP. Das ist für Wegwerf-Daten Sinn der Sache. Alle folgenden `psql`- und `pg_restore`-Aufrufe nutzen `-h "$PGSOCK" -p 55433 -U hermes`.

### 5.3 Datenbank und Supabase-Rollen anlegen

Die Supabase-Rollen `anon`, `authenticated` und `service_role` legt Supabase selbst an, eine leere Postgres-Instanz nicht. Der Dump enthält 35 RLS-Policies, die `TO authenticated` verwenden, dazu Policies für `anon` und `service_role`. Ohne diese Rollen schlagen die Policies alle fehl.

```sh
psql -h "$PGSOCK" -p 55433 -U hermes -d postgres \
  -c "create database taktelio_restore;"
psql -h "$PGSOCK" -p 55433 -U hermes -d taktelio_restore \
  -c "create role anon nologin; create role authenticated nologin; create role service_role nologin;"
```

### 5.4 Restore einspielen

```sh
cd /tmp/taktelio-restore
time pg_restore -h "$PGSOCK" -p 55433 -U hermes \
  --no-owner --no-privileges \
  -d taktelio_restore \
  taktelio-backup-2026-W51.dump
```

Erwartetes Ergebnis beim aktuellen Skriptstand: Laufzeit 3 bis 4 Sekunden, Exit-Code 1, drei Fehlerzeilen auf stderr:

```
pg_restore: error: could not execute query: ERROR:  extension "supabase_vault" does not exist
pg_restore: error: could not execute query: ERROR:  extension "supabase_vault" is not available
pg_restore: error: could not execute query: ERROR:  relation "vault.secrets" does not exist
```

Diese drei Fehler betreffen die Supabase-eigene Extension `supabase_vault` und die Tabelle `vault.secrets`. Beides gehört zur Supabase-Plattform, nicht zur Anwendung, und fehlt in jedem Vanilla-Postgres. Die Anwendungsdaten sind vollständig. Weitere Fehler oder eine andere Fehleranzahl als drei sind ein echtes Problem und müssen geprüft werden.

Exit-Code 0 gibt es nur, wenn der Dump mit zwei zusätzlichen Flags erzeugt wurde:

```sh
pg_dump --no-owner --no-privileges --format=custom --compress=9 \
  --exclude-extension=supabase_vault --exclude-table-data=vault.secrets \
  --file=...
```

Mit diesen Flags wurde der Restore im Testlauf verifiziert: Exit 0, leeres stderr, Dauer 2,9 s, Zeilenzahlen und Prüfsummen identisch. Das Skript `scripts/backup-db.sh` setzt die Flags noch nicht. Ein automatischer Restore-Test darf Exit-Code 1 deshalb nicht als Totalausfall werten, sondern muss auf die drei bekannten `supabase_vault`-Meldungen filtern oder die Flags im Backup-Skript ergänzen.

### 5.5 Prüfabfragen

Die Ziel-Instanz hat `-U hermes`, alle Aufrufe also:

```sh
PSQL="psql -h $PGSOCK -p 55433 -U hermes -d taktelio_restore"
```

Zeilenzahlen der Kerntabellen:

```sh
$PSQL -c "
select 'public.workspaces' as tabelle, count(*) from public.workspaces
union all select 'public.memberships', count(*) from public.memberships
union all select 'public.training_plans', count(*) from public.training_plans
union all select 'public.teams', count(*) from public.teams
union all select 'public.team_members', count(*) from public.team_members
union all select 'public.events', count(*) from public.events
union all select 'public.event_responses', count(*) from public.event_responses
union all select 'public.exercises', count(*) from public.exercises
union all select 'public.club_invitations', count(*) from public.club_invitations
union all select 'public.workspace_entitlements', count(*) from public.workspace_entitlements
union all select 'public.image_versions', count(*) from public.image_versions
union all select 'private.ai_requests', count(*) from private.ai_requests
union all select 'private.ai_budget_periods', count(*) from private.ai_budget_periods
union all select 'private.ai_gate_config', count(*) from private.ai_gate_config
union all select 'auth.users', count(*) from auth.users
union all select 'auth.identities', count(*) from auth.identities
union all select 'auth.sessions', count(*) from auth.sessions
union all select 'auth.refresh_tokens', count(*) from auth.refresh_tokens
union all select 'auth.mfa_amr_claims', count(*) from auth.mfa_amr_claims
order by 1;"
```

Referenzwerte aus dem Test am 18.12.2026 (W51): `workspaces` 6, `memberships` 8, `training_plans` 1, `teams` 2, `team_members` 2, `events` 2, `event_responses` 1, `exercises` 302, `club_invitations` 5, `workspace_entitlements` 6, `image_versions` 2, `private.ai_requests` 9, `private.ai_budget_periods` 1, `private.ai_gate_config` 1, `auth.users` 8, `auth.identities` 8, `auth.sessions` 7, `auth.refresh_tokens` 96, `auth.mfa_amr_claims` 7.

Die Zahlen ändern sich mit den Produktivdaten. Maßstab ist der Vergleich mit der Produktion zum Restore-Zeitpunkt: `select count(*)` pro Tabelle im Supabase-SQL-Editor oder über die Management-API ausführen. Ein Restore ist nur dann stimmig, wenn die Zahlen übereinstimmen. Abweichungen von mehr als null bei Anwendungstabellen bedeuten, dass der Dump nicht aktuell oder der Restore unvollständig ist.

Struktur und Policies:

```sh
$PSQL -c "select count(*) as policies_public from pg_policies where schemaname = 'public';"
$PSQL -c "select count(*) as tabellen_public from pg_tables where schemaname = 'public';"
$PSQL -c "select count(*) as tabellen_private from pg_tables where schemaname = 'private';"
```

Referenzwerte vom 18.12.2026: 31 Policies in `public`, 11 Tabellen in `public`, 3 Tabellen in `private`, 4 Storage-Policies in `storage`. Dazu 14 Funktionen in `public` und 22 in `private`, 27 Indexe in `public` und 7 in `private`, 2 Trigger. Ohne die Rollen aus Schritt 5.3 stehen hier 0 Policies in `public`; dann nicht weitermachen, sondern Instanz neu aufsetzen und die Rollen vor dem Restore anlegen.

Stichproben auf Inhalt:

```sh
$PSQL -c "select md5(payload::text) from public.training_plans;"
$PSQL -c "select coalesce(workspace_id::text, 'katalog') as bereich, count(*) from public.exercises group by 1 order by 1;"
$PSQL -c "select id, payload->>'title' as titel, payload->>'topic' as thema from public.exercises order by id limit 3;"
$PSQL -c "select kind, title, starts_at from public.events order by starts_at;"
$PSQL -c "select role, count(*) from public.memberships group by role order by role;"
$PSQL -c "select tier, count(*) from public.workspaces group by tier order by tier;"
```

Referenzwerte vom 18.12.2026: Trainingsplan-Payload-MD5 `56acd173360eaa6e994ea4d25acea1fc`; Übungen 300 Katalog (ohne `workspace_id`) und 2 Vereinsübungen, Beispiel `sc27-001 / Ballreise mit Richtungswechsel / Dribbling`; Termine `training Testspiel 2026-11-16 17:00` und `training Training 2027-01-12 18:15`; Mitgliedschaften `owner` 6, `trainer` 2; Vereine alle Tarif `starter`. Alle Werte müssen mit der Produktion übereinstimmen. Die MD5-Prüfsumme des Übungskatalogs steht im Protokoll `backup-restore-test-2026-12-18.md`.

### 5.6 Aufräumen

```sh
pg_ctl -D "$PGDATA" stop
rm -rf "$PGDATA" "$PGSOCK" /tmp/taktelio-restore
rm -rf /opt/data/cache/scratch/pgdeb
```

Bei Docker statt der lokalen Binaries:

```sh
docker stop taktelio-restore
```

Kontrolle: `ps aux | grep postgres` darf keinen Wegwerf-Prozess mehr zeigen, `$PGDATA` und `$PGSOCK` dürfen nicht mehr existieren. Der Dump in `/opt/data/backups/taktelio-db/` bleibt unverändert. Die gelöschten Binaries unter `pgdeb` lassen sich jederzeit mit Schritt 5.2 neu entpacken.

## 6. Letzter Restore-Test

Vollständiges Protokoll: [backup-restore-test-2026-12-18.md](backup-restore-test-2026-12-18.md)

| Merkmal | Wert |
|---|---|
| Datum | 2026-12-18 (UTC) |
| getesteter Dump | `taktelio-backup-2026-W51.dump`, 478405 Bytes, 611 TOC-Einträge |
| SHA-256 | `9f86162a9240b3e0e774205a8768293d0e847a62ffe605eaaba3ddd3d6baf6e1` |
| Quelle | Supabase Taktelio, Postgres 17.12.0.002 |
| Ziel | leere lokale Postgres-17.12-Instanz, nur Unix-Socket, Port 55433 |
| Restore-Dauer | 3,54 s (weitere Läufe 3,1 bis 3,5 s) |
| Restore-Exit | 1, drei erwartete Fehler zu `supabase_vault` / `vault.secrets` |
| Tabellen geprüft | 19 (11 `public`, 3 `private`, 5 `auth`), alle identisch zur Produktion |
| Abweichungen | 0 |
| Stichproben | Übungskatalog-MD5 und Trainingsplan-Payload-MD5 identisch, Termine und Rollen identisch |
| Policies | 31 in `public` und 4 in `storage`, identisch zur Produktion |
| Sonderfall | erster Lauf ohne vorab angelegte Supabase-Rollen: 38 Fehler, alle 35 RLS-Policies fehlten; mit den Rollen behoben |

Auffälligkeiten:

- Ohne die Rollen `anon`, `authenticated`, `service_role` schlagen alle 35 Policies fehl. Vor dem Restore anlegen.
- Die drei `supabase_vault`-Fehler sind strukturell bedingt und für Anwendungsdaten ohne Bedeutung. Wer Exit 0 braucht, muss den Dump mit den zwei Ausschluss-Flags erzeugen (Abschnitt 5.4). Das Backup-Skript hat die Flags noch nicht.
- Die Warnung `wal_level is insufficient to publish logical changes` erscheint nur mit `-v` und betrifft die Supabase-Replikationspublikation. Für den Restore ohne Bedeutung.
- Zwei Dumps derselben Woche sind nicht byte-identisch, weil Auth-Tabellen sich laufend ändern. Die Zeilenzahlen und Inhalts-Prüfsummen der Anwendungstabellen waren gleich.
- Der Dump enthält Auth-Hashes, Refresh-Tokens und Vault-Chiffrat. Der Ablageort braucht die gleiche Schutzstufe wie die Produktionsdatenbank.

## 7. Fehlerfall

### Der wöchentliche Lauf schlägt fehl

Der Cron-Job meldet einen Fehler an den Local-Chat. Zusätzlich steht eine `ERROR`-Zeile in `/opt/data/logs/taktelio-db-backup.log`. So prüft man nach:

```sh
tail -n 30 /opt/data/logs/taktelio-db-backup.log
ls -la /opt/data/backups/taktelio-db/
```

Dann den Lauf manuell mit Ausgabe wiederholen:

```sh
/opt/data/scripts/taktelio-db-backup.sh --verbose
```

Häufige Ursachen und Gegenmittel:

| Meldung / Symptom | Ursache | Gegenmittel |
|---|---|---|
| `TAKTELIO_BACKUP_DSN fehlt` | `/opt/data/secrets/taktelio-backup.env` fehlt, ist leer oder nicht lesbar | Datei und Rechte `600` prüfen, `TAKTELIO_BACKUP_DSN` setzen |
| `pg_dump Exit-Code 1` mit `password authentication failed` | Passwort der Rolle `backup_dump` geändert oder falsch | Passwort in Supabase zurücksetzen und DSN in der Secret-Datei aktualisieren |
| `pg_dump Exit-Code 1` mit `timeout expired` oder `could not connect` | Supabase-Projekt pausiert, Netzproblem oder falscher Pooler-Host | Supabase-Status prüfen, Verbindung über `aws-1-eu-central-1.pooler.supabase.com:5432` prüfen |
| `Kann ... nicht anlegen` | Plattenplatz voll oder `/opt/data` nicht beschreibbar | `df -h /opt/data` prüfen, alte Logs oder Temp-Dateien bereinigen |
| `pg_restore --list fehlgeschlagen` oder `zu wenige Objekte` | Dump unvollständig oder abgebrochen | Lauf wiederholen, Fehler aus `pg_dump`-Schritt prüfen |
| `Dump-Datei ist leer` / `zu klein` | Verbindung hat keine Daten geliefert oder DSN zeigt auf falsche DB | DSN in der Secret-Datei prüfen, Rollenrechte `pg_read_all_data` prüfen |
| `rclone nicht gefunden` | `TAKTELIO_BACKUP_REMOTE` gesetzt, aber `rclone` fehlt | Variable entfernen oder `rclone` installieren und Remote einrichten |

Ein fehlgeschlagener Lauf hinterlässt keine Datei in `/opt/data/backups/taktelio-db/`. Der letzte erfolgreiche Dump bleibt gültig und steht für einen Restore bereit. Nach der Korrektur den manuellen Lauf wiederholen und den Erfolg im Log (`OK`) prüfen.

### Keine Benachrichtigung am Sonntag

Bei Erfolg ist Stille normal. Der Job meldet sich nur bei Fehlern. Wer wissen will, ob der Lauf stattgefunden hat, prüft die Dateien und das Log:

1. Log auf den aktuellen Lauf prüfen: `tail -n 10 /opt/data/logs/taktelio-db-backup.log`. Die letzte Zeile muss ein `OK` für die aktuelle ISO-Woche enthalten. Es muss eine `START`-Zeile derselben Woche davor stehen.
2. Datei prüfen: `ls -la /opt/data/backups/taktelio-db/` und `sha256sum -c taktelio-backup-<woche>.dump.sha256` im Backup-Verzeichnis. Änderungszeit des Dumps muss sonntags nach 03:00 liegen.
3. Cron-Job prüfen: `hermes cron list` und beim Job `cdbdf510fc9a` auf `active`, `Last run ... ok` und den nächsten Lauf schauen.
4. Fehlt der Lauf für die Woche, Job manuell starten: `hermes cron run cdbdf510fc9a`, danach wieder Log und Dateien prüfen. Läuft der Job auch dann nicht oder steht ein Fehler, den Job über `hermes cron list` prüfen, `Last status` kontrollieren und im Hermes-Log `/opt/data/logs/agent.log` nach der Job-ID suchen.

Wichtiger als die Benachrichtigung ist das Ergebnis: Solange für jede Woche ein `OK` im Log und ein Dump mit passender Prüfsumme im Ablageverzeichnis stehen, ist das Backup in Ordnung.

### Kein Dump mehr vorhanden

Sind alle Dumps gelöscht oder der Server ist weg, bleibt nur ein neuer `pg_dump` aus der laufenden Datenbank oder ein Supabase-Backup, falls das Projekt inzwischen in einen Bezahltarif mit Backups gewechselt ist. Datenverlust seit dem letzten vorhandenen Dump ist dann nicht rekonstruierbar.

## 8. Bekannte Lücken

- Kein Offsite-Ziel. Der Dump liegt auf demselben VPS wie Hermes. Ein rclone-Ziel (Hetzner Storage Box oder S3-kompatibel) ist vorgesehen, über `TAKTELIO_BACKUP_REMOTE` und `scripts/backup-db.sh` schon implementiert, aber nicht konfiguriert und nicht getestet.
- Das Backup-Skript setzt die Ausschluss-Flags `--exclude-extension=supabase_vault --exclude-table-data=vault.secrets` noch nicht. Ohne sie endet `pg_restore` mit Exit 1 und den drei bekannten Fehlern.
- Commit `d203d50` mit dem Backup-Skript liegt lokal auf `main` und ist noch nicht gepusht.
- Es gibt noch keinen automatischen periodischen Restore-Test. Der Test vom 18.12.2026 war manuell.
- Einmal im Jahr oder nach Schemaänderungen sollte der Restore-Test wiederholt und Abschnitt 6 aktualisiert werden.

## 9. Scouting-Löschjob (Beobachtungen)

Abgelaufene Scouting-Beobachtungen werden 12 Monate nach Erstellung hart gelöscht (siehe [scouting-beobachtungen-spezifikation.md](scouting-beobachtungen-spezifikation.md) §6). Bis der physische Löschjob läuft, sind sie ohnehin unsichtbar: RLS-Policy, Suchfunktion und Worker filtern auf `delete_after > now()`.

| Merkmal | Wert |
|---|---|
| Rhythmus | sonntags 02:30 Europe/Berlin (`30 2 * * 0`), vor dem `pg_dump` um 03:00 |
| Mechanik | Hermes-Cron, Modus `no_agent`, Wrapper `/opt/data/scripts/taktelio-scouting-purge.sh` → `node scripts/purge-scouting.mjs` im Repo |
| Secret-Datei | `/opt/data/secrets/taktelio-scouting-purge.env` (Rechte 600) mit `TAKTELIO_SUPABASE_URL` und `TAKTELIO_SERVICE_ROLE_KEY`; nie im Repo, nie in der Ausgabe |
| Datenbank | `POST /rest/v1/rpc/purge_expired_scouting_observations` (service_role) ruft `private.purge_expired_scouting_observations()` und liefert die Zahl der gelöschten Zeilen |
| Log | `/opt/data/logs/taktelio-scouting-purge.log`, eine Zeile je Lauf: `OK <ISO-UTC> deleted=<n>` oder `ERROR <ISO-UTC> <code>` |
| Fehler | Exit-Code ≠ 0, Meldung auf stderr, Logcode ohne Zugangsdaten (`CONFIG`, `HTTP <status>`, `TIMEOUT`, `FETCH`, `RESPONSE`); keine Wiederholung in derselben Minute |
| Zeitlimit | 15 Sekunden pro HTTP-Aufruf (`AbortSignal.timeout`) |

Status: Skript und DB-Funktion sind im Repo (Migration `20261219090000_scouting_observations.sql`, `scripts/purge-scouting.mjs`). Der Cron-Job und die Secret-Datei sind Host-Aktionen auf dem Hermes-Server und noch nicht eingerichtet; sie werden mit Bennis Freigabe angelegt. Bis dahin bleiben abgelaufene Zeilen unsichtbar und werden beim ersten Lauf entfernt.

Manueller Lauf mit gesetzten Zugangsdaten (oder nach Einlesen der Secret-Datei):

```sh
node scripts/purge-scouting.mjs --verbose
```

Mit `--verbose` erscheint zusätzlich die Zeile `OK <ISO-UTC> deleted=<n>` auf stdout; am Logfile ändert das nichts. Ohne `--verbose` ist Erfolg still. Fehler beenden das Skript mit Exit-Code 1 und nennen auf stderr nur den Logcode.

Prüfung nach einem Lauf:

```sh
tail -n 5 /opt/data/logs/taktelio-scouting-purge.log
```

Erwartet wird eine `OK`-Zeile mit dem Datum des Laufs und der Anzahl gelöschter Zeilen oder `deleted=0`. Eine `ERROR`-Zeile nennt den Code; bei `HTTP 401`/`403` die Secret-Datei und die Service-Role-Grants prüfen, bei `CONFIG` die Variablennamen in der Secret-Datei.
