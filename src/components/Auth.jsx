import {useEffect,useState} from 'react';
import {Mail,LockKeyhole,LoaderCircle,UserPlus,LogIn,ShieldCheck,Sparkles,ClipboardCheck,Send} from 'lucide-react';
import {apiFetch,storage} from '../lib/api.js';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';

function InvertedBrand(){
 return <div className="flex items-center gap-3">
  <img src="/images/brand-icon.webp" alt="" width="44" height="44" decoding="async" className="size-11"/>
  <span className="flex flex-col">
   <img src="/images/brand-wordmark.webp" alt="Taktelio" width="113" height="24" decoding="async" className="h-6 w-auto brightness-0 invert"/>
   <span className="text-xs text-white/60">Raum für dein Team.</span>
  </span>
 </div>;
}

export default function Auth({onLogin,initialMessage='',invite}){
 // Spieler melden sich mit E-Mail-Adresse und Einmal-Link an, Trainer und
 // Admins mit Passwort. Welcher Weg gilt, hängt von der Einladung ab; ohne
 // Einladung startet die Seite bei der Spieler-Anmeldung. Wer gerade ein
 // Trainer-Konto registriert hat, landet direkt wieder beim Passwort-Formular.
 const storedAwaiting=!!storage.get('trainer-awaiting-confirmation',true);
 const [mode,setMode]=useState(storedAwaiting?'password':'player');
 const [email,setEmail]=useState(()=>storage.get('taktelio-player-email')||'');
 const [password,setPassword]=useState('');
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState(initialMessage);
 const [linkSent,setLinkSent]=useState(false);
 const [signup,setSignup]=useState(false);
 const [invitation,setInvitation]=useState(null);
 const [inviteError,setInviteError]=useState('');
 const [checking,setChecking]=useState(!!invite);
 // Confirmation mails can get lost; remember whether this browser just registered so a resend is discoverable.
 const [awaitingConfirmation,setAwaitingConfirmation]=useState(storedAwaiting);
 useEffect(()=>{if(!invite)return;const controller=new AbortController();setChecking(true);setInvitation(null);setInviteError('');apiFetch('/api/invitation',{body:{token:invite},signal:controller.signal}).then(d=>{setInvitation(d.invitation);if(d.invitation?.role==='player')setMode('player');else if(d.invitation)setMode('password')}).catch(e=>{if(e.name!=='AbortError')setInviteError(e.message)}).finally(()=>{if(!controller.signal.aborted)setChecking(false)});return()=>controller.abort()},[invite]);
 const playerInvite=invitation?.role==='player';
 const showPlayerSwitch=!playerInvite;

 function switchMode(next){if(busy)return;setMode(next);setMessage('');setLinkSent(false)}

 async function submit(e){e.preventDefault();setBusy(true);setMessage('');try{const d=await apiFetch('/api/auth/'+(signup?'register':'login'),{body:{email,password,...(signup&&invite?{invite}:{})}});setPassword('');if(d.message){setAwaitingConfirmation(signup);storage.set('trainer-awaiting-confirmation',signup?'1':'',true);setMessage(d.message)}else{setAwaitingConfirmation(false);storage.remove('trainer-awaiting-confirmation',true);await onLogin()}}catch(error){setMessage(error.message)}finally{setBusy(false)}}
 async function sendPlayerLink(e){e.preventDefault();setBusy(true);setMessage('');try{const d=await apiFetch('/api/auth/player-link',{body:{email:email.trim(),...(invite?{invite}:{})}});storage.set('taktelio-player-email',email.trim());setLinkSent(true);setMessage(d.message||'Wir haben dir einen Anmeldelink geschickt. Öffne die E-Mail und tippe auf „Jetzt anmelden“.')}catch(error){setMessage(error.message)}finally{setBusy(false)}}
 async function recover(){if(!email.includes('@'))return setMessage('Bitte zuerst deine E-Mail-Adresse eingeben.');setBusy(true);try{await apiFetch('/api/auth/recover',{body:{email}});setMessage('Falls ein Konto existiert, erhältst du eine E-Mail zum Zurücksetzen.')}catch(error){setMessage(error.message)}finally{setBusy(false)}}
 async function resend(){if(!email.includes('@'))return setMessage('Bitte zuerst deine E-Mail-Adresse eingeben.');setBusy(true);setMessage('');try{const d=await apiFetch('/api/auth/resend',{body:{email:email.trim()}});setMessage(d.message||'Bestätigungsmail erneut versendet.')}catch(error){setMessage(error.message)}finally{setBusy(false)}}

 const newLink=linkSent||Boolean(initialMessage);

 return <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[1.08fr_0.92fr]">
  <aside className="relative hidden overflow-hidden bg-brand-deep px-12 py-10 text-white lg:flex lg:flex-col">
   <img src="/images/auth-hero-photo.webp" alt="" aria-hidden="true" decoding="async" className="absolute inset-0 size-full object-cover object-[58%_48%]"/>
   <div className="absolute inset-0 bg-gradient-to-r from-[#041a10]/95 via-[#062116]/72 to-[#062116]/25" aria-hidden="true"/>
   <div className="absolute inset-0 bg-gradient-to-t from-[#041a10]/88 via-transparent to-[#041a10]/45" aria-hidden="true"/>
   <div className="relative z-10"><InvertedBrand/></div>

   <div className="relative z-10 my-auto max-w-xl py-10">
    <p className="flex items-center gap-2.5 text-sm font-semibold text-brand-lime">
     <span className="h-px w-7 bg-brand-lime/80" aria-hidden="true"/>Für Fußballtrainer
    </p>
    <h1 className="mt-4 font-display text-[4.2rem] font-bold leading-[0.88] tracking-[0.005em] text-white xl:text-[5.1rem]">Mehr Zeit<br/>auf dem Platz.</h1>
    <p className="mt-6 max-w-sm text-base leading-relaxed text-white/75">Dein Training, deine Übungen und dein Team – an einem Ort.</p>
   </div>

   <ul className="relative z-10 grid max-w-md gap-2.5 text-sm text-white/85">
    <li className="flex items-center gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-md bg-white/10 text-brand-lime ring-1 ring-white/15"><Sparkles className="size-3.5"/></span>Trainingsentwürfe, die zu deiner Gruppe passen.</li>
    <li className="flex items-center gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-md bg-white/10 text-brand-lime ring-1 ring-white/15"><ClipboardCheck className="size-3.5"/></span>Übungen am Platz griffbereit – auch auf dem Handy.</li>
    <li className="flex items-center gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-md bg-white/10 text-brand-lime ring-1 ring-white/15"><ShieldCheck className="size-3.5"/></span>Gemeinsam im Verein, getrennt nach Rolle.</li>
   </ul>
  </aside>

  <div className="flex min-h-dvh flex-col">
   <header className="flex items-center justify-between border-b border-border/70 px-5 py-3.5 lg:hidden">
    <div className="flex items-center gap-3">
     <img src="/images/brand-icon.webp" alt="" width="40" height="40" decoding="async" className="size-10"/>
     <span className="flex flex-col">
      <img src="/images/brand-wordmark.webp" alt="Taktelio" width="94" height="20" decoding="async" className="h-5 w-auto"/>
      <span className="text-[11px] text-muted-foreground">Raum für dein Team.</span>
     </span>
    </div>
   </header>

   <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8">
    <div className="w-full max-w-[24rem] space-y-6">
     <div className="lg:hidden">
      <h2 className="font-display text-4xl font-bold leading-none">Mehr Zeit auf dem Platz.</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Dein Training, deine Übungen und dein Team – an einem Ort.</p>
     </div>

     {invite&&<div className="rounded-lg border border-primary/20 border-l-[3px] border-l-primary bg-primary/[0.035] p-4">
      <p className="text-xs font-semibold text-primary">Einladung</p>
      <h3 className="mt-1 text-base font-semibold">{invitation?'Einladung zu '+invitation.club:'Einladung zu einem Verein'}</h3>
      {checking?<p role="status" className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Einladung wird geprüft …</p>:invitation?<><p className="mt-2 text-sm leading-relaxed text-muted-foreground"><strong className="text-foreground">{invitation.inviter}</strong> hat dich in den Verein <strong className="text-foreground">{invitation.club}</strong> eingeladen.</p><p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{invitation.role==='player'?'Du trittst als Spieler'+(invitation.team?` der Mannschaft ${invitation.team}`:'')+' bei. Gib die eingeladene E-Mail-Adresse ein – wir schicken dir einen Link, mit dem du direkt beitrittst.':'Du trittst als Trainer'+(invitation.team?` der Mannschaft ${invitation.team}`:'')+' bei. Melde dich mit der eingeladenen E-Mail-Adresse an oder erstelle damit ein Konto. Anschließend kannst du den Beitritt bestätigen.'}</p></>:<p role="status" className="mt-2 text-sm text-destructive">{inviteError}</p>}
     </div>}

     {mode==='player'?<div className="space-y-6">
      <div>
       <h2 className="font-display text-[2.75rem] font-bold leading-[0.92]">Dein Anmeldelink</h2>
       <p className="mt-2.5 text-sm text-muted-foreground">E-Mail eingeben, Link in der Mail antippen, fertig. Ein Passwort brauchst du nicht.</p>
      </div>

      <form className="space-y-4" onSubmit={sendPlayerLink}>
       <div className="space-y-1.5">
        <Label htmlFor="player-email">E-Mail</Label>
        <div className="relative">
         <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/>
         <Input id="player-email" type="email" autoComplete="email" className="h-12 bg-white pl-10" value={email} onChange={e=>setEmail(e.target.value)} maxLength={254} required/>
        </div>
       </div>
       <Button type="submit" size="lg" className="min-h-12 w-full" disabled={busy}>
        {busy?<LoaderCircle className="animate-spin"/>:<Send/>}
        {busy?'Bitte warten …':newLink?'Neuen Link senden':'Anmeldelink senden'}
       </Button>
      </form>

      {message&&<p role="status" className="rounded-lg border border-primary/20 border-l-2 border-l-primary bg-primary/[0.04] px-3.5 py-2.5 text-sm leading-relaxed text-foreground">{message}</p>}

      {linkSent&&<p className="text-xs leading-relaxed text-muted-foreground">Der Link ist 15 Minuten gültig und lässt sich nur einmal verwenden. Keine Mail bekommen? Schau in deinen Spam-Ordner.</p>}

      {showPlayerSwitch&&<div className="border-t border-border pt-4">
       <Button type="button" variant="outline" disabled={busy} onClick={()=>switchMode('password')}><LockKeyhole/>Mit Passwort anmelden</Button>
       <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Für Trainer und Admins.</p>
      </div>}
     </div>:<div className="space-y-6">
      <div>
       <h2 className="font-display text-[2.75rem] font-bold leading-[0.92]">{signup?'Dein Konto erstellen':'Willkommen zurück'}</h2>
       <p className="mt-2.5 text-sm text-muted-foreground">{signup?'Starte mit deiner E-Mail-Adresse.':'Melde dich mit deinem Taktelio-Konto an.'}</p>
      </div>

      <form className="space-y-4" onSubmit={submit}>
       <div className="space-y-1.5">
        <Label htmlFor="login-email">E-Mail</Label>
        <div className="relative">
         <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/>
         <Input id="login-email" type="email" autoComplete="email" className="h-12 bg-white pl-10" value={email} onChange={e=>setEmail(e.target.value)} maxLength={254} required/>
        </div>
       </div>
       <div className="space-y-1.5">
        <Label htmlFor="login-password">Passwort</Label>
        <div className="relative">
         <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/>
         <Input id="login-password" type="password" autoComplete={signup?'new-password':'current-password'} className="h-12 bg-white pl-10" minLength={8} maxLength={200} value={password} onChange={e=>setPassword(e.target.value)} aria-describedby={signup?'login-password-hint':undefined} required/>
        </div>
        {signup&&<p id="login-password-hint" className="text-xs leading-relaxed text-muted-foreground">Mindestens 8 Zeichen.</p>}
       </div>
       <Button type="submit" size="lg" className="min-h-12 w-full" disabled={busy}>
        {busy&&<LoaderCircle className="animate-spin"/>}
        {busy?'Bitte warten …':signup?'Registrieren':'Anmelden'}
       </Button>
      </form>

      {message&&<p role="status" className="rounded-lg border border-primary/20 border-l-2 border-l-primary bg-primary/[0.04] px-3.5 py-2.5 text-sm leading-relaxed text-foreground">{message}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
       <Button type="button" variant="outline" disabled={busy} onClick={()=>{setSignup(!signup);setMessage('')}}>
        {signup?<LogIn/>:<UserPlus/>}{signup?'Ich habe bereits ein Konto':'Konto erstellen'}
       </Button>
       {!signup&&<Button type="button" variant="ghost" disabled={busy} onClick={recover} className="px-3">Passwort vergessen</Button>}
      </div>

      {(signup||awaitingConfirmation)&&<div className="rounded-lg border border-dashed border-input bg-card/70 px-4 py-3 text-center">
       <p className="text-xs leading-relaxed text-muted-foreground">Keine Bestätigungsmail erhalten? Prüfe den Spam-Ordner und die Schreibweise deiner Adresse.</p>
       <Button type="button" variant="ghost" size="sm" className="mt-2 min-h-11" disabled={busy} onClick={resend}>
        {busy?<LoaderCircle className="animate-spin"/>:<Send/>}Bestätigungsmail erneut senden
       </Button>
      </div>}

      {showPlayerSwitch&&<div className="border-t border-border pt-4">
       <Button type="button" variant="ghost" disabled={busy} onClick={()=>switchMode('player')} className="px-3"><Mail/>Mit E-Mail-Link anmelden</Button>
       <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Für Spieler – ohne Passwort.</p>
      </div>}
     </div>}

     <p className="text-xs leading-relaxed text-muted-foreground">{playerInvite?'Deine Einladung bleibt während der Anmeldung per E-Mail-Link erhalten.':invite?'Deine Einladung bleibt während der Registrierung und E-Mail-Bestätigung erhalten.':'Registriere dich und richte anschließend deinen Verein ein – oder tritt über eine Einladung bei.'}</p>
    </div>
   </main>

   <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 border-t border-border/70 px-5 py-4 text-xs text-muted-foreground">
    <a href="/hilfe" className="inline-flex min-h-9 items-center font-medium text-foreground/80 underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">Hilfe und Support</a>
    <a href="/datenschutz" className="inline-flex min-h-9 items-center font-medium text-foreground/80 underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">Datenschutz</a>
    <span className="w-full text-center sm:w-auto">Taktelio · Raum für dein Team.</span>
   </footer>
  </div>
 </div>;
}
