import React,{useEffect,useState} from 'react';
import {Building2,Users,LoaderCircle,MailWarning,ArrowLeft,UserRound,Check,ShieldCheck} from 'lucide-react';
import {apiFetch} from '../lib/api.js';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';

// Onboarding in drei kurzen Schritten: Name, Verein oder Einladung, erste
// Mannschaft. Der Name kommt zuerst, weil Einladungen und Anwesenheitslisten
// ihn brauchen. Mit Einladung entfällt der Vereinsschritt.
export default function Onboarding({invite,user,onLogout,onComplete,onDismiss,onProfileSaved}){
 const [step,setStep]=useState(0);
 const [firstName,setFirstName]=useState(user?.profile?.firstName||''),[lastName,setLastName]=useState(user?.profile?.lastName||'');
 const [name,setName]=useState(''),[teamName,setTeamName]=useState('');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [details,setDetails]=useState(null),[checking,setChecking]=useState(!!invite);
 const [profileSaved,setProfileSaved]=useState(!!user?.profile?.firstName&&!!user?.profile?.lastName);

 useEffect(()=>{if(!invite)return;const controller=new AbortController();setChecking(true);setDetails(null);setMessage('');apiFetch('/api/club/preview',{body:{token:invite},signal:controller.signal}).then(d=>setDetails(d.invitation)).catch(e=>{if(e.name!=='AbortError')setMessage(e.message)}).finally(()=>{if(!controller.signal.aborted)setChecking(false)});return()=>controller.abort()},[invite]);

 const steps=invite?['profile','invite']:['profile','club'];
 const current=steps[step];
 const stepCount=steps.length;

 async function saveProfile(event){
  event.preventDefault();
  setBusy(true);setMessage('');
  try{
   const profile={...user?.profile,firstName,lastName};
   await apiFetch('/api/auth/profile',{body:{profile}});
   // Die App muss den Namen sofort kennen; sonst hält sie das Profil für
   // unvollständig und zeigt den Vereinsschritt nach dem Anlegen erneut.
   onProfileSaved?.(profile);
   setProfileSaved(true);
   setStep(step+1);
  }catch(error){setMessage(error.message)}finally{setBusy(false)}
 }

 async function finish(event){
  event.preventDefault();
  setBusy(true);setMessage('');
  try{
   // Verein anlegen oder Einladung annehmen.
   const club=invite?await apiFetch('/api/club/accept',{body:{token:invite}}):await apiFetch('/api/workspaces',{body:{name}});
   // Erste Mannschaft ist optional: Sie lässt sich später jederzeit anlegen.
   if(!invite&&teamName.trim().length>=2){
    await apiFetch('/api/teams',{workspaceId:club.id,body:{action:'create',name:teamName.trim()}}).catch(()=>{});
   }
   await onComplete(club.id);
  }catch(error){setMessage(error.message)}finally{
   // Auch im Erfolgsfall zurücksetzen: Bleibt der Bildschirm aus irgendeinem
   // Grund stehen, darf der Knopf nicht dauerhaft drehen.
   setBusy(false);
  }
 }

 const canContinue=current==='profile'?Boolean(firstName.trim()&&lastName.trim()):current==='club'?name.trim().length>=2:Boolean(details);

 return <div className="mx-auto max-w-xl">
  <Card className="gap-0 overflow-hidden py-0">
   <div className="border-b border-border bg-background/35 px-6 pb-5 pt-6">
    <div className="flex items-center justify-between gap-3">
     <p className="text-xs font-medium text-primary">Schritt {step+1} von {stepCount}</p>
     <span className="text-muted-foreground">{current==='profile'?<UserRound className="size-4"/>:current==='invite'?<Users className="size-4"/>:<Building2 className="size-4"/>}</span>
    </div>
    <div className="mt-2 flex gap-1.5" aria-hidden="true">
     {steps.map((_,index)=><span key={index} className={index<=step?'h-1 flex-1 rounded-full bg-primary':'h-1 flex-1 rounded-full bg-secondary'}/>)}
    </div>
    <h1 className="mt-5 font-display text-[2.3rem] font-semibold leading-[0.95]">
     {current==='profile'?'Wie heißt du?':current==='invite'?'Du wurdest eingeladen':'Dein Verein'}
    </h1>
    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
     {current==='profile'?'So erscheinst du in Anwesenheitslisten und in Einladungen.':current==='invite'?'Bestätige den Beitritt, um deine Termine zu sehen.':'Lege deinen Verein an. Danach kannst du Mannschaften und Mitglieder hinzufügen.'}
    </p>
   </div>

   <div className="space-y-5 px-6 py-6">
    {current==='profile'&&<form className="space-y-4" onSubmit={saveProfile}>
     <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5"><Label htmlFor="onboarding-first">Vorname</Label><Input id="onboarding-first" autoComplete="given-name" maxLength={80} required value={firstName} onChange={e=>setFirstName(e.target.value)}/></div>
      <div className="space-y-1.5"><Label htmlFor="onboarding-last">Nachname</Label><Input id="onboarding-last" autoComplete="family-name" maxLength={80} required value={lastName} onChange={e=>setLastName(e.target.value)}/></div>
     </div>
     <p className="text-xs leading-relaxed text-muted-foreground">Anzeigename, Telefon und Profilbild kannst du später im Profil ergänzen.</p>
     <Button type="submit" size="lg" className="min-h-12 w-full" disabled={busy||!canContinue}>{busy?<LoaderCircle className="animate-spin"/>:<UserRound/>}Weiter</Button>
    </form>}

    {current==='invite'&&<>
     <div className="rounded-lg border border-border bg-background/45 p-4">
      {checking&&<p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Einladung wird geprüft …</p>}
      {details&&<>
       <p className="flex items-center gap-2 text-sm"><Users className="size-4 shrink-0 text-primary"/><strong className="font-semibold">{details.inviter}</strong> hat dich in den Verein <strong className="font-semibold">{details.club}</strong> eingeladen.</p>
       <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Einladung für {details.email}. Mit deiner Bestätigung trittst du dem Verein als {details.role==='player'?'Spieler':'Trainer'}{details.team?` der Mannschaft ${details.team}`:''} bei.</p>
      </>}
      <p className="mt-3 text-xs text-muted-foreground">Angemeldet als {user?.email}</p>
     </div>
     <form className="space-y-4" onSubmit={finish}>
      <Button type="submit" size="lg" className="min-h-12 w-full" disabled={busy||!canContinue}>{busy?<LoaderCircle className="animate-spin"/>:<Users/>}Einladung annehmen</Button>
     </form>
     <div className="grid gap-2 sm:grid-cols-2">
      <Button variant="outline" disabled={busy} onClick={onDismiss}><MailWarning/>Einladung verwerfen</Button>
      <Button variant="ghost" disabled={busy} onClick={()=>{setBusy(true);onLogout().catch(e=>{setMessage(e.message);setBusy(false)})}}>Mit anderer E-Mail anmelden</Button>
     </div>
    </>}

    {current==='club'&&<form className="space-y-4" onSubmit={finish}>
     <div className="space-y-1.5">
      <Label htmlFor="workspace-name">Vereinsname</Label>
      <Input id="workspace-name" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={100} placeholder="Zum Beispiel FC Musterstadt" required/>
     </div>
     <div className="space-y-1.5">
      <Label htmlFor="onboarding-team">Erste Mannschaft (optional)</Label>
      <Input id="onboarding-team" value={teamName} onChange={e=>setTeamName(e.target.value)} minLength={2} maxLength={80} placeholder="Zum Beispiel U13"/>
     </div>
     <div className="flex gap-2">
      <Button type="button" variant="ghost" className="min-h-11" disabled={busy} onClick={()=>setStep(Math.max(0,step-1))}><ArrowLeft/>Zurück</Button>
      <Button type="submit" size="lg" className="min-h-12 flex-1" disabled={busy||!canContinue}>{busy?<LoaderCircle className="animate-spin"/>:<Building2/>}Verein anlegen</Button>
     </div>
    </form>}

    {message&&<p role="status" className="rounded-lg border border-primary/20 border-l-[3px] border-l-primary bg-primary/[0.04] px-3.5 py-2.5 text-sm text-foreground">{message}</p>}
    <div className="flex items-center justify-between gap-2">
     <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-3.5 shrink-0 text-primary"/>Alle Angaben bleiben in deinem Verein.</p>
     {profileSaved&&current!=='profile'&&<span className="flex items-center gap-1 text-xs text-muted-foreground"><Check className="size-3.5 text-primary"/>Profil gespeichert</span>}
    </div>
   </div>
  </Card>
 </div>;
}
