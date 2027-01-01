// Lesewerkzeuge des Co-Trainers. Jede Abfrage laeuft mit dem Nutzer-Token
// ueber cloudQuery (RLS gilt) und ist auf ctx.workspaceId gebunden. Es gibt
// keine Schreibwerkzeuge.
import {cloudQuery,loadCatalog} from './storage.mjs';
import {selectExercises} from './catalog.mjs';
import {can} from '../shared/permissions.mjs';
import {isUuid,isoInstant} from '../shared/events.mjs';
import {EXERCISE_TOPICS} from '../shared/exercise-schema.mjs';

const INVALID='Ungültige Anfrage.';
const FORBIDDEN='Keine Berechtigung.';
const UNKNOWN_TOOL='Unbekanntes Werkzeug.';
const LOAD_FAILED='Daten konnten nicht geladen werden.';
const AGE_GROUPS=['U9','U11','U13','U15','U17 / U19','Senioren'];
const DAY=86400000;
const EVENT_LIST_DEFAULT_WEEKS=8;
const SCOUTING_LIST_FIELDS='id,created_by,shared_team_id,name,birth_year,position,current_club,current_team,status,rating,updated_at';
const SCOUTING_DETAIL_FIELDS='id,created_by,shared_team_id,name,birth_year,position,foot,height_cm,current_club,current_team,phone,email,social_media,status,rating,source,created_at,updated_at';

/** @param {any} value */
function isPlainObject(value){return !!value&&typeof value==='object'&&!Array.isArray(value)}

const TEAM_ID={type:'string',description:'Kennung der Mannschaft (UUID).'};

// Basisliste in der Reihenfolge, in der das Modell sie sieht.
const TOOL_DEFINITIONS=[
 {type:'function',name:'get_club',description:'Verein mit den Mannschaften, der eigenen Rolle je Mannschaft und der Anzahl der Spieler.',parameters:{type:'object',properties:{},additionalProperties:false}},
 {type:'function',name:'get_roster',description:'Kader einer Mannschaft mit Name, Teamrolle und E-Mail (ohne Telefonnummern, ohne gelöschte Personen).',parameters:{type:'object',properties:{teamId:TEAM_ID},required:['teamId'],additionalProperties:false}},
 {type:'function',name:'list_events',description:'Kommende Termine (Training, Spiel, Sonstiges) mit Antwortzahlen der Spieler; Zeitraum optional, Standard sind die nächsten 8 Wochen.',parameters:{type:'object',properties:{teamId:TEAM_ID,from:{type:'string',description:'Beginn des Zeitraums als ISO-Zeitpunkt.'},to:{type:'string',description:'Ende des Zeitraums als ISO-Zeitpunkt.'}},additionalProperties:false}},
 {type:'function',name:'get_event',description:'Ein Termin mit Antworten der Personen, verknüpfter Aufstellung/Taktik und dem eigenen Trainingsplan.',parameters:{type:'object',properties:{eventId:{type:'string',description:'Kennung des Termins (UUID).'}},required:['eventId'],additionalProperties:false}},
 {type:'function',name:'list_plans',description:'Trainingspläne des Vereins (Titel, Ziel, Dauer, Mannschaft), optional für eine Mannschaft.',parameters:{type:'object',properties:{teamId:TEAM_ID,limit:{type:'integer',minimum:1,maximum:20,description:'Höchstzahl der Pläne (Standard 10).'}},additionalProperties:false}},
 {type:'function',name:'get_plan',description:'Ein Trainingsplan mit allen Blöcken und Übungen.',parameters:{type:'object',properties:{planId:{type:'string',description:'Kennung des Plans (UUID).'}},required:['planId'],additionalProperties:false}},
 {type:'function',name:'search_exercises',description:'Sucht passende Übungen im Katalog nach Stichwort, Schwerpunkt, Altersgruppe und Gruppengröße.',parameters:{type:'object',properties:{query:{type:'string',description:'Stichwörter zum Inhalt.'},topic:{type:'string',enum:EXERCISE_TOPICS,description:'Schwerpunkt der Übung.'},age:{type:'string',enum:AGE_GROUPS,description:'Altersgruppe (Standard U15).'},players:{type:'integer',minimum:6,maximum:24,description:'Zahl der Spieler (Standard 12).'}},additionalProperties:false}},
 {type:'function',name:'get_exercise',description:'Eine Übung aus dem Katalog mit allen Angaben.',parameters:{type:'object',properties:{id:{type:'string',description:'Kennung der Übung.'}},required:['id'],additionalProperties:false}},
 {type:'function',name:'get_tactics',description:'Taktikbretter und Aufstellungen einer Mannschaft; mit id und kind der komplette Eintrag.',parameters:{type:'object',properties:{teamId:TEAM_ID,id:{type:'string',description:'Kennung des Eintrags (UUID).'},kind:{type:'string',enum:['board','lineup'],description:'board für ein Taktikbrett, lineup für eine Aufstellung.'}},additionalProperties:false}},
 {type:'function',name:'list_scouting',description:'Scouting-Spieler (Basisdaten, ohne Kontakt); mit id die Details samt Notizen.',parameters:{type:'object',properties:{query:{type:'string',description:'Suchwort für Name, Verein oder Mannschaft.'},id:{type:'string',description:'Kennung des Spielers (UUID) für Details.'}},additionalProperties:false}},
];
const TOOL_NAMES=TOOL_DEFINITIONS.map(tool=>tool.name);

/**
 * Werkzeugliste fuer den Modellaufruf. `get_tactics` und `list_scouting`
 * erscheinen nur, wenn die Person die passenden Rechte hat.
 * @param {any} access Zugriffsprofil (Vereinsrolle plus Mannschaften)
 * @returns {Array<{type:string,name:string,description:string,parameters:any}>}
 */
export function coachToolSchemasFor(access){
 const allowed=tool=>{
  if(tool.name==='get_tactics')return can(access,'tactics.write');
  if(tool.name==='list_scouting')return can(access,'scouting.write');
  return true;
 };
 return TOOL_DEFINITIONS.filter(allowed).map(tool=>({...tool,parameters:{...tool.parameters}}));
}

function optionalUuid(value){
 if(value===undefined||value===null||value==='')return {present:false,valid:true};
 return {present:true,valid:isUuid(value)};
}

async function getClub(ctx,access){
 const [workspaces,teams]=await Promise.all([
  cloudQuery(ctx,'workspaces?id=eq.'+ctx.workspaceId+'&select=name'),
  cloudQuery(ctx,'teams?workspace_id=eq.'+ctx.workspaceId+'&select=id,name&order=name.asc'),
 ]);
 const list=teams||[];
 const ids=new Set(list.map(team=>team.id));
 const members=ids.size?await cloudQuery(ctx,'rpc/workspace_roster','POST',{wid:ctx.workspaceId}):[];
 const counts=new Map();
 for(const row of members||[]){
  if(row.deleted||row.team_role!=='player'||!ids.has(row.team_id))continue;
  counts.set(row.team_id,(counts.get(row.team_id)||0)+1);
 }
 const roles=new Map((access?.teams||[]).map(team=>[team.teamId,team.role??null]));
 return {
  name:workspaces?.[0]?.name??'',
  teams:list.map(team=>({id:team.id,name:team.name,myRole:roles.get(team.id)??null,playerCount:counts.get(team.id)||0})),
 };
}

async function getRoster(ctx,args){
 const teamId=args.teamId;
 if(!isUuid(teamId))return {error:INVALID};
 const team=await cloudQuery(ctx,'teams?id=eq.'+teamId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id');
 if(!team?.length)return {error:'Mannschaft nicht gefunden.'};
 const rows=await cloudQuery(ctx,'rpc/workspace_roster','POST',{wid:ctx.workspaceId});
 return {
  teamId,
  members:(rows||[]).filter(row=>row.team_id===teamId&&!row.deleted).map(row=>({
   name:row.name,teamRole:row.team_role,email:row.email||null,
  })),
 };
}

async function listEvents(ctx,args){
 const now=Date.now();
 const rawFrom=args.from===undefined||args.from===null||args.from===''?new Date(now).toISOString():isoInstant(args.from);
 const rawTo=args.to===undefined||args.to===null||args.to===''?new Date(now+EVENT_LIST_DEFAULT_WEEKS*7*DAY).toISOString():isoInstant(args.to);
 if(!rawFrom||!rawTo||Date.parse(rawFrom)>=Date.parse(rawTo))return {error:INVALID};
 const team=optionalUuid(args.teamId);
 if(team.present&&!team.valid)return {error:INVALID};
 const query='events?workspace_id=eq.'+ctx.workspaceId
  +(team.present?'&team_id=eq.'+args.teamId:'')
  +'&cancelled_at=is.null&starts_at=gte.'+encodeURIComponent(rawFrom)+'&starts_at=lt.'+encodeURIComponent(rawTo)
  +'&select=id,team_id,title,kind,starts_at,ends_at,opponent,is_home,competition,match_number,training_plan_id&order=starts_at.asc&limit=50';
 const events=await cloudQuery(ctx,query);
 const list=events||[];
 if(!list.length)return {events:[]};
 const ids=list.map(event=>event.id);
 const [responses,roster]=await Promise.all([
  cloudQuery(ctx,'event_responses?event_id=in.('+ids.join(',')+')&select=event_id,user_id,status'),
  cloudQuery(ctx,'rpc/workspace_roster','POST',{wid:ctx.workspaceId}),
 ]);
 // Nur Spieler zaehlen: Trainerantworten und geloeschte Konten bleiben aussen vor.
 const playersByTeam=new Map();
 for(const person of roster||[]){
  if(person.team_role!=='player'||person.deleted)continue;
  if(!playersByTeam.has(person.team_id))playersByTeam.set(person.team_id,new Set());
  playersByTeam.get(person.team_id).add(person.user_id);
 }
 return {
  events:list.map(row=>{
   const players=playersByTeam.get(row.team_id)||new Set();
   const counts={accepted:0,declined:0,maybe:0,open:0,total:players.size};
   const answered=new Set();
   for(const response of responses||[]){
    if(response.event_id!==row.id||!players.has(response.user_id))continue;
    answered.add(response.user_id);
    if(response.status==='accepted'||response.status==='declined'||response.status==='maybe')counts[response.status]++;
   }
   counts.open=players.size-answered.size;
   return {
    id:row.id,teamId:row.team_id,title:row.title,kind:row.kind,
    startsAt:row.starts_at,endsAt:row.ends_at,
    opponent:row.opponent||'',isHome:row.is_home??null,competition:row.competition||'',matchNumber:row.match_number||'',
    hasPlan:Boolean(row.training_plan_id),counts,
   };
  }),
 };
}

async function getEvent(ctx,args){
 const eventId=args.eventId;
 if(!isUuid(eventId))return {error:INVALID};
 const rows=await cloudQuery(ctx,'events?id=eq.'+eventId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,team_id,title,kind,starts_at,ends_at,location,notes,opponent,is_home,competition,match_number,training_plan_id,tactic_board_id,lineup_id');
 if(!rows?.length)return {error:'Termin nicht gefunden.'};
 const row=rows[0];
 const [responses,roster,lineup,board,plan]=await Promise.all([
  cloudQuery(ctx,'event_responses?event_id=eq.'+eventId+'&select=user_id,status,note'),
  cloudQuery(ctx,'rpc/workspace_roster','POST',{wid:ctx.workspaceId}),
  row.lineup_id?cloudQuery(ctx,'lineups?id=eq.'+row.lineup_id+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,name'):[],
  row.tactic_board_id?cloudQuery(ctx,'tactic_boards?id=eq.'+row.tactic_board_id+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,name'):[],
  row.training_plan_id?cloudQuery(ctx,'training_plans?id=eq.'+row.training_plan_id+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,payload'):[],
 ]);
 const names=new Map((roster||[])
  .filter(person=>person.team_id===row.team_id&&!person.deleted&&person.team_role==='player')
  .map(person=>[person.user_id,person.name]));
 const boardRow=board?.[0],lineupRow=lineup?.[0],planRow=plan?.[0];
 return {
  id:row.id,teamId:row.team_id,title:row.title,kind:row.kind,
  startsAt:row.starts_at,endsAt:row.ends_at,location:row.location||'',notes:row.notes||'',
  opponent:row.opponent||'',isHome:row.is_home??null,competition:row.competition||'',matchNumber:row.match_number||'',
  responses:(responses||[]).filter(response=>names.has(response.user_id)).map(response=>({
   name:names.get(response.user_id),status:response.status,note:response.note||'',
  })),
  lineup:lineupRow?{id:lineupRow.id,name:lineupRow.name}:null,
  tacticBoard:boardRow?{id:boardRow.id,name:boardRow.name}:null,
  plan:planRow?{id:planRow.id,title:typeof planRow.payload?.plan?.title==='string'?planRow.payload.plan.title:'Eigene Einheit'}:null,
 };
}

async function listPlans(ctx,args){
 const team=optionalUuid(args.teamId);
 if(team.present&&!team.valid)return {error:INVALID};
 const limit=Number.isInteger(args.limit)&&args.limit>0?Math.min(20,args.limit):10;
 const rows=await cloudQuery(ctx,'training_plans?workspace_id=eq.'+ctx.workspaceId+'&select=id,payload,updated_at,team_id&order=updated_at.desc&limit=50');
 const filtered=(rows||[]).filter(row=>!team.present||row.team_id===args.teamId).slice(0,limit);
 return {
  plans:filtered.map(row=>{
   const title=typeof row.payload?.plan?.title==='string'?row.payload.plan.title:'Eigene Einheit';
   return {
    id:row.id,title,
    minutes:row.payload?.criteria?.minutes??null,
    goal:row.payload?.criteria?.goal??'',
    updatedAt:row.updated_at,teamId:row.team_id??null,name:title,
   };
  }),
 };
}

async function getPlan(ctx,args){
 const planId=args.planId;
 if(!isUuid(planId))return {error:INVALID};
 const rows=await cloudQuery(ctx,'training_plans?id=eq.'+planId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,payload,team_id,updated_at');
 if(!rows?.length)return {error:'Diese Einheit ist nicht mehr vorhanden.'};
 return {id:rows[0].id,record:rows[0].payload,teamId:rows[0].team_id??null};
}

async function searchExercises(ctx,args){
 const query=typeof args.query==='string'?args.query.trim().slice(0,200):'';
 const topic=typeof args.topic==='string'?args.topic.trim():'';
 if(topic&&!EXERCISE_TOPICS.includes(topic))return {exercises:[]};
 const age=AGE_GROUPS.includes(args.age)?args.age:'U15';
 const rawPlayers=typeof args.players==='number'?args.players:typeof args.players==='string'&&args.players.trim()?Number(args.players):NaN;
 const players=Number.isFinite(rawPlayers)?Math.min(24,Math.max(6,Math.round(rawPlayers))):12;
 const criteria={age,players,goal:topic||query,notes:query,material:'',space:''};
 const catalog=await loadCatalog(ctx);
 return {
  exercises:selectExercises(criteria,catalog).slice(0,8).map(entry=>({
   id:entry.id,title:entry.title,topic:entry.topic,phase:entry.phase,duration:entry.duration,
   playersMin:entry.playersMin,playersMax:entry.playersMax,ageMin:entry.ageMin,ageMax:entry.ageMax,
  })),
 };
}

async function getExercise(ctx,args){
 const id=typeof args.id==='string'?args.id.trim():'';
 if(!id)return {error:INVALID};
 const catalog=await loadCatalog(ctx);
 const entry=catalog.find(item=>item.id===id);
 return entry||{error:'Übung nicht gefunden.'};
}

async function getTactics(ctx,args){
 const team=optionalUuid(args.teamId);
 if(team.present&&!team.valid)return {error:INVALID};
 if(args.id!==undefined&&args.id!==null&&args.id!==''){
  if(args.kind!=='board'&&args.kind!=='lineup')return {error:INVALID};
  if(!isUuid(args.id))return {error:INVALID};
  // Bretter speichern ihre Zeichnung unter diagram, Aufstellungen ihre Plaetze unter slots.
  const source=args.kind==='board'?{table:'tactic_boards',column:'diagram'}:{table:'lineups',column:'slots'};
  const rows=await cloudQuery(ctx,source.table+'?id=eq.'+args.id+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,name,'+source.column);
  if(!rows?.length)return {error:'Eintrag nicht gefunden.'};
  return {id:rows[0].id,name:rows[0].name,payload:rows[0][source.column]};
 }
 const scope='workspace_id=eq.'+ctx.workspaceId+(team.present?'&team_id=eq.'+args.teamId:'');
 const [boards,lineups]=await Promise.all([
  cloudQuery(ctx,'tactic_boards?'+scope+'&select=id,name,updated_at'),
  cloudQuery(ctx,'lineups?'+scope+'&select=id,name,updated_at'),
 ]);
 return {
  boards:(boards||[]).map(row=>({id:row.id,name:row.name})),
  lineups:(lineups||[]).map(row=>({id:row.id,name:row.name})),
 };
}

function scoutingPlayer(row,detail){
 const player={
  id:row.id,createdBy:row.created_by??null,sharedTeamId:row.shared_team_id??null,name:row.name,
  birthYear:row.birth_year??null,position:row.position??'',currentClub:row.current_club??'',currentTeam:row.current_team??'',
  status:row.status??'',rating:row.rating??null,updatedAt:row.updated_at??null,
 };
 if(detail)Object.assign(player,{
  foot:row.foot??'',heightCm:row.height_cm??null,phone:row.phone??'',email:row.email??'',
  socialMedia:row.social_media??'',source:row.source??'',createdAt:row.created_at??null,
 });
 return player;
}

async function listScouting(ctx,args){
 if(args.id!==undefined&&args.id!==null&&args.id!==''){
  if(!isUuid(args.id))return {error:INVALID};
  const players=await cloudQuery(ctx,'scouting_players?id=eq.'+args.id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+SCOUTING_DETAIL_FIELDS);
  if(!players?.length)return {error:'Spieler nicht gefunden.'};
  const notes=await cloudQuery(ctx,'scouting_notes?player_id=eq.'+args.id+'&workspace_id=eq.'+ctx.workspaceId+'&select=observed_on,opponent,note&order=observed_on.desc');
  return {
   player:scoutingPlayer(players[0],true),
   notes:(notes||[]).map(note=>({observedOn:note.observed_on,opponent:note.opponent||'',note:note.note||''})),
  };
 }
 const query=typeof args.query==='string'?args.query.trim().toLowerCase():'';
 const rows=await cloudQuery(ctx,'scouting_players?workspace_id=eq.'+ctx.workspaceId+'&select='+SCOUTING_LIST_FIELDS+'&order=updated_at.desc&limit=50');
 const filtered=(rows||[])
  .filter(row=>!query||[row.name,row.current_club,row.current_team].some(value=>typeof value==='string'&&value.toLowerCase().includes(query)))
  .slice(0,20);
 return {players:filtered.map(row=>scoutingPlayer(row,false))};
}

/**
 * Fuehrt ein Lesewerkzeug aus. Unbekannte Werkzeuge, ungueltige Argumente und
 * fehlende Rechte liefern ein Objekt mit `error` statt einer Ausnahme.
 * @param {any} ctx Kontext aus cloudContext (workspaceId, user, headers)
 * @param {any} access Zugriffsprofil aus loadAccess
 * @param {string} name Werkzeugname
 * @param {any} args Argumente aus dem Modellaufruf
 * @returns {Promise<any>}
 */
export async function runCoachTool(ctx,access,name,args){
 if(typeof name!=='string'||!TOOL_NAMES.includes(name))return {error:UNKNOWN_TOOL};
 if(!isPlainObject(args))return {error:INVALID};
 if(name==='get_tactics'&&!can(access,'tactics.write'))return {error:FORBIDDEN};
 if(name==='list_scouting'&&!can(access,'scouting.write'))return {error:FORBIDDEN};
 try{
  switch(name){
   case 'get_club':return await getClub(ctx,access);
   case 'get_roster':return await getRoster(ctx,args);
   case 'list_events':return await listEvents(ctx,args);
   case 'get_event':return await getEvent(ctx,args);
   case 'list_plans':return await listPlans(ctx,args);
   case 'get_plan':return await getPlan(ctx,args);
   case 'search_exercises':return await searchExercises(ctx,args);
   case 'get_exercise':return await getExercise(ctx,args);
   case 'get_tactics':return await getTactics(ctx,args);
   case 'list_scouting':return await listScouting(ctx,args);
   default:return {error:UNKNOWN_TOOL};
  }
 }catch(error){
  if(error?.upstream)console.error('coach_tool_failed',name,JSON.stringify(error.upstream));
  else console.error('coach_tool_failed',name,typeof error?.message==='string'?error.message.slice(0,200):'unbekannt');
  return {error:LOAD_FAILED};
 }
}
