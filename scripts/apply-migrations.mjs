// Spielt ausstehende Datenbankmigrationen in Produktion ein.
// Quelle: supabase/migrations/*.sql, Ziel: Projekt "Taktelio" ueber die
// Supabase-Management-API. Projekt-Ref wird aus GET /v1/projects geholt, nie
// abgetippt (ein Tippfehler ergibt dort ein irrefuehrendes "Invalid project ref").
// Jede Datei laeuft in einer Transaktion samt Eintrag in
// supabase_migrations.schema_migrations; danach wird das PostgREST-Schema neu
// geladen. Die Scouting-Migration bleibt gesperrt, bis RELEASE_SCOUTING=1 sie
// freigibt (README: erst nach Bennis Freigabe).
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const API='https://api.supabase.com/v1';
const PROJECT_NAME='Taktelio';
export const BLOCKED={'20261219090000':'Scouting wartet auf Freigabe'};

export const migrationVersion=file=>file.split('_')[0];
export function planPending(files,applied,env={}){
 return files.filter(file=>file.endsWith('.sql'))
  .map(file=>({file,version:migrationVersion(file)}))
  .sort((a,b)=>a.version.localeCompare(b.version))
  .filter(item=>!applied.includes(item.version)&&!(BLOCKED[item.version]&&env.RELEASE_SCOUTING!=='1'));
}
export function wrapMigration(sql,file){
 const version=migrationVersion(file),name=file.replace(/^\d+_/,'').replace(/\.sql$/,'');
 if(sql.includes('$mig$'))throw Error('$mig$ kommt in '+file+' vor; anderes Quote-Tag verwenden.');
 return "begin;\n"+sql+"\ninsert into supabase_migrations.schema_migrations(version,name,statements) values('"+version+"','"+name.replaceAll("'","''")+"',array[$mig$"+sql+"$mig$::text]) on conflict (version) do nothing;\ncommit;";
}
async function jsonOrError(response,what){
 const text=await response.text();
 let data=null;try{data=text?JSON.parse(text):null}catch{}
 if(!response.ok)throw Error(what+' fehlgeschlagen ('+response.status+'): '+(data?.message||text.slice(0,200)));
 return data;
}
export async function resolveProjectRef(token,fetchImpl=fetch){
 const response=await fetchImpl(API+'/projects',{headers:{Authorization:'Bearer '+token}});
 const list=await jsonOrError(response,'Projektliste');
 const project=(list||[]).find(entry=>entry.name===PROJECT_NAME);
 if(!project)throw Error('Projekt '+PROJECT_NAME+' steht nicht in der Projektliste des Tokens.');
 return project.id;
}
async function sqlQuery(ref,token,query,fetchImpl=fetch){
 const response=await fetchImpl(API+'/projects/'+ref+'/database/query',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query})});
 return jsonOrError(response,'SQL-Abfrage');
}
export async function applyMigrations({token,dir,env=process.env,dryRun=false,fetchImpl=fetch,log=console.log}){
 if(!token)throw Error('SUPABASE_ACCESS_TOKEN fehlt.');
 const ref=await resolveProjectRef(token,fetchImpl);
 const files=await readdir(dir);
 const rows=await sqlQuery(ref,token,'select version from supabase_migrations.schema_migrations order by version',fetchImpl);
 const applied=(rows||[]).map(row=>row.version);
 const pending=planPending(files,applied,env);
 const blocked=files.filter(file=>file.endsWith('.sql')).map(migrationVersion).filter(version=>!applied.includes(version)&&!pending.some(item=>item.version===version));
 log(`Datenbank: ${applied.length} Migrationen angewendet, ${pending.length} ausstehend`+(blocked.length?`, gesperrt: ${blocked.join(', ')}`:'')+'.');
 if(dryRun||!pending.length)return {applied:[],pending:pending.map(item=>item.version),blocked};
 const done=[];
 for(const item of pending){
  const sql=await readFile(new URL(item.file,dir),'utf8');
  const response=await fetchImpl(API+'/projects/'+ref+'/database/query',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query:wrapMigration(sql,item.file)})});
  const text=await response.text();
  if(!response.ok){let message=text.slice(0,300);try{message=JSON.parse(text).message||message}catch{}throw Error('Migration '+item.file+' fehlgeschlagen ('+response.status+'): '+message)}
  done.push(item.version);log('angewendet: '+item.file);
 }
 await sqlQuery(ref,token,"notify pgrst, 'reload schema'",fetchImpl);
 log(`Fertig: ${done.length} eingespielt, PostgREST-Schema neu geladen.`);
 return {applied:done,pending:[],blocked};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dryRun=process.argv.includes('--dry-run');
 applyMigrations({token:process.env.SUPABASE_ACCESS_TOKEN,dir:new URL('../supabase/migrations/',import.meta.url),env:process.env,dryRun}).catch(error=>{console.error(error.message);process.exit(1)});
}
