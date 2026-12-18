import {supabaseConfig} from './config.mjs';
import {verifiedUser,authToken} from './auth.mjs';

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});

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

export async function accountApi(request){
 try{
  if(request.method!=='POST')return json({error:'Methode nicht erlaubt.'},405);
  if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Anfrage nicht erlaubt.'},403);
  const user=await verifiedUser(request);
  if(!user)return json({error:'Bitte anmelden.'},401);
  const raw=await request.text();
  if(raw.length>2000)return json({error:'Anfrage zu groß.'},413);
  let body={};try{body=JSON.parse(raw||'{}')}catch{return json({error:'Ungültige Anfrage.'},400)}
  const path=new URL(request.url).pathname;
  const ctx={request};

  if(path==='/api/account/transfer'){
   if(!/^[a-f0-9-]{36}$/.test(body.workspaceId||'')||!/^[a-f0-9-]{36}$/.test(body.userId||''))return json({error:'Bitte Verein und Person wählen.'},400);
   await query(ctx,'rpc/transfer_workspace_owner','POST',{wid:body.workspaceId,new_owner:body.userId});
   return json({ok:true});
  }

  if(path==='/api/account/delete'){
   if(body.confirm!==true)return json({error:'Bitte die Löschung bestätigen.'},400);
   await query(ctx,'rpc/soft_delete_account','POST',{});
   // Sitzung serverseitig beenden, damit der nächste Aufruf nicht wieder greift.
   await fetch(supabaseConfig().url+'/auth/v1/logout',{method:'POST',headers:{apikey:supabaseConfig().key,Authorization:'Bearer '+authToken(request),'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000)}).catch(()=>{});
   const response=json({ok:true});
   for(const name of ['access','refresh'])response.headers.append('Set-Cookie',`__Host-trainer-${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
   return response;
  }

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
