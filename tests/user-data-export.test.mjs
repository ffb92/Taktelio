import test from 'node:test';
import assert from 'node:assert/strict';
import {accountApi} from '../worker/account.mjs';
import {api} from '../worker/api.mjs';

const origin='https://example.com';
const own={id:'aaaa0000-0000-4000-8000-000000000001',email:'pia@example.invalid',email_confirmed_at:'2026-01-01',created_at:'2025-11-01T09:00:00Z',last_sign_in_at:'2026-12-18T08:00:00Z',user_metadata:{taktelio_profile:{firstName:'Pia',lastName:'Coach',phone:'+49 170 1234567'},taktelio_visibility:{phone:'coaches'},taktelio_notifications:{emailNotificationsEnabled:false}}};
const other='bbbb0000-0000-4000-8000-000000000002';
const collected={
 ownedWorkspaces:[{id:'ws-1',name:'Exportverein',tier:'starter',createdAt:'2026-01-01T00:00:00Z'}],
 memberships:[{workspaceId:'ws-1',workspaceName:'Exportverein',role:'owner'}],
 trainingPlans:[{id:'plan-1',payload:{title:'Plan A'}}],
 tacticBoards:[{id:'board-1',name:'Spielzug',formation:'4-4-2',diagram:{caption:'',objects:[],arrows:[]}}],
 lineups:[{id:'lineup-1',name:'Startelf',formation:'4-4-2',slots:[]}],
 eventResponses:[],
};
const tokenWith=claims=>'header.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.signature';
const recoveryToken=tokenWith({amr:[{method:'recovery'}]});

const req=(path='/api/account/export',{method='GET',cookie='__Host-trainer-access=access-token',headers={}}={})=>new Request(origin+path,{method,headers:{...(cookie?{cookie}:{}),...headers}});

// Simuliert Auth und die RPC export_user_data. Jeder unerwartete Aufruf
// schlägt fehl, damit kein zusätzlicher Datenzugriff unbemerkt bleibt.
function backend({user=own,rpc=()=>Response.json(collected)}={}){
 const calls=[];const original=globalThis.fetch;
 globalThis.fetch=async(url,options={})=>{
  const target=new URL(String(url)),body=options.body;
  calls.push({path:target.pathname,method:options.method||'GET',body,headers:options.headers||{}});
  if(target.pathname==='/auth/v1/user')return user?Response.json(user):Response.json({msg:'invalid'},{status:401});
  if(target.pathname==='/rest/v1/rpc/export_user_data')return rpc(calls.at(-1));
  throw Error('Unexpected request: '+url);
 };
 return {calls,rpcCalls:()=>calls.filter(c=>c.path==='/rest/v1/rpc/export_user_data'),restore(){globalThis.fetch=original}};
}

test('Datenexport verlangt eine bestätigte Sitzung und nur GET',async()=>{
 const stub=backend();
 try{
  assert.equal((await accountApi(req('/api/account/export',{cookie:''}))).status,401);
  const invalid=backend({user:null});
  try{assert.equal((await accountApi(req('/api/account/export',{cookie:'__Host-trainer-access=bad'}))).status,401);assert.equal(invalid.rpcCalls().length,0)}finally{invalid.restore()}
  assert.equal((await accountApi(req('/api/account/export',{cookie:'__Host-trainer-access='+recoveryToken}))).status,401);
  assert.equal(stub.rpcCalls().length,0);
  assert.equal((await accountApi(req('/api/account/export',{method:'POST'}))).status,405);
  assert.equal((await accountApi(req('/api/account/export',{method:'DELETE'}))).status,405);
  assert.equal((await accountApi(req('/api/account/status',{method:'GET'}))).status,405);
  assert.equal(stub.rpcCalls().length,0);
 }finally{stub.restore()}
 const noConfirm=backend({user:{...own,email_confirmed_at:null}});
 try{
  assert.equal((await accountApi(req())).status,401);
  assert.equal(noConfirm.rpcCalls().length,0);
 }finally{noConfirm.restore()}
});

test('Export liefert eine JSON-Datei mit Datum, nur eigenen Daten und ohne Secrets',async()=>{
 const stub=backend();
 try{
  const response=await accountApi(req('/api/account/export?userId='+other,{headers:{'x-user-id':other,'x-workspace-id':other}}));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'application/json; charset=utf-8');
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  const today=new Date().toISOString().slice(0,10);
  assert.equal(response.headers.get('content-disposition'),`attachment; filename="taktelio-datenexport-${today}.json"`);
  const raw=await response.text();
  assert.ok(!raw.includes('access-token'),'Sitzungstoken darf nicht in der Datei stehen');
  assert.ok(!raw.includes(other),'Fremde Kennung aus der Anfrage darf nicht übernommen werden');
  const doc=JSON.parse(raw);
  assert.equal(doc.format,'taktelio-datenexport');
  assert.equal(doc.version,1);
  assert.ok(!Number.isNaN(Date.parse(doc.exportedAt)));
  assert.equal(doc.account.id,own.id);
  assert.equal(doc.account.email,own.email);
  assert.equal(doc.account.profile.firstName,'Pia');
  assert.equal(doc.account.profile.phone,'+49 170 1234567');
  assert.equal(doc.account.visibility.phone,'coaches');
  assert.equal(doc.account.emailNotificationsEnabled,false);
  assert.equal(doc.account.createdAt,own.created_at);
  assert.equal(doc.account.deletedAt,null);
  assert.deepEqual(doc.ownedWorkspaces,collected.ownedWorkspaces);
  assert.deepEqual(doc.memberships,collected.memberships);
  assert.deepEqual(doc.trainingPlans,collected.trainingPlans);
  assert.deepEqual(doc.tacticBoards,collected.tacticBoards);
  assert.deepEqual(doc.lineups,collected.lineups);
  assert.deepEqual(doc.eventResponses,[]);
  assert.equal(stub.rpcCalls().length,1);
  const call=stub.rpcCalls()[0];
  assert.equal(call.method,'POST');
  assert.equal(call.body,'{}');
  assert.match(call.headers.Authorization,/^Bearer access-token$/);
  assert.equal(call.headers.apikey!==undefined,true);
 }finally{stub.restore()}
});

test('Export nutzt die Route des API-Einstiegs',async()=>{
 const stub=backend();
 try{
  const response=await api(req(),{});
  assert.equal(response.status,200);
  assert.equal(JSON.parse(await response.text()).account.id,own.id);
 }finally{stub.restore()}
});

test('Fehler und übergroße Exporte enden ohne unvollständige Datei',async()=>{
 let stub=backend({rpc:()=>Response.json({message:'boom'},{status:500})});
 try{
  const response=await accountApi(req());
  assert.equal(response.status,503);
  assert.match((await response.json()).error,/später erneut/);
 }finally{stub.restore()}
 stub=backend({rpc:()=>Response.json([1,2,3])});
 try{
  const response=await accountApi(req());
  assert.equal(response.status,503);
 }finally{stub.restore()}
 stub=backend({rpc:()=>Response.json({...collected,trainingPlans:[{id:'big',payload:{notes:'x'.repeat(11*1024*1024)}}]})});
 try{
  const response=await accountApi(req());
  assert.equal(response.status,413);
  assert.match((await response.json()).error,/zu groß/);
 }finally{stub.restore()}
 stub=backend({rpc:()=>{throw Object.assign(Error('timeout'),{name:'TimeoutError'})}});
 try{
  const response=await accountApi(req());
  assert.equal(response.status,503);
 }finally{stub.restore()}
});
