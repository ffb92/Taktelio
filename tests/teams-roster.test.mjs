import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teamsApi} from '../worker/teams.mjs';
import {DEFAULT_TIME_ZONE,zonedParts,zonedTimeToUtc} from '../shared/events.mjs';

const ws='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const teamB='33333333-3333-4333-8333-333333333333';
const eventUpcoming='44444444-4444-4444-8444-444444444444';
const eventForeign='55555555-5555-4555-8555-555555555555';
const eventUnknown='66666666-6666-4666-8666-666666666666';
const userA='77777777-7777-4777-8777-777777777777';
const userB='88888888-8888-4888-8888-888888888888';
const userC='99999999-9999-4999-8999-999999999999';
const userD='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORIGIN='https://example.com';

// Spalten des Roster-RPC: team_id, user_id, name, email, phone, team_role, deleted.
const rosterRows=[
 {team_id:teamA,user_id:userA,name:'Anna',email:'anna@example.com',phone:'0171 1234',team_role:'player',deleted:false},
 {team_id:teamA,user_id:userB,name:'Bastian',email:'bastian@example.com',phone:null,team_role:'player',deleted:false},
 {team_id:teamA,user_id:userC,name:'Clara',email:'clara@example.com',phone:null,team_role:'coach',deleted:false},
 {team_id:teamB,user_id:userD,name:'Dora',email:'dora@example.com',phone:null,team_role:'player',deleted:false},
];

const req=(path)=>new Request(ORIGIN+path,{method:'GET',headers:{origin:ORIGIN,cookie:'__Host-trainer-access=token','x-workspace-id':ws}});

const postReq=(path,body,{origin=ORIGIN,cookie='__Host-trainer-access=token'}={})=>new Request(ORIGIN+path,{method:'POST',headers:{origin,cookie,'x-workspace-id':ws,'Content-Type':'application/json'},body:JSON.stringify(body)});

// Simuliert Auth und PostgREST wie tests/events.test.mjs. Der fetch-Stub wertet
// die PostgREST-Filter der angefragten Pfade aus, statt sie fest zu verdrahten.
function stub({events=[],responses=[],role='coach',teams=[],teamMembers=[],treasurers=[]}={}){
 const calls=[];
 const matches=(row,params)=>[...params].every(([key,filter])=>{
  if(['select','order','limit','offset'].includes(key))return true;
  if(filter.startsWith('eq.'))return String(row[key])===filter.slice(3);
  if(filter.startsWith('gte.'))return row[key]>=filter.slice(4);
  if(filter.startsWith('lte.'))return row[key]<=filter.slice(4);
  if(filter.startsWith('in.('))return filter.slice(4,-1).split(',').includes(String(row[key]));
  if(filter==='is.null')return row[key]==null;
  return true;
 });
 const rowsFor=(rows,url)=>{
  const params=new URL(url).searchParams;
  let result=rows.filter(row=>matches(row,params));
  if(params.get('order')==='starts_at.asc')result=[...result].sort((a,b)=>String(a.starts_at).localeCompare(String(b.starts_at)));
  const limit=Number(params.get('limit'));
  if(Number.isInteger(limit)&&limit>0)result=result.slice(0,limit);
  return result;
 };
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=init.method||'GET';
  let body=null;try{body=init.body?JSON.parse(init.body):null}catch{}
  calls.push({url:target,method,body});
  if(target.includes('/auth/v1/user'))return Response.json({id:userA,email:'anna@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(target.includes('/rest/v1/rpc/workspace_roster'))return Response.json(rosterRows);
  if(target.includes('/rest/v1/events'))return Response.json(rowsFor(events,target));
  if(target.includes('/rest/v1/event_responses'))return Response.json(rowsFor(responses,target));
  if(target.includes('/rest/v1/teams')){
   if(method==='GET')return Response.json(rowsFor(teams,target));
   return Response.json([]);
  }
  if(target.includes('/rest/v1/team_members')){
   if(method!=='GET')return Response.json([]);
   return Response.json(rowsFor(teamMembers,target));
  }
  if(target.includes('/rest/v1/team_treasurers')){
   if(method==='GET')return Response.json(rowsFor(treasurers,target));
   if(method==='POST'){
    const row={...(init.body?JSON.parse(init.body):{})};
    treasurers.push(row);
    return Response.json([row]);
   }
   if(method==='DELETE'){
    const params=new URL(target).searchParams;
    const removed=treasurers.filter(row=>matches(row,params));
    for(const row of removed)treasurers.splice(treasurers.indexOf(row),1);
    return Response.json(removed);
   }
  }
  throw Error('Unexpected request: '+target);
 };
 return calls;
}

async function withStub(options,run){
 const original=globalThis.fetch;
 const calls=stub(options);
 try{return await run(calls)}finally{globalThis.fetch=original}
}

const ownEvents=[
 {id:'0b0b0b0b-0000-4000-8000-000000000000',workspace_id:ws,team_id:teamA,starts_at:'2020-01-01T18:00:00.000Z'},
 {id:eventUpcoming,workspace_id:ws,team_id:teamA,starts_at:'2099-01-01T18:00:00.000Z'},
 {id:'0c0c0c0c-0000-4000-8000-000000000000',workspace_id:ws,team_id:teamA,starts_at:'2099-02-01T18:00:00.000Z'},
 {id:eventForeign,workspace_id:ws,team_id:teamB,starts_at:'2098-01-01T18:00:00.000Z'},
];

test('GET /api/teams liefert treasurers nur fuer Vereinsadministratoren',async()=>{
 const teams=[
  {id:teamA,workspace_id:ws,name:'C-Jugend',created_at:'2026-01-01T00:00:00.000Z'},
  {id:teamB,workspace_id:ws,name:'D-Jugend',created_at:'2026-01-02T00:00:00.000Z'},
 ];
 const teamMembers=[
  {team_id:teamA,user_id:userA,role:'player'},
  {team_id:teamA,user_id:userB,role:'coach'},
 ];
 const treasurers=[
  {team_id:teamA,user_id:userA},
  {team_id:teamA,user_id:userB},
  {team_id:teamB,user_id:userC},
 ];
 for(const role of ['owner','admin']){
  await withStub({role,teams,teamMembers,treasurers},async calls=>{
   const response=await teamsApi(req('/api/teams'));
   assert.equal(response.status,200);
   const data=await response.json();
   assert.equal(data.role,role);
   const byId=Object.fromEntries(data.teams.map(team=>[team.id,team]));
   assert.deepEqual(byId[teamA].treasurers,[userA,userB]);
   assert.deepEqual(byId[teamB].treasurers,[userC]);
   assert.equal(byId[teamA].memberCount,2);
   assert.equal(byId[teamA].myRole,'player');
   const call=calls.find(c=>c.url.includes('/rest/v1/team_treasurers'));
   assert.ok(call);
   assert.ok(call.url.includes('team_id=in.('+teamA+','+teamB+')'));
   assert.ok(call.url.includes('select=team_id,user_id'));
  });
 }
 await withStub({role:'trainer',teams,teamMembers,treasurers},async calls=>{
  const response=await teamsApi(req('/api/teams'));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.ok(data.teams.every(team=>Array.isArray(team.treasurers)&&team.treasurers.length===0));
  assert.equal(calls.some(c=>c.url.includes('/rest/v1/team_treasurers')),false);
 });
});

test('addTreasurer und removeTreasurer sind Vereinsadministratoren vorbehalten und pruefen IDs',async()=>{
 const teams=[{id:teamA,workspace_id:ws,name:'C-Jugend',created_at:'2026-01-01T00:00:00.000Z'}];
 const added=[{team_id:teamB,user_id:userC}];
 await withStub({role:'admin',teams,treasurers:added},async calls=>{
  const response=await teamsApi(postReq('/api/teams',{action:'addTreasurer',teamId:teamA,userId:userB}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  const write=calls.find(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/team_treasurers'));
  assert.ok(write);
  assert.deepEqual(write.body,{team_id:teamA,user_id:userB,created_by:userA});
  assert.ok(added.some(row=>row.team_id===teamA&&row.user_id===userB));
 });
 const rows=[{team_id:teamA,user_id:userB},{team_id:teamB,user_id:userB}];
 await withStub({role:'admin',teams,treasurers:rows},async calls=>{
  const response=await teamsApi(postReq('/api/teams',{action:'removeTreasurer',teamId:teamA,userId:userB}));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  const remove=calls.find(c=>c.method==='DELETE'&&c.url.includes('/rest/v1/team_treasurers'));
  assert.ok(remove);
  const params=new URL(remove.url).searchParams;
  assert.equal(params.get('team_id'),'eq.'+teamA);
  assert.equal(params.get('user_id'),'eq.'+userB);
 });
 assert.deepEqual(rows,[{team_id:teamB,user_id:userB}]);
 const foreign=[{team_id:teamB,user_id:userB}];
 for(const action of ['addTreasurer','removeTreasurer']){
  await withStub({role:'admin',teams,treasurers:foreign},async calls=>{
   const response=await teamsApi(postReq('/api/teams',{action,teamId:teamB,userId:userB}));
   assert.equal(response.status,404,action);
   assert.equal((await response.json()).error,'Mannschaft nicht gefunden.');
   assert.equal(calls.some(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/team_treasurers')),false);
   assert.equal(calls.some(c=>c.method==='DELETE'),false);
  });
 }
 assert.deepEqual(foreign,[{team_id:teamB,user_id:userB}]);
 for(const role of ['trainer','player']){
  await withStub({role,teams,treasurers:[]},async calls=>{
   for(const action of ['addTreasurer','removeTreasurer']){
    const response=await teamsApi(postReq('/api/teams',{action,teamId:teamA,userId:userB}));
    assert.equal(response.status,403,role+' '+action);
    assert.equal((await response.json()).error,'Nur Vereinsadministratoren können Kassenwarte zuordnen.');
   }
   assert.equal(calls.some(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/team_treasurers')),false);
   assert.equal(calls.some(c=>c.method==='DELETE'),false);
  });
 }
 await withStub({role:'admin',teams,treasurers:[]},async calls=>{
  for(const body of [
   {action:'addTreasurer',teamId:'nope',userId:userB},
   {action:'addTreasurer',teamId:teamA,userId:'nope'},
   {action:'removeTreasurer',teamId:'nope',userId:userB},
   {action:'removeTreasurer',teamId:teamA,userId:''},
  ]){
   const response=await teamsApi(postReq('/api/teams',body));
   assert.equal(response.status,400,JSON.stringify(body));
   assert.equal((await response.json()).error,'Bitte Mannschaft und Person angeben.');
  }
  assert.equal(calls.some(c=>c.method==='POST'&&c.url.endsWith('/rest/v1/team_treasurers')),false);
  assert.equal(calls.some(c=>c.method==='DELETE'),false);
 });
});

test('Roster mit kommendem Termin liefert eventId und die Zusagen der Mitglieder',async()=>{
 await withStub({
  events:ownEvents,
  responses:[
   {event_id:eventUpcoming,user_id:userA,status:'accepted'},
   {event_id:eventUpcoming,user_id:userB,status:'declined'},
   {event_id:eventUpcoming,user_id:userD,status:'accepted'},
  ],
 },async calls=>{
  const response=await teamsApi(req('/api/teams/roster?teamId='+teamA));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.eventId,eventUpcoming);
  const byName=Object.fromEntries(data.members.map(m=>[m.name,m]));
  assert.deepEqual(Object.keys(byName).sort(),['Anna','Bastian','Clara']);
  assert.equal(byName.Anna.response,'accepted');
  assert.equal(byName.Bastian.response,'declined');
  // Ohne Antwort bleibt response null; fremde Mannschaft und fremder Termin tauchen nicht auf.
  assert.equal(byName.Clara.response,null);
  assert.equal(data.members.some(m=>m.name==='Dora'),false);
  // Der Termin-Abruf schraenkt auf Verein, Mannschaft, nicht abgesagte Termine
  // und das naechste Ereignis ein; laufende Termine sind eingeschlossen.
  const eventCall=calls.find(c=>c.url.includes('/rest/v1/events'));
  assert.ok(eventCall);
  const params=new URL(eventCall.url).searchParams;
  assert.equal(params.get('workspace_id'),'eq.'+ws);
  assert.equal(params.get('team_id'),'eq.'+teamA);
  assert.equal(params.get('cancelled_at'),'is.null');
  assert.match(params.get('starts_at'),/^gte\.\d{4}-\d{2}-\d{2}T/);
  assert.equal(params.get('select'),'id,starts_at,ends_at');
  assert.equal(params.get('order'),'starts_at.asc');
  assert.equal(params.get('limit'),'50');
  const responseCall=calls.find(c=>c.url.includes('/rest/v1/event_responses'));
  assert.ok(responseCall);
  const responseParams=new URL(responseCall.url).searchParams;
  assert.equal(responseParams.get('event_id'),'eq.'+eventUpcoming);
  assert.equal(responseParams.get('select'),'user_id,status');
 });
});

test('Roster ohne kommenden Termin liefert eventId null und response null fuer alle',async()=>{
 await withStub({
  events:ownEvents.filter(event=>event.team_id===teamA&&event.starts_at<'2090-01-01'),
  responses:[{event_id:eventUpcoming,user_id:userA,status:'accepted'}],
 },async calls=>{
  const response=await teamsApi(req('/api/teams/roster?teamId='+teamA));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.eventId,null);
  assert.equal(data.members.length,3);
  assert.ok(data.members.every(m=>m.response===null));
  assert.equal(calls.some(c=>c.url.includes('/rest/v1/event_responses')),false);
 });
});

test('eine fremde oder unbekannte eventId wird ignoriert und der naechste eigene Termin verwendet',async()=>{
 for(const requested of [eventForeign,eventUnknown]){
  await withStub({
   events:ownEvents,
   responses:[{event_id:eventUpcoming,user_id:userA,status:'accepted'},{event_id:eventForeign,user_id:userA,status:'declined'}],
  },async()=>{
   const response=await teamsApi(req('/api/teams/roster?teamId='+teamA+'&eventId='+requested));
   assert.equal(response.status,200);
   const data=await response.json();
   assert.equal(data.eventId,eventUpcoming);
   const anna=data.members.find(m=>m.name==='Anna');
   assert.equal(anna.response,'accepted');
  });
 }
});

test('eine gueltige eventId der eigenen Mannschaft hat Vorrang vor dem naechsten Termin',async()=>{
 const later='0c0c0c0c-0000-4000-8000-000000000000';
 await withStub({
  events:ownEvents,
  responses:[{event_id:later,user_id:userA,status:'maybe'},{event_id:eventUpcoming,user_id:userA,status:'accepted'}],
 },async calls=>{
  const response=await teamsApi(req('/api/teams/roster?teamId='+teamA+'&eventId='+later));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.eventId,later);
  assert.equal(data.members.find(m=>m.name==='Anna').response,'maybe');
  assert.ok(calls.some(c=>c.url.includes('/rest/v1/event_responses')&&c.url.includes('event_id=eq.'+later)));
 });
});

test('ein laufender Termin wird gewaehlt und ein abgesagter uebersprungen',async()=>{
 const now=Date.now();
 const eventPast='12121212-1212-4121-8121-121212121212';
 const eventRunning='13131313-1313-4131-8131-131313131313';
 const eventCancelled='14141414-1414-4141-8141-141414141414';
 const eventLater='15151515-1515-4151-8151-151515151515';
 const events=[
  {id:eventPast,workspace_id:ws,team_id:teamA,starts_at:new Date(now-7200000).toISOString(),ends_at:new Date(now-3600000).toISOString(),cancelled_at:null},
  {id:eventRunning,workspace_id:ws,team_id:teamA,starts_at:new Date(now-3600000).toISOString(),ends_at:new Date(now+3600000).toISOString(),cancelled_at:null},
  {id:eventCancelled,workspace_id:ws,team_id:teamA,starts_at:new Date(now+60000).toISOString(),ends_at:new Date(now+7200000).toISOString(),cancelled_at:new Date(now-60000).toISOString()},
  {id:eventLater,workspace_id:ws,team_id:teamA,starts_at:new Date(now+10800000).toISOString(),ends_at:new Date(now+14400000).toISOString(),cancelled_at:null},
 ];
 await withStub({
  events,
  responses:[
   {event_id:eventRunning,user_id:userA,status:'accepted'},
   {event_id:eventLater,user_id:userA,status:'declined'},
  ],
 },async calls=>{
  const response=await teamsApi(req('/api/teams/roster?teamId='+teamA));
  assert.equal(response.status,200);
  const data=await response.json();
  // Der beendete Termin zaehlt nicht, der laufende hat Vorrang vor dem spaeteren.
  assert.equal(data.eventId,eventRunning);
  assert.equal(data.members.find(m=>m.name==='Anna').response,'accepted');
  const eventCall=calls.find(c=>c.url.includes('/rest/v1/events'));
  assert.equal(new URL(eventCall.url).searchParams.get('cancelled_at'),'is.null');
 });
});

test('ein abgesagter kommender Termin wird uebersprungen',async()=>{
 const eventCancelled='16161616-1616-4161-8161-161616161616';
 const eventLater='17171717-1717-4171-8171-171717171717';
 const events=[
  {id:eventCancelled,workspace_id:ws,team_id:teamA,starts_at:'2099-01-01T18:00:00.000Z',ends_at:'2099-01-01T20:00:00.000Z',cancelled_at:'2026-12-30T10:00:00.000Z'},
  {id:eventLater,workspace_id:ws,team_id:teamA,starts_at:'2099-02-01T18:00:00.000Z',ends_at:'2099-02-01T20:00:00.000Z',cancelled_at:null},
 ];
 await withStub({
  events,
  responses:[
   {event_id:eventCancelled,user_id:userA,status:'accepted'},
   {event_id:eventLater,user_id:userA,status:'maybe'},
  ],
 },async()=>{
  const data=await (await teamsApi(req('/api/teams/roster?teamId='+teamA))).json();
  assert.equal(data.eventId,eventLater);
  assert.equal(data.members.find(m=>m.name==='Anna').response,'maybe');
 });
});

test('ein Termin ohne Ende gilt bis zum Ende seines Starttages',async()=>{
 const today=zonedParts(Date.now(),DEFAULT_TIME_ZONE);
 const dayStart=zonedTimeToUtc({year:today.year,month:today.month,day:today.day,hour:0,minute:0,second:0},DEFAULT_TIME_ZONE);
 const eventToday='18181818-1818-4181-8181-181818181818';
 const events=[
  {id:eventToday,workspace_id:ws,team_id:teamA,starts_at:new Date(dayStart).toISOString(),ends_at:null,cancelled_at:null},
  {id:eventUpcoming,workspace_id:ws,team_id:teamA,starts_at:'2099-01-01T18:00:00.000Z',ends_at:null,cancelled_at:null},
 ];
 await withStub({events,responses:[{event_id:eventToday,user_id:userA,status:'accepted'}]},async()=>{
  const data=await (await teamsApi(req('/api/teams/roster?teamId='+teamA))).json();
  assert.equal(data.eventId,eventToday);
  assert.equal(data.members.find(m=>m.name==='Anna').response,'accepted');
 });
});
