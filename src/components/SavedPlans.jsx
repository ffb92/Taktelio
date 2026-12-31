import {normalizeRecord} from '../../shared/training-plan.mjs';
import {useEffect,useState} from 'react';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {loadLocalDrafts,LOCAL_DRAFTS_KEY} from '../lib/local-drafts.js';
import SectionHeader from './SectionHeader.jsx';
import EmptyPitch from './EmptyPitch.jsx';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {ClipboardList,Clock3,HardDrive,Trash2,FolderOpen,LoaderCircle,Copy,CircleAlert,LayoutTemplate} from 'lucide-react';

const editedFmt=new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'});
const edited=r=>{const value=r.updated_at||r.created_at;const date=value?new Date(value):null;return date&&!Number.isNaN(date.getTime())?editedFmt.format(date):null};

export default function SavedPlans({workspaceId,onOpen}){
 function open(row){const source=row&&row.payload&&row.payload.plan?row.payload:row;const valid=normalizeRecord(source);if(valid)onOpen({...valid,id:row.id||valid.id,teamId:row.team_id||valid.teamId||null,mine:row.mine!==false});else setMessage('Diese Einheit ist unvollständig und kann nicht geöffnet werden. Die gespeicherten Daten bleiben erhalten.')}
 const [rows,setRows]=useState([]),[next,setNext]=useState(null),[total,setTotal]=useState(null),[local,setLocal]=useState(loadLocalDrafts),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [query,setQuery]=useState(''),[reload,setReload]=useState(0),[loadError,setLoadError]=useState('');
 const term=query.trim();
 // 250 ms warten, bevor die Suche abgeschickt wird; sonst feuert jeder Tastendruck eine Anfrage.
 const [debounced,setDebounced]=useState(term);
 useEffect(()=>{const id=setTimeout(()=>setDebounced(term),250);return()=>clearTimeout(id)},[term]);
 // Suche und Liste laufen über denselben Endpunkt; eine leere Eingabe zeigt alle Einheiten.
 useEffect(()=>{const controller=new AbortController();setBusy(true);apiFetch('/api/storage'+(debounced?'?q='+encodeURIComponent(debounced):''),{workspaceId,signal:controller.signal}).then(d=>{setRows(d.records);setNext(d.nextOffset);setTotal(typeof d.total==='number'?d.total:null);setMessage('');setLoadError('')}).catch(e=>{if(e.name!=='AbortError')setLoadError(e.message)}).finally(()=>{if(!controller.signal.aborted)setBusy(false)});return()=>controller.abort()},[workspaceId,debounced,reload]);
 async function more(){setBusy(true);try{const d=await apiFetch('/api/storage?offset='+next+(debounced?'&q='+encodeURIComponent(debounced):''),{workspaceId});setRows(old=>[...old,...d.records]);setNext(d.nextOffset);if(typeof d.total==='number')setTotal(d.total)}catch(e){setMessage(e.message)}finally{setBusy(false)}}
 // Kopie anlegen und direkt im Planer öffnen; der Pfad spricht nur die Datenbank an, kein KI-Aufruf.
 async function useTemplate(row){setBusy(true);try{const d=await apiFetch('/api/storage',{workspaceId,body:{action:'duplicate',id:row.id}});const valid=d.record&&normalizeRecord(d.record.payload);if(!valid)throw Error('Die Kopie konnte nicht geöffnet werden.');onOpen({...valid,id:d.record.id,teamId:d.record.team_id||null,mine:d.record.mine!==false})}catch(e){notify.error(e.message)}finally{setBusy(false)}}
 // Die Kopie ist privat und kann im aktiven Suchfilter fehlen; deshalb dessen Feld leeren.
 async function copy(row){setBusy(true);try{await apiFetch('/api/storage',{workspaceId,body:{action:'duplicate',id:row.id}});notify.success('Einheit dupliziert.');if(debounced){setQuery('');setDebounced('')}else setReload(value=>value+1)}catch(e){notify.error(e.message);setBusy(false)}}
 async function remove(id){if(!confirm('Diese Einheit löschen?'))return;setBusy(true);try{await apiFetch('/api/storage',{workspaceId,body:{action:'delete',id}});setRows(old=>old.filter(r=>r.id!==id));setTotal(old=>typeof old==='number'?Math.max(0,old-1):old);setNext(old=>old===null?null:Math.max(0,old-1));notify.success('Einheit gelöscht.')}catch(e){setMessage(e.message)}finally{setBusy(false)}}
 function removeLocal(index){if(!confirm('Gespeicherten lokalen Entwurf löschen?'))return;try{const updated=local.filter((_,i)=>i!==index);localStorage.setItem(LOCAL_DRAFTS_KEY,JSON.stringify(updated));setLocal(updated)}catch{setMessage('Lokaler Speicher nicht verfügbar. Der Entwurf bleibt erhalten.')}}

 return <section>
  <SectionHeader title="Einheiten" description="Deine Einheiten und die deiner Mannschaft." actions={<Badge variant="secondary" className="w-fit">{debounced?`${total??rows.length} Treffer`:`${total??rows.length} gespeichert`}</Badge>}/>

  <div className="mb-4">
   <Label htmlFor="saved-search" className="mb-1.5">Einheiten durchsuchen</Label>
   <Input id="saved-search" type="search" value={query} maxLength={100} placeholder="Titel, Ziel, Altersgruppe oder Mannschaft" onChange={e=>setQuery(e.target.value)}/>
  </div>

  <p role="status" className="mb-4 flex min-h-5 items-center gap-2 text-sm text-muted-foreground">{busy&&<LoaderCircle className="size-4 animate-spin"/>}{busy?'Einheiten werden geladen …':message}</p>

  {loadError
   ? <Card role="alert" className="gap-3 border-l-[3px] border-destructive/25 border-l-destructive px-4 py-4 sm:flex-row sm:items-start">
      <div className="min-w-0 flex-1 space-y-1">
       <p className="flex items-center gap-2 text-sm font-semibold"><CircleAlert className="size-4 shrink-0 text-destructive" aria-hidden="true"/>Einheiten konnten nicht geladen werden.</p>
       <p className="text-xs leading-relaxed text-muted-foreground">{loadError}</p>
      </div>
      <Button type="button" variant="outline" className="min-h-11 sm:min-h-9" onClick={()=>setReload(value=>value+1)}>Erneut versuchen</Button>
     </Card>
   : rows.length>0&&<Card className="gap-0 divide-y divide-border overflow-hidden py-0">
   {rows.map(r=><div key={r.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
    <div className="flex min-w-0 items-center gap-3.5">
     <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><ClipboardList className="size-5"/></span>
     <div className="min-w-0">
      <h3 className="truncate font-display text-xl font-semibold leading-tight">{typeof r.payload?.plan?.title==='string'?r.payload.plan.title:'Unvollständige Einheit'}</h3>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground"><Clock3 className="size-3.5"/>{r.payload?.criteria?.minutes?`${r.payload.criteria.minutes} Minuten`:'Details beim Öffnen prüfen'}{r.payload?.criteria?.age&&<span>· {r.payload.criteria.age}</span>}{r.payload?.criteria?.goal&&<span>· {r.payload.criteria.goal}</span>}{r.teamName&&<span>· {r.teamName}</span>}{r.mine===false&&<span className="rounded-[5px] bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-secondary-foreground">Geteilt</span>}{edited(r)&&<span className="text-muted-foreground/70">· zuletzt bearbeitet {edited(r)}</span>}</p>
     </div>
    </div>
    <div className="flex flex-wrap gap-2 sm:shrink-0">
     <Button variant="outline" size="sm" className="min-h-11" disabled={busy} onClick={()=>copy(r)}><Copy/>Duplizieren</Button>
     <Button variant="outline" size="sm" className="min-h-11" disabled={busy} onClick={()=>useTemplate(r)}><LayoutTemplate/>Als Vorlage verwenden</Button>
     <Button variant="outline" size="sm" className="min-h-11" disabled={busy} onClick={()=>open(r)}><FolderOpen/>Öffnen</Button>
     {r.mine!==false&&<Button variant="ghost" size="sm" className="min-h-11 text-destructive hover:text-destructive" disabled={busy} onClick={()=>remove(r.id)}><Trash2/>Löschen</Button>}
    </div>
   </div>)}
  </Card>}

  {!loadError&&!busy&&!rows.length&&!term&&<Card className="items-center border-dashed border-input bg-card/60 px-6 py-10 text-center">
     <EmptyPitch className="max-w-[11rem]"/>
     <p className="mt-4 text-sm font-medium">Noch keine Einheit gespeichert.</p>
     <p className="mt-1 text-xs text-muted-foreground">Erstelle im Bereich „Planen“ deinen ersten Trainingsentwurf.</p>
    </Card>}

  {!loadError&&next!==null&&<Button variant="outline" className="mt-4 min-h-11" disabled={busy} onClick={more}>Weitere laden</Button>}

  <details className="group mt-8 rounded-xl border border-border bg-card px-4 py-3">
   <summary className="flex cursor-pointer list-none items-center gap-2.5 text-sm font-medium marker:hidden">
    <span className="grid size-7 place-items-center rounded-md bg-secondary text-muted-foreground"><HardDrive className="size-3.5"/></span>
    Frühere lokale Entwürfe auf diesem Gerät
   </summary>
   <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Zum Übernehmen öffnen und anschließend im Verein speichern. Lokale Entwürfe sind nur auf dieser Domain verfügbar.</p>
   {local.length
   ? <div className="mt-3 space-y-2">
     {local.map((r,i)=><div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/40 px-3 py-2" key={i}>
      <span className="text-sm">{typeof r?.plan?.title==='string'?r.plan.title:'Unvollständiger Entwurf'}</span>
      <div className="flex gap-2">
       <Button variant="outline" size="xs" className="min-h-11" disabled={!normalizeRecord(r)} onClick={()=>open(r)}>Öffnen</Button>
       <Button variant="ghost" size="xs" className="min-h-11" onClick={()=>removeLocal(i)}>Löschen</Button>
      </div>
     </div>)}
    </div>
   : <p className="mt-3 text-xs text-muted-foreground">Keine lokalen Entwürfe auf diesem Gerät.</p>}
  </details>
 </section>;
}
