import test from 'node:test';
import assert from 'node:assert/strict';
import {accountApi} from '../worker/account.mjs';
import {api} from '../worker/api.mjs';

const origin='https://example.com';
const own={id:'aaaa0000-0000-4000-8000-000000000001',email:'target@example.invalid',email_confirmed_at:'2026-01-01'};
const other='bbbb0000-0000-4000-8000-000000000002';
const env={SUPABASE_SERVICE_ROLE_KEY:'service-secret'};
const confirmation='LÖSCHEN';

const request=(path,body,{cookie='__Host-trainer-access=access',origin:reqOrigin=origin,headers={}}={})=>new Request(origin+path,{
 method:'POST',headers:{origin:reqOrigin,'Content-Type':'application/json',...(cookie?{cookie}:{}),...headers},body:JSON.stringify(body??{}),
});

// Simuliert Auth, PostgREST, Storage und den Admin-Endpunkt. Jeder nicht
// erwartete Aufruf schlägt fehl, damit kein zusätzlicher Zugriff unbemerkt bleibt.
function backend({user=own,rpc={},storage,authAdmin}={}){
 const calls=[];const original=globalThis.fetch;
 const originalInfo=console.info,originalError=console.error;
 const lines=[];
 console.info=(...args)=>lines.push(['info',args.join(' ')]);
 console.error=(...args)=>lines.push(['error',args.join(' ')]);
 globalThis.fetch=async(url,options={})=>{
  const target=new URL(String(url)),body=options.body;
  calls.push({path:target.pathname,method:options.method||'GET',body,headers:options.headers||{}});
  if(target.pathname==='/auth/v1/user'&&(!options.method||options.method==='GET')){
   const current=typeof user==='function'?user(calls):user;
   return current?Response.json(current):Response.json({msg:'invalid'},{status:401});
  }
  if(target.pathname==='/auth/v1/logout')return Response.json({});
  if(target.pathname==='/rest/v1/rpc/account_deletion_status')
   return rpc.status?rpc.status(calls.at(-1)):Response.json({ownedClubs:[]});
  if(target.pathname==='/rest/v1/rpc/soft_delete_account')
   return rpc.softDelete?rpc.softDelete(calls.at(-1)):new Response(null,{status:204});
  if(target.pathname==='/rest/v1/rpc/purge_account_data')
   return rpc.purge?rpc.purge(calls.at(-1)):Response.json({ok:true,userId:own.id,emailFound:true,counts:{memberships:1,tactic_boards:2,lineups:3}});
  if(target.pathname.startsWith('/storage/v1/object/avatars/'))
   return storage?storage(calls.at(-1)):new Response(null,{status:200});
  if(target.pathname.startsWith('/auth/v1/admin/users/'))
   return authAdmin?authAdmin(calls.at(-1)):Response.json({id:own.id});
  throw Error('Unexpected request: '+url);
 };
 return {
  calls,lines,
  paths:()=>calls.map(c=>c.path),
  restore(){globalThis.fetch=original;console.info=originalInfo;console.error=originalError},
 };
}

test('account actions require a confirmed session, the own origin and explicit confirmation',async()=>{
 const stub=backend();
 try{
  assert.equal((await accountApi(request('/api/account/delete',{confirm:true,confirmation},{cookie:''}),env)).status,401);
  assert.equal((await accountApi(request('/api/account/delete',{confirm:true,confirmation},{origin:'https://evil.example'}),env)).status,403);
  assert.equal((await accountApi(request('/api/account/delete',{confirm:false,confirmation}),env)).status,400);
  assert.equal((await accountApi(request('/api/account/delete',{confirm:true}),env)).status,400);
  assert.equal((await accountApi(request('/api/account/delete',{confirm:true,confirmation:'löschen'}),env)).status,400);
  // Nur die Sitzungsprüfung läuft; keine Änderung, kein Service-Aufruf.
  assert.deepEqual(stub.paths(),['/auth/v1/user','/auth/v1/user','/auth/v1/user']);
  assert.equal((await accountApi(request('/api/account/transfer',{workspaceId:'a',userId:'b'}),env)).status,400);
  assert.ok(!stub.paths().some(p=>p.startsWith('/rest/')||p.includes('purge')));
 }finally{stub.restore()}
 const unconfirmed=backend({user:{...own,email_confirmed_at:null}});
 try{
  assert.equal((await accountApi(request('/api/account/delete',{confirm:true,confirmation}),env)).status,401);
  assert.equal(unconfirmed.paths().filter(p=>p.startsWith('/rest/')).length,0);
 }finally{unconfirmed.restore()}
});

test('transfer sends the workspace and person to the ownership function',async()=>{
 const calls=[];
 const original=globalThis.fetch;
 globalThis.fetch=async(url,options={})=>{
  const u=new URL(url);calls.push({path:u.pathname,body:options.body?JSON.parse(options.body):null});
  if(u.pathname==='/auth/v1/user')return Response.json({id:'user-a',email:'a@example.com',email_confirmed_at:'2026-01-01'});
  return Response.json(null);
 };
 try{
  const r=await accountApi(request('/api/account/transfer',{workspaceId:'11111111-1111-4111-8111-111111111111',userId:'22222222-2222-4222-8222-222222222222'}),env);
  assert.equal(r.status,200);
  assert.deepEqual(calls.at(-1),{path:'/rest/v1/rpc/transfer_workspace_owner',body:{wid:'11111111-1111-4111-8111-111111111111',new_owner:'22222222-2222-4222-8222-222222222222'}});
 }finally{globalThis.fetch=original}
});

test('hard deletion runs in order, uses the service role only for purge/storage/auth and ignores foreign ids',async()=>{
 const stub=backend();
 try{
  const response=await accountApi(request('/api/account/delete?userId='+other,{confirm:true,confirmation,userId:other},{headers:{'x-user-id':other}}),env);
  assert.equal(response.status,200);
  const raw=await response.text();
  assert.deepEqual(JSON.parse(raw),{ok:true});
  assert.ok(!raw.includes('service-secret'));
  const cookies=response.headers.getSetCookie();
  assert.ok(cookies.some(c=>c.startsWith('__Host-trainer-access=;')&&/Max-Age=0/.test(c)));
  assert.ok(cookies.some(c=>c.startsWith('__Host-trainer-refresh=;')&&/Max-Age=0/.test(c)));
  assert.deepEqual(stub.paths(),[
   '/auth/v1/user',
   '/rest/v1/rpc/account_deletion_status',
   '/rest/v1/rpc/soft_delete_account',
   '/rest/v1/rpc/purge_account_data',
   '/storage/v1/object/avatars/user/'+own.id+'.webp',
   '/auth/v1/admin/users/'+own.id,
   '/auth/v1/logout',
  ]);
  const [status,soft,purge,avatar,admin]=stub.calls.slice(1);
  assert.equal(JSON.parse(purge.body).p_user,own.id);
  assert.ok(!JSON.stringify(stub.calls).includes(other),'Fremde Kennung darf nirgends verwendet werden');
  // Nutzer-Token nur für Status und weiches Löschen.
  for(const call of [status,soft]){
   assert.equal(call.headers.Authorization,'Bearer access');
   assert.ok(!JSON.stringify(call.headers).includes('service-secret'));
  }
  // Service-Rolle für Purge, Avatar und Admin-Delete.
  for(const call of [purge,avatar,admin]){
   assert.equal(call.headers.Authorization,'Bearer service-secret');
   assert.equal(call.headers.apikey,'service-secret');
  }
  assert.equal(avatar.method,'DELETE');
  assert.equal(admin.method,'DELETE');
  const successLog=stub.lines.filter(([level])=>level==='info').map(([,line])=>line).join('\n');
  assert.match(successLog,/"tactic_boards":2/);
  assert.match(successLog,/"lineups":3/);
 }finally{stub.restore()}
});

test('deletion refuses an owner with a clear message before changing anything',async()=>{
 const stub=backend({rpc:{status:()=>Response.json({ownedClubs:[{id:'ws-1',name:'SV Purge'}]})}});
 try{
  const response=await accountApi(request('/api/account/delete',{confirm:true,confirmation}),env);
  assert.equal(response.status,409);
  assert.match((await response.json()).error,/SV Purge/);
  assert.deepEqual(stub.paths(),['/auth/v1/user','/rest/v1/rpc/account_deletion_status']);
 }finally{stub.restore()}
});

test('a soft-delete refusal is reported and nothing further runs',async()=>{
 const stub=backend({
  rpc:{softDelete:()=>Response.json({message:'Übertrage zuerst deine Vereine an eine andere Person.'},{status:400})},
 });
 try{
  const response=await accountApi(request('/api/account/delete',{confirm:true,confirmation}),env);
  assert.equal(response.status,400);
  assert.match((await response.json()).error,/Übertrage zuerst/);
  assert.ok(!stub.paths().some(p=>p.includes('purge')||p.includes('avatars')||p.includes('admin')));
 }finally{stub.restore()}
});

test('missing service role key is refused before any data change',async()=>{
 const stub=backend();
 try{
  const response=await accountApi(request('/api/account/delete',{confirm:true,confirmation}),{});
  assert.equal(response.status,503);
  assert.match((await response.json()).error,/nicht verfügbar/);
  assert.deepEqual(stub.paths(),['/auth/v1/user']);
 }finally{stub.restore()}
});

test('partial failures return 503, log without personal data and can be retried',async()=>{
 let purgeFails=true;
 const stub=backend({
  rpc:{purge:()=>purgeFails
   ?Response.json({code:'P0001',message:'boom target@example.invalid'},{status:500})
   :Response.json({ok:true,userId:own.id,emailFound:true,counts:{memberships:1}})},
  storage:()=>new Response('not found',{status:404}),
  authAdmin:()=>Response.json({msg:'User not found'},{status:404}),
 });
 try{
  const first=await accountApi(request('/api/account/delete',{confirm:true,confirmation}),env);
  assert.equal(first.status,503);
  assert.match((await first.json()).error,/nicht vollständig gelöscht/);
  assert.ok(!stub.paths().some(p=>p.includes('avatars')||p.includes('admin')||p.includes('logout')));
  const failureLog=stub.lines.filter(([level])=>level==='error').map(([,line])=>line).join('\n');
  assert.match(failureLog,/"step":"purge"/);
  assert.match(failureLog,/"status":500/);
  assert.ok(!failureLog.includes('target@example.invalid'),'Keine E-Mail im Log');
  assert.ok(!failureLog.includes('service-secret'),'Kein Secret im Log');

  // Zweiter Versuch: Purge klappt, Avatar und Auth-Konto sind bereits weg (404).
  purgeFails=false;
  const second=await accountApi(request('/api/account/delete',{confirm:true,confirmation}),env);
  assert.equal(second.status,200);
  assert.deepEqual(await second.json(),{ok:true});
  const successLog=stub.lines.filter(([level])=>level==='info').map(([,line])=>line).join('\n');
  assert.match(successLog,/"userId":"aaaa0000-0000-4000-8000-000000000001"/);
  assert.ok(!successLog.includes('target@example.invalid'));
 }finally{stub.restore()}
});

test('avatar and auth failures keep the account soft-deleted and return 503',async()=>{
 let stub=backend({storage:()=>new Response('kaputt',{status:500})});
 try{
  const response=await accountApi(request('/api/account/delete',{confirm:true,confirmation}),env);
  assert.equal(response.status,503);
  assert.match((await response.json()).error,/Profilbild/);
  assert.ok(!stub.paths().some(p=>p.includes('/auth/v1/admin/users/')));
 }finally{stub.restore()}
 stub=backend({authAdmin:()=>Response.json({message:'kaputt'},{status:500})});
 try{
  const response=await accountApi(request('/api/account/delete',{confirm:true,confirmation}),env);
  assert.equal(response.status,503);
  assert.match((await response.json()).error,/Konto konnte nicht vollständig/);
  assert.ok(stub.paths().some(p=>p.includes('/auth/v1/admin/users/')));
  assert.ok(!stub.paths().includes('/auth/v1/logout'));
 }finally{stub.restore()}
});

test('a second call after a finished deletion cannot cause a 500',async()=>{
 let deleted=false;
 const stub=backend({
  user:()=>deleted?null:own,
  authAdmin:()=>{deleted=true;return Response.json({id:own.id})},
 });
 try{
  const first=await accountApi(request('/api/account/delete',{confirm:true,confirmation}),env);
  assert.equal(first.status,200);
  const callsBefore=stub.calls.length;
  const second=await accountApi(request('/api/account/delete',{confirm:true,confirmation}),env);
  assert.equal(second.status,401);
  assert.match((await second.json()).error,/anmelden/);
  // Nur die Sitzungsprüfung, kein Service-Aufruf, kein Fehler.
  assert.equal(stub.calls.length,callsBefore+1);
  assert.equal(stub.paths().at(-1),'/auth/v1/user');
 }finally{stub.restore()}
});

test('the API entry routes account deletion with the environment',async()=>{
 const stub=backend();
 try{
  const response=await api(request('/api/account/delete',{confirm:true,confirmation}),env);
  assert.equal(response.status,200);
  assert.ok(stub.paths().includes('/rest/v1/rpc/purge_account_data'));
 }finally{stub.restore()}
});
