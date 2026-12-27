// Scouting: Spielerprofil und datierte Notizen. Sichtbarkeit und Schreibrechte
// setzt die Datenbank durch (RLS); der Worker prüft Rollen, Mannschaften und
// Eingaben für verständliche Meldungen und einheitliche Antwortformen.
import {cloudContext,cloudQuery} from './storage.mjs';
import {isUuid} from '../shared/events.mjs';
import {
 normalizePlayerInput,normalizeNoteInput,
 SCOUTING_STATUSES,SCOUTING_QUERY_MAX,SCOUTING_QUERY_MESSAGE,
} from '../shared/scouting.mjs';

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const sameOrigin=request=>request.headers.get('origin')===new URL(request.url).origin;

const PLAYER_FORBIDDEN='Dieser Bereich ist Trainern vorbehalten.';
const TEAM_FORBIDDEN='Keine Berechtigung für diese Mannschaft.';
const NOT_OWNER='Nur der Ersteller kann diesen Eintrag ändern.';
const PLAYER_NOT_FOUND='Spieler nicht gefunden.';
const NOTE_NOT_FOUND='Notiz nicht gefunden.';
// Solange die Scouting-Migration nicht eingespielt ist, fehlt Tabelle oder Funktion.
const NOT_RELEASED='Scouting ist noch nicht freigeschaltet.';
const SAVE_FAILED='Scouting konnte nicht geladen oder gespeichert werden. Bitte erneut versuchen.';
const BODY_LIMIT=20000;

const PLAYER_FIELDS='id,workspace_id,created_by,shared_team_id,name,birth_year,position,foot,height_cm,current_club,current_team,phone,email,social_media,status,rating,source,created_at,updated_at';
const LIST_FIELDS='id,created_by,shared_team_id,name,birth_year,position,current_club,current_team,status,rating,updated_at';
const NOTE_FIELDS='id,player_id,observed_on,opponent,note,created_by,created_at,updated_at';
const OWNER_FIELDS='id,created_by';
const NOTE_OWNER_FIELDS='id,player_id,created_by';

const missingSchema=error=>['PGRST202','PGRST205','42P01','42883'].includes(error?.upstream?.code);

async function body(request){
 const raw=await request.text();
 if(new TextEncoder().encode(raw).length>BODY_LIMIT)return {error:json({error:'Anfrage zu groß.'},413)};
 let value;
 try{value=JSON.parse(raw)}catch{return {error:json({error:'Ungültige Anfrage.'},400)}}
 if(!value||typeof value!=='object'||Array.isArray(value))return {error:json({error:'Ungültige Anfrage.'},400)};
 return {value};
}

function queryText(url,key){
 const raw=url.searchParams.get(key);
 if(raw===null)return {ok:true,value:''};
 const value=raw.trim();
 if(value.length>SCOUTING_QUERY_MAX)return {ok:false,error:SCOUTING_QUERY_MESSAGE};
 return {ok:true,value};
}

// Kalendertag unabhängig vom Treibertyp als JJJJ-MM-TT.
function dateOnly(value){
 if(typeof value==='string')return value.slice(0,10);
 if(value instanceof Date)return value.toISOString().slice(0,10);
 return null;
}

function toPlayer(row,{teamNames,userId}){
 return {
  id:row.id,
  workspaceId:row.workspace_id??null,
  createdBy:row.created_by??null,
  sharedTeamId:row.shared_team_id??null,
  sharedTeamName:teamNames.get(row.shared_team_id)??null,
  name:row.name,
  birthYear:row.birth_year??null,
  position:row.position,
  foot:row.foot,
  heightCm:row.height_cm??null,
  currentClub:row.current_club,
  currentTeam:row.current_team,
  phone:row.phone,
  email:row.email,
  socialMedia:row.social_media,
  status:row.status,
  rating:row.rating??null,
  source:row.source,
  createdAt:row.created_at,
  updatedAt:row.updated_at,
  isOwner:row.created_by===userId,
 };
}

function toListItem(row,{teamNames,userId}){
 const player=toPlayer(row,{teamNames,userId});
 return {
  id:player.id,
  name:player.name,
  birthYear:player.birthYear,
  position:player.position,
  currentClub:player.currentClub,
  currentTeam:player.currentTeam,
  status:player.status,
  rating:player.rating,
  sharedTeamId:player.sharedTeamId,
  sharedTeamName:player.sharedTeamName,
  isOwner:player.isOwner,
  updatedAt:player.updatedAt,
 };
}

function toNote(row){
 return {
  id:row.id,
  playerId:row.player_id,
  date:dateOnly(row.observed_on),
  opponent:row.opponent,
  note:row.note,
  createdBy:row.created_by,
  createdAt:row.created_at,
  updatedAt:row.updated_at,
 };
}

// API-Felder aus normalizePlayerInput als snake_case-Spalten für die Datenbank.
function playerColumns(value){
 return {
  name:value.name,
  birth_year:value.birthYear,
  position:value.position,
  foot:value.foot,
  height_cm:value.heightCm,
  current_club:value.currentClub,
  current_team:value.currentTeam,
  phone:value.phone,
  email:value.email,
  social_media:value.socialMedia,
  status:value.status,
  rating:value.rating,
  source:value.source,
  shared_team_id:value.sharedTeamId,
 };
}

function failure(error){
 if(missingSchema(error))return json({error:NOT_RELEASED,code:'unavailable'},503);
 if(error?.upstream?.code==='42501')return json({error:TEAM_FORBIDDEN},403);
 if(error?.upstream)console.error('scouting_api_failed',JSON.stringify({status:error.upstream.status,code:error.upstream.code,table:error.upstream.table}));
 else console.error('scouting_api_failed',JSON.stringify({message:typeof error?.message==='string'?error.message.slice(0,200):'unbekannt'}));
 return json({error:SAVE_FAILED},500);
}

export async function scoutingApi(request){
 const url=new URL(request.url),method=request.method,path=url.pathname;
 try{
  if(!['GET','POST','PUT','DELETE'].includes(method))return json({error:'Methode nicht erlaubt.'},405);
  if(path!=='/api/scouting/players'&&path!=='/api/scouting/notes')return json({error:'Nicht gefunden.'},404);
  if(path==='/api/scouting/notes'&&method==='GET')return json({error:'Methode nicht erlaubt.'},405);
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

  if(path==='/api/scouting/players'){
   if(method==='GET'){
    const id=url.searchParams.get('id');
    if(id!==null&&id!==''){
     if(!isUuid(id))return json({error:'Ungültige Anfrage.'},400);
     const rows=await cloudQuery(ctx,'scouting_players?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+PLAYER_FIELDS);
     if(!rows?.length)return json({error:PLAYER_NOT_FOUND},404);
     const notes=await cloudQuery(ctx,'scouting_notes?player_id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+NOTE_FIELDS+'&order=observed_on.desc,created_at.desc');
     return json({player:{...toPlayer(rows[0],{teamNames,userId:ctx.user.id}),notes:(notes||[]).map(toNote)}});
    }
    const q=queryText(url,'q');
    if(!q.ok)return json({error:q.error},400);
    const status=url.searchParams.get('status');
    let statusFilter='';
    if(status!==null&&status!==''){
     if(!SCOUTING_STATUSES.includes(status))return json({error:'Ungültiger Status.'},400);
     statusFilter=status;
    }
    const rows=await cloudQuery(ctx,'scouting_players?workspace_id=eq.'+ctx.workspaceId+'&select='+LIST_FIELDS+'&order=updated_at.desc');
    let players=(rows||[]).map(row=>toListItem(row,{teamNames,userId:ctx.user.id}));
    if(statusFilter)players=players.filter(player=>player.status===statusFilter);
    if(q.value){
     const needle=q.value.toLocaleLowerCase('de-DE');
     const hits=text=>typeof text==='string'&&text.toLocaleLowerCase('de-DE').includes(needle);
     players=players.filter(player=>hits(player.name)||hits(player.currentClub)||hits(player.position)||hits(player.currentTeam));
    }
    return json({players});
   }

   if(method==='DELETE'){
    const id=url.searchParams.get('id');
    if(!isUuid(id))return json({error:'Ungültige Anfrage.'},400);
    const rows=await cloudQuery(ctx,'scouting_players?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+OWNER_FIELDS);
    if(!rows?.length)return json({error:PLAYER_NOT_FOUND},404);
    if(rows[0].created_by!==ctx.user.id)return json({error:NOT_OWNER},403);
    await cloudQuery(ctx,'scouting_players?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId,'DELETE',undefined,'return=minimal');
    return json({ok:true});
   }

   // POST oder PUT Spieler mit JSON-Rumpf.
   const parsed=await body(request);
   if(parsed.error)return parsed.error;
   const b=parsed.value;
   const id=method==='PUT'?b.id:null;
   if(method==='PUT'&&!isUuid(id))return json({error:'Ungültige Anfrage.'},400);
   const input=normalizePlayerInput(b);
   if(!input.ok)return json({error:input.error},400);
   const value=input.value;

   if(method==='PUT'){
    const rows=await cloudQuery(ctx,'scouting_players?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+OWNER_FIELDS);
    if(!rows?.length)return json({error:PLAYER_NOT_FOUND},404);
    if(rows[0].created_by!==ctx.user.id)return json({error:NOT_OWNER},403);
   }
   if(value.sharedTeamId!==null&&!writable.has(value.sharedTeamId))return json({error:TEAM_FORBIDDEN},403);

   const fields=playerColumns(value);
   if(method==='POST'){
    const rows=await cloudQuery(ctx,'scouting_players','POST',{workspace_id:ctx.workspaceId,created_by:ctx.user.id,...fields});
    if(!rows?.length)throw Error('insert returned no row');
    return json({player:toPlayer(rows[0],{teamNames,userId:ctx.user.id})});
   }
   const rows=await cloudQuery(ctx,'scouting_players?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId,'PATCH',{...fields,updated_at:new Date().toISOString()});
   if(!rows?.length)return json({error:PLAYER_NOT_FOUND},404);
   return json({player:toPlayer(rows[0],{teamNames,userId:ctx.user.id})});
  }

  // /api/scouting/notes: POST, PUT, DELETE.
  if(method==='POST'){
   const parsed=await body(request);
   if(parsed.error)return parsed.error;
   const b=parsed.value;
   const playerId=b.playerId;
   if(!isUuid(playerId))return json({error:'Ungültige Anfrage.'},400);
   const players=await cloudQuery(ctx,'scouting_players?id=eq.'+playerId+'&workspace_id=eq.'+ctx.workspaceId+'&select='+OWNER_FIELDS);
   if(!players?.length)return json({error:PLAYER_NOT_FOUND},404);
   if(players[0].created_by!==ctx.user.id)return json({error:NOT_OWNER},403);
   const input=normalizeNoteInput(b,{mode:'create'});
   if(!input.ok)return json({error:input.error},400);
   const payload={
    workspace_id:ctx.workspaceId,player_id:playerId,created_by:ctx.user.id,
    opponent:input.value.opponent,note:input.value.note,
    // Fehlt date, greift der DB-Default (heute, Europe/Berlin).
    ...(input.value.date!==undefined?{observed_on:input.value.date}:{}),
   };
   const rows=await cloudQuery(ctx,'scouting_notes','POST',payload);
   if(!rows?.length)throw Error('insert returned no row');
   return json({note:toNote(rows[0])});
  }

  if(method==='PUT'){
   const parsed=await body(request);
   if(parsed.error)return parsed.error;
   const b=parsed.value;
   if(!isUuid(b.id))return json({error:'Ungültige Anfrage.'},400);
   const notes=await cloudQuery(ctx,'scouting_notes?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+NOTE_OWNER_FIELDS);
   if(!notes?.length)return json({error:NOTE_NOT_FOUND},404);
   if(notes[0].created_by!==ctx.user.id)return json({error:NOT_OWNER},403);
   const input=normalizeNoteInput(b,{mode:'update'});
   if(!input.ok)return json({error:input.error},400);
   const rows=await cloudQuery(ctx,'scouting_notes?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId,'PATCH',{
    observed_on:input.value.date,opponent:input.value.opponent,note:input.value.note,
    updated_at:new Date().toISOString(),
   });
   if(!rows?.length)return json({error:NOTE_NOT_FOUND},404);
   return json({note:toNote(rows[0])});
  }

  // DELETE Notiz.
  const id=url.searchParams.get('id');
  if(!isUuid(id))return json({error:'Ungültige Anfrage.'},400);
  const notes=await cloudQuery(ctx,'scouting_notes?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+NOTE_OWNER_FIELDS);
  if(!notes?.length)return json({error:NOTE_NOT_FOUND},404);
  if(notes[0].created_by!==ctx.user.id)return json({error:NOT_OWNER},403);
  await cloudQuery(ctx,'scouting_notes?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId,'DELETE',undefined,'return=minimal');
  return json({ok:true});
 }catch(error){
  return failure(error);
 }
}
