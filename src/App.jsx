import {useCallback,useEffect,useState} from 'react';
import {LoaderCircle,Info,PenTool,LayoutGrid,Users,Megaphone,Search} from 'lucide-react';
import {apiFetch,startSession,storage} from './lib/api.js';
import ResetPassword from './components/ResetPassword.jsx';
import Auth from './components/Auth.jsx';
import Toaster from './components/Toaster.jsx';
import Onboarding from './components/Onboarding.jsx';
import Profile from './components/Profile.jsx';
import Club from './components/Club.jsx';
import TeamsPage from './components/TeamsPage.jsx';
import Training from './components/Training.jsx';
import Events from './components/Events.jsx';
import Scouting from './components/Scouting.jsx';
import AppShell from './components/AppShell.jsx';
import InfoPage from './components/InfoPage.jsx';
import {publicPage} from './lib/support.js';
import {Badge} from '@/components/ui/badge';
import {Card} from '@/components/ui/card';

const ALL_PAGES=['training','events','social','scouting','taktik','profil','verein','mannschaft'];
const PLAYER_PAGES=['events','profil','verein'];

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
  if(module==='taktik')return <Card className="overflow-hidden">
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="grid size-14 place-items-center rounded-xl bg-sidebar text-brand-lime ring-1 ring-inset ring-white/10"><PenTool className="size-6"/></span>
      <h2 className="mt-5 font-display text-[2.4rem] font-semibold leading-[0.95]">Taktik und Aufstellung.</h2>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">Zwei Werkzeuge für den Spieltag entstehen hier. Sie sind noch nicht verfügbar.</p>
      <div className="mt-8 grid w-full max-w-lg gap-3 text-left sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-background/55 px-4 py-4">
          <LayoutGrid className="size-5 text-primary"/>
          <p className="mt-3 text-sm font-semibold">Taktikboard</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Spielzüge auf dem Feld zeichnen, Laufwege und Pässe darstellen.</p>
          <Badge variant="outline" className="mt-3">Demnächst verfügbar</Badge>
        </div>
        <div className="rounded-xl border border-border bg-background/55 px-4 py-4">
          <Users className="size-5 text-primary"/>
          <p className="mt-3 text-sm font-semibold">Aufstellung</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Formation wählen und Spieler auf ihre Positionen setzen.</p>
          <Badge variant="outline" className="mt-3">Demnächst verfügbar</Badge>
        </div>
      </div>
    </div>
  </Card>;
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
  const [user,setUser]=useState(null),[starting,setStarting]=useState(true),[loadingClubs,setLoadingClubs]=useState(false),[clubsLoaded,setClubsLoaded]=useState(false),[workspaces,setWorkspaces]=useState([]),[workspaceId,setWorkspaceId]=useState(null),[invite,setInvite]=useState(null),[page,setPage]=useState('training'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[recovery,setRecovery]=useState(false),[openPlanId,setOpenPlanId]=useState(null);
  const reset=useCallback(()=>{setUser(null);setWorkspaces([]);setWorkspaceId(null);setClubsLoaded(false);setBusy(false);setPage('training');setMessage('Deine Sitzung ist abgelaufen. Bitte erneut anmelden.')},[]);
  useEffect(()=>{let active=true;startSession().then(d=>{if(!active)return;setUser(d.user);setRecovery(d.recovery);setMessage(d.error||'');/* startSession läuft nur einmal je Modul; den gespeicherten Einladungstoken hier zusätzlich frisch lesen. */setInvite(d.invite||storage.get('trainer-club-invite',true)||null);setStarting(false)});window.addEventListener('taktelio:session-expired',reset);return()=>{active=false;window.removeEventListener('taktelio:session-expired',reset)}},[reset]);
  const choose=useCallback((list,preferred)=>{const remembered=storage.get('trainer-workspace-'+user.id);const selected=list.find(w=>w.id===(preferred||remembered))||list[0];setWorkspaces(list);setWorkspaceId(selected?.id||null);setPage(current=>selected?.role==='player'?(PLAYER_PAGES.includes(current)?current:'events'):(ALL_PAGES.includes(current)?current:'training'));if(selected)storage.set('trainer-workspace-'+user.id,selected.id)},[user?.id]);
  // Die Vereinsliste wird nur beim ersten Anmelden geladen. Später lädt
  // complete() sie gezielt nach; sonst würde sie das Onboarding überschreiben.
  useEffect(()=>{if(!user||clubsLoaded)return;const controller=new AbortController();setLoadingClubs(true);apiFetch('/api/workspaces',{signal:controller.signal}).then(d=>choose(d.workspaces)).catch(e=>{if(e.name!=='AbortError')setMessage(e.message)}).finally(()=>{if(!controller.signal.aborted){setLoadingClubs(false);setClubsLoaded(true)}});return()=>controller.abort()},[user?.id,clubsLoaded,choose]);

  async function login(){const d=await apiFetch('/api/auth/me');setMessage('');setUser(d.user);setPage('training');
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
  else if(recovery)content=<ResetPassword onComplete={()=>{setRecovery(false);reset();history.replaceState(null,'','/');setMessage('Dein Passwort wurde geändert. Bitte melde dich mit deinem neuen Passwort an.')}} onCancel={async()=>{await logout();history.replaceState(null,'','/')}}/>;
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

  content=<AppShell page={currentPage} onNavigate={setPage} onLogout={logout} role={role} user={user} workspaces={workspaces} workspaceId={workspaceId} navigation={navigation}>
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
    {navigation&&['social','taktik'].includes(currentPage)&&<ComingSoon module={currentPage}/>}
    {navigation&&currentPage==='scouting'&&<Scouting key={workspaceId} workspaceId={workspaceId}/>}
    {navigation&&currentPage==='events'&&<Events key={user.id+':'+workspaceId} workspaceId={workspaceId} onOpenPlan={id=>{setOpenPlanId(id);setPage('training')}}/>}
    {navigation&&role!=='player'&&<div hidden={currentPage!=='training'}><Training key={user.id+':'+workspaceId} userId={user.id} workspaceId={workspaceId} openPlanId={openPlanId} onPlanOpened={()=>setOpenPlanId(null)} onBusy={setBusy}/></div>}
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
