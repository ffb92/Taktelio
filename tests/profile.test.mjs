import test from 'node:test';
import assert from 'node:assert/strict';
import {authApi} from '../worker/auth.mjs';
import {readProfile,readVisibility,validateProfile,validateVisibility,profileName,readEmailNotifications,validateEmailNotifications,shouldNotify,notifyRecipients,publicUser} from '../worker/profile.mjs';
import {invitationPreviewApi} from '../worker/storage.mjs';
const request=(path,body,cookie='')=>new Request('https://taktelio.app'+path,{method:'POST',headers:{origin:'https://taktelio.app',cookie},body:JSON.stringify(body)});
test('profile validation normalizes names and never accepts authorization fields',()=>{
 const p=validateProfile({firstName:' Benni ',lastName:' Westphal ',displayName:'Benni',qualification:'C-Lizenz',role:'owner'});
 assert.equal(p.firstName,'Benni');assert.equal(p.role,undefined);assert.equal(profileName({user_metadata:{taktelio_profile:p}}),'Benni');
 // Freitext-Mannschaft wird nicht mehr geschrieben, alte Werte bleiben lesbar.
 assert.equal(p.team,undefined);
 assert.equal(readProfile({taktelio_profile:{team:'U13'}}).team,'U13');
 // Beim Speichern verschwindet der Altwert aus den Metadaten.
 assert.throws(()=>validateProfile({firstName:'',lastName:'Westphal'}));
 assert.throws(()=>validateProfile({firstName:'a'.repeat(81),lastName:'Westphal'}));
 assert.equal(readProfile({taktelio_profile:{firstName:{bad:true}}}).firstName,'');
});
test('phone is optional, validated, and never leaks authorization fields',()=>{
 assert.equal(validateProfile({firstName:'Benni',lastName:'Westphal'}).phone,'');
 assert.equal(validateProfile({firstName:'Benni',lastName:'Westphal',phone:' +49 170 1234567 '}).phone,'+49 170 1234567');
 assert.equal(validateProfile({firstName:'Benni',lastName:'Westphal',phone:'0170/123-456'}).phone,'0170/123-456');
 assert.throws(()=>validateProfile({firstName:'Benni',lastName:'Westphal',phone:'ruf mich an'}),/gültige Telefonnummer/);
 assert.throws(()=>validateProfile({firstName:'Benni',lastName:'Westphal',phone:'1'.repeat(41)}),/Telefonnummer|Länge/);
 assert.equal(validateProfile({firstName:'Benni',lastName:'Westphal',phone:'+49 170 1234567',role:'owner'}).role,undefined);
});
test('visibility defaults to coaches and rejects unknown values',()=>{
 assert.deepEqual(validateVisibility({}),{phone:'coaches'});
 assert.deepEqual(validateVisibility({phone:'clubs'}),{phone:'clubs'});
 assert.throws(()=>validateVisibility({phone:'everyone'}),/Sichtbarkeit/);
 assert.throws(()=>validateVisibility(null),/Sichtbarkeit/);
 assert.equal(readVisibility({taktelio_visibility:{phone:'everyone'}}).phone,'coaches');
 assert.equal(readVisibility({taktelio_visibility:{phone:'clubs'}}).phone,'clubs');
});
test('profile saves only allowlisted personal data for the verified current account',async()=>{
 const original=globalThis.fetch;const writes=[];
 try{
 globalThis.fetch=async(url,options)=>{
  if(options.method==='GET')return Response.json({id:'user-a',email:'a@example.com',email_confirmed_at:'2026-01-01'});
  const body=JSON.parse(options.body);writes.push(body);
  return Response.json({id:'user-a',email:'a@example.com',user_metadata:body.data});
 };
 const profile={firstName:'Benni',lastName:'Westphal',displayName:'Benni',team:'U13',qualification:'C-Lizenz',phone:'+49 170 1234567',role:'owner'};
 const visibility={phone:'clubs',role:'owner'};
 assert.equal((await authApi(request('/api/auth/profile',{profile,visibility}))).status,401);assert.equal(writes.length,0);
 const r=await authApi(request('/api/auth/profile',{profile,visibility,user_id:'someone-else'},'__Host-trainer-access=access'));
 assert.equal(r.status,200);const data=await r.json();assert.equal(data.user.id,'user-a');assert.equal(data.user.profile.displayName,'Benni');
 assert.deepEqual(Object.keys(writes[0]),['data']);assert.deepEqual(Object.keys(writes[0].data),['taktelio_profile','taktelio_visibility','taktelio_notifications']);assert.equal(writes[0].data.taktelio_profile.role,undefined);
 // Ohne Angabe bleibt der Standard: Termin-Mails sind eingeschaltet.
 assert.equal(writes[0].data.taktelio_notifications.emailNotificationsEnabled,true);assert.equal(data.user.emailNotificationsEnabled,true);
 // Das Altfeld 'team' wird nicht mehr geschrieben.
 assert.equal('team' in writes[0].data.taktelio_profile,false);
 assert.equal(writes[0].data.taktelio_visibility.phone,'clubs');assert.equal(data.user.visibility.phone,'clubs');
 // Ältere Clients senden nur das Profil. Die gespeicherte Sichtbarkeit bleibt dann erhalten.
 writes.length=0;
 const legacy=await authApi(request('/api/auth/profile',{profile},'__Host-trainer-access=access'));
 assert.equal(legacy.status,200);assert.equal(writes[0].data.taktelio_visibility.phone,'coaches');
 }finally{globalThis.fetch=original}
});
test('public invitation preview needs a valid token and uses no existing account session',async()=>{
 const original=globalThis.fetch;let calls=0;
 try{
 globalThis.fetch=async(url,options)=>{calls++;assert.ok(url.endsWith('/rpc/public_invitation_preview'));assert.equal(options.headers.Authorization,undefined);assert.equal(JSON.parse(options.body).invite_token,'a'.repeat(72));return Response.json({club:'SC 27',inviter:'Benni'})};
 assert.equal((await invitationPreviewApi(request('/api/invitation',{token:'bad'}))).status,400);assert.equal(calls,0);
 const r=await invitationPreviewApi(request('/api/invitation',{token:'a'.repeat(72)},'__Host-trainer-access=unrelated'));
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{invitation:{club:'SC 27',inviter:'Benni'}});assert.equal(r.headers.get('cache-control'),'no-store');
 globalThis.fetch=async()=>Response.json(null);assert.equal((await invitationPreviewApi(request('/api/invitation',{token:'a'.repeat(72)}))).status,404);
 }finally{globalThis.fetch=original}
});
test('email notifications opt-out is stored per account and kept when omitted',async()=>{
 const original=globalThis.fetch;const writes=[];
 try{
  const stored={id:'user-a',email:'a@example.com',email_confirmed_at:'2026-01-01',user_metadata:{taktelio_notifications:{emailNotificationsEnabled:false}}};
  globalThis.fetch=async(url,options)=>{
   if(options.method==='GET')return Response.json(stored);
   const body=JSON.parse(options.body);writes.push(body);
   return Response.json({...stored,user_metadata:body.data});
  };
  assert.equal(publicUser(stored).emailNotificationsEnabled,false);
  assert.equal(readEmailNotifications({}),true);
  assert.equal(readEmailNotifications({taktelio_notifications:{emailNotificationsEnabled:false}}),false);
  assert.equal(readEmailNotifications({taktelio_notifications:{emailNotificationsEnabled:'false'}}),true);
  assert.throws(()=>validateEmailNotifications('false'),/E-Mail-Benachrichtigungen/);
  assert.throws(()=>validateEmailNotifications(null),/E-Mail-Benachrichtigungen/);
  assert.equal(validateEmailNotifications(false),false);
  // Ausschalten ueber die Profil-Route.
  const profile={firstName:'Benni',lastName:'Westphal'};
  const off=await authApi(request('/api/auth/profile',{profile,emailNotificationsEnabled:false},'__Host-trainer-access=access'));
  assert.equal(off.status,200);const offData=await off.json();
  assert.equal(writes[0].data.taktelio_notifications.emailNotificationsEnabled,false);
  assert.equal(offData.user.emailNotificationsEnabled,false);
  // Ohne Schalter in der Anfrage bleibt der gespeicherte Opt-out erhalten.
  writes.length=0;stored.user_metadata={taktelio_notifications:{emailNotificationsEnabled:false}};
  const kept=await authApi(request('/api/auth/profile',{profile},'__Host-trainer-access=access'));
  assert.equal(kept.status,200);assert.equal(writes[0].data.taktelio_notifications.emailNotificationsEnabled,false);
  // Ungueltiger Wert wird abgelehnt, nichts gespeichert.
  writes.length=0;
  const bad=await authApi(request('/api/auth/profile',{profile,emailNotificationsEnabled:'nein'},'__Host-trainer-access=access'));
  assert.equal(bad.status,400);assert.equal(writes.length,0);
 }finally{globalThis.fetch=original}
});
test('shouldNotify filters opted-out people from recipient lists',()=>{
 assert.equal(shouldNotify({emailNotificationsEnabled:true}),true);
 assert.equal(shouldNotify({emailNotificationsEnabled:false}),false);
 assert.equal(shouldNotify({email_notifications_enabled:false}),false);
 assert.equal(shouldNotify({email_notifications_enabled:null}),true);
 assert.equal(shouldNotify({profile:{emailNotificationsEnabled:false}}),false);
 assert.equal(shouldNotify({user_metadata:{taktelio_notifications:{emailNotificationsEnabled:false}}}),false);
 assert.equal(shouldNotify({}),true);
 assert.equal(shouldNotify(null),true);
 assert.deepEqual(notifyRecipients([{user_id:'a'},{user_id:'b',email_notifications_enabled:false},{user_id:'c',email_notifications_enabled:true}]).map(p=>p.user_id),['a','c']);
});
