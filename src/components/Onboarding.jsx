import React,{useEffect,useState} from 'react';
import {Building2,Users,LoaderCircle,MailWarning,ArrowRight,ArrowLeft,UserRound,Check} from 'lucide-react';
import {apiFetch} from '../lib/api.js';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Badge} from '@/components/ui/badge';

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

 return <div className="mx-auto max-w-lg">
  <Card className="gap-0 overflow-hidden py-0 shadow-sm">
   <div className="relative overflow-hidden bg-primary px-6 py-6 text-primary-foreground">
    <div className="pointer-events-none absolute -right-12 -top-16 size-40 rounded-full bg-white/10 blur-2xl" aria-hidden="true"/>
    <span className="grid size-11 place-items-center rounded-xl bg-white/10">{current==='profile'?<UserRound className="size-5"/>:current==='invite'?<Users className="size-5"/>:<Building2 className="size-5"/>}</span>
    <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-foreground/65">Schritt {step+1} von {stepCount}</p>
    <h1 className="mt-1 text-2xl font-semibold tracking-tight">
     {current==='profile'?'Wie heißt du?':current==='invite'?'Du wurdest eingeladen':'Dein Verein'}
    </h1>
    <p className="mt-2 text-sm leading-relaxed text-primary-foreground/75">
     {current==='profile'?'So erscheinst du in Anwesenheitslisten und in Einladungen.':current==='invite'?'Bestätige den Beitritt, um deine Termine zu sehen.':'Lege deinen Verein an. Danach kannst du Mannschaften und Mitglieder hinzufügen.'}
    </p>
   </div>

   <div className="space-y-4 px-6 py-6">
    {current==='profile'&&<form className="space-y-4" onSubmit={saveProfile}>
     <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5"><Label htmlFor="onboarding-first">Vorname</Label><Input id="onboarding-first" autoComplete="given-name" maxLength={80} required value={firstName} onChange={e=>setFirstName(e.target.value)}/></div>
      <div className="space-y-1.5"><Label htmlFor="onboarding-last">Nachname</Label><Input id="onboarding-last" autoComplete="family-name" maxLength={80} required value={lastName} onChange={e=>setLastName(e.target.value)}/></div>
     </div>
     <p className="text-xs leading-relaxed text-muted-foreground">Anzeigename, Telefon und Profilbild kannst du später im Profil ergänzen.</p>
     <Button type="submit" size="lg" className="min-h-11 w-full" disabled={busy||!canContinue}>{busy?<LoaderCircle className="animate-spin"/>:<UserRound/>}Weiter{!busy&&<ArrowRight className="ml-auto"/>}</Button>
    </form>}

    {current==='invite'&&<>
     <div className="rounded-xl border bg-muted/40 p-4">
      {checking&&<p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Einladung wird geprüft …</p>}
      {details&&<>
       <p className="flex items-center gap-2 text-sm"><Users className="size-4 text-primary"/><strong className="font-semibold">{details.inviter}</strong> hat dich in den Verein <strong className="font-semibold">{details.club}</strong> eingeladen.</p>
       <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Einladung für {details.email}. Mit deiner Bestätigung trittst du dem Verein als {details.role==='player'?'Spieler':'Trainer'}{details.team?` der Mannschaft ${details.team}`:''} bei.</p>
      </>}
      <p className="mt-3 text-xs text-muted-foreground">Angemeldet als {user?.email}</p>
     </div>
     <form className="space-y-4" onSubmit={finish}>
      <Button type="submit" size="lg" className="min-h-11 w-full" disabled={busy||!canContinue}>{busy?<LoaderCircle className="animate-spin"/>:<Users/>}Einladung annehmen{!busy&&<ArrowRight className="ml-auto"/>}</Button>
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
      <Button type="submit" size="lg" className="min-h-11 flex-1" disabled={busy||!canContinue}>{busy?<LoaderCircle className="animate-spin"/>:<Building2/>}Verein anlegen{!busy&&<ArrowRight className="ml-auto"/>}</Button>
     </div>
    </form>}

    {message&&<p role="status" className="rounded-lg border border-primary/15 bg-primary/5 px-3 py-2 text-sm text-foreground">{message}</p>}
    <div className="flex items-center justify-between gap-2">
     <Badge variant="secondary" className="w-fit">Alle Angaben bleiben in deinem Verein.</Badge>
     {profileSaved&&current!=='profile'&&<span className="flex items-center gap-1 text-xs text-muted-foreground"><Check className="size-3.5 text-primary"/>Profil gespeichert</span>}
    </div>
   </div>
  </Card>
 </div>;
}
