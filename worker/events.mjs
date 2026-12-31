import {cloudContext,cloudQuery,upstreamDetail} from './storage.mjs';
import {isUuid,isoInstant,validEventInput,validResponse,DEFAULT_TIME_ZONE,validTimeZone,weekRange,groupEventsByDay,addDays,cleanText,zonedParts} from '../shared/events.mjs';
import {slotInstant} from '../shared/event-series.mjs';
import {matchTitle,sameTeam} from '../shared/fussball-de.mjs';
import {userImageUrls} from './images.mjs';
import {notifyEventCreated,notifyEventUpdated,notifyEventCancelled} from './event-mail.mjs';
import {openPlayersForEvent} from './open-responses.mjs';
import {remindOpenPlayers} from './event-reminders.mjs';
import {createSeriesEvent,endSeries,extendSeries,needsExtend,seriesForEvents} from './event-series.mjs';

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const sameOrigin=request=>request.headers.get('origin')===new URL(request.url).origin;
async function body(request,limit=8000){
 const raw=await request.text();
 if(raw.length>limit){const error=Object.assign(Error('Anfrage zu groß.'),{status:413});throw error}
 if(!raw)return {};
 const value=JSON.parse(raw);
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Ungültige Anfrage.');
 return value;
}
const EVENT_FIELDS='id,workspace_id,team_id,created_by,kind,title,starts_at,ends_at,meet_at,location,notes,response_deadline,cancelled_at,created_at,updated_at,training_plan_id,tactic_board_id,lineup_id,series_id,series_date,series_status,opponent,is_home,competition,match_number';
const DAY=86400000;
const uuidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

async function eventRows(ctx,{eventId,from,to}){
 const filters=['workspace_id=eq.'+ctx.workspaceId];
 if(eventId)filters.push('id=eq.'+eventId);
 else{
  filters.push('starts_at=gte.'+encodeURIComponent(from));
  filters.push('starts_at=lte.'+encodeURIComponent(to));
 }
 return cloudQuery(ctx,'events?'+filters.join('&')+'&select='+EVENT_FIELDS+'&order=starts_at.asc&limit=500');
}
async function responseRows(ctx,ids){
 const rows=[];
 for(let i=0;i<ids.length;i+=40){
  const chunk=ids.slice(i,i+40);
  rows.push(...await cloudQuery(ctx,'event_responses?event_id=in.('+chunk.join(',')+')&select=event_id,user_id,status,note,updated_at'));
 }
 return rows;
}

// Der Planbezug ist persönlich. Die Sichtbarkeit folgt deshalb nicht der
// Termin-Sichtbarkeit: Nur der Eigentümer erfährt davon.
async function ownPlanTitles(ctx,ids){
 const unique=[...new Set(ids.filter(Boolean))];
 const titles=new Map();
 for(let i=0;i<unique.length;i+=40){
  const chunk=unique.slice(i,i+40);
  const rows=await cloudQuery(ctx,'training_plans?id=in.('+chunk.join(',')+')&select=id,payload');
  for(const row of rows)titles.set(row.id,typeof row.payload?.plan?.title==='string'?row.payload.plan.title:'Eigene Einheit');
 }
 return titles;
}

// Prüft, ob der Plan dem Aufrufer gehört und zum Verein passt. Die Datenbank
// erzwingt dasselbe; hier entsteht nur eine verständliche Meldung.
async function ownPlan(ctx,planId){
 if(planId===null)return null;
 if(!uuidPattern.test(planId))return undefined;
 const rows=await cloudQuery(ctx,'training_plans?id=eq.'+planId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id');
 return rows.length?planId:undefined;
}
// Sichtbarkeit der Taktik-Elemente regelt die Datenbank (RLS): eigene,
// für die Mannschaft geteilte oder als Administrator lesbare Einträge.
async function linkedTactics(ctx,rows){
 const read=async(table,ids)=>{
  const map=new Map();
  if(!ids.length)return map;
  const data=await cloudQuery(ctx,table+'?id=in.('+ids.join(',')+')&workspace_id=eq.'+ctx.workspaceId+'&select=id,name');
  for(const row of data||[])map.set(row.id,{id:row.id,name:row.name});
  return map;
 };
 const boardIds=[...new Set(rows.map(r=>r.tactic_board_id).filter(Boolean))];
 const lineupIds=[...new Set(rows.map(r=>r.lineup_id).filter(Boolean))];
 const [boards,lineups]=await Promise.all([read('tactic_boards',boardIds),read('lineups',lineupIds)]);
 return {boards,lineups};
}
async function visibleTactic(ctx,table,value){
 if(value===undefined)return undefined;
 if(value===null)return null;
 if(typeof value!=='string'||!uuidPattern.test(value))return undefined;
 const rows=await cloudQuery(ctx,table+'?id=eq.'+value+'&workspace_id=eq.'+ctx.workspaceId+'&select=id').catch(()=>[]);
 return rows?.length?value:undefined;
}
async function load(ctx,options){
 const rows=await eventRows(ctx,options);
 if(!rows.length)return [];
 const [teams,roster,responses,plans,series,tactics]=await Promise.all([
  cloudQuery(ctx,'teams?workspace_id=eq.'+ctx.workspaceId+'&select=id,name'),
  cloudQuery(ctx,'rpc/workspace_roster','POST',{wid:ctx.workspaceId}),
  responseRows(ctx,rows.map(r=>r.id)),
  ownPlanTitles(ctx,rows.map(r=>r.training_plan_id)),
  seriesForEvents(ctx,rows),
  linkedTactics(ctx,rows),
 ]);
 // Bilder in einer Abfrage für alle Personen, nicht je Roster-Zeile.
 const images=await userImageUrls(ctx,(roster||[]).map(person=>person.user_id)).catch(()=>({}));
 const teamName=new Map(teams.map(t=>[t.id,t.name]));
 const byTeam=new Map(),names=new Map();
 for(const person of roster||[]){
  if(!byTeam.has(person.team_id))byTeam.set(person.team_id,[]);
  byTeam.get(person.team_id).push(person);
  names.set(person.team_id+':'+person.user_id,person.name);
 }
 const byEvent=new Map();
 for(const response of responses){
  if(!byEvent.has(response.event_id))byEvent.set(response.event_id,[]);
  byEvent.get(response.event_id).push(response);
 }
 const isAdmin=['owner','admin'].includes(ctx.role);
 return rows.map(row=>{
  const group=byTeam.get(row.team_id)||[], answered=byEvent.get(row.id)||[];
  const summary={accepted:0,declined:0,maybe:0};
  for(const response of answered)if(response.status in summary)summary[response.status]++;
  const responded=new Set(answered.map(r=>r.user_id));
  summary.open=group.filter(person=>!responded.has(person.user_id)).length;
  summary.total=group.length;
  const mine=answered.find(r=>r.user_id===ctx.user.id)||null;
  const rosterRole=group.find(person=>person.user_id===ctx.user.id);
  // Verwalten darf, wer Administrator ist oder diese Mannschaft betreut.
  const canManage=isAdmin||rosterRole?.team_role==='coach';
  return {
   id:row.id,teamId:row.team_id,teamName:teamName.get(row.team_id)||'Mannschaft',
   kind:row.kind,title:row.title,startsAt:row.starts_at,endsAt:row.ends_at,meetAt:row.meet_at,
   opponent:row.opponent||'',isHome:row.is_home??null,competition:row.competition||'',matchNumber:row.match_number||'',
   location:row.location,notes:row.notes,responseDeadline:row.response_deadline,cancelledAt:row.cancelled_at,
   createdAt:row.created_at,updatedAt:row.updated_at,canManage,
   seriesId:row.series_id??null,seriesDate:row.series_date??null,seriesStatus:row.series_status??'regular',series:series.get(row.series_id)??null,
   // Nur sichtbar, wenn der Plan dem Aufrufer gehört; für andere bleibt das Feld leer.
   myTrainingPlan:row.training_plan_id&&plans.has(row.training_plan_id)?{id:row.training_plan_id,title:plans.get(row.training_plan_id)}:null,
   tacticBoard:row.tactic_board_id&&tactics.boards.get(row.tactic_board_id)||null,
   lineup:row.lineup_id&&tactics.lineups.get(row.lineup_id)||null,
   myUserId:ctx.user.id,
   myTeamRole:rosterRole?rosterRole.team_role:null,
   myResponse:mine?{status:mine.status,note:mine.note,updatedAt:mine.updated_at}:null,
   summary,
   roster:group.map(person=>({userId:person.user_id,name:person.name,teamRole:person.team_role,phone:person.phone||null,image:images[person.user_id]||null,deleted:!!person.deleted})),
   responses:answered
    .map(r=>({userId:r.user_id,name:names.get(row.team_id+':'+r.user_id)||'Mitglied',status:r.status,note:r.note,updatedAt:r.updated_at}))
    .sort((a,b)=>a.name.localeCompare(b.name,'de')),
  };
 });
}

async function importMatches(ctx,{teamId,items,teamName}){
 if(!isUuid(teamId)||!Array.isArray(items)||!items.length||items.length>200)return json({error:'Bitte eine Mannschaft und 1 bis 200 Spiele wählen.'},400);
 if(!['owner','admin'].includes(ctx.role)){
  const coached=await cloudQuery(ctx,`team_members?team_id=eq.${teamId}&user_id=eq.${ctx.user.id}&role=eq.coach&select=team_id`);
  if(!coached.length)return json({error:'Nur Trainer dieser Mannschaft können den Spielplan übernehmen.'},403);
 }
 const [team]=await cloudQuery(ctx,`teams?id=eq.${teamId}&workspace_id=eq.${ctx.workspaceId}&select=id,name`);
 if(!team)return json({error:'Mannschaft nicht gefunden.'},404);
 // Auf fussball.de heißt die Mannschaft oft anders als in Taktelio (z. B.
 // "SC 27 Bergisch Gladbach" statt "Senioren2"). Der Name aus dem Spielplan
 // gilt für den Abgleich, der eigene Mannschaftsname bleibt am Termin.
 const alias=cleanText(teamName??'',120);
 const ownName=alias||team.name;

 const invalid=()=>json({error:'Bitte alle Spiele prüfen. Datum, Uhrzeit und Mannschaften müssen stimmen.'},400);
 const rows=[],numbers=new Set();
 for(const item of items){
  const {date,time,matchNumber=''}=item??{};
  if(!addDays(date,0)||typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return invalid();
  const home=cleanText(item.home,120),away=cleanText(item.away,120);
  const competition=cleanText(item.competition??'',120),location=cleanText(item.venue??'',200);
  if(!home||!away||competition===null||location===null||typeof matchNumber!=='string'||(matchNumber&&!/^\d{6,12}$/.test(matchNumber)))return invalid();
  const isHome=sameTeam(home,ownName);
  if(!isHome&&!sameTeam(away,ownName))return json({error:`Die Mannschaft ${ownName} kommt in ${home} – ${away} nicht vor. Bitte die richtige Mannschaft wählen.`},400);
  const opponent=isHome?away:home;
  const startsAt=slotInstant(date,time+':00',DEFAULT_TIME_ZONE);
  // Bei der Umstellung auf Sommerzeit gibt es nicht jede lokale Uhrzeit.
  const {hour,minute}=zonedParts(startsAt,DEFAULT_TIME_ZONE);
  if(hour!==Number(time.slice(0,2))||minute!==Number(time.slice(3)))return invalid();
  if(matchNumber)numbers.add(matchNumber);
  rows.push({workspace_id:ctx.workspaceId,team_id:teamId,created_by:ctx.user.id,kind:'match',title:matchTitle(ownName,opponent,isHome),
   opponent,is_home:isHome,competition,match_number:matchNumber,starts_at:startsAt,location,notes:'',ends_at:null,meet_at:null,response_deadline:null});
 }

 const existing=numbers.size?await cloudQuery(ctx,`events?team_id=eq.${teamId}&workspace_id=eq.${ctx.workspaceId}&match_number=in.(${[...numbers].join(',')})&select=match_number`):[];
 const seen=new Set(existing.map(row=>row.match_number)),pending=[],skipped=[],created=[];
 for(const row of rows){
  const matchNumber=row.match_number;
  if(seen.has(matchNumber)){
   skipped.push({matchNumber,reason:'exists'});
   continue;
  }
  if(matchNumber)seen.add(matchNumber);
  pending.push(row);
 }
 for(let i=0;i<pending.length;i+=50){
  const saved=await cloudQuery(ctx,'events?select=id','POST',pending.slice(i,i+50));
  created.push(...saved.map(row=>row.id));
 }
 return json({created,skipped});
}

export async function eventsApi(request){
 try{
  const url=new URL(request.url),path=url.pathname;
  const ctx=await cloudContext(request);
  if(request.method==='GET'){
   if(path==='/api/events'){
    const now=Date.now();
    const from=url.searchParams.has('from')?isoInstant(url.searchParams.get('from')):new Date(now-90*DAY).toISOString();
    const to=url.searchParams.has('to')?isoInstant(url.searchParams.get('to')):new Date(now+365*DAY).toISOString();
    if(!from||!to||Date.parse(from)>=Date.parse(to))return json({error:'Ungültiger Zeitraum.'},400);
    if(Date.parse(to)-Date.parse(from)>2*366*DAY)return json({error:'Zeitraum höchstens zwei Jahre.'},400);
    // Anlegen dürfen Administratoren und Trainer mit mindestens einer eigenen Mannschaft.
    const coached=ctx.role==='player'?[]:await cloudQuery(ctx,'team_members?user_id=eq.'+ctx.user.id+'&role=eq.coach&select=team_id');
    const canManage=['owner','admin'].includes(ctx.role)||coached.length>0;
    const [events,extend]=await Promise.all([load(ctx,{from,to}),canManage&&needsExtend(ctx,coached,now)]);
    return json({role:ctx.role,canManage,events,needsExtend:extend});
   }
   if(path==='/api/events/attendance'){
    const eventId=url.searchParams.get('eventId');
    if(!isUuid(eventId))return json({error:'Ungültiger Termin.'},400);
    const events=await load(ctx,{eventId});
    if(!events.length)return json({error:'Termin nicht gefunden.'},404);
    return json({event:events[0]});
   }
   if(path==='/api/events/open'){
    const eventId=url.searchParams.get('eventId');
    try{
     const result=await openPlayersForEvent(ctx,eventId);
     return json({eventId:result.eventId,openPlayers:result.players});
    }catch(e){
     if(e.status===400||e.status===404)return json({error:e.message},e.status);
     throw e;
    }
   }
   if(path==='/api/events/week'){
    // Wochenansicht: Termine von Montag 00:00 bis Sonntag 23:59 der angefragten
    // Zeitzone (Standard Europe/Berlin), nach Tagen gruppiert. load() liefert
    // dieselben Termine, Zusammenfassungen und Rechte wie die Liste – die
    // Abfragezahl hängt nur an der Terminanzahl (Chunks zu 40), nicht je Termin.
    const timeZone=url.searchParams.get('tz')||DEFAULT_TIME_ZONE;
    if(!validTimeZone(timeZone))return json({error:'Ungültige Zeitzone.'},400);
    const week=weekRange(url.searchParams.get('week'),{timeZone});
    if(!week)return json({error:'Ungültige Woche. Bitte Startdatum (JJJJ-MM-TT) oder ISO-Woche (JJJJ-Www) angeben.'},400);
    // Anlegen dürfen Administratoren und Trainer mit mindestens einer eigenen Mannschaft.
    const coached=ctx.role==='player'?[]:await cloudQuery(ctx,'team_members?user_id=eq.'+ctx.user.id+'&role=eq.coach&select=team_id');
    const canManage=['owner','admin'].includes(ctx.role)||coached.length>0;
    // Trainer sind die Coaches der Mannschaft; die Termine selbst führen keine Trainerperson.
    const events=(await load(ctx,{from:week.from,to:week.to})).map(event=>({
     ...event,
     trainers:event.roster.filter(person=>person.teamRole==='coach').map(person=>({userId:person.userId,name:person.name})),
    }));
    return json({role:ctx.role,canManage,week,eventCount:events.length,days:groupEventsByDay(events,week)});
   }
   return json({error:'Nicht gefunden.'},404);
  }
  if(request.method!=='POST')return json({error:'Methode nicht erlaubt.'},405);
  if(path==='/api/events/week')return json({error:'Methode nicht erlaubt.'},405);
  if(!sameOrigin(request))return json({error:'Anfrage nicht erlaubt.'},403);

  if(path==='/api/events/respond'){
   const b=await body(request,2000);
   const input=validResponse(b);
   if(!input)return json({error:'Bitte gültige Rückmeldung wählen.'},400);
   const rows=await cloudQuery(ctx,'events?id=eq.'+input.eventId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,team_id,cancelled_at,starts_at,response_deadline');
   if(!rows.length)return json({error:'Termin nicht gefunden.'},404);
   const event=rows[0];
   if(event.cancelled_at)return json({error:'Dieser Termin wurde abgesagt.'},409);
   const deadline=event.response_deadline||event.starts_at;
   if(Date.now()>=Date.parse(deadline))return json({error:'Die Rückmeldefrist ist abgelaufen.'},409);
   const member=await cloudQuery(ctx,'team_members?team_id=eq.'+event.team_id+'&user_id=eq.'+ctx.user.id+'&select=user_id');
   if(!member.length)return json({error:'Nur Teilnehmende dieser Mannschaft können antworten.'},403);
   const updated=await cloudQuery(ctx,'event_responses?on_conflict=event_id,user_id','POST',{
    event_id:input.eventId,user_id:ctx.user.id,status:input.status,note:input.note,updated_at:new Date().toISOString(),
   },'resolution=merge-duplicates,return=representation');
   return json({ok:true,response:updated[0]||null});
  }

  if(ctx.role==='player')return json({error:'Nur Trainer können Termine verwalten.'},403);
  if(path==='/api/events/import')return await importMatches(ctx,await body(request,60000));
  if(path==='/api/events/series'){
   const b=await body(request,2000);
   if(b.action==='end')return json({ok:true,...await endSeries(ctx,b)});
   if(b.action==='extend')return json(await extendSeries(ctx));
   return json({error:'Unbekannte Serienaktion.'},400);
  }
  // Ein-Klick-Erinnerung an offene Spieler. Tages-Deduplizierung und Fehler je
  // Empfänger liegen im Modul; hier bleibt nur die HTTP-Abbildung.
  if(path==='/api/events/remind'){
   const b=await body(request,2000);
   try{
    const result=await remindOpenPlayers(ctx,b.eventId,{origin:url.origin});
    return json({ok:true,...result});
   }catch(e){
    if([400,403,404,409].includes(e?.status))return json({error:e.message},e.status);
    throw e;
   }
  }
  const b=await body(request);
  if(b.action==='create'){
   const input=validEventInput(b);
   if(!input)return json({error:'Bitte Titel, Mannschaft und Beginn prüfen.'},400);
   const planId=await ownPlan(ctx,b.trainingPlanId??null);
   if(planId===undefined)return json({error:'Trainingsplan nicht gefunden. Bitte eigene Einheit wählen.'},400);
   const boardId=await visibleTactic(ctx,'tactic_boards',b.tacticBoardId??null);
   if(boardId===undefined)return json({error:'Taktikboard nicht gefunden. Bitte eigenes oder geteiltes Brett wählen.'},400);
   const lineupId=await visibleTactic(ctx,'lineups',b.lineupId??null);
   if(lineupId===undefined)return json({error:'Aufstellung nicht gefunden. Bitte eigene oder geteilte Aufstellung wählen.'},400);
   // Dieselbe Anfragekennung darf höchstens einen Termin anlegen. Nach einem
   // Zeitüberschreitungsfehler setzt der zweite Versuch sie fort, statt zu duplizieren.
   const requestId=b.requestId??null;
   if(requestId!==null&&(!isUuid(requestId)||!uuidPattern.test(requestId)))return json({error:'Ungültige Anfragekennung.'},400);
   if(b.repeat!=null){
    const {series,event}=await createSeriesEvent(ctx,{input,repeat:b.repeat,requestId});
    if(!series.materialized_until)await notifyEventCreated(ctx,event,url.origin);
    return json({event:{id:event.id},series:{id:series.id}});
   }
   const rows=await cloudQuery(ctx,'events','POST',{
    workspace_id:ctx.workspaceId,team_id:input.teamId,created_by:ctx.user.id,kind:input.kind,title:input.title,
    starts_at:input.startsAt,ends_at:input.endsAt,meet_at:input.meetAt,location:input.location,notes:input.notes,
    response_deadline:input.responseDeadline,...(planId?{training_plan_id:planId}:{}),
    ...(boardId?{tactic_board_id:boardId}:{}),...(lineupId?{lineup_id:lineupId}:{}),
    ...(requestId?{client_request_id:requestId}:{}),
   },requestId?'resolution=ignore-duplicates,return=representation':undefined);
   if(rows.length){
    // Mail an die Mannschaft; Fehler werden im Modul abgefangen und ändern die Antwort nicht.
    await notifyEventCreated(ctx,rows[0],new URL(request.url).origin);
    return json({event:{id:rows[0].id}});
   }
   // Kein Ergebnis trotz Schreibversuch: die Kennung ist bereits vergeben. Der
   // vorhandene Termin wird zurückgegeben, damit ein Wiederholungsversuch
   // dieselbe Antwort erhält.
   if(requestId){
    const existing=await cloudQuery(ctx,'events?workspace_id=eq.'+ctx.workspaceId+'&client_request_id=eq.'+requestId+'&select=id');
    if(existing.length)return json({event:{id:existing[0].id}});
   }
   return json({error:'Der Termin konnte nicht angelegt werden. Bitte erneut versuchen.'},503);
  }
  if(b.action==='update'){
   if(!isUuid(b.id))return json({error:'Ungültiger Termin.'},400);
   const input=validEventInput(b);
   if(!input)return json({error:'Bitte Titel, Mannschaft und Beginn prüfen.'},400);
   const planId=await ownPlan(ctx,b.trainingPlanId??null);
   if(planId===undefined)return json({error:'Trainingsplan nicht gefunden. Bitte eigene Einheit wählen.'},400);
   // Ein Client ohne dieses Feld lässt den bestehenden Bezug unverändert.
   const planField=b.trainingPlanId===undefined?{}:{training_plan_id:planId};
   const boardId=b.tacticBoardId===undefined?undefined:await visibleTactic(ctx,'tactic_boards',b.tacticBoardId);
   if(boardId===undefined&&b.tacticBoardId!==undefined)return json({error:'Taktikboard nicht gefunden. Bitte eigenes oder geteiltes Brett wählen.'},400);
   const lineupId=b.lineupId===undefined?undefined:await visibleTactic(ctx,'lineups',b.lineupId);
   if(lineupId===undefined&&b.lineupId!==undefined)return json({error:'Aufstellung nicht gefunden. Bitte eigene oder geteilte Aufstellung wählen.'},400);
   const tacticFields={...(boardId!==undefined?{tactic_board_id:boardId}:{}),...(lineupId!==undefined?{lineup_id:lineupId}:{})};
   // Der vorherige Stand bestimmt Serienstatus und Änderungsmail.
   const beforeRows=await cloudQuery(ctx,'events?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+EVENT_FIELDS);
   const before=beforeRows?.[0]||null;
   const rows=await cloudQuery(ctx,'events?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId,'PATCH',{
    team_id:input.teamId,kind:input.kind,title:input.title,starts_at:input.startsAt,ends_at:input.endsAt,
    meet_at:input.meetAt,location:input.location,notes:input.notes,response_deadline:input.responseDeadline,
    ...planField,...tacticFields,...(before?.series_id?{series_status:before.cancelled_at?'cancelled':'modified'}:{}),updated_at:new Date().toISOString(),
   });
   if(!rows.length)return json({error:'Termin nicht gefunden.'},404);
   if(before)await notifyEventUpdated(ctx,rows[0],before,new URL(request.url).origin);
   return json({event:{id:rows[0].id}});
  }
  if(b.action==='cancel'){
   if(!isUuid(b.id)||typeof b.cancelled!=='boolean')return json({error:'Ungültige Absage.'},400);
   const beforeRows=await cloudQuery(ctx,'events?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+EVENT_FIELDS);
   const before=beforeRows?.[0]||null;
   const rows=await cloudQuery(ctx,'events?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId,'PATCH',{
    cancelled_at:b.cancelled?new Date().toISOString():null,updated_at:new Date().toISOString(),
    ...(before?.series_id?{series_status:b.cancelled?'cancelled':'modified'}:{}),
   });
   if(!rows.length)return json({error:'Termin nicht gefunden.'},404);
   // Absage wird immer gemeldet; ein bereits abgesagter Termin löst keine zweite Mail aus.
   if(b.cancelled&&before&&!before.cancelled_at)await notifyEventCancelled(ctx,rows[0],new URL(request.url).origin);
   return json({ok:true});
  }
  if(b.action==='delete'){
   if(!isUuid(b.id))return json({error:'Ungültiger Termin.'},400);
   const rows=await cloudQuery(ctx,'events?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,created_by,series_id');
   if(!rows.length)return json({error:'Termin nicht gefunden.'},404);
   if(rows[0].series_id)return json({error:'Serientermine werden abgesagt oder über die Serie beendet.'},400);
   if(rows[0].created_by!==ctx.user.id&&!['owner','admin'].includes(ctx.role))return json({error:'Nur Ersteller oder Vereinsadministratoren können diesen Termin löschen.'},403);
   await cloudQuery(ctx,'events?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId,'DELETE');
   return json({ok:true});
  }
  return json({error:'Unbekannte Aktion.'},400);
 }catch(e){
  if(e?.upstream)console.error('events_api_failed',JSON.stringify(e.upstream));
  const message=[400,403,404,409,413].includes(e.status)&&!e.upstream?e.message:'Terminaktion nicht möglich. Bitte Berechtigung und Angaben prüfen.'+upstreamDetail(e);
  return json({error:message,...(e?.upstream?{upstream:e.upstream}:{})},e.status||403);
 }
}
