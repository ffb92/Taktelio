import {useEffect,useState} from 'react';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import ImageUpload from './ImageUpload.jsx';
import {UserRound,LockKeyhole,ShieldCheck,Building2,LoaderCircle,Eye,Trash2,Bell,Download,LifeBuoy,ArrowRight,Wallet} from 'lucide-react';
import {CASH_STATUS_LABELS,formatEuro} from '../../shared/cash.mjs';
import {formatDateGerman as formatDate} from '../../shared/format-date.mjs';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Badge} from '@/components/ui/badge';
import {NativeSelect} from '@/components/ui/native-select';
import {Switch} from '@/components/ui/switch';

const roles={owner:'Vereinsinhaber',admin:'Administrator',trainer:'Trainer',player:'Spieler'};

function Field({label,htmlFor,children,hint}){
 return <div className="space-y-1.5"><Label htmlFor={htmlFor}>{label}</Label>{children}{hint&&<p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}</div>;
}

export default function Profile({user,workspaceId,workspaces,onSwitch,onUserUpdate,onLogout,busy:aiBusy}){
 const [password,setPassword]=useState(''),[busy,setBusy]=useState(false);
 const [profile,setProfile]=useState(()=>({firstName:'',lastName:'',displayName:'',team:'',qualification:'',phone:'',...user.profile}));
 const [visibility,setVisibility]=useState(()=>({phone:'coaches',...user.visibility}));
 // Fehlt das Feld (ältere Antwort), gilt der Serverdefault: Termin- und Erinnerungsmails sind an.
 const [emailNotifications,setEmailNotifications]=useState(user.emailNotificationsEnabled!==false);
 const [savingNotifications,setSavingNotifications]=useState(false);
 const [ownedClubs,setOwnedClubs]=useState(null);
 const [deleteConfirmation,setDeleteConfirmation]=useState('');
 const [exporting,setExporting]=useState(false);
 const [teams,setTeams]=useState([]);
 const [cashCharges,setCashCharges]=useState([]);
 const [cashPenalties,setCashPenalties]=useState([]);
 const profileInput=(key,value)=>setProfile(old=>({...old,[key]:value}));
 const role=workspaces.find(w=>w.id===workspaceId)?.role;
 const displayName=profile.displayName||[profile.firstName,profile.lastName].filter(Boolean).join(' ')||user.email;
 const initials=(()=>{const parts=displayName.trim().split(/\s+/).filter(Boolean);return ((parts[0]?.[0]||'')+(parts.length>1?parts[parts.length-1][0]:'')).toUpperCase()||'T'})();
 async function run(action){setBusy(true);try{await action()}catch(error){notify.error(error.message)}finally{setBusy(false)}}
 // Mannschaften der Person kommen aus der echten Zuordnung, nicht aus dem
 // Profiltext. Wer selbst eine Mannschaft angelegt hat, ist dort Trainer.
 useEffect(()=>{const controller=new AbortController();apiFetch('/api/teams',{workspaceId,signal:controller.signal}).then(d=>setTeams((d.teams||[]).filter(t=>t.myRole))).catch(()=>{});return()=>controller.abort()},[workspaceId]);
 // Eigener Zahlungsstand: Fehler bleiben stumm, die Karte entfaellt dann.
 useEffect(()=>{const controller=new AbortController();apiFetch('/api/cash/mine',{workspaceId,signal:controller.signal}).then(d=>{setCashCharges(Array.isArray(d?.charges)?d.charges:[]);setCashPenalties(Array.isArray(d?.penalties)?d.penalties:[])}).catch(()=>{});return()=>controller.abort()},[workspaceId]);
 async function loadDeletion(){
  setOwnedClubs(null);
  try{const d=await apiFetch('/api/account/status',{body:{}});setOwnedClubs(d.status.ownedClubs||[])}
  catch(error){notify.error(error.message)}
 }
 async function deleteAccount(){
  setBusy(true);
  try{await apiFetch('/api/account/delete',{body:{confirm:true,confirmation:deleteConfirmation}});await onLogout?.()}
  catch(error){notify.error(error.message);setBusy(false)}
 }
 // Datenexport: eigener Download als JSON. Fehler kommen als JSON ohne Datei;
 // deshalb erst prüfen und dann den Blob speichern, statt direkt zu verlinken.
 async function exportData(){
  setExporting(true);
  try{
   const response=await fetch('/api/account/export',{credentials:'same-origin',headers:{Accept:'application/json'}});
   if(!response.ok){
    let text='Der Export konnte nicht erstellt werden. Bitte später erneut versuchen.';
    try{const body=await response.json();if(body?.error)text=body.error}catch{}
    throw Error(text);
   }
   const blob=await response.blob();
   const match=/filename="([^"]+)"/.exec(response.headers.get('Content-Disposition')||'');
   const filename=match?match[1]:'taktelio-datenexport.json';
   const url=URL.createObjectURL(blob);
   const link=document.createElement('a');link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(url),2000);
   notify.success('Datenexport heruntergeladen: '+filename);
  }catch(error){notify.error(error.message||'Der Export konnte nicht erstellt werden.')}
  finally{setExporting(false)}
 }
 // Optimistisch umschalten: Der Schalter springt sofort, bei einem Fehler
 // kehrt er in den zuletzt gespeicherten Zustand zurück.
 async function toggleEmailNotifications(next){
  const previous=emailNotifications;
  setEmailNotifications(next);
  setSavingNotifications(true);
  try{
   const d=await apiFetch('/api/auth/profile',{body:{profile:user.profile,visibility:user.visibility,emailNotificationsEnabled:next}});
   setEmailNotifications(d.user.emailNotificationsEnabled!==false);
   onUserUpdate(d.user);
   notify.success(next?'Benachrichtigungen eingeschaltet.':'Benachrichtigungen ausgeschaltet.');
  }catch(error){
   setEmailNotifications(previous);
   notify.error(error.message);
  }finally{setSavingNotifications(false)}
 }

 return <section className="space-y-5">
  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
   <div className="min-w-0">
    <div className="flex flex-wrap items-center gap-2.5">
     <h2 className="font-display text-[2.15rem] font-semibold leading-[0.95]">{displayName}</h2>
     {role&&<Badge variant="secondary" className="w-fit"><ShieldCheck className="size-3.5"/>{roles[role]||role}</Badge>}
    </div>
    <p className="mt-0.5 truncate text-sm text-muted-foreground">{user.email}</p>
   </div>
   <ImageUpload scope="user" id={user.id} shape="circle" className="size-14" fallback={<span className="text-lg font-bold">{initials}</span>} disabled={busy}/>
  </div>

  <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] xl:items-start">
   <Card className="gap-0 overflow-hidden py-0">
    <div className="border-b border-border bg-background/35 px-5 py-3.5">
     <h3 className="flex items-center gap-2 text-sm font-semibold"><UserRound className="size-4 text-primary"/>Persönliche Angaben</h3>
    </div>
    <form onSubmit={e=>{e.preventDefault();run(async()=>{const d=await apiFetch('/api/auth/profile',{body:{profile,visibility,emailNotificationsEnabled:emailNotifications}});setProfile(d.user.profile);setVisibility(d.user.visibility);setEmailNotifications(d.user.emailNotificationsEnabled!==false);onUserUpdate(d.user);notify.success('Profil gespeichert.')})}}>
     <div className="grid gap-4 px-5 py-5 sm:grid-cols-2">
      <Field label="Vorname" htmlFor="profile-first-name"><Input id="profile-first-name" autoComplete="given-name" maxLength={80} required value={profile.firstName} onChange={e=>profileInput('firstName',e.target.value)}/></Field>
      <Field label="Nachname" htmlFor="profile-last-name"><Input id="profile-last-name" autoComplete="family-name" maxLength={80} required value={profile.lastName} onChange={e=>profileInput('lastName',e.target.value)}/></Field>
      <div className="sm:col-span-2"><Field label="Anzeigename (optional)" htmlFor="profile-display-name" hint="Bei deinen Einladungen sehen Empfänger diesen Namen und den Vereinsnamen bereits vor der Anmeldung. Ohne Anzeigenamen verwenden wir Vor- und Nachname."><Input id="profile-display-name" autoComplete="nickname" maxLength={80} placeholder="Zum Beispiel Benni Westphal" value={profile.displayName} onChange={e=>profileInput('displayName',e.target.value)}/></Field></div>
      <Field label="Telefon (optional)" htmlFor="profile-phone" hint="Hilft deinem Trainer, dich am Spieltag zu erreichen."><Input id="profile-phone" type="tel" autoComplete="tel" maxLength={40} placeholder="Zum Beispiel +49 170 1234567" value={profile.phone} onChange={e=>profileInput('phone',e.target.value)}/></Field>
      <Field label="Trainerqualifikation (optional)" htmlFor="profile-qualification"><Input id="profile-qualification" maxLength={100} placeholder="Zum Beispiel Kindertrainer-Zertifikat oder C-Lizenz" value={profile.qualification} onChange={e=>profileInput('qualification',e.target.value)}/></Field>
      <div className="sm:col-span-2"><Field label="Wer sieht deine Telefonnummer?" htmlFor="profile-phone-visibility" hint="Trainer und Administratoren sehen sie immer. „Vereinsmitglieder“ zeigt sie zusätzlich deinen Mitspielerinnen und Mitspielern."><NativeSelect id="profile-phone-visibility" value={visibility.phone} onChange={e=>setVisibility(old=>({...old,phone:e.target.value}))}><option value="coaches">Nur Trainer und Administratoren</option><option value="clubs">Alle Vereinsmitglieder</option></NativeSelect></Field></div>
      <p className="text-xs leading-relaxed text-muted-foreground sm:col-span-2">Qualifikation ist eine persönliche Angabe; sie ändert keine Vereinsrechte und wird nicht auf Einladungsseiten angezeigt.</p>
     </div>
     <div className="border-t px-5 py-4"><Button className="min-h-10" disabled={busy}>{busy&&<LoaderCircle className="animate-spin"/>}Profil speichern</Button></div>
    </form>
   </Card>

   <div className="space-y-5">
    <Card className="gap-0 overflow-hidden py-0">
     <div className="border-b border-border bg-background/35 px-5 py-3.5"><h3 className="flex items-center gap-2 text-sm font-semibold"><Eye className="size-4 text-primary"/>So sehen dich andere</h3></div>
     <div className="space-y-3 px-5 py-5 text-sm">
      <div className="rounded-lg border border-border bg-background/45 px-3.5 py-3"><p className="text-[11px] font-semibold text-muted-foreground">In der Mannschaft</p><p className="mt-1 font-medium">{displayName}</p><p className="text-xs text-muted-foreground">{profile.phone&&visibility.phone==='clubs'?`Telefon ${profile.phone} sichtbar`:'Telefon nicht sichtbar'}</p></div>
      <div className="rounded-lg border border-border bg-background/45 px-3.5 py-3"><p className="text-[11px] font-semibold text-muted-foreground">Trainer und Administratoren</p><p className="mt-1 font-medium">{displayName}</p><p className="text-xs text-muted-foreground">{profile.phone?`Telefon ${profile.phone} sichtbar`:'Keine Telefonnummer hinterlegt'}</p></div>
      <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background/45 px-3.5 py-3">
       <span className="min-w-0"><span className="block text-[11px] font-semibold text-muted-foreground">Meine Mannschaften</span><span className="mt-1 block font-medium">{teams.length?teams.map(t=>t.name).join(' · '):'Noch keiner Mannschaft zugeordnet'}</span></span>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">Mitspieler sehen nur deinen Namen. Deine E-Mail-Adresse zeigt die App nur Trainern und Administratoren. Die Mannschaftszuordnung pflegt dein Trainer unter „Mannschaft“; das Profilbild bleibt auf diesem Gerät.</p>
     </div>
    </Card>

    {(cashCharges.length>0||cashPenalties.length>0)&&<Card className="gap-0 overflow-hidden py-0">
     <div className="border-b border-border bg-background/35 px-5 py-3.5"><h3 className="flex items-center gap-2 text-sm font-semibold"><Wallet className="size-4 text-primary"/>Meine Beiträge</h3></div>
     <ul className="divide-y divide-border">
      {cashCharges.map((charge,index)=><li key={`${charge.feeId||'charge'}-${index}`} className="px-5 py-3.5">
       <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
         <p className="font-medium">{charge.title}</p>
         <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          {charge.teamName&&<span>{charge.teamName}</span>}
          {charge.season&&<span>{charge.season}</span>}
          {charge.dueOn&&<span>Fällig am {formatDate(charge.dueOn)}</span>}
          {charge.status==='paid'&&charge.paidOn&&<span>Bezahlt am {formatDate(charge.paidOn)}</span>}
         </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
         <Badge variant="secondary" className="shrink-0">{CASH_STATUS_LABELS[charge.status]||charge.status}</Badge>
         <span className="text-sm font-semibold tabular-nums">{formatEuro(charge.amountCents)}</span>
        </div>
       </div>
      </li>)}
      {cashPenalties.map((penalty,index)=><li key={`penalty-${penalty.id||index}`} className="px-5 py-3.5">
       <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
         <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-medium">
          <Badge variant="outline" className="shrink-0">Strafe</Badge>
          <span className="min-w-0">{penalty.title}</span>
         </p>
         <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          {penalty.teamName&&<span>{penalty.teamName}</span>}
          {penalty.status==='paid'&&penalty.paidOn
           ?<span>Bezahlt am {formatDate(penalty.paidOn)}</span>
           :penalty.createdAt&&<span>Erstellt am {formatDate(penalty.createdAt)}</span>}
         </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
         <Badge variant="secondary" className="shrink-0">{CASH_STATUS_LABELS[penalty.status]||penalty.status}</Badge>
         <span className="text-sm font-semibold tabular-nums">{formatEuro(penalty.amountCents)}</span>
        </div>
       </div>
      </li>)}
     </ul>
    </Card>}

    <Card className="gap-0 overflow-hidden py-0">
     <div className="border-b border-border bg-background/35 px-5 py-3.5"><h3 className="flex items-center gap-2 text-sm font-semibold"><Bell className="size-4 text-primary"/>Benachrichtigungen</h3></div>
     <div className="flex items-start justify-between gap-4 px-5 py-5">
      <div className="min-w-0 space-y-1.5">
       <Label htmlFor="profile-event-emails" className="items-start text-sm leading-snug font-medium">E-Mail-Benachrichtigungen zu Terminen und Zahlungserinnerungen</Label>
       <p id="profile-event-emails-hint" className="text-xs leading-relaxed text-muted-foreground">Du bekommst eine Mail an {user.email}, wenn in deinen Mannschaften ein Termin neu angelegt, geändert oder abgesagt wird, oder wenn ein Kassenwart dich an einen offenen Beitrag der Mannschaftskasse erinnert. Jede Termin-Mail enthält einen Link zum Zu- oder Absagen. Ist der Schalter aus, senden wir dir keine Termin- oder Zahlungserinnerungs-Mails mehr.</p>
      </div>
      <Switch id="profile-event-emails" className="mt-0.5 shrink-0" checked={emailNotifications} disabled={savingNotifications} onCheckedChange={toggleEmailNotifications} aria-describedby="profile-event-emails-hint"/>
     </div>
    </Card>

    <Card className="gap-0 overflow-hidden py-0">
     <div className="border-b border-border bg-background/35 px-5 py-3.5"><h3 className="flex items-center gap-2 text-sm font-semibold"><LockKeyhole className="size-4 text-primary"/>Passwort ändern</h3></div>
     <form onSubmit={e=>{e.preventDefault();run(async()=>{await apiFetch('/api/auth/password',{body:{password}});setPassword('');notify.success('Passwort geändert.')})}}>
      <div className="px-5 py-5"><Field label="Neues Passwort" htmlFor="new-password"><Input id="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={200} required value={password} onChange={e=>setPassword(e.target.value)}/></Field></div>
      <div className="border-t px-5 py-4"><Button variant="outline" disabled={busy}>Passwort ändern</Button></div>
     </form>
    </Card>

    {workspaces.length>1&&<Card className="gap-0 overflow-hidden py-0">
     <div className="border-b border-border bg-background/35 px-5 py-3.5"><h3 className="flex items-center gap-2 text-sm font-semibold"><Building2 className="size-4 text-primary"/>Vereinswechsel</h3></div>
     <div className="px-5 py-5"><Field label="Verein wechseln" htmlFor="club-switcher"><NativeSelect id="club-switcher" value={workspaceId} disabled={busy||aiBusy} onChange={e=>onSwitch(e.target.value)}>{workspaces.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</NativeSelect></Field></div>
    </Card>}

    <Card className="gap-0 overflow-hidden py-0">
     <div className="border-b border-border bg-background/35 px-5 py-3.5"><h3 className="flex items-center gap-2 text-sm font-semibold"><Download className="size-4 text-primary"/>Datenexport</h3></div>
     <div className="space-y-3 px-5 py-5">
      <p className="text-xs leading-relaxed text-muted-foreground">Lade deine personenbezogenen Daten als JSON-Datei herunter: Konto, Profil, Vereine, Termine, Trainingseinheiten und Übungsmeldungen. Der Export ist auf 10 MB begrenzt.</p>
      <Button variant="outline" className="min-h-10" disabled={exporting} onClick={exportData}>{exporting?<LoaderCircle className="animate-spin"/>:<Download/>}Datenexport herunterladen</Button>
     </div>
    </Card>

    <Card className="gap-0 overflow-hidden py-0">
     <div className="border-b border-border bg-background/35 px-5 py-3.5"><h3 className="flex items-center gap-2 text-sm font-semibold"><LifeBuoy className="size-4 text-primary"/>Hilfe und Rechtliches</h3></div>
     <nav aria-label="Hilfe und Rechtliches" className="divide-y divide-border">
      <a href="/hilfe" className="flex min-h-12 items-center justify-between gap-3 px-5 py-3 text-sm font-medium transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50"><span><span className="block">Hilfe und Support</span><span className="block text-xs font-normal text-muted-foreground">Anmeldung, Export, Kontolöschung, Kontakt</span></span><ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true"/></a>
      <a href="/datenschutz" className="flex min-h-12 items-center justify-between gap-3 px-5 py-3 text-sm font-medium transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50"><span><span className="block">Datenschutz</span><span className="block text-xs font-normal text-muted-foreground">Welche Daten wir verarbeiten und warum</span></span><ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true"/></a>
     </nav>
    </Card>

    <Card className="gap-0 overflow-hidden border-destructive/30 py-0">
     <div className="border-b border-destructive/20 bg-destructive/[0.05] px-5 py-3.5"><h3 className="flex items-center gap-2 text-sm font-semibold text-destructive"><Trash2 className="size-4"/>Konto löschen</h3></div>
     <div className="space-y-3 px-5 py-5">
      {ownedClubs===null?<>
       <p className="text-xs leading-relaxed text-muted-foreground">Dein Konto und alle personenbezogenen Daten werden endgültig gelöscht: Profil, Profilbild, Mitgliedschaften, Mannschaftszuordnungen, Rückmeldungen und persönliche Trainingseinheiten. Termine, Mannschaften und Vereinsübungen des Vereins bleiben ohne deinen Namen erhalten. Danach wirst du abgemeldet. <a href="/hilfe#konto-loeschen" className="font-medium text-primary underline underline-offset-2">Was genau gelöscht wird</a>.</p>
       <Button variant="outline" className="min-h-10 text-destructive hover:text-destructive" disabled={busy} onClick={loadDeletion}><Trash2/>Konto löschen</Button>
      </>:ownedClubs.length>0?<>
       <p className="text-xs leading-relaxed text-muted-foreground">Du bist Inhaber von {ownedClubs.map(c=>`„${c.name}“`).join(', ')}. Übergib diese Vereine zuerst unter „Verein“ an eine andere Person. Erst danach kannst du dein Konto löschen.</p>
      </>:<>
       <p className="text-xs leading-relaxed text-muted-foreground">Bitte bestätige: Dein Konto wird endgültig gelöscht und du wirst abgemeldet. Das lässt sich nicht rückgängig machen.</p>
       <Field label="Zur Bestätigung „LÖSCHEN“ eintippen" htmlFor="delete-confirmation"><Input id="delete-confirmation" autoComplete="off" maxLength={20} value={deleteConfirmation} onChange={e=>setDeleteConfirmation(e.target.value)}/></Field>
       <div className="flex flex-wrap gap-2">
        <Button variant="destructive" className="min-h-10" disabled={busy||deleteConfirmation!=='LÖSCHEN'} onClick={deleteAccount}>{busy&&<LoaderCircle className="animate-spin"/>}Endgültig löschen</Button>
        <Button variant="ghost" className="min-h-10" disabled={busy} onClick={()=>{setOwnedClubs(null);setDeleteConfirmation('')}}>Abbrechen</Button>
       </div>
      </>}
     </div>
    </Card>
   </div>
  </div>

  {busy&&<p role="status" className="flex min-h-5 items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Wird gespeichert …</p>}
 </section>;
}
