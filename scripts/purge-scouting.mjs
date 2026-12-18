#!/usr/bin/env node
// Wöchentlicher Löschjob für abgelaufene Scouting-Beobachtungen.
// Grundlage: docs/scouting-beobachtungen-spezifikation.md §6.3.
//
// Ruft per PostgREST die DB-Funktion purge_expired_scouting_observations mit
// dem service_role-Schlüssel auf. Der Job ist nicht die einzige Sicherung:
// Abgelaufene Zeilen sind durch RLS und Abfragefilter ohnehin unsichtbar.
//
// Zugangsdaten (nie im Repo, nie in der Ausgabe oder im Log):
//   TAKTELIO_SUPABASE_URL, TAKTELIO_SERVICE_ROLE_KEY
//   (ersatzweise SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
// Konfiguration:
//   TAKTELIO_SCOUTING_PURGE_LOG   Logfile (Default /opt/data/logs/taktelio-scouting-purge.log)
// Optionen: --verbose (Zeile mit gelöschter Zahl zusätzlich auf stdout), --help
//
// Logformat: eine Zeile je Lauf, Zeitstempel in UTC.
//   OK <ISO-UTC> deleted=<n>
//   ERROR <ISO-UTC> <code>
// Erfolg ist still; bei Fehler Exit-Code != 0 und Meldung auf stderr.

import {appendFile,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

export const LOG_DEFAULT='/opt/data/logs/taktelio-scouting-purge.log';
export const REQUEST_TIMEOUT_MS=15000;

function config(env){
 const url=env.TAKTELIO_SUPABASE_URL||env.SUPABASE_URL||'';
 const key=env.TAKTELIO_SERVICE_ROLE_KEY||env.SUPABASE_SERVICE_ROLE_KEY||'';
 if(!url||!key)return null;
 return {url:url.replace(/\/+$/,''),key};
}

async function writeLog(logPath,line){
 try{
  await mkdir(dirname(logPath),{recursive:true});
  await appendFile(logPath,line+'\n',{mode:0o600});
 }catch{
  // Ein nicht beschreibbares Log darf den Lauf nicht verändern; der Aufrufer
  // sieht das Ergebnis weiterhin über Exit-Code und stderr.
 }
}

// Ein Lauf, ohne Wiederholung in derselben Minute.
export async function runPurge({env=process.env,fetchImpl=globalThis.fetch,now=new Date()}={}){
 const logPath=env.TAKTELIO_SCOUTING_PURGE_LOG||LOG_DEFAULT;
 const stamp=now.toISOString();
 const settings=config(env);
 if(!settings){
  await writeLog(logPath,`ERROR ${stamp} CONFIG`);
  return {ok:false,code:'CONFIG'};
 }
 let response;
 try{
  response=await fetchImpl(`${settings.url}/rest/v1/rpc/purge_expired_scouting_observations`,{
   method:'POST',
   headers:{apikey:settings.key,Authorization:'Bearer '+settings.key,'Content-Type':'application/json'},
   body:'{}',
   signal:AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
 }catch(error){
  const code=error?.name==='TimeoutError'||error?.name==='AbortError'?'TIMEOUT':'FETCH';
  await writeLog(logPath,`ERROR ${stamp} ${code}`);
  return {ok:false,code};
 }
 if(!response.ok){
  const code=`HTTP ${response.status}`;
  await writeLog(logPath,`ERROR ${stamp} ${code}`);
  return {ok:false,code};
 }
 let deleted;
 try{
  deleted=await response.json();
 }catch{
  await writeLog(logPath,`ERROR ${stamp} RESPONSE`);
  return {ok:false,code:'RESPONSE'};
 }
 if(!Number.isInteger(deleted)||deleted<0){
  await writeLog(logPath,`ERROR ${stamp} RESPONSE`);
  return {ok:false,code:'RESPONSE'};
 }
 await writeLog(logPath,`OK ${stamp} deleted=${deleted}`);
 return {ok:true,deleted,code:'OK',line:`OK ${stamp} deleted=${deleted}`};
}

const isMain=process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url);
if(isMain){
 const args=process.argv.slice(2);
 if(args.includes('--help')||args.includes('-h')){
  process.stdout.write('Verwendung: node scripts/purge-scouting.mjs [--verbose]\n');
  process.exit(0);
 }
 const unknown=args.filter(arg=>arg!=='--verbose'&&arg!=='-v');
 if(unknown.length){
  process.stderr.write('Unbekannte Option. Siehe --help.\n');
  process.exit(2);
 }
 const verbose=args.includes('--verbose')||args.includes('-v');
 const result=await runPurge();
 if(result.ok){
  if(verbose)process.stdout.write(result.line+'\n');
  process.exit(0);
 }
 process.stderr.write(`Löschlauf fehlgeschlagen (${result.code}). Siehe /opt/data/logs/taktelio-scouting-purge.log.\n`);
 process.exit(1);
}
