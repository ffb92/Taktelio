// Mannschaftskasse: Beiträge mit Zahlungsstand je Kaderspieler, Ein-/Ausgaben
// und Kassenstand. Sichtbarkeit und Schreibrechte setzt die Datenbank durch
// (RLS); der Worker prüft Mannschaften und Eingaben für verständliche Meldungen
// und einheitliche Antwortformen.
import {cloudContext,cloudQuery} from './storage.mjs';
import {isUuid,cleanText} from '../shared/events.mjs';
import {
 CASH_LIMITS,normalizeFeeInput,normalizeFeeEdit,normalizeEntryInput,normalizeEntryEdit,
 normalizeChargeInput,cashBalance,
} from '../shared/cash.mjs';
import {remindOpenCharges} from './cash-reminders.mjs';

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const sameOrigin=request=>request.headers.get('origin')===new URL(request.url).origin;

const TEAM_FORBIDDEN='Keine Berechtigung für diese Mannschaft.';
const NOT_FOUND='Eintrag nicht gefunden.';
const FEE_PAID_EDIT='Der Beitrag hat schon bezahlte Zahlungen und lässt sich nicht mehr ändern.';
const FEE_PAID_DELETE='Der Beitrag hat schon bezahlte Zahlungen und lässt sich nicht löschen.';
// Solange die Kassen-Migration nicht eingespielt ist, fehlt Tabelle oder Funktion.
const NOT_RELEASED='Die Mannschaftskasse ist noch nicht freigeschaltet.';
const SAVE_FAILED='Die Mannschaftskasse konnte nicht geladen oder gespeichert werden. Bitte erneut versuchen.';
const INVALID='Ungültige Anfrage.';
const METHOD_NOT_ALLOWED='Methode nicht erlaubt.';
const ORIGIN_FORBIDDEN='Anfrage nicht erlaubt.';
const ROUTE_NOT_FOUND='Nicht gefunden.';
const UNKNOWN_NAME='Unbekannt';
const BODY_LIMIT=20000;

const ROUTES={
 '/api/cash':['GET'],
 '/api/cash/mine':['GET'],
 '/api/cash/report':['GET'],
 '/api/cash/remind':['POST'],
 '/api/cash/fees':['POST','PATCH','DELETE'],
 '/api/cash/charges':['PATCH'],
 '/api/cash/entries':['POST','PATCH','DELETE'],
};

const FEE_FIELDS='id,title,season,amount_cents,due_on,created_at';
const ENTRY_FIELDS='id,kind,amount_cents,entry_date,description,created_at';
const FEE_LOAD_FIELDS='id,team_id,workspace_id';
const ENTRY_LOAD_FIELDS='id,team_id,workspace_id';
const CHARGE_FIELDS='fee_id,user_id,status,paid_on,note';

const missingSchema=error=>['PGRST202','PGRST205','42P01','42883'].includes(error?.upstream?.code);

// Fehlermeldung eines Normalisierers als 400-Antwort.
/** @param {{ok:boolean,value?:*,error?:string}} input */
function invalidRequest(input){
 return json({error:typeof input.error==='string'?input.error:INVALID},400);
}

async function body(request){
 const raw=await request.text();
 if(new TextEncoder().encode(raw).length>BODY_LIMIT)return {error:json({error:'Anfrage zu groß.'},413)};
 let value;
 try{value=JSON.parse(raw)}catch{return {error:json({error:INVALID},400)}}
 if(!value||typeof value!=='object'||Array.isArray(value))return {error:json({error:INVALID},400)};
 return {value};
}

// Kalendertag unabhängig vom Treibertyp als JJJJ-MM-TT.
function dateOnly(value){
 if(typeof value==='string')return value.slice(0,10);
 if(value instanceof Date)return value.toISOString().slice(0,10);
 return null;
}

const namesFromRoster=roster=>new Map((roster||[]).map(person=>[person.user_id,person.name]));

// PostgREST-Filterwert in Anfuehrungszeichen; doppelte Anfuehrungszeichen und
// Backslash werden escaped, damit der Wert nicht aus dem Filter ausbricht.
function quoteFilter(value){
 return '"'+value.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"';
}

function toCharge(row,names){
 return {
  userId:row.user_id,
  name:names.get(row.user_id)||UNKNOWN_NAME,
  status:row.status,
  paidOn:dateOnly(row.paid_on),
  note:row.note??'',
 };
}

function countsOf(charges){
 const counts={open:0,paid:0,waived:0};
 for(const charge of charges)if(charge.status in counts)counts[charge.status]++;
 return counts;
}

function toFee(row,rawCharges,names){
 const charges=(rawCharges||[]).map(charge=>toCharge(charge,names))
  .sort((a,b)=>a.name.localeCompare(b.name,'de')||String(a.userId).localeCompare(String(b.userId)));
 const counts=countsOf(charges);
 const amount=row.amount_cents||0;
 return {
  id:row.id,
  title:row.title,
  season:row.season??'',
  amountCents:row.amount_cents,
  dueOn:dateOnly(row.due_on),
  createdAt:row.created_at,
  counts,
  paidCents:counts.paid*amount,
  openCents:counts.open*amount,
  charges,
 };
}

// Fee-Form ohne charges, wie sie PATCH /api/cash/fees zurückgibt.
function feeSummary(row,rawCharges,names){
 const {charges:_charges,...summary}=toFee(row,rawCharges,names);
 return summary;
}

function toEntry(row){
 return {
  id:row.id,
  kind:row.kind,
  amountCents:row.amount_cents,
  entryDate:dateOnly(row.entry_date),
  description:row.description,
  createdAt:row.created_at,
 };
}

async function teamAccess(ctx){
 const teams=await cloudQuery(ctx,'teams?workspace_id=eq.'+ctx.workspaceId+'&select=id,name');
 const rows=teams||[];
 const workspaceTeamIds=new Set(rows.map(team=>team.id));
 if(['owner','admin'].includes(ctx.role))return {ids:workspaceTeamIds,teams:rows};
 const [coached,treasured]=await Promise.all([
  cloudQuery(ctx,'team_members?user_id=eq.'+ctx.user.id+'&role=eq.coach&select=team_id'),
  cloudQuery(ctx,'team_treasurers?user_id=eq.'+ctx.user.id+'&select=team_id'),
 ]);
 const ids=new Set();
 for(const row of [...(coached||[]),...(treasured||[])])if(workspaceTeamIds.has(row.team_id))ids.add(row.team_id);
 return {ids,teams:rows};
}

// Set der Mannschafts-IDs mit Kassenrecht im aktiven Verein.
export async function cashTeamIds(ctx){
 return (await teamAccess(ctx)).ids;
}

const accessIds=async ctx=>(await teamAccess(ctx)).ids;
const requireTeam=(ids,teamId)=>ids.has(teamId)?null:json({error:TEAM_FORBIDDEN},403);

export function cashFailure(error){
 if(missingSchema(error))return json({error:NOT_RELEASED,code:'unavailable'},503);
 if(error?.upstream?.code==='42501')return json({error:TEAM_FORBIDDEN},403);
 if(error?.upstream)console.error('cash_api_failed',JSON.stringify({status:error.upstream.status,code:error.upstream.code,table:error.upstream.table}));
 else console.error('cash_api_failed',JSON.stringify({message:typeof error?.message==='string'?error.message.slice(0,200):'unbekannt'}));
 return json({error:SAVE_FAILED},500);
}

async function loadOverview(ctx,access,teamId,{season=''}={}){
 const team=access.teams.find(row=>row.id===teamId);
 const seasonQuery=season?'&season=eq.'+encodeURIComponent(quoteFilter(season)):'';
 const [feeRows,entryRows,roster]=await Promise.all([
  cloudQuery(ctx,'team_fees?team_id=eq.'+teamId+'&workspace_id=eq.'+ctx.workspaceId+'&select='+FEE_FIELDS+seasonQuery+'&order=created_at.desc'),
  cloudQuery(ctx,'team_cash_entries?team_id=eq.'+teamId+'&workspace_id=eq.'+ctx.workspaceId+'&select='+ENTRY_FIELDS+'&order=entry_date.desc,created_at.desc'),
  cloudQuery(ctx,'rpc/workspace_roster','POST',{wid:ctx.workspaceId}),
 ]);
 const names=namesFromRoster(roster);
 const feeRowsSorted=(feeRows||[]).slice().sort((a,b)=>(Date.parse(b.created_at)||0)-(Date.parse(a.created_at)||0));
 let chargeRows=[];
 if(feeRowsSorted.length){
  chargeRows=await cloudQuery(ctx,'team_fee_charges?fee_id=in.('+feeRowsSorted.map(fee=>fee.id).join(',')+')&select='+CHARGE_FIELDS)||[];
 }
 const chargesByFee=new Map();
 for(const charge of chargeRows){
  if(!chargesByFee.has(charge.fee_id))chargesByFee.set(charge.fee_id,[]);
  chargesByFee.get(charge.fee_id).push(charge);
 }
 const fees=feeRowsSorted.map(row=>toFee(row,chargesByFee.get(row.id)||[],names));
 const entryRowsSorted=(entryRows||[]).slice().sort((a,b)=>
  String(dateOnly(b.entry_date)||'').localeCompare(String(dateOnly(a.entry_date)||''))
  ||(Date.parse(b.created_at)||0)-(Date.parse(a.created_at)||0));
 const entries=entryRowsSorted.map(toEntry);
 const paidCents=fees.reduce((sum,fee)=>sum+fee.paidCents,0);
 const incomeCents=entries.filter(entry=>entry.kind==='income').reduce((sum,entry)=>sum+(entry.amountCents||0),0);
 const expenseCents=entries.filter(entry=>entry.kind==='expense').reduce((sum,entry)=>sum+(entry.amountCents||0),0);
 const balanceCents=cashBalance({paidCents,incomeCents,expenseCents});
 return {
  teamId,
  teamName:team?.name||'Mannschaft',
  stand:{paidCents,incomeCents,expenseCents,balanceCents},
  fees,
  entries,
 };
}

async function overview(ctx,access,teamId){
 return json(await loadOverview(ctx,access,teamId));
}

function toMineCharge(row){
 return {
  feeId:row.fee_id,
  title:row.title,
  teamName:row.team_name,
  season:row.season??'',
  amountCents:row.amount_cents,
  dueOn:dateOnly(row.due_on),
  status:row.status,
  paidOn:dateOnly(row.paid_on),
 };
}

export async function cashApi(request){
 const url=new URL(request.url),method=request.method,path=url.pathname;
 try{
  if(!['GET','POST','PATCH','DELETE'].includes(method))return json({error:METHOD_NOT_ALLOWED},405);
  const allowed=Object.hasOwn(ROUTES,path)?ROUTES[path]:null;
  if(!allowed)return json({error:ROUTE_NOT_FOUND},404);
  if(!allowed.includes(method))return json({error:METHOD_NOT_ALLOWED},405);
  if(method!=='GET'&&!sameOrigin(request))return json({error:ORIGIN_FORBIDDEN},403);

  let ctx;
  try{ctx=await cloudContext(request)}
  catch(error){
   const message=error?.message||'Bitte anmelden.';
   return json({error:message},message==='Bitte anmelden.'?401:403);
  }

  if(path==='/api/cash/mine'){
   const rows=await cloudQuery(ctx,'rpc/my_cash_charges','POST',{p_workspace:ctx.workspaceId});
   return json({charges:(rows||[]).map(toMineCharge)});
  }

  if(path==='/api/cash/report'){
   const teamId=url.searchParams.get('teamId');
   if(!isUuid(teamId))return json({error:INVALID},400);
   const access=await teamAccess(ctx);
   const forbidden=requireTeam(access.ids,teamId);
   if(forbidden)return forbidden;
   const rawSeason=(url.searchParams.get('season')||'').trim();
   const season=cleanText(rawSeason,CASH_LIMITS.seasonMax);
   if(season===null)return json({error:INVALID},400);
   const data=await loadOverview(ctx,access,teamId,{season});
   return json({...data,season});
  }

  if(path==='/api/cash'){
   const access=await teamAccess(ctx);
   const teamId=url.searchParams.get('teamId');
   if(teamId===null||teamId===''){
    const teams=access.teams.filter(team=>access.ids.has(team.id))
     .map(team=>({id:team.id,name:team.name}))
     .sort((a,b)=>a.name.localeCompare(b.name,'de'));
    return json({teams});
   }
   if(!isUuid(teamId))return json({error:INVALID},400);
   const forbidden=requireTeam(access.ids,teamId);
   if(forbidden)return forbidden;
   return await overview(ctx,access,teamId);
  }

  if(path==='/api/cash/remind'){
   const parsed=await body(request);
   if(parsed.error)return parsed.error;
   const b=parsed.value;
   if(!isUuid(b.teamId))return json({error:INVALID},400);
   const hasFee=b.feeId!==undefined&&b.feeId!==null;
   if(hasFee&&!isUuid(b.feeId))return json({error:INVALID},400);
   const feeId=hasFee?b.feeId:null;
   const forbidden=requireTeam(await accessIds(ctx),b.teamId);
   if(forbidden)return forbidden;
   if(feeId){
    const rows=await cloudQuery(ctx,'team_fees?id=eq.'+feeId+'&team_id=eq.'+b.teamId+'&workspace_id=eq.'+ctx.workspaceId+'&select='+FEE_LOAD_FIELDS);
    if(!rows?.length)return json({error:NOT_FOUND},404);
   }
   try{
    const result=await remindOpenCharges(ctx,b.teamId,feeId,{origin:new URL(request.url).origin});
    return json(result);
   }catch(error){
    if(error?.status===403)return json({error:TEAM_FORBIDDEN},403);
    if(error?.status===404)return json({error:NOT_FOUND},404);
    if(error?.status===400)return json({error:INVALID},400);
    return cashFailure(error);
   }
  }

  if(path==='/api/cash/fees'){
   if(method==='POST'){
    const parsed=await body(request);
    if(parsed.error)return parsed.error;
    const input=normalizeFeeInput(parsed.value);
    if(!input.ok)return invalidRequest(input);
    const value=input.value;
    const forbidden=requireTeam(await accessIds(ctx),value.teamId);
    if(forbidden)return forbidden;
    const result=await cloudQuery(ctx,'rpc/create_team_fee','POST',{
     p_team:value.teamId,p_title:value.title,p_amount_cents:value.amountCents,p_season:value.season,p_due_on:value.dueOn,
    });
    const id=typeof result==='string'?result:Array.isArray(result)?result[0]?.id??result[0]:result?.id??null;
    if(typeof id!=='string'||!id)throw Error('create_team_fee returned no id');
    return json({fee:{id}});
   }

   if(method==='PATCH'){
    const parsed=await body(request);
    if(parsed.error)return parsed.error;
    const b=parsed.value;
    if(!isUuid(b.id))return json({error:INVALID},400);
    const input=normalizeFeeEdit(b);
    if(!input.ok)return invalidRequest(input);
    const rows=await cloudQuery(ctx,'team_fees?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+FEE_LOAD_FIELDS);
    if(!rows?.length)return json({error:NOT_FOUND},404);
    const forbidden=requireTeam(await accessIds(ctx),rows[0].team_id);
    if(forbidden)return forbidden;
    const paid=await cloudQuery(ctx,'team_fee_charges?fee_id=eq.'+b.id+'&status=eq.paid&select=fee_id&limit=1');
    if(paid?.length)return json({error:FEE_PAID_EDIT},409);
    const value=input.value;
    const updated=await cloudQuery(ctx,'team_fees?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId,'PATCH',{
     title:value.title,amount_cents:value.amountCents,season:value.season,due_on:value.dueOn,
     updated_at:new Date().toISOString(),
    });
    if(!updated?.length)return json({error:NOT_FOUND},404);
    const chargeRows=await cloudQuery(ctx,'team_fee_charges?fee_id=eq.'+b.id+'&select='+CHARGE_FIELDS);
    return json({fee:feeSummary(updated[0],chargeRows||[],new Map())});
   }

   // DELETE Beitrag.
   const id=url.searchParams.get('id');
   if(!isUuid(id))return json({error:INVALID},400);
   const rows=await cloudQuery(ctx,'team_fees?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+FEE_LOAD_FIELDS);
   if(!rows?.length)return json({error:NOT_FOUND},404);
   const forbidden=requireTeam(await accessIds(ctx),rows[0].team_id);
   if(forbidden)return forbidden;
   const paid=await cloudQuery(ctx,'team_fee_charges?fee_id=eq.'+id+'&status=eq.paid&select=fee_id&limit=1');
   if(paid?.length)return json({error:FEE_PAID_DELETE},409);
   await cloudQuery(ctx,'team_fees?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId,'DELETE',undefined,'return=minimal');
   return json({ok:true});
  }

  if(path==='/api/cash/charges'){
   const parsed=await body(request);
   if(parsed.error)return parsed.error;
   const input=normalizeChargeInput(parsed.value);
   if(!input.ok)return invalidRequest(input);
   const value=input.value;
   const rows=await cloudQuery(ctx,'team_fees?id=eq.'+value.feeId+'&workspace_id=eq.'+ctx.workspaceId+'&select='+FEE_LOAD_FIELDS);
   if(!rows?.length)return json({error:NOT_FOUND},404);
   const forbidden=requireTeam(await accessIds(ctx),rows[0].team_id);
   if(forbidden)return forbidden;
   const updated=await cloudQuery(ctx,'team_fee_charges?fee_id=eq.'+value.feeId+'&user_id=eq.'+value.userId,'PATCH',{
    status:value.status,paid_on:value.paidOn,note:value.note,updated_at:new Date().toISOString(),
   });
   if(!updated?.length)return json({error:NOT_FOUND},404);
   return json({charge:{feeId:value.feeId,userId:value.userId,status:value.status,paidOn:value.paidOn,note:value.note}});
  }

  // /api/cash/entries: POST, PATCH, DELETE.
  if(method==='POST'){
   const parsed=await body(request);
   if(parsed.error)return parsed.error;
   const input=normalizeEntryInput(parsed.value);
   if(!input.ok)return invalidRequest(input);
   const value=input.value;
   const forbidden=requireTeam(await accessIds(ctx),value.teamId);
   if(forbidden)return forbidden;
   const rows=await cloudQuery(ctx,'team_cash_entries','POST',{
    workspace_id:ctx.workspaceId,team_id:value.teamId,kind:value.kind,amount_cents:value.amountCents,
    entry_date:value.entryDate,description:value.description,created_by:ctx.user.id,
   });
   if(!rows?.length)throw Error('insert returned no row');
   return json({entry:toEntry(rows[0])});
  }

  if(method==='PATCH'){
   const parsed=await body(request);
   if(parsed.error)return parsed.error;
   const b=parsed.value;
   if(!isUuid(b.id))return json({error:INVALID},400);
   const input=normalizeEntryEdit(b);
   if(!input.ok)return invalidRequest(input);
   const rows=await cloudQuery(ctx,'team_cash_entries?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+ENTRY_LOAD_FIELDS);
   if(!rows?.length)return json({error:NOT_FOUND},404);
   const forbidden=requireTeam(await accessIds(ctx),rows[0].team_id);
   if(forbidden)return forbidden;
   const value=input.value;
   const updated=await cloudQuery(ctx,'team_cash_entries?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId,'PATCH',{
    kind:value.kind,amount_cents:value.amountCents,entry_date:value.entryDate,description:value.description,
    updated_at:new Date().toISOString(),
   });
   if(!updated?.length)return json({error:NOT_FOUND},404);
   return json({entry:toEntry(updated[0])});
  }

  // DELETE Eintrag.
  const id=url.searchParams.get('id');
  if(!isUuid(id))return json({error:INVALID},400);
  const rows=await cloudQuery(ctx,'team_cash_entries?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&select='+ENTRY_LOAD_FIELDS);
  if(!rows?.length)return json({error:NOT_FOUND},404);
  const forbidden=requireTeam(await accessIds(ctx),rows[0].team_id);
  if(forbidden)return forbidden;
  await cloudQuery(ctx,'team_cash_entries?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId,'DELETE',undefined,'return=minimal');
  return json({ok:true});
 }catch(error){
  return cashFailure(error);
 }
}
