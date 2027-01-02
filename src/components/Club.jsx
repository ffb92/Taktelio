import {useEffect,useState} from 'react';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import ImageUpload from './ImageUpload.jsx';
import SocialLogoField from './SocialLogoField.jsx';
import Cash from './Cash.jsx';
import {Building2,Users,ShieldCheck,Mail,Link2,Copy,LoaderCircle,UserCheck,UserMinus} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Badge} from '@/components/ui/badge';
import {NativeSelect} from '@/components/ui/native-select';
import {Separator} from '@/components/ui/separator';
import {ROLE_LABELS as roles,TEAM_ROLE_LABELS,EXTRA_PERMISSION_GRANTS} from '../../shared/permissions.mjs';

// cash.write ist kraft Vereinsrolle oder Teamrolle wirksam; ein Vereins-Spieler
// erhält keine Rechte aus einer Coach-Zeile (Rollenpräzedenz). Abgeleitet aus
// dem Katalog, damit die Anzeige nicht von shared/permissions.mjs abdriftet.
const cashGrant=EXTRA_PERMISSION_GRANTS['cash.write']||{workspace:[],team:[]};
function effectiveCash(workspaceRole,teamRole){
 return cashGrant.workspace.includes(workspaceRole)||(!(workspaceRole==='player'&&teamRole==='coach')&&cashGrant.team.includes(teamRole));
}

function Field({label,htmlFor,children,hint}){
 return <div className="space-y-1.5"><Label htmlFor={htmlFor}>{label}</Label>{children}{hint&&<p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}</div>;
}

export default function Club({workspaceId,onRename,user}){
 const [club,setClub]=useState(null),[name,setName]=useState(''),[email,setEmail]=useState(''),[link,setLink]=useState(''),[busy,setBusy]=useState(false),[teams,setTeams]=useState([]),[inviteRole,setInviteRole]=useState('trainer'),[inviteTeam,setInviteTeam]=useState('');
 const [transferTo,setTransferTo]=useState('');
 const [memberBusy,setMemberBusy]=useState('');
 const [logo,setLogo]=useState(null);
 const [tab,setTab]=useState('verein'),[cashTeams,setCashTeams]=useState([]);
 const owner=club?.role==='owner';
 const admin=club&&['owner','admin'].includes(club.role);
 const request=(path,body)=>apiFetch(path,{workspaceId,body});
 const applyClub=d=>{setClub({...d.club,role:d.role,members:d.members||[],invitations:d.invitations||[],memberTeams:d.memberTeams||[]});setLogo(d.logo??null);setName(d.club.name)};
 async function reload(){const d=await request('/api/club');applyClub(d)}
 useEffect(()=>{const controller=new AbortController();setTab('verein');setCashTeams([]);apiFetch('/api/club',{workspaceId,signal:controller.signal}).then(applyClub).catch(e=>{if(e.name!=='AbortError')notify.error(e.message)});apiFetch('/api/teams',{workspaceId,signal:controller.signal}).then(d=>setTeams(d.teams||[])).catch(e=>{if(e.name!=='AbortError')notify.error(e.message)});apiFetch('/api/cash',{workspaceId,signal:controller.signal}).then(d=>{if(!controller.signal.aborted)setCashTeams(Array.isArray(d?.teams)?d.teams:[])}).catch(()=>{});return()=>controller.abort()},[workspaceId]);
 async function run(action){setBusy(true);try{await action()}catch(error){notify.error(error.message)}finally{setBusy(false)}}
 async function changeRole(member,role){
  setMemberBusy(member.user_id);
  try{await request('/api/club/member',{action:'role',userId:member.user_id,role});await reload();notify.success('Rolle geändert.')}
  catch(error){notify.error(error.message)}finally{setMemberBusy('')}
 }
 async function removeMember(member){
  setMemberBusy(member.user_id);
  try{await request('/api/club/member',{action:'remove',userId:member.user_id});await reload();notify.success('Person aus dem Verein entfernt.')}
  catch(error){notify.error(error.message)}finally{setMemberBusy('')}
 }
 async function changePermission(member,teamId,enabled){
  setMemberBusy(member.user_id);
  try{await request('/api/club/member',{action:'permission',userId:member.user_id,teamId,permission:'cash.write',enabled});await reload();notify.success('Kassenwart gespeichert.')}
  catch(error){notify.error(error.message)}finally{setMemberBusy('')}
 }

 if(!club)return <Card className="items-center py-16"><p className="flex items-center gap-3 text-sm text-muted-foreground" role="status"><LoaderCircle className="size-4 animate-spin"/>Vereinsdaten werden geladen …</p></Card>;

 return <section className="space-y-5">
  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
   <div className="min-w-0">
    <div className="flex flex-wrap items-center gap-2.5">
     <h2 className="truncate font-display text-[2.15rem] font-semibold leading-[0.95]">{club.name}</h2>
     <Badge variant="secondary" className="w-fit"><ShieldCheck className="size-3.5"/>Deine Rolle: {roles[club.role]||club.role}</Badge>
    </div>
    <p className="mt-0.5 text-sm text-muted-foreground">Vereinsverwaltung</p>
   </div>
   {admin
    ? <ImageUpload scope="workspace" id={club.id} workspaceId={workspaceId} label="Vereinsbild" className="size-14" disabled={busy} fallback={<Building2 className="size-6"/>}/>
    : <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-secondary text-primary"><Building2 className="size-6"/></span>}
  </div>

  {cashTeams.length>0&&<div role="tablist" aria-label="Verein und Kasse" className="flex flex-wrap gap-2">
   <Button id="club-tab-verein" type="button" role="tab" aria-selected={tab==='verein'} aria-controls="club-panel-verein" tabIndex={tab==='verein'?0:-1} variant={tab==='verein'?'default':'outline'} className="min-h-11" onClick={()=>setTab('verein')} onKeyDown={e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();setTab('kasse')}}}>Verein</Button>
   <Button id="club-tab-kasse" type="button" role="tab" aria-selected={tab==='kasse'} aria-controls="club-panel-kasse" tabIndex={tab==='kasse'?0:-1} variant={tab==='kasse'?'default':'outline'} className="min-h-11" onClick={()=>setTab('kasse')} onKeyDown={e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();setTab('verein')}}}>Kasse</Button>
  </div>}

  {cashTeams.length>0&&tab==='kasse'
   ? <div role="tabpanel" id="club-panel-kasse" aria-labelledby="club-tab-kasse"><Cash workspaceId={workspaceId} user={user}/></div>
   : <div role="tabpanel" id="club-panel-verein" aria-labelledby={cashTeams.length>0?'club-tab-verein':undefined}>
  <Card className="gap-0 overflow-hidden py-0">
   {admin&&<>
    <div className="px-5 py-5"><SocialLogoField workspaceId={workspaceId} logo={logo} canManage={admin} onChanged={setLogo}/></div>
    <Separator/>
   </>}
   <form onSubmit={e=>{e.preventDefault();run(async()=>{const d=await request('/api/club',{name});onRename(d.club);setClub(old=>old?{...old,name:d.club.name}:old);notify.success('Vereinsdaten gespeichert.')})}}>
    <div className="px-5 py-5"><Field label="Vereinsname" htmlFor="club-name"><Input id="club-name" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={100} disabled={!admin} required/></Field></div>
    {admin&&<div className="border-t px-5 py-4"><Button disabled={busy}>{busy&&<LoaderCircle className="animate-spin"/>}Verein speichern</Button></div>}
   </form>

   {admin&&<>
    <Separator/>
    <div className="px-5 py-5">
     <h3 className="flex items-center gap-2 text-sm font-semibold"><Users className="size-4 text-primary"/>Mitglieder</h3>
     <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Rollen lassen sich hier ändern. Entfernen löst nur die Vereins- und Mannschaftszugehörigkeit, keine Termine oder Pläne.</p>
     <div className="mt-3 divide-y divide-border overflow-hidden rounded-lg border border-border">
      {club.members.map(m=>{
       const self=m.user_id===user?.id,ownerRow=m.role==='owner';
       const busyRow=memberBusy===m.user_id;
       // Je Mannschaft eine Zeile; die RPC liefert pro Person und Mannschaft eine
       // Zeile je Zusatzrecht, deshalb nach team_id gruppieren und Rechte sammeln.
       const byTeam=new Map();
       for(const row of club.memberTeams.filter(t=>t.user_id===m.user_id)){
        const entry=byTeam.get(row.team_id)||{...row,permissions:[]};
        if(row.permission)entry.permissions.push(row.permission);
        byTeam.set(row.team_id,entry);
       }
       const memberTeams=[...byTeam.values()];
       return <div className="px-3 py-2.5" key={m.user_id}>
        <div className="flex flex-wrap items-center justify-between gap-2">
         <span className="min-w-0 flex-1">
          <span className="block truncate text-sm">{m.email}{self?' (du)':''}</span>
          {m.teams?.length>0&&<span className="block truncate text-xs text-muted-foreground">{m.teams.join(' · ')}</span>}
         </span>
         <div className="flex shrink-0 items-center gap-1.5">
          {ownerRow?<Badge variant="secondary">{roles.owner}</Badge>:m.role==='owner'?null:<NativeSelect aria-label={`Rolle von ${m.email}`} className="h-8 w-auto" value={m.role} disabled={busyRow||self} onChange={e=>changeRole(m,e.target.value)}>
           <option value="admin">Administrator</option>
           <option value="trainer">Trainer</option>
           <option value="player">Spieler</option>
          </NativeSelect>}
          {!ownerRow&&!self&&<Button type="button" variant="ghost" size="xs" className="text-destructive hover:text-destructive" disabled={busyRow} onClick={()=>{if(confirm(`${m.email} aus dem Verein entfernen? Mannschaftszugehörigkeit wird gelöst; Termine und Pläne bleiben.`))removeMember(m)}} aria-label={`${m.email} entfernen`}>{busyRow?<LoaderCircle className="animate-spin"/>:<UserMinus/>}</Button>}
         </div>
        </div>
        {/* Spec Abschnitt 8: Teamliste je Mitglied, ausser beim Inhaber. */}
        {!ownerRow&&memberTeams.length>0&&<div className="mt-1.5 space-y-1 border-t border-border/60 pt-1.5">
         {memberTeams.map(t=>{
          // Admin und Team-Coach haben cash.write ohnehin; ein Vereins-Spieler
          // bekommt keine Rechte aus einer Coach-Zeile (Rollenpräzedenz).
          const effective=effectiveCash(m.role,t.team_role);
          const adminRole=cashGrant.workspace.includes(m.role);
          const hint=adminRole?'darf als Vereinsadmin':effective?'darf als Trainer':'';
          return <div className="flex flex-wrap items-center justify-between gap-2 text-xs" key={t.team_id}>
           <span className="min-w-0 truncate text-muted-foreground">{t.team_name} · {TEAM_ROLE_LABELS[t.team_role]||t.team_role}</span>
           <label className={`flex min-h-11 items-center gap-2 ${hint||busyRow?'':'cursor-pointer'}`}>
            <input type="checkbox" className="size-5 accent-primary" aria-label={`Kassenwart für ${t.team_name} (${m.email})`} checked={effective||t.permissions.includes('cash.write')} disabled={effective||busyRow} onChange={e=>changePermission(m,t.team_id,e.target.checked)}/>
            <span>Kassenwart</span>
            {hint&&<span className="text-muted-foreground">{hint}</span>}
           </label>
          </div>;
         })}
        </div>}
       </div>;
      })}
     </div>
    </div>
   </>}

   {admin&&(()=>{
    // Trainer ohne Mannschaft sehen keine Termine und keine Teilnehmernamen.
    // Der Hinweis nennt sie, bevor jemand vergeblich sucht.
    const unassigned=club.members.filter(m=>m.role==='trainer'&&!(m.teams?.length));
    if(!unassigned.length)return null;
    return <>
     <Separator/>
     <div className="px-5 py-4">
      <div role="status" className="rounded-lg border border-amber-500/30 border-l-[3px] border-l-amber-500/70 bg-amber-500/5 px-4 py-3 text-sm leading-relaxed">
       <p className="font-medium">Trainer ohne Mannschaftszuordnung</p>
       <p className="mt-0.5 text-xs text-muted-foreground">{unassigned.map(m=>m.email).join(', ')} {unassigned.length===1?'sieht':'sehen'} keine Termine, bis eine Mannschaft zugeordnet ist. Zuordnen unter „Mannschaft“ beim jeweiligen Team mit der Rolle „Trainer“.</p>
      </div>
     </div>
    </>;
   })()}

   {owner&&club.members.some(m=>m.role!=='owner')&&<>
    <Separator/>
    <div className="px-5 py-5">
     <h3 className="flex items-center gap-2 text-sm font-semibold"><UserCheck className="size-4 text-primary"/>Inhaberschaft übergeben</h3>
     <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Nur ein Inhaber kann den Verein übergeben. Wähle dafür ein Vereinsmitglied; du bleibst als Trainer im Verein, verlierst aber die Inhaberrechte. Das brauchst du, bevor du dein Konto löschen kannst.</p>
     <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
      <div className="flex-1"><Label htmlFor="club-transfer" className="mb-1.5">Neue Person als Inhaber</Label><NativeSelect id="club-transfer" value={transferTo} onChange={e=>setTransferTo(e.target.value)}><option value="">Person wählen</option>{club.members.filter(m=>m.role!=='owner').map(m=><option key={m.user_id} value={m.user_id}>{m.email}</option>)}</NativeSelect></div>
      <Button variant="outline" className="min-h-10" disabled={busy||!transferTo} onClick={()=>{if(confirm('Inhaberschaft wirklich übergeben? Du behältst nur noch Trainer-Rechte.'))run(async()=>{await apiFetch('/api/account/transfer',{body:{workspaceId,userId:transferTo}});setTransferTo('');await reload();notify.success('Inhaberschaft übergeben. Du bist jetzt Trainer.')})}}><UserCheck/>Übergeben</Button>
     </div>
    </div>
   </>}
  </Card>

  {club.role!=='player'&&<Card className="gap-0 overflow-hidden py-0">
   <div className="border-b border-border bg-background/35 px-5 py-3.5"><h3 className="flex items-center gap-2 text-sm font-semibold"><Mail className="size-4 text-primary"/>Mitglied einladen</h3></div>
   <form className="space-y-3 px-5 py-5" onSubmit={e=>{e.preventDefault();run(async()=>{const role=admin?inviteRole:'player';const teamId=role==='player'?(inviteTeam||teams[0]?.id||''):null;if(role==='player'&&!teamId)return notify.error('Bitte zuerst eine Mannschaft anlegen.');const d=await request('/api/club/invite',{email,role,teamId});setLink(d.url);setEmail('');await reload();notify.success(role==='player'?'Einladung für einen Spieler erstellt. Bitte den Link weitergeben.':'Einladung für einen Trainer erstellt. Bitte den Link weitergeben.')})}}>
    <div className="grid gap-3 sm:grid-cols-2">
     <Field label="Rolle" htmlFor="invite-role">{admin?<NativeSelect id="invite-role" value={inviteRole} onChange={e=>setInviteRole(e.target.value)}><option value="trainer">Trainer</option><option value="player">Spieler</option></NativeSelect>:<Input id="invite-role" readOnly value="Spieler"/>}</Field>
     {(admin?inviteRole:'player')==='player'&&<Field label="Mannschaft" htmlFor="invite-team"><NativeSelect id="invite-team" required value={inviteTeam||teams[0]?.id||''} onChange={e=>setInviteTeam(e.target.value)}>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</NativeSelect></Field>}
    </div>
    <Field label="E-Mail-Adresse" htmlFor="invite-email"><div className="flex flex-col gap-2 sm:flex-row"><Input id="invite-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} required/><Button className="min-h-9 shrink-0" disabled={busy||((admin?inviteRole:'player')==='player'&&!teams.length)}>Einladungslink erstellen</Button></div></Field>
    {(admin?inviteRole:'player')==='player'&&!teams.length&&<p className="text-xs leading-relaxed text-muted-foreground">Lege zuerst eine Mannschaft an. Spieler werden ihr beim Beitritt automatisch zugeordnet.</p>}
    <p className="text-xs leading-relaxed text-muted-foreground">Der Link gilt sieben Tage. Es wird keine E-Mail automatisch versendet.</p>
    {link&&<div className="space-y-1.5">
     <Label htmlFor="invite-link">Einladungslink</Label>
     <div className="flex flex-col gap-2 sm:flex-row">
      <Input id="invite-link" readOnly value={link} onFocus={e=>e.target.select()} className="font-mono text-xs"/>
      <Button type="button" variant="outline" className="shrink-0" onClick={()=>run(async()=>{await navigator.clipboard.writeText(link);notify.success('Einladungslink kopiert.')})}><Copy/>Link kopieren</Button>
     </div>
    </div>}
   </form>

   <Separator/>
   <div className="px-5 py-5">
    <h3 className="flex items-center gap-2 text-sm font-semibold"><Link2 className="size-4 text-primary"/>Einladungen</h3>
    <div className="mt-3 space-y-2">
     {club.invitations.map(i=>{const state=i.accepted_at?'Angenommen':i.revoked_at?'Widerrufen':Date.parse(i.expires_at)<Date.now()?'Abgelaufen':'Offen';const teamName=teams.find(t=>t.id===i.team_id)?.name;return <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/40 px-3 py-2.5" key={i.id}><span className="min-w-0 truncate text-sm">{i.email} · {(i.role||'trainer')==='player'?'Spieler':'Trainer'}{teamName?` · ${teamName}`:''} · {state}</span>{state==='Offen'&&<Button variant="outline" size="xs" className="min-h-11" disabled={busy} onClick={()=>run(async()=>{await request('/api/club/revoke',{id:i.id});await reload()})}>Widerrufen</Button>}</div>})}
     {!club.invitations.length&&<p className="text-xs text-muted-foreground">Noch keine Einladung erstellt.</p>}
    </div>
   </div>
  </Card>}

  {busy&&<p role="status" className="flex min-h-5 items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Wird gespeichert …</p>}
   </div>}
 </section>;
}
