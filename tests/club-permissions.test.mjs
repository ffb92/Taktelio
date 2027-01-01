import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clubApi} from '../worker/storage.mjs';

const origin='https://example.com';
const ws='11111111-1111-4111-8111-111111111111';
const teamId='22222222-2222-4222-8222-222222222222';
const foreignTeam='33333333-3333-4333-8333-333333333333';
const userId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const viewerId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const request=(path,body,method='POST')=>new Request(origin+path,{
 method,
 headers:{origin,cookie:'__Host-trainer-access=token','x-workspace-id':ws,'content-type':'application/json'},
 body:body===undefined?undefined:JSON.stringify(body),
});

// Simuliert Supabase (Auth, Mitgliedschaft, RPC und REST-Tabellen). Kein Netzwerk.
function stub({role='admin',memberTeams=[],personInTeam=true}={}){
 const original=globalThis.fetch;
 const calls=[];
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=(init.method||'GET').toUpperCase();
  let body=null;try{body=init.body?JSON.parse(init.body):null}catch{}
  const headers=init.headers||{};
  calls.push({target,method,body,headers});
  if(target.includes('/auth/v1/user'))return Response.json({id:viewerId,email_confirmed_at:'2026-01-01'});
  if(target.includes('/rest/v1/memberships'))return Response.json([{role}]);
  if(target.includes('/rest/v1/rpc/club_members'))return Response.json([]);
  if(target.includes('/rest/v1/rpc/club_member_teams'))return Response.json(memberTeams);
  if(target.includes('/rest/v1/club_invitations'))return Response.json([]);
  if(target.includes('/rest/v1/workspaces'))return Response.json([{id:ws,name:'SC 27',tier:'club'}]);
  if(target.includes('/rest/v1/teams')){
   const wanted=decodeURIComponent(target.match(/id=eq\.([^&]+)/)?.[1]||'');
   return Response.json(wanted===teamId?[{id:teamId}]:[]);
  }
  if(target.includes('/rest/v1/team_members')){
   return Response.json(personInTeam?[{user_id:userId}]:[]);
  }
  if(target.includes('/rest/v1/team_permissions')){
   if(method==='POST')return Response.json([body]);
   return Response.json([]);
  }
  throw Error('Unexpected request: '+target);
 };
 return {calls,restore(){globalThis.fetch=original}};
}

async function withStub(options,run){
 const s=stub(options);
 try{return await run(s)}
 finally{s.restore()}
}

const permissionBody=overrides=>({action:'permission',userId,teamId,permission:'cash.write',enabled:true,...overrides});

test('admin assigns cash.write and stores team, person, permission and creator',async()=>{
 await withStub({role:'admin'},async s=>{
  const response=await clubApi(request('/api/club/member',permissionBody()));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  const write=s.calls.find(c=>c.target.includes('/rest/v1/team_permissions')&&c.method==='POST');
  assert.ok(write,'team_permissions POST missing');
  assert.ok(write.target.endsWith('/rest/v1/team_permissions'));
  assert.deepEqual(write.body,{team_id:teamId,user_id:userId,permission:'cash.write',created_by:viewerId});
  assert.equal(write.headers.Prefer,'resolution=ignore-duplicates,return=representation');
  const teamLookup=s.calls.find(c=>c.target.includes('/rest/v1/teams'));
  assert.ok(teamLookup);
  assert.ok(teamLookup.target.includes('id=eq.'+teamId));
  assert.ok(teamLookup.target.includes('workspace_id=eq.'+ws));
  const memberLookup=s.calls.find(c=>c.target.includes('/rest/v1/team_members'));
  assert.ok(memberLookup);
  assert.ok(memberLookup.target.includes('team_id=eq.'+teamId));
  assert.ok(memberLookup.target.includes('user_id=eq.'+userId));
 });
});

test('admin revokes cash.write by deleting exactly that entry',async()=>{
 await withStub({role:'admin'},async s=>{
  const response=await clubApi(request('/api/club/member',permissionBody({enabled:false})));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true});
  const write=s.calls.find(c=>c.target.includes('/rest/v1/team_permissions'));
  assert.ok(write,'team_permissions call missing');
  assert.equal(write.method,'DELETE');
  assert.ok(write.target.endsWith('/rest/v1/team_permissions?team_id=eq.'+teamId+'&user_id=eq.'+userId+'&permission=eq.cash.write'));
  assert.equal(s.calls.filter(c=>c.target.includes('/rest/v1/team_permissions')&&c.method!=='DELETE').length,0);
 });
});

test('trainer cannot assign permissions and no write reaches the database',async()=>{
 await withStub({role:'trainer'},async s=>{
  const response=await clubApi(request('/api/club/member',permissionBody()));
  assert.equal(response.status,403);
  assert.match((await response.json()).error,/Nur Vereinsadministratoren können Rechte vergeben/);
  assert.equal(s.calls.filter(c=>c.target.includes('/rest/v1/team_permissions')).length,0);
  assert.equal(s.calls.filter(c=>c.target.includes('/rest/v1/teams')&&c.method==='GET').length,0);
  assert.equal(s.calls.filter(c=>c.target.includes('/rest/v1/team_members')).length,0);
 });
});

test('unknown permission, missing team and invalid enabled flag are rejected before any write',async()=>{
 await withStub({role:'admin'},async s=>{
  const unknown=await clubApi(request('/api/club/member',permissionBody({permission:'foo'})));
  assert.equal(unknown.status,400);
  assert.match((await unknown.json()).error,/Unbekanntes Recht/);
  const missingTeam=await clubApi(request('/api/club/member',permissionBody({teamId:''})));
  assert.equal(missingTeam.status,400);
  assert.match((await missingTeam.json()).error,/Bitte eine Mannschaft wählen/);
  const invalidEnabled=await clubApi(request('/api/club/member',permissionBody({enabled:'yes'})));
  assert.equal(invalidEnabled.status,400);
  assert.match((await invalidEnabled.json()).error,/Ungültige Anfrage/);
  assert.equal(s.calls.filter(c=>c.target.includes('/rest/v1/team_permissions')).length,0);
  assert.equal(s.calls.filter(c=>c.target.includes('/rest/v1/teams')).length,0);
 });
});

test('foreign team is rejected without a write',async()=>{
 await withStub({role:'admin'},async s=>{
  const response=await clubApi(request('/api/club/member',permissionBody({teamId:foreignTeam})));
  assert.equal(response.status,400);
  assert.match((await response.json()).error,/Mannschaft nicht gefunden/);
  assert.equal(s.calls.filter(c=>c.target.includes('/rest/v1/team_permissions')).length,0);
  assert.equal(s.calls.filter(c=>c.target.includes('/rest/v1/team_members')).length,0);
 });
});

test('person outside the team is rejected without a write',async()=>{
 await withStub({role:'admin',personInTeam:false},async s=>{
  const response=await clubApi(request('/api/club/member',permissionBody()));
  assert.equal(response.status,400);
  assert.match((await response.json()).error,/kein Mitglied dieser Mannschaft/);
  assert.equal(s.calls.filter(c=>c.target.includes('/rest/v1/team_permissions')).length,0);
 });
});

test('club overview returns memberTeams for admins from the RPC',async()=>{
 const memberTeams=[{user_id:userId,team_id:teamId,team_name:'C-Jugend',team_role:'player',permission:'cash.write'}];
 await withStub({role:'admin',memberTeams},async s=>{
  const response=await clubApi(request('/api/club',undefined,'GET'));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.memberTeams,memberTeams);
  const rpc=s.calls.filter(c=>c.target.includes('/rest/v1/rpc/club_member_teams'));
  assert.equal(rpc.length,1);
  assert.equal(rpc[0].method,'POST');
  assert.deepEqual(rpc[0].body,{wid:ws});
 });
});

test('club overview gives trainers an empty memberTeams list without calling the RPC',async()=>{
 const memberTeams=[{user_id:userId,team_id:teamId,team_name:'C-Jugend',team_role:'player',permission:'cash.write'}];
 await withStub({role:'trainer',memberTeams},async s=>{
  const response=await clubApi(request('/api/club',undefined,'GET'));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.memberTeams,[]);
  assert.equal(s.calls.filter(c=>c.target.includes('/rest/v1/rpc/club_member_teams')).length,0);
 });
});
