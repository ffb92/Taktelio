import {useEffect,useState} from 'react';
import {ArrowLeft,CircleAlert,FolderOpen,Info,LoaderCircle,PenTool,Pencil,Pin,PinOff,Plus,Printer,RefreshCw,Share2,Trash2,Users} from 'lucide-react';
import TacticBoardEditor from './TacticBoardEditor.jsx';
import LineupEditor from './LineupEditor.jsx';
import EmptyPitch from './EmptyPitch.jsx';
import SectionHeader from './SectionHeader.jsx';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {cn} from '@/lib/utils';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {boardSvg,lineupSvg,printSvg,sharePng,tacticFilename} from '../lib/tactic-export.js';
import {TACTIC_FORMATIONS,TACTIC_MESSAGES,TACTIC_NAME_MAX} from '../../shared/tactics.mjs';

const TABS=[
 {id:'lineup',label:'Aufstellung',Icon:Users,endpoint:'/api/tactics/lineups',key:'lineups',title:'Aufstellung',lead:'Deine Aufstellungen und die deiner Mannschaft.',empty:'Noch keine Aufstellung gespeichert.',emptyText:'Lege eine Aufstellung an und ordne deine Spieler auf dem Feld an.',errorTitle:'Aufstellungen konnten nicht geladen werden.',note:'Diese Aufstellung gehört einer anderen Trainerin oder einem anderen Trainer. Du kannst sie lesen, teilen und drucken.'},
 {id:'board',label:'Taktikboard',Icon:PenTool,endpoint:'/api/tactics/boards',key:'boards',title:'Taktikboard',lead:'Deine Bretter und die deiner Mannschaft.',empty:'Noch kein Brett gespeichert.',emptyText:'Lege ein Brett an und stelle Spielzüge, Pässe und Laufwege darauf zusammen.',errorTitle:'Bretter konnten nicht geladen werden.',note:'Dieses Brett gehört einer anderen Trainerin oder einem anderen Trainer. Du kannst es lesen, teilen und drucken.'},
];

const dateFmt=new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'});
function dateText(value){
 const date=value?new Date(value):null;
 return date&&!Number.isNaN(date.getTime())?dateFmt.format(date):'';
}
const nameOf=entry=>typeof entry?.name==='string'&&entry.name.trim()?entry.name.trim():'Unbenannt';
const teamNameOf=entry=>typeof entry?.teamName==='string'&&entry.teamName.trim()?entry.teamName.trim():'Privat';
const formationOf=entry=>TACTIC_FORMATIONS.includes(entry?.formation)?entry.formation:'4-4-2';
// Angeheftete zuerst; sonst wie geliefert (zuletzt geändert zuerst).
const sortEntries=items=>[...items].sort((a,b)=>
 Number(!!b?.pinned)-Number(!!a?.pinned)
 ||(Date.parse(b?.updatedAt)||0)-(Date.parse(a?.updatedAt)||0));

function metaLine(entry){
 const date=dateText(entry?.updatedAt);
 return [teamNameOf(entry),date?`Geändert am ${date}`:''].filter(Boolean);
}

// Statische Zeichnung für die Lesansicht geteilter Einträge.
function readerSvg(entry,kind){
 const title=nameOf(entry);
 const date=dateText(entry?.updatedAt);
 const subtitle=[teamNameOf(entry),date].filter(Boolean).join(' · ');
 return kind==='board'
  ? boardSvg({title,subtitle,diagram:entry?.diagram})
  : lineupSvg({title,subtitle,slots:entry?.slots});
}

function ReadEntry({entry,kind,onBack}){
 const [sharing,setSharing]=useState(false);
 const config=TABS.find(item=>item.id===kind)||TABS[0];
 const svg=readerSvg(entry,kind);
 const title=nameOf(entry);
 const meta=metaLine(entry,kind);

 async function share(){
  if(sharing)return;
  setSharing(true);
  try{
   const result=await sharePng(svg,tacticFilename(title));
   if(result==='cancelled')return;
   notify.success('Bild erstellt.');
  }catch(error){
   notify.error(error?.message||'Das Bild konnte nicht erstellt werden.');
  }finally{setSharing(false)}
 }

 function printEntry(){
  printSvg(svg);
 }

 return <div className="mx-auto w-full max-w-[44rem] space-y-3">
  <Button type="button" variant="ghost" size="sm" className="min-h-11 self-start" onClick={onBack}><ArrowLeft/>Zurück zur Liste</Button>

  <Card className="gap-4 px-4 py-4 sm:px-5 sm:py-5">
   <div className="flex flex-wrap items-start justify-between gap-3">
    <div className="min-w-0">
     <h2 className="font-display text-2xl font-semibold leading-tight">{title}</h2>
     <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
      {meta.map((part,index)=><span key={part} className="inline-flex items-center gap-x-1.5"><span>{part}</span>{index<meta.length-1&&<span aria-hidden="true">·</span>}</span>)}
     </p>
    </div>
    <Badge className="bg-[#e7f4c4] text-[#1f3810]">Geteilt</Badge>
   </div>

   <p className="flex items-start gap-2 rounded-lg border border-border bg-background/55 px-3.5 py-3 text-xs leading-relaxed text-foreground/80">
    <Info className="mt-0.5 size-4 shrink-0 text-primary"/>
    <span>{config.note}</span>
   </p>

   <div className="overflow-hidden rounded-lg border border-border [&_svg]:block [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{__html:svg}}/>

   <div className="flex flex-wrap gap-2 border-t border-border pt-3.5">
    <Button type="button" className="min-h-11" disabled={sharing} onClick={share}><Share2/>Teilen</Button>
    <Button type="button" variant="outline" className="min-h-11" onClick={printEntry}><Printer/>Drucken</Button>
   </div>
  </Card>
 </div>;
}

export default function Tactics({workspaceId,initialOpen=null,onOpened}){
 const [tab,setTab]=useState('lineup');
 const [list,setList]=useState({status:'loading',items:[],error:''});
 const [counts,setCounts]=useState({});
 const [view,setView]=useState({mode:'list'});
 const [teams,setTeams]=useState([]);
 const [renaming,setRenaming]=useState(null);
 const [busy,setBusy]=useState(false);
 const [openId,setOpenId]=useState(null);
 const [reload,setReload]=useState(0);
 const config=TABS.find(item=>item.id===tab)||TABS[0];

 const reloadList=()=>setReload(value=>value+1);

 // Mannschaften für die Editoren; ein Fehler lässt die Liste leer.
 useEffect(()=>{
  const controller=new AbortController();
  apiFetch('/api/teams',{workspaceId,signal:controller.signal})
   .then(data=>{if(!controller.signal.aborted)setTeams(Array.isArray(data?.teams)?data.teams:[])})
   .catch(()=>{});
  return()=>controller.abort();
 },[workspaceId]);

 // Direktöffnen aus einem Termin: Reiter wählen und den Eintrag laden.
 useEffect(()=>{
  if(!initialOpen?.id)return undefined;
  const active=TABS.find(item=>item.id===initialOpen.kind)||TABS[0];
  setTab(active.id);
  const controller=new AbortController();
  apiFetch(active.endpoint+'?id='+encodeURIComponent(initialOpen.id),{workspaceId,signal:controller.signal})
   .then(data=>{
    if(controller.signal.aborted)return;
    const full=active.id==='board'?data?.board:data?.lineup;
    if(!full){notify.error('Eintrag nicht gefunden.');return}
    setView(full.isOwner===false?{mode:'read',entry:full,kind:active.id}:{mode:'edit',initial:full,kind:active.id});
   })
   .catch(error=>{if(error?.name!=='AbortError'&&!controller.signal.aborted)notify.error(error?.message||'Der Eintrag konnte nicht geladen werden.')})
   .finally(()=>{if(!controller.signal.aborted)onOpened?.()});
  return()=>controller.abort();
 },[initialOpen?.id,initialOpen?.kind,workspaceId]);

 // Liste je Reiter laden; ein Wechsel bricht die vorige Anfrage ab.
 useEffect(()=>{
  const controller=new AbortController();
  const active=TABS.find(item=>item.id===tab)||TABS[0];
  setList({status:'loading',items:[],error:''});
  apiFetch(active.endpoint,{workspaceId,signal:controller.signal})
   .then(data=>{
    if(controller.signal.aborted)return;
    const items=Array.isArray(data?.[active.key])?data[active.key]:[];
    setList({status:'ready',items:sortEntries(items),error:''});
    setCounts(old=>({...old,[tab]:items.length}));
   })
   .catch(error=>{
    if(error?.name==='AbortError'||controller.signal.aborted)return;
    setList({status:'error',items:[],error:error?.message||'Anfrage fehlgeschlagen.'});
   });
  return()=>controller.abort();
 },[tab,workspaceId,reload]);

 function newEntry(){
  setView({mode:'edit',initial:null,kind:tab});
 }

 async function openEntry(entry){
  if(openId)return;
  const active=TABS.find(item=>item.id===tab)||TABS[0];
  setOpenId(entry.id);
  try{
   const data=await apiFetch(active.endpoint+'?id='+encodeURIComponent(entry.id),{workspaceId});
   const full=tab==='board'?data?.board:data?.lineup;
   if(!full){notify.error('Eintrag nicht gefunden.');return}
   const shared=full.isOwner===false||entry.isOwner===false;
   if(shared)setView({mode:'read',entry:full,kind:tab});
   else setView({mode:'edit',initial:full,kind:tab});
  }catch(error){
   notify.error(error?.message||'Der Eintrag konnte nicht geladen werden.');
  }finally{setOpenId(null)}
 }

 function handleSaved(){
  setRenaming(null);
  setView({mode:'list'});
  reloadList();
 }

 function startRename(entry){
  setRenaming({id:entry.id,value:typeof entry?.name==='string'?entry.name:''});
 }

 async function submitRename(event,entry){
  if(event)event.preventDefault();
  if(busy||!renaming)return;
  const name=renaming.value.trim();
  if(!name||name.length>TACTIC_NAME_MAX){notify.error(TACTIC_MESSAGES.name);return}
  const active=TABS.find(item=>item.id===tab)||TABS[0];
  setBusy(true);
  try{
   // PUT ersetzt den ganzen Eintrag: erst den vollständigen Stand laden.
   const data=await apiFetch(active.endpoint+'?id='+encodeURIComponent(entry.id),{workspaceId});
   const full=tab==='board'?data?.board:data?.lineup;
   if(!full||!full.id){notify.error('Eintrag nicht gefunden.');return}
   const body=tab==='board'
    ? {id:full.id,name,teamId:full.teamId??null,formation:formationOf(full),diagram:full.diagram}
    : {id:full.id,name,teamId:full.teamId??null,formation:formationOf(full),slots:full.slots};
   await apiFetch(active.endpoint,{workspaceId,method:'PUT',body});
   setRenaming(null);
   notify.success('Eintrag umbenannt.');
   reloadList();
  }catch(error){
   notify.error(error?.message||'Der Eintrag konnte nicht umbenannt werden.');
  }finally{setBusy(false)}
 }

 async function togglePin(entry){
  if(busy)return;
  const active=TABS.find(item=>item.id===tab)||TABS[0];
  const next=!entry.pinned;
  setBusy(true);
  try{
   await apiFetch(active.endpoint+'?id='+encodeURIComponent(entry.id),{workspaceId,method:'PATCH',body:{pinned:next}});
   notify.success(next?'Eintrag angeheftet.':'Eintrag gelöst.');
   reloadList();
  }catch(error){
   notify.error(error?.message||'Eintrag konnte nicht angeheftet werden.');
  }finally{setBusy(false)}
 }

 async function deleteEntry(entry){
  if(busy)return;
  if(!confirm('Eintrag wirklich löschen?'))return;
  const active=TABS.find(item=>item.id===tab)||TABS[0];
  setBusy(true);
  try{
   await apiFetch(active.endpoint+'?id='+encodeURIComponent(entry.id),{workspaceId,method:'DELETE'});
   if(renaming?.id===entry.id)setRenaming(null);
   notify.success('Eintrag gelöscht.');
   reloadList();
  }catch(error){
   notify.error(error?.message||'Der Eintrag konnte nicht gelöscht werden.');
  }finally{setBusy(false)}
 }

 if(view.mode==='edit'){
  return view.kind==='lineup'
   ? <LineupEditor key={(view.initial?.id||'new')+':lineup'} workspaceId={workspaceId} teams={teams} initial={view.initial} onSaved={handleSaved} onBack={()=>setView({mode:'list'})}/>
   : <TacticBoardEditor key={(view.initial?.id||'new')+':board'} workspaceId={workspaceId} teams={teams} initial={view.initial} onSaved={handleSaved} onBack={()=>setView({mode:'list'})}/>;
 }

 if(view.mode==='read'){
  return <ReadEntry entry={view.entry} kind={view.kind} onBack={()=>setView({mode:'list'})}/>;
 }

 const Icon=config.Icon;

 return <section>
  <SectionHeader title="Taktik" description="Bretter für Spielzüge, Aufstellungen für die Startelf."/>

  <nav aria-label="Taktik" className="mb-6 grid w-full grid-cols-2 items-center gap-1 rounded-lg border border-border bg-card p-1 sm:inline-flex sm:w-auto">
   {TABS.map(item=>{
    const active=tab===item.id;
    const count=counts[item.id]??0;
    const TabIcon=item.Icon;
    return <button key={item.id} type="button" aria-pressed={active} onClick={()=>{setTab(item.id);setRenaming(null)}} className={cn('flex min-h-11 items-center justify-center gap-1.5 rounded-md px-2 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:gap-2 sm:px-4 sm:text-sm',active?'bg-primary text-primary-foreground':'text-muted-foreground hover:bg-secondary/70 hover:text-foreground')}>
     <TabIcon aria-hidden="true" className={cn('hidden size-4 shrink-0 min-[380px]:block',active?'text-brand-lime':'text-muted-foreground')}/>
     <span>{item.label}</span>
     <span aria-hidden="true" className={cn('rounded-[5px] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',active?'bg-primary-foreground/15 text-primary-foreground':'bg-secondary text-secondary-foreground')}>{count}</span>
    </button>;
   })}
  </nav>

  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
   <div>
    <h3 className="font-display text-[1.7rem] font-semibold leading-none">{config.title}</h3>
    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{config.lead}</p>
   </div>
   <div className="flex flex-wrap items-center gap-2">
    {list.status==='ready'&&<Badge variant="secondary" className="w-fit">{list.items.length} gespeichert</Badge>}
    {list.status==='ready'&&list.items.length>0&&<Button type="button" className="min-h-11" onClick={newEntry}><Plus/>Neu</Button>}
   </div>
  </div>

  {list.status==='loading'&&<Card className="items-center py-10">
   <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Einträge werden geladen …</p>
  </Card>}

  {list.status==='error'&&<Card role="alert" className="items-start gap-0 border-[#e0b3ac] bg-[#fbece9] px-5 py-5">
   <div className="flex items-start gap-3">
    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-destructive/10 text-destructive"><CircleAlert className="size-5"/></span>
    <div className="min-w-0">
     <h3 className="font-display text-xl font-semibold leading-tight">{config.errorTitle}</h3>
     <p className="mt-1 text-sm leading-relaxed text-foreground/80">Prüfe deine Verbindung und versuche es noch einmal. Deine gespeicherten Einträge bleiben erhalten.</p>
     {list.error&&<p className="mt-1 text-xs leading-relaxed text-foreground/70">{list.error}</p>}
    </div>
   </div>
   <Button type="button" variant="outline" className="mt-4 min-h-11" onClick={reloadList}><RefreshCw/>Erneut</Button>
  </Card>}

  {list.status==='ready'&&list.items.length===0&&<Card className="items-center border-dashed border-input bg-card/60 px-6 py-10 text-center">
   <EmptyPitch className="max-w-[11rem]"/>
   <h3 className="mt-4 text-sm font-medium">{config.empty}</h3>
   <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">{config.emptyText}</p>
   <Button type="button" className="mt-4 min-h-11" onClick={newEntry}><Plus/>Neu</Button>
  </Card>}

  {list.status==='ready'&&list.items.length>0&&<Card className="gap-0 divide-y divide-border overflow-hidden py-0">
   {list.items.map(entry=>{
    const own=entry?.isOwner===true;
    const isRenaming=renaming?.id===entry.id;
    const meta=metaLine(entry,tab);
    return <div key={entry.id} className="px-4 py-4 sm:px-5">
     <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3.5">
       <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><Icon className="size-5"/></span>
       <div className="min-w-0">
        {isRenaming
         ? <form onSubmit={event=>submitRename(event,entry)} className="flex flex-col gap-2 sm:flex-row sm:items-center">
           <Label htmlFor={`rename-${entry.id}`} className="sr-only">Neuer Name</Label>
           <Input id={`rename-${entry.id}`} className="min-h-11 sm:w-72" maxLength={TACTIC_NAME_MAX} value={renaming.value} onChange={event=>setRenaming({id:entry.id,value:event.target.value})}/>
           <div className="flex gap-2">
            <Button type="submit" className="min-h-11" disabled={busy}>Speichern</Button>
            <Button type="button" variant="ghost" className="min-h-11" disabled={busy} onClick={()=>setRenaming(null)}>Abbrechen</Button>
           </div>
          </form>
         : <>
           <h4 className="truncate font-display text-xl font-semibold leading-tight">{nameOf(entry)}</h4>
           <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
            {meta.map((part,index)=><span key={part} className="inline-flex items-center gap-x-1.5"><span>{part}</span>{index<meta.length-1&&<span aria-hidden="true">·</span>}</span>)}
            {entry.pinned&&<Badge variant="secondary"><Pin aria-hidden="true"/>Angeheftet</Badge>}
            {!own&&<Badge className="bg-[#e7f4c4] text-[#1f3810]">Geteilt</Badge>}
           </p>
          </>}
       </div>
      </div>
      {!isRenaming&&<div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
       {own&&<Button type="button" variant={entry.pinned?'default':'outline'} size="sm" className="col-span-1 min-h-11 sm:px-2.5" aria-pressed={!!entry.pinned} aria-label={entry.pinned?'Anpinnen lösen':'Anpinnen'} title={entry.pinned?'Anpinnen lösen':'Anpinnen'} disabled={busy} onClick={()=>togglePin(entry)}>{entry.pinned?<PinOff/>:<Pin/>}</Button>}
       <Button type="button" variant="outline" size="sm" className={cn('min-h-11 sm:col-span-1',own?'col-span-1':'col-span-2')} disabled={busy||openId===entry.id} onClick={()=>openEntry(entry)}><FolderOpen/>Öffnen</Button>
       {own&&<Button type="button" variant="ghost" size="sm" className="col-span-1 min-h-11" disabled={busy} onClick={()=>startRename(entry)}><Pencil/>Umbenennen</Button>}
       {own&&<Button type="button" variant="ghost" size="sm" className="col-span-1 min-h-11 text-destructive hover:text-destructive" disabled={busy} onClick={()=>deleteEntry(entry)}><Trash2/>Löschen</Button>}
      </div>}
     </div>
    </div>;
   })}
  </Card>}
 </section>;
}
