import {supabaseConfig} from './config.mjs';
import {cloudContext,cloudQuery,upstreamDetail} from './storage.mjs';
import {authToken} from './auth.mjs';
import {imageUrl,MAX_IMAGE_BYTES} from '../shared/images.mjs';

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const isUuid=value=>/^[a-f0-9-]{36}$/.test(value||'');
const scopeOf=value=>['user','workspace','team'].includes(value)?value:null;

// WebP beginnt nach dem Dateikopf: RIFF, vier Längenbytes, dann WEBP.
function isWebp(bytes){
 return bytes.length>12&&bytes[0]===0x52&&bytes[1]===0x49&&bytes[2]===0x46&&bytes[3]===0x46&&bytes[8]===0x57&&bytes[9]===0x45&&bytes[10]===0x42&&bytes[11]===0x50;
}

async function imageVersions(ctx,scope,id){
 const rows=await cloudQuery(ctx,'image_versions?scope=eq.'+scope+'&ref_id=eq.'+id+'&select=updated_at');
 return rows[0]?.updated_at?Date.parse(rows[0].updated_at):null;
}

// Berechtigung: Person für sich selbst, Verein nur Inhaber/Administrator,
// Mannschaft nur deren Trainer oder ein Administrator des Vereins.
async function mayManage(ctx,scope,id){
 if(scope==='user')return id===ctx.user.id;
 const admin=['owner','admin'].includes(ctx.role);
 if(scope==='workspace')return admin;
 if(scope==='team'){
  if(admin)return true;
  const rows=await cloudQuery(ctx,'team_members?team_id=eq.'+id+'&user_id=eq.'+ctx.user.id+'&role=eq.coach&select=team_id');
  return rows.length>0;
 }
 return false;
}

async function putObject(ctx,scope,id,bytes){
 const {url,key}=supabaseConfig();
 const response=await fetch(url+'/storage/v1/object/avatars/'+scope+'/'+id+'.webp',{
  method:'POST',
  headers:{apikey:key,Authorization:'Bearer '+authToken(ctx.request),'Content-Type':'image/webp','x-upsert':'true','Cache-Control':'max-age=31536000'},
  body:bytes,
  signal:AbortSignal.timeout(20000),
 });
 if(!response.ok){
  // Der Grund ist für die Fehlersuche entscheidend und enthält keine
  // Geheimnisse. Er wird kurz an die Meldung angehängt, damit ein 400 nicht
  // wieder als "Das Bild konnte nicht gespeichert werden" endet.
  let reason='',code='';
  try{const body=await response.json();reason=typeof body?.message==='string'?body.message:'';code=typeof body?.error==='string'?body.error:''}catch{}
  const detail=[response.status,code,reason].filter(Boolean).join(' ');
  console.error('avatar_upload_failed',JSON.stringify({status:response.status,code,reason:reason.slice(0,200)}));
  const error=Error(response.status===413?'Das Bild ist zu groß.':'Das Bild konnte nicht gespeichert werden ('+detail+').');
  error.upstream={status:response.status,detail:reason.slice(0,120)};
  throw error;
 }
 return true;
}

export async function imagesApi(request){
 try{
  const url=new URL(request.url),path=url.pathname;
  if(request.method==='GET'&&path==='/api/images'){
   const ids={user:url.searchParams.get('user'),workspace:url.searchParams.get('workspace'),team:url.searchParams.get('team')};
   // Storage liegt auf Supabase, nicht hinter dem Vercel-Umweg der App.
   const origin=supabaseConfig().url;
   const result={};
   for(const [scope,id] of Object.entries(ids)){
    if(!isUuid(id))continue;
    // Verein und Mannschaft gehören zu einem Verein; fehlt die Sitzung, werden
    // sie still ausgelassen, statt die ganze Abfrage abzulehnen. So bleibt das
    // Profilbild auch dann sichtbar, wenn noch kein Verein eingerichtet ist.
    const ctx=scope==='user'
     ? await cloudContext(request,false)
     : await cloudContext(request).catch(()=>null);
    if(!ctx)continue;
    const version=await imageVersions(ctx,scope,id).catch(()=>null);
    result[scope]=version?imageUrl(origin,scope,id,version):null;
   }
   return json({images:result});
  }
  if(request.method!=='POST')return json({error:'Methode nicht erlaubt.'},405);
  if(request.headers.get('origin')!==url.origin)return json({error:'Anfrage nicht erlaubt.'},403);
  // Das Profilbild hängt nicht am Verein und braucht keine Vereinssitzung.
  // Verein und Mannschaft verlangen sie wie bisher.
  const requestedScope=scopeOf(url.searchParams.get('scope'));
  // Löschungen tragen die Bildart im Körper; dort wird unten nachgeholt.
  const needWorkspace=url.searchParams.get('action')==='delete'||(requestedScope!==null&&requestedScope!=='user');
  const ctx=needWorkspace?await cloudContext(request):await cloudContext(request,false);
  // cloudContext kennt die Anfrage nicht; sie wird für den Storage-Token gebraucht.
  ctx.request=request;
  if(path==='/api/images'){
   const action=url.searchParams.get('action')||'upload';
   if(action==='delete'){
    const raw=await request.text();
    if(raw.length>1000)return json({error:'Anfrage zu groß.'},413);
    const body=JSON.parse(raw||'{}');
    const scope=scopeOf(body.scope),id=body.id;
    if(!scope||!isUuid(id))return json({error:'Bitte Bildart und Ziel angeben.'},400);
    // Beim Löschen steht die Bildart im Formularkörper, nicht in der Adresse.
    // Für das Profilbild wird die Vereinssitzung deshalb hier nachgeholt.
    const manageCtx=scope==='user'?await cloudContext(request,false):ctx;
    manageCtx.request=request;
    if(!await mayManage(manageCtx,scope,id))return json({error:'Keine Berechtigung für dieses Bild.'},403);
    const {url:base,key}=supabaseConfig();
    await fetch(base+'/storage/v1/object/avatars/'+scope+'/'+id+'.webp',{method:'DELETE',headers:{apikey:key,Authorization:'Bearer '+authToken(request)},signal:AbortSignal.timeout(15000)});
    return json({ok:true,image:null});
   }
   const scope=scopeOf(url.searchParams.get('scope')),id=url.searchParams.get('id');
   if(!scope||!isUuid(id))return json({error:'Bitte Bildart und Ziel angeben.'},400);
   if(!await mayManage(ctx,scope,id))return json({error:'Keine Berechtigung für dieses Bild.'},403);
   // Das Formular darf nur einmal gelesen werden. Erst die Datei prüfen, dann
   // den fertigen Blob an Storage geben.
   const form=await request.formData();
   const file=form.get('image');
   const blob=typeof file?.arrayBuffer==='function'?file:null;
   if(!blob)return json({error:'Bitte ein Bild wählen.'},400);
   if(blob.size>MAX_IMAGE_BYTES)return json({error:'Das Bild ist zu groß. Es wird beim Hochladen verkleinert.'},413);
   const bytes=new Uint8Array(await blob.arrayBuffer());
   if(!isWebp(bytes))return json({error:'Bitte ein WebP-Bild senden.'},415);
   await putObject(ctx,scope,id,bytes);
   const version=await imageVersions(ctx,scope,id);
   return json({ok:true,image:imageUrl(supabaseConfig().url,scope,id,version)});
  }
  return json({error:'Nicht gefunden.'},404);
 }catch(error){
  if(error?.upstream)console.error('images_api_failed',JSON.stringify(error.upstream));
  return json({error:(error.message||'Bildaktion nicht möglich.')+upstreamDetail(error)},error.status||403);
 }
}

// Bilder für mehrere Personen in einem Aufruf. Der Roster liefert damit für
// jede Person die passende Adresse, ohne dass der Client je Name eine eigene
// Abfrage startet. Unbekannte oder sehr große Listen werden begrenzt.
export async function userImageUrls(ctx,ids){
 const unique=[...new Set((ids||[]).filter(isUuid))].slice(0,200);
 if(!unique.length)return {};
 const rows=await cloudQuery(ctx,'image_versions?scope=eq.user&ref_id=in.('+unique.join(',')+')&select=ref_id,updated_at').catch(()=>[]);
 const base=supabaseConfig().url;
 return Object.fromEntries(rows.map(row=>[row.ref_id,imageUrl(base,'user',row.ref_id,Date.parse(row.updated_at))]));
}
