import test from 'node:test';
import assert from 'node:assert/strict';
import {accountApi} from '../worker/account.mjs';

const request=(path,body,{cookie='__Host-trainer-access=access',origin='https://example.com'}={})=>new Request('https://example.com'+path,{
 method:'POST',headers:{origin,'Content-Type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body),
});

// Ein Konto gilt erst als angemeldet, wenn Supabase das Token bestätigt und die
// Adresse bestätigt ist. Alle Fälle unten teilen sich diesen Stub.
function stubFetch(handler){
 const old=globalThis.fetch;
 globalThis.fetch=async(url,options={})=>{
  const u=new URL(url);
  if(u.pathname==='/auth/v1/user'&&(!options.method||options.method==='GET'))return Response.json({id:'user-a',email:'a@example.com',email_confirmed_at:'2026-01-01'});
  if(u.pathname==='/auth/v1/logout')return handler(u,options);
  return handler(u,options);
 };
 return ()=>{globalThis.fetch=old};
}

test('account actions require a confirmed session and the own origin',async()=>{
 try{
  const restore=stubFetch(()=>Response.json({}));
  try{
   assert.equal((await accountApi(request('/api/account/delete',{confirm:true},{cookie:''}))).status,401);
   assert.equal((await accountApi(request('/api/account/delete',{confirm:true},{origin:'https://evil.example'}))).status,403);
   assert.equal((await accountApi(request('/api/account/transfer',{workspaceId:'a',userId:'b'}))).status,400);
  }finally{restore()}
 }catch(error){throw error}
});

test('transfer sends the workspace and person to the ownership function',async()=>{
 const calls=[];
 const restore=stubFetch((u,options)=>{calls.push({path:u.pathname,body:JSON.parse(options.body)});return Response.json(null)});
 try{
  const r=await accountApi(request('/api/account/transfer',{workspaceId:'11111111-1111-4111-8111-111111111111',userId:'22222222-2222-4222-8222-222222222222'}));
  assert.equal(r.status,200);
  assert.deepEqual(calls.at(-1),{path:'/rest/v1/rpc/transfer_workspace_owner',body:{wid:'11111111-1111-4111-8111-111111111111',new_owner:'22222222-2222-4222-8222-222222222222'}});
 }finally{restore()}
});

test('deletion needs explicit confirmation, ends the session and reports provider refusals',async()=>{
 const calls=[];
 let restore=stubFetch((u,options)=>{calls.push({path:u.pathname,method:options.method});return Response.json(null)});
 try{
  assert.equal((await accountApi(request('/api/account/delete',{confirm:false}))).status,400);
  assert.equal(calls.length,0);
  const r=await accountApi(request('/api/account/delete',{confirm:true}));
  assert.equal(r.status,200);
  assert.ok(calls.some(c=>c.path==='/rest/v1/rpc/soft_delete_account'&&c.method==='POST'));
  assert.ok(calls.some(c=>c.path==='/auth/v1/logout'));
  const cookies=r.headers.getSetCookie();
  assert.ok(cookies.some(c=>c.startsWith('__Host-trainer-access=;')&&/Max-Age=0/.test(c)));
  assert.ok(cookies.some(c=>c.startsWith('__Host-trainer-refresh=;')&&/Max-Age=0/.test(c)));
 }finally{restore()}
 restore=stubFetch(()=>Response.json({message:'Übertrage zuerst deine Vereine an eine andere Person.'},{status:400}));
 try{
  const r=await accountApi(request('/api/account/delete',{confirm:true}));
  assert.equal(r.status,400);
  assert.match((await r.json()).error,/Übertrage zuerst/);
 }finally{restore()}
});
