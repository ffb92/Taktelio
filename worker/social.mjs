// Social Media: Übersicht der kommenden Spiel-Termine und KI-Hintergründe
// je Mannschaft und Stimmung. Gelesen wird mit dem Nutzer-JWT (RLS), die
// Social-Tabellen und der Storage werden ausschließlich mit dem
// Service-Role-Key geschrieben.
import {cloudContext,cloudQuery} from './storage.mjs';
import {supabaseConfig} from './config.mjs';
import {loadAccess} from './permissions.mjs';
import {can,canAnywhere,workspaceAccess} from '../shared/permissions.mjs';
import {isUuid,DEFAULT_TIME_ZONE,zonedParts,zonedTimeToUtc} from '../shared/events.mjs';
import {SOCIAL_MOODS,SOCIAL_LOGO_MAX_BYTES,SOCIAL_CUTOUT_MAX_BYTES,opponentKey,socialImageUrl} from '../shared/social.mjs';
import {generateBackground,cutoutImage,downloadBytes} from './fal.mjs';

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const sameOrigin=request=>request.headers.get('origin')===new URL(request.url).origin;

const GATE='Dieser Bereich ist Trainern vorbehalten.';
const INVALID='Ungültige Anfrage.';
const TEAM_FORBIDDEN='Keine Berechtigung für diese Mannschaft.';
const IMAGE_ACCESS_MISSING='Der Bildzugang ist noch nicht eingerichtet.';
const BACKGROUND_FAILED='Der Hintergrund konnte nicht erzeugt werden. Bitte später erneut versuchen.';
const CUTOUT_FAILED='Das Bild konnte nicht freigestellt werden.';
const IMAGE_FORBIDDEN='Keine Berechtigung für dieses Bild.';
const IMAGE_TYPE='Bitte ein PNG- oder WebP-Bild senden.';
const TOO_LARGE='Anfrage zu groß.';
const SAVE_IMAGES_MISSING='Das Speichern von Bildern ist nicht eingerichtet.';
const EVENT_NOT_FOUND='Termin nicht gefunden.';
const METHOD_NOT_ALLOWED='Methode nicht erlaubt.';
const ORIGIN_FORBIDDEN='Anfrage nicht erlaubt.';
const ROUTE_NOT_FOUND='Nicht gefunden.';

const MOOD_IDS=SOCIAL_MOODS.map(mood=>mood.id);
const EVENT_FIELDS='id,workspace_id,team_id,kind,title,starts_at,location,cancelled_at,opponent,is_home,competition';
const BODY_LIMIT=4000;
const DAY=86400000;
const MATCH_WINDOW_DAYS=365;
const TEMP_MAX_AGE=DAY;
const MULTIPART_HEADER_LIMIT=3200000;

const serviceKeyOf=env=>typeof env?.SUPABASE_SERVICE_ROLE_KEY==='string'?env.SUPABASE_SERVICE_ROLE_KEY.trim():'';
const falKeyOf=env=>typeof env?.FAL_KEY==='string'?env.FAL_KEY.trim():'';
const versionOf=updatedAt=>{
 const ms=Date.parse(updatedAt);
 return Number.isFinite(ms)?ms:undefined;
};

function emptyBackgrounds(){
 return Object.fromEntries(MOOD_IDS.map(id=>[id,null]));
}

// Sichtbare Mannschaften: Admins sehen alle Teams des Vereins, Trainer nur
// ihre eigenen. Die Teams-Liste kommt aus loadAccess; die Zuordnung wird hier
// zusaetzlich geprueft, damit auch ein Stub ohne RLS keine fremden Teams liefert.
function visibleTeams(access){
 const all=access.workspaceTeams||[];
 if(can(workspaceAccess(access.role),'images.manage'))return all;
 const own=new Set((access.teams||[]).map(team=>team.teamId));
 return all.filter(team=>own.has(team.id)||can(access,'images.manage',team.id));
}

async function body(request){
 const raw=await request.text();
 if(new TextEncoder().encode(raw).length>BODY_LIMIT)return {error:json({error:'Anfrage zu groß.'},413)};
 let value;
 try{value=JSON.parse(raw)}catch{return {error:json({error:INVALID},400)}}
 if(!value||typeof value!=='object'||Array.isArray(value))return {error:json({error:INVALID},400)};
 return {value};
}

// Heute 00:00 in Europe/Berlin bis 365 Tage danach, als UTC-Zeitstempel.
function matchWindow(now=Date.now()){
 const parts=zonedParts(now,DEFAULT_TIME_ZONE);
 const fromMs=zonedTimeToUtc({year:parts.year,month:parts.month,day:parts.day,hour:0,minute:0,second:0},DEFAULT_TIME_ZONE);
 return {
  from:new Date(fromMs).toISOString(),
  to:new Date(fromMs+MATCH_WINDOW_DAYS*DAY).toISOString(),
 };
}

/**
 * Öffentliche URL eines Social-Objekts, optional mit Cache-Buster.
 * @param {string} path
 * @param {string|number} [version]
 * @returns {string}
 */
export function publicObjectUrl(path,version){
 return socialImageUrl(supabaseConfig().url,path,version);
}

/**
 * Lädt Bytes in den Bucket social hoch (Service-Role, x-upsert).
 * @param {{env: Record<string, string|undefined>, path: string, bytes: Uint8Array<ArrayBuffer>, contentType: string}} input
 * @returns {Promise<void>}
 */
export async function putSocialObject({env,path,bytes,contentType}){
 const key=serviceKeyOf(env);
 if(!key)throw Object.assign(Error(SAVE_IMAGES_MISSING),{status:503});
 const response=await fetch(supabaseConfig().url+'/storage/v1/object/social/'+path,{
  method:'POST',
  headers:{
   apikey:key,
   Authorization:'Bearer '+key,
   'Content-Type':contentType,
   'x-upsert':'true',
  },
  body:bytes,
  signal:AbortSignal.timeout(20000),
 });
 if(!response.ok)throw Error('storage upload failed ('+response.status+')');
}

/**
 * Löscht ein Objekt aus dem Bucket social (Service-Role).
 * @param {{env: Record<string, string|undefined>, path: string}} input
 * @returns {Promise<void>}
 */
async function deleteSocialObject({env,path}){
 const key=serviceKeyOf(env);
 if(!key)throw Object.assign(Error(SAVE_IMAGES_MISSING),{status:503});
 const response=await fetch(supabaseConfig().url+'/storage/v1/object/social/'+path,{
  method:'DELETE',
  headers:{apikey:key,Authorization:'Bearer '+key},
  signal:AbortSignal.timeout(20000),
 });
 if(!response.ok&&response.status!==404)throw Error('storage delete failed ('+response.status+')');
}

/**
 * Entfernt Temp-Uploads eines Vereins, die älter als 24 Stunden sind. Das
 * Aufräumen läuft mit Timeout und ist beste Aufwand; Fehler blockieren das
 * Freistellen nicht.
 * @param {{env: Record<string, string|undefined>, workspaceId: string}} input
 * @returns {Promise<void>}
 */
async function cleanupTempObjects({env,workspaceId}){
 const key=serviceKeyOf(env);
 if(!key)return;
 try{
  const response=await fetch(supabaseConfig().url+'/storage/v1/object/list/social',{
   method:'POST',
   headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
   body:JSON.stringify({prefix:workspaceId+'/temp/',limit:100,offset:0,sortBy:{column:'created_at',order:'asc'}}),
   signal:AbortSignal.timeout(5000),
  });
  if(!response.ok)return;
  const entries=await response.json();
  if(!Array.isArray(entries))return;
  const cutoff=Date.now()-TEMP_MAX_AGE;
  const stale=entries.filter(entry=>typeof entry?.name==='string'&&entry.name&&!/\//.test(entry.name)&&Date.parse(entry.created_at)<cutoff);
  for(const entry of stale.slice(0,50)){
   try{await deleteSocialObject({env,path:workspaceId+'/temp/'+entry.name})}catch{}
  }
 }catch{
  // Aufraeumen ist beste Aufwand und darf das Freistellen nicht verhindern.
 }
}

function hasControl(value){
 return [...value].some(char=>{
  const code=char.codePointAt(0);
  return code<32||code===127;
 });
}

function imageType(bytes){
 if(bytes.length>=8&&bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47)return {ext:'png',mime:'image/png'};
 if(bytes.length>=12&&bytes[0]===0x52&&bytes[1]===0x49&&bytes[2]===0x46&&bytes[3]===0x46&&bytes[8]===0x57&&bytes[9]===0x45&&bytes[10]===0x42&&bytes[11]===0x50)return {ext:'webp',mime:'image/webp'};
 if(bytes.length>=2&&bytes[0]===0xff&&bytes[1]===0xd8)return {ext:'jpg',mime:'image/jpeg'};
 return null;
}

async function overview(request,url,ctx){
 const access=await loadAccess(ctx);
 const workspaceTeams=visibleTeams(access);
 const teamIds=workspaceTeams.map(team=>team.id);
 const teamNames=new Map(workspaceTeams.map(team=>[team.id,team.name||'']));
 const rawEventId=url.searchParams.get('eventId');
 const eventId=rawEventId&&rawEventId!==''?rawEventId:null;
 if(eventId&&!isUuid(eventId))return json({error:INVALID},400);

 let rows=[];
 if(teamIds.length){
  const {from,to}=matchWindow();
  rows=await cloudQuery(ctx,
   'events?workspace_id=eq.'+ctx.workspaceId
   +'&kind=eq.match&cancelled_at=is.null&team_id=in.('+teamIds.join(',')+')'
   +'&starts_at=gte.'+encodeURIComponent(from)+'&starts_at=lte.'+encodeURIComponent(to)
   +'&select='+EVENT_FIELDS+'&order=starts_at.asc&limit=100')||[];
 }

 if(eventId){
  const extra=await cloudQuery(ctx,'events?id=eq.'+eventId+'&workspace_id=eq.'+ctx.workspaceId+'&select='+EVENT_FIELDS);
  const row=extra?.[0];
  if(!row||row.kind!=='match'||row.cancelled_at||!teamIds.includes(row.team_id))return json({error:EVENT_NOT_FOUND},404);
  if(!rows.some(entry=>entry.id===row.id))rows=rows.concat(row);
 }

 rows=rows.slice().sort((a,b)=>(Date.parse(a.starts_at)||0)-(Date.parse(b.starts_at)||0));

 const [clubRows,logoRows,backgroundRows]=await Promise.all([
  cloudQuery(ctx,'workspaces?id=eq.'+ctx.workspaceId+'&select=id,name'),
  cloudQuery(ctx,'social_logos?workspace_id=eq.'+ctx.workspaceId+'&select=kind,opponent_key,storage_path,updated_at'),
  rows.length?cloudQuery(ctx,'social_backgrounds?workspace_id=eq.'+ctx.workspaceId+'&select=team_id,mood,storage_path,updated_at'):Promise.resolve([]),
 ]);

 const clubRow=clubRows?.[0]||null;
 let clubLogo=null;
 const opponentLogos=new Map();
 for(const logo of logoRows||[]){
  const logoUrl=publicObjectUrl(logo.storage_path,versionOf(logo.updated_at));
  if(logo.kind==='club')clubLogo=logoUrl;
  else if(logo.kind==='opponent'&&logo.opponent_key)opponentLogos.set(logo.opponent_key,logoUrl);
 }
 const backgroundUrls=new Map();
 for(const background of backgroundRows||[]){
  backgroundUrls.set(background.team_id+'|'+background.mood,publicObjectUrl(background.storage_path,versionOf(background.updated_at)));
 }

 const matches=rows.map(row=>{
  const backgrounds=emptyBackgrounds();
  for(const id of MOOD_IDS){
   const url=backgroundUrls.get(row.team_id+'|'+id);
   if(url)backgrounds[id]=url;
  }
  const key=opponentKey(row.opponent||'');
  return {
   id:row.id,
   teamId:row.team_id,
   teamName:teamNames.get(row.team_id)||'Mannschaft',
   opponent:row.opponent||'',
   isHome:row.is_home??null,
   competition:row.competition||'',
   startsAt:row.starts_at,
   location:row.location??'',
   opponentLogo:key?opponentLogos.get(key)||null:null,
   backgrounds,
  };
 });

 return json({
  club:{id:clubRow?.id??ctx.workspaceId,name:clubRow?.name??'',logo:clubLogo},
  moods:SOCIAL_MOODS.map(({id,label})=>({id,label})),
  matches,
 });
}

async function background(request,ctx,env){
 const parsed=await body(request);
 if(parsed.error)return parsed.error;
 const input=parsed.value;
 if(!isUuid(input.teamId))return json({error:INVALID},400);
 const mood=SOCIAL_MOODS.find(entry=>entry.id===input.mood);
 if(!mood)return json({error:INVALID},400);
 if(input.fresh!==undefined&&typeof input.fresh!=='boolean')return json({error:INVALID},400);
 const fresh=input.fresh===true;

 const access=await loadAccess(ctx);
 const allowedTeam=visibleTeams(access).some(team=>team.id===input.teamId);
 if(!allowedTeam||!can(access,'images.manage',input.teamId))return json({error:TEAM_FORBIDDEN},403);

 const rows=await cloudQuery(ctx,
  'social_backgrounds?team_id=eq.'+input.teamId
  +'&workspace_id=eq.'+ctx.workspaceId
  +'&mood=eq.'+mood.id
  +'&select=id,storage_path,updated_at');
 const existing=rows?.[0]||null;
 if(existing&&!fresh){
  return json({background:{
   mood:mood.id,
   url:publicObjectUrl(existing.storage_path,versionOf(existing.updated_at)),
   updatedAt:existing.updated_at,
  }});
 }

 if(!falKeyOf(env))return json({error:IMAGE_ACCESS_MISSING},503);
 const serviceKey=serviceKeyOf(env);
 if(!serviceKey)return json({error:SAVE_IMAGES_MISSING},503);

 const path=ctx.workspaceId+'/background/'+input.teamId+'-'+mood.id+'.jpg';
 const started=Date.now();
 let downloaded;
 try{
  const generated=await generateBackground({prompt:mood.prompt,env});
  downloaded=await downloadBytes(generated.url);
 }catch(error){
  console.error('social_background_failed',JSON.stringify({status:error?.upstream?.status||null}));
  return json({error:BACKGROUND_FAILED},502);
 }

 try{
  await putSocialObject({env,path,bytes:downloaded.bytes,contentType:downloaded.contentType||'image/jpeg'});
 }catch(error){
  console.error('social_background_upload_failed',JSON.stringify({status:error?.status||error?.upstream?.status||null}));
  return json({error:BACKGROUND_FAILED},502);
 }

 const updatedAt=new Date().toISOString();
 const serviceCtx={headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'}};
 try{
  await cloudQuery(serviceCtx,'social_backgrounds?on_conflict=team_id,mood','POST',{
   workspace_id:ctx.workspaceId,
   team_id:input.teamId,
   mood:mood.id,
   prompt:mood.prompt,
   storage_path:path,
   ...(existing?{}:{created_by:ctx.user.id}),
   updated_at:updatedAt,
  },'resolution=merge-duplicates,return=representation');
 }catch(error){
  console.error('social_background_save_failed',JSON.stringify({status:error?.upstream?.status||null,code:error?.upstream?.code||null}));
  return json({error:BACKGROUND_FAILED},502);
 }

 console.info('social_background_generated',JSON.stringify({teamId:input.teamId,mood:mood.id,durationMs:Date.now()-started}));
 return json({background:{mood:mood.id,url:publicObjectUrl(path,versionOf(updatedAt)),updatedAt}});
}

function logoFieldsOf(kind,opponent){
 return {key:kind==='opponent'?opponentKey(opponent):''};
}

async function saveLogo({request,ctx,env,kind}){
 if(kind==='club'){
  if(!can(workspaceAccess(ctx.role),'club.manage'))return json({error:IMAGE_FORBIDDEN},403);
 }else if(!canAnywhere(await loadAccess(ctx),'images.manage')){
  return json({error:IMAGE_FORBIDDEN},403);
 }

 const rawLength=Number(request.headers.get('content-length')||0);
 if(Number.isFinite(rawLength)&&rawLength>MULTIPART_HEADER_LIMIT)return json({error:TOO_LARGE},413);
 let form;
 try{form=await request.formData()}catch{return json({error:INVALID},400)}

 const cutoutValue=form.get('cutout');
 const cutout=cutoutValue==='1'||cutoutValue==='true';

 let opponent='';
 if(kind==='opponent'){
  const rawOpponent=form.get('opponent');
  opponent=typeof rawOpponent==='string'?rawOpponent.trim():'';
  if(opponent.length<2||opponent.length>80||hasControl(opponent))return json({error:INVALID},400);
 }
 const field=logoFieldsOf(kind,opponent);
 if(kind==='opponent'&&(!field.key||field.key.length>80))return json({error:INVALID},400);

 const image=form.get('image');
 if(!image||typeof image==='string'||typeof image.arrayBuffer!=='function')return json({error:INVALID},400);
 let bytes;
 try{bytes=new Uint8Array(await image.arrayBuffer())}catch{return json({error:INVALID},400)}
 if(!bytes.length)return json({error:INVALID},400);

 const limit=cutout?SOCIAL_CUTOUT_MAX_BYTES:SOCIAL_LOGO_MAX_BYTES;
 if(bytes.length>limit)return json({error:TOO_LARGE},413);
 const type=imageType(bytes);
 if(!type||(!cutout&&type.ext==='jpg'))return json({error:IMAGE_TYPE},415);

 if(cutout&&!falKeyOf(env))return json({error:IMAGE_ACCESS_MISSING},503);
 const serviceKey=serviceKeyOf(env);
 if(!serviceKey)return json({error:SAVE_IMAGES_MISSING},503);

 let resultBytes=bytes;
 let resultType=type;
 if(cutout){
  await cleanupTempObjects({env,workspaceId:ctx.workspaceId});
  const tempPath=ctx.workspaceId+'/temp/'+crypto.randomUUID()+'.'+type.ext;
  try{
   await putSocialObject({env,path:tempPath,bytes,contentType:type.mime});
   const cut=await cutoutImage({imageUrl:publicObjectUrl(tempPath),env});
   const downloaded=await downloadBytes(cut.url);
   if(imageType(downloaded.bytes)?.ext!=='png')throw Error('cutout result is not png');
   resultBytes=downloaded.bytes;
   resultType={ext:'png',mime:'image/png'};
  }catch(error){
   console.error('social_logo_cutout_failed',JSON.stringify({status:error?.upstream?.status||null}));
   return json({error:CUTOUT_FAILED},502);
  }finally{
   try{await deleteSocialObject({env,path:tempPath})}
   catch(error){console.error('social_logo_temp_delete_failed',JSON.stringify({status:error?.status||null}))}
  }
 }

 const rows=await cloudQuery(ctx,
  'social_logos?workspace_id=eq.'+ctx.workspaceId
  +'&kind=eq.'+kind
  +'&opponent_key=eq.'+(kind==='opponent'?encodeURIComponent(field.key):'')
  +'&select=id,storage_path');
 const existing=rows?.[0]||null;
 const id=existing?.id||crypto.randomUUID();
 const path=ctx.workspaceId+'/logo/'+id+'.'+resultType.ext;
 if(existing&&existing.storage_path&&existing.storage_path!==path){
  await deleteSocialObject({env,path:existing.storage_path});
 }
 await putSocialObject({env,path,bytes:resultBytes,contentType:resultType.mime});

 const updatedAt=new Date().toISOString();
 const serviceCtx={headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'}};
 if(existing){
  await cloudQuery(serviceCtx,'social_logos?id=eq.'+id,'PATCH',{
   storage_path:path,
   ...(kind==='opponent'?{opponent_name:opponent}:{}),
   updated_at:updatedAt,
  });
 }else{
  await cloudQuery(serviceCtx,'social_logos','POST',{
   id,
   workspace_id:ctx.workspaceId,
   kind,
   opponent_key:kind==='opponent'?field.key:'',
   opponent_name:kind==='opponent'?opponent:'',
   storage_path:path,
   created_by:ctx.user.id,
   updated_at:updatedAt,
  });
 }

 const logo=publicObjectUrl(path,versionOf(updatedAt));
 if(kind==='club')return json({logo});
 return json({opponent,opponentKey:field.key,logo});
}

async function removeLogo({url,ctx,env,kind}){
 if(kind==='club'){
  if(!can(workspaceAccess(ctx.role),'club.manage'))return json({error:IMAGE_FORBIDDEN},403);
 }else if(!canAnywhere(await loadAccess(ctx),'images.manage')){
  return json({error:IMAGE_FORBIDDEN},403);
 }

 let key='';
 if(kind==='opponent'){
  const rawName=url.searchParams.get('name');
  const name=typeof rawName==='string'?rawName.trim():'';
  if(name.length<2||name.length>80||hasControl(name))return json({error:INVALID},400);
  key=opponentKey(name);
  if(!key||key.length>80)return json({error:INVALID},400);
 }

 const serviceKey=serviceKeyOf(env);
 if(!serviceKey)return json({error:SAVE_IMAGES_MISSING},503);
 const rows=await cloudQuery(ctx,
  'social_logos?workspace_id=eq.'+ctx.workspaceId
  +'&kind=eq.'+kind
  +'&opponent_key=eq.'+(kind==='opponent'?encodeURIComponent(key):'')
  +'&select=id,storage_path');
 const existing=rows?.[0]||null;
 if(!existing)return json({ok:true});
 await deleteSocialObject({env,path:existing.storage_path});
 const serviceCtx={headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'}};
 await cloudQuery(serviceCtx,'social_logos?id=eq.'+existing.id,'DELETE');
 return json({ok:true});
}

export async function socialApi(request,env={}){
 const url=new URL(request.url),method=request.method,path=url.pathname;
 try{
  if(!['GET','POST','DELETE'].includes(method))return json({error:METHOD_NOT_ALLOWED},405);
  if(path!=='/api/social')return json({error:ROUTE_NOT_FOUND},404);
  if(method!=='GET'&&!sameOrigin(request))return json({error:ORIGIN_FORBIDDEN},403);

  let ctx;
  try{ctx=await cloudContext(request)}
  catch(error){
   const message=error?.message||'Bitte anmelden.';
   return json({error:message},message==='Bitte anmelden.'?401:403);
  }
  if(!can(workspaceAccess(ctx.role),'library.use'))return json({error:GATE},403);

  if(method==='GET')return await overview(request,url,ctx);
  const action=url.searchParams.get('action');
  if(method==='DELETE'){
   if(action==='club-logo')return await removeLogo({url,ctx,env,kind:'club'});
   if(action==='opponent-logo')return await removeLogo({url,ctx,env,kind:'opponent'});
   return json({error:INVALID},400);
  }
  if(action==='background')return await background(request,ctx,env);
  if(action==='club-logo')return await saveLogo({request,ctx,env,kind:'club'});
  if(action==='opponent-logo')return await saveLogo({request,ctx,env,kind:'opponent'});
  return json({error:INVALID},400);
 }catch(error){
  console.error('social_api_failed',JSON.stringify({message:typeof error?.message==='string'?error.message.slice(0,200):'unbekannt'}));
  return json({error:'Die Anfrage konnte nicht verarbeitet werden. Bitte später erneut versuchen.'},500);
 }
}
