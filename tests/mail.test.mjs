import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sendMail,renderMail,formatEventWhen,mailDedupKey} from '../worker/mail.mjs';

const eventId='44444444-4444-4444-8444-444444444444';
const env={
 RESEND_API_KEY:'re_test',
 AI_LIMIT_SECRET:'gate-secret',
 MAIL_FROM:'Taktelio <noreply@taktelio.app>',
 MAIL_REPLY_TO:'hilfe@taktelio.app',
 APP_URL:'https://www.taktelio.app',
};
const vars={
 eventId,title:'Abschlusstraining',teamName:'U13',
 startsAt:'2099-12-01T18:00:00.000Z',endsAt:'2099-12-01T19:30:00.000Z',
 location:'Sportplatz',recipientName:'Pia',
};

// Simuliert mail_log und Resend. Kein Netzwerk, keine echte Datenbank.
function stubMail({failFirst=false,claimCode=null}={}){
 const original=globalThis.fetch;
 const calls=[],log=new Map();
 let sent=0,fail=failFirst;
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),body=init.body?JSON.parse(init.body):null;
  calls.push({target,method:init.method||'GET',body,headers:init.headers||{}});
  if(target.includes('/rest/v1/rpc/mail_claim')){
   if(claimCode)return Response.json({code:claimCode});
   const key=body.p_dedup_key,existing=log.get(key);
   if(!existing){
    const row={id:'00000000-0000-4000-8000-'+String(log.size+1).padStart(12,'0'),status:'pending',attempts:1};
    log.set(key,row);
    return Response.json({code:'claimed',id:row.id,attempt:1});
   }
   if(existing.status==='sent')return Response.json({code:'sent'});
   if(existing.status==='pending')return Response.json({code:'pending'});
   existing.attempts++;existing.status='pending';
   return Response.json({code:'claimed',id:existing.id,attempt:existing.attempts});
  }
  if(target.includes('/rest/v1/rpc/mail_finish')){
   for(const row of log.values())if(row.id===body.p_id){row.status=body.p_ok?'sent':'failed';row.lastError=body.p_error||null;}
   return Response.json({code:'ok'});
  }
  if(target==='https://api.resend.com/emails'){
   if(fail){fail=false;return Response.json({message:'provider down'},{status:500});}
   sent++;
   return Response.json({id:'re-msg-'+sent});
  }
  throw Error('Unexpected request: '+target);
 };
 return {calls,log,get sentCount(){return sent},restore(){globalThis.fetch=original}};
}
async function withStub(options,run){
 const stub=stubMail(options);
 try{return await run(stub)}finally{stub.restore()}
}

test('formatEventWhen shows Berlin local time and duration',()=>{
 assert.equal(formatEventWhen('2099-12-01T18:00:00.000Z','2099-12-01T19:30:00.000Z'),'Di., 01.12.2099, 19:00–20:30 Uhr');
 assert.equal(formatEventWhen('2099-12-01T18:00:00.000Z'),'Di., 01.12.2099, 19:00 Uhr');
 assert.equal(formatEventWhen('2099-12-01T22:00:00.000Z','2099-12-02T00:30:00.000Z'),'Di., 01.12.2099, 23:00 Uhr bis Mi., 02.12.2099, 01:30 Uhr');
 assert.equal(formatEventWhen('morgen'),null);
});

test('mailDedupKey is stable per trigger and differs by recipient, template or version',()=>{
 const base=mailDedupKey({eventId,template:'event_created',recipient:'Pia@Example.de',version:''});
 assert.match(base,/^[a-f0-9]{64}$/);
 assert.equal(base,mailDedupKey({eventId,template:'event_created',recipient:' pia@example.de ',version:''}));
 assert.notEqual(base,mailDedupKey({eventId,template:'event_updated',recipient:'pia@example.de',version:''}));
 assert.notEqual(base,mailDedupKey({eventId,template:'event_created',recipient:'max@example.de',version:''}));
 assert.notEqual(base,mailDedupKey({eventId,template:'event_created',recipient:'pia@example.de',version:'2'}));
 assert.notEqual(base,mailDedupKey({eventId:'55555555-5555-4555-8555-555555555555',template:'event_created',recipient:'pia@example.de',version:''}));
});

test('all three event templates render the term details and response link',async()=>{
 const shared={greeting:'Hallo Pia,',title:'Abschlusstraining <U13> & Gäste',teamPhrase:'die Mannschaft U13',when:'Di., 01.12.2099, 19:00–20:30 Uhr',location:'Sportplatz "Nord"',responseUrl:'https://www.taktelio.app/app?event='+eventId};
 for(const [template,subject] of [['event_created','Neuer Termin: Abschlusstraining <U13> & Gäste'],['event_updated','Termin geändert: Abschlusstraining <U13> & Gäste'],['event_cancelled','Termin abgesagt: Abschlusstraining <U13> & Gäste']]){
  const mail=await renderMail(template,shared);
  assert.equal(mail.subject,subject);
  assert.ok(mail.html.includes('Abschlusstraining &lt;U13&gt; &amp; Gäste'));
  assert.ok(mail.html.includes('Di., 01.12.2099, 19:00–20:30 Uhr'));
  assert.ok(mail.html.includes('Sportplatz &quot;Nord&quot;'));
  assert.ok(mail.html.includes('href="https://www.taktelio.app/app?event='+eventId+'"'));
  assert.ok(!mail.html.includes('{{'));
  await assert.rejects(renderMail(template,{...shared,title:undefined}),/Variable fehlt/);
 }
 await assert.rejects(renderMail('../secret',shared),/Ungültige Vorlage/);
});

test('sendMail delivers once and renders all details for each template',async()=>withStub({},async stub=>{
 for(const template of ['event_created','event_updated','event_cancelled']){
  const result=await sendMail('pia@example.de',template,vars,{env});
  assert.deepEqual(result,{ok:true,sent:true,skipped:false,id:'re-msg-'+stub.sentCount});
 }
 assert.equal(stub.sentCount,3);
 const resend=stub.calls.filter(call=>call.target==='https://api.resend.com/emails');
 for(const call of resend){
  assert.equal(call.headers.Authorization,'Bearer re_test');
  assert.equal(call.headers['Idempotency-Key'].length,64);
  assert.equal(call.body.from,'Taktelio <noreply@taktelio.app>');
  assert.equal(call.body.reply_to,'hilfe@taktelio.app');
  assert.deepEqual(call.body.to,['pia@example.de']);
  assert.ok(call.body.html.includes('Abschlusstraining'));
  assert.ok(call.body.html.includes('Sportplatz'));
  assert.ok(call.body.html.includes('Di., 01.12.2099, 19:00–20:30 Uhr'));
  assert.ok(call.body.html.includes('https://www.taktelio.app/app?event='+eventId));
  assert.ok(call.body.html.includes('Hallo Pia,'));
 }
 assert.deepEqual(resend.map(call=>call.body.subject),[
  'Neuer Termin: Abschlusstraining','Termin geändert: Abschlusstraining','Termin abgesagt: Abschlusstraining',
 ]);
 const claims=stub.calls.filter(call=>call.target.includes('/rpc/mail_claim'));
 assert.ok(claims.every(call=>call.body.p_event===eventId&&call.body.p_gate_secret==='gate-secret'&&call.body.p_template));
}));

test('a second sendMail with the same trigger creates no second mail',async()=>withStub({},async stub=>{
 const first=await sendMail('pia@example.de','event_created',vars,{env});
 const second=await sendMail('pia@example.de','event_created',vars,{env});
 assert.equal(first.ok,true);assert.equal(first.sent,true);
 assert.deepEqual(second,{ok:true,sent:false,skipped:true,code:'sent'});
 assert.equal(stub.sentCount,1);
 assert.equal(stub.log.size,1);
 assert.equal(stub.calls.filter(call=>call.target==='https://api.resend.com/emails').length,1);
}));

test('dedup separates recipients and honors an explicit caller key',async()=>withStub({},async stub=>{
 const a=await sendMail('pia@example.de','event_created',vars,{env});
 const b=await sendMail('max@example.de','event_created',vars,{env});
 assert.equal(a.sent,true);assert.equal(b.sent,true);
 assert.equal(stub.sentCount,2);
 const key='event_created:user-pia:abcdef0123456789';
 const saved={RESEND_API_KEY:process.env.RESEND_API_KEY,AI_LIMIT_SECRET:process.env.AI_LIMIT_SECRET};
 process.env.RESEND_API_KEY=env.RESEND_API_KEY;process.env.AI_LIMIT_SECRET=env.AI_LIMIT_SECRET;
 try{
  const firstExplicit=await sendMail('pia@example.de','event_created',vars,key);
  const again=await sendMail('pia@example.de','event_created',vars,{env,dedupKey:key});
  assert.equal(firstExplicit.sent,true);
  assert.equal(again.skipped,true);
  assert.equal(again.code,'sent');
  assert.equal(stub.sentCount,3);
 }finally{
  for(const [name,value] of Object.entries(saved)){if(value===undefined)delete process.env[name];else process.env[name]=value}
 }
}));

test('caller shape without recipient name or location falls back cleanly and uses the given app origin',async()=>withStub({},async stub=>{
 const callVars={eventId,title:'Training',teamName:'Mannschaft',startsAt:'2099-12-01T18:00:00.000Z',endsAt:null,meetAt:null,location:'',url:'https://www.taktelio.app/',previous:null};
 const result=await sendMail('pia@example.de','event_created',callVars,{env,dedupKey:'event_created:user-1:abcdef'});
 assert.equal(result.sent,true);
 const html=stub.calls.find(call=>call.target==='https://api.resend.com/emails').body.html;
 assert.ok(html.includes('Hallo,'));
 assert.ok(html.includes('für deine Mannschaft'));
 assert.ok(html.includes('Ort wird noch bekannt gegeben'));
 assert.ok(html.includes('Di., 01.12.2099, 19:00 Uhr'));
 assert.ok(html.includes('https://www.taktelio.app/app?event='+eventId));
}));

test('a failed delivery is logged and retried on the next call with the same key',async()=>withStub({failFirst:true},async stub=>{
 const failed=await sendMail('pia@example.de','event_cancelled',vars,{env});
 assert.deepEqual(failed,{ok:false,sent:false,skipped:false,code:'send_failed'});
 assert.equal(stub.sentCount,0);
 const [row]=[...stub.log.values()];
 assert.equal(row.status,'failed');
 assert.match(row.lastError,/500/);
 const retry=await sendMail('pia@example.de','event_cancelled',vars,{env});
 assert.equal(retry.ok,true);assert.equal(retry.sent,true);
 assert.equal(stub.sentCount,1);
 assert.equal(stub.log.size,1);
 assert.equal([...stub.log.values()][0].status,'sent');
 assert.equal(stub.calls.filter(call=>call.target==='https://api.resend.com/emails').length,2);
}));

test('missing API key or invalid input sends nothing and never throws',async()=>withStub({},async stub=>{
 const unconfigured=await sendMail('pia@example.de','event_created',vars,{env:{...env,RESEND_API_KEY:''}});
 assert.equal(unconfigured.code,'not_configured');
 assert.equal((await sendMail('kein-empfänger','event_created',vars,{env})).code,'invalid_recipient');
 assert.equal((await sendMail('pia@example.de','event_created',{...vars,title:''},{env})).code,'failed');
 assert.equal(stub.calls.length,0);
}));

test('a claim conflict or unreachable mail log sends nothing and returns instead of throwing',async()=>{
 await withStub({claimCode:'sent'},async stub=>{
  const duplicate=await sendMail('pia@example.de','event_created',vars,{env});
  assert.equal(duplicate.skipped,true);
  assert.equal(stub.sentCount,0);
 });
 const original=globalThis.fetch;
 globalThis.fetch=async()=>{throw Error('network down')};
 try{
  const result=await sendMail('pia@example.de','event_created',vars,{env});
  assert.equal(result.ok,false);
  assert.equal(result.code,'failed');
 }finally{globalThis.fetch=original}
});
