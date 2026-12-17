import React,{useEffect,useState} from 'react';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import ImageUpload from './ImageUpload.jsx';
import {UserRound,LockKeyhole,ShieldCheck,Building2,LoaderCircle,Eye,Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Badge} from '@/components/ui/badge';
import {NativeSelect} from '@/components/ui/native-select';

const roles={owner:'Vereinsinhaber',admin:'Administrator',trainer:'Trainer',player:'Spieler'};

function Field({label,htmlFor,children,hint}){
 return <div className="space-y-1.5"><Label htmlFor={htmlFor}>{label}</Label>{children}{hint&&<p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}</div>;
}

export default function Profile({user,workspaceId,workspaces,onSwitch,onUserUpdate,onLogout,busy:aiBusy}){
 const [password,setPassword]=useState(''),[busy,setBusy]=useState(false);
 const [profile,setProfile]=useState(()=>({firstName:'',lastName:'',displayName:'',team:'',qualification:'',phone:'',...user.profile}));
 const [visibility,setVisibility]=useState(()=>({phone:'coaches',...user.visibility}));
 const [ownedClubs,setOwnedClubs]=useState(null);
 const [teams,setTeams]=useState([]);
 const profileInput=(key,value)=>setProfile(old=>({...old,[key]:value}));
 const role=workspaces.find(w=>w.id===workspaceId)?.role;
 const displayName=profile.displayName||[profile.firstName,profile.lastName].filter(Boolean).join(' ')||user.email;
 const initials=(()=>{const parts=displayName.trim().split(/\s+/).filter(Boolean);return ((parts[0]?.[0]||'')+(parts.length>1?parts[parts.length-1][0]:'')).toUpperCase()||'T'})();
 async function run(action){setBusy(true);try{await action()}catch(error){notify.error(error.message)}finally{setBusy(false)}}
 // Mannschaften der Person kommen aus der echten Zuordnung, nicht aus dem
 // Profiltext. Wer selbst eine Mannschaft angelegt hat, ist dort Trainer.
 useEffect(()=>{const controller=new AbortController();apiFetch('/api/teams',{workspaceId,signal:controller.signal}).then(d=>setTeams((d.teams||[]).filter(t=>t.myRole))).catch(()=>{});return()=>controller.abort()},[workspaceId]);
 async function loadDeletion(){
  setOwnedClubs(null);
  try{const d=await apiFetch('/api/account/status',{body:{}});setOwnedClubs(d.status.ownedClubs||[])}
  catch(error){notify.error(error.message)}
 }
 async function deleteAccount(){
  setBusy(true);
  try{await apiFetch('/api/account/delete',{body:{confirm:true}});await onLogout?.()}
  catch(error){notify.error(error.message);setBusy(false)}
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
    <form onSubmit={e=>{e.preventDefault();run(async()=>{const d=await apiFetch('/api/auth/profile',{body:{profile,visibility}});setProfile(d.user.profile);setVisibility(d.user.visibility);onUserUpdate(d.user);notify.success('Profil gespeichert.')})}}>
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

    <Card className="gap-0 overflow-hidden border-destructive/30 py-0">
     <div className="border-b border-destructive/20 bg-destructive/[0.05] px-5 py-3.5"><h3 className="flex items-center gap-2 text-sm font-semibold text-destructive"><Trash2 className="size-4"/>Konto löschen</h3></div>
     <div className="space-y-3 px-5 py-5">
      {ownedClubs===null?<>
       <p className="text-xs leading-relaxed text-muted-foreground">Dein Profil, dein Name und deine Telefonnummer werden entfernt und alle Sitzungen beendet. Für Mitspieler erscheinst du danach als „Gelöschtes Mitglied“. Termine und Rückmeldungen bleiben erhalten.</p>
       <Button variant="outline" className="min-h-10 text-destructive hover:text-destructive" disabled={busy} onClick={loadDeletion}><Trash2/>Konto löschen</Button>
      </>:ownedClubs.length>0?<>
       <p className="text-xs leading-relaxed text-muted-foreground">Du bist Inhaber von {ownedClubs.map(c=>`„${c.name}“`).join(', ')}. Übergib diese Vereine zuerst unter „Verein“ an eine andere Person. Erst danach kannst du dein Konto löschen.</p>
      </>:<>
       <p className="text-xs leading-relaxed text-muted-foreground">Bitte bestätige: Dein Konto wird gelöscht und du wirst abgemeldet. Das lässt sich nicht rückgängig machen.</p>
       <div className="flex flex-wrap gap-2">
        <Button variant="destructive" className="min-h-10" disabled={busy} onClick={()=>{if(confirm('Konto endgültig löschen?'))deleteAccount()}}>{busy&&<LoaderCircle className="animate-spin"/>}Endgültig löschen</Button>
        <Button variant="ghost" className="min-h-10" disabled={busy} onClick={()=>setOwnedClubs(null)}>Abbrechen</Button>
       </div>
      </>}
     </div>
    </Card>
   </div>
  </div>

  {busy&&<p role="status" className="flex min-h-5 items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Wird gespeichert …</p>}
 </section>;
}
