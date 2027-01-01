import test from 'node:test';
import assert from 'node:assert/strict';
import {imagesApi} from '../worker/images.mjs';

const WEBP=new Uint8Array([0x52,0x49,0x46,0x46,0x10,0x00,0x00,0x00,0x57,0x45,0x42,0x50,0x56,0x50,0x38,0x20]);

const OWNER='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222',TEAM='33333333-3333-4333-8333-333333333333';

function environment({role='trainer',teams=[],userId=OWNER}={}){
 const calls=[];
 const original=globalThis.fetch;
 globalThis.fetch=async(url,options={})=>{
  const u=new URL(url);
  calls.push({path:u.pathname,method:options.method||'GET',body:options.body});
  if(u.pathname==='/auth/v1/user')return Response.json({id:userId,email:'a@example.com',email_confirmed_at:'2026-01-01'});
  if(u.pathname==='/rest/v1/memberships')return Response.json([{role}]);
  if(u.pathname==='/rest/v1/teams')return Response.json(teams.map(t=>({id:t.id??t.team_id})));
  if(u.pathname==='/rest/v1/team_members')return Response.json(teams);
  if(u.pathname==='/rest/v1/team_permissions')return Response.json([]);
  if(u.pathname==='/rest/v1/image_versions')return Response.json([{updated_at:'2026-12-06T10:00:00.000Z'}]);
  if(u.pathname.startsWith('/storage/v1/object/avatars/'))return Response.json({Key:'ok'});
  throw Error('Unexpected request: '+u.pathname);
 };
 return {calls,restore:()=>{globalThis.fetch=original}};
}

function request(path,{method='GET',body,headers={}}={}){
 return new Request('https://taktelio.app'+path,{method,headers:{origin:'https://taktelio.app',cookie:'__Host-trainer-access=access','x-workspace-id':OWNER,...headers},body});
}

function formRequest(scope,id,bytes=WEBP){
 const form=new FormData();
 form.append('image',new Blob([bytes],{type:'image/webp'}),'bild.webp');
 return request('/api/images?scope='+scope+'&id='+id,{method:'POST',body:form});
}

test('images are listed with a versioned URL for the requested targets',async()=>{
 const env=environment();
 try{
  const r=await imagesApi(request('/api/images?user=22222222-2222-4222-8222-222222222222&team=33333333-3333-4333-8333-333333333333'));
  assert.equal(r.status,200);
  const {images}=await r.json();
  assert.match(images.user,/\/avatars\/user\/22222222-2222-4222-8222-222222222222\.webp\?v=\d+/);
  assert.match(images.team,/\/avatars\/team\/33333333-3333-4333-8333-333333333333\.webp\?v=\d+/);
 }finally{env.restore()}
});

test('uploading a profile picture is limited to the own account',async()=>{
 const env=environment();
 try{
  const denied=await imagesApi(formRequest('user',OTHER));
  assert.equal(denied.status,403);
  const own=await imagesApi(formRequest('user',OWNER));
  assert.equal(own.status,200);
  assert.match((await own.json()).image,/avatars\/user\/11111111-1111-4111-8111-111111111111\.webp/);
 }finally{env.restore()}
});

test('club and team pictures need the right role',async()=>{
 let env=environment({role:'player'});
 try{
  assert.equal((await imagesApi(formRequest('team',TEAM))).status,403);
  assert.equal((await imagesApi(formRequest('workspace',OWNER))).status,403);
 }finally{env.restore()}
 env=environment({role:'admin'});
 try{
  assert.equal((await imagesApi(formRequest('workspace',OWNER))).status,200);
  const before=env.calls.length;
  assert.equal((await imagesApi(formRequest('team',TEAM))).status,200);
  assert.ok(!env.calls.slice(before).some(call=>call.path==='/rest/v1/team_members'||call.path==='/rest/v1/team_permissions'),'Admin braucht keine Teamrollen-Abfrage');
 }finally{env.restore()}
 env=environment({role:'trainer',teams:[{team_id:TEAM,role:'coach'}]});
 try{
  assert.equal((await imagesApi(formRequest('team',TEAM))).status,200);
  assert.equal((await imagesApi(formRequest('workspace',OWNER))).status,403,'trainer may not change the club picture');
 }finally{env.restore()}
});

test('only webp within the size limit reaches storage',async()=>{
 const env=environment({role:'admin'});
 try{
  const png=new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
  assert.equal((await imagesApi(formRequest('workspace',OWNER,png))).status,415);
  const huge=new Uint8Array(400001);huge.set(WEBP);
  assert.equal((await imagesApi(formRequest('workspace',OWNER,huge))).status,413);
  assert.equal(env.calls.some(c=>c.path.startsWith('/storage/v1/object/avatars/')),false);
 }finally{env.restore()}
});

test('uploads and deletes reach storage only after the permission check',async()=>{
 const env=environment({role:'admin'});
 try{
  const up=await imagesApi(formRequest('workspace',OWNER));
  assert.equal(up.status,200);assert.match((await up.json()).image,/avatars\/workspace\/./);
  assert.ok(env.calls.some(c=>c.path==='/storage/v1/object/avatars/workspace/'+OWNER+'.webp'&&c.method==='POST'));
  const del=await imagesApi(request('/api/images?action=delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'workspace',id:OWNER})}));
  assert.equal(del.status,200);
  assert.ok(env.calls.some(c=>c.path.endsWith('/workspace/'+OWNER+'.webp')&&c.method==='DELETE'));
 }finally{env.restore()}
});

test('foreign origins are rejected before any work',async()=>{
 const env=environment({role:'admin'});
 try{
  const r=await imagesApi(request('/api/images?scope=workspace&id='+OWNER,{method:'POST',headers:{origin:'https://evil.example'},body:new FormData()}));
  assert.equal(r.status,403);
 }finally{env.restore()}
});

test('a profile picture works without any club session',async()=>{
 const env=environment({role:'player'});
 try{
  // Ohne x-workspace-id: Profilbild muss gehen, Verein und Mannschaft nicht.
  const form=new FormData();form.append('image',new Blob([WEBP],{type:'image/webp'}),'bild.webp');
  const upload=new Request('https://taktelio.app/api/images?scope=user&id='+OWNER,{method:'POST',headers:{origin:'https://taktelio.app',cookie:'__Host-trainer-access=access'},body:form});
  assert.equal((await imagesApi(upload)).status,200);
 }finally{env.restore()}
});

test('listing pictures without a club session returns the profile but no club data',async()=>{
 const env=environment({role:'admin'});
 try{
  const request=new Request('https://taktelio.app/api/images?user='+OWNER+'&workspace='+OWNER+'&team='+TEAM,{headers:{cookie:'__Host-trainer-access=access'}});
  const r=await imagesApi(request);
  assert.equal(r.status,200);
  const {images}=await r.json();
  assert.match(images.user,/\/avatars\/user\//);
  assert.equal(images.workspace,undefined,'club picture needs an active club');
  assert.equal(images.team,undefined,'team picture needs an active club');
 }finally{env.restore()}
});

test('the message "Bitte zuerst deinen Verein einrichten" is not triggered by profile pictures',async()=>{
 const env=environment({role:'player'});
 try{
  const form=new FormData();form.append('image',new Blob([WEBP],{type:'image/webp'}),'bild.webp');
  const upload=new Request('https://taktelio.app/api/images?scope=user&id='+OWNER,{method:'POST',headers:{origin:'https://taktelio.app',cookie:'__Host-trainer-access=access'},body:form});
  const r=await imagesApi(upload);
  assert.equal(r.status,200);
  // Verein und Mannschaft ohne Vereinssitzung bleiben eine klare Fehlermeldung.
  const teamForm=new FormData();teamForm.append('image',new Blob([WEBP],{type:'image/webp'}),'bild.webp');
  const teamUpload=new Request('https://taktelio.app/api/images?scope=team&id='+TEAM,{method:'POST',headers:{origin:'https://taktelio.app',cookie:'__Host-trainer-access=access'},body:teamForm});
  const denied=await imagesApi(teamUpload);
  assert.equal(denied.status,403);
  assert.match((await denied.json()).error,/Verein einrichten/);
 }finally{env.restore()}
});

test('picture URLs point at Supabase storage, not at the app origin',async()=>{
 const env=environment({role:'admin'});
 try{
  const r=await imagesApi(request('/api/images?user='+OWNER));
  const {images}=await r.json();
  assert.match(images.user,/^https:\/\/iyhyibjmfzjuypgybnno\.supabase\.co\/storage\/v1\/object\/public\/avatars\/user\//);
  assert.equal(new URL(images.user).host,'iyhyibjmfzjuypgybnno.supabase.co');
  assert.notEqual(new URL(images.user).host,'taktelio.app');
 }finally{env.restore()}
});

test('a profile picture is removed without a club session',async()=>{
 const env=environment({role:'player'});
 try{
  const r=await imagesApi(new Request('https://taktelio.app/api/images?action=delete',{method:'POST',headers:{origin:'https://taktelio.app',cookie:'__Host-trainer-access=access','Content-Type':'application/json'},body:JSON.stringify({scope:'user',id:OWNER})}));
  assert.equal(r.status,200);
  assert.ok(env.calls.some(c=>c.method==='DELETE'&&c.path==='/storage/v1/object/avatars/user/'+OWNER+'.webp'));
 }finally{env.restore()}
});

test('club and team pictures still need the club session to be removed',async()=>{
 const env=environment({role:'admin'});
 try{
  const r=await imagesApi(new Request('https://taktelio.app/api/images?action=delete',{method:'POST',headers:{origin:'https://taktelio.app',cookie:'__Host-trainer-access=access','Content-Type':'application/json'},body:JSON.stringify({scope:'team',id:TEAM})}));
  assert.equal(r.status,403);
  assert.match((await r.json()).error,/Verein einrichten/);
 }finally{env.restore()}
});
