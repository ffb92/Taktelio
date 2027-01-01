// Worker-Routen des Co-Trainers: Chat mit einer Reservierung je Nachricht,
// Verlauf lesen und löschen. Alle Abfragen laufen mit dem Nutzer-Token ueber
// cloudQuery (RLS gilt) und sind an ctx.workspaceId und ctx.user.id gebunden.
import {cloudContext,cloudQuery,loadCatalog} from './storage.mjs';
import {loadAccess} from './permissions.mjs';
import {can,workspaceAccess} from '../shared/permissions.mjs';
import {limitGate,requestFingerprint,LIMIT_MESSAGES,aiModelRule} from './limits.mjs';
import {coachToolSchemasFor,runCoachTool} from './coach-tools.mjs';
import {runCoachAgent} from './coach-agent.mjs';
import {normalizeRecord} from '../shared/training-plan.mjs';
import {coachConversationTitle,isCoachUuid,validCoachMessage,validPlanChange,coachSuggestions,coachStarters,COACH_HISTORY_LIMIT} from '../shared/coach.mjs';

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const sameOrigin=request=>request.headers.get('origin')===new URL(request.url).origin;
const UUID_V4=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const BODY_LIMIT=20000;
const APPLY_BODY_LIMIT=4000;
const TRAINERS_ONLY='Dieser Bereich ist Trainern vorbehalten.';
const INVALID='Ungültige Anfrage.';
const CONVERSATION_MISSING='Unterhaltung nicht gefunden.';
const PROPOSAL_MISSING='Vorschlag nicht gefunden.';
const PROPOSAL_CLOSED='Dieser Vorschlag ist nicht mehr offen.';
const PLAN_MISSING='Diese Einheit ist nicht mehr vorhanden.';
const CHANGE_FORBIDDEN='Diese Änderung ist nicht erlaubt.';
const SHARE_FORBIDDEN='Nur Trainer dieser Mannschaft können die Einheit für die Mannschaft freigeben.';
const MODEL_UNAVAILABLE='Der Co-Trainer antwortet gerade nicht. Bitte erneut versuchen.';
const MODEL_TIMEOUT='Der Co-Trainer braucht gerade zu lange. Bitte erneut versuchen.';
const SAVE_FAILED='Der Vorschlag konnte nicht gespeichert werden. Bitte erneut versuchen.';
const CHANGE_OWNER='Nur der Ersteller kann diese Einheit ändern.';
const SESSION_ERRORS={'Bitte anmelden.':401,'Bitte zuerst deinen Verein einrichten.':403,'Kein Zugriff auf diesen Verein.':403};
const UNLIMITED_CODES=['quota','budget','rate','running','disabled'];

/** @param {any} value */
function isPlainObject(value){return !!value&&typeof value==='object'&&!Array.isArray(value)}

// Systemtext fuer den Agenten: Rolle, Datenregeln, Antwortformat und die drei
// Vorschlagsformen mit ihren Pflichtfeldern. Angaben zu Verein, heute und
// Mannschaften kommen aus dem Aufruf, nicht aus dem Modell.
/**
 * @param {{clubName?:string,teams?:Array<{id?:string,name?:string}>,team?:{id?:string,name?:string,playerCount?:number}|null,today?:string}} [options]
 * @returns {string}
 */
export function coachInstructions(options={}){
 const {clubName,teams,team,today}=isPlainObject(options)?options:{};
 const names=(Array.isArray(teams)?teams:[]).map(entry=>entry?.name).filter(name=>typeof name==='string'&&name.trim());
 const teamLine=team&&typeof team==='object'
  ?`Ausgewählte Mannschaft: ${team.name||team.id||'unbekannt'}${Number.isInteger(team.playerCount)?` (Kadergröße: ${team.playerCount} Spieler)`:''}.`
  :'';
 const lines=[
  'Du bist der Co-Trainer in Taktelio, einem Trainingsplaner für Fußballtrainer.',
  'Antworte auf Deutsch, knapp und direkt, ohne Floskeln und ohne Quellenzeile.',
  'Erfinde keine Daten: Zahlen, Termine, Übungen und Personen kommen nur über die Werkzeuge; rate nichts.',
  'Nenne Personennamen nur, wenn ein Werkzeug sie geliefert hat.',
  'Telefon, E-Mail und Social Media aus dem Scouting rufst du nur ab und nennst sie nur, wenn der Trainer ausdrücklich danach fragt.',
  'Ist unklar, ob eine Planung oder eine Frage gemeint ist, behandle es als Planungsauftrag.',
  `Heute ist ${today||'unbekannt'} (Europe/Berlin). Verein: ${clubName||'unbekannt'}. Mannschaften: ${names.length?names.join(', '):'keine hinterlegt'}.`,
  teamLine,
  'Antworte ausschließlich mit einem JSON-Objekt der Form {"reply":"…","proposal":null,"followUps":[]}. Kein Text davor oder danach, kein Codeblock.',
  'Halte reply kurz (höchstens drei Sätze); den vollständigen Plan lieferst du nur im Feld proposal und lässt keine Felder weg.',
  'followUps sind 0 bis 3 kurze Rückfragen oder Folgeaufträge (je höchstens 80 Zeichen), die genau zu deiner Antwort passen und nur auf Fakten aus deiner Antwort oder den Werkzeugen beruhen (z. B. das genannte Datum oder die genannte Einheit). Erfinde keine Tage oder Termine; wenn nichts passt, lass die Liste leer.',
  'reply ist deine Antwort an den Trainer. proposal ist null oder einer dieser drei Vorschläge:',
  'Neuer Plan: {"kind":"plan","record":{"criteria":{"age":"U15","players":12,"minutes":60,"goal":"…","material":"…","space":"…","notes":"…"},"mode":"hybrid","plan":{"title":"…","summary":"…","blocks":[…]}},"teamId":null}. criteria.age ist eins von U9, U11, U13, U15, U17 / U19, Senioren; players 6 bis 24; minutes 30 bis 120; goal, material, space und notes sind Strings. mode ist eins von hybrid, library, new. plan hat title, summary und blocks mit 2 bis 12 Blöcken; jeder Block hat sourceExerciseId, title, phase (Einstieg, Hauptteil, Spielform, Pause oder Abschluss), minutes, groups (Summe = players), organization, materials, fieldSize, steps (1 bis 8), coaching (1 bis 5), easier, harder und diagram {caption, objects, arrows}. teamId ist eine Mannschaftskennung oder null.',
  'Planänderung: {"kind":"planChange","planId":"…","changes":[{"blockIndex":0,"field":"title","from":"…","to":"…"}],"record":{…}}. Ändere nur Blocktexte, Varianten oder tausche eine Übung; criteria, mode, Zahl der Blöcke, minutes, bufferMinutes, netPlayingMinutes, phase und groups bleiben unverändert. record ist der vollständige geänderte Plan mit criteria, mode und plan.',
  'Übungsvorschläge: {"kind":"exerciseSuggestions","exerciseIds":["tk-…"],"note":"…"}. Nenne 3 bis 5 Kennungen, die du mit search_exercises oder get_exercise gefunden hast.',
  'Einen Vorschlag gibst du nur bei einem konkreten Plan- oder Änderungswunsch aus; sonst ist proposal null.',
 ];
 return lines.filter(Boolean).join(' ');
}

/** @param {any} row */
function conversationFields(row){
 return {id:row.id,title:row.title,teamId:row.team_id??null,createdAt:row.created_at,updatedAt:row.updated_at};
}

/** @param {any} row */
function messageFields(row){
 return {id:row.id,role:row.role,content:row.content,proposal:row.proposal??null,proposalStatus:row.proposal_status,createdAt:row.created_at};
}

// Unterhaltung im aktiven Verein und zur eigenen Person. Fremde Kennungen
// liefern nichts, nie Daten anderer.
async function ownConversation(ctx,conversationId){
 const rows=await cloudQuery(ctx,'coach_conversations?id=eq.'+conversationId+'&workspace_id=eq.'+ctx.workspaceId+'&user_id=eq.'+ctx.user.id+'&select=id,team_id,title');
 return rows?.length?rows[0]:null;
}

async function chatRoute(request,env,ctx,access){
 const raw=await request.text();
 if(raw.length>BODY_LIMIT)return json({error:'Anfrage zu groß.'},413);
 let body;
 try{body=JSON.parse(raw)}catch{return json({error:INVALID},400)}
 if(!isPlainObject(body))return json({error:INVALID},400);
 const requestId=typeof body.requestId==='string'?body.requestId:'';
 if(!UUID_V4.test(requestId))return json({error:'Gültige Anfragekennung erforderlich.'},400);
 if(!validCoachMessage(body.message))return json({error:'Bitte eine Nachricht eingeben.'},400);

 const teamId=body.teamId===undefined||body.teamId===null||body.teamId===''?null:body.teamId;
 if(teamId!==null){
  if(!isCoachUuid(teamId))return json({error:INVALID},400);
  const teamRows=await cloudQuery(ctx,'teams?id=eq.'+teamId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id');
  if(!teamRows?.length)return json({error:INVALID},400);
 }
 let conversation=null;
 const requestedConversation=body.conversationId===undefined||body.conversationId===null||body.conversationId===''?null:body.conversationId;
 if(requestedConversation!==null){
  if(!isCoachUuid(requestedConversation))return json({error:INVALID},400);
  conversation=await ownConversation(ctx,requestedConversation);
  if(!conversation)return json({error:CONVERSATION_MISSING},404);
 }
 if(!env.OPENAI_API_KEY||!env.AI_MODEL)return json({error:'Der Modellzugang ist noch nicht eingerichtet. Es wurde keine KI-Anfrage ausgeführt.'},503);
 const modelRule=aiModelRule(env.AI_MODEL);
 if(!modelRule)return json({error:'Für dieses Modell ist keine Kostenregel freigegeben.'},503);

 let reservation;
 try{reservation=await limitGate(request,env,'reserve',requestId,await requestFingerprint({conversationId:body.conversationId||null,message:body.message,teamId:body.teamId||null}))}
 catch{return json({error:LIMIT_MESSAGES.unavailable},503)}
 if(reservation.code==='replay')return json(reservation.result);
 if(reservation.code!=='reserved')return json({code:reservation.code,error:LIMIT_MESSAGES[reservation.code]||LIMIT_MESSAGES.unavailable},UNLIMITED_CODES.includes(reservation.code)?429:409);

 let cost=null;
 async function finish(result,status=200){
  try{
   const settled=await limitGate(request,env,'finish',requestId,null,{outcome:status===200?'succeeded':cost?'failed':'unknown',...(cost||{}),...(status===200?{result}:{})});
   if(settled.code!=='settled')throw Error('settlement');
  }catch{return json({error:'Das Ergebnis konnte nicht sicher verbucht werden. Bitte dieselbe Anfrage erneut versuchen; es wird keine zweite Generierung gestartet.'},503)}
  return json(result,status);
 }

 try{
  const effectiveTeamId=teamId||conversation?.team_id||null;
  let conversationId=conversation?.id||null;
  if(!conversationId){
   const created=await cloudQuery(ctx,'coach_conversations','POST',{workspace_id:ctx.workspaceId,user_id:ctx.user.id,team_id:effectiveTeamId,title:coachConversationTitle(body.message)});
   conversationId=Array.isArray(created)?created[0]?.id:created?.id;
   if(!conversationId)return await finish({error:MODEL_UNAVAILABLE},502);
  }

  const history=conversation
   ?await cloudQuery(ctx,'coach_messages?conversation_id=eq.'+conversationId+'&select=role,content&order=created_at.desc&limit='+COACH_HISTORY_LIMIT)
   :[];
  const messages=[...(history||[]).slice().reverse().map(row=>({role:row.role,content:row.content})),{role:'user',content:body.message}];

  const [clubs,roster]=await Promise.all([
   cloudQuery(ctx,'workspaces?id=eq.'+ctx.workspaceId+'&select=name'),
   effectiveTeamId?cloudQuery(ctx,'rpc/workspace_roster','POST',{wid:ctx.workspaceId}):Promise.resolve([]),
  ]);
  const teamName=(access.workspaceTeams||[]).find(entry=>entry.id===effectiveTeamId)?.name||'';
  const playerCount=effectiveTeamId?(roster||[]).filter(person=>person.team_id===effectiveTeamId&&!person.deleted&&person.team_role==='player').length:0;
  const team=effectiveTeamId?{id:effectiveTeamId,name:teamName,playerCount}:null;
  const today=new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin'}).format(new Date());
  const instructions=coachInstructions({clubName:clubs?.[0]?.name||'',teams:access.workspaceTeams||[],team,today});

  const result=await runCoachAgent({
   env,modelRule,instructions,messages,
   tools:coachToolSchemasFor(access),
   runTool:(name,args)=>runCoachTool(ctx,access,name,args),
  });
  if(result.ok===false&&(result.failure==='upstream'||result.failure==='incomplete')){
   cost=result.usage||null;
   return await finish({error:MODEL_UNAVAILABLE},502);
  }
  if(result.timedOut){
   cost=result.usage||null;
   return await finish({error:MODEL_TIMEOUT},504);
  }
  if(result.ok===false&&result.failure==='too_large'){
   // Auch ohne bekannte Tokens ist der Ausgang ein Fehlschlag.
   cost=result.usage||{cost_microusd:0,input_tokens:0,output_tokens:0};
   return await finish({error:'Die Anfrage ist zu umfangreich. Bitte die Frage kürzen.'},413);
  }
  cost=result.usage||null;

  await cloudQuery(ctx,'coach_messages','POST',{conversation_id:conversationId,role:'user',content:body.message});
  const stored=await cloudQuery(ctx,'coach_messages','POST',{
   conversation_id:conversationId,role:'assistant',content:result.reply,proposal:result.proposal??null,proposal_status:'open',
   input_tokens:cost?.input_tokens??null,output_tokens:cost?.output_tokens??null,cost_microusd:cost?.cost_microusd??null,
  });
  const messageId=(Array.isArray(stored)?stored[0]?.id:stored?.id)??null;
  await cloudQuery(ctx,'coach_conversations?id=eq.'+conversationId+'&workspace_id=eq.'+ctx.workspaceId+'&user_id=eq.'+ctx.user.id,'PATCH',{updated_at:new Date().toISOString()});
  return await finish({conversationId,messageId,reply:result.reply,proposal:result.proposal??null,followUps:Array.isArray(result.followUps)?result.followUps:[]});
 }catch(error){
  console.error('coach_chat_failed',typeof error?.message==='string'?error.message.slice(0,200):'unbekannt');
  cost=null;
  return await finish({error:MODEL_UNAVAILABLE},502);
 }
}

async function conversationsRoute(ctx,url){
 const teamIdParam=url.searchParams.get('teamId');
 let teamFilter='';
 if(teamIdParam!==null&&teamIdParam!==''){
  if(!isCoachUuid(teamIdParam))return json({error:INVALID},400);
  teamFilter='&team_id=eq.'+teamIdParam;
 }
 const rows=await cloudQuery(ctx,'coach_conversations?workspace_id=eq.'+ctx.workspaceId+'&user_id=eq.'+ctx.user.id+teamFilter+'&select=id,title,team_id,created_at,updated_at&order=updated_at.desc&limit=50');
 return json({conversations:(rows||[]).map(conversationFields)});
}

async function messagesRoute(ctx,url){
 const conversationId=url.searchParams.get('conversationId')||'';
 if(!isCoachUuid(conversationId))return json({error:INVALID},400);
 const conversation=await ownConversation(ctx,conversationId);
 if(!conversation)return json({error:CONVERSATION_MISSING},404);
 const rows=await cloudQuery(ctx,'coach_messages?conversation_id=eq.'+conversationId+'&select=id,role,content,proposal,proposal_status,created_at&order=created_at.asc&limit=200');
 return json({messages:(rows||[]).map(messageFields)});
}

async function deleteConversationRoute(ctx,url){
 const id=url.searchParams.get('id')||'';
 if(!isCoachUuid(id))return json({error:INVALID},400);
 const conversation=await ownConversation(ctx,id);
 if(!conversation)return json({error:CONVERSATION_MISSING},404);
 await cloudQuery(ctx,'coach_conversations?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&user_id=eq.'+ctx.user.id,'DELETE',undefined,'return=minimal');
 return json({ok:true});
}

// "Uebernehmen"/"Verwerfen" eines Vorschlags an der eigenen Assistenznachricht.
// Plan und Planaenderung schreiben ueber dieselben Tabellen wie /api/storage,
// die Rechtepruefung dort (plans.share, only changed block content) gilt voll.
async function applyRoute(request,ctx,access){
 const raw=await request.text();
 if(raw.length>APPLY_BODY_LIMIT)return json({error:'Anfrage zu groß.'},413);
 let body;
 try{body=JSON.parse(raw)}catch{return json({error:INVALID},400)}
 if(!isPlainObject(body))return json({error:INVALID},400);
 const messageId=typeof body.messageId==='string'?body.messageId:'';
 const action=body.action;
 if(!isCoachUuid(messageId)||(action!=='apply'&&action!=='discard'))return json({error:INVALID},400);

 const rows=await cloudQuery(ctx,'coach_messages?id=eq.'+messageId+'&select=id,conversation_id,role,proposal,proposal_status');
 const message=rows?.length?rows[0]:null;
 if(!message||message.role!=='assistant'||!isPlainObject(message.proposal))return json({error:PROPOSAL_MISSING},404);
 const conversationRows=message.conversation_id
  ?await cloudQuery(ctx,'coach_conversations?id=eq.'+message.conversation_id+'&workspace_id=eq.'+ctx.workspaceId+'&user_id=eq.'+ctx.user.id+'&select=id')
  :[];
 if(!conversationRows?.length)return json({error:PROPOSAL_MISSING},404);
 if(message.proposal_status!=='open')return json({error:PROPOSAL_CLOSED},409);

 const proposal=message.proposal;
 // Vorgaben und Rechte vor der Statusanforderung pruefen: Ablehnungen duerfen
 // den Vorschlag nicht als uebernommen markieren.
 let planToSave=null;
 let changeToSave=null;
 if(action==='apply'){
  if(proposal.kind==='plan'){
   const payload=normalizeRecord(proposal.record);
   if(!payload)return json({error:CHANGE_FORBIDDEN},422);
   delete payload.id;delete payload.created_at;delete payload.updated_at;
   const teamId=typeof proposal.teamId==='string'&&proposal.teamId?proposal.teamId:null;
   if(teamId){
    const teamRows=isCoachUuid(teamId)
     ?await cloudQuery(ctx,'teams?id=eq.'+teamId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id')
     :[];
    if(!teamRows?.length||!can(access,'plans.share',teamId))return json({error:SHARE_FORBIDDEN},403);
   }
   planToSave={payload,teamId};
  }else if(proposal.kind==='planChange'){
   const planId=typeof proposal.planId==='string'?proposal.planId:'';
   if(!isCoachUuid(planId))return json({error:CHANGE_FORBIDDEN},422);
   const planRows=await cloudQuery(ctx,'training_plans?id=eq.'+planId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,payload,team_id,created_by,created_at,updated_at');
   const plan=planRows?.length?planRows[0]:null;
   if(!plan)return json({error:PLAN_MISSING},404);
   if(plan.created_by!==ctx.user.id)return json({error:CHANGE_OWNER},403);
   if(!validPlanChange(plan.payload,proposal.record))return json({error:CHANGE_FORBIDDEN},422);
   const payload=normalizeRecord(proposal.record);
   if(!payload)return json({error:CHANGE_FORBIDDEN},422);
   changeToSave={plan,planId,payload};
  }else if(proposal.kind!=='exerciseSuggestions'){
   return json({error:CHANGE_FORBIDDEN},422);
  }
 }

 // Status atomar auf das Ergebnis setzen: nur die offene Zeile wird geaendert.
 // Ein paralleler Aufruf bekommt dadurch keine Zeile und endet in 409, bevor
 // eine Einheit gespeichert wird.
 const nextStatus=action==='apply'?'applied':'discarded';
 const claimed=await cloudQuery(ctx,'coach_messages?id=eq.'+messageId+'&proposal_status=eq.open','PATCH',{proposal_status:nextStatus},'return=representation');
 const claimedRow=Array.isArray(claimed)?claimed[0]:claimed;
 if(!claimedRow)return json({error:PROPOSAL_CLOSED},409);
 if(action==='discard')return json({ok:true});

 let record=null;
 try{
  if(planToSave){
   const inserted=await cloudQuery(ctx,'training_plans','POST',{workspace_id:ctx.workspaceId,created_by:ctx.user.id,payload:planToSave.payload,team_id:planToSave.teamId});
   const row=Array.isArray(inserted)?inserted[0]:inserted;
   if(!row)throw Error('insert');
   record={id:row.id,payload:row.payload,teamId:row.team_id??null,mine:true};
  }else if(changeToSave){
   const updatedRows=await cloudQuery(ctx,'training_plans?id=eq.'+changeToSave.planId,'PATCH',{payload:changeToSave.payload});
   const updated=Array.isArray(updatedRows)?updatedRows[0]:updatedRows;
   if(!updated){
    // Die Einheit wurde zwischenzeitlich entfernt oder ist nicht mehr aenderbar.
    try{await cloudQuery(ctx,'coach_messages?id=eq.'+messageId,'PATCH',{proposal_status:'open'})}catch{}
    return json({error:PLAN_MISSING},404);
   }
   record={id:changeToSave.plan.id,payload:updated.payload,teamId:updated.team_id??null,mine:updated.created_by===ctx.user.id};
  }
 }catch(error){
  // Speichern gescheitert: den Vorschlag best effort wieder oeffnen.
  try{await cloudQuery(ctx,'coach_messages?id=eq.'+messageId,'PATCH',{proposal_status:'open'})}catch{}
  return json({error:SAVE_FAILED},500);
 }
 return json({ok:true,kind:proposal.kind,...(record?{record}:{})});
}

// Feste Hinweise ohne KI: naechster verwalteter Termin ohne Plan und passende
// Uebungen zum letzten Schwerpunkt aus dem Katalog. Kein Modellaufruf, kein
// ai_gate und keine Reservierung.
async function suggestionsRoute(ctx,access,url){
 const teamIdParam=url.searchParams.get('teamId');
 let teamFilter='';
 if(teamIdParam!==null&&teamIdParam!==''){
  if(!isCoachUuid(teamIdParam))return json({error:INVALID},400);
  teamFilter='&team_id=eq.'+teamIdParam;
 }
 const nowIso=new Date().toISOString();
 const eventRows=await cloudQuery(ctx,'events?workspace_id=eq.'+ctx.workspaceId+'&cancelled_at=is.null&starts_at=gte.'+encodeURIComponent(nowIso)+'&select=id,team_id,title,starts_at,training_plan_id&order=starts_at.asc&limit=50'+teamFilter);
 const teamNames=new Map((access.workspaceTeams||[]).map(team=>[team.id,team.name||'']));
 const events=(eventRows||[])
  .filter(row=>can(access,'events.manage',row.team_id))
  .map(row=>({id:row.id,title:row.title??'',startsAt:row.starts_at,teamName:teamNames.get(row.team_id)||'',trainingPlanId:row.training_plan_id??null}));
 const planRows=await cloudQuery(ctx,'training_plans?workspace_id=eq.'+ctx.workspaceId+'&select=id,payload,updated_at,team_id&order=updated_at.desc&limit=20');
 const plans=(planRows||[])
  .filter(row=>!teamIdParam||row.team_id===teamIdParam)
  .map(row=>({id:row.id,goal:row.payload?.criteria?.goal||'',updatedAt:row.updated_at}));
 const exercises=await loadCatalog(ctx);
 return json({hints:coachSuggestions({events,plans,exercises,now:Date.now()}),starters:coachStarters({events,plans})});
}

/**
 * @param {Request} request
 * @param {any} env
 * @returns {Promise<Response>}
 */
export async function coachApi(request,env){
 try{
  const url=new URL(request.url);
  let ctx;
  try{ctx=await cloudContext(request)}
  catch(error){
   const message=typeof error?.message==='string'?error.message:'Bitte anmelden.';
   if(Object.hasOwn(SESSION_ERRORS,message))return json({error:message},SESSION_ERRORS[/** @type {keyof typeof SESSION_ERRORS} */ (message)]);
   return json({error:MODEL_UNAVAILABLE},502);
  }
  if(!can(workspaceAccess(ctx.role),'library.use'))return json({error:TRAINERS_ONLY},403);
  if(!['GET','POST','DELETE'].includes(request.method))return json({error:'Methode nicht erlaubt.'},405);
  if(request.method!=='GET'&&!sameOrigin(request))return json({error:'Anfrage nicht erlaubt.'},403);

  const path=url.pathname;
  if(path==='/api/coach/chat'){
   if(request.method!=='POST')return json({error:'Methode nicht erlaubt.'},405);
  }else if(path==='/api/coach/conversations'){
   if(request.method!=='GET'&&request.method!=='DELETE')return json({error:'Methode nicht erlaubt.'},405);
  }else if(path==='/api/coach/messages'){
   if(request.method!=='GET')return json({error:'Methode nicht erlaubt.'},405);
  }else if(path==='/api/coach/apply'){
   if(request.method!=='POST')return json({error:'Methode nicht erlaubt.'},405);
  }else if(path==='/api/coach/suggestions'){
   if(request.method!=='GET')return json({error:'Methode nicht erlaubt.'},405);
  }else return json({error:'Nicht gefunden.'},404);

  const access=await loadAccess(ctx);
  if(path==='/api/coach/chat')return await chatRoute(request,env,ctx,access);
  if(path==='/api/coach/conversations')return request.method==='DELETE'?await deleteConversationRoute(ctx,url):await conversationsRoute(ctx,url);
  if(path==='/api/coach/apply')return await applyRoute(request,ctx,access);
  if(path==='/api/coach/suggestions')return await suggestionsRoute(ctx,access,url);
  return await messagesRoute(ctx,url);
 }catch(error){
  console.error('coach_route_failed',typeof error?.message==='string'?error.message.slice(0,200):'unbekannt');
  return json({error:MODEL_UNAVAILABLE},502);
 }
}
