import {addDays,isUuid,localDate,zonedParts} from '../shared/events.mjs';
import {resolveSeriesStart,seriesHorizon,seriesSlots,slotInstant,validRepeatInput} from '../shared/event-series.mjs';
import {cloudQuery} from './storage.mjs';
import {can} from '../shared/permissions.mjs';
import {loadAccess} from './permissions.mjs';

const SERIES_FIELDS='id,team_id,workspace_id,kind,title,location,notes,frequency,weekdays,day_of_month,starts_on,ends_on,starts_time,time_zone,duration_minutes,meet_offset_minutes,response_offset_minutes,materialized_until,ended_at,created_by';
const IGNORE_DUPLICATES='resolution=ignore-duplicates,return=representation';
const problem=(status,message)=>Object.assign(Error(message),{status});
const seriesPath=(ctx,id)=>`event_series?id=eq.${id}&workspace_id=eq.${ctx.workspaceId}`;
const eventsPath=(ctx,id)=>`events?series_id=eq.${id}&workspace_id=eq.${ctx.workspaceId}`;
const canManageTeam=(access,teamId)=>can(access,'events.manage',teamId);

function minutes(start,value,min,max){
 if(!value)return null;
 const diff=(Date.parse(value)-Date.parse(start))/60000;
 const result=min===0?-diff:diff;
 if(!Number.isInteger(result)||result<min||result>max)throw problem(400,'Bitte Dauer, Treffpunkt und Rückmeldefrist der Serie prüfen.');
 return result;
}

export async function createSeriesEvent(ctx,{input,repeat,requestId}){
 const rule=validRepeatInput(repeat);
 if(!rule)throw problem(400,'Bitte Wiederholung und Zeitzone prüfen.');
 const start=resolveSeriesStart(rule,localDate(input.startsAt,rule.timeZone));
 if(!start)throw problem(400,'Das Serienende muss ab dem ersten Termin und höchstens 730 Tage danach liegen.');
 const {hour,minute,second}=zonedParts(input.startsAt,rule.timeZone);
 const row={
  workspace_id:ctx.workspaceId,team_id:input.teamId,created_by:ctx.user.id,client_request_id:requestId??null,
  title:input.title,kind:input.kind,location:input.location,notes:input.notes,
  frequency:rule.frequency,weekdays:rule.weekdays,day_of_month:rule.dayOfMonth,ends_on:rule.endsOn,
  starts_on:start.startsOn,starts_time:[hour,minute,second].map(n=>String(n).padStart(2,'0')).join(':'),time_zone:rule.timeZone,
  duration_minutes:minutes(input.startsAt,input.endsAt,1,1440),meet_offset_minutes:minutes(input.startsAt,input.meetAt,0,1440),
  response_offset_minutes:minutes(input.startsAt,input.responseDeadline,0,10080),
 };
 // Eingabe zuerst pruefen (400 vor 403), danach die Berechtigung.
 const access=await loadAccess(ctx);
 if(!canManageTeam(access,input.teamId))throw problem(403,'Keine Berechtigung für diese Mannschaft.');
 let series;
 try{
  [series]=await cloudQuery(ctx,'event_series','POST',row,IGNORE_DUPLICATES);
 }catch(error){
  // PostgREST kann bei partiellen Unique-Indizes trotz ignore-duplicates 23505 liefern.
  if(!requestId||error.upstream?.code!=='23505')throw error;
 }
 if(!series&&requestId){
  [series]=await cloudQuery(ctx,`event_series?workspace_id=eq.${ctx.workspaceId}&client_request_id=eq.${requestId}&select=${SERIES_FIELDS}`);
 }
 if(!series)throw problem(409,'Die Serie konnte nicht angelegt werden.');
 // Nach einem Abbruch zwischen Serienanlage und Terminen die Anlage fortsetzen.
 if(!series.materialized_until&&!series.ended_at){
  const horizon=seriesHorizon(Date.now(),series.time_zone);
  await materializeSeries(ctx,series,horizon<series.starts_on?series.starts_on:horizon);
 }
 const [event]=await cloudQuery(ctx,eventsPath(ctx,series.id)+'&series_date=eq.'+series.starts_on+'&limit=1');
 if(!event)throw problem(409,'Der erste Serientermin wurde nicht gefunden.');
 return {series,event};
}

function occurrence(ctx,series,slot){
 const starts_at=slotInstant(slot,series.starts_time,series.time_zone);
 const offset=(minutes,sign)=>minutes==null?null:new Date(Date.parse(starts_at)+sign*minutes*60000).toISOString();
 return {
  workspace_id:ctx.workspaceId,team_id:series.team_id,created_by:ctx.user.id,kind:series.kind,title:series.title,
  location:series.location,notes:series.notes,starts_at,ends_at:offset(series.duration_minutes,1),
  meet_at:offset(series.meet_offset_minutes,-1),response_deadline:offset(series.response_offset_minutes,-1),
  series_id:series.id,series_date:slot,series_status:'regular',
 };
}

export async function materializeSeries(ctx,series,horizon){
 if(series.ended_at||series.materialized_until>=horizon)return 0;
 const from=series.materialized_until?addDays(series.materialized_until,1):series.starts_on;
 const slots=seriesSlots({frequency:series.frequency,weekdays:series.weekdays,dayOfMonth:series.day_of_month,
  startsOn:series.starts_on,endsOn:series.ends_on},{from,to:horizon});
 let inserted=[];
 if(slots.length){
  const rows=slots.map(slot=>occurrence(ctx,series,slot));
  try{
   inserted=await cloudQuery(ctx,'events','POST',rows,IGNORE_DUPLICATES);
  }catch(error){
   if(error.upstream?.code!=='23505')throw error;
   const existing=await cloudQuery(ctx,eventsPath(ctx,series.id)+`&series_date=gte.${from}&series_date=lte.${slots.at(-1)}&select=series_date`);
   const dates=new Set(existing.map(row=>row.series_date));
   const missing=rows.filter(row=>!dates.has(row.series_date));
   if(missing.length)inserted=await cloudQuery(ctx,'events','POST',missing,IGNORE_DUPLICATES);
  }
 }
 // Bei langen Rückständen darf das Limit keine noch fehlenden Slots überspringen.
 const until=slots.length===366?slots.at(-1):horizon;
 const updated=await cloudQuery(ctx,seriesPath(ctx,series.id)+'&ended_at=is.null','PATCH',{
  materialized_until:until,updated_at:new Date().toISOString(),
 });
 if(!updated.length)throw problem(403,'Die Serie konnte nicht verlängert werden.');
 return inserted.length;
}

async function dueSeries(ctx,access,now,fields){
 const rows=await cloudQuery(ctx,`event_series?workspace_id=eq.${ctx.workspaceId}&ended_at=is.null&select=${fields}`);
 return rows.filter(s=>!s.ended_at&&canManageTeam(access,s.team_id)
  &&(!s.ends_on||s.ends_on>=localDate(now,s.time_zone))
  &&(!s.materialized_until||s.materialized_until<seriesHorizon(now,s.time_zone)));
}

export async function needsExtend(ctx,access,now){
 return (await dueSeries(ctx,access,now,'team_id,ends_on,time_zone,materialized_until,ended_at')).length>0;
}

export async function extendSeries(ctx,{now=Date.now()}={}){
 const access=await loadAccess(ctx);
 const series=await dueSeries(ctx,access,now,SERIES_FIELDS);
 let extended=0;
 for(const row of series)extended+=await materializeSeries(ctx,row,seriesHorizon(now,row.time_zone));
 return {extended};
}

export async function endSeries(ctx,{id,fromDate}){
 if(!isUuid(id)||!addDays(fromDate,0))throw problem(400,'Ungültige Serie oder ungültiges Datum.');
 const path=seriesPath(ctx,id);
 const [series]=await cloudQuery(ctx,path+'&select=id,team_id,starts_on,ends_on,time_zone');
 if(!series)throw problem(404,'Serie nicht gefunden.');
 const access=await loadAccess(ctx);
 if(!canManageTeam(access,series.team_id))throw problem(403,'Keine Berechtigung für diese Mannschaft.');
 const timestamp=Date.now();
 if(fromDate<localDate(timestamp,series.time_zone))throw problem(400,'Eine Serie kann nur ab heute beendet werden.');
 const events=eventsPath(ctx,id);
 const fromStart=fromDate<=series.starts_on;
 if(fromStart){
  // Vorverlegte Termine behalten ihr series_date. Nur ohne Historie per Kaskade löschen.
  const rows=await cloudQuery(ctx,events+'&select=starts_at&order=starts_at.asc');
  if(rows.every(row=>Date.parse(row.starts_at)>=timestamp)){
   const deleted=await cloudQuery(ctx,path,'DELETE');
   if(!deleted.length)throw problem(403,'Die Serie konnte nicht gelöscht werden.');
   return {removed:rows.length};
  }
 }
 const now=new Date(timestamp).toISOString();
 const rows=await cloudQuery(ctx,events+'&series_date=gte.'+fromDate+'&starts_at=gte.'+encodeURIComponent(now),'DELETE');
 const until=fromStart?series.starts_on:addDays(fromDate,-1);
 const updated=await cloudQuery(ctx,path,'PATCH',{
  ends_on:series.ends_on&&series.ends_on<until?series.ends_on:until,ended_at:now,updated_at:now,
 });
 if(!updated.length)throw problem(403,'Die Serie konnte nicht beendet werden.');
 return {removed:rows.length};
}

export async function seriesForEvents(ctx,rows){
 const ids=[...new Set(rows.map(row=>row.series_id).filter(Boolean))];
 if(!ids.length)return new Map();
 const series=await cloudQuery(ctx,`event_series?id=in.(${ids.join(',')})&workspace_id=eq.${ctx.workspaceId}&select=id,frequency,weekdays,day_of_month,ends_on,ended_at`);
 return new Map(series.map(s=>[s.id,{id:s.id,frequency:s.frequency,weekdays:s.weekdays,dayOfMonth:s.day_of_month,endsOn:s.ends_on,endedAt:s.ended_at}]));
}
