import test from 'node:test';
import assert from 'node:assert/strict';
import {playerLinkApi,PLAYER_LINK_MESSAGES,normalizeEmail,clientIp} from '../worker/player-login.mjs';
import {authApi} from '../worker/auth.mjs';

const env={AI_LIMIT_SECRET:'test-secret'};
const token='a'.repeat(72);
const post=(action,body,{origin='https://taktelio.app',headers={}}={})=>new Request('https://taktelio.app/api/auth/'+action,{method:'POST',headers:{origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});

test('player link sends a magic link for an invited new address and carries the invitation into the redirect',async()=>{
 const original=globalThis.fetch,calls=[];
 try{
  globalThis.fetch=async(url,options)=>{
   calls.push({url,options,body:options?.body?JSON.parse(options.body):null});
   if(url.includes('/rest/v1/rpc/player_login_gate'))return Response.json({code:'allowed_new',invite_ok:true});
   if(url.includes('/auth/v1/otp'))return Response.json({});
   throw Error('unexpected '+url);
  };
  const r=await playerLinkApi(post('player-link',{email:' Neu@Example.invalid ',invite:token}),env);
  assert.equal(r.status,200);assert.equal(r.headers.get('set-cookie'),null);
  assert.deepEqual(await r.json(),{ok:true,message:PLAYER_LINK_MESSAGES.sent});
  assert.equal(calls.length,2);
  const gate=calls[0],gateUrl=new URL(gate.url);
  assert.equal(gateUrl.pathname,'/rest/v1/rpc/player_login_gate');
  assert.equal(gate.body.p_email,'neu@example.invalid');assert.equal(gate.body.p_invite,token);assert.equal(gate.body.p_gate_secret,'test-secret');
  assert.match(gate.body.p_ip_hash,/^[a-f0-9]{64}$/);
  const otp=calls[1],otpUrl=new URL(otp.url);
  assert.equal(otpUrl.pathname,'/auth/v1/otp');
  assert.equal(otpUrl.searchParams.get('redirect_to'),'https://taktelio.app/?invite='+token);
  assert.deepEqual(otp.body,{email:'neu@example.invalid',create_user:true});
  assert.ok(otp.options.headers.apikey);
 }finally{globalThis.fetch=original}
});

test('existing player gets a link without creating a user and without invitation in the redirect',async()=>{
 const original=globalThis.fetch,calls=[];
 try{
  globalThis.fetch=async(url,options)=>{
   calls.push({url,options,body:options?.body?JSON.parse(options.body):null});
   if(url.includes('/rpc/player_login_gate'))return Response.json({code:'allowed_existing',invite_ok:false});
   if(url.includes('/auth/v1/otp'))return Response.json({});
   throw Error('unexpected '+url);
  };
  const r=await playerLinkApi(post('player-link',{email:'pia@example.invalid',invite:token},{headers:{'x-forwarded-for':'203.0.113.7, 10.0.0.1'}}),env);
  assert.equal(r.status,200);
  const otp=calls[1],otpUrl=new URL(otp.url);
  assert.equal(otpUrl.searchParams.get('redirect_to'),'https://taktelio.app/');
  assert.deepEqual(otp.body,{email:'pia@example.invalid',create_user:false});
  // Dieselbe Adresse von einer anderen IP: IP-Hash unterscheidet sich, E-Mail bleibt normalisiert.
  const first=calls[0].body.p_ip_hash;
  calls.length=0;
  await playerLinkApi(post('player-link',{email:'pia@example.invalid'},{headers:{'x-forwarded-for':'198.51.100.2'}}),env);
  assert.notEqual(calls[0].body.p_ip_hash,first);
  assert.equal(calls[0].body.p_invite,null);
 }finally{globalThis.fetch=original}
});

test('player link answers every refusal with a clear German message and never contacts the mail provider',async()=>{
 const original=globalThis.fetch;
 const cases=[
  [{code:'unknown'},404,'unknown',PLAYER_LINK_MESSAGES.unknown],
  [{code:'password_only'},403,'password_only',PLAYER_LINK_MESSAGES.passwordOnly],
  [{code:'invite_mismatch'},400,'invite_mismatch',PLAYER_LINK_MESSAGES.inviteMismatch],
  [{code:'invite_invalid'},400,'invite_invalid',PLAYER_LINK_MESSAGES.inviteInvalid],
  [{code:'rate_limited',retry_after:125},429,'rate_limited',/Bitte warte etwa 3 Minuten/],
 ];
 try{
  for(const [gate,status,code,message] of cases){
   const calls=[];let otpCalls=0;
   globalThis.fetch=async(url,options)=>{calls.push(url);if(url.includes('/rpc/player_login_gate'))return Response.json(gate);if(url.includes('/auth/v1/otp')){otpCalls++;return Response.json({})}throw Error(url)};
   const r=await playerLinkApi(post('player-link',{email:'x@example.invalid'}),env);
   assert.equal(r.status,status,'status for '+code);
   const body=await r.json();
   assert.equal(body.code,code);
   if(message instanceof RegExp)assert.match(body.error,message);else assert.equal(body.error,message);
   if(code==='rate_limited')assert.equal(body.retryAfter,125);
   assert.equal(otpCalls,0,'no mail for '+code);
   assert.equal(calls.length,1);
  }
 }finally{globalThis.fetch=original}
});

test('player link validates input, origin and server configuration before calling Supabase',async()=>{
 const original=globalThis.fetch;let calls=0;
 try{
  globalThis.fetch=async()=>{calls++;throw Error('must not call provider')};
  const invalid=await playerLinkApi(post('player-link',{email:'kein-at'}),env);
  assert.equal(invalid.status,400);assert.equal((await invalid.json()).code,'invalid_email');
  const foreign=await playerLinkApi(post('player-link',{email:'pia@example.invalid'},{origin:'https://evil.example'}),env);
  assert.equal(foreign.status,403);
  assert.equal((await playerLinkApi(post('player-link',{email:'pia@example.invalid'}),{})).status,503);
  const get=await playerLinkApi(new Request('https://taktelio.app/api/auth/player-link'),env);
  assert.equal(get.status,405);
  assert.equal(calls,0);
 }finally{globalThis.fetch=original}
});

test('player link maps provider limits and outages without leaking details',async()=>{
 const original=globalThis.fetch;
 try{
  const run=async provider=>{
   globalThis.fetch=async(url,options)=>{
    if(url.includes('/rpc/player_login_gate'))return Response.json({code:'allowed_existing',invite_ok:false});
    if(url.includes('/auth/v1/otp'))return provider();
    throw Error(url);
   };
   return playerLinkApi(post('player-link',{email:'pia@example.invalid'}),env);
  };
  const limited=await run(()=>Response.json({error_code:'over_email_send_rate_limit'},{status:429}));
  assert.equal(limited.status,429);assert.equal((await limited.json()).error,PLAYER_LINK_MESSAGES.tooManyRequests);
  const failed=await run(()=>Response.json({error_code:'unexpected_failure'},{status:500}));
  assert.equal(failed.status,502);assert.equal((await failed.json()).error,PLAYER_LINK_MESSAGES.sendFailed);
  const down=await run(()=>{throw Error('network')});
  assert.equal(down.status,502);assert.equal((await down.json()).code,'send_failed');
  globalThis.fetch=async url=>{if(url.includes('/rpc/player_login_gate'))return new Response('',{status:503});throw Error(url)};
  const gateDown=await playerLinkApi(post('player-link',{email:'pia@example.invalid'}),env);
  assert.equal(gateDown.status,502);assert.equal((await gateDown.json()).error,PLAYER_LINK_MESSAGES.serviceUnreachable);
 }finally{globalThis.fetch=original}
});

test('email normalization and client IP parsing are strict',()=>{
 assert.equal(normalizeEmail('  Pia@Example.INVALID '),'pia@example.invalid');
 assert.equal(normalizeEmail(42),'');
 assert.equal(clientIp(new Request('https://x',{headers:{'x-forwarded-for':'203.0.113.9, 10.0.0.1'}})),'203.0.113.9');
 assert.equal(clientIp(new Request('https://x',{headers:{'x-real-ip':'198.51.100.4'}})),'198.51.100.4');
 assert.equal(clientIp(new Request('https://x',{headers:{'x-forwarded-for':'<script>'}})),'unknown');
 assert.equal(clientIp(new Request('https://x')),'unknown');
});

test('password login stays available for trainers and is refused for pure player accounts',async()=>{
 const original=globalThis.fetch;
 try{
  let loggedOut=false;
  globalThis.fetch=async(url,options)=>{
   if(url.includes('/auth/v1/token'))return Response.json({access_token:'player-access',refresh_token:'player-refresh',expires_in:3600});
   if(url.includes('/rest/v1/memberships'))return Response.json([{role:'player'}]);
   if(url.endsWith('/auth/v1/logout')){loggedOut=true;assert.equal(options.headers.Authorization,'Bearer player-access');return Response.json({})}
   throw Error('unexpected '+url);
  };
  const refused=await authApi(post('login',{email:'pia@example.invalid',password:'abcdefgh'}),env);
  assert.equal(refused.status,403);assert.equal(refused.headers.get('set-cookie'),null);
  const body=await refused.json();
  assert.equal(body.code,'player_link_only');assert.match(body.error,/E-Mail-Link/);
  assert.ok(loggedOut,'player session must be revoked');

  globalThis.fetch=async(url,options)=>{
   if(url.includes('/auth/v1/token'))return Response.json({access_token:'coach-access',refresh_token:'coach-refresh',expires_in:3600});
   if(url.includes('/rest/v1/memberships'))return Response.json([{role:'owner'},{role:'player'}]);
   throw Error('unexpected '+url);
  };
  const allowed=await authApi(post('login',{email:'coach@example.invalid',password:'abcdefgh'}),env);
  assert.equal(allowed.status,200);
  assert.deepEqual(await allowed.json(),{ok:true});
  assert.ok(allowed.headers.getSetCookie().some(c=>c.startsWith('__Host-trainer-access=coach-access;')));
 }finally{globalThis.fetch=original}
});

test('players cannot set a password; existing password flow for trainers is unchanged',async()=>{
 const original=globalThis.fetch;
 try{
  const calls=[];
  globalThis.fetch=async(url,options)=>{
   calls.push({url,method:options.method,body:options.body});
   if(url.endsWith('/auth/v1/user')&&options.method==='GET')return Response.json({id:'u',email_confirmed_at:'2026-01-01'});
   if(url.includes('/rest/v1/memberships'))return Response.json([{role:'player'}]);
   if(url.endsWith('/auth/v1/user')&&options.method==='PUT')return Response.json({});
   throw Error('unexpected '+url);
  };
  const request=post('password',{password:'new-password'});
  request.headers.set('cookie','__Host-trainer-access=access');
  const refused=await authApi(request,env);
  assert.equal(refused.status,403);assert.equal((await refused.json()).code,'player_link_only');
  assert.equal(calls.some(c=>c.method==='PUT'),false);
 }finally{globalThis.fetch=original}
});

test('player invitations cannot be accepted through the password registration',async()=>{
 const original=globalThis.fetch,calls=[];
 try{
  globalThis.fetch=async(url,options)=>{
   calls.push(url);
   if(url.includes('/rpc/public_invitation_preview'))return Response.json({role:'player',club:'Verein B'});
   throw Error('unexpected '+url);
  };
  const r=await authApi(post('register',{email:'pia@example.invalid',password:'abcdefgh',invite:token}),env);
  assert.equal(r.status,403);
  const body=await r.json();
  assert.equal(body.code,'player_link_only');assert.match(body.error,/Spieler-Anmeldung/);
  assert.equal(calls.some(u=>u.includes('/auth/v1/signup')),false);
 }finally{globalThis.fetch=original}
});
