import {APP_BASE} from './support.js';
let refreshFlight;

// Ohne Zeitlimit bleibt die Oberfläche bei einem hängenden Netz ewig im
// Ladezustand. 25 Sekunden liegen über dem Serverlimit von 15 Sekunden für
// Datenbankaufrufe, sodass echte Antworten nicht abgeschnitten werden.
export const REQUEST_TIMEOUT_MS=25000;
// Die KI-Planung darf auf dem Server bis zu 105 Sekunden dauern (Vercel-Grenze
// 120 s). Mit dem kurzen Limit für Datenbankaufrufe wäre jede langsame
// Generierung clientseitig abgebrochen. Einzelne Aufrufe können das per
// timeoutMs überschreiben.
export const AI_REQUEST_TIMEOUT_MS=120000;

function requestSignal(callerSignal,timeoutMs=REQUEST_TIMEOUT_MS){
 const timeout=AbortSignal.timeout(timeoutMs);
 if(!callerSignal)return timeout;
 if(AbortSignal.any)return AbortSignal.any([callerSignal,timeout]);
 // Ältere Browser ohne AbortSignal.any: Das Zeitlimit greift dann nur, wenn
 // die aufrufende Stelle keins mitschickt.
 return callerSignal;
}

function timeoutError(){
 const error=Error('Die Anfrage dauert zu lange. Bitte Verbindung prüfen und erneut versuchen.');
 error.name='TimeoutError';
 return error;
}

async function request(url,options,callerSignal,timeoutMs){
 try{
  return await fetch(url,{...options,signal:requestSignal(callerSignal,timeoutMs)});
 }catch(error){
  // Ein Abbruch durch die aufrufende Stelle (etwa beim Verlassen der Seite)
  // ist kein Fehler und wird unverändert weitergereicht.
  if(callerSignal?.aborted)throw error;
  if(error?.name==='TimeoutError'||error?.name==='AbortError')throw timeoutError();
  throw error;
 }
}

export async function apiFetch(path,{workspaceId,body,method,signal,timeoutMs}={}){
  const send=()=>request(path,{method:method||(body===undefined?'GET':'POST'),credentials:'same-origin',headers:{'Content-Type':'application/json',...(workspaceId?{'x-workspace-id':workspaceId}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})},signal,timeoutMs);
  let response=await send();
  if(response.status===401&&!path.startsWith('/api/auth/')){
    // Die Erneuerung gehört keiner einzelnen Ansicht; sie bekommt ein eigenes
    // Zeitlimit und wird zwischen parallelen Anfragen geteilt.
    if(!refreshFlight)refreshFlight=request('/api/auth/refresh',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'}).finally(()=>{refreshFlight=null});
    if((await refreshFlight).ok)response=await send();
    if(response.status===401)window.dispatchEvent(new Event('taktelio:session-expired'));
  }
  const data=await response.json();
  if(!response.ok){const error=new Error(data.error||'Anfrage fehlgeschlagen.');error.status=response.status;error.code=data.code;throw error}
  return data;
}
export const storage={
 get(key,session=false){try{return (session?sessionStorage:localStorage).getItem(key)}catch{return null}},
 set(key,value,session=false){try{(session?sessionStorage:localStorage).setItem(key,value)}catch{}},
 remove(key,session=false){try{(session?sessionStorage:localStorage).removeItem(key)}catch{}}
};
let startup;
export function startSession(){
  if(!startup)startup=(async()=>{
    const query=new URLSearchParams(location.search),hash=new URLSearchParams(location.hash.slice(1));
    const invite=query.get('invite');
    if(invite&&/^[a-f0-9-]{72}$/.test(invite))storage.set('trainer-club-invite',invite,true);
    // Die Einladung muss auch einen Seitenaufruf ohne ?invite= überleben:
    // Nach der E-Mail-Bestätigung führt der Link zurück, ohne den Parameter.
    const storedInvite=storage.get('trainer-club-invite',true);
    const activeInvite=invite&&/^[a-f0-9-]{72}$/.test(invite)?invite:(storedInvite&&/^[a-f0-9-]{72}$/.test(storedInvite)?storedInvite:null);
    query.delete('invite');
    const recovery=hash.get('type')==='recovery'||query.get('flow')==='reset';
    // Strip tokens before any network operation; never persist them in browser storage.
    if(hash.has('error')){history.replaceState(null,'',location.pathname);return {user:null,recovery:false,error:'Dieser E-Mail-Link ist ungültig oder abgelaufen. Bitte einen neuen Link anfordern.'}}
    if(recovery)query.set('flow','reset');
    if(hash.has('access_token')||invite||recovery)history.replaceState(null,'',location.pathname+(query.size?'?'+query:'')+(hash.has('access_token')?'':location.hash));
    try{
      if(hash.has('access_token')){const callback=await apiFetch('/api/auth/callback',{body:{access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token'),type:hash.get('type')}});if(callback.recovery){history.replaceState(null,'',APP_BASE+'?flow=reset');return {user:null,recovery:true}}}
      if(recovery){await apiFetch('/api/auth/recovery-status');return {user:null,recovery:true}}
      else if(!hash.has('access_token'))try{await apiFetch('/api/auth/refresh',{body:{}})}catch(error){if(error.status!==401)throw error}
      const {user}=await apiFetch('/api/auth/me');return {user,recovery,invite:user?activeInvite:null};
    }catch(error){return {user:null,recovery:false,error:error.status===401?'':error.message}}
  })();
  return startup;
}
