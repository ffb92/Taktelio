#!/usr/bin/env bash
# Wöchentlicher pg_dump des Supabase-Projekts Taktelio.
#
# - Dump: pg_dump --no-owner --no-privileges --format=custom --compress=9
# - Ablage außerhalb Supabase (Default /opt/data/backups/taktelio-db), optional Offsite per rclone
# - Rotation: die letzten 8 wöchentlichen Dumps bleiben stehen
# - Integrität: Größe > 0, pg_restore -l lesbar, SHA-256 nach dem Kopieren geprüft
# - Secrets: kommen aus /opt/data/secrets/taktelio-backup.env (TAKTELIO_BACKUP_DSN), nie im Repo
# - Ausgabe: still bei Erfolg; Fehler auf stderr + Exit-Code != 0 (Hermes-Cron meldet das)
#
# Konfiguration per Umgebungsvariablen:
#   TAKTELIO_BACKUP_DSN     Postgres-DSN (Pflicht, kommt aus der Secret-Datei)
#   TAKTELIO_BACKUP_DIR     lokales Ablageziel (Default: /opt/data/backups/taktelio-db)
#   TAKTELIO_BACKUP_REMOTE  optionales rclone-Ziel, z.B. "storagebox:taktelio-db-backups"
#   TAKTELIO_BACKUP_KEEP    Anzahl wöchentlicher Dumps (Default: 8)
#   TAKTELIO_BACKUP_PG_BIN  Verzeichnis mit pg_dump/pg_restore (Default: /opt/data/opt/pg17/...)
#   TAKTELIO_BACKUP_LOG     Logfile (Default: /opt/data/logs/taktelio-db-backup.log)
# Optionen: --verbose (Zusammenfassung zusätzlich auf stdout), --help

set -uo pipefail

ENV_FILE="${TAKTELIO_BACKUP_ENV_FILE:-/opt/data/secrets/taktelio-backup.env}"
PG_BIN_DEFAULT="/opt/data/opt/pg17/usr/lib/postgresql/17/bin"
PG_LIB_DEFAULT="/opt/data/opt/pg17/usr/lib/x86_64-linux-gnu"
LOG_DEFAULT="/opt/data/logs/taktelio-db-backup.log"
DIR_DEFAULT="/opt/data/backups/taktelio-db"

VERBOSE=0
case "${1:-}" in
  --verbose|-v) VERBOSE=1 ;;
  --help|-h) sed -n '2,26p' "$0"; exit 0 ;;
  "") ;;
  *) echo "Unbekannte Option: $1 (siehe --help)" >&2; exit 2 ;;
esac

# Secret-Datei einlesen (KEY=VALUE, ohne Ausgabe). Werte, die der Aufrufer
# bereits in der Umgebung setzt, haben Vorrang vor der Datei.
_env_dsn="${TAKTELIO_BACKUP_DSN:-}"
_env_dir="${TAKTELIO_BACKUP_DIR:-}"
_env_remote="${TAKTELIO_BACKUP_REMOTE:-}"
_env_keep="${TAKTELIO_BACKUP_KEEP:-}"
_env_pgbin="${TAKTELIO_BACKUP_PG_BIN:-}"
_env_log="${TAKTELIO_BACKUP_LOG:-}"
if [ -r "$ENV_FILE" ]; then
  # shellcheck disable=SC1090
  . "$ENV_FILE"
fi
[ -n "$_env_dsn" ] && TAKTELIO_BACKUP_DSN="$_env_dsn"
[ -n "$_env_dir" ] && TAKTELIO_BACKUP_DIR="$_env_dir"
[ -n "$_env_remote" ] && TAKTELIO_BACKUP_REMOTE="$_env_remote"
[ -n "$_env_keep" ] && TAKTELIO_BACKUP_KEEP="$_env_keep"
[ -n "$_env_pgbin" ] && TAKTELIO_BACKUP_PG_BIN="$_env_pgbin"
[ -n "$_env_log" ] && TAKTELIO_BACKUP_LOG="$_env_log"
unset _env_dsn _env_dir _env_remote _env_keep _env_pgbin _env_log

BACKUP_DIR="${TAKTELIO_BACKUP_DIR:-$DIR_DEFAULT}"
BACKUP_REMOTE="${TAKTELIO_BACKUP_REMOTE:-}"
KEEP="${TAKTELIO_BACKUP_KEEP:-8}"
PG_BIN="${TAKTELIO_BACKUP_PG_BIN:-$PG_BIN_DEFAULT}"
LOG_FILE="${TAKTELIO_BACKUP_LOG:-$LOG_DEFAULT}"
PREFIX="taktelio-backup"

if [ -z "${TAKTELIO_BACKUP_DSN:-}" ]; then
  echo "TAKTELIO_BACKUP_DSN fehlt (Secret-Datei $ENV_FILE oder Umgebung)." >&2
  exit 1
fi

export PATH="$PG_BIN:$PATH"
export LD_LIBRARY_PATH="${PG_LIB_DEFAULT}${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
export PGCONNECT_TIMEOUT="${PGCONNECT_TIMEOUT:-20}"
export PGAPPNAME="taktelio-db-backup"

mkdir -p "$(dirname "$LOG_FILE")" "$BACKUP_DIR" || { echo "Kann $BACKUP_DIR oder $(dirname "$LOG_FILE") nicht anlegen." >&2; exit 1; }

START_TS=$(date -u +%Y-%m-%dT%H:%M:%SZ)
START_EPOCH=$(date +%s)
WEEK=$(date +%G-W%V)
FINAL_NAME="${PREFIX}-${WEEK}.dump"
FINAL_PATH="${BACKUP_DIR}/${FINAL_NAME}"
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/taktelio-db-backup.XXXXXX")"
TMP_DUMP="${TMP_DIR}/${FINAL_NAME}"

log() {
  printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >> "$LOG_FILE"
}

fail() {
  local msg="$1"
  log "ERROR ${FINAL_NAME} ${msg}"
  echo "Taktelio-DB-Backup fehlgeschlagen: ${msg}" >&2
  cleanup
  exit 1
}

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

log "START ${FINAL_NAME} target=local:${BACKUP_DIR}${BACKUP_REMOTE:+ remote:${BACKUP_REMOTE}}"

# 1. Dump in temporäre Datei
ERR_FILE="${TMP_DIR}/pg_dump.err"
"$PG_BIN/pg_dump" "$TAKTELIO_BACKUP_DSN" \
  --no-owner --no-privileges --format=custom --compress=9 \
  --file="$TMP_DUMP" 2>"$ERR_FILE"
rc=$?
if [ $rc -ne 0 ]; then
  exec 3<"$ERR_FILE"
  err=$(tail -n 3 "$ERR_FILE" | tr '\n' ' ')
  exec 3<&-
  # Verbindungspasswort nicht in Meldung/Log
  err=$(printf '%s' "$err" | sed -E 's#postgres(ql)?://[^ ]+#<dsn>#g; s#password=[^ ]+#password=<redacted>#g')
  fail "pg_dump Exit-Code ${rc}: ${err}"
fi

# 2. Integrität prüfen: Größe und lesbarer Custom-Format-TOC
[ -s "$TMP_DUMP" ] || fail "Dump-Datei ist leer"
size=$(wc -c < "$TMP_DUMP" | tr -d ' ')
[ "$size" -gt 1024 ] || fail "Dump-Datei zu klein (${size} Bytes)"
"$PG_BIN/pg_restore" --list "$TMP_DUMP" > "${TMP_DIR}/toc.txt" 2>"${TMP_DIR}/pg_restore.err" \
  || { restore_err=$(tail -n 2 "${TMP_DIR}/pg_restore.err" | tr '\n' ' '); fail "pg_restore --list fehlgeschlagen: ${restore_err}"; }
toc_entries=$(grep -c '^[0-9]' "${TMP_DIR}/toc.txt" || true)
[ "$toc_entries" -gt 20 ] || fail "Dump enthält zu wenige Objekte (TOC-Einträge: ${toc_entries})"

# 3. Prüfsumme bilden und Datei atomar ins Ablageziel legen
( cd "$TMP_DIR" && sha256sum "$FINAL_NAME" > "${FINAL_NAME}.sha256" ) || fail "sha256sum fehlgeschlagen"
mv -f "$TMP_DUMP" "$FINAL_PATH" || fail "Kann Dump nicht nach ${FINAL_PATH} verschieben"
mv -f "${TMP_DIR}/${FINAL_NAME}.sha256" "${FINAL_PATH}.sha256" || fail "Kann Prüfdatei nicht verschieben"

# 4. Nach dem Kopieren erneut prüfen (Größe + Prüfsumme am Zielort)
size_dest=$(wc -c < "$FINAL_PATH" | tr -d ' ')
[ "$size_dest" = "$size" ] || fail "Größe am Zielort weicht ab (${size_dest} != ${size})"
( cd "$BACKUP_DIR" && sha256sum -c --status "${FINAL_NAME}.sha256" ) || fail "Prüfsumme am Zielort stimmt nicht"
sha=$(awk '{print $1}' "${FINAL_PATH}.sha256")

# 5. Optionaler Upload zu rclone-Remote (S3-kompatibel, Storage Box, o.ä.)
if [ -n "$BACKUP_REMOTE" ]; then
  command -v rclone >/dev/null 2>&1 || fail "rclone nicht gefunden, aber TAKTELIO_BACKUP_REMOTE=${BACKUP_REMOTE} gesetzt"
  rclone_err=$(rclone copy --checksum --no-traverse "$FINAL_PATH" "$FINAL_PATH.sha256" "$BACKUP_REMOTE" 2>&1) \
    || fail "rclone Upload fehlgeschlagen: $(printf '%s' "$rclone_err" | tail -n 2 | tr '\n' ' ')"
  remote_size=$(rclone size --json "$BACKUP_REMOTE/${FINAL_NAME}" 2>/dev/null | sed -E 's/.*"bytes":([0-9]+).*/\1/')
  [ "${remote_size:-0}" = "$size" ] || fail "Offsite-Größe weicht ab (remote=${remote_size:-?}, lokal=${size})"
fi

# 6. Rotation: nur die letzten $KEEP Wochen behalten
mapfile -t all_dumps < <(find "$BACKUP_DIR" -maxdepth 1 -type f -name "${PREFIX}-*.dump" -printf '%f\n' | sort -r)
delete_count=0
for f in "${all_dumps[@]:$KEEP}"; do
  [ -z "$f" ] && continue
  rm -f -- "${BACKUP_DIR}/${f}" "${BACKUP_DIR}/${f}.sha256" && delete_count=$((delete_count + 1))
  log "ROTATE geloescht ${f}"
  if [ -n "$BACKUP_REMOTE" ]; then
    rclone deletefile "$BACKUP_REMOTE/$f" >/dev/null 2>&1 || log "WARN remote Rotation fehlgeschlagen fuer ${f}"
    rclone deletefile "$BACKUP_REMOTE/$f.sha256" >/dev/null 2>&1 || true
  fi
done

DURATION=$(( $(date +%s) - START_EPOCH ))
log "OK ${FINAL_NAME} size=${size} toc=${toc_entries} sha256=${sha} duration=${DURATION}s kept=$(( ${#all_dumps[@]} - delete_count )) deleted=${delete_count}${BACKUP_REMOTE:+ remote=${BACKUP_REMOTE}}"

if [ "$VERBOSE" = 1 ]; then
  echo "OK ${FINAL_PATH} size=${size} toc=${toc_entries} sha256=${sha} duration=${DURATION}s"
fi
exit 0
