import {test} from 'node:test';
import assert from 'node:assert/strict';
import {api} from '../worker/api.mjs';
import {supabaseConfig} from '../worker/config.mjs';
import {SOCIAL_MOODS,opponentKey,socialImageUrl} from '../shared/social.mjs';
import {DEFAULT_TIME_ZONE,zonedParts,zonedTimeToUtc} from '../shared/events.mjs';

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

const GATE='Dieser Bereich ist Trainern vorbehalten.';
const INVALID='Ungültige Anfrage.';
const TEAM_FORBIDDEN='Keine Berechtigung für diese Mannschaft.';
const IMAGE_ACCESS_MISSING='Der Bildzugang ist noch nicht eingerichtet.';
const BACKGROUND_FAILED='Der Hintergrund konnte nicht erzeugt werden. Bitte später erneut versuchen.';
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

function stub({
 role='trainer',
 coached=[teamA],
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
   return Response.json({images:[{url:IMAGE_URL}]});
  }
  if(target===IMAGE_URL||target.startsWith('https://fal.example/')){
   if(imageStatus!==200)return new Response('kaputt',{status:imageStatus});
   return new Response(IMAGE_BYTES,{status:200,headers:{'Content-Type':'image/jpeg'}});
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
   if(path==='team_members')return Response.json(role==='trainer'?coached.map(id=>({team_id:id,role:'coach'})):[]);
   if(path==='team_permissions')return Response.json([]);
   if(path==='teams'){
    const visible=role==='owner'||role==='admin'?teams:teams.filter(team=>coached.includes(team.id));
    return Response.json(visible);
   }
   if(path==='workspaces')return Response.json(workspaces);
   if(path==='social_logos'){
    const kind=eq('kind');
    return Response.json(state.logos.filter(row=>!kind||row.kind===kind));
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
