import {supabaseConfig} from './config.mjs';

// Anmeldung per E-Mail-Link für Spielerkonten.
//
// Der Worker fragt zuerst die Datenbank (public.player_login_gate), ob die
// Adresse einen Link bekommen darf und ob die Anfrage im Limit liegt. Erst
// danach wird der Link bei Supabase angefordert (POST /auth/v1/otp). Trainer-
// und Adminkonten erhalten hier keinen Link; für sie bleibt der Passwort-Login.
//
// Die Datenbank speichert nur Hashes (E-Mail mit Servergeheimnis gepeffert,
// IP ebenfalls). Klartextadressen und IPs werden weder gespeichert noch
// protokolliert.

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});

export const PLAYER_LINK_MESSAGES={
 sent:'Wir haben dir einen Anmeldelink geschickt. Öffne die E-Mail auf diesem oder einem anderen Gerät und tippe auf „Jetzt anmelden“. Schau auch in den Spam-Ordner.',
 invalidEmail:'Bitte eine gültige E-Mail-Adresse eingeben.',
 unknown:'Zu dieser E-Mail-Adresse gibt es noch kein Spieler-Konto. Öffne den Einladungslink von deinem Trainer oder frag ihn nach einer Einladung.',
 passwordOnly:'Für Trainer- und Adminkonten gilt die Anmeldung mit Passwort. Wechsle auf „Mit Passwort anmelden“.',
 inviteMismatch:'Diese E-Mail-Adresse passt nicht zur Einladung. Öffne den Einladungslink erneut oder frag deinen Trainer.',
 inviteInvalid:'Die Einladung ist abgelaufen oder wurde schon benutzt. Bitte deinen Trainer um eine neue Einladung.',
 tooManyRequests:'Gerade wurden zu viele E-Mails angefordert. Bitte warte ein paar Minuten und versuche es dann erneut.',
 unavailable:'Der Anmeldelink ist gerade nicht verfügbar. Bitte später erneut versuchen.',
 sendFailed:'Der Anmeldelink konnte nicht versendet werden. Bitte später erneut versuchen.',
 serviceUnreachable:'Anmeldedienst momentan nicht erreichbar.',
 playerLinkOnly:'Für Spielerkonten läuft die Anmeldung per E-Mail-Link. Bitte fordere auf der Anmeldeseite einen neuen Link an.',
 playerInvitePasswordRefused:'Spieler melden sich über den Anmeldelink per E-Mail an. Bitte nutze die Spieler-Anmeldung.',
 noPasswordForPlayers:'Für Spielerkonten ist kein Passwort vorgesehen. Bitte nutze den Anmeldelink per E-Mail.'
};

const EMAIL_PATTERN=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value){
 if(typeof value!=='string')return '';
 return value.trim().toLowerCase();
}

export function validEmail(email){
 return typeof email==='string'&&email.length>=3&&email.length<=254&&EMAIL_PATTERN.test(email);
}

// Erste Adresse aus dem Proxy-Header; ohne Header bleibt der gemeinsame Eimer
// 'unknown', damit die IP-Grenze auch ohne Header greift.
export function clientIp(request){
 const raw=(request.headers.get('x-forwarded-for')||'').split(',')[0].trim()||(request.headers.get('x-real-ip')||'').trim();
 return /^[0-9a-fA-F:.]{3,64}$/.test(raw)?raw:'unknown';
}

async function sha256Hex(value){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
 return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

export async function ipHash(ip,secret){
 return sha256Hex('player-ip:'+ip+':'+secret);
}

function retryMessage(seconds){
 const minutes=Math.max(1,Math.ceil((Number(seconds)||60)/60));
 return `Du hast in kurzer Zeit mehrere Links angefordert. Bitte warte etwa ${minutes} ${minutes===1?'Minute':'Minuten'} und versuche es dann erneut.`;
}

async function supabaseRpc(path,body){
 const {url,key}=supabaseConfig();
 return fetch(url+'/rest/v1/'+path,{method:'POST',headers:{['apikey']:key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
}

// POST /api/auth/player-link {email, invite?}
export async function playerLinkApi(request,env={}){
 try{
  if(request.method!=='POST')return json({error:'POST erforderlich'},405);
  if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Anfrage nicht erlaubt'},403);
  const raw=await request.text();
  if(raw.length>2000)return json({error:'Anfrage zu groß'},413);
  let body;
  try{body=JSON.parse(raw||'{}')}catch{return json({error:'Ungültige Anfrage.'},400)}
  if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Ungültige Anfrage.'},400);
  const email=normalizeEmail(body.email);
  if(!validEmail(email))return json({error:PLAYER_LINK_MESSAGES.invalidEmail,code:'invalid_email'},400);
  const invite=typeof body.invite==='string'&&body.invite.length<=100?body.invite:null;

  const secret=typeof env?.AI_LIMIT_SECRET==='string'?env.AI_LIMIT_SECRET.trim():'';
  if(!secret){
   console.error('player_login_unavailable',JSON.stringify({reason:'no_secret'}));
   return json({error:PLAYER_LINK_MESSAGES.unavailable,code:'unavailable'},503);
  }

  let gate;
  try{
   const r=await supabaseRpc('rpc/player_login_gate',{
    p_email:email,
    p_ip_hash:await ipHash(clientIp(request),secret),
    p_invite:invite,
    p_gate_secret:secret
   });
   if(!r.ok)throw Error('gate_status_'+r.status);
   gate=await r.json();
  }catch(error){
   console.error('player_login_gate_failed',JSON.stringify({reason:String(error?.message||error).slice(0,120)}));
   return json({error:PLAYER_LINK_MESSAGES.serviceUnreachable,code:'unavailable'},502);
  }
  const code=typeof gate?.code==='string'?gate.code:'unavailable';
  if(code==='invalid_email')return json({error:PLAYER_LINK_MESSAGES.invalidEmail,code},400);
  if(code==='rate_limited'){
   const retryAfter=Math.max(1,Number(gate.retry_after)||60);
   return json({error:retryMessage(retryAfter),code,retryAfter},429);
  }
  if(code==='unknown')return json({error:PLAYER_LINK_MESSAGES.unknown,code},404);
  if(code==='password_only')return json({error:PLAYER_LINK_MESSAGES.passwordOnly,code},403);
  if(code==='invite_mismatch')return json({error:PLAYER_LINK_MESSAGES.inviteMismatch,code},400);
  if(code==='invite_invalid')return json({error:PLAYER_LINK_MESSAGES.inviteInvalid,code},400);
  if(code!=='allowed_new'&&code!=='allowed_existing'){
   console.error('player_login_gate_unexpected',JSON.stringify({code}));
   return json({error:PLAYER_LINK_MESSAGES.unavailable,code:'unavailable'},503);
  }

  // Nach Klick auf den Link landet die Person wieder in der App. Eine gültige
  // Spieler-Einladung reist im Redirect mit, damit der Beitritt nicht verloren geht.
  const origin=new URL(request.url).origin;
  const redirect=origin+(gate.invite_ok===true&&invite?'/?invite='+encodeURIComponent(invite):'/');
  let otp;
  try{
   const {url,key}=supabaseConfig();
   otp=await fetch(url+'/auth/v1/otp?redirect_to='+encodeURIComponent(redirect),{
    method:'POST',
    headers:{['apikey']:key,'Content-Type':'application/json'},
    body:JSON.stringify({email,create_user:code==='allowed_new'}),
    signal:AbortSignal.timeout(15000)
   });
  }catch(error){
   console.error('player_otp_failed',JSON.stringify({reason:String(error?.message||error).slice(0,120)}));
   return json({error:PLAYER_LINK_MESSAGES.sendFailed,code:'send_failed'},502);
  }
  if(!otp.ok){
   let errorCode='';
   try{const detail=await otp.json();errorCode=typeof detail?.error_code==='string'?detail.error_code:(typeof detail?.code==='string'?detail.code:'')}catch{}
   if(otp.status===429)return json({error:PLAYER_LINK_MESSAGES.tooManyRequests,code:'rate_limited'},429);
   if(otp.status===400||otp.status===422){
    if(/email_address_invalid|validation_failed/.test(errorCode))return json({error:PLAYER_LINK_MESSAGES.invalidEmail,code:'invalid_email'},400);
   }
   console.error('player_otp_failed',JSON.stringify({status:otp.status,errorCode:errorCode.slice(0,60)}));
   return json({error:PLAYER_LINK_MESSAGES.sendFailed,code:'send_failed'},502);
  }
  return json({ok:true,message:PLAYER_LINK_MESSAGES.sent});
 }catch{
  return json({error:PLAYER_LINK_MESSAGES.serviceUnreachable,code:'unavailable'},502);
 }
}

// Prüft mit dem Sitzungstoken, ob ein Konto ausschließlich Spielerrollen hat.
// Nur dann wird der Passwort-Login bzw. das Setzen eines Passworts abgelehnt.
// Kein Treffer oder ein Fehler bei der Abfrage blockiert niemanden.
export async function onlyPlayerRole(accessToken){
 if(typeof accessToken!=='string'||!accessToken)return false;
 try{
  const {url,key}=supabaseConfig();
  const r=await fetch(url+'/rest/v1/memberships?select=role',{headers:{['apikey']:key,Authorization:'Bearer '+accessToken},signal:AbortSignal.timeout(10000)});
  if(!r.ok)return false;
  const rows=await r.json();
  return Array.isArray(rows)&&rows.length>0&&rows.every(row=>row?.role==='player');
 }catch{return false}
}

// Rolle einer Einladung für den Registrierungs-Schutz: Spieler-Einladungen
// dürfen nicht über das Passwort-Formular angenommen werden.
export async function invitationRole(token){
 try{
  const {url,key}=supabaseConfig();
  const r=await fetch(url+'/rest/v1/rpc/public_invitation_preview',{method:'POST',headers:{['apikey']:key,'Content-Type':'application/json'},body:JSON.stringify({invite_token:token}),signal:AbortSignal.timeout(10000)});
  if(!r.ok)return null;
  const data=await r.json();
  return typeof data?.role==='string'?data.role:null;
 }catch{return null}
}
