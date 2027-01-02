import {test} from 'node:test';
import assert from 'node:assert/strict';
import {api} from '../worker/api.mjs';
import {supabaseConfig} from '../worker/config.mjs';
import {SOCIAL_MOODS,SOCIAL_LOGO_MAX_BYTES,SOCIAL_CUTOUT_MAX_BYTES,opponentKey,socialImageUrl} from '../shared/social.mjs';
import {DEFAULT_TIME_ZONE,zonedParts,zonedTimeToUtc} from '../shared/events.mjs';
import {downloadBytes} from '../worker/fal.mjs';

const ws='11111111-1111-4111-8111-111111111111';
const teamA='22222222-2222-4222-8222-222222222222';
const teamB='33333333-3333-4333-8333-333333333333';
const foreignTeam='99999999-9999-4999-8999-999999999999';
const eventA1='eeeeeeee-0000-4000-8000-000000000001';
const eventA2='eeeeeeee-0000-4000-8000-000000000002';
const eventB='eeeeeeee-0000-4000-8000-000000000003';
const eventTraining='eeeeeeee-0000-4000-8000-000000000004';
const eventCancelled='eeeeeeee-0000-4000-8000-000000000005';
const eventPast='eeeeeeee-0000-4000-8000-000000000006';
const eventFar='eeeeeeee-0000-4000-8000-000000000007';
const uA='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORIGIN='https://example.com';
const env={FAL_KEY:'test-key',SUPABASE_SERVICE_ROLE_KEY:'service-key'};
const IMAGE_URL='https://fal.example/background.jpg';
const IMAGE_BYTES=new Uint8Array([0xff,0xd8,0xff,0xd9]);
const CUTOUT_URL='https://fal.example/cutout.png';
const PNG_BYTES=new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0,0,0,0]);
const WEBP_BYTES=new Uint8Array([0x52,0x49,0x46,0x46,0x08,0,0,0,0x57,0x45,0x42,0x50,0,0,0,0]);
const JPG_BYTES=new Uint8Array([0xff,0xd8,0xff,0xe0,0,0,0,0]);

const GATE='Dieser Bereich ist Trainern vorbehalten.';
const INVALID='Ungültige Anfrage.';
const TEAM_FORBIDDEN='Keine Berechtigung für diese Mannschaft.';
const IMAGE_FORBIDDEN='Keine Berechtigung für dieses Bild.';
const IMAGE_ACCESS_MISSING='Der Bildzugang ist noch nicht eingerichtet.';
const BACKGROUND_FAILED='Der Hintergrund konnte nicht erzeugt werden. Bitte später erneut versuchen.';
const CUTOUT_FAILED='Das Bild konnte nicht freigestellt werden.';
const IMAGE_TYPE='Bitte ein PNG- oder WebP-Bild senden.';
const TOO_LARGE='Anfrage zu groß.';
const SAVE_IMAGES_MISSING='Das Speichern von Bildern ist nicht eingerichtet.';
const EVENT_NOT_FOUND='Termin nicht gefunden.';

const DAY=86400000;
const isoIn=days=>new Date(Date.now()+days*DAY).toISOString();
const eventRow=(over={})=>({
 id:eventA1,workspace_id:ws,team_id:teamA,kind:'match',title:'Spiel',
 starts_at:isoIn(3),location:'Sportplatz',cancelled_at:null,
 opponent:'SV Gegner',is_home:true,competition:'Kreisliga A',...over,
});

const req=(path,body,{method='GET',from=ORIGIN,cookie='__Host-trainer-access=token'}={})=>{
 const headers={'x-workspace-id':ws};
 if(from)headers.origin=from;
 if(cookie)headers.cookie=cookie;
 if(method!=='GET')headers['Content-Type']='application/json';
 return new Request(ORIGIN+path,{
  method,
  headers,
  ...(method!=='GET'&&body!==undefined?{body:typeof body==='string'?body:JSON.stringify(body)}:{}),
 });
};
const logoForm=(bytes,{type='image/png',filename='logo.png',opponent,cutout}={})=>{
 const form=new FormData();
 form.append('image',new Blob([bytes],{type}),filename);
 if(opponent!==undefined)form.append('opponent',opponent);
 if(cutout!==undefined)form.append('cutout',String(cutout));
 return form;
};
const multipartReq=(path,form,{method='POST',from=ORIGIN,cookie='__Host-trainer-access=token'}={})=>{
 const headers={'x-workspace-id':ws};
 if(from)headers.origin=from;
 if(cookie)headers.cookie=cookie;
 return new Request(ORIGIN+path,{method,headers,body:form});
};

function stub({
 role='trainer',
 coached=[teamA],
 teamRole='coach',
 teams=[{id:teamA,name:'C-Jugend'},{id:teamB,name:'D-Jugend'}],
 workspaces=[{id:ws,name:'TV Test'}],
 logos=[],
 backgrounds=[],
 events=[],
 falStatus=200,
 imageStatus=200,
}={}){
 const calls=[];
 const state={backgrounds:backgrounds.map(row=>({...row})),events:[...events],logos:[...logos]};
 let falCount=0;
 globalThis.fetch=async(url,init={})=>{
  const target=String(url),method=(init.method||'GET').toUpperCase();
  const headers=init.headers||{},rawBody=init.body;
  let body=rawBody??null;
  if(typeof rawBody==='string'){try{body=JSON.parse(rawBody)}catch{}}
  calls.push({url:target,method,headers,body,rawBody});
  if(target.includes('/auth/v1/user'))return Response.json({id:uA,email:'a@example.com',email_confirmed_at:'2026-01-01'});
  if(target.includes('fal.run/')){
   falCount++;
   if(falStatus!==200)return Response.json({detail:'kaputt'},{status:falStatus});
   if(target.includes('/fal-ai/birefnet/v2'))return Response.json({image:{url:CUTOUT_URL}});
   return Response.json({images:[{url:IMAGE_URL}]});
  }
  if(target===CUTOUT_URL){
   return new Response(PNG_BYTES,{status:200,headers:{'Content-Type':'image/png'}});
  }
  if(target===IMAGE_URL||target.startsWith('https://fal.example/')){
   if(imageStatus!==200)return new Response('kaputt',{status:imageStatus});
   return new Response(IMAGE_BYTES,{status:200,headers:{'Content-Type':'image/jpeg'}});
  }
  if(target.includes('/storage/v1/object/list/social')){
   return Response.json([]);
  }
  if(target.includes('/storage/v1/object/social/')){
   return Response.json({Key:target.split('/storage/v1/object/')[1]});
  }
  if(target.includes('/rest/v1/')){
   const parsed=new URL(target);
   const path=parsed.pathname.split('/rest/v1/')[1];
   const params=parsed.searchParams;
   const eq=key=>{
    const value=params.get(key);
    return value&&value.startsWith('eq.')?value.slice(3):null;
   };
   if(path==='memberships')return Response.json([{role}]);
   if(path==='rpc/club_members'||path==='rpc/club_member_teams')return Response.json([]);
   if(path==='club_invitations')return Response.json([]);
   if(path==='team_members')return Response.json(coached.map(id=>({team_id:id,role:teamRole})));
   if(path==='team_permissions')return Response.json([]);
   if(path==='teams'){
    const visible=role==='owner'||role==='admin'?teams:teams.filter(team=>coached.includes(team.id));
    return Response.json(visible);
   }
   if(path==='workspaces')return Response.json(workspaces);
   if(path==='social_logos'){
    if(method==='GET'){
     let rows=[...state.logos];
     for(const key of ['workspace_id','kind']){
      const value=eq(key);
      if(value)rows=rows.filter(row=>row[key]===value);
     }
     if(params.has('opponent_key')){
      const raw=params.get('opponent_key')||'';
      const value=raw.startsWith('eq.')?raw.slice(3):null;
      if(value!==null)rows=rows.filter(row=>row.opponent_key===value);
     }
     return Response.json(rows);
    }
    if(method==='POST'){
     const row={created_at:'2027-01-02T10:00:00.000Z',...body};
     state.logos.push(row);
     return Response.json([row]);
    }
    if(method==='PATCH'){
     const index=state.logos.findIndex(row=>row.id===eq('id'));
     if(index<0)return Response.json([]);
     state.logos[index]={...state.logos[index],...body};
     return Response.json([state.logos[index]]);
    }
    if(method==='DELETE'){
     const id=eq('id');
     state.logos=state.logos.filter(row=>row.id!==id);
     return new Response(null,{status:204});
    }
   }
   if(path==='social_backgrounds'){
    if(method==='GET'){
     return Response.json(state.backgrounds.filter(row=>
      (!eq('workspace_id')||row.workspace_id===eq('workspace_id'))
      &&(!eq('team_id')||row.team_id===eq('team_id'))
      &&(!eq('mood')||row.mood===eq('mood'))
     ));
    }
    if(method==='POST'){
     const index=state.backgrounds.findIndex(row=>row.team_id===body.team_id&&row.mood===body.mood);
     if(index>=0){
      state.backgrounds[index]={...state.backgrounds[index],...body};
      return Response.json([state.backgrounds[index]]);
     }
     const row={id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',created_at:'2027-01-02T10:00:00.000Z',...body};
     state.backgrounds.push(row);
     return Response.json([row]);
    }
   }
   if(path==='events'){
    let rows=[...state.events];
    for(const key of ['workspace_id','id','kind']){
     const value=eq(key);
     if(value)rows=rows.filter(row=>row[key]===value);
    }
    if(params.get('cancelled_at')==='is.null')rows=rows.filter(row=>row.cancelled_at==null);
    const teamFilter=params.get('team_id');
    if(teamFilter?.startsWith('in.(')){
     const ids=teamFilter.slice(4,-1).split(',');
     rows=rows.filter(row=>ids.includes(row.team_id));
    }
    for(const value of params.getAll('starts_at')){
     if(value.startsWith('gte.')){
      const time=Date.parse(value.slice(4));
      rows=rows.filter(row=>Date.parse(row.starts_at)>=time);
     }else if(value.startsWith('lte.')){
      const time=Date.parse(value.slice(4));
      rows=rows.filter(row=>Date.parse(row.starts_at)<=time);
     }
    }
    if(params.get('order')==='starts_at.asc')rows.sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
    const limit=Number(params.get('limit'));
    if(Number.isFinite(limit)&&limit>0)rows=rows.slice(0,limit);
    return Response.json(rows);
   }
   throw Error('Unexpected table: '+path);
  }
  throw Error('Unexpected request: '+method+' '+target);
 };
 return {calls,state,falCount:()=>falCount};
}
async function withStub(options,run){
 const original=globalThis.fetch;
 const controller=stub(options);
 try{return await run(controller)}finally{globalThis.fetch=original}
}
const tableCalls=(calls,table)=>calls.filter(call=>call.url.includes('/rest/v1/'+table));
const writes=(calls,table)=>tableCalls(calls,table).filter(call=>call.method!=='GET');
const restCalls=calls=>calls.filter(call=>call.url.includes('/rest/v1/'));
const falCalls=calls=>calls.filter(call=>call.url.includes('fal.run/'));
const storageCalls=calls=>calls.filter(call=>call.url.includes('/storage/v1/object/social/'));
const moodDef=id=>SOCIAL_MOODS.find(mood=>mood.id===id);

function berlinMidnight(){
 const now=Date.now();
 const parts=zonedParts(now,DEFAULT_TIME_ZONE);
 return new Date(zonedTimeToUtc({year:parts.year,month:parts.month,day:parts.day,hour:0,minute:0,second:0},DEFAULT_TIME_ZONE)).toISOString();
}

test('Sitzung, Methode, Pfad und Origin werden vor jedem Datenbankzugriff geprueft',async()=>{
 await withStub({},async ({calls})=>{
  const anonymous=await api(req('/api/social',undefined,{cookie:''}),env);
  assert.equal(anonymous.status,401);
  assert.equal((await anonymous.json()).error,'Bitte anmelden.');
  const method=await api(req('/api/social',undefined,{method:'PUT'}),env);
  assert.equal(method.status,405);
  assert.equal((await method.json()).error,'Methode nicht erlaubt.');
  assert.equal(method.headers.get('cache-control'),'no-store');
  const missing=await api(req('/api/social/logo'),env);
  assert.equal(missing.status,404);
  assert.equal((await missing.json()).error,'Nicht gefunden.');
  const foreign=await api(req('/api/social?action=background',{teamId:teamA,mood:'flutlicht'},{method:'POST',from:null}),env);
  assert.equal(foreign.status,403);
  assert.equal((await foreign.json()).error,'Anfrage nicht erlaubt.');
  assert.equal(restCalls(calls).length,0);
 });
});

test('GET /api/social liefert fuer Trainer nur eigene Spiel-Termine, sortiert und mit Stimmungen',async()=>{
 const events=[
  eventRow({id:eventFar,starts_at:isoIn(400),opponent:'Fern'}),
  eventRow({id:eventA2,starts_at:isoIn(10),opponent:'Gegner B'}),
  eventRow({id:eventA1,starts_at:isoIn(3),opponent:'Gegner A'}),
  eventRow({id:eventB,team_id:teamB,starts_at:isoIn(2),opponent:'Fremd'}),
  eventRow({id:eventTraining,kind:'training',starts_at:isoIn(1),title:'Training'}),
  eventRow({id:eventCancelled,starts_at:isoIn(4),cancelled_at:'2027-01-01T00:00:00.000Z'}),
  eventRow({id:eventPast,starts_at:isoIn(-1),opponent:'Vorbei'}),
 ];
 await withStub({role:'trainer',coached:[teamA],events},async ({calls})=>{
  const response=await api(req('/api/social'),env);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const data=await response.json();
  assert.deepEqual(data.club,{id:ws,name:'TV Test',logo:null});
  assert.deepEqual(data.moods,SOCIAL_MOODS.map(({id,label})=>({id,label})));
  assert.equal(data.moods.length,3);
  assert.ok(data.moods.every(mood=>Object.keys(mood).sort().join(',')==='id,label'));
  assert.deepEqual(data.matches.map(match=>match.id),[eventA1,eventA2]);
  assert.deepEqual(data.matches.map(match=>match.teamName),['C-Jugend','C-Jugend']);
  assert.deepEqual(Object.keys(data.matches[0]).sort(),[
   'id','teamId','teamName','opponent','isHome','competition','startsAt','location','opponentLogo','backgrounds',
  ].sort());
  assert.equal(data.matches[0].teamId,teamA);
  assert.equal(data.matches[0].opponent,'Gegner A');
  assert.equal(data.matches[0].isHome,true);
  assert.equal(data.matches[0].competition,'Kreisliga A');
  assert.equal(data.matches[0].location,'Sportplatz');
  assert.equal(data.matches[0].startsAt,events.find(event=>event.id===eventA1).starts_at);
  assert.equal(data.matches[0].opponentLogo,null);
  assert.deepEqual(data.matches[0].backgrounds,{flutlicht:null,spieltag:null,grafik:null});
  const eventsCall=tableCalls(calls,'events').find(call=>call.method==='GET');
  assert.ok(eventsCall.url.includes('workspace_id=eq.'+ws));
  assert.ok(eventsCall.url.includes('kind=eq.match'));
  assert.ok(eventsCall.url.includes('cancelled_at=is.null'));
  assert.ok(eventsCall.url.includes('team_id=in.('+teamA+')'));
  assert.ok(eventsCall.url.includes('starts_at=gte.'+encodeURIComponent(berlinMidnight())));
  assert.ok(eventsCall.url.includes('starts_at=lte.'));
  assert.ok(eventsCall.url.includes('order=starts_at.asc'));
  assert.ok(eventsCall.url.includes('limit=100'));
 });
});

test('GET /api/social liefert Vereinslogo, Gegnerlogo und Hintergruende mit Cache-Buster',async()=>{
 const clubPath=ws+'/logo/club.webp';
 const opponentPath=ws+'/logo/gegner.webp';
 const backgroundPath=ws+'/background/'+teamA+'-flutlicht.jpg';
 const events=[eventRow({id:eventA1,starts_at:isoIn(3),opponent:'SV Gegner'})];
 await withStub({
  role:'trainer',coached:[teamA],events,
  logos:[
   {workspace_id:ws,kind:'club',opponent_key:'',storage_path:clubPath,updated_at:'2027-01-01T10:00:00.000Z'},
   {workspace_id:ws,kind:'opponent',opponent_key:opponentKey('SV Gegner'),storage_path:opponentPath,updated_at:'2027-01-01T11:00:00.000Z'},
  ],
  backgrounds:[
   {workspace_id:ws,team_id:teamA,mood:'flutlicht',storage_path:backgroundPath,updated_at:'2027-01-01T12:00:00.000Z'},
  ],
 },async ()=>{
  const response=await api(req('/api/social'),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.club.logo,socialImageUrl(supabaseConfig().url,clubPath,Date.parse('2027-01-01T10:00:00.000Z')));
  assert.equal(data.matches[0].opponentLogo,socialImageUrl(supabaseConfig().url,opponentPath,Date.parse('2027-01-01T11:00:00.000Z')));
  assert.deepEqual(data.matches[0].backgrounds,{
   flutlicht:socialImageUrl(supabaseConfig().url,backgroundPath,Date.parse('2027-01-01T12:00:00.000Z')),
   spieltag:null,
   grafik:null,
  });
 });
});

test('GET /api/social liefert Trainern ohne Mannschaft eine leere Liste',async()=>{
 const events=[eventRow({id:eventA1,starts_at:isoIn(3)})];
 await withStub({role:'trainer',coached:[],events},async ({calls})=>{
  const response=await api(req('/api/social'),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.matches,[]);
  assert.equal(data.moods.length,3);
  assert.equal(tableCalls(calls,'events').length,0);
 });
});

test('GET /api/social zeigt Admins Termine aller Teams',async()=>{
 const events=[
  eventRow({id:eventA1,team_id:teamA,starts_at:isoIn(3),opponent:'Gegner A'}),
  eventRow({id:eventB,team_id:teamB,starts_at:isoIn(2),opponent:'Gegner B'}),
 ];
 await withStub({role:'admin',coached:[],events},async ({calls})=>{
  const response=await api(req('/api/social'),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.matches.map(match=>match.id),[eventB,eventA1]);
  assert.deepEqual(data.matches.map(match=>match.teamName),['D-Jugend','C-Jugend']);
  const eventsCall=tableCalls(calls,'events').find(call=>call.method==='GET');
  assert.ok(eventsCall.url.includes(teamA));
  assert.ok(eventsCall.url.includes(teamB));
 });
});

test('GET /api/social nimmt einen sichtbaren Termin per eventId auf und lehnt fremde mit 404 ab',async()=>{
 const events=[
  eventRow({id:eventA1,starts_at:isoIn(3),opponent:'Gegner A'}),
  eventRow({id:eventPast,starts_at:isoIn(-1),opponent:'Vorbei'}),
 ];
 await withStub({role:'trainer',coached:[teamA],events},async ()=>{
  const response=await api(req('/api/social?eventId='+eventPast),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(data.matches.map(match=>match.id),[eventPast,eventA1]);
 });
 await withStub({role:'trainer',coached:[teamA],events:[eventRow({id:eventB,team_id:teamB,starts_at:isoIn(2)})]},async ({calls})=>{
  const response=await api(req('/api/social?eventId='+eventB),env);
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,EVENT_NOT_FOUND);
  const bad=await api(req('/api/social?eventId=nope'),env);
  assert.equal(bad.status,400);
  assert.equal((await bad.json()).error,INVALID);
  assert.equal(falCalls(calls).length,0);
 });
});

test('POST /api/social?action=background erzeugt, speichert und liefert Hintergrund ohne Doppelkosten',async()=>{
 await withStub({role:'trainer',coached:[teamA],events:[]},async ({calls,falCount})=>{
  const before=Date.now();
  const path=ws+'/background/'+teamA+'-flutlicht.jpg';
  const first=await api(req('/api/social?action=background',{teamId:teamA,mood:'flutlicht'},{method:'POST'}),env);
  assert.equal(first.status,200);
  assert.equal(first.headers.get('cache-control'),'no-store');
  const firstData=await first.json();
  assert.equal(falCount(),1);
  const fal=falCalls(calls)[0];
  assert.equal(fal.method,'POST');
  assert.equal(fal.url,'https://fal.run/blackforestlabs/flux-3/klein/text-to-image');
  assert.equal(fal.headers.Authorization,'Key test-key');
  assert.deepEqual(fal.body,{
   prompt:moodDef('flutlicht').prompt,
   image_size:{width:1080,height:1920},
   num_images:1,
   output_format:'jpeg',
   enable_prompt_expansion:false,
  });
  const upload=storageCalls(calls)[0];
  assert.equal(upload.url,supabaseConfig().url+'/storage/v1/object/social/'+path);
  assert.equal(upload.method,'POST');
  assert.equal(upload.headers['x-upsert'],'true');
  assert.equal(upload.headers['Content-Type'],'image/jpeg');
  assert.equal(upload.headers.apikey,'service-key');
  assert.equal(upload.headers.Authorization,'Bearer service-key');
  assert.equal(upload.body.byteLength,IMAGE_BYTES.length);
  const upserts=writes(calls,'social_backgrounds');
  assert.equal(upserts.length,1);
  const upsert=upserts[0];
  assert.equal(upsert.method,'POST');
  assert.ok(upsert.url.includes('/rest/v1/social_backgrounds?on_conflict=team_id,mood'));
  assert.equal(upsert.headers.apikey,'service-key');
  assert.equal(upsert.headers.Authorization,'Bearer service-key');
  assert.ok(String(upsert.headers.Prefer).includes('resolution=merge-duplicates'));
  assert.equal(upsert.body.workspace_id,ws);
  assert.equal(upsert.body.team_id,teamA);
  assert.equal(upsert.body.mood,'flutlicht');
  assert.equal(upsert.body.prompt,moodDef('flutlicht').prompt);
  assert.equal(upsert.body.storage_path,path);
  assert.equal(upsert.body.created_by,uA);
  assert.ok(Date.parse(upsert.body.updated_at)>=before-1000);
  assert.equal(firstData.background.mood,'flutlicht');
  assert.equal(firstData.background.updatedAt,upsert.body.updated_at);
  assert.equal(firstData.background.url,socialImageUrl(supabaseConfig().url,path,Date.parse(upsert.body.updated_at)));
  assert.ok(firstData.background.url.includes('?v='));

  const second=await api(req('/api/social?action=background',{teamId:teamA,mood:'flutlicht'},{method:'POST'}),{SUPABASE_SERVICE_ROLE_KEY:'service-key'});
  assert.equal(second.status,200);
  const secondData=await second.json();
  assert.equal(falCount(),1);
  assert.equal(storageCalls(calls).length,1);
  assert.equal(writes(calls,'social_backgrounds').length,1);
  assert.equal(secondData.background.updatedAt,firstData.background.updatedAt);
  assert.equal(secondData.background.url,firstData.background.url);

  await new Promise(resolve=>setTimeout(resolve,5));
  const third=await api(req('/api/social?action=background',{teamId:teamA,mood:'flutlicht',fresh:true},{method:'POST'}),env);
  assert.equal(third.status,200);
  const thirdData=await third.json();
  assert.equal(falCount(),2);
  assert.equal(storageCalls(calls).length,2);
  assert.equal(storageCalls(calls)[1].url,storageCalls(calls)[0].url);
  assert.equal(writes(calls,'social_backgrounds').length,2);
  assert.equal(writes(calls,'social_backgrounds')[1].body.storage_path,path);
  assert.equal('created_by' in writes(calls,'social_backgrounds')[1].body,false);
  assert.ok(Date.parse(thirdData.background.updatedAt)>Date.parse(firstData.background.updatedAt));
  assert.equal(thirdData.background.url,socialImageUrl(supabaseConfig().url,path,Date.parse(thirdData.background.updatedAt)));
  assert.notEqual(thirdData.background.url,firstData.background.url);
 });
});

test('POST /api/social?action=background validiert Eingaben und prueft das Mannschaftsrecht',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async ({calls,falCount})=>{
  for(const [body,message] of [
   [{teamId:teamA,mood:'unbekannt'},INVALID],
   [{teamId:'nope',mood:'flutlicht'},INVALID],
   [{teamId:teamA,mood:'flutlicht',fresh:'ja'},INVALID],
  ]){
   const response=await api(req('/api/social?action=background',body,{method:'POST'}),env);
   assert.equal(response.status,400,message);
   assert.equal((await response.json()).error,message);
  }
  const broken=await api(req('/api/social?action=background','{kaputt',{method:'POST'}),env);
  assert.equal(broken.status,400);
  assert.equal((await broken.json()).error,INVALID);
  const missingAction=await api(req('/api/social',{}, {method:'POST'}),env);
  assert.equal(missingAction.status,400);
  assert.equal((await missingAction.json()).error,INVALID);
  const forbidden=await api(req('/api/social?action=background',{teamId:teamB,mood:'flutlicht'},{method:'POST'}),env);
  assert.equal(forbidden.status,403);
  assert.equal((await forbidden.json()).error,TEAM_FORBIDDEN);
  assert.equal(falCount(),0);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_backgrounds').length,0);
 });
 await withStub({role:'player',coached:[]},async ({calls,falCount})=>{
  const response=await api(req('/api/social?action=background',{teamId:teamA,mood:'flutlicht'},{method:'POST'}),env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,GATE);
  assert.equal(falCount(),0);
  assert.equal(restCalls(calls).filter(call=>call.url.includes('/rest/v1/events')).length,0);
 });
 await withStub({role:'admin',coached:[]},async ({calls,falCount})=>{
  const response=await api(req('/api/social?action=background',{teamId:foreignTeam,mood:'flutlicht'},{method:'POST'}),env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,TEAM_FORBIDDEN);
  assert.equal(falCount(),0);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_backgrounds').length,0);
 });
});

test('POST /api/social?action=background meldet fehlende Schluessel und fal-Fehler wortgetreu',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async ({calls,falCount})=>{
  const noFal=await api(req('/api/social?action=background',{teamId:teamA,mood:'flutlicht'},{method:'POST'}),{SUPABASE_SERVICE_ROLE_KEY:'service-key'});
  assert.equal(noFal.status,503);
  assert.equal((await noFal.json()).error,IMAGE_ACCESS_MISSING);
  assert.equal(falCount(),0);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_backgrounds').length,0);
  const noService=await api(req('/api/social?action=background',{teamId:teamA,mood:'flutlicht'},{method:'POST'}),{FAL_KEY:'test-key'});
  assert.equal(noService.status,503);
  assert.equal((await noService.json()).error,SAVE_IMAGES_MISSING);
  assert.equal(falCount(),0);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_backgrounds').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],falStatus:500},async ({calls,falCount})=>{
  const response=await api(req('/api/social?action=background',{teamId:teamA,mood:'flutlicht'},{method:'POST'}),env);
  assert.equal(response.status,502);
  assert.equal((await response.json()).error,BACKGROUND_FAILED);
  assert.equal(falCount(),1);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_backgrounds').length,0);
 });
 await withStub({role:'trainer',coached:[teamA],imageStatus:500},async ({calls,falCount})=>{
  const response=await api(req('/api/social?action=background',{teamId:teamA,mood:'flutlicht'},{method:'POST'}),env);
  assert.equal(response.status,502);
  assert.equal((await response.json()).error,BACKGROUND_FAILED);
  assert.equal(falCount(),1);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_backgrounds').length,0);
 });
});

test('GET /api/social ist Spielern verwehrt',async()=>{
 await withStub({role:'player',coached:[]},async ({calls})=>{
  const response=await api(req('/api/social'),env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,GATE);
  assert.equal(tableCalls(calls,'events').length,0);
  assert.equal(tableCalls(calls,'social_logos').length,0);
 });
});

test('GET /api/social verwehrt Vereins-Spieler mit Teamrolle coach',async()=>{
 await withStub({role:'player',coached:[teamA],teamRole:'coach'},async ({calls})=>{
  const response=await api(req('/api/social'),env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,GATE);
  assert.equal(tableCalls(calls,'events').length,0);
  assert.equal(tableCalls(calls,'social_logos').length,0);
 });
});

test('POST /api/social?action=opponent-logo verwehrt Vereins-Spieler mit Teamrolle coach',async()=>{
 await withStub({role:'player',coached:[teamA],teamRole:'coach'},async ({calls,falCount})=>{
  const response=await api(multipartReq('/api/social?action=opponent-logo',logoForm(PNG_BYTES,{opponent:'SV Gegner'})),env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,GATE);
  assert.equal(falCount(),0);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_logos').length,0);
 });
});

test('downloadBytes weist Dateien ueber 3 MB ab',async()=>{
 const original=globalThis.fetch;
 const limit=3145728;
 let size=0;
 try{
  globalThis.fetch=async()=>new Response(new Uint8Array(size),{status:200,headers:{'Content-Type':'image/png'}});
  size=limit+1;
  await assert.rejects(()=>downloadBytes('https://fal.example/gross.png'),/download too large/);
  size=limit;
  const ok=await downloadBytes('https://fal.example/genau.png');
  assert.equal(ok.bytes.byteLength,limit);
  assert.equal(ok.contentType,'image/png');
 }finally{globalThis.fetch=original}
});

test('POST /api/social?action=opponent-logo speichert PNG und ersetzt per PATCH mit neuer Version',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async ({calls,state})=>{
  const before=Date.now();
  const first=await api(multipartReq('/api/social?action=opponent-logo',logoForm(PNG_BYTES,{opponent:'  SV  Gegner  '})),env);
  assert.equal(first.status,200);
  assert.equal(first.headers.get('cache-control'),'no-store');
  const data=await first.json();
  assert.equal(data.opponent,'SV  Gegner');
  assert.equal(data.opponentKey,'sv gegner');
  assert.equal(data.opponentKey,opponentKey('SV Gegner'));
  assert.equal(state.logos.length,1);
  const row=state.logos[0];
  assert.match(row.id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(row.workspace_id,ws);
  assert.equal(row.kind,'opponent');
  assert.equal(row.opponent_key,'sv gegner');
  assert.equal(row.opponent_name,'SV  Gegner');
  assert.equal(row.storage_path,ws+'/logo/'+row.id+'.png');
  assert.equal(row.created_by,uA);
  assert.ok(Date.parse(row.updated_at)>=before-1000);
  assert.equal(data.logo,socialImageUrl(supabaseConfig().url,row.storage_path,Date.parse(row.updated_at)));
  assert.ok(data.logo.includes('?v='));
  const select=tableCalls(calls,'social_logos').find(call=>call.method==='GET');
  assert.ok(select.url.includes('workspace_id=eq.'+ws));
  assert.ok(select.url.includes('kind=eq.opponent'));
  assert.ok(select.url.includes('opponent_key=eq.sv%20gegner'));
  const created=writes(calls,'social_logos');
  assert.equal(created.length,1);
  assert.equal(created[0].method,'POST');
  assert.ok(!created[0].url.includes('on_conflict'));
  assert.equal(created[0].headers.apikey,'service-key');
  assert.equal(created[0].headers.Authorization,'Bearer service-key');
  assert.equal(created[0].body.id,row.id);
  assert.equal(created[0].body.workspace_id,ws);
  assert.equal(created[0].body.kind,'opponent');
  assert.equal(created[0].body.opponent_key,'sv gegner');
  assert.equal(created[0].body.opponent_name,'SV  Gegner');
  assert.equal(created[0].body.storage_path,row.storage_path);
  assert.equal(created[0].body.created_by,uA);
  const upload=storageCalls(calls).find(call=>call.method==='POST');
  assert.equal(upload.url,supabaseConfig().url+'/storage/v1/object/social/'+row.storage_path);
  assert.equal(upload.headers['Content-Type'],'image/png');
  assert.equal(upload.headers['x-upsert'],'true');
  assert.equal(upload.headers.apikey,'service-key');
  assert.equal(upload.headers.Authorization,'Bearer service-key');
  assert.equal(upload.body.byteLength,PNG_BYTES.length);

  await new Promise(resolve=>setTimeout(resolve,5));
  const second=await api(multipartReq('/api/social?action=opponent-logo',logoForm(PNG_BYTES,{opponent:'SV Gegner'})),env);
  assert.equal(second.status,200);
  const secondData=await second.json();
  assert.equal(state.logos.length,1);
  const updated=state.logos[0];
  assert.equal(updated.id,row.id);
  assert.equal(updated.storage_path,row.storage_path);
  assert.ok(Date.parse(updated.updated_at)>Date.parse(row.updated_at));
  assert.equal(secondData.logo,socialImageUrl(supabaseConfig().url,updated.storage_path,Date.parse(updated.updated_at)));
  assert.notEqual(secondData.logo,data.logo);
  const patch=writes(calls,'social_logos').find(call=>call.method==='PATCH');
  assert.ok(patch.url.includes('social_logos?id=eq.'+row.id));
  assert.equal(patch.headers.apikey,'service-key');
  assert.equal(patch.headers.Authorization,'Bearer service-key');
  assert.equal(patch.body.storage_path,row.storage_path);
  assert.equal(patch.body.updated_at,updated.updated_at);
  assert.equal('created_by' in patch.body,false);
  assert.equal(storageCalls(calls).filter(call=>call.method==='DELETE').length,0);
 });
});

test('POST /api/social?action=opponent-logo lehnt Typ, Groesse, Eingaben und fehlende Rechte ab',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async ({calls,falCount})=>{
  const jpg=await api(multipartReq('/api/social?action=opponent-logo',logoForm(JPG_BYTES,{type:'image/jpeg',filename:'logo.jpg',opponent:'SV Gegner'})),env);
  assert.equal(jpg.status,415);
  assert.equal((await jpg.json()).error,IMAGE_TYPE);
  const big=new Uint8Array(SOCIAL_LOGO_MAX_BYTES+1);
  big.set(PNG_BYTES);
  const tooBig=await api(multipartReq('/api/social?action=opponent-logo',logoForm(big,{opponent:'SV Gegner'})),env);
  assert.equal(tooBig.status,413);
  assert.equal((await tooBig.json()).error,TOO_LARGE);
  const cutoutBig=new Uint8Array(SOCIAL_CUTOUT_MAX_BYTES+1);
  cutoutBig.set(JPG_BYTES);
  const tooBigCutout=await api(multipartReq('/api/social?action=opponent-logo',logoForm(cutoutBig,{type:'image/jpeg',filename:'logo.jpg',opponent:'SV Gegner',cutout:'1'})),env);
  assert.equal(tooBigCutout.status,413);
  assert.equal((await tooBigCutout.json()).error,TOO_LARGE);
  const missing=await api(multipartReq('/api/social?action=opponent-logo',logoForm(PNG_BYTES)),env);
  assert.equal(missing.status,400);
  assert.equal((await missing.json()).error,INVALID);
  const short=await api(multipartReq('/api/social?action=opponent-logo',logoForm(PNG_BYTES,{opponent:'A'})),env);
  assert.equal(short.status,400);
  assert.equal((await short.json()).error,INVALID);
  const noImage=await api(multipartReq('/api/social?action=opponent-logo',new FormData()),env);
  assert.equal(noImage.status,400);
  assert.equal((await noImage.json()).error,INVALID);
  assert.equal(falCount(),0);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_logos').length,0);
 });
 await withStub({role:'trainer',coached:[foreignTeam]},async ({calls,falCount})=>{
  const response=await api(multipartReq('/api/social?action=opponent-logo',logoForm(PNG_BYTES,{opponent:'SV Gegner'})),env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,IMAGE_FORBIDDEN);
  assert.equal(falCount(),0);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_logos').length,0);
 });
 await withStub({role:'trainer',coached:[]},async ({calls})=>{
  const response=await api(multipartReq('/api/social?action=opponent-logo',logoForm(PNG_BYTES,{opponent:'SV Gegner'})),env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,IMAGE_FORBIDDEN);
  assert.equal(storageCalls(calls).length,0);
 });
 await withStub({role:'player',coached:[teamA]},async ({calls,falCount})=>{
  const response=await api(multipartReq('/api/social?action=opponent-logo',logoForm(PNG_BYTES,{opponent:'SV Gegner'})),env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,GATE);
  assert.equal(falCount(),0);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_logos').length,0);
 });
 await withStub({role:'trainer',coached:[teamB]},async ({calls,state})=>{
  const response=await api(multipartReq('/api/social?action=opponent-logo',logoForm(WEBP_BYTES,{type:'image/webp',filename:'logo.webp',opponent:'SV Gegner'})),env);
  assert.equal(response.status,200);
  assert.ok(state.logos[0].storage_path.endsWith('.webp'));
  assert.match(state.logos[0].storage_path,new RegExp('^'+ws+'/logo/[0-9a-f-]{36}\\.webp$'));
  const upload=storageCalls(calls).find(call=>call.method==='POST');
  assert.equal(upload.headers['Content-Type'],'image/webp');
  assert.equal(upload.body.byteLength,WEBP_BYTES.length);
 });
 await withStub({role:'admin',coached:[]},async ({calls,state})=>{
  const response=await api(multipartReq('/api/social?action=opponent-logo',logoForm(PNG_BYTES,{opponent:'SV Gegner'})),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.opponent,'SV Gegner');
  assert.equal(data.opponentKey,'sv gegner');
  assert.equal(state.logos.length,1);
  assert.equal(state.logos[0].kind,'opponent');
  assert.equal(state.logos[0].workspace_id,ws);
  assert.equal(state.logos[0].opponent_key,'sv gegner');
  assert.equal(data.logo,socialImageUrl(supabaseConfig().url,state.logos[0].storage_path,Date.parse(state.logos[0].updated_at)));
  assert.equal(storageCalls(calls).filter(call=>call.method==='POST').length,1);
 });
});

test('DELETE /api/social?action=opponent-logo verlangt images.manage und loescht Datei und Zeile',async()=>{
 const path=ws+'/logo/cccccccc-cccc-4ccc-8ccc-cccccccccccc.webp';
 const logoRow={id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',workspace_id:ws,kind:'opponent',opponent_key:'sv gegner',opponent_name:'SV Gegner',storage_path:path,created_by:uA,created_at:'2027-01-01T10:00:00.000Z',updated_at:'2027-01-01T10:00:00.000Z'};
 await withStub({role:'trainer',coached:[teamA],logos:[logoRow]},async ({calls,state})=>{
  const response=await api(req('/api/social?action=opponent-logo&name='+encodeURIComponent('SV Gegner'),undefined,{method:'DELETE'}),env);
  assert.equal(response.status,200);
  const fileDelete=storageCalls(calls).find(call=>call.method==='DELETE');
  assert.ok(fileDelete);
  assert.equal(fileDelete.url,supabaseConfig().url+'/storage/v1/object/social/'+path);
  assert.equal(fileDelete.headers.apikey,'service-key');
  assert.equal(fileDelete.headers.Authorization,'Bearer service-key');
  const rowDelete=writes(calls,'social_logos').find(call=>call.method==='DELETE');
  assert.ok(rowDelete);
  assert.ok(rowDelete.url.includes('id=eq.'+logoRow.id));
  assert.equal(rowDelete.headers.Authorization,'Bearer service-key');
  assert.equal(state.logos.length,0);
 });
 await withStub({role:'trainer',coached:[]},async ({calls})=>{
  const response=await api(req('/api/social?action=opponent-logo&name=SV%20Gegner',undefined,{method:'DELETE'}),env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,IMAGE_FORBIDDEN);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_logos').length,0);
 });
 await withStub({role:'trainer',coached:[teamA]},async ({calls})=>{
  const response=await api(req('/api/social?action=opponent-logo&name=A',undefined,{method:'DELETE'}),env);
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,INVALID);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_logos').length,0);
 });
});

test('POST /api/social?action=opponent-logo stellt mit cutout ueber fal frei und raeumt Temp auf',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async ({calls,state,falCount})=>{
  const response=await api(multipartReq('/api/social?action=opponent-logo',logoForm(JPG_BYTES,{type:'image/jpeg',filename:'wappen.jpg',opponent:'DJK Sand',cutout:'1'})),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.opponent,'DJK Sand');
  assert.equal(data.opponentKey,'djk sand');
  const row=state.logos[0];
  assert.equal(state.logos.length,1);
  assert.equal(falCount(),1);
  const fal=falCalls(calls)[0];
  assert.equal(fal.method,'POST');
  assert.equal(fal.url,'https://fal.run/fal-ai/birefnet/v2');
  assert.equal(fal.headers.Authorization,'Key test-key');
  const storage=storageCalls(calls);
  const tempUpload=storage.find(call=>call.method==='POST'&&call.url.includes('/temp/'));
  assert.ok(tempUpload);
  const tempPath=tempUpload.url.split('/storage/v1/object/social/')[1];
  assert.match(tempPath,new RegExp('^'+ws+'/temp/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.jpg$'));
  assert.equal(tempUpload.headers['Content-Type'],'image/jpeg');
  assert.equal(tempUpload.headers['x-upsert'],'true');
  assert.equal(tempUpload.headers.apikey,'service-key');
  assert.equal(tempUpload.body.byteLength,JPG_BYTES.length);
  assert.deepEqual(fal.body,{image_url:socialImageUrl(supabaseConfig().url,tempPath),model:'General Use (Light)',output_format:'png',sync_mode:false});
  const tempDelete=storage.find(call=>call.method==='DELETE'&&call.url.endsWith(tempPath));
  assert.ok(tempDelete);
  assert.equal(tempDelete.headers.apikey,'service-key');
  assert.ok(calls.indexOf(tempUpload)<calls.indexOf(fal));
  assert.ok(calls.indexOf(fal)<calls.indexOf(tempDelete));
  const logoUpload=storage.find(call=>call.method==='POST'&&call.url.includes('/logo/'));
  assert.ok(logoUpload);
  assert.ok(calls.indexOf(tempDelete)<calls.indexOf(logoUpload));
  assert.match(row.storage_path,new RegExp('^'+ws+'/logo/'+row.id+'\\.png$'));
  assert.equal(logoUpload.url,supabaseConfig().url+'/storage/v1/object/social/'+row.storage_path);
  assert.equal(logoUpload.headers['Content-Type'],'image/png');
  assert.equal(logoUpload.headers['x-upsert'],'true');
  assert.equal(logoUpload.body.byteLength,PNG_BYTES.length);
  assert.equal(row.kind,'opponent');
  assert.equal(row.opponent_key,'djk sand');
  assert.equal(row.created_by,uA);
  assert.equal(data.logo,socialImageUrl(supabaseConfig().url,row.storage_path,Date.parse(row.updated_at)));
  const logoWrites=writes(calls,'social_logos');
  assert.equal(logoWrites.length,1);
  assert.equal(logoWrites[0].method,'POST');
 });
});

test('POST /api/social?action=opponent-logo meldet Freistell-Fehler und fehlende Schluessel',async()=>{
 await withStub({role:'trainer',coached:[teamA],falStatus:500},async ({calls,state,falCount})=>{
  const response=await api(multipartReq('/api/social?action=opponent-logo',logoForm(JPG_BYTES,{type:'image/jpeg',filename:'wappen.jpg',opponent:'DJK Sand',cutout:'1'})),env);
  assert.equal(response.status,502);
  assert.equal((await response.json()).error,CUTOUT_FAILED);
  assert.equal(falCount(),1);
  const storage=storageCalls(calls);
  const tempUpload=storage.find(call=>call.method==='POST'&&call.url.includes('/temp/'));
  assert.ok(tempUpload);
  const tempPath=tempUpload.url.split('/storage/v1/object/social/')[1];
  assert.ok(storage.some(call=>call.method==='DELETE'&&call.url.endsWith(tempPath)));
  assert.equal(storage.filter(call=>call.method==='POST'&&call.url.includes('/logo/')).length,0);
  assert.equal(state.logos.length,0);
  assert.equal(writes(calls,'social_logos').length,0);
 });
 await withStub({role:'trainer',coached:[teamA]},async ({calls,falCount})=>{
  const response=await api(multipartReq('/api/social?action=opponent-logo',logoForm(JPG_BYTES,{type:'image/jpeg',filename:'wappen.jpg',opponent:'DJK Sand',cutout:'1'})),{SUPABASE_SERVICE_ROLE_KEY:'service-key'});
  assert.equal(response.status,503);
  assert.equal((await response.json()).error,IMAGE_ACCESS_MISSING);
  assert.equal(falCount(),0);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_logos').length,0);
 });
 await withStub({role:'trainer',coached:[teamA]},async ({calls})=>{
  const response=await api(multipartReq('/api/social?action=opponent-logo',logoForm(PNG_BYTES,{opponent:'SV Gegner'})),{FAL_KEY:'test-key'});
  assert.equal(response.status,503);
  assert.equal((await response.json()).error,SAVE_IMAGES_MISSING);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_logos').length,0);
 });
});

test('POST /api/social?action=opponent-logo loescht die alte Datei bei Endungswechsel',async()=>{
 const oldId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 const oldPath=ws+'/logo/'+oldId+'.webp';
 const oldRow={id:oldId,workspace_id:ws,kind:'opponent',opponent_key:'djk sand',opponent_name:'DJK Sand',storage_path:oldPath,created_by:'other-user',created_at:'2027-01-01T10:00:00.000Z',updated_at:'2027-01-01T10:00:00.000Z'};
 await withStub({role:'trainer',coached:[teamA],logos:[oldRow]},async ({calls,state})=>{
  const response=await api(multipartReq('/api/social?action=opponent-logo',logoForm(JPG_BYTES,{type:'image/jpeg',filename:'wappen.jpg',opponent:'DJK Sand',cutout:'1'})),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(state.logos.length,1);
  const row=state.logos[0];
  assert.equal(row.id,oldId);
  assert.equal(row.storage_path,ws+'/logo/'+oldId+'.png');
  assert.equal(row.created_by,'other-user');
  const storage=storageCalls(calls);
  const oldDelete=storage.find(call=>call.method==='DELETE'&&call.url.endsWith(oldPath));
  assert.ok(oldDelete);
  const logoUpload=storage.find(call=>call.method==='POST'&&call.url.includes('/logo/'));
  assert.ok(logoUpload);
  assert.ok(calls.indexOf(oldDelete)<calls.indexOf(logoUpload));
  const patch=writes(calls,'social_logos').find(call=>call.method==='PATCH');
  assert.ok(patch);
  assert.ok(patch.url.includes('id=eq.'+oldId));
  assert.equal(patch.body.storage_path,row.storage_path);
  assert.equal('created_by' in patch.body,false);
  assert.equal(data.logo,socialImageUrl(supabaseConfig().url,row.storage_path,Date.parse(row.updated_at)));
 });
});

test('POST und DELETE /api/social?action=club-logo verlangen club.manage',async()=>{
 await withStub({role:'trainer',coached:[teamA]},async ({calls,falCount})=>{
  const response=await api(multipartReq('/api/social?action=club-logo',logoForm(PNG_BYTES)),env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,IMAGE_FORBIDDEN);
  assert.equal(falCount(),0);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_logos').length,0);
  const deletion=await api(req('/api/social?action=club-logo',undefined,{method:'DELETE'}),env);
  assert.equal(deletion.status,403);
  assert.equal((await deletion.json()).error,IMAGE_FORBIDDEN);
  assert.equal(storageCalls(calls).length,0);
  assert.equal(writes(calls,'social_logos').length,0);
 });
 await withStub({role:'admin',coached:[]},async ({calls,state})=>{
  const response=await api(multipartReq('/api/social?action=club-logo',logoForm(PNG_BYTES)),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.deepEqual(Object.keys(data),['logo']);
  assert.equal(state.logos.length,1);
  const row=state.logos[0];
  assert.equal(row.kind,'club');
  assert.equal(row.opponent_key,'');
  assert.equal(row.opponent_name,'');
  assert.equal(row.workspace_id,ws);
  assert.equal(row.storage_path,ws+'/logo/'+row.id+'.png');
  assert.equal(row.created_by,uA);
  assert.equal(data.logo,socialImageUrl(supabaseConfig().url,row.storage_path,Date.parse(row.updated_at)));
  const created=writes(calls,'social_logos');
  assert.equal(created.length,1);
  assert.equal(created[0].method,'POST');
  assert.ok(!created[0].url.includes('on_conflict'));
  assert.equal(created[0].body.kind,'club');
  assert.equal(created[0].body.storage_path,row.storage_path);
  const deleted=await api(req('/api/social?action=club-logo',undefined,{method:'DELETE'}),env);
  assert.equal(deleted.status,200);
  assert.equal(state.logos.length,0);
  const fileDelete=storageCalls(calls).find(call=>call.method==='DELETE');
  assert.ok(fileDelete);
  assert.equal(fileDelete.url,supabaseConfig().url+'/storage/v1/object/social/'+row.storage_path);
  const rowDelete=writes(calls,'social_logos').find(call=>call.method==='DELETE');
  assert.ok(rowDelete);
  assert.ok(rowDelete.url.includes('id=eq.'+row.id));
 });
});

test('GET /api/club liefert das Vereinslogo mit Cache-Buster oder null',async()=>{
 const path=ws+'/logo/club.webp';
 await withStub({role:'admin',coached:[],logos:[{
  id:'ffffffff-ffff-4fff-8fff-ffffffffffff',workspace_id:ws,kind:'club',opponent_key:'',opponent_name:'',storage_path:path,
  updated_at:'2027-01-01T10:00:00.000Z',
 }]},async ()=>{
  const response=await api(req('/api/club'),env);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.logo,socialImageUrl(supabaseConfig().url,path,Date.parse('2027-01-01T10:00:00.000Z')));
  assert.ok(data.logo.includes('?v='));
 });
 await withStub({role:'admin',coached:[]},async ()=>{
  const response=await api(req('/api/club'),env);
  assert.equal(response.status,200);
  assert.equal((await response.json()).logo,null);
 });
});
