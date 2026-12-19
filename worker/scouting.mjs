// Scouting-Beobachtungen (Datum, Gegner, Freitext).
// Grundlage: docs/scouting-beobachtungen-spezifikation.md §4.
// Die Datenbank setzt Rechte (RLS), Längen, Frist und Unveränderlichkeit durch;
// der Worker prüft dieselben Regeln zusätzlich für verständliche Meldungen.
import {cloudContext,cloudQuery,upstreamDetail} from './storage.mjs';
import {isUuid} from '../shared/events.mjs';
import {SCOUTING_SORTS,SCOUTING_QUERY_MAX,SCOUTING_QUERY_MESSAGE,SCOUTING_DATE_MESSAGE,validObservationInput} from '../shared/scouting.mjs';

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const sameOrigin=request=>request.headers.get('origin')===new URL(request.url).origin;

const NO_ACCESS='Scouting ist Trainern der Mannschaft und der Vereinsadministration vorbehalten.';
const NOT_FOUND='Beobachtung nicht gefunden oder abgelaufen.';
const TEAM_FORBIDDEN='Keine Berechtigung für diese Mannschaft.';
const SAVE_FAILED='Beobachtungen konnten nicht geladen oder gespeichert werden. Bitte erneut versuchen.';
// Solange die Scouting-Migration nicht eingespielt ist, fehlt Tabelle oder Funktion.
// Das ist kein Verbindungsfehler, sondern der bewusst noch dunkle Prototyp.
const NOT_RELEASED='Scouting ist noch nicht freigeschaltet.';
const missingSchema=error=>['PGRST202','PGRST205','42P01','42883'].includes(error?.upstream?.code);
const OBSERVATION_FIELDS='id,team_id,observed_on,opponent,note,created_by,created_at,updated_at,delete_after';

async function body(request,limit=8000){
 const raw=await request.text();
 if(raw.length>limit)return {error:json({error:'Anfrage zu groß.'},413)};
 let value;
 try{value=JSON.parse(raw)}catch{return {error:json({error:'Ungültige Anfrage.'},400)}}
 if(!value||typeof value!=='object'||Array.isArray(value))return {error:json({error:'Ungültige Anfrage.'},400)};
 return {value};
}

// Kalendertag unabhängig vom Treibertyp als JJJJ-MM-TT.
function dateOnly(value){
 if(typeof value==='string')return value.slice(0,10);
 if(value instanceof Date)return value.toISOString().slice(0,10);
 return null;
}

function toObservation(row,teamName){
 return {
  id:row.id,
  teamId:row.team_id,
  teamName:teamName??row.team_name??'Mannschaft',
  date:dateOnly(row.observed_on),
  opponent:row.opponent,
  note:row.note,
  createdBy:row.created_by??null,
  createdAt:row.created_at,
  updatedAt:row.updated_at,
  deleteAfter:row.delete_after,
 };
}

// Ein 403 der Datenbank nach bestandener Prüfung (etwa Rollenwechsel zwischen
// Prüfung und Schreiben) oder eine verletzte Datumsgrenze wird verständlich
// abgebildet; alles andere landet im allgemeinen Ladefehler.
function writeFailure(error){
 if(missingSchema(error))return json({error:NOT_RELEASED,code:'unavailable'},503);
 if(error?.upstream?.code==='42501')return json({error:NO_ACCESS},403);
 if(error?.upstream?.code==='23514')return json({error:SCOUTING_DATE_MESSAGE},400);
 throw error;
}

function queryText(url,key){
 const raw=url.searchParams.get(key);
 if(raw===null)return {ok:true,value:''};
 const value=raw.trim();
 if(value.length>SCOUTING_QUERY_MAX)return {ok:false,error:SCOUTING_QUERY_MESSAGE};
 return {ok:true,value};
}

function queryInt(url,key,{min,max,fallback}){
 if(!url.searchParams.has(key))return {ok:true,value:fallback};
 const raw=url.searchParams.get(key)??'';
 if(!/^\d+$/.test(raw))return {ok:false};
 const value=Number(raw);
 if(!Number.isInteger(value)||value<min||value>max)return {ok:false};
 return {ok:true,value};
}

export async function scoutingApi(request){
 const url=new URL(request.url),path=url.pathname;
 try{
  if(request.method!=='GET'&&request.method!=='POST')return json({error:'Methode nicht erlaubt.'},405);
  if(path!=='/api/scouting/observations'&&path!=='/api/scouting/observations/detail')return json({error:'Nicht gefunden.'},404);
  if(request.method==='POST'&&!sameOrigin(request))return json({error:'Anfrage nicht erlaubt.'},403);
  if(request.method==='POST'&&path!=='/api/scouting/observations')return json({error:'Nicht gefunden.'},404);

  let ctx;
  try{ctx=await cloudContext(request)}
  catch(error){
   const message=error?.message||'Bitte anmelden.';
   return json({error:message},message==='Bitte anmelden.'?401:403);
  }

  // Schreibrecht: Vereinsadministration oder coach-Zeile einer eigenen Mannschaft.
  // Die Vereinsrolle allein gewährt kein Recht (auch nicht 'player' mit coach-Zeile).
  const [coached,workspaceTeams]=await Promise.all([
   cloudQuery(ctx,'team_members?user_id=eq.'+ctx.user.id+'&role=eq.coach&select=team_id'),
   cloudQuery(ctx,'teams?workspace_id=eq.'+ctx.workspaceId+'&select=id,name'),
  ]);
  const teamIds=new Set(workspaceTeams.map(team=>team.id));
  const coachedIds=new Set(coached.map(row=>row.team_id).filter(id=>teamIds.has(id)));
  const isAdmin=['owner','admin'].includes(ctx.role);
  if(!isAdmin&&!coachedIds.size)return json({error:NO_ACCESS},403);
  const teams=(isAdmin?workspaceTeams:workspaceTeams.filter(team=>coachedIds.has(team.id)))
   .map(team=>({id:team.id,name:team.name}))
   .sort((a,b)=>a.name.localeCompare(b.name,'de'));
  const teamNames=new Map(workspaceTeams.map(team=>[team.id,team.name]));

  if(request.method==='GET'&&path==='/api/scouting/observations'){
   const q=queryText(url,'q');
   if(!q.ok)return json({error:q.error},400);
   const gegner=queryText(url,'gegner');
   if(!gegner.ok)return json({error:gegner.error},400);
   const rawTeam=url.searchParams.get('teamId');
   let teamId=null;
   if(rawTeam!==null&&rawTeam!==''){
    if(!isUuid(rawTeam))return json({error:'Ungültige Mannschaft.'},400);
    teamId=rawTeam;
   }
   const sort=url.searchParams.has('sort')?url.searchParams.get('sort'):'datum_ab';
   if(!SCOUTING_SORTS.includes(sort))return json({error:'Ungültige Sortierung.'},400);
   const limit=queryInt(url,'limit',{min:1,max:100,fallback:50});
   const offset=queryInt(url,'offset',{min:0,max:100000,fallback:0});
   if(!limit.ok||!offset.ok)return json({error:'Ungültige Seitenangabe.'},400);
   const rows=await cloudQuery(ctx,'rpc/search_scouting_observations','POST',{
    wid:ctx.workspaceId,search:q.value,opponent:gegner.value,team:teamId,sort,
    page_offset:offset.value,page_limit:limit.value,
   });
   return json({
    role:ctx.role,teams,observations:(rows||[]).map(row=>toObservation(row,row.team_name)),
    limit:limit.value,offset:offset.value,
    nextOffset:(rows||[]).length===limit.value?offset.value+limit.value:null,
   });
  }

  if(request.method==='GET'&&path==='/api/scouting/observations/detail'){
   const id=url.searchParams.get('id');
   if(!isUuid(id))return json({error:'Ungültige Beobachtung.'},400);
   const now=encodeURIComponent(new Date().toISOString());
   const rows=await cloudQuery(ctx,'scouting_observations?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&delete_after=gt.'+now+'&select='+OBSERVATION_FIELDS);
   if(!rows?.length)return json({error:NOT_FOUND},404);
   const row=rows[0];
   return json({observation:toObservation(row,teamNames.get(row.team_id))});
  }

  // Ab hier: POST /api/scouting/observations {action}
  const parsed=await body(request);
  if(parsed.error)return parsed.error;
  const b=parsed.value;
  if(!['create','update','delete'].includes(b.action))return json({error:'Unbekannte Aktion.'},400);

  if(b.action==='create'){
   // Mannschaft bestimmen: teamId angegeben → muss schreibbar sein; sonst die
   // einzige schreibbare Mannschaft; mehrere → Auswahl nötig; keine → Hinweis.
   let teamId;
   if(b.teamId!==undefined&&b.teamId!==null){
    if(!isUuid(b.teamId))return json({error:'Ungültige Mannschaft.'},400);
    if(!teams.some(team=>team.id===b.teamId))return json({error:TEAM_FORBIDDEN},403);
    teamId=b.teamId;
   }else if(teams.length===1)teamId=teams[0].id;
   else if(teams.length>1)return json({error:'Bitte eine Mannschaft wählen.'},400);
   else return json({error:'Bitte zuerst eine Mannschaft anlegen.'},400);

   const input=validObservationInput(b,{mode:'create'});
   if(!input.ok)return json({error:input.error},400);
   const payload={
    workspace_id:ctx.workspaceId,team_id:teamId,created_by:ctx.user.id,
    opponent:input.opponent,note:input.note,
    // Fehlt date, greift der DB-Default (heute, Europe/Berlin).
    ...(input.date!==undefined?{observed_on:input.date}:{}),
   };
   let rows;
   try{rows=await cloudQuery(ctx,'scouting_observations','POST',payload)}catch(error){return writeFailure(error)}
   if(!rows?.length)throw Error('insert returned no row');
   return json({observation:toObservation(rows[0],teamNames.get(teamId))});
  }

  if(b.action==='update'){
   if(!isUuid(b.id))return json({error:'Ungültige Beobachtung.'},400);
   const input=validObservationInput(b,{mode:'update'});
   if(!input.ok)return json({error:input.error},400);
   const now=encodeURIComponent(new Date().toISOString());
   // team_id, created_by, created_at und delete_after werden nicht übertragen.
   let rows;
   try{
    rows=await cloudQuery(ctx,'scouting_observations?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId+'&delete_after=gt.'+now,'PATCH',{
     observed_on:input.date,opponent:input.opponent,note:input.note,
    });
   }catch(error){return writeFailure(error)}
   if(!rows?.length)return json({error:NOT_FOUND},404);
   const row=rows[0];
   return json({observation:toObservation(row,teamNames.get(row.team_id))});
  }

  // delete: erst Sichtbarkeit prüfen (404 bei fremd/abgelaufen), dann hart löschen.
  if(!isUuid(b.id))return json({error:'Ungültige Beobachtung.'},400);
  const now=encodeURIComponent(new Date().toISOString());
  const visible=await cloudQuery(ctx,'scouting_observations?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId+'&delete_after=gt.'+now+'&select=id');
  if(!visible?.length)return json({error:NOT_FOUND},404);
  try{await cloudQuery(ctx,'scouting_observations?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId,'DELETE',undefined,'return=minimal')}
  catch(error){return writeFailure(error)}
  return json({ok:true});
 }catch(error){
  if(missingSchema(error))return json({error:NOT_RELEASED,code:'unavailable'},503);
  if(error?.upstream)console.error('scouting_api_failed',JSON.stringify({status:error.upstream.status,code:error.upstream.code,table:error.upstream.table}));
  return json({error:SAVE_FAILED+upstreamDetail(error)},503);
 }
}
