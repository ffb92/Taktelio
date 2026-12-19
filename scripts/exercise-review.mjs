import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {supabaseConfig} from '../worker/config.mjs';

// Markiert einzelne Übungen als „fachlich geprüft“ oder entfernt die
// Markierung wieder. Die Spalten reviewed/reviewed_at/reviewed_by werden
// ausschließlich mit dem Service-Role-Key gepflegt (Migration
// 20261218223000_exercise_review.sql); angemeldete Personen können sie nicht
// setzen. Ohne --apply bleibt das Skript ein Probelauf.
//
//   node scripts/exercise-review.mjs --ids sc27-001,sc27-007 --by "Trainerteam" [--at 2026-12-18] [--apply]
//   node scripts/exercise-review.mjs --file pruef-ids.txt --by "Trainerteam" --apply
//   node scripts/exercise-review.mjs --ids sc27-001,sc27-007 --undo [--apply]
//   node scripts/exercise-review.mjs --list

const ID_PATTERN=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const REVIEW_BY_MAX=120;

export function usage(){
 return 'Aufruf: node scripts/exercise-review.mjs --ids <id,id,…> --by "<Person oder Quelle>" [--at JJJJ-MM-TT] [--apply]\n'+
  '        node scripts/exercise-review.mjs --file <liste.txt> --by "<Person oder Quelle>" [--at JJJJ-MM-TT] [--apply]\n'+
  '        node scripts/exercise-review.mjs --ids <id,id,…> --undo [--apply]\n'+
  '        node scripts/exercise-review.mjs --list';
}

// IDs aus Komma-/Zeilenlisten; '#' beginnt einen Kommentar bis Zeilenende.
export function parseIdText(text){
 const ids=[],invalid=[];
 for(const line of String(text??'').split(/\r?\n/)){
  for(const token of line.replace(/#.*$/,'').split(/[\s,]+/)){
   if(!token)continue;
   if(token.length>40||!ID_PATTERN.test(token))invalid.push(token);
   else if(!ids.includes(token))ids.push(token);
  }
 }
 return {ids,invalid};
}

export function isCalendarDay(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;
 const [year,month,day]=value.split('-').map(Number);
 const date=new Date(Date.UTC(year,month-1,day));
 return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day;
}

// Prüfdatum ist der Berliner Kalendertag, damit es unabhängig von der
// Serverzeitzone zum Datum auf dem Papier passt.
export function reviewDay(value=new Date()){
 const date=value instanceof Date?value:new Date(value);
 if(!Number.isFinite(date.getTime()))throw Error('Ungültiger Zeitpunkt.');
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 const part=type=>parts.find(entry=>entry.type===type)?.value;
 return `${part('year')}-${part('month')}-${part('day')}`;
}

function addIds(options,text){
 const {ids,invalid}=parseIdText(text);
 if(invalid.length)throw Error(`Ungültige Übungs-IDs: ${invalid.join(', ')}.\n${usage()}`);
 for(const id of ids)if(!options.ids.includes(id))options.ids.push(id);
}

export function parseReviewArgs(argv){
 const options={ids:[],file:'',by:'',at:'',undo:false,apply:false,list:false};
 for(let index=0;index<argv.length;index++){
  const arg=argv[index];
  const equal=arg.indexOf('=');
  const name=equal>0?arg.slice(0,equal):arg;
  const inline=equal>0?arg.slice(equal+1):undefined;
  const take=()=>{
   if(inline!==undefined)return inline;
   if(index+1>=argv.length||argv[index+1].startsWith('--'))throw Error(`Wert fehlt für ${name}.\n${usage()}`);
   return argv[++index];
  };
  if(name==='--ids'||name==='--id')addIds(options,take());
  else if(name==='--file')options.file=take();
  else if(name==='--by')options.by=take().trim();
  else if(name==='--at')options.at=take().trim();
  else if(name==='--undo'&&inline===undefined)options.undo=true;
  else if(name==='--apply'&&inline===undefined)options.apply=true;
  else if(name==='--list'&&inline===undefined)options.list=true;
  else throw Error(`Unbekannte Angabe: ${arg}.\n${usage()}`);
 }
 if(options.list){
  if(options.ids.length||options.file||options.by||options.at||options.undo||options.apply)throw Error('--list gilt allein.');
  return options;
 }
 if(!options.ids.length&&!options.file)throw Error(`Mindestens eine Übungs-ID über --ids oder --file angeben.\n${usage()}`);
 if(options.undo){
  if(options.by||options.at)throw Error('--undo gilt ohne --by und --at.');
  return options;
 }
 if(!options.by||options.by.length>REVIEW_BY_MAX)throw Error(`--by „Person oder Quelle“ angeben (1–${REVIEW_BY_MAX} Zeichen).`);
 if(options.at&&!isCalendarDay(options.at))throw Error('--at braucht ein gültiges Datum JJJJ-MM-TT.');
 return options;
}

export function reviewPatch({undo,by,at}){
 return undo?{reviewed:false,reviewed_at:null,reviewed_by:null}:{reviewed:true,reviewed_at:at,reviewed_by:by};
}

export function needsChange(row,patch){
 if(patch.reviewed)return !(row.reviewed===true&&row.reviewed_at===patch.reviewed_at&&row.reviewed_by===patch.reviewed_by);
 return row.reviewed===true||row.reviewed_at!=null||row.reviewed_by!=null;
}

const scopeLabel=row=>row.workspace_id?'Vereinsübung':'Grundstock';

export async function runReview(argv,{rest,readText=readFile,now=new Date(),log=console.log}={}){
 if(typeof rest!=='function')throw Error('Kein Datenbankzugang konfiguriert.');
 const options=parseReviewArgs(argv);
 if(options.list){
  const rows=await rest('exercises?select=id,workspace_id,reviewed_at,reviewed_by&reviewed=eq.true&order=reviewed_at.desc,id&limit=1000');
  if(!rows?.length){log('Keine Übung ist als „fachlich geprüft“ markiert.');return {reviewed:0}}
  log(`${rows.length} Übung(en) fachlich geprüft:`);
  for(const row of rows)log(`  ${row.id} · ${scopeLabel(row)} · ${row.reviewed_at||'ohne Datum'} · ${row.reviewed_by||'ohne Quelle'}`);
  return {reviewed:rows.length};
 }
 const ids=[...options.ids];
 if(options.file){
  const text=await readText(options.file,'utf8');
  addIds({ids},text);
 }
 if(!ids.length)throw Error('Keine Übungs-IDs angegeben.');
 const by=options.undo?'':options.by;
 const at=options.undo?'':(options.at||reviewDay(now));
 const patch=reviewPatch({undo:options.undo,by,at});

 const rows=await rest(`exercises?id=in.(${ids.map(encodeURIComponent).join(',')})&select=id,workspace_id,reviewed,reviewed_at,reviewed_by&order=id`);
 const found=new Map((rows||[]).map(row=>[row.id,row]));
 const missing=ids.filter(id=>!found.has(id));
 if(missing.length)throw Error(`Unbekannte Übungs-IDs: ${missing.join(', ')}. Nichts geschrieben.`);

 const change=ids.filter(id=>needsChange(found.get(id),patch));
 log(options.undo?'Markierung entfernen:':'Als „fachlich geprüft“ markieren:');
 for(const id of ids){
  const row=found.get(id);
  const state=options.undo
   ?(row.reviewed?`wird entfernt (war ${row.reviewed_at||'ohne Datum'}${row.reviewed_by?', '+row.reviewed_by:''})`:'war nicht markiert')
   :(row.reviewed&&!change.includes(id)?`bereits so markiert (${row.reviewed_at||'ohne Datum'}${row.reviewed_by?', '+row.reviewed_by:''})`:'wird markiert');
  log(`  ${change.includes(id)?(options.undo?'−':'+'):'='} ${id} · ${scopeLabel(row)} · ${state}`);
 }
 log(`\n${ids.length} Übung(en) · ${change.length} Änderung(en)${options.undo?` · Markierung entfernen`:` · Prüfdatum ${at} · Quelle ${by}`}`);
 if(!options.apply){log('Probelauf. Nichts geschrieben. Mit --apply ausführen.');return {changed:0,pending:change.length}}
 if(!change.length){log('Keine Änderung nötig.');return {changed:0}}
 const updated=await rest(`exercises?id=in.(${change.map(encodeURIComponent).join(',')})`,'PATCH',patch);
 if(!Array.isArray(updated)||updated.length!==change.length)throw Error(`Erwartet ${change.length} aktualisierte Zeile(n), erhalten ${Array.isArray(updated)?updated.length:0}.`);
 log(`Geschrieben: ${change.length} Übung(en) aktualisiert.`);
 return {changed:change.length};
}

function createRest(){
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
 if(!key)throw Error('SUPABASE_SERVICE_ROLE_KEY setzen (Service-Role-Key, nicht der Publishable Key).');
 if(/publishable/i.test(key)||key.startsWith('sb_publishable_'))throw Error('Das ist der Publishable Key. Die Prüfmarkierung benötigt den Service-Role-Key.');
 const {url}=supabaseConfig();
 const headers={'apikey':key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'};
 return async (path,method='GET',body)=>{
  const response=await fetch(`${url}/rest/v1/${path}`,{method,headers:{...headers,Prefer:method==='GET'?'count=exact':'return=representation'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error(`${method} ${path.split('?')[0]} → ${response.status} ${(await response.text()).slice(0,300)}`);
  const text=await response.text();
  return text?JSON.parse(text):null;
 };
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 let rest;
 try{
  await runReview(process.argv.slice(2),{rest:(...args)=>(rest??=createRest())(...args)});
 }catch(error){
  console.error(error.message||String(error));
  process.exit(1);
 }
}
