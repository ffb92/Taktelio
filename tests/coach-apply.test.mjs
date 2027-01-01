import test from 'node:test';
import assert from 'node:assert/strict';
import {coachApi} from '../worker/coach.mjs';

const ws='11111111-1111-4111-8111-111111111111';
const otherWs='44444444-4444-4444-8444-444444444444';
const teamA='22222222-2222-4222-8222-222222222222';
const teamB='33333333-3333-4333-8333-333333333333';
const convId='99999999-9999-4999-8999-999999999991';
const convForeignUser='99999999-9999-4999-8999-999999999993';
const convForeignWs='99999999-9999-4999-8999-999999999994';
const planId='77777777-7777-4777-8777-777777777771';
const foreignPlanId='77777777-7777-4777-8777-777777777772';
const unknownPlanId='77777777-7777-4777-8777-777777777773';
const msgPlan='88888888-8888-4888-8888-888888888881';
const msgDiscard='88888888-8888-4888-8888-888888888882';
const msgChange='88888888-8888-4888-8888-888888888883';
const msgBadChange='88888888-8888-4888-8888-888888888884';
const msgBadMinutes='88888888-8888-4888-8888-888888888885';
const msgBadPlan='88888888-8888-4888-8888-888888888886';
const msgForeignPlan='88888888-8888-4888-8888-888888888887';
const msgExercise='88888888-8888-4888-8888-888888888888';
const msgSecond='88888888-8888-4888-8888-888888888889';
const msgUser='88888888-8888-4888-8888-888888888890';
const msgNoProposal='88888888-8888-4888-8888-888888888891';
const msgForeign='88888888-8888-4888-8888-888888888892';
const msgTeamPlan='88888888-8888-4888-8888-888888888893';
const unknownMsg='88888888-8888-4888-8888-888888888899';
const eventA='55555555-5555-4555-8555-555555555551';
const eventB='55555555-5555-4555-8555-555555555552';
const eventPlanned='55555555-5555-4555-8555-555555555553';

function block(phase,extra={}){
 return {
  sourceExerciseId:'',title:'Block',phase,minutes:30,groups:[12],
  organization:'Aufbau',materials:'Bälle',fieldSize:'Platz',
  steps:['Schritt'],coaching:['Punkt'],easier:'',harder:'',
  diagram:{caption:'',objects:[],arrows:[]},
  ...extra,
 };
}

function record(overrides={}){
 const criteria={age:'U13',players:12,minutes:60,goal:'Passspiel',material:'Bälle',space:'Platz',notes:'',...(overrides.criteria||{})};
 const blocks=overrides.blocks||[
  block('Hauptteil',{minutes:30,bufferMinutes:2,netPlayingMinutes:20}),
  block('Spielform',{minutes:30,bufferMinutes:2,netPlayingMinutes:20}),
 ];
 return {
  criteria,
  mode:'hybrid',
  plan:{title:'T',summary:'S',blocks},
 };
}

// PostgREST-Filter eq., is.null und gte. der Form key=... nachbilden.
function queryFilters(params,keys){
 return row=>keys.every(key=>{
  const raw=params.get(key);
  if(raw===null)return true;
  if(raw.startsWith('eq.'))return String(row[key]??'')===raw.slice(3);
  if(raw==='is.null')return row[key]===null||row[key]===undefined;
  if(raw.startsWith('gte.'))return String(row[key]??'')>=raw.slice(4);
  return true;
 });
}
function pickFields(row,select){
 if(!select||select==='*')return {...row};
 const out={};
 for(const key of select.split(',')){
  const name=key.trim();
  if(Object.hasOwn(row,name))out[name]=row[name];
 }
 return out;
}

// Zustands-Backend fuer Vorschlaege: training_plans, coach_messages,
// coach_conversations, Termine, Katalog, Sitzung und Rechteprofil. Schreibende
// Aufrufe veraendern den Zustand, damit Status und Folgewirkung pruefbar sind.
function backend({
 role='trainer',
 conversations=[],
 messages=[],
 plans=[],
 events=[],
 exercises=[],
 teams=[{id:teamA,name:'C-Jugend',workspace_id:ws}],
 coachingTeams=[teamA],
 claimLostFor=null,
 failPlansInsert=false,
 emptyPlanPatch=false,
}={}){
 let clock=0;
 const stamp=()=>new Date(Date.UTC(2027,0,1,10,0,clock++)).toISOString();
 const state={
  conversations:conversations.map(row=>({...row})),
  messages:messages.map(row=>({...row})),
  plans:plans.map(row=>({...row})),
 };
 const teamRows=teams.map(row=>({...row}));
 const teamMemberRows=coachingTeams.map(team=>({team_id:team,user_id:'user-a',role:'coach'}));
 const eventRows=events.map(row=>({...row}));
 const exerciseRows=exercises.map(row=>({...row}));
 const calls=[];
 const original=globalThis.fetch;
 globalThis.fetch=async(input,options={})=>{
  const target=String(input);
  const method=(options.method||'GET').toUpperCase();
  let body=null;
  try{body=options.body?JSON.parse(options.body):null}catch{}
  const path=target.includes('/rest/v1/')?target.slice(target.indexOf('/rest/v1/')+'/rest/v1/'.length):target;
  calls.push({url:target,path,method,body,prefer:options.headers?.Prefer||null});
  if(target.includes('/auth/v1/user'))return Response.json({id:'user-a',email_confirmed_at:'2026-01-01'});
  if(target.startsWith('https://api.openai.com/'))throw Error('Unerwarteter Modellaufruf');
  if(!target.includes('/rest/v1/'))throw Error('Unerwartete Abfrage: '+target);
  if(path.startsWith('rpc/ai_gate'))throw Error('Unerwarteter Aufruf: ai_gate');
  const [table,query='']=path.split('?');
  const params=new URLSearchParams(query);
  if(table==='memberships')return Response.json([{role}]);
  if(table==='workspaces')return Response.json([{name:'SC Muster'}]);
  if(table==='team_permissions')return Response.json([]);
  if(table==='teams'){
   const match=queryFilters(params,['id','workspace_id']);
   return Response.json(teamRows.filter(match).map(row=>pickFields(row,params.get('select'))));
  }
  if(table==='team_members'){
   const match=queryFilters(params,['team_id','user_id','role']);
   return Response.json(teamMemberRows.filter(match).map(row=>pickFields(row,params.get('select'))));
  }
  if(table==='exercises'){
   const match=queryFilters(params,['id']);
   let rows=exerciseRows.filter(match);
   if(params.get('order')==='id')rows=[...rows].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
   const limit=Number(params.get('limit'));
   if(limit)rows=rows.slice(0,limit);
   return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
  }
  if(table==='events'){
   const match=queryFilters(params,['id','workspace_id','team_id','cancelled_at','starts_at']);
   let rows=eventRows.filter(match);
   if(params.get('order')==='starts_at.asc')rows=[...rows].sort((a,b)=>String(a.starts_at).localeCompare(String(b.starts_at)));
   const limit=Number(params.get('limit'));
   if(limit)rows=rows.slice(0,limit);
   return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
  }
  if(table==='coach_conversations'){
   const match=queryFilters(params,['id','workspace_id','user_id','team_id']);
   if(method==='GET'){
    let rows=state.conversations.filter(match);
    if(params.get('order')==='updated_at.desc')rows=[...rows].sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)));
    const limit=Number(params.get('limit'));
    if(limit)rows=rows.slice(0,limit);
    return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
   }
   if(method==='PATCH'){
    const rows=state.conversations.filter(match);
    for(const row of rows)Object.assign(row,body);
    return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
   }
  }
  if(table==='coach_messages'){
   const match=queryFilters(params,['id','conversation_id','proposal_status']);
   if(method==='GET'){
    let rows=state.messages.filter(match);
    if(params.get('order')==='created_at.desc')rows=[...rows].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
    else if(params.get('order')==='created_at.asc')rows=[...rows].sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));
    const limit=Number(params.get('limit'));
    if(limit)rows=rows.slice(0,limit);
    return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
   }
   if(method==='PATCH'){
    // Simuliert eine zwischenzeitliche Aenderung durch einen parallelen Aufruf:
    // die bedingte Statusanforderung trifft keine offene Zeile mehr.
    if(params.get('proposal_status')==='eq.open'&&claimLostFor){
     const conflict=state.messages.find(row=>row.id===claimLostFor);
     if(conflict&&conflict.proposal_status==='open'){
      conflict.proposal_status='discarded';
      return Response.json([]);
     }
    }
    const rows=state.messages.filter(match);
    for(const row of rows)Object.assign(row,body);
    return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
   }
  }
  if(table==='training_plans'){
   const match=queryFilters(params,['id','workspace_id','team_id']);
   if(method==='GET'){
    let rows=state.plans.filter(match);
    if(params.get('order')==='updated_at.desc')rows=[...rows].sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)));
    const limit=Number(params.get('limit'));
    if(limit)rows=rows.slice(0,limit);
    return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
   }
   if(method==='POST'){
    if(failPlansInsert)return Response.json([]);
    const now=stamp();
    const row={id:crypto.randomUUID(),created_at:now,updated_at:now,team_id:null,...body};
    state.plans.push(row);
    return Response.json([row]);
   }
   if(method==='PATCH'){
    if(emptyPlanPatch)return Response.json([]);
    const rows=state.plans.filter(match);
    for(const row of rows)Object.assign(row,body);
    return Response.json(rows.map(row=>pickFields(row,params.get('select'))));
   }
  }
  throw Error('Unerwartete Abfrage: '+path);
 };
 return {calls,state,restore:()=>{globalThis.fetch=original}};
}

// Anfrage an /api/coach mit Sitzungscookie und Verein; Nicht-GET traegt den passenden Origin.
function coachRequest(body,{method='POST',path='/api/coach/apply',origin='https://example.com',cookie='__Host-trainer-access=token'}={}){
 const headers={'x-workspace-id':ws};
 if(cookie)headers.cookie=cookie;
 if(method!=='GET'&&origin!==null)headers.origin=origin;
 const payload=body===undefined||body===null?undefined:(typeof body==='string'?body:JSON.stringify(body));
 if(payload!==undefined)headers['content-type']='application/json';
 return new Request('https://example.com'+path,{method,headers,body:payload});
}

function ownConversation(){
 return {id:convId,workspace_id:ws,user_id:'user-a',team_id:null,title:'Plan',created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T09:00:00.000Z'};
}

function assistantMessage(id,proposal,extra={}){
 return {id,conversation_id:convId,role:'assistant',content:'Vorschlag',proposal,proposal_status:'open',created_at:'2027-01-01T08:02:00.000Z',...extra};
}

function trainingPlansCalls(b,method){
 return b.calls.filter(call=>call.path.startsWith('training_plans')&&(!method||call.method===method));
}

test('discard setzt den Vorschlag auf discarded und schreibt keine Einheit',async()=>{
 const proposal={kind:'plan',record:record(),teamId:null};
 const b=backend({
  conversations:[ownConversation()],
  messages:[assistantMessage(msgDiscard,proposal)],
 });
 try{
  const response=await coachApi(coachRequest({messageId:msgDiscard,action:'discard'}),{});
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  assert.equal(b.state.messages[0].proposal_status,'discarded');
  const patch=b.calls.find(call=>call.method==='PATCH'&&call.path.startsWith('coach_messages?id=eq.'+msgDiscard));
  assert.ok(patch);
  assert.match(patch.path,/proposal_status=eq\.open$/);
  assert.equal(patch.prefer,'return=representation');
  assert.deepEqual(patch.body,{proposal_status:'discarded'});
  assert.equal(trainingPlansCalls(b).length,0);
 }finally{b.restore()}
});

test('apply auf einen neuen Plan legt eine eigene Einheit an und antwortet mit dem Record',async()=>{
 const proposal={kind:'plan',record:record(),teamId:null};
 const b=backend({
  conversations:[ownConversation()],
  messages:[assistantMessage(msgPlan,proposal)],
 });
 try{
  const response=await coachApi(coachRequest({messageId:msgPlan,action:'apply'}),{});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.ok,true);
  assert.equal(data.kind,'plan');
  assert.equal(b.state.plans.length,1);
  const row=b.state.plans[0];
  assert.deepEqual(data.record,{id:row.id,payload:proposal.record,teamId:null,mine:true});
  assert.equal(row.workspace_id,ws);
  assert.equal(row.created_by,'user-a');
  assert.equal(row.team_id,null);
  assert.deepEqual(row.payload,proposal.record);
  assert.equal(Object.hasOwn(row.payload,'id'),false);
  assert.equal(Object.hasOwn(row.payload,'created_at'),false);
  assert.equal(Object.hasOwn(row.payload,'updated_at'),false);
  const insert=trainingPlansCalls(b,'POST')[0];
  assert.ok(insert);
  assert.deepEqual(insert.body,{workspace_id:ws,created_by:'user-a',payload:proposal.record,team_id:null});
  assert.equal(insert.prefer,'return=representation');
  const claim=b.calls.find(call=>call.method==='PATCH'&&call.path.startsWith('coach_messages?id=eq.'+msgPlan));
  assert.ok(claim);
  assert.match(claim.path,/proposal_status=eq\.open$/);
  assert.deepEqual(claim.body,{proposal_status:'applied'});
  assert.equal(claim.prefer,'return=representation');
  assert.ok(b.calls.indexOf(claim)<b.calls.indexOf(insert),'Statusanforderung muss vor dem Speichern laufen');
  assert.equal(b.state.messages[0].proposal_status,'applied');
 }finally{b.restore()}
});

test('apply auf einen Mannschaftsplan ohne plans.share ergibt 403 und laesst den Vorschlag offen',async()=>{
 const proposal={kind:'plan',record:record(),teamId:teamA};
 const b=backend({
  conversations:[ownConversation()],
  messages:[assistantMessage(msgTeamPlan,proposal)],
  coachingTeams:[],
 });
 try{
  const response=await coachApi(coachRequest({messageId:msgTeamPlan,action:'apply'}),{});
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,'Nur Trainer dieser Mannschaft können die Einheit für die Mannschaft freigeben.');
  assert.equal(trainingPlansCalls(b,'POST').length,0);
  assert.equal(b.state.plans.length,0);
  assert.equal(b.state.messages[0].proposal_status,'open');
  const teamLookup=b.calls.find(call=>call.path.startsWith('teams?id=eq.'+teamA));
  assert.ok(teamLookup);
  assert.match(teamLookup.path,new RegExp('workspace_id=eq\\.'+ws));
 }finally{b.restore()}
});

test('apply auf einen Mannschaftsplan mit plans.share speichert die Freigabe',async()=>{
 const proposal={kind:'plan',record:record(),teamId:teamA};
 const b=backend({
  conversations:[ownConversation()],
  messages:[assistantMessage(msgPlan,proposal,{id:msgPlan})],
 });
 try{
  const response=await coachApi(coachRequest({messageId:msgPlan,action:'apply'}),{});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.kind,'plan');
  assert.equal(data.record.teamId,teamA);
  assert.equal(b.state.plans[0].team_id,teamA);
 }finally{b.restore()}
});

test('apply auf eine Planänderung patcht die Einheit und laesst die Mannschaft stehen',async()=>{
 // Gespeicherter payload kommt aus jsonb mit anderer Schluesselreihenfolge der Vorgaben.
 const existing=record({
  criteria:{notes:'',space:'Platz',material:'Bälle',goal:'Passspiel',minutes:60,players:12,age:'U13'},
 });
 const changed=structuredClone(record());
 changed.plan.blocks[0].title='Neuer Titel';
 const proposal={
  kind:'planChange',planId,
  changes:[{blockIndex:0,field:'title',from:'Block',to:'Neuer Titel'}],
  record:changed,
 };
 const b=backend({
  conversations:[ownConversation()],
  messages:[assistantMessage(msgChange,proposal)],
  plans:[{
   id:planId,workspace_id:ws,created_by:'user-a',payload:existing,team_id:teamA,
   created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T08:30:00.000Z',
  }],
 });
 try{
  const response=await coachApi(coachRequest({messageId:msgChange,action:'apply'}),{});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.ok,true);
  assert.equal(data.kind,'planChange');
  assert.deepEqual(data.record,{id:planId,payload:changed,teamId:teamA,mine:true});
  assert.equal(b.state.plans.length,1);
  assert.deepEqual(b.state.plans[0].payload,changed);
  assert.equal(b.state.plans[0].team_id,teamA);
  const patch=trainingPlansCalls(b,'PATCH')[0];
  assert.ok(patch);
  assert.ok(patch.path.startsWith('training_plans?id=eq.'+planId));
  assert.deepEqual(patch.body,{payload:changed});
  assert.equal(patch.prefer,'return=representation');
  assert.equal(trainingPlansCalls(b,'POST').length,0);
  assert.equal(b.state.messages[0].proposal_status,'applied');
  const lookup=b.calls.find(call=>call.method==='GET'&&call.path.startsWith('training_plans?id=eq.'+planId));
  assert.ok(lookup);
  assert.match(lookup.path,new RegExp('workspace_id=eq\\.'+ws));
  assert.match(lookup.path,/select=id,payload,team_id,created_by,created_at,updated_at$/);
 }finally{b.restore()}
});

test('apply auf eine Planänderung eines fremden Erstellers ergibt 403 ohne Schreibzugriff',async()=>{
 const existing=record();
 const changed=structuredClone(record());
 changed.plan.blocks[0].title='Neuer Titel';
 const proposal={
  kind:'planChange',planId,
  changes:[{blockIndex:0,field:'title',from:'Block',to:'Neuer Titel'}],
  record:changed,
 };
 const b=backend({
  conversations:[ownConversation()],
  messages:[assistantMessage(msgChange,proposal)],
  plans:[{
   id:planId,workspace_id:ws,created_by:'user-b',payload:existing,team_id:teamA,
   created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T08:30:00.000Z',
  }],
 });
 try{
  const response=await coachApi(coachRequest({messageId:msgChange,action:'apply'}),{});
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,'Nur der Ersteller kann diese Einheit ändern.');
  assert.equal(trainingPlansCalls(b,'PATCH').length,0);
  assert.deepEqual(b.state.plans[0].payload,existing);
  assert.equal(b.state.messages[0].proposal_status,'open');
  assert.equal(b.calls.some(call=>call.method==='PATCH'&&call.path.includes('proposal_status=eq.open')),false);
 }finally{b.restore()}
});

test('apply auf eine Planänderung mit leerem PATCH ergibt 404 und öffnet den Vorschlag wieder',async()=>{
 const existing=record();
 const changed=structuredClone(record());
 changed.plan.blocks[0].title='Neuer Titel';
 const proposal={
  kind:'planChange',planId,
  changes:[{blockIndex:0,field:'title',from:'Block',to:'Neuer Titel'}],
  record:changed,
 };
 const b=backend({
  conversations:[ownConversation()],
  messages:[assistantMessage(msgChange,proposal)],
  plans:[{
   id:planId,workspace_id:ws,created_by:'user-a',payload:existing,team_id:teamA,
   created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T08:30:00.000Z',
  }],
  emptyPlanPatch:true,
 });
 try{
  const response=await coachApi(coachRequest({messageId:msgChange,action:'apply'}),{});
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,'Diese Einheit ist nicht mehr vorhanden.');
  assert.equal(trainingPlansCalls(b,'PATCH').length,1);
  assert.deepEqual(b.state.plans[0].payload,existing);
  assert.equal(b.state.messages[0].proposal_status,'open');
  const patches=b.calls.filter(call=>call.method==='PATCH'&&call.path.startsWith('coach_messages?id=eq.'+msgChange));
  assert.equal(patches.length,2);
  assert.deepEqual(patches[0].body,{proposal_status:'applied'});
  assert.deepEqual(patches[1].body,{proposal_status:'open'});
 }finally{b.restore()}
});

test('apply auf eine unerlaubte Planänderung ergibt 422 ohne Schreibzugriff',async()=>{
 const existing=record();
 const goalChanged=structuredClone(existing);
 goalChanged.criteria.goal='Dribbling';
 const minutesChanged=structuredClone(existing);
 minutesChanged.plan.blocks[0].minutes=20;
 minutesChanged.plan.blocks[1].minutes=40;
 const cases=[
  {id:msgBadChange,proposal:{kind:'planChange',planId,changes:[],record:goalChanged}},
  {id:msgBadMinutes,proposal:{kind:'planChange',planId,changes:[],record:minutesChanged}},
 ];
 const b=backend({
  conversations:[ownConversation()],
  messages:cases.map(entry=>assistantMessage(entry.id,entry.proposal)),
  plans:[{
   id:planId,workspace_id:ws,created_by:'user-a',payload:existing,team_id:teamA,
   created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T08:30:00.000Z',
  }],
 });
 try{
  for(const entry of cases){
   const response=await coachApi(coachRequest({messageId:entry.id,action:'apply'}),{});
   assert.equal(response.status,422);
   assert.equal((await response.json()).error,'Diese Änderung ist nicht erlaubt.');
   const message=b.state.messages.find(row=>row.id===entry.id);
   assert.equal(message.proposal_status,'open');
  }
  assert.equal(trainingPlansCalls(b,'PATCH').length,0);
  assert.deepEqual(b.state.plans[0].payload,existing);
 }finally{b.restore()}
});

test('apply auf eine unbekannte oder fremde planId ergibt 404 ohne Schreibzugriff',async()=>{
 const proposal=id=>({kind:'planChange',planId:id,changes:[],record:record()});
 const cases=[
  {id:msgBadPlan,planId:unknownPlanId},
  {id:msgForeignPlan,planId:foreignPlanId},
 ];
 const b=backend({
  conversations:[ownConversation()],
  messages:cases.map(entry=>assistantMessage(entry.id,proposal(entry.planId))),
  plans:[{
   id:foreignPlanId,workspace_id:otherWs,created_by:'user-b',payload:record(),team_id:null,
   created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T08:30:00.000Z',
  }],
 });
 try{
  for(const entry of cases){
   const response=await coachApi(coachRequest({messageId:entry.id,action:'apply'}),{});
   assert.equal(response.status,404);
   assert.equal((await response.json()).error,'Diese Einheit ist nicht mehr vorhanden.');
   const message=b.state.messages.find(row=>row.id===entry.id);
   assert.equal(message.proposal_status,'open');
  }
  assert.equal(trainingPlansCalls(b,'PATCH').length,0);
  assert.equal(b.state.plans.length,1);
  assert.equal(b.state.plans[0].workspace_id,otherWs);
 }finally{b.restore()}
});

test('apply auf Übungsvorschläge speichert nichts und setzt nur den Status',async()=>{
 const proposal={kind:'exerciseSuggestions',exerciseIds:['tk-001','tk-002'],note:'Passspiel üben'};
 const b=backend({
  conversations:[ownConversation()],
  messages:[assistantMessage(msgExercise,proposal)],
 });
 try{
  const response=await coachApi(coachRequest({messageId:msgExercise,action:'apply'}),{});
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true,kind:'exerciseSuggestions'});
  assert.equal(b.state.messages[0].proposal_status,'applied');
  assert.equal(trainingPlansCalls(b).length,0);
  assert.equal(b.state.plans.length,0);
 }finally{b.restore()}
});

test('zweiter apply auf denselben Vorschlag ergibt 409 und keine zweite Einheit',async()=>{
 const proposal={kind:'plan',record:record(),teamId:null};
 const b=backend({
  conversations:[ownConversation()],
  messages:[assistantMessage(msgSecond,proposal)],
 });
 try{
  const first=await coachApi(coachRequest({messageId:msgSecond,action:'apply'}),{});
  assert.equal(first.status,200);
  assert.equal(b.state.plans.length,1);
  assert.equal(b.state.messages[0].proposal_status,'applied');
  const claim=b.calls.find(call=>call.method==='PATCH'&&call.path.startsWith('coach_messages?id=eq.'+msgSecond));
  assert.ok(claim);
  assert.match(claim.path,/proposal_status=eq\.open$/);
  assert.deepEqual(claim.body,{proposal_status:'applied'});
  assert.equal(claim.prefer,'return=representation');
  const second=await coachApi(coachRequest({messageId:msgSecond,action:'apply'}),{});
  assert.equal(second.status,409);
  assert.equal((await second.json()).error,'Dieser Vorschlag ist nicht mehr offen.');
  assert.equal(trainingPlansCalls(b,'POST').length,1);
  assert.equal(b.state.plans.length,1);
  const claims=b.calls.filter(call=>call.method==='PATCH'&&call.path.includes('proposal_status=eq.open'));
  assert.equal(claims.length,1);
 }finally{b.restore()}
});

test('bedingte Statusanforderung ohne Treffer ergibt 409 ohne Schreibzugriff auf Einheiten',async()=>{
 const proposal={kind:'plan',record:record(),teamId:null};
 const b=backend({
  conversations:[ownConversation()],
  messages:[assistantMessage(msgPlan,proposal)],
  claimLostFor:msgPlan,
 });
 try{
  const response=await coachApi(coachRequest({messageId:msgPlan,action:'apply'}),{});
  assert.equal(response.status,409);
  assert.equal((await response.json()).error,'Dieser Vorschlag ist nicht mehr offen.');
  const claim=b.calls.find(call=>call.method==='PATCH'&&call.path.startsWith('coach_messages?id=eq.'+msgPlan));
  assert.ok(claim);
  assert.match(claim.path,/proposal_status=eq\.open$/);
  assert.deepEqual(claim.body,{proposal_status:'applied'});
  assert.equal(claim.prefer,'return=representation');
  assert.equal(b.state.messages[0].proposal_status,'discarded');
  assert.equal(b.state.plans.length,0);
  assert.equal(trainingPlansCalls(b).length,0);
 }finally{b.restore()}
});

test('scheitert das Speichern, wird der Status best effort wieder auf open gesetzt',async()=>{
 const proposal={kind:'plan',record:record(),teamId:null};
 const b=backend({
  conversations:[ownConversation()],
  messages:[assistantMessage(msgPlan,proposal)],
  failPlansInsert:true,
 });
 try{
  const response=await coachApi(coachRequest({messageId:msgPlan,action:'apply'}),{});
  assert.equal(response.status,500);
  assert.equal((await response.json()).error,'Der Vorschlag konnte nicht gespeichert werden. Bitte erneut versuchen.');
  const patches=b.calls.filter(call=>call.method==='PATCH'&&call.path.startsWith('coach_messages?id=eq.'+msgPlan));
  assert.equal(patches.length,2);
  assert.match(patches[0].path,/proposal_status=eq\.open$/);
  assert.deepEqual(patches[0].body,{proposal_status:'applied'});
  assert.deepEqual(patches[1].body,{proposal_status:'open'});
  assert.equal(b.state.messages[0].proposal_status,'open');
  assert.equal(b.state.plans.length,0);
  assert.equal(trainingPlansCalls(b,'POST').length,1);
 }finally{b.restore()}
});

test('User-Nachricht, unbekannte Nachricht und fremde Unterhaltung ergeben 404',async()=>{
 const b=backend({
  conversations:[
   ownConversation(),
   {id:convForeignUser,workspace_id:ws,user_id:'user-b',team_id:null,title:'Fremd',created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T09:00:00.000Z'},
   {id:convForeignWs,workspace_id:otherWs,user_id:'user-a',team_id:null,title:'Anderer Verein',created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T09:00:00.000Z'},
  ],
  messages:[
   {id:msgUser,conversation_id:convId,role:'user',content:'Frage',proposal:{kind:'exerciseSuggestions',exerciseIds:['tk-001'],note:''},proposal_status:'open',created_at:'2027-01-01T08:01:00.000Z'},
   assistantMessage(msgNoProposal,null),
   assistantMessage(msgForeign,{kind:'exerciseSuggestions',exerciseIds:['tk-001'],note:''},{conversation_id:convForeignUser}),
  ],
 });
 try{
  for(const messageId of [msgUser,msgNoProposal,unknownMsg,msgForeign]){
   const response=await coachApi(coachRequest({messageId,action:'apply'}),{});
   assert.equal(response.status,404);
   assert.equal((await response.json()).error,'Vorschlag nicht gefunden.');
  }
  const lookup=b.calls.find(call=>call.path.startsWith('coach_messages?id=eq.'+msgForeign));
  assert.ok(lookup);
  assert.match(lookup.path,/select=id,conversation_id,role,proposal,proposal_status$/);
  const conversationLookup=b.calls.find(call=>call.path.startsWith('coach_conversations?id=eq.'+convForeignUser));
  assert.ok(conversationLookup);
  assert.match(conversationLookup.path,new RegExp('workspace_id=eq\\.'+ws));
  assert.match(conversationLookup.path,/user_id=eq\.user-a/);
  assert.equal(trainingPlansCalls(b).length,0);
  assert.equal(b.state.messages.find(row=>row.id===msgUser).proposal_status,'open');
 }finally{b.restore()}
});

test('ungültige Aktionen, Eingaben und Spielerrolle werden abgewiesen',async()=>{
 const proposal={kind:'plan',record:record(),teamId:null};
 let b=backend({
  conversations:[ownConversation()],
  messages:[assistantMessage(msgPlan,proposal)],
 });
 try{
  let response=await coachApi(coachRequest({messageId:msgPlan,action:'delete'}),{});
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Ungültige Anfrage.');
  response=await coachApi(coachRequest({messageId:msgPlan}),{});
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Ungültige Anfrage.');
  response=await coachApi(coachRequest({messageId:'keine-uuid',action:'apply'}),{});
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Ungültige Anfrage.');
  response=await coachApi(coachRequest('kein json'),{});
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Ungültige Anfrage.');
  response=await coachApi(coachRequest({messageId:msgPlan,action:'apply',padding:'x'.repeat(5000)}),{});
  assert.equal(response.status,413);
  assert.equal((await response.json()).error,'Anfrage zu groß.');
  assert.equal(trainingPlansCalls(b).length,0);
  assert.equal(b.state.messages[0].proposal_status,'open');
 }finally{b.restore()}

 b=backend({role:'player',conversations:[ownConversation()],messages:[assistantMessage(msgPlan,proposal)]});
 try{
  let response=await coachApi(coachRequest({messageId:msgPlan,action:'apply'}),{});
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,'Dieser Bereich ist Trainern vorbehalten.');
  response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/suggestions'}),{});
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,'Dieser Bereich ist Trainern vorbehalten.');
  assert.equal(b.calls.some(call=>call.path==='rpc/ai_gate'||call.url.includes('api.openai.com')),false);
  assert.equal(b.calls.some(call=>call.path.startsWith('training_plans')),false);
 }finally{b.restore()}
});

test('GET suggestions liefert feste Hinweise ohne KI und filtert nach verwalteten Mannschaften',async()=>{
 const plans=[{
  id:planId,workspace_id:ws,created_by:'user-a',team_id:teamA,
  payload:record({criteria:{goal:'Passspiel'}}),
  created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T08:30:00.000Z',
 }];
 const events=[
  {id:eventPlanned,workspace_id:ws,team_id:teamA,title:'Mit Plan',starts_at:'2099-01-03T17:00:00.000Z',training_plan_id:planId,cancelled_at:null},
  {id:eventB,workspace_id:ws,team_id:teamB,title:'Fremde Mannschaft',starts_at:'2099-01-04T17:00:00.000Z',training_plan_id:null,cancelled_at:null},
  {id:eventA,workspace_id:ws,team_id:teamA,title:'Training C-Jugend',starts_at:'2099-01-05T17:00:00.000Z',training_plan_id:null,cancelled_at:null},
 ];
 const exercises=[
  {id:'tk-001',workspace_id:null,created_by:null,payload:{title:'Passen im Quadrat',topic:'Passspiel',duration:15}},
  {id:'tk-002',workspace_id:null,created_by:null,payload:{title:'Dribbeln durch Tore',topic:'Dribbling',duration:10}},
  {id:'tk-003',workspace_id:null,created_by:null,payload:{title:'Passspiel 2 gegen 1',topic:'Passspiel',duration:20}},
  {id:'tk-004',workspace_id:null,created_by:null,payload:{title:'Doppelpass',topic:'Passspiel',duration:12}},
 ];
 const b=backend({
  conversations:[ownConversation()],
  plans,events,exercises,
  teams:[{id:teamA,name:'C-Jugend',workspace_id:ws},{id:teamB,name:'D-Jugend',workspace_id:ws}],
  coachingTeams:[teamA],
 });
 try{
  const response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/suggestions'}),{});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.hints,[
   {id:'event',kind:'eventWithoutPlan',eventId:eventA,startsAt:'2099-01-05T17:00:00.000Z',title:'Training C-Jugend'},
   {
    id:'ideas',kind:'exerciseIdeas',topic:'Passspiel',
    exercises:[
     {id:'tk-001',title:'Passen im Quadrat',duration:15,topic:'Passspiel'},
     {id:'tk-003',title:'Passspiel 2 gegen 1',duration:20,topic:'Passspiel'},
     {id:'tk-004',title:'Doppelpass',duration:12,topic:'Passspiel'},
    ],
   },
  ]);
  assert.equal(b.calls.some(call=>call.path==='rpc/ai_gate'||call.url.includes('api.openai.com')),false);
  const eventCall=b.calls.find(call=>call.path.startsWith('events?'));
  assert.ok(eventCall);
  assert.ok(eventCall.path.startsWith('events?workspace_id=eq.'+ws+'&cancelled_at=is.null&starts_at=gte.'));
  assert.match(eventCall.path,/&select=id,team_id,title,starts_at,training_plan_id&order=starts_at\.asc&limit=50/);
  const planCall=b.calls.find(call=>call.path.startsWith('training_plans?'));
  assert.ok(planCall);
  assert.equal(planCall.path,'training_plans?workspace_id=eq.'+ws+'&select=id,payload,updated_at,team_id&order=updated_at.desc&limit=20');
  const exerciseCall=b.calls.find(call=>call.path.startsWith('exercises?'));
  assert.ok(exerciseCall);
  assert.match(exerciseCall.path,new RegExp('or=\\(workspace_id\\.is\\.null,workspace_id\\.eq\\.'+ws+'\\)'));
 }finally{b.restore()}
});

test('GET suggestions filtert mit teamId Termine und Pläne und weist ungültige teamId ab',async()=>{
 const events=[
  {id:eventA,workspace_id:ws,team_id:teamA,title:'Training A',starts_at:'2099-01-05T17:00:00.000Z',training_plan_id:null,cancelled_at:null},
  {id:eventB,workspace_id:ws,team_id:teamB,title:'Training B',starts_at:'2099-01-04T17:00:00.000Z',training_plan_id:null,cancelled_at:null},
 ];
 const plans=[
  {id:planId,workspace_id:ws,created_by:'user-a',team_id:teamA,payload:record({criteria:{goal:'Passspiel'}}),created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-02T08:30:00.000Z'},
  {id:foreignPlanId,workspace_id:ws,created_by:'user-a',team_id:teamB,payload:record({criteria:{goal:'Dribbling'}}),created_at:'2027-01-01T08:00:00.000Z',updated_at:'2027-01-01T08:30:00.000Z'},
 ];
 const b=backend({
  events,plans,
  teams:[{id:teamA,name:'C-Jugend',workspace_id:ws},{id:teamB,name:'D-Jugend',workspace_id:ws}],
  coachingTeams:[teamA,teamB],
 });
 try{
  let response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/suggestions'}),{});
  assert.equal(response.status,200);
  let data=await response.json();
  assert.equal(data.hints.length,2);
  assert.equal(data.hints[0].eventId,eventB);
  assert.equal(data.hints[1].topic,'Passspiel');
  response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/suggestions?teamId='+teamA}),{});
  assert.equal(response.status,200);
  data=await response.json();
  assert.equal(data.hints.length,2);
  assert.equal(data.hints[0].eventId,eventA);
  assert.equal(data.hints[1].topic,'Passspiel');
  const filtered=b.calls.filter(call=>call.path.startsWith('events?')).at(-1);
  assert.match(filtered.path,/team_id=eq\.22222222-2222-4222-8222-222222222222/);
  response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/suggestions?teamId='+teamB}),{});
  assert.equal(response.status,200);
  data=await response.json();
  assert.equal(data.hints.length,2);
  assert.equal(data.hints[0].eventId,eventB);
  assert.equal(data.hints[1].topic,'Dribbling');
  response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/suggestions?teamId=keine-uuid'}),{});
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'Ungültige Anfrage.');
 }finally{b.restore()}
});

test('apply und suggestions prüfen Methode und Origin',async()=>{
 const b=backend();
 try{
  let response=await coachApi(coachRequest(null,{method:'GET',path:'/api/coach/apply'}),{});
  assert.equal(response.status,405);
  assert.equal((await response.json()).error,'Methode nicht erlaubt.');
  response=await coachApi(coachRequest({messageId:msgPlan,action:'apply'},{method:'POST',path:'/api/coach/suggestions'}),{});
  assert.equal(response.status,405);
  assert.equal((await response.json()).error,'Methode nicht erlaubt.');
  response=await coachApi(coachRequest({messageId:msgPlan,action:'apply'},{origin:'https://boese.example'}),{});
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,'Anfrage nicht erlaubt.');
  assert.equal(trainingPlansCalls(b).length,0);
 }finally{b.restore()}
});
