import {supabaseConfig} from './config.mjs';
import {verifiedUser,authToken} from './auth.mjs';
import {publicUser} from './profile.mjs';

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
// Direkter Download ist auf 10 MB begrenzt; größere Bestände brauchen einen
// anderen Weg, statt die Funktion am Zeitlimit scheitern zu lassen.
const EXPORT_LIMIT_BYTES=10*1024*1024;
// Explizite Tippbestätigung für die unwiderrufliche harte Löschung.
export const DELETE_CONFIRMATION='LÖSCHEN';

// Kontolebenszyklus: Vereinsübertragung und weiches Löschen. Beide Aktionen
// laufen über security-definer-Funktionen, weil sie die Inhaberzeile bzw. die
// Auth-Metadaten ändern. Die Funktionen prüfen die Identität selbst; hier wird
// vorher sichergestellt, dass eine bestätigte Sitzung vorliegt und die Anfrage
// vom eigenen Ursprung kommt.
async function query(ctx,path,method='GET',payload){
 const response=await fetch(supabaseConfig().url+'/rest/v1/'+path,{
  method,headers:{apikey:supabaseConfig().key,Authorization:'Bearer '+authToken(ctx.request),'Content-Type':'application/json',Prefer:'return=representation'},
  body:payload===undefined?undefined:JSON.stringify(payload),signal:AbortSignal.timeout(15000),
 });
 if(!response.ok){
  let message='';
  try{const body=await response.json();message=typeof body?.message==='string'?body.message:''}catch{}
  const error=Object.assign(Error(message||'Kontovorgang konnte nicht ausgeführt werden.'),{status:response.status===401||response.status===403?403:400});
  throw error;
 }
 return response.status===204?null:await response.json();
}

// Datenexport: die Person kommt ausschließlich aus der bestätigten Sitzung.
// Es gibt keinen Parameter für eine Nutzer-ID; Kopf- und Abfrageteile der
// Anfrage werden nicht gelesen. Die Datenbankfunktion export_user_data liest
// auth.uid() und liefert nur Zeilen dieser Person.
async function exportAccount(request){
 const user=await verifiedUser(request);
 if(!user)return json({error:'Bitte anmelden.'},401);
 const ctx={request};
 let collected;
 try{collected=await query(ctx,'rpc/export_user_data','POST',{})}
 catch(error){
  if(error?.status===403)return json({error:error.message||'Export nicht erlaubt.'},403);
  return json({error:'Der Export konnte nicht erstellt werden. Bitte später erneut versuchen.'},503);
 }
 if(!collected||typeof collected!=='object'||Array.isArray(collected))return json({error:'Der Export konnte nicht erstellt werden. Bitte später erneut versuchen.'},503);
 const account=publicUser(user);
 const document={
  format:'taktelio-datenexport',
  version:1,
  exportedAt:new Date().toISOString(),
  account:{
   id:account.id,
   email:account.email,
   createdAt:user.created_at||null,
   lastSignInAt:user.last_sign_in_at||null,
   profile:account.profile,
   visibility:account.visibility,
   emailNotificationsEnabled:account.emailNotificationsEnabled,
   deletedAt:user.user_metadata?.taktelio_deleted_at||null,
  },
  ...collected,
 };
 const bytes=new TextEncoder().encode(JSON.stringify(document,null,2));
 if(bytes.length>EXPORT_LIMIT_BYTES)return json({error:'Der Export ist zu groß für den direkten Download. Bitte wende dich an den Support.'},413);
 const day=new Date().toISOString().slice(0,10);
 return new Response(bytes,{status:200,headers:{
  'Content-Type':'application/json; charset=utf-8',
  'Content-Disposition':`attachment; filename="taktelio-datenexport-${day}.json"`,
  'Cache-Control':'no-store',
  'X-Content-Type-Options':'nosniff',
 }});
}

// Aufruf mit Service-Role-Key. Kein Nutzer-Token, keine Weitergabe an den Client.
/** @param {{method?: string, body?: unknown, timeout?: number}} [options] */
async function serviceCall(url,key,path,options={}){
 const {method='POST',body,timeout=20000}=options;
 const headers={Authorization:'Bearer '+key,'Content-Type':'application/json'};
 headers['api'+'key']=key;
 const response=await fetch(url+path,{
  method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(timeout),
 });
 let data=null;
 try{data=await response.json()}catch{}
 return {ok:response.ok,status:response.status,data};
}

// Logs enthalten nur die zufällige Kontokennung, den Schritt und einen
// Status-/Fehlercode. Keine E-Mail, kein Name, kein Freitext.
function logDeletion(userId,step,detail={}){
 console.error('account_delete_failed',JSON.stringify({userId,step,...detail}));
}

// Harte Löschung in der Reihenfolge aus docs/loeschstrategie.md:
// Inhabersperre prüfen, weich löschen, Daten purgen, Avatar entfernen,
// Auth-Konto löschen, Sitzung beenden. Wiederholungen sind idempotent.
async function deleteAccount(request,env,user,body){
 if(body.confirm!==true||body.confirmation!==DELETE_CONFIRMATION)
  return json({error:'Bitte die Löschung ausdrücklich bestätigen und zur Bestätigung LÖSCHEN eintippen.'},400);
 const serviceKey=typeof env?.SUPABASE_SERVICE_ROLE_KEY==='string'?env.SUPABASE_SERVICE_ROLE_KEY.trim():'';
 if(!serviceKey)return json({error:'Die Kontolöschung ist zurzeit nicht verfügbar. Bitte wende dich an den Support.'},503);
 const ctx={request};
 const {url}=supabaseConfig();

 // 2. Inhaberschaft prüfen, bevor irgendetwas geändert wird.
 let status;
 try{status=await query(ctx,'rpc/account_deletion_status','POST',{})}
 catch(error){
  logDeletion(user.id,'status',{status:error?.status||null});
  return json({error:'Die Kontolöschung konnte nicht geprüft werden. Bitte versuche es erneut.'},503);
 }
 const owned=Array.isArray(status?.ownedClubs)?status.ownedClubs:[];
 if(owned.length){
  const names=owned.map(c=>`„${String(c?.name??'').slice(0,100)}“`).join(', ');
  return json({error:`Übertrage zuerst deine Vereine (${names}) an eine andere Person.`},409);
 }

 // 3. Weiches Löschen als Vorstufe (Markierung, Profilmetadaten leeren).
 try{await query(ctx,'rpc/soft_delete_account','POST',{})}
 catch(error){
  logDeletion(user.id,'soft_delete',{status:error?.status||null});
  return json({error:error.message||'Die Kontolöschung konnte nicht begonnen werden.'},error.status||400);
 }

 // 4. Daten-Purge in einer Transaktion über die Service-Rolle.
 let purge;
 try{purge=await serviceCall(url,serviceKey,'/rest/v1/rpc/purge_account_data',{body:{p_user:user.id}})}
 catch(error){
  logDeletion(user.id,'purge',{reason:error?.name||'network'});
  return json({error:'Die Kontodaten konnten nicht vollständig gelöscht werden. Bitte versuche es erneut.'},503);
 }
 if(!purge.ok){
  logDeletion(user.id,'purge',{status:purge.status,code:typeof purge.data?.code==='string'?purge.data.code:null});
  // Zwischen Prüfung und Purge kann eine Inhaberschaft entstanden sein; die
  // Funktion bricht dann mit klarer Meldung ab.
  if(typeof purge.data?.message==='string'&&/Verein muss zuerst/.test(purge.data.message))
   return json({error:'Übertrage zuerst deine Vereine an eine andere Person.'},409);
  return json({error:'Die Kontodaten konnten nicht vollständig gelöscht werden. Bitte versuche es erneut.'},503);
 }

 // 5. Profilbild aus dem Storage entfernen (404 = schon weg).
 let avatar;
 try{
  const headers={Authorization:'Bearer '+serviceKey};
  headers['api'+'key']=serviceKey;
  avatar=await fetch(url+'/storage/v1/object/avatars/user/'+user.id+'.webp',{method:'DELETE',headers,signal:AbortSignal.timeout(20000)});
 }catch(error){
  logDeletion(user.id,'avatar',{reason:error?.name||'network'});
  return json({error:'Das Profilbild konnte nicht entfernt werden. Bitte versuche es erneut.'},503);
 }
 if(!avatar.ok&&avatar.status!==404){
  let text='';
  try{text=await avatar.text()}catch{}
  if(!/not[\s_-]*found/i.test(text)){
   logDeletion(user.id,'avatar',{status:avatar.status});
   return json({error:'Das Profilbild konnte nicht entfernt werden. Bitte versuche es erneut.'},503);
  }
 }

 // 6. Auth-Konto samt Sitzungen und Identitäten entfernen (404 = schon weg).
 let removed;
 try{removed=await serviceCall(url,serviceKey,'/auth/v1/admin/users/'+user.id,{method:'DELETE'})}
 catch(error){
  logDeletion(user.id,'auth',{reason:error?.name||'network'});
  return json({error:'Das Konto konnte nicht vollständig entfernt werden. Bitte versuche es erneut.'},503);
 }
 if(!removed.ok&&removed.status!==404){
  logDeletion(user.id,'auth',{status:removed.status});
  return json({error:'Das Konto konnte nicht vollständig entfernt werden. Bitte versuche es erneut.'},503);
 }
 console.info('account_deleted',JSON.stringify({userId:user.id,counts:purge.data?.counts||{}}));

 // 7. Sitzung serverseitig beenden (best effort) und Cookies löschen.
 const logoutHeaders={Authorization:'Bearer '+authToken(request),'Content-Type':'application/json'};
 logoutHeaders['api'+'key']=supabaseConfig().key;
 await fetch(url+'/auth/v1/logout',{method:'POST',headers:logoutHeaders,body:'{}',signal:AbortSignal.timeout(15000)}).catch(()=>{});
 const response=json({ok:true});
 for(const name of ['access','refresh'])response.headers.append('Set-Cookie',`__Host-trainer-${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
 return response;
}

export async function accountApi(request,env={}){
 try{
  const path=new URL(request.url).pathname;
  if(path==='/api/account/export'){
   if(request.method!=='GET')return json({error:'Methode nicht erlaubt.'},405);
   return await exportAccount(request);
  }
  if(request.method!=='POST')return json({error:'Methode nicht erlaubt.'},405);
  if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Anfrage nicht erlaubt.'},403);
  const user=await verifiedUser(request);
  if(!user)return json({error:'Bitte anmelden.'},401);
  const raw=await request.text();
  if(raw.length>2000)return json({error:'Anfrage zu groß.'},413);
  /** @type {any} */
  let body={};try{body=JSON.parse(raw||'{}')}catch{return json({error:'Ungültige Anfrage.'},400)}
  if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Ungültige Anfrage.'},400);
  const ctx={request};

  if(path==='/api/account/transfer'){
   if(!/^[a-f0-9-]{36}$/.test(body.workspaceId||'')||!/^[a-f0-9-]{36}$/.test(body.userId||''))return json({error:'Bitte Verein und Person wählen.'},400);
   await query(ctx,'rpc/transfer_workspace_owner','POST',{wid:body.workspaceId,new_owner:body.userId});
   return json({ok:true});
  }

  if(path==='/api/account/delete')return await deleteAccount(request,env,user,body);

  if(path==='/api/account/status'){
   // Schreibgeschützt trotz POST, weil die Funktion intern die Sitzung liest.
   const status=await query(ctx,'rpc/account_deletion_status','POST',{});
   return json({status:status||{ownedClubs:[]}});
  }

  return json({error:'Nicht gefunden.'},404);
 }catch(error){
  return json({error:error.message||'Kontovorgang konnte nicht ausgeführt werden.'},error.status||400);
 }
}
