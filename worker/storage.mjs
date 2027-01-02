import {supabaseConfig} from './config.mjs';
import {normalizeRecord} from '../shared/training-plan.mjs';
import {INTENSITIES,EXERCISE_TEXT_LIMITS} from '../shared/exercise-schema.mjs';
import {profileName} from './profile.mjs';
import {verifiedUser,authToken} from './auth.mjs';
import {notifyClubInvitation} from './event-mail.mjs';
import {APP_BASE} from '../shared/app-paths.mjs';
import {can,workspaceAccess,ASSIGNABLE_PERMISSIONS} from '../shared/permissions.mjs';
import {socialImageUrl} from '../shared/social.mjs';
import {loadAccess} from './permissions.mjs';
const dbJson=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export async function cloudContext(request,requireWorkspace=true){const user=await verifiedUser(request);if(!user)throw Error('Bitte anmelden.');const ctx={user,headers:{apikey:supabaseConfig().key,Authorization:'Bearer '+authToken(request),'Content-Type':'application/json'}};if(!requireWorkspace)return ctx;const wid=request.headers.get('x-workspace-id');if(!/^[a-f0-9-]{36}$/.test(wid||''))throw Error('Bitte zuerst deinen Verein einrichten.');const rows=await cloudQuery(ctx,'memberships?workspace_id=eq.'+wid+'&user_id=eq.'+user.id+'&select=role');if(!rows.length)throw Error('Kein Zugriff auf diesen Verein.');ctx.workspaceId=wid;ctx.role=rows[0].role;return ctx}
export async function cloudQuery(ctx,path,method='GET',payload,prefer='return=representation'){const r=await fetch(supabaseConfig().url+'/rest/v1/'+path,{method,headers:{...ctx.headers,Prefer:prefer},body:payload===undefined?undefined:JSON.stringify(payload),signal:AbortSignal.timeout(15000)});if(!r.ok){let reason={};try{const body=await r.json();reason={code:typeof body?.code==='string'?body.code:undefined,reason:typeof body?.message==='string'?body.message.slice(0,120):undefined}}catch{}const error=Object.assign(Error('Daten konnten nicht geladen oder gespeichert werden.'),{upstream:{status:r.status,table:path.split('?')[0].replace(/^rpc\//,'rpc '),...reason}});throw error}return r.status===204?null:await r.json()}
// Der Grund eines abgelehnten Datenbankzugriffs ist für den Aufrufer nicht hilfreich,
// für die Fehlersuche aber entscheidend: Er wird protokolliert und als kurzer Code
// mitgegeben, damit eine Meldung zuordenbar bleibt.
export function upstreamDetail(error){
 if(!error?.upstream)return '';
 const {status,code}=error.upstream;
 return ` (${status}${code?' '+code:''})`;
}
// Übungen kommen aus dem gemeinsamen Katalog (workspace_id null) und aus den
// eigenen Vereinsübungen; maßgeblich ist allein das payload.
export async function loadCatalog(ctx){let result=[];for(let offset=0;offset<10000;offset+=500){const rows=await cloudQuery(ctx,'exercises?select=id,payload,workspace_id,created_by&or=(workspace_id.is.null,workspace_id.eq.'+ctx.workspaceId+')&order=id&limit=500&offset='+offset);result.push(...rows.map(x=>({...x.payload,id:x.id,scope:x.workspace_id?'workspace':'global',mine:Boolean(x.workspace_id)&&x.created_by===ctx.user.id})));if(rows.length<500)break}return result}
export async function cloudCatalog(request){return loadCatalog(await cloudContext(request))}
export async function workspaceApi(request){try{const ctx=await cloudContext(request,false);if(request.method==='GET'){const [clubs,memberships]=await Promise.all([cloudQuery(ctx,'workspaces?select=id,name,tier,owner_id&order=created_at'),cloudQuery(ctx,'memberships?user_id=eq.'+ctx.user.id+'&select=workspace_id,role')]);const roles=Object.fromEntries((memberships||[]).map(m=>[m.workspace_id,m.role]));return dbJson({workspaces:clubs.map(w=>({...w,role:roles[w.id]||null}))})}if(request.method!=='POST')return dbJson({error:'Methode nicht erlaubt'},405);if(request.headers.get('origin')!==new URL(request.url).origin)return dbJson({error:'Anfrage nicht erlaubt'},403);const raw=await request.text();if(raw.length>1000)return dbJson({error:'Anfrage zu groß'},413);const b=JSON.parse(raw);if(typeof b.name!=='string'||b.name.trim().length<2||b.name.length>100)return dbJson({error:'Name: 2 bis 100 Zeichen'},400);const id=await cloudQuery(ctx,'rpc/create_workspace','POST',{workspace_name:b.name});return dbJson({id})}catch(e){return dbJson({error:e.message},403)}}
// Prüft eine eigene Übung und nennt den ersten konkreten Fehler in Klartext,
// damit die Oberfläche ihn am richtigen Feld anzeigen kann.
export function exerciseProblem(e){
 if(!e||typeof e!=='object')return 'Die Übung fehlt.';
 if(typeof e.title!=='string'||!e.title.trim()||e.title.length>200)return 'Bitte einen Titel mit höchstens 200 Zeichen angeben.';
 if(typeof e.topic!=='string'||!e.topic.trim()||e.topic.length>200)return 'Bitte einen Schwerpunkt mit höchstens 200 Zeichen angeben.';
 if(!['Einstieg','Hauptteil','Spielform','Abschluss'].includes(e.phase))return 'Bitte eine Phase wählen: Einstieg, Hauptteil, Spielform oder Abschluss.';
 if(!Number.isInteger(e.ageMin)||!Number.isInteger(e.ageMax)||e.ageMin<5||e.ageMax>18||e.ageMin>e.ageMax)return 'Alter: „von“ darf nicht größer als „bis“ sein, beide zwischen 5 und 18 Jahren.';
 if(!Number.isInteger(e.playersMin)||!Number.isInteger(e.playersMax)||e.playersMin<1||e.playersMax>40||e.playersMin>e.playersMax)return 'Personen pro Feld: „von“ darf nicht größer als „bis“ sein, beide zwischen 1 und 40.';
 if(!Number.isInteger(e.duration)||e.duration<1||e.duration>120)return 'Die Dauer muss zwischen 1 und 120 Minuten liegen.';
 if(typeof e.organization!=='string'||!e.organization.trim()||e.organization.length>2000)return 'Bitte den Aufbau mit höchstens 2000 Zeichen angeben.';
 if(!['fieldSize','materials','easier','harder'].every(k=>typeof e[k]==='string'&&e[k].length<=2000))return 'Fläche, Material, Leichter und Schwerer dürfen je höchstens 2000 Zeichen lang sein.';
 if(!Array.isArray(e.steps)||!e.steps.length||e.steps.length>20||!e.steps.every(s=>typeof s==='string'&&s.length<=2000)||!e.steps.some(s=>s.trim()))return 'Für den Ablauf braucht die Übung mindestens einen Schritt mit höchstens 2000 Zeichen.';
 if(!Array.isArray(e.coaching)||!e.coaching.length||e.coaching.length>20||!e.coaching.every(s=>typeof s==='string'&&s.length<=2000))return 'Coachingpunkte brauchen mindestens einen Eintrag mit höchstens 2000 Zeichen.';
 if(typeof e.learningGoal!=='string'||e.learningGoal.trim().length<EXERCISE_TEXT_LIMITS.learningGoal[0]||e.learningGoal.length>EXERCISE_TEXT_LIMITS.learningGoal[1])return 'Lernziel: 5 bis 300 Zeichen.';
 if(typeof e.successCriteria!=='string'||e.successCriteria.trim().length<EXERCISE_TEXT_LIMITS.successCriteria[0]||e.successCriteria.length>EXERCISE_TEXT_LIMITS.successCriteria[1]||!/\d/.test(e.successCriteria))return 'Erfolgskriterium: 12 bis 300 Zeichen mit mindestens einer Zahl.';
 if(!INTENSITIES.includes(e.intensity))return 'Intensität: niedrig, mittel oder hoch.';
 if(typeof e.workRest!=='string'||e.workRest.trim().length<EXERCISE_TEXT_LIMITS.workRest[0]||e.workRest.length>EXERCISE_TEXT_LIMITS.workRest[1])return 'Belastung und Erholung: 3 bis 300 Zeichen.';
 if(!e.diagram||typeof e.diagram!=='object'||Array.isArray(e.diagram)||!Array.isArray(e.diagram.objects)||!Array.isArray(e.diagram.arrows))return 'Bitte eine Skizze mit gültigem Diagramm angeben.';
 return '';
}
export function validExercise(e){return !exerciseProblem(e)}
const PLAN_PAGE_SIZE=50;
const planRecord=(ctx,row)=>({id:row.id,payload:row.payload,created_at:row.created_at,updated_at:row.updated_at,team_id:row.team_id??null,created_by:row.created_by,teamName:row.team_name||row.teams?.name||null,mine:row.created_by===ctx.user.id});
// GET /api/storage?q=...&offset=... listet sichtbare Einheiten. ?q= filtert
// serverseitig case-insensitiv über Titel, Zusammenfassung, Trainingsziel,
// Altersgruppe und Mannschaft (rpc/search_training_plans); leer oder fehlend
// bedeutet: alle. Filter, Sortierung (updated_at absteigend) und Seitenfenster
// liegen in derselben Datenbankfunktion, damit nextOffset auch bei aktiver
// Suche zur nächsten Seite passt.
async function listTrainingPlans(ctx,url){
 // GET /api/storage?id=<uuid> lädt genau eine sichtbare Einheit, etwa beim
 // Öffnen aus einem Termin. Die Rechte prüfen die RLS-Policies wie beim Listen.
 const id=url.searchParams.get('id');
 if(id!==null){
  if(!/^[a-f0-9-]{36}$/.test(id))return dbJson({error:'Ungültige ID'},400);
  const rows=await cloudQuery(ctx,'training_plans?id=eq.'+id+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,payload,created_at,updated_at,team_id,created_by,teams(name)');
  return dbJson({records:(rows||[]).map(row=>planRecord(ctx,row)),nextOffset:null});
 }
 const offset=Math.max(0,Math.min(100000,Number(url.searchParams.get('offset'))||0));
 const search=url.searchParams.get('q')||'';
 const rows=await cloudQuery(ctx,'rpc/search_training_plans','POST',{wid:ctx.workspaceId,search,page_offset:offset,page_limit:PLAN_PAGE_SIZE});
 const records=(rows||[]).map(row=>planRecord(ctx,row));
 // total_count kommt aus der Fensterfunktion der Datenbankfunktion; nur eine
 // Seite mit Treffern kennt die Gesamtzahl, die leere Folgeseite nicht.
 const total=records.length?Number(rows[0].total_count??records.length):offset===0?0:null;
 return dbJson({records,nextOffset:records.length===PLAN_PAGE_SIZE?offset+PLAN_PAGE_SIZE:null,total});
}
// POST /api/storage {action:'duplicate',id} → {record}; nur im aktiven Verein.
// Die neue ID gehört der Einheit. Blöcke haben keine eigene ID;
// sourceExerciseId verweist weiterhin auf dieselbe Übung.
// Die Kopie gehört dem angemeldeten Nutzer, ist privat (keine Mannschafts-
// freigabe) und erhält einen neuen Namen ("Name (Kopie)", "Name (Kopie 2)" …).
// rpc/duplicate_training_plan liest und schreibt in einer Transaktion; alle
// Blöcke stecken im selben payload, daher gibt es keine halbe Kopie. Die
// Blockinhalte bleiben unverändert, das Original wird nicht angefasst. Kein
// KI-Aufruf und kein Kontingent: dieser Pfad spricht nur die Datenbank an.
async function duplicateTrainingPlan(ctx,b){
 if(!/^[a-f0-9-]{36}$/.test(b.id||''))return dbJson({error:'Ungültige ID'},400);
 // Bei mehreren Mitgliedschaften umfasst RLS auch sichtbare Pläne anderer Vereine.
 const source=await cloudQuery(ctx,'training_plans?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId+'&select=id');
 if(source.length){
  try{
   const rows=await cloudQuery(ctx,'rpc/duplicate_training_plan','POST',{plan_id:b.id});
   if(rows?.length)return dbJson({record:planRecord(ctx,rows[0])});
  }catch(e){if(e.upstream?.code!=='P0002')throw e}
 }
 return dbJson({error:'Diese Einheit ist nicht mehr vorhanden.'},404);
}
export async function storageApi(request){try{const ctx=await cloudContext(request);if(request.method==='GET')return await listTrainingPlans(ctx,new URL(request.url));if(request.method!=='POST')return dbJson({error:'Methode nicht erlaubt'},405);if(request.headers.get('origin')!==new URL(request.url).origin)return dbJson({error:'Anfrage nicht erlaubt'},403);const raw=await request.text();if(raw.length>100000)return dbJson({error:'Einheit zu groß'},413);const b=JSON.parse(raw);if(b.action==='save'){const payload=normalizeRecord(b.payload);if(!payload)return dbJson({error:'Ungültige Einheit. Bitte Trainingsvorgaben und vollständige Übungen prüfen.'},400);delete payload.id;delete payload.created_at;delete payload.updated_at;
 // Mannschaftsfreigabe: Nur wer die Mannschaft betreut (oder Administrator ist)
 // darf die Einheit dort sichtbar machen. Ohne Mannschaft bleibt sie privat.
 let teamId=null;
 if(b.teamId!==undefined&&b.teamId!==null){
  if(!/^[a-f0-9-]{36}$/.test(b.teamId||''))return dbJson({error:'Ungültige Mannschaft.'},400);
  const team=await cloudQuery(ctx,'teams?id=eq.'+b.teamId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id');
  if(!team.length)return dbJson({error:'Mannschaft nicht gefunden.'},400);
  if(!can(await loadAccess(ctx),'plans.share',b.teamId))return dbJson({error:'Nur Trainer dieser Mannschaft können die Einheit für die Mannschaft freigeben.'},403);
  teamId=b.teamId;
 }
 if(b.id!==undefined&&b.id!==null){if(!/^[a-f0-9-]{36}$/.test(b.id||''))return dbJson({error:'Ungültige ID'},400);const rows=await cloudQuery(ctx,'training_plans?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId,'PATCH',{payload,team_id:teamId});if(!rows.length)return dbJson({error:'Diese Einheit ist nicht mehr vorhanden. Bitte erneut speichern.'},404);return dbJson({record:rows[0]})}const rows=await cloudQuery(ctx,'training_plans','POST',{workspace_id:ctx.workspaceId,created_by:ctx.user.id,payload,team_id:teamId});return dbJson({record:rows[0]})}if(b.action==='delete'){if(!/^[a-f0-9-]{36}$/.test(b.id||''))return dbJson({error:'Ungültige ID'},400);await cloudQuery(ctx,'training_plans?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId,'DELETE');return dbJson({ok:true})}if(b.action==='duplicate')return await duplicateTrainingPlan(ctx,b);if(b.action==='saveExercise'){const e=b.exercise;const problem=exerciseProblem(e);if(problem)return dbJson({error:problem},400);
 if(b.id!==undefined&&b.id!==null){
  // Bearbeiten: nur eigene Vereinsübungen. Kennung, Version und Erstelldatum bleiben erhalten.
  if(!/^ex-[a-f0-9]{24}$/.test(b.id||''))return dbJson({error:'Ungültige Übung.'},400);
  const rows=await cloudQuery(ctx,'exercises?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,payload,created_by');
  if(!rows.length)return dbJson({error:'Diese Übung ist nicht mehr vorhanden.'},404);
  if(rows[0].created_by!==ctx.user.id)return dbJson({error:'Nur die erstellende Person kann diese Übung bearbeiten.'},403);
  const before=rows[0].payload||{};
  const payload={...e,id:b.id,version:before.version||1,createdAt:before.createdAt};
  await cloudQuery(ctx,'exercises?id=eq.'+b.id,'PATCH',{payload});
  return dbJson({exercise:payload});
 }

 // Gleicher Inhalt im selben Verein ergibt dieselbe ID: Ein doppeltes Anlegen
 // überschreibt nichts, sondern liefert den vorhandenen Entwurf zurück.
 const fingerprint=JSON.stringify([ctx.workspaceId,e.title,e.topic,e.phase,e.ageMin,e.ageMax,e.playersMin,e.playersMax,e.duration,e.organization,e.steps,e.coaching]);
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fingerprint)))).map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,24);
 const id='ex-'+digest;
 const existing=await cloudQuery(ctx,'exercises?id=eq.'+id+'&select=payload');
 if(existing.length)return dbJson({exercise:existing[0].payload,existing:true});
 const payload={...e,id,version:1,createdAt:new Date().toISOString().slice(0,10)};
 await cloudQuery(ctx,'exercises','POST',{id,payload,workspace_id:ctx.workspaceId,created_by:ctx.user.id});
 return dbJson({exercise:payload})}
if(b.action==='deleteExercise'){
 if(!/^ex-[a-f0-9]{24}$/.test(b.id||''))return dbJson({error:'Ungültige Übung.'},400);
 const rows=await cloudQuery(ctx,'exercises?id=eq.'+b.id+'&workspace_id=eq.'+ctx.workspaceId+'&select=id,created_by');
 if(!rows.length)return dbJson({error:'Diese Übung ist nicht mehr vorhanden.'},404);
 if(rows[0].created_by!==ctx.user.id)return dbJson({error:'Nur die erstellende Person kann diese Übung löschen.'},403);
 await cloudQuery(ctx,'exercises?id=eq.'+b.id,'DELETE');
 return dbJson({ok:true});
}
if(b.action==='adopt'){const e=b.payload;const problem=exerciseProblem(e);if(problem)return dbJson({error:problem},400);const fingerprint=JSON.stringify([ctx.workspaceId,e.title,e.steps,e.organization]);const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fingerprint)))).map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,24);const id='ex-'+digest;const existing=await cloudQuery(ctx,'exercises?id=eq.'+id+'&select=payload');if(existing.length)return dbJson({exercise:existing[0].payload,existing:true});const payload={...e,id,version:1,createdAt:new Date().toISOString().slice(0,10)};await cloudQuery(ctx,'exercises','POST',{id,payload,workspace_id:ctx.workspaceId,created_by:ctx.user.id});return dbJson({exercise:payload})}return dbJson({error:'Ungültige Aktion'},400)}catch(e){return dbJson({error:e.message||'Speichern fehlgeschlagen'},403)}}

export async function clubApi(request){
 try{
  const path=new URL(request.url).pathname;
  if(request.method!=='GET'&&request.method!=='POST')return dbJson({error:'Methode nicht erlaubt'},405);
  if(request.method==='POST'&&request.headers.get('origin')!==new URL(request.url).origin)return dbJson({error:'Anfrage nicht erlaubt'},403);
  let b={};if(request.method==='POST'){const raw=await request.text();if(raw.length>3000)return dbJson({error:'Anfrage zu groß'},413);b=JSON.parse(raw)}
  if(path==='/api/club/preview'&&request.method==='POST'){
   if(typeof b.token!=='string'||!/^[a-f0-9-]{72}$/.test(b.token))return dbJson({error:'Ungültiger Einladungslink.'},400);
   const ctx=await cloudContext(request,false);
   const invitation=await cloudQuery(ctx,'rpc/preview_club_invitation','POST',{invite_token:b.token});
   if(!invitation)return dbJson({error:'Einladung abgelaufen, widerrufen, bereits verwendet oder für eine andere E-Mail-Adresse bestimmt.'},404);
   return dbJson({invitation});
  }
  if(path==='/api/club/accept'&&request.method==='POST'){
   if(typeof b.token!=='string'||!/^[a-f0-9-]{72}$/.test(b.token))return dbJson({error:'Ungültiger Einladungslink.'},400);
   const ctx=await cloudContext(request,false);
   try{const id=await cloudQuery(ctx,'rpc/accept_club_invitation','POST',{invite_token:b.token});return dbJson({id})}catch{return dbJson({error:'Einladung abgelaufen, widerrufen oder für eine andere E-Mail-Adresse bestimmt. Bitte mit der eingeladenen Adresse anmelden.'},403)}
  }
  const ctx=await cloudContext(request),admin=can(workspaceAccess(ctx.role),'club.manage');
  if(request.method==='GET'&&path==='/api/club'){
   const clubs=await cloudQuery(ctx,'workspaces?id=eq.'+ctx.workspaceId+'&select=id,name,tier');
   const select='club_invitations?workspace_id=eq.'+ctx.workspaceId+'&select=id,email,role,team_id,created_at,expires_at,accepted_at,revoked_at&order=created_at.desc&limit=100';
   const [members,invitations,memberTeams,logoRows]=await Promise.all([
    admin?cloudQuery(ctx,'rpc/club_members','POST',{wid:ctx.workspaceId}):[],
    admin?cloudQuery(ctx,select):can(workspaceAccess(ctx.role),'invite.own')?cloudQuery(ctx,select+'&created_by=eq.'+ctx.user.id):[],
    admin?cloudQuery(ctx,'rpc/club_member_teams','POST',{wid:ctx.workspaceId}):[],
    cloudQuery(ctx,'social_logos?workspace_id=eq.'+ctx.workspaceId+'&kind=eq.club&select=storage_path,updated_at&limit=1').catch(()=>[]),
   ]);
   const logoRow=logoRows?.[0]||null;
   const logo=logoRow?socialImageUrl(supabaseConfig().url,logoRow.storage_path,Date.parse(logoRow.updated_at)):null;
   return dbJson({club:clubs[0],role:ctx.role,members,invitations,memberTeams,logo});
  }
  // Trainer dürfen ausschließlich Spieler für eine ihrer Mannschaften einladen.
  // Einladungen mit Trainerrolle bleiben Vereinsadministratoren vorbehalten.
  if(path==='/api/club/invite'&&request.method==='POST'){
   const role=b.role==='player'?'player':'trainer';
   if(role==='trainer'&&!can(workspaceAccess(ctx.role),'invite.trainer'))return dbJson({error:'Nur Vereinsadministratoren können Trainer einladen.'},403);
   if(role==='player'&&!can(workspaceAccess(ctx.role),'invite.player'))return dbJson({error:'Nur Trainer können Spieler einladen.'},403);
   if(typeof b.email!=='string'||b.email.length>254||!b.email.includes('@'))return dbJson({error:'Bitte gültige E-Mail eingeben.'},400);
   if(role==='player'&&!/^[a-f0-9-]{36}$/.test(b.teamId||''))return dbJson({error:'Bitte eine Mannschaft auswählen.'},400);
   if(!profileName(ctx.user))return dbJson({error:'Bitte zuerst deinen Namen im Profil speichern, damit eingeladene Personen wissen, von wem die Einladung stammt.'},400);
   const data=await cloudQuery(ctx,'rpc/create_club_invitation','POST',{wid:ctx.workspaceId,invite_email:b.email,invite_role:role,invite_team:role==='player'?b.teamId:null});
   const url=new URL(request.url).origin+APP_BASE+'?invite='+encodeURIComponent(data.token);
   // Modus mit Mailversand: Die Einladung geht zusätzlich per Mail raus, der
   // Link bleibt der Rückgabewert. Ein Mailfehler lässt die Einladung bestehen.
   if(b.sendMail===true){
    try{
     const [clubs,teams]=await Promise.all([
      cloudQuery(ctx,'workspaces?id=eq.'+ctx.workspaceId+'&select=name'),
      role==='player'?cloudQuery(ctx,'teams?id=eq.'+b.teamId+'&workspace_id=eq.'+ctx.workspaceId+'&select=name'):Promise.resolve([]),
     ]);
     await notifyClubInvitation(ctx,{id:data.id,email:data.email,url,role,teamName:teams?.[0]?.name||null,clubName:clubs?.[0]?.name||'',inviterName:profileName(ctx.user)});
    }catch(e){console.error('invite_mail_failed',JSON.stringify({invitationId:data.id,reason:String(e?.message||e).slice(0,200)}));}
   }
   return dbJson({id:data.id,email:data.email,role:data.role,teamId:data.teamId,url});
  }
  // Trainer dürfen selbst erstellte Einladungen widerrufen; die Datenbank
  // prüft Ersteller oder Administrator.
  if(path==='/api/club/revoke'&&request.method==='POST'){
   if(!/^[a-f0-9-]{36}$/.test(b.id||''))return dbJson({error:'Ungültige Einladung.'},400);
   await cloudQuery(ctx,'rpc/revoke_club_invitation','POST',{invite_id:b.id});return dbJson({ok:true});
  }
  // Rollenwechsel und Entfernen prüfen die Datenbank selbst; hier wird nur die
  // Form der Anfrage geprüft, damit die Meldung verständlich bleibt.
  if(path==='/api/club/member'&&request.method==='POST'){
   if(!/^[a-f0-9-]{36}$/.test(b.userId||''))return dbJson({error:'Bitte eine Person wählen.'},400);
   if(b.action==='permission'){
    if(!can(workspaceAccess(ctx.role),'club.manage'))return dbJson({error:'Nur Vereinsadministratoren können Rechte vergeben.'},403);
    if(!ASSIGNABLE_PERMISSIONS.includes(b.permission))return dbJson({error:'Unbekanntes Recht.'},400);
    if(!/^[a-f0-9-]{36}$/.test(b.teamId||''))return dbJson({error:'Bitte eine Mannschaft wählen.'},400);
    if(typeof b.enabled!=='boolean')return dbJson({error:'Ungültige Anfrage.'},400);
    const team=await cloudQuery(ctx,'teams?id=eq.'+b.teamId+'&workspace_id=eq.'+ctx.workspaceId+'&select=id');
    if(!team.length)return dbJson({error:'Mannschaft nicht gefunden.'},400);
    const member=await cloudQuery(ctx,'team_members?team_id=eq.'+b.teamId+'&user_id=eq.'+b.userId+'&select=user_id');
    if(!member.length)return dbJson({error:'Die Person ist kein Mitglied dieser Mannschaft.'},400);
    if(b.enabled)await cloudQuery(ctx,'team_permissions','POST',{team_id:b.teamId,user_id:b.userId,permission:b.permission,created_by:ctx.user.id},'resolution=ignore-duplicates,return=representation');
    else await cloudQuery(ctx,'team_permissions?team_id=eq.'+b.teamId+'&user_id=eq.'+b.userId+'&permission=eq.'+encodeURIComponent(b.permission),'DELETE');
    return dbJson({ok:true});
   }
   if(b.action==='role'){
    if(!['admin','trainer','player'].includes(b.role))return dbJson({error:'Bitte eine gültige Rolle wählen.'},400);
    await cloudQuery(ctx,'rpc/set_member_role','POST',{wid:ctx.workspaceId,member:b.userId,new_role:b.role});
    return dbJson({ok:true});
   }
   if(b.action==='remove'){
    await cloudQuery(ctx,'rpc/remove_member','POST',{wid:ctx.workspaceId,member:b.userId});
    return dbJson({ok:true});
   }
   return dbJson({error:'Unbekannte Aktion.'},400);
  }
  if(!admin)return dbJson({error:'Nur Vereinsadministratoren können den Verein bearbeiten und Mitglieder einladen.'},403);
  if(path==='/api/club'&&request.method==='POST'){
   if(typeof b.name!=='string'||b.name.trim().length<2||b.name.length>100)return dbJson({error:'Vereinsname: 2 bis 100 Zeichen.'},400);
   const rows=await cloudQuery(ctx,'workspaces?id=eq.'+ctx.workspaceId,'PATCH',{name:b.name.trim()});if(!rows.length)throw Error('Änderung nicht erlaubt');return dbJson({club:rows[0]});
  }
  return dbJson({error:'Nicht gefunden'},404);
 }catch{return dbJson({error:'Aktion nicht möglich. Bitte Berechtigung und Angaben prüfen. Eventuell ist die Person bereits Mitglied.'},403)}
}

export async function invitationPreviewApi(request){
 if(request.method!=='POST')return dbJson({error:'POST erforderlich'},405);
 if(request.headers.get('origin')!==new URL(request.url).origin)return dbJson({error:'Anfrage nicht erlaubt'},403);
 try{
  const raw=await request.text();if(raw.length>300)return dbJson({error:'Anfrage zu groß'},413);
  const body=JSON.parse(raw);if(typeof body?.token!=='string'||!/^[a-f0-9-]{72}$/.test(body.token))return dbJson({error:'Ungültiger Einladungslink.'},400);
  // Token possession permits club + inviter display name only. No email, profile, or membership data.
  const invitation=await cloudQuery({headers:{apikey:supabaseConfig().key,'Content-Type':'application/json'}},'rpc/public_invitation_preview','POST',{invite_token:body.token});
  if(!invitation)return dbJson({error:'Diese Einladung ist abgelaufen, widerrufen oder bereits angenommen.'},404);
  return dbJson({invitation});
 }catch{return dbJson({error:'Einladung konnte nicht geprüft werden. Bitte erneut versuchen.'},503)}
}
