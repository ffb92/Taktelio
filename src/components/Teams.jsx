import {useState} from 'react';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import ImageUpload from './ImageUpload.jsx';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Badge} from '@/components/ui/badge';
import {NativeSelect} from '@/components/ui/native-select';
import {Separator} from '@/components/ui/separator';
import {Users,Plus,LoaderCircle,ChevronDown,Trash2,UserMinus,Pencil} from 'lucide-react';

const teamRoleLabels={coach:'Trainer',player:'Spieler'};

export default function Teams({workspaceId,teams,club,role,onReload}){
 const [name,setName]=useState(''),[busy,setBusy]=useState('');
 const [openId,setOpenId]=useState(''),[rosters,setRosters]=useState({}),[picker,setPicker]=useState({}),[memberRole,setMemberRole]=useState({});
 const [renaming,setRenaming]=useState(null);
 const admin=['owner','admin'].includes(role);

 async function run(tag,action,success){
  setBusy(tag);
  try{await action();if(success)notify.success(success);onReload()}
  catch(error){notify.error(error.message)}finally{setBusy('')}
 }
 async function fetchRoster(teamId){
  const data=await apiFetch('/api/teams/roster?teamId='+encodeURIComponent(teamId),{workspaceId});
  setRosters(old=>({...old,[teamId]:data.members}));
 }
 async function changeTreasurer(team,userId){
  const treasurers=team.treasurers||[];
  const current=treasurers[0]||'';
  if(userId===current)return;
  await run('treasurer-'+team.id,async()=>{
   if(!userId){
    // Auch Altbestand mit mehreren Eintraegen vollstaendig aufloesen.
    for(const entry of treasurers)await apiFetch('/api/teams',{workspaceId,body:{action:'removeTreasurer',teamId:team.id,userId:entry}});
    return;
   }
   // Wechsel ersetzt den bisherigen Kassenwart, statt einen zweiten zu ergaenzen.
   for(const entry of treasurers)await apiFetch('/api/teams',{workspaceId,body:{action:'removeTreasurer',teamId:team.id,userId:entry}});
   await apiFetch('/api/teams',{workspaceId,body:{action:'addTreasurer',teamId:team.id,userId}});
  },'Kassenwart geändert.');
 }
 async function loadRoster(teamId){
  if(openId===teamId){setOpenId('');return}
  setOpenId(teamId);
  if(rosters[teamId])return;
  setBusy('roster');
  try{await fetchRoster(teamId)}
  catch(error){notify.error(error.message)}finally{setBusy('')}
 }

 return <div className="space-y-4">
  <form className="flex flex-col gap-2 sm:flex-row" onSubmit={e=>{e.preventDefault();run('create',async()=>{await apiFetch('/api/teams',{workspaceId,body:{action:'create',name}});setName('')},'Mannschaft angelegt.')}}>
   <div className="flex-1"><Label htmlFor="team-name" className="sr-only">Neue Mannschaft</Label><Input id="team-name" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={80} placeholder="Zum Beispiel U13 oder 2. Herren" required/></div>
   <Button className="min-h-9 shrink-0" disabled={!!busy}><Plus/>Mannschaft anlegen</Button>
  </form>
  <p className="text-xs leading-relaxed text-muted-foreground">Spieler sehen nur Termine ihrer Mannschaft. Spieler-Zugänge lädst du weiter unten per E-Mail ein.{admin?' Trainer verwalten nur die Mannschaften, denen sie hier zugeordnet sind.':''}</p>

  <div className="space-y-2">
   {teams.map(team=>{const canEdit=admin||team.myRole==='coach';const treasurers=team.treasurers||[];const treasurer=treasurers[0]||'';const otherTreasurers=treasurers.slice(1);return <div key={team.id} className="overflow-hidden rounded-xl border border-border bg-card">
    <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
     {canEdit
      ? <ImageUpload compact scope="team" id={team.id} workspaceId={workspaceId} label={'Bild für '+team.name} className="size-9" disabled={!!busy} fallback={<Users className="size-4"/>}/>
      : <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-secondary text-primary"><Users className="size-4"/></span>}
     <div className="min-w-0 flex-1">
      {renaming?.id===team.id?<form className="flex gap-2" onSubmit={e=>{e.preventDefault();run('rename-'+team.id,async()=>{await apiFetch('/api/teams',{workspaceId,body:{action:'rename',id:team.id,name:renaming.name}});setRenaming(null)},'Mannschaft umbenannt.')}}>
       <Input aria-label="Mannschaftsname" className="h-8 max-w-64" value={renaming.name} onChange={e=>setRenaming({...renaming,name:e.target.value})} minLength={2} maxLength={80} required autoFocus/>
       <Button size="sm">Speichern</Button>
       <Button type="button" size="sm" variant="ghost" onClick={()=>setRenaming(null)}>Abbrechen</Button>
      </form>:<p className="truncate text-sm font-medium">{team.name}</p>}
      <p className="text-xs text-muted-foreground">{team.memberCount} {team.memberCount===1?'Person':'Personen'}{team.myRole?` · Du bist ${teamRoleLabels[team.myRole]}`:''}</p>
     </div>
     <Button type="button" variant="ghost" size="xs" onClick={()=>loadRoster(team.id)} aria-expanded={openId===team.id}><ChevronDown className={openId===team.id?'rotate-180 transition-transform':''}/>{openId===team.id?'Schließen':'Mitglieder'}</Button>
     {canEdit&&<Button type="button" variant="ghost" size="xs" onClick={()=>setRenaming({id:team.id,name:team.name})} aria-label={'Mannschaft '+team.name+' umbenennen'}><Pencil/></Button>}
     {admin&&<Button type="button" variant="ghost" size="xs" className="text-destructive hover:text-destructive" disabled={!!busy} onClick={()=>{if(confirm(`Mannschaft „${team.name}“ mit allen Terminen löschen?`))run('delete-'+team.id,()=>apiFetch('/api/teams',{workspaceId,body:{action:'delete',id:team.id}}),'Mannschaft gelöscht.')}} aria-label={'Mannschaft '+team.name+' löschen'}><Trash2/></Button>}
    </div>

    {openId===team.id&&<div className="border-t border-border bg-background/35 px-3 py-3">
     {busy==='roster'&&!rosters[team.id]&&<p role="status" className="flex items-center gap-2 text-xs text-muted-foreground"><LoaderCircle className="size-3.5 animate-spin"/>Mitglieder werden geladen …</p>}
     <div className="divide-y divide-border">
      {(rosters[team.id]||[]).map(member=><div key={member.userId} className="flex items-center justify-between gap-3 py-2">
       <span className="min-w-0"><span className="block truncate text-sm">{member.name}</span>{member.email&&<span className="block truncate text-xs text-muted-foreground">{member.email}</span>}</span>
       <div className="flex shrink-0 items-center gap-1.5">
        <Badge variant="secondary">{member.deleted?'Gelöscht':teamRoleLabels[member.role]||member.role}</Badge>
        {!member.deleted&&admin&&<Button type="button" variant="ghost" size="xs" className="text-muted-foreground" disabled={!!busy} onClick={()=>{if(confirm(`${member.name} aus „${team.name}“ entfernen?`))run('remove-'+member.userId,async()=>{await apiFetch('/api/teams',{workspaceId,body:{action:'removeMember',teamId:team.id,userId:member.userId}});await fetchRoster(team.id)},'Person entfernt.')}} aria-label={member.name+' entfernen'}><UserMinus/></Button>}
        {!member.deleted&&!admin&&canEdit&&member.role==='player'&&<Button type="button" variant="ghost" size="xs" className="text-muted-foreground" disabled={!!busy} onClick={()=>{if(confirm(`${member.name} aus „${team.name}“ entfernen?`))run('remove-'+member.userId,async()=>{await apiFetch('/api/teams',{workspaceId,body:{action:'removeMember',teamId:team.id,userId:member.userId}});await fetchRoster(team.id)},'Person entfernt.')}} aria-label={member.name+' entfernen'}><UserMinus/></Button>}
       </div>
      </div>)}
      {rosters[team.id]&&!rosters[team.id].length&&<p className="py-2 text-xs text-muted-foreground">Noch niemand in dieser Mannschaft.</p>}
     </div>
     {admin&&<div className="mt-3 border-t border-border pt-3">
      <Label htmlFor={'team-treasurer-'+team.id} className="mb-1.5">Kassenwart</Label>
      <NativeSelect id={'team-treasurer-'+team.id} aria-label={'Kassenwart für '+team.name} className="min-h-11" value={treasurer} disabled={!!busy} onChange={e=>changeTreasurer(team,e.target.value)}>
       <option value="">Kein Kassenwart</option>
       {(club?.members||[]).filter(m=>!otherTreasurers.includes(m.user_id)).map(m=><option key={m.user_id} value={m.user_id}>{m.email}</option>)}
      </NativeSelect>
     </div>}
     {canEdit&&club?.members?.length>0&&<>
      <Separator className="my-3"/>
      <form className="flex flex-col gap-2 sm:flex-row sm:items-end" onSubmit={e=>{e.preventDefault();const userId=picker[team.id];if(!userId)return;run('add-'+team.id,async()=>{await apiFetch('/api/teams',{workspaceId,body:{action:'addMember',teamId:team.id,userId,role:memberRole[team.id]||'player'}});setPicker(old=>({...old,[team.id]:''}));setMemberRole(old=>({...old,[team.id]:'player'}));await fetchRoster(team.id)},'Person hinzugefügt.')}}>
       <div className="flex-1"><Label htmlFor={'team-member-'+team.id} className="mb-1.5">Vereinsmitglied hinzufügen</Label><NativeSelect id={'team-member-'+team.id} value={picker[team.id]||''} onChange={e=>setPicker(old=>({...old,[team.id]:e.target.value}))}><option value="">Person wählen</option>{club.members.filter(m=>!(rosters[team.id]||[]).some(r=>r.userId===m.user_id)).map(m=><option key={m.user_id} value={m.user_id}>{m.email}</option>)}</NativeSelect></div>
       {admin&&<div className="sm:w-40"><Label htmlFor={'team-role-'+team.id} className="mb-1.5">Rolle</Label><NativeSelect id={'team-role-'+team.id} value={memberRole[team.id]||'player'} onChange={e=>setMemberRole(old=>({...old,[team.id]:e.target.value}))}><option value="player">Spieler</option><option value="coach">Trainer</option></NativeSelect></div>}
       <Button variant="outline" disabled={!!busy||!picker[team.id]}><Plus/>Hinzufügen</Button>
      </form>
     </>}
     {!canEdit&&!admin&&<p className="mt-3 text-xs leading-relaxed text-muted-foreground">Spieler fügst du über die Einladung unten hinzu.</p>}
    </div>}
   </div>})}
   {!teams.length&&<p className="rounded-xl border border-dashed border-border bg-background/50 px-4 py-5 text-center text-sm text-muted-foreground">Noch keine Mannschaft. Lege die erste Mannschaft an, um Termine zu planen.</p>}
  </div>

 </div>;
}
