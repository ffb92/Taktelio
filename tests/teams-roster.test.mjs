import {test} from 'node:test';
import assert from 'node:assert/strict';
import {teamsApi} from '../worker/teams.mjs';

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

// Simuliert Auth und PostgREST wie tests/events.test.mjs. Der fetch-Stub wertet
// die PostgREST-Filter der angefragten Pfade aus, statt sie fest zu verdrahten.
function stub({events=[],responses=[]}={}){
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
  calls.push({url:target,method});
  if(target.includes('/auth/v1/user'))return Response.json({id:userA,email:'anna@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role:'coach'}]);
  if(target.includes('/rest/v1/rpc/workspace_roster'))return Response.json(rosterRows);
  if(target.includes('/rest/v1/events'))return Response.json(rowsFor(events,target));
  if(target.includes('/rest/v1/event_responses'))return Response.json(rowsFor(responses,target));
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
  // Der Termin-Abruf schraenkt auf Verein, Mannschaft, kommende Termine und das naechste Ereignis ein.
  const eventCall=calls.find(c=>c.url.includes('/rest/v1/events'));
  assert.ok(eventCall);
  const params=new URL(eventCall.url).searchParams;
  assert.equal(params.get('workspace_id'),'eq.'+ws);
  assert.equal(params.get('team_id'),'eq.'+teamA);
  assert.match(params.get('starts_at'),/^gte\.\d{4}-\d{2}-\d{2}T/);
  assert.equal(params.get('order'),'starts_at.asc');
  assert.equal(params.get('limit'),'1');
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
