// Regressionstests für die bestehenden Anmeldewege.
// Sie sichern den Bestand ab, während Spieler den Magic Link bekommen:
// Passwort-Login für Trainer/Admins, Registrierung, Bestätigung, Passwort-Reset,
// Sitzungs-Cookies und die Trennung von Recovery- und App-Sitzung.
// Kein Test verlässt den Prozess: fetch wird an der Supabase-Grenze ersetzt.
import test from 'node:test';
import assert from 'node:assert/strict';
import {authApi,verifiedUser} from '../worker/auth.mjs';

const ORIGIN='https://taktelio.app';
const req=(action,body={},{cookie='',origin=ORIGIN,method='POST'}={})=>new Request(ORIGIN+'/api/auth/'+action,{method,headers:{origin,cookie,'Content-Type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(body)})});
const cookiesOf=response=>response.headers.getSetCookie();

async function withFetch(fake,fn){
 const original=globalThis.fetch;
 globalThis.fetch=fake;
 try{return await fn()}finally{globalThis.fetch=original}
}

test('Trainer/Admin-Login mit Passwort: Provider-Grant, Cookies und neutrale Fehlermeldung',async()=>{
 const calls=[];
 await withFetch(async(url,options)=>{
  calls.push({url,options});
  if(JSON.parse(options.body).password==='right-password')return Response.json({access_token:'access',refresh_token:'refresh',expires_in:3600});
  return Response.json({error:'invalid_grant'},{status:400});
 },async()=>{
  const ok=await authApi(req('login',{email:' trainer@example.com ',password:'right-password'}));
  assert.equal(ok.status,200);
  assert.deepEqual(await ok.json(),{ok:true});
  assert.equal(calls[0].options.headers.apikey!==undefined,true);
  const url=new URL(calls[0].url);
  assert.equal(url.pathname,'/auth/v1/token');
  assert.equal(url.searchParams.get('grant_type'),'password');
  assert.deepEqual(JSON.parse(calls[0].options.body),{email:'trainer@example.com',password:'right-password'});
  const cookies=cookiesOf(ok);
  const access=cookies.find(c=>c.startsWith('__Host-trainer-access=access;'));
  const refresh=cookies.find(c=>c.startsWith('__Host-trainer-refresh=refresh;'));
  assert.ok(access&&refresh);
  for(const c of [access,refresh]){assert.match(c,/HttpOnly/);assert.match(c,/Secure/);assert.match(c,/SameSite=Lax/);assert.match(c,/Path=\//)}

  const bad=await authApi(req('login',{email:'trainer@example.com',password:'wrong-password'}));
  assert.equal(bad.status,400);
  assert.match((await bad.json()).error,/Anmeldung fehlgeschlagen/);
  assert.equal(bad.headers.get('set-cookie'),null);
 });
});

test('Login und Registrierung verlangen weiterhin E-Mail und Passwort, bevor der Provider gefragt wird',async()=>{
 let calls=0;
 await withFetch(async()=>{calls++;return Response.json({})},async()=>{
  for(const action of ['login','register']){
   for(const body of [{},{email:'trainer@example.com'},{email:'trainer@example.com',password:'short'},{email:'keine-adresse',password:'abcdefgh'},{email:'trainer@example.com',password:'x'.repeat(201)}]){
    const r=await authApi(req(action,body));
    assert.equal(r.status,400,action+' '+JSON.stringify(body));
   }
  }
 });
 assert.equal(calls,0);
});

test('Registrierung Trainer/Admin bleibt Passwort-Weg mit Bestätigungsmail und Einladung im Redirect',async()=>{
 const calls=[];const token='a'.repeat(72);
 await withFetch(async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return Response.json({})},async()=>{
  const r=await authApi(req('register',{email:'trainer@example.com',password:'abcdefgh',invite:token}));
  assert.equal(r.status,200);
  assert.equal(r.headers.get('set-cookie'),null);
  assert.match((await r.json()).message,/bestätige deine E-Mail/);
  const url=new URL(calls[0].url);
  assert.equal(url.pathname,'/auth/v1/signup');
  assert.equal(url.searchParams.get('redirect_to'),ORIGIN+'/?invite='+token);
 });
});

test('Passwort vergessen bleibt für Trainer/Admins erreichbar und antwortet neutral ohne Sitzung',async()=>{
 const calls=[];
 await withFetch(async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return Response.json({})},async()=>{
  const r=await authApi(req('recover',{email:'trainer@example.com'}));
  assert.equal(r.status,200);
  assert.equal(r.headers.get('set-cookie'),null);
  const url=new URL(calls[0].url);
  assert.equal(url.pathname,'/auth/v1/recover');
  assert.equal(url.searchParams.get('redirect_to'),ORIGIN);
  assert.equal((await authApi(req('recover',{}))).status,400);
 });
});

test('Reset-Link setzt nur das Recovery-Cookie, nie eine App-Sitzung',async()=>{
 await withFetch(async url=>Response.json(url.endsWith('/user')?{id:'u',email_confirmed_at:'2026-01-01'}:{access_token:'reset-access',refresh_token:'reset-refresh'}),async()=>{
  const r=await authApi(req('callback',{access_token:'access',refresh_token:'refresh',type:'recovery'}));
  assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{ok:true,recovery:true});
  const cookies=cookiesOf(r);
  assert.ok(cookies.some(c=>c.startsWith('__Host-trainer-recovery=reset-access;')&&c.includes('Max-Age=900')));
  assert.ok(cookies.filter(c=>!c.startsWith('__Host-trainer-recovery')).every(c=>c.includes('Max-Age=0')));
  // Das Recovery-Cookie ist kein Zugangstoken für die App.
  assert.equal(await verifiedUser(new Request(ORIGIN,{headers:{cookie:'__Host-trainer-recovery=reset-access'}})),null);
  // Ein Token mit amr=recovery gilt auch als Access-Cookie nicht als App-Sitzung.
  const payload=Buffer.from(JSON.stringify({amr:[{method:'recovery'}]})).toString('base64url');
  assert.equal(await verifiedUser(new Request(ORIGIN,{headers:{cookie:'__Host-trainer-access=x.'+payload+'.y'}})),null);
 });
});

test('Passwort zurücksetzen für Trainer/Admin: nur mit Recovery-Cookie, Abmeldung danach, Fehler behält Sitzung',async()=>{
 const calls=[];
 await withFetch(async(url,options)=>{
  calls.push({url,options});
  if(url.includes('/auth/v1/user')&&options.method==='PUT'){
   const body=JSON.parse(options.body);
   return body.password==='new-password'?Response.json({}):Response.json({error:'weak_password'},{status:422});
  }
  return Response.json({});
 },async()=>{
  // Ohne Recovery-Cookie, auch mit normaler App-Sitzung: abgelehnt, kein Provider-Aufruf.
  assert.equal((await authApi(req('reset-password',{password:'new-password'},{cookie:'__Host-trainer-access=normal'}))).status,401);
  assert.equal(calls.length,0);

  // Fehlgeschlagen (schwaches Passwort): 400, kein Cookie gelöscht, Recovery-Sitzung bleibt nutzbar.
  const weak=await authApi(req('reset-password',{password:'password'},{cookie:'__Host-trainer-recovery=reset'}));
  assert.equal(weak.status,400);
  assert.equal(weak.headers.get('set-cookie'),null);

  calls.length=0;
  const r=await authApi(req('reset-password',{password:'new-password'},{cookie:'__Host-trainer-recovery=reset'}));
  assert.equal(r.status,200);
  const put=calls.find(c=>c.options.method==='PUT');
  assert.equal(put.options.headers.Authorization,'Bearer reset');
  assert.equal(calls.some(c=>c.url.endsWith('/auth/v1/logout')),true);
  const cookies=cookiesOf(r);
  assert.equal(cookies.length,3);
  assert.ok(cookies.every(c=>c.includes('Max-Age=0')&&c.includes('HttpOnly')));
 });
});

test('Bestätigungsmail erneut senden bleibt auf signup begrenzt und meldet das Limit mit 429',async()=>{
 const calls=[];
 await withFetch(async(url,options)=>{
  calls.push(JSON.parse(options.body));
  if(calls.length===2)return Response.json({error:'over_email_send_rate_limit'},{status:429});
  return Response.json({});
 },async()=>{
  const r=await authApi(req('resend',{email:'  trainer@example.com '}));
  assert.equal(r.status,200);
  assert.equal(r.headers.get('set-cookie'),null);
  assert.deepEqual(calls[0],{email:'trainer@example.com',type:'signup'});
  const limited=await authApi(req('resend',{email:'trainer@example.com'}));
  assert.equal(limited.status,429);
  assert.match((await limited.json()).error,/Zu viele E-Mail-Anfragen/);
 });
});

test('Fremde Herkunft, zu große Anfragen und unbekannte Aktionen werden abgewiesen',async()=>{
 let calls=0;
 await withFetch(async()=>{calls++;return Response.json({})},async()=>{
  assert.equal((await authApi(req('login',{email:'a@b.de',password:'abcdefgh'},{origin:'https://evil.example'}))).status,403);
  assert.equal((await authApi(req('magic',{email:'spieler@example.com'},{origin:'https://evil.example'}))).status,403);
  assert.equal((await authApi(req('recover',{email:'a@b.de',pad:'x'.repeat(6000)}))).status,413);
  assert.equal(calls,0);
  assert.equal((await authApi(req('login',{email:'a@b.de',password:'abcdefgh'},{method:'GET'}))).status,405);
  assert.equal((await authApi(req('gibt-es-nicht',{}))).status,404);
 });
});

test('Sitzung prüfen: bestätigt mit Access-Cookie, sonst 401; Logout löscht alle Cookies',async()=>{
 const calls=[];
 await withFetch(async(url,options)=>{
  calls.push({url,method:options.method});
  if(url.endsWith('/auth/v1/user'))return Response.json(options.headers.Authorization==='Bearer valid'?{id:'u1',email:'trainer@example.com',email_confirmed_at:'2026-01-01',user_metadata:{taktelio_profile:{firstName:'Benni',lastName:'Westphal'}}}:{},{status:options.headers.Authorization==='Bearer valid'?200:401});
  return Response.json({});
 },async()=>{
  const me=(cookie)=>authApi(new Request(ORIGIN+'/api/auth/me',{method:'GET',headers:{cookie}}));
  assert.equal((await me('')).status,401);
  assert.equal((await me('__Host-trainer-access=stale')).status,401);
  const ok=await me('__Host-trainer-access=valid');
  assert.equal(ok.status,200);
  assert.equal((await ok.json()).user.email,'trainer@example.com');

  // Nicht bestätigte Konten erhalten keine Sitzung (Bestätigungspflicht bleibt).
  const original=globalThis.fetch;
  try{
   globalThis.fetch=async url=>Response.json(url.endsWith('/auth/v1/user')?{id:'u2',email_confirmed_at:null}:{});
   assert.equal((await me('__Host-trainer-access=valid')).status,401);
  }finally{globalThis.fetch=original}

  calls.length=0;
  const logout=await authApi(req('logout',{},{cookie:'__Host-trainer-access=valid; __Host-trainer-refresh=refresh'}));
  assert.equal(logout.status,200);
  assert.equal(calls.some(c=>c.url.endsWith('/auth/v1/logout')),true);
  const cookies=cookiesOf(logout);
  assert.equal(cookies.length,3);
  assert.ok(cookies.every(c=>c.includes('Max-Age=0')));
 });
});
