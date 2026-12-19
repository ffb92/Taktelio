import {useCallback,useEffect,useId,useMemo,useRef,useState} from 'react';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Textarea} from '@/components/ui/textarea';
import {NativeSelect} from '@/components/ui/native-select';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {cn} from '@/lib/utils';
import {SCOUTING_NOTE_MAX,SCOUTING_OPPONENT_MAX,defaultObservationDate,validObservationDate} from '../../shared/scouting.mjs';
import {addDays} from '../../shared/events.mjs';
import {AlertCircle,Check,ChevronRight,LoaderCircle,Pencil,Plus,Search,ShieldCheck,Trash2,X} from 'lucide-react';

// Wortlaut nach docs/scouting-beobachtungen-spezifikation.md §5.3:
// Mannschaftsverhalten, keine Namen, keine Einzelbewertungen, keine besonderen Kategorien.
export const PRIVACY_TEXT_LEAD='Keine sensiblen personenbezogenen Angaben eintragen.';
export const PRIVACY_TEXT_SUB='Beschreibe nur das Verhalten der Mannschaft und die Spielsituation – keine Namen, keine Einzelbewertungen, keine Angaben zu Gesundheit, Herkunft, Religion oder politischer Einstellung.';

const NOTE_WARN=900;
const numberFormat=new Intl.NumberFormat('de-DE');
const dateLong=new Intl.DateTimeFormat('de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const dateTime=new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});

const dayDate=value=>new Date(value+'T12:00:00');

function dayHeading(value){
 const today=defaultObservationDate();
 const d=dayDate(value);
 if(value===today)return `Heute · ${dateLong.format(d)}`;
 if(value===addDays(today,-1))return `Gestern · ${dateLong.format(d)}`;
 return dateLong.format(d);
}

// Auszug ab dem ersten Treffer: Liegt der Treffer nach Zeichen 100, beginnt der
// Auszug 58 Zeichen davor, auf ein Wortende gerundet, mit Auslassungszeichen.
function excerpt(text,q){
 if(!q)return {text,prefix:''};
 const needle=q.toLocaleLowerCase('de-DE');
 const index=text.toLocaleLowerCase('de-DE').indexOf(needle);
 if(index<=100)return {text,prefix:''};
 let start=Math.max(0,index-58);
 const space=text.indexOf(' ',start);
 if(space!==-1&&space<index)start=space+1;
 return {text:text.slice(start),prefix:'… '};
}

function highlight(text,q){
 if(!q)return text;
 const escaped=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const matcher=new RegExp(escaped,'gi');
 const parts=[];
 let last=0,found;
 matcher.lastIndex=0;
 while((found=matcher.exec(text))){
  if(!found[0].length){matcher.lastIndex++;continue}
  if(found.index>last)parts.push(text.slice(last,found.index));
  parts.push(<mark key={found.index} className="rounded-xs bg-[#d9f0a3] text-[#23382c]">{found[0]}</mark>);
  last=found.index+found[0].length;
 }
 if(last<text.length)parts.push(text.slice(last));
 return parts;
}

function ObservationCard({observation,query,highlighted,onOpen}){
 const view=excerpt(observation.note||'',query);
 return <button type="button" onClick={()=>onOpen(observation)}
  className={cn('flex w-full items-start gap-3 rounded-xl border border-border bg-card px-3.5 py-3 text-left transition-colors hover:border-input hover:bg-[#f7f9f5] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
   highlighted&&'border-[#b7d98a] bg-[#eef7dd]')}>
  <span className="min-w-0 flex-1">
   {observation.opponent&&<span className="block truncate text-[12.5px] font-semibold tracking-[0.015em] text-[#2f5a45]">{observation.opponent}</span>}
   {observation.note
    ?<span className="mt-0.5 line-clamp-3 block text-[14.5px] leading-[1.45] text-[#23382c]">{view.prefix}{highlight(view.text,query)}</span>
    :<span className="mt-0.5 block text-[14.5px] leading-[1.45] text-muted-foreground italic">Kein Freitext</span>}
  </span>
  <ChevronRight className="mt-0.5 size-[18px] shrink-0 text-[#6f8172]" aria-hidden="true"/>
 </button>;
}

function ObservationForm({workspaceId,teams,observation,opponents,onSaved,onClose}){
 const editing=!!observation;
 const baseId=useId();
 const ids={date:baseId+'-date',opponent:baseId+'-opponent',note:baseId+'-note',team:baseId+'-team',list:baseId+'-list',privacy:baseId+'-privacy',counter:baseId+'-counter',dateError:baseId+'-date-error',dateHint:baseId+'-date-hint',opponentError:baseId+'-opponent-error',opponentHint:baseId+'-opponent-hint',noteError:baseId+'-note-error',teamError:baseId+'-team-error'};
 const initial=useMemo(()=>({
  date:observation?.date||defaultObservationDate(),
  opponent:observation?.opponent||'',
  note:observation?.note||'',
  teamId:observation?.teamId||(teams.length===1?teams[0].id:''),
 }),[observation,teams]);
 const [values,setValues]=useState(initial);
 const [errors,setErrors]=useState({});
 const [formError,setFormError]=useState('');
 const [busy,setBusy]=useState(false);
 const [discardOpen,setDiscardOpen]=useState(false);
 const showTeam=teams.length>1;

 function field(key,value){
  setValues(old=>({...old,[key]:value}));
  setErrors(old=>{if(!old[key])return old;const next={...old};delete next[key];return next});
 }

 const changed=values.date!==initial.date||values.opponent.trim()!==initial.opponent.trim()||values.note.trim()!==initial.note.trim()||(showTeam&&values.teamId!==initial.teamId);

 function requestClose(){
  if(busy)return;
  if(changed)setDiscardOpen(true);else onClose();
 }

 function validate(){
  const next={};
  const checked=validObservationDate(values.date,{today:defaultObservationDate()});
  if(!checked.ok)next.date=checked.error;
  if(values.opponent.length>SCOUTING_OPPONENT_MAX)next.opponent='Gegner: höchstens 120 Zeichen.';
  if(values.note.length>SCOUTING_NOTE_MAX)next.note='Freitext: höchstens 1.000 Zeichen.';
  if(showTeam&&!values.teamId)next.teamId='Bitte eine Mannschaft wählen.';
  return next;
 }

 async function submit(event){
  event.preventDefault();
  if(busy)return;
  const next=validate();
  if(Object.keys(next).length){
   setErrors(next);setFormError('');
   const first=['date','team','opponent','note'].find(key=>next[key]||(key==='team'&&next.teamId));
   const target=first==='team'?ids.team:ids[first];
   setTimeout(()=>document.getElementById(target)?.focus(),0);
   return;
  }
  setBusy(true);setFormError('');
  try{
   const body=editing
    ?{action:'update',id:observation.id,date:values.date,opponent:values.opponent,note:values.note}
    :{action:'create',date:values.date,opponent:values.opponent,note:values.note,...(showTeam?{teamId:values.teamId}:{})};
   const result=await apiFetch('/api/scouting/observations',{workspaceId,body});
   onSaved(result.observation,editing?'edit':'create');
  }catch(error){
   const message=error.message||'Der Eintrag wurde nicht gespeichert. Prüfe deine Angaben und versuche es erneut.';
   if(message==='Freitext: höchstens 1.000 Zeichen.')setErrors({note:message});
   else if(message==='Gegner: höchstens 120 Zeichen.')setErrors({opponent:message});
   else if(message==='Das Datum darf nicht in der Zukunft liegen.'||message==='Bitte ein gültiges Datum angeben (JJJJ-MM-TT).')setErrors({date:message});
   else setFormError(message);
   notify.error(message);
  }finally{setBusy(false)}
 }

 const noteLength=values.note.length;
 const noteOver=noteLength>SCOUTING_NOTE_MAX;
 const noteRemaining=SCOUTING_NOTE_MAX-noteLength;
 const noteWarn=!noteOver&&noteLength>=NOTE_WARN;

 return <Dialog open onOpenChange={open=>{if(!open)requestClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-[560px]">
   <DialogHeader>
    <DialogTitle>{editing?'Beobachtung bearbeiten':'Beobachtung erfassen'}</DialogTitle>
    <DialogDescription>{editing?'Datum ist Pflicht. Gegner und Freitext kannst du leer lassen.':'Datum ist mit heute vorbelegt. Gegner und Freitext sind optional.'}</DialogDescription>
   </DialogHeader>
   <form className="space-y-4" onSubmit={submit} noValidate>
    <div>
     <Label htmlFor={ids.date}>Datum <span className="text-destructive" aria-hidden="true">*</span></Label>
     <Input id={ids.date} type="date" lang="de-DE" aria-required="true" aria-invalid={!!errors.date}
      aria-describedby={errors.date?ids.dateError:ids.dateHint} value={values.date}
      onChange={event=>field('date',event.target.value)} disabled={busy} className="mt-1.5 h-12 text-base"/>
     {errors.date
      ?<p id={ids.dateError} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[13px] font-semibold text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true"/>{errors.date}</p>
      :<p id={ids.dateHint} className="mt-1.5 text-xs text-muted-foreground">Pflichtfeld, vorbelegt mit heute.</p>}
    </div>

    {showTeam&&<div>
     <Label htmlFor={ids.team}>Mannschaft</Label>
     <NativeSelect id={ids.team} value={values.teamId} onChange={event=>field('teamId',event.target.value)} disabled={busy}
      aria-invalid={!!errors.teamId} aria-describedby={errors.teamId?ids.teamError:undefined} className="mt-1.5 h-12 bg-card text-base">
      <option value="">Mannschaft wählen</option>
      {teams.map(team=><option key={team.id} value={team.id}>{team.name}</option>)}
     </NativeSelect>
     {errors.teamId&&<p id={ids.teamError} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[13px] font-semibold text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true"/>{errors.teamId}</p>}
    </div>}

    <div>
     <Label htmlFor={ids.opponent}>Gegner <span className="font-normal text-muted-foreground">(optional)</span></Label>
     <Input id={ids.opponent} list={ids.list} value={values.opponent} onChange={event=>field('opponent',event.target.value)}
      placeholder="z. B. SV Musterbach" autoComplete="off" enterKeyHint="next" aria-invalid={!!errors.opponent}
      aria-describedby={errors.opponent?ids.opponentError:ids.opponentHint} disabled={busy} className="mt-1.5 h-12 text-base"/>
     <datalist id={ids.list}>{opponents.slice(0,20).map(name=><option key={name} value={name}/>)}</datalist>
     {errors.opponent
      ?<p id={ids.opponentError} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[13px] font-semibold text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true"/>{errors.opponent}</p>
      :<p id={ids.opponentHint} className="mt-1.5 text-xs text-muted-foreground">Höchstens 120 Zeichen. Vorschläge kommen aus früheren Beobachtungen.</p>}
    </div>

    <div>
     <Label htmlFor={ids.note}>Freitext <span className="font-normal text-muted-foreground">(optional)</span></Label>
     <div id={ids.privacy} className="mt-1.5 flex items-start gap-2.5 rounded-[10px] border border-[#ccd8c8] bg-[#e4ebe1] px-3 py-2.5">
      <ShieldCheck className="mt-0.5 size-[18px] shrink-0 text-primary" aria-hidden="true"/>
      <p className="text-[13px] leading-snug">
       <span className="block font-semibold text-[#1b3526]">{PRIVACY_TEXT_LEAD}</span>
       <span className="mt-0.5 block text-[12.5px] leading-relaxed text-[#465a4d]">{PRIVACY_TEXT_SUB}</span>
      </p>
     </div>
     <Textarea id={ids.note} rows={5} value={values.note} onChange={event=>field('note',event.target.value)}
      placeholder="Was ist dir aufgefallen? z. B. Aufbau, Pressing, Standards, Reaktion nach Rückstand."
      aria-invalid={!!errors.note} aria-describedby={[ids.privacy,errors.note?ids.noteError:null,ids.counter].filter(Boolean).join(' ')}
      disabled={busy} className="mt-2 min-h-[148px] max-h-[320px] resize-none text-base"/>
     <div className="mt-1.5 flex items-start justify-between gap-3">
      {errors.note
       ?<p id={ids.noteError} role="alert" className="flex items-start gap-1.5 text-[13px] font-semibold text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true"/>{errors.note}</p>
       :noteOver
        ?<p className="text-[13px] font-semibold text-destructive">Bitte kürze den Freitext um {numberFormat.format(-noteRemaining)} Zeichen (höchstens 1.000 Zeichen).</p>
        :noteWarn
         ?<p className="text-xs font-semibold text-[#8a5200]">Noch {numberFormat.format(noteRemaining)} Zeichen frei.</p>
         :<span/>}
      <p id={ids.counter} className={cn('shrink-0 text-xs tabular-nums',noteOver?'font-semibold text-destructive':noteWarn?'font-semibold text-[#8a5200]':'text-muted-foreground')}>
       {numberFormat.format(noteLength)} / {numberFormat.format(SCOUTING_NOTE_MAX)} Zeichen
      </p>
     </div>
    </div>

    {formError&&<div role="alert" className="rounded-[10px] border border-[#e0b3ac] bg-[#fbece9] px-3 py-2.5">
     <p className="text-[13.5px] font-semibold text-[#7d1c13]">Speichern hat nicht geklappt.</p>
     <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#6e2a22]">{formError}</p>
    </div>}

    <DialogFooter>
     <Button type="button" variant="outline" className="min-h-12 sm:min-w-24" disabled={busy} onClick={requestClose}>Abbrechen</Button>
     <Button type="submit" className="min-h-12 flex-1" disabled={busy}>
      {busy?<><LoaderCircle className="animate-spin" aria-hidden="true"/>Speichert …</>:editing?'Änderungen speichern':<><Check aria-hidden="true"/>Speichern</>}
     </Button>
    </DialogFooter>
   </form>
  </DialogContent>

  <Dialog open={discardOpen} onOpenChange={open=>{if(!open)setDiscardOpen(false)}}>
   <DialogContent role="alertdialog" showCloseButton={false} className="bg-card sm:max-w-[420px]">
    <DialogHeader>
     <DialogTitle>Eingaben verwerfen?</DialogTitle>
     <DialogDescription>Diese Beobachtung ist noch nicht gespeichert. Wenn du jetzt zurückgehst, sind deine Angaben weg.</DialogDescription>
    </DialogHeader>
    <DialogFooter>
     <Button type="button" variant="ghost" className="min-h-12 text-destructive hover:text-destructive" onClick={onClose}>Eingaben verwerfen</Button>
     <Button type="button" className="min-h-12" onClick={()=>setDiscardOpen(false)}>Weiter bearbeiten</Button>
    </DialogFooter>
   </DialogContent>
  </Dialog>
 </Dialog>;
}

function ObservationDetail({observation,onEdit,onDelete,onClose}){
 const changed=observation.updatedAt&&observation.updatedAt!==observation.createdAt;
 return <Dialog open onOpenChange={open=>{if(!open)onClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-[640px]">
   <DialogHeader>
    <p className="text-[11px] font-semibold tracking-[0.12em] text-[#2f5a45] uppercase">Beobachtung</p>
    <DialogTitle className="text-[1.7rem] leading-tight">{dateLong.format(dayDate(observation.date))}</DialogTitle>
    {observation.teamName&&<Badge variant="outline" className="w-fit">{observation.teamName}</Badge>}
   </DialogHeader>
   <div className="space-y-4">
    <div>
     <p className="text-[11px] font-semibold tracking-[0.12em] text-[#2f5a45] uppercase">Gegner</p>
     {observation.opponent
      ?<p className="mt-1 text-base font-semibold">{observation.opponent}</p>
      :<p className="mt-1 text-base text-muted-foreground italic">Kein Gegner angegeben</p>}
    </div>
    <div>
     <p className="text-[11px] font-semibold tracking-[0.12em] text-[#2f5a45] uppercase">Freitext</p>
     {observation.note
      ?<p className="mt-1 text-base leading-[1.6] whitespace-pre-wrap text-[#1c2f24]">{observation.note}</p>
      :<p className="mt-1 text-base text-muted-foreground italic">Kein Freitext erfasst.</p>}
    </div>
    <div className="space-y-0.5 text-xs text-muted-foreground">
     <p>Erfasst am {dateTime.format(new Date(observation.createdAt))} Uhr</p>
     {changed&&<p>Geändert am {dateTime.format(new Date(observation.updatedAt))} Uhr</p>}
    </div>
   </div>
   <DialogFooter>
    <Button type="button" variant="outline" size="icon-lg" aria-label="Beobachtung löschen" onClick={onDelete}><Trash2 className="text-destructive" aria-hidden="true"/></Button>
    <Button type="button" className="min-h-12 flex-1 sm:min-h-10" onClick={onEdit}><Pencil aria-hidden="true"/>Bearbeiten</Button>
   </DialogFooter>
  </DialogContent>
 </Dialog>;
}

function DeleteObservationDialog({workspaceId,observation,onCancel,onDeleted}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const dateLabel=dateLong.format(dayDate(observation.date));
 const sentence=observation.opponent
  ?`Die Beobachtung vom ${dateLabel} (Gegner: ${observation.opponent}) wird endgültig gelöscht. Das lässt sich nicht rückgängig machen.`
  :`Die Beobachtung vom ${dateLabel} wird endgültig gelöscht. Das lässt sich nicht rückgängig machen.`;

 async function remove(){
  setBusy(true);setError('');
  try{
   await apiFetch('/api/scouting/observations',{workspaceId,body:{action:'delete',id:observation.id}});
   onDeleted(observation);
  }catch(failure){
   setError(failure.message||'Die Verbindung zum Server wurde unterbrochen. Die Beobachtung ist noch da – versuche es erneut.');
  }finally{setBusy(false)}
 }

 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onCancel()}}>
  <DialogContent role="alertdialog" showCloseButton={false} className="bg-card sm:max-w-[420px]">
   <DialogHeader>
    <DialogTitle>Beobachtung löschen?</DialogTitle>
    <DialogDescription>{sentence}</DialogDescription>
   </DialogHeader>
   {error&&<div role="alert" className="rounded-[10px] border border-[#e0b3ac] bg-[#fbece9] px-3 py-2.5">
    <p className="text-[13.5px] font-semibold text-[#7d1c13]">Löschen hat nicht geklappt.</p>
    <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#6e2a22]">{error}</p>
   </div>}
   <DialogFooter>
    <Button type="button" variant="ghost" className="min-h-12" disabled={busy} onClick={onCancel}>Behalten</Button>
    <Button type="button" variant="destructive" className="min-h-12" disabled={busy} onClick={remove}>
     {busy?<><LoaderCircle className="animate-spin" aria-hidden="true"/>Löscht …</>:'Beobachtung löschen'}
    </Button>
   </DialogFooter>
  </DialogContent>
 </Dialog>;
}

export default function Scouting({workspaceId}){
 const [qInput,setQInput]=useState('');
 const [debouncedQ,setDebouncedQ]=useState('');
 const [gegner,setGegner]=useState('');
 const [data,setData]=useState({role:null,teams:[],observations:[],limit:50,offset:0,nextOffset:null});
 const [opponents,setOpponents]=useState([]);
 const [loading,setLoading]=useState(true);
 const [loadingMore,setLoadingMore]=useState(false);
 const [error,setError]=useState(null);
 const [forbidden,setForbidden]=useState('');
 const [status,setStatus]=useState('');
 const [highlight,setHighlight]=useState(null);
 const [detail,setDetail]=useState(null);
 const [form,setForm]=useState(null);
 const [deleting,setDeleting]=useState(null);
 const [reloadKey,setReloadKey]=useState(0);
 const seq=useRef(0);
 const statusTimer=useRef(null);
 const highlightTimer=useRef(null);

 useEffect(()=>{const timer=setTimeout(()=>setDebouncedQ(qInput),250);return()=>clearTimeout(timer)},[qInput]);
 useEffect(()=>()=>{clearTimeout(statusTimer.current);clearTimeout(highlightTimer.current)},[]);

 const appliedQ=useMemo(()=>{const trimmed=debouncedQ.trim();return trimmed.length>=2?trimmed:''},[debouncedQ]);
 const tooShort=qInput.trim().length===1;
 const filtered=!!(appliedQ||gegner);

 const showStatus=useCallback(text=>{
  setStatus(text);
  clearTimeout(statusTimer.current);
  statusTimer.current=setTimeout(()=>setStatus(''),4000);
 },[]);
 const flashHighlight=useCallback(id=>{
  setHighlight(id);
  clearTimeout(highlightTimer.current);
  highlightTimer.current=setTimeout(()=>setHighlight(null),4000);
 },[]);

 const loadList=useCallback(async(query,filter,{append=false,offset=0,signal}={})=>{
  const ticket=++seq.current;
  if(append)setLoadingMore(true);else setLoading(true);
  try{
   const params=new URLSearchParams();
   if(query)params.set('q',query);
   if(filter)params.set('gegner',filter);
   if(append)params.set('offset',String(offset));
   const suffix=params.toString();
   const result=await apiFetch('/api/scouting/observations'+(suffix?'?'+suffix:''),{workspaceId,signal});
   if(ticket!==seq.current)return;
   setForbidden('');setError(null);
   setData(old=>append
    ?{...old,observations:[...old.observations,...result.observations],limit:result.limit,nextOffset:result.nextOffset}
    :{role:result.role,teams:result.teams||[],observations:result.observations||[],limit:result.limit,offset:result.offset,nextOffset:result.nextOffset});
   setOpponents(previous=>{
    const next=new Set(query||filter?previous:[]);
    for(const row of result.observations||[])if(row.opponent)next.add(row.opponent);
    return [...next].sort((a,b)=>a.localeCompare(b,'de'));
   });
  }catch(failure){
   if(failure?.name==='AbortError')return;
   if(ticket!==seq.current)return;
   if(failure?.status===403){
    setForbidden(failure.message||'Scouting ist Trainern der Mannschaft und der Vereinsadministration vorbehalten.');
    setData({role:null,teams:[],observations:[],limit:50,offset:0,nextOffset:null});
   }else{
    setError({message:failure?.message||'Die Beobachtungen konnten nicht geladen werden.',unavailable:failure?.code==='unavailable'});
   }
  }finally{
   if(ticket===seq.current){setLoading(false);setLoadingMore(false)}
  }
 },[workspaceId]);

 // Neue Suche oder neuer Filter lädt die Liste neu; ältere Antworten werden verworfen.
 useEffect(()=>{
  const controller=new AbortController();
  loadList(appliedQ,gegner,{signal:controller.signal});
  return()=>controller.abort();
 },[loadList,appliedQ,gegner,reloadKey]);

 // Beim Wechsel der Mannschaft (workspaceId) zurück auf die Startansicht.
 useEffect(()=>{setData({role:null,teams:[],observations:[],limit:50,offset:0,nextOffset:null});setOpponents([]);setDetail(null);setForm(null);setDeleting(null)},[workspaceId]);

 const reload=()=>setReloadKey(value=>value+1);
 const resetFilters=()=>{setQInput('');setDebouncedQ('');setGegner('');};

 async function loadMore(){
  if(data.nextOffset===null||data.nextOffset===undefined||loadingMore)return;
  await loadList(appliedQ,gegner,{append:true,offset:data.nextOffset});
 }

 const groups=useMemo(()=>{
  const list=[];
  for(const observation of data.observations){
   const last=list[list.length-1];
   if(last&&last.date===observation.date)last.items.push(observation);
   else list.push({date:observation.date,items:[observation]});
  }
  return list;
 },[data.observations]);

 function onSaved(saved,mode){
  setForm(null);
  if(mode==='edit'){
   setDetail(saved);
   showStatus('Änderungen gespeichert.');
   reload();
  }else{
   resetFilters();
   flashHighlight(saved.id);
   showStatus('Beobachtung gespeichert.');
   reload();
  }
 }

 function onDeleted(observation){
  setDeleting(null);
  showStatus('Beobachtung gelöscht.');
  if(gegner&&gegner===observation.opponent)setGegner('');
  reload();
 }

 const count=data.observations.length;
 const countLabel=filtered?(count===1?'1 Treffer':`${numberFormat.format(count)} Treffer`):(count===1?'1 Beobachtung':`${numberFormat.format(count)} Beobachtungen`);
 const canCreate=data.teams.length>0;

 return <section className="space-y-5">
  <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
   <div className="min-w-0">
    <p className="text-[11px] font-semibold tracking-[0.14em] text-[#2f5a45] uppercase">Scouting</p>
    <h2 className="mt-1 font-display text-[2.15rem] leading-[0.95] font-semibold tracking-[0.005em] sm:text-[2.55rem]">Beobachtungen</h2>
    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Halte fest, was dir am Mannschaftsverhalten aufgefallen ist.</p>
   </div>
   {!forbidden&&!error&&canCreate&&!loading&&data.observations.length>0&&
    <Button size="lg" className="min-h-11 sm:shrink-0" onClick={()=>setForm({mode:'create',observation:null})}><Plus aria-hidden="true"/>Beobachtung erfassen</Button>}
  </div>

  {forbidden&&<Card className="border-dashed px-6 py-10 text-center">
   <ShieldCheck className="mx-auto size-8 text-primary" aria-hidden="true"/>
   <p className="mt-3 text-sm font-medium">{forbidden}</p>
   <p className="mt-1 text-xs text-muted-foreground">Beobachtungen sind nur für Trainer der jeweiligen Mannschaft und die Vereinsadministration sichtbar.</p>
  </Card>}

  {!forbidden&&<>
   {status&&<p role="status" className="flex items-center gap-2 rounded-lg border border-[#b7d98a] bg-[#eef7dd] px-3 py-2 text-[13px] font-semibold text-[#1f3810]"><Check className="size-4 shrink-0" aria-hidden="true"/>{status}</p>}

   {error&&(error.unavailable
    ?<Card className="items-center border-dashed border-input bg-card/60 px-6 py-10 text-center">
      <p className="text-sm font-medium">{error.message||'Scouting ist noch nicht freigeschaltet.'}</p>
      <p className="mt-1 text-xs text-muted-foreground">Sobald das Modul freigegeben ist, erscheinen hier die Beobachtungen.</p>
     </Card>
    :<Card className="border-[#e0b3ac] bg-[#fbece9] px-5 py-5">
      <p className="text-[13.5px] font-semibold text-[#7d1c13]">Die Beobachtungen konnten nicht geladen werden.</p>
      <p className="mt-1 text-[12.5px] leading-relaxed text-[#6e2a22]">{error.message} Prüfe die Verbindung und versuche es erneut. Deine gespeicherten Einträge bleiben erhalten.</p>
      <Button type="button" variant="outline" className="mt-3 min-h-11" onClick={reload}>Erneut versuchen</Button>
     </Card>)}

   {!error&&loading&&data.observations.length===0&&<div role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true"/>Beobachtungen werden geladen …</div>}

   {!error&&!loading&&data.observations.length===0&&!filtered&&
    <Card className="items-center border-dashed border-input bg-card/60 px-6 py-10 text-center">
     <span className="grid size-12 place-items-center rounded-full bg-secondary text-primary"><Search className="size-5" aria-hidden="true"/></span>
     <p className="mt-4 text-sm font-medium">Noch keine Beobachtungen</p>
     <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">Halte fest, was dir am Mannschaftsverhalten aufgefallen ist. Datum genügt, Gegner und Freitext sind optional.</p>
     {canCreate
      ?<Button type="button" className="mt-4 min-h-11 w-full sm:w-auto" onClick={()=>setForm({mode:'create',observation:null})}><Plus aria-hidden="true"/>Erste Beobachtung erfassen</Button>
      :<p className="mt-4 text-xs text-muted-foreground">Bitte zuerst eine Mannschaft anlegen.</p>}
    </Card>}

   {!error&&(loading||data.observations.length>0||filtered)&&(filtered||data.observations.length>0)&&<>
    <div className="space-y-2.5">
     <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#4a5d50]" aria-hidden="true"/>
      <Input type="search" value={qInput} onChange={event=>setQInput(event.target.value)} placeholder="Freitext durchsuchen"
       aria-label="Freitext durchsuchen" aria-describedby={tooShort?'suche-hinweis':undefined} enterKeyHint="search" autoComplete="off"
       className="h-12 pr-11 pl-10 text-base"/>
      {qInput&&<button type="button" aria-label="Suche leeren" onClick={()=>{setQInput('');setDebouncedQ('')}}
       className="absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"><X className="size-4" aria-hidden="true"/></button>}
     </div>
     {tooShort&&<p id="suche-hinweis" className="text-xs text-muted-foreground">Suche beginnt ab 2 Zeichen. Noch 1 Zeichen.</p>}
     <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
      <Label htmlFor="scouting-opponent-filter" className="sr-only">Nach Gegner filtern</Label>
      <NativeSelect id="scouting-opponent-filter" aria-label="Nach Gegner filtern" value={gegner} onChange={event=>setGegner(event.target.value)}
       className={cn('h-12 bg-card text-base sm:max-w-xs',gegner&&'border-primary ring-1 ring-primary')}>
       <option value="">Alle Gegner</option>
       {opponents.map(name=><option key={name} value={name}>{name}</option>)}
      </NativeSelect>
      <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 sm:ml-auto">
       <span aria-live="polite" className="text-[13px] font-semibold tabular-nums">{countLabel}</span>
       {filtered&&<button type="button" onClick={resetFilters} className="inline-flex min-h-11 items-center text-[13px] font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none">Filter zurücksetzen</button>}
      </div>
     </div>
    </div>

    {data.observations.length===0&&filtered&&!loading&&
     <Card className="items-center border-dashed border-input bg-card/60 px-6 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-secondary text-primary"><Search className="size-5" aria-hidden="true"/></span>
      <p className="mt-4 text-sm font-medium">Keine Treffer</p>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
       {appliedQ&&gegner?`Für „${appliedQ}“ und den Gegner „${gegner}“ gibt es keine Beobachtung.`
        :appliedQ?`Für „${appliedQ}“ gibt es keine Beobachtung.`
        :`Für den Gegner „${gegner}“ gibt es keine Beobachtung.`}
      </p>
      <Button type="button" variant="outline" className="mt-4 min-h-11 w-full sm:w-auto" onClick={resetFilters}>Suche und Filter zurücksetzen</Button>
     </Card>}

    <div className="space-y-4">
     {groups.map(group=>
      <div key={group.date}>
       <div className="mb-2 flex items-center gap-2">
        <h3 className="text-[13px] font-semibold text-[#2f5a45]">{dayHeading(group.date)}</h3>
        <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground tabular-nums">{group.items.length}</span>
       </div>
       <div className="grid gap-2 lg:grid-cols-2 lg:gap-x-3.5">
        {group.items.map(observation=>
         <ObservationCard key={observation.id} observation={observation} query={appliedQ} highlighted={highlight===observation.id} onOpen={setDetail}/>
        )}
       </div>
      </div>
     )}
    </div>

    {data.nextOffset!==null&&data.nextOffset!==undefined&&
     <Button type="button" variant="outline" className="min-h-11 w-full" disabled={loadingMore} onClick={loadMore}>
      {loadingMore?<><LoaderCircle className="size-4 animate-spin" aria-hidden="true"/>Lädt …</>:<>Weitere Beobachtungen laden</>}
     </Button>}
   </>}
  </>}

  {detail&&<ObservationDetail observation={detail}
   onEdit={()=>{const current=detail;setDetail(null);setForm({mode:'edit',observation:current})}}
   onDelete={()=>{const current=detail;setDetail(null);setDeleting(current)}}
   onClose={()=>setDetail(null)}/>}
  {form&&<ObservationForm workspaceId={workspaceId} teams={data.teams} observation={form.observation} opponents={opponents}
   onSaved={onSaved} onClose={()=>{const editing=form.mode==='edit';setForm(null);if(editing&&form.observation)setDetail(form.observation)}}/>}
  {deleting&&<DeleteObservationDialog workspaceId={workspaceId} observation={deleting}
   onCancel={()=>{const current=deleting;setDeleting(null);setDetail(current)}} onDeleted={onDeleted}/>}
 </section>;
}
