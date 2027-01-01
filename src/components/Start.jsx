import {useEffect,useState} from 'react';
import {apiFetch} from '../lib/api.js';
import CoachChat from './CoachChat.jsx';

// Die Startseite: dunkle Flaeche mit Platzlinien-Raster (Entwurf D), darin der
// Co-Trainer. Sie laedt Mannschaften und Katalog, weil der Chat beides fuer
// Mannschafts-Chip und Uebungsvorschlaege braucht; Fehler bleiben still, der
// Chat ist auch ohne beide Listen benutzbar.
export default function Start({workspaceId,userName,onOpenPlan,onOpenLibrary,onExplainPlan}){
 const [teams,setTeams]=useState([]);
 const [coachTeamId,setCoachTeamId]=useState('');
 const [catalog,setCatalog]=useState([]);

 useEffect(()=>{
  let active=true;
  apiFetch('/api/teams',{workspaceId})
   .then(d=>{
    if(!active)return;
    // Nutzbar sind Mannschaften, in denen die Person Trainer ist, und fuer
    // Inhaber/Admins alle Mannschaften des Vereins.
    const usable=(Array.isArray(d?.teams)?d.teams:[])
     .filter(team=>team&&typeof team.id==='string'&&team.id&&(team.myRole==='coach'||['owner','admin'].includes(d.role)))
     .map(team=>({id:team.id,name:team.name||team.id}));
    setTeams(usable);
    setCoachTeamId(old=>old||usable[0]?.id||'');
   })
   .catch(()=>{});
  apiFetch('/api/exercises',{workspaceId})
   .then(d=>{if(active)setCatalog(Array.isArray(d?.exercises)?d.exercises:[])})
   .catch(()=>{});
  return()=>{active=false};
 },[workspaceId]);

 // Keine eigene Mindesthoehe auf Viewporthoehe: AppShell (Kopfzeile im Fluss,
 // main mit flex-1) fuellt den Schirm bereits; ein zusaetzliches
 // min-h-[calc(100dvh-...)] erzeugte zusammen mit der main-Polsterung schon im
 // Leerzustand Scrollhoehe. Die dunkle Flaeche kommt aus der AppShell-Spalte.
 return <div className="relative isolate overflow-x-clip bg-gradient-to-b from-[#0b2a1c] to-[#08261a] text-[#eff4ec]">
  <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{backgroundImage:'linear-gradient(rgba(255,255,255,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.045) 1px, transparent 1px)',backgroundSize:'44px 44px'}}/>
  <div className="relative z-10 px-4 pb-[max(5.5rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 lg:px-10 lg:pb-14 lg:pt-8">
   <CoachChat workspaceId={workspaceId} userName={userName} teamId={coachTeamId} teams={teams} onTeamChange={setCoachTeamId} catalog={catalog}
    onOpenPlan={onOpenPlan} onOpenLibrary={onOpenLibrary} onExplainPlan={onExplainPlan}/>
  </div>
 </div>;
}
