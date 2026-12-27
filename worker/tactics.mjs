// Taktikbretter und Aufstellungen. Sichtbarkeit und Schreibrechte setzt die
// Datenbank durch (RLS); der Worker prüft Rollen, Mannschaften und Eingaben
// für verständliche Meldungen und einheitliche Antwortformen.
import {cloudContext,cloudQuery} from './storage.mjs';
import {isUuid} from '../shared/events.mjs';
import {normalizeBoardInput,normalizeLineupInput} from '../shared/tactics.mjs';

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const sameOrigin=request=>request.headers.get('origin')===new URL(request.url).origin;

const PLAYER_FORBIDDEN='Dieser Bereich ist Trainern vorbehalten.';
const TEAM_FORBIDDEN='Keine Berechtigung für diese Mannschaft.';
const NOT_FOUND='Eintrag nicht gefunden.';
const NOT_OWNER='Nur der Ersteller kann diesen Eintrag ändern.';
// Solange die Taktik-Migration nicht eingespielt ist, fehlt Tabelle oder Funktion.
const NOT_RELEASED='Taktik ist noch nicht freigeschaltet.';
const SAVE_FAILED='Taktik konnte nicht gespeichert werden. Bitte erneut versuchen.';
const BODY_LIMIT=20000;

const KINDS={
 boards:{table:'tactic_boards',payloadKey:'diagram',listKey:'boards',itemKey:'board',normalize:normalizeBoardInput},
 lineups:{table:'lineups',payloadKey:'slots',listKey:'lineups',itemKey:'lineup',normalize:normalizeLineupInput},
};

// Nur eigene Schlüssel: Pfade wie 'toString' dürfen nicht auf dem Prototyp landen.
function kindFor(path){
 if(!path.startsWith('/api/tactics/'))return null;
 const key=path.slice('/api/tactics/'.length);
 return Object.hasOwn(KINDS,key)?KINDS[key]:null;
}

const missingSchema=error=>['PGRST202','PGRST205','42P01','42883'].includes(error?.upstream?.code);

async function body(request){
 const raw=await request.text();
 if(raw.length>BODY_LIMIT)return {error:json({error:'Anfrage zu groß.'},413)};
 let value;
 try{value=JSON.parse(raw)}catch{return {error:json({error:'Ungültige Anfrage.'},400)}}
 if(!value||typeof value!=='object'||Array.isArray(value))return {error:json({error:'Ungültige Anfrage.'},400)};
 return {value};
}

function toItem(row,kind,ctx,teamNames){
 return {
  id:row.id,
  name:row.name,
  teamId:row.team_id??null,
  teamName:teamNames.get(row.team_id)??null,
  formation:row.formation,
  updatedAt:row.updated_at,
  createdBy:row.created_by,
  isOwner:row.created_by===ctx.user.id,
  pinned:!!row.pinned_at,
  pinnedAt:row.pinned_at??null,
 };
}

function toEntry(row,kind,ctx,teamNames){
 return {...toItem(row,kind,ctx,teamNames),[kind.payloadKey]:row[kind.payloadKey]};
}

function failure(error){
 if(missingSchema(error))return json({error:NOT_RELEASED,code:'unavailable'},503);
 if(error?.upstream?.code==='42501')return json({error:TEAM_FORBIDDEN},403);
 if(error?.upstream)console.error('tactics_api_failed',JSON.stringify({status:error.upstream.status,code:error.upstream.code,table:error.upstream.table}));
 else console.error('tactics_api_failed',JSON.stringify({message:typeof error?.message==='string'?error.message.slice(0,200):'unbekannt'}));
 return json({error:SAVE_FAILED},500);
}

const LIST_FIELDS='id,name,team_id,formation,updated_at,created_by,pinned_at';
const OWNER_FIELDS='id,created_by';

export async function tacticsApi(request){
 const url=new URL(request.url),method=request.method;
 try{
  if(!['GET','POST','PUT','PATCH','DELETE'].includes(method))return json({error:'Methode nicht erlaubt.'},405);
  const kind=kindFor(url.pathname);
  if(!kind)return json({error:'Nicht gefunden.'},404);
  if(method!=='GET'&&!sameOrigin(request))return json({error:'Anfrage nicht erlaubt.'},403);

  let ctx;
  try{ctx=await cloudContext(request)}
  catch(error){
   const message=error?.message||'Bitte anmelden.';
   return json({error:message},message==='Bitte anmelden.'?401:403);
  }
  if(ctx.role==='player')return json({error:PLAYER_FORBIDDEN},403);

  const [coached,workspaceTeams]=await Promise.all([
   cloudQuery(ctx,'team_members?user_id=eq.'+ctx.user.id+'&role=eq.coach&select=team_id'),
   cloudQuery(ctx,'teams?workspace_id=eq.'+ctx.workspaceId+'&select=id,name'),
  ]);
  const teamNames=new Map((workspaceTeams||[]).map(team=>[team.id,team.name]));
  const isAdmin=['owner','admin'].includes(ctx.role);
  const writable=new Set(isAdmin
   ?(workspaceTeams||[]).map(team=>team.id)
   :(coached||[]).map(row=>row.team_id).filter(id=>teamNames.has(id)));

  if(method==='GET'){
   const id=url.searchParams.get('id');
   if(id!==null&&id!==''){
    if(!isUuid(id))return json({error:'Ungültige Anfrage.'},400);
    const rows=await cloudQuery(ctx,kind.table+'?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+LIST_FIELDS+','+kind.payloadKey);
    if(!rows?.length)return json({error:NOT_FOUND},404);
    return json({[kind.itemKey]:toEntry(rows[0],kind,ctx,teamNames)});
   }
   const rows=await cloudQuery(ctx,kind.table+'?workspace_id=eq.'+ctx.workspaceId+'&select='+LIST_FIELDS+'&order=updated_at.desc');
   // Angeheftete zuerst, innerhalb der Gruppen die zuletzt geänderten.
   const sorted=(rows||[]).slice().sort((a,b)=>
    Number(!!b.pinned_at)-Number(!!a.pinned_at)
    ||(Date.parse(b.updated_at)||0)-(Date.parse(a.updated_at)||0));
   return json({[kind.listKey]:sorted.map(row=>toItem(row,kind,ctx,teamNames))});
  }

  if(method==='PATCH'){
   const id=url.searchParams.get('id');
   if(!isUuid(id))return json({error:'Ungültige Anfrage.'},400);
   const parsed=await body(request);
   if(parsed.error)return parsed.error;
   if(typeof parsed.value.pinned!=='boolean')return json({error:'Ungültige Anfrage.'},400);
   const rows=await cloudQuery(ctx,kind.table+'?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+OWNER_FIELDS);
   if(!rows?.length)return json({error:NOT_FOUND},404);
   if(rows[0].created_by!==ctx.user.id)return json({error:NOT_OWNER},403);
   const updated=await cloudQuery(ctx,kind.table+'?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId,'PATCH',{
    pinned_at:parsed.value.pinned?new Date().toISOString():null,
   });
   if(!updated?.length)return json({error:NOT_FOUND},404);
   return json({[kind.itemKey]:toEntry(updated[0],kind,ctx,teamNames)});
  }

  if(method==='DELETE'){
   const id=url.searchParams.get('id');
   if(!isUuid(id))return json({error:'Ungültige Anfrage.'},400);
   const rows=await cloudQuery(ctx,kind.table+'?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+OWNER_FIELDS);
   if(!rows?.length)return json({error:NOT_FOUND},404);
   if(rows[0].created_by!==ctx.user.id)return json({error:NOT_OWNER},403);
   await cloudQuery(ctx,kind.table+'?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId,'DELETE',undefined,'return=minimal');
   return json({ok:true});
  }

  // Ab hier: POST oder PUT mit JSON-Rumpf.
  const parsed=await body(request);
  if(parsed.error)return parsed.error;
  const b=parsed.value;
  const id=method==='PUT'?b.id:null;
  if(method==='PUT'&&!isUuid(id))return json({error:'Ungültige Anfrage.'},400);
  const input=kind.normalize(b);
  if(!input.ok)return json({error:input.error},400);
  const value=input.value;

  if(method==='PUT'){
   const rows=await cloudQuery(ctx,kind.table+'?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+OWNER_FIELDS);
   if(!rows?.length)return json({error:NOT_FOUND},404);
   if(rows[0].created_by!==ctx.user.id)return json({error:NOT_OWNER},403);
  }
  if(value.teamId!==null&&!writable.has(value.teamId))return json({error:TEAM_FORBIDDEN},403);

  const fields={name:value.name,team_id:value.teamId,formation:value.formation,[kind.payloadKey]:value[kind.payloadKey]};
  if(method==='POST'){
   const rows=await cloudQuery(ctx,kind.table,'POST',{workspace_id:ctx.workspaceId,created_by:ctx.user.id,...fields});
   if(!rows?.length)throw Error('insert returned no row');
   return json({[kind.itemKey]:toEntry(rows[0],kind,ctx,teamNames)});
  }
  const rows=await cloudQuery(ctx,kind.table+'?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId,'PATCH',{...fields,updated_at:new Date().toISOString()});
  if(!rows?.length)return json({error:NOT_FOUND},404);
  return json({[kind.itemKey]:toEntry(rows[0],kind,ctx,teamNames)});
 }catch(error){
  return failure(error);
 }
}
