import {useCallback,useEffect,useState} from 'react';
import {LoaderCircle,Info,Megaphone,Search} from 'lucide-react';
import {apiFetch,startSession,storage} from './lib/api.js';
import ResetPassword from './components/ResetPassword.jsx';
import Auth from './components/Auth.jsx';
import Toaster from './components/Toaster.jsx';
import Onboarding from './components/Onboarding.jsx';
import Profile from './components/Profile.jsx';
import Club from './components/Club.jsx';
import TeamsPage from './components/TeamsPage.jsx';
import Training from './components/Training.jsx';
import Start from './components/Start.jsx';
import Events from './components/Events.jsx';
import Scouting from './components/Scouting.jsx';
import AppShell from './components/AppShell.jsx';
import Tactics from './components/Tactics.jsx';
import InfoPage from './components/InfoPage.jsx';
import {publicPage,APP_BASE} from './lib/support.js';
import {Badge} from '@/components/ui/badge';
import {Card} from '@/components/ui/card';

const ALL_PAGES=['start','training','events','social','scouting','taktik','profil','verein','mannschaft'];
const PLAYER_PAGES=['events','profil','verein'];
// Antwortlink aus der Terminmail: /app?event=<Termin-ID> öffnet den Termin.
// Die ID bleibt in der Sitzung, damit sie Anmeldung und Neuladen übersteht.
const EVENT_ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const LINKED_EVENT_KEY='taktelio-open-event';
function takeLinkedEvent(){
 try{
  const query=new URLSearchParams(location.search),value=query.get('event');
  if(value&&EVENT_ID.test(value)){
   storage.set(LINKED_EVENT_KEY,value,true);
   query.delete('event');
   history.replaceState(null,'',location.pathname+(query.size?'?'+query:'')+location.hash);
  }
  const stored=storage.get(LINKED_EVENT_KEY,true);
  return stored&&EVENT_ID.test(stored)?stored:null;
 }catch{return null}
}

function LoadingScreen(){
  return <div className="grid min-h-dvh place-items-center bg-background p-6">
    <div className="flex flex-col items-center gap-4 text-center">
      <img src="/images/brand-icon.webp" alt="" width="56" height="56" decoding="async" className="size-14"/>
      <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <LoaderCircle className="size-4 animate-spin"/>Taktelio wird geladen …
      </div>
    </div>
  </div>;
}

function Notice({children}){
  return <div role="status" className="mb-5 flex items-start gap-3 rounded-lg border border-primary/20 border-l-[3px] border-l-primary bg-primary/[0.04] px-4 py-3 text-sm leading-relaxed text-foreground">
    <Info className="mt-0.5 size-4 shrink-0 text-primary"/><span>{children}</span>
  </div>;
}

function ComingSoon({module}){
  const social=module==='social';
  const Icon=social?Megaphone:Search;
  return <Card className="overflow-hidden">
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="pitch-lines relative grid h-36 w-full max-w-xs place-items-center overflow-hidden rounded-xl bg-sidebar text-brand-lime ring-1 ring-inset ring-white/10">
        <span className="absolute size-28 rounded-full border border-brand-lime/25" aria-hidden="true"/>
        <span className="absolute h-px w-full bg-brand-lime/15" aria-hidden="true"/>
        <Icon className="relative size-10"/>
      </div>
      <h2 className="mt-6 font-display text-[2.2rem] font-semibold leading-[0.95]">{social?'Dein Verein. Mehr Sichtbarkeit.':'Talente im Blick.'}</h2>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">Hier entsteht dein Bereich für {social?'Social Media':'Scouting'}.</p>
      <Badge variant="outline" className="mt-5">Demnächst verfügbar</Badge>
    </div>
  </Card>;
}

function TaktelioApp(){
  const [user,setUser]=useState(null),[starting,setStarting]=useState(true),[loadingClubs,setLoadingClubs]=useState(false),[clubsLoaded,setClubsLoaded]=useState(false),[workspaces,setWorkspaces]=useState([]),[workspaceId,setWorkspaceId]=useState(null),[invite,setInvite]=useState(null),[page,setPage]=useState('start'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[recovery,setRecovery]=useState(false),[openPlanId,setOpenPlanId]=useState(null),[openTactic,setOpenTactic]=useState(null),[linkedEvent,setLinkedEvent]=useState(takeLinkedEvent),[trainingIntent,setTrainingIntent]=useState(null);
  const clearLinkedEvent=useCallback(()=>{storage.remove(LINKED_EVENT_KEY,true);setLinkedEvent(null)},[]);
  const reset=useCallback(()=>{setUser(null);setWorkspaces([]);setWorkspaceId(null);setClubsLoaded(false);setBusy(false);setPage('start');setTrainingIntent(null);storage.remove(LINKED_EVENT_KEY,true);setLinkedEvent(null);setMessage('Deine Sitzung ist abgelaufen. Bitte erneut anmelden.')},[]);
  useEffect(()=>{let active=true;startSession().then(d=>{if(!active)return;setUser(d.user);setRecovery(d.recovery);setMessage(d.error||'');/* startSession läuft nur einmal je Modul; den gespeicherten Einladungstoken hier zusätzlich frisch lesen. */setInvite(d.invite||storage.get('trainer-club-invite',true)||null);setStarting(false)});window.addEventListener('taktelio:session-expired',reset);return()=>{active=false;window.removeEventListener('taktelio:session-expired',reset)}},[reset]);
  const choose=useCallback((list,preferred)=>{const remembered=storage.get('trainer-workspace-'+user.id);const selected=list.find(w=>w.id===(preferred||remembered))||list[0];setWorkspaces(list);setWorkspaceId(selected?.id||null);setPage(current=>selected?.role==='player'?(PLAYER_PAGES.includes(current)?current:'events'):(ALL_PAGES.includes(current)?current:'start'));if(selected)storage.set('trainer-workspace-'+user.id,selected.id)},[user?.id]);
  // Die Vereinsliste wird nur beim ersten Anmelden geladen. Später lädt
  // complete() sie gezielt nach; sonst würde sie das Onboarding überschreiben.
  useEffect(()=>{if(!user||clubsLoaded)return;const controller=new AbortController();setLoadingClubs(true);apiFetch('/api/workspaces',{signal:controller.signal}).then(d=>choose(d.workspaces)).catch(e=>{if(e.name!=='AbortError')setMessage(e.message)}).finally(()=>{if(!controller.signal.aborted){setLoadingClubs(false);setClubsLoaded(true)}});return()=>controller.abort()},[user?.id,clubsLoaded,choose]);

  // Der Antwortlink führt direkt zur Terminansicht.
  useEffect(()=>{if(linkedEvent&&user&&clubsLoaded)setPage('events')},[linkedEvent,user,clubsLoaded]);

  async function login(){const d=await apiFetch('/api/auth/me');setMessage('');setUser(d.user);setPage('start');setTrainingIntent(null);
   // Die Einladung aus dem Link lebt nur im sessionStorage. Nach der Anmeldung
   // muss sie hier neu gelesen werden, denn der Link selbst ist dann weg.
   const stored=storage.get('trainer-club-invite',true);
   if(!invite&&stored&&/^[a-f0-9-]{72}$/.test(stored))setInvite(stored);
  }
  async function complete(id){const d=await apiFetch('/api/workspaces');choose(d.workspaces,id);storage.remove('trainer-club-invite',true);setInvite(null);setLoadingClubs(false);setMessage('')}
  async function logout(){
  // Clear local state first: the UI must never keep showing club data just because the
  // server could not be reached. The server cookies are cleared on the next successful call.
  const logoutFailed=await apiFetch('/api/auth/logout',{body:{}}).then(()=>false).catch(()=>true);
  reset();setRecovery(false);
  setMessage(logoutFailed?'Du bist auf diesem Gerät abgemeldet. Die Abmeldung am Server ist fehlgeschlagen; ohne Verbindung kann die Sitzung beim nächsten Laden wieder aktiv sein. Bitte prüfe deine Verbindung und melde dich erneut ab.':'');
 }
  function switchClub(id){if(busy)return;setWorkspaceId(id);storage.set('trainer-workspace-'+user.id,id);setPage(current=>workspaces.find(w=>w.id===id)?.role==='player'&&!PLAYER_PAGES.includes(current)?'events':current);setMessage('')}

  // Meldungen liegen außerhalb des jeweiligen Bildschirms, damit ein
  // Wechsel (Anmeldung, Abmeldung, Reset) sie nicht sofort verwirft.
  let content;
  if(starting)content=<LoadingScreen/>;
  else if(recovery)content=<ResetPassword onComplete={()=>{setRecovery(false);reset();history.replaceState(null,'',APP_BASE);setMessage('Dein Passwort wurde geändert. Bitte melde dich mit deinem neuen Passwort an.')}} onCancel={async()=>{await logout();history.replaceState(null,'',APP_BASE)}}/>;
  else if(!user)content=<Auth onLogin={login} initialMessage={message} invite={invite}/>;
  else{
  // Solange die Vereinsliste nicht da ist, steht noch nicht fest, ob das
  // Onboarding nötig ist. Ohne diese Sperre blitzt fuer bestehende Konten
  // kurz „Wie heißt du?“ auf, weil workspaceId anfangs leer ist.
  const loadingWorkspaces=!clubsLoaded&&!invite;
  const needsOnboarding=!loadingWorkspaces&&(!workspaceId||!!invite);
  // Das Profil ist vor dem ersten Verein einzufüllen. Ohne Verein ist das
  // Onboarding die einzige Ansicht, auch wenn schon eine Sitzung besteht.
  const profileIncomplete=clubsLoaded&&!invite&&!user.profile?.firstName;
  const onboarding=needsOnboarding||profileIncomplete;
  // Während des Onboardings bleibt die App ruhig: Kein Training im Hintergrund,
  // das sonst weiterlädt, während der Vereinsschritt noch offen ist.
  const navigation=clubsLoaded&&!onboarding;
  const role=workspaces.find(w=>w.id===workspaceId)?.role||'trainer';
  const currentPage=role==='player'&&!PLAYER_PAGES.includes(page)?'events':page;

  content=<AppShell page={currentPage} onNavigate={setPage} onLogout={logout} role={role} user={user} workspaces={workspaces} workspaceId={workspaceId} navigation={navigation} dark={currentPage==='start'}>
    {message&&<Notice>{message}</Notice>}
    {loadingWorkspaces||(loadingClubs&&!onboarding)
      ? <Card className="items-center py-16"><div className="flex items-center gap-3 text-sm text-muted-foreground" role="status"><LoaderCircle className="size-4 animate-spin"/>Verein wird geladen …</div></Card>
      : onboarding
        ? <Onboarding key={String(!!invite)} user={user} onLogout={logout} invite={invite} onComplete={complete} onProfileSaved={profile=>setUser(old=>old?{...old,profile:{...old.profile,...profile}}:old)} onDismiss={()=>{storage.remove('trainer-club-invite',true);setInvite(null)}}/>
        : currentPage==='profil'
          ? <Profile key={workspaceId} user={user} workspaceId={workspaceId} workspaces={workspaces} onSwitch={switchClub} onUserUpdate={setUser} onLogout={logout} busy={busy}/>
          : currentPage==='verein'
            ? <Club key={workspaceId} workspaceId={workspaceId} user={user} onRename={club=>setWorkspaces(old=>old.map(w=>w.id===club.id?{...w,name:club.name}:w))}/>
            : currentPage==='mannschaft'
              ? <TeamsPage key={workspaceId} workspaceId={workspaceId}/>
              : null}
    {navigation&&currentPage==='social'&&<ComingSoon module="social"/>}
    {navigation&&currentPage==='taktik'&&role!=='player'&&<Tactics key={workspaceId} workspaceId={workspaceId} userId={user.id} initialOpen={openTactic} onOpened={()=>setOpenTactic(null)}/>}
    {navigation&&currentPage==='scouting'&&<Scouting key={workspaceId} workspaceId={workspaceId}/>}
    {navigation&&currentPage==='events'&&<Events key={user.id+':'+workspaceId} workspaceId={workspaceId} initialEventId={linkedEvent} onInitialEventHandled={clearLinkedEvent} onOpenPlan={id=>{setOpenPlanId(id);setPage('training')}} onOpenTactic={(kind,id)=>{setOpenTactic({kind,id});setPage('taktik')}}/>}
    {navigation&&currentPage==='start'&&role!=='player'&&<Start key={user.id+':'+workspaceId} workspaceId={workspaceId} userName={user.profile?.firstName||'Trainer'} onOpenPlan={record=>{if(record?.id){setOpenPlanId(record.id);setPage('training')}}} onOpenLibrary={focus=>{setTrainingIntent({kind:'library',focus});setPage('training')}} onExplainPlan={()=>{setTrainingIntent({kind:'form',mode:'ai'});setPage('training')}}/>}
    {navigation&&role!=='player'&&<div hidden={currentPage!=='training'}><Training key={user.id+':'+workspaceId} userId={user.id} workspaceId={workspaceId} openPlanId={openPlanId} onPlanOpened={()=>setOpenPlanId(null)} onBusy={setBusy} intent={trainingIntent} onIntentHandled={()=>setTrainingIntent(null)}/></div>}
  </AppShell>;
  }
  return <><Toaster/>{content}</>;
}

// Öffentliche Routen (/hilfe, /support, /datenschutz) werden vor der
// Anmeldung aufgelöst: Sie funktionieren ohne Konto und ohne API-Aufruf.
export default function App(){
  const [infoPage,setInfoPage]=useState(()=>publicPage(location.pathname));
  useEffect(()=>{const sync=()=>setInfoPage(publicPage(location.pathname));window.addEventListener('popstate',sync);return()=>window.removeEventListener('popstate',sync)},[]);
  if(infoPage)return <><Toaster/><InfoPage page={infoPage}/></>;
  return <TaktelioApp/>;
}
