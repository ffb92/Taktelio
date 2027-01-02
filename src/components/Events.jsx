import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {apiFetch,storage} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {boardSvg,lineupSvg} from '../lib/tactic-export.js';
import {loadImages} from '../lib/avatar.js';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import EmptyPitch from './EmptyPitch.jsx';
import EventsWeek,{deviceTimeZone} from './EventsWeek.jsx';
import MatchImportDialog from './MatchImportDialog.jsx';
import {Badge} from '@/components/ui/badge';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Textarea} from '@/components/ui/textarea';
import {NativeSelect} from '@/components/ui/native-select';
import {Switch} from '@/components/ui/switch';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {cn} from '@/lib/utils';
import {useSlidingPill} from '../lib/sliding-pill.js';
import {EVENT_KIND_LABELS,RESPONSE_LABELS} from '../../shared/events.mjs';
import {WEEKDAY_LABELS,resolveSeriesStart,seriesHorizon,seriesLabel,seriesSlots,validRepeatInput} from '../../shared/event-series.mjs';
import {Bell,CalendarDays,CalendarPlus,Check,Clock3,HelpCircle,LoaderCircle,MapPin,Megaphone,Pencil,Repeat,Trash2,Users,X,Ban,ClipboardList,ClipboardPaste} from 'lucide-react';

const dateFmt=new Intl.DateTimeFormat('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'});
const dayFmt=new Intl.DateTimeFormat('de-DE',{day:'2-digit'});
const monthFmt=new Intl.DateTimeFormat('de-DE',{month:'short'});
const weekdayFmt=new Intl.DateTimeFormat('de-DE',{weekday:'short'});
const timeFmt=new Intl.DateTimeFormat('de-DE',{hour:'2-digit',minute:'2-digit'});
const pad=value=>String(value).padStart(2,'0');
function localInput(iso){
 if(!iso)return '';
 const d=new Date(iso);
 if(!Number.isFinite(d.getTime()))return '';
 return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function isoFromLocal(value){const d=new Date(value);return value&&Number.isFinite(d.getTime())?d.toISOString():''}
function defaultStart(){const d=new Date();d.setDate(d.getDate()+1);d.setHours(18,0,0,0);return localInput(d.toISOString())}
function timeRange(event){const start=timeFmt.format(new Date(event.startsAt));const end=event.endsAt?timeFmt.format(new Date(event.endsAt)):'';return end?`${start}–${end} Uhr`:`${start} Uhr`}
// Ohne Ende gilt ein Termin bis zum Ende seines Starttages als anstehend.
function isPast(event){
 const end=event.endsAt?Date.parse(event.endsAt):(()=>{
  const dayEnd=new Date(event.startsAt);
  if(!Number.isFinite(dayEnd.getTime()))return Date.parse(event.startsAt);
  dayEnd.setHours(24,0,0,0);
  return dayEnd.getTime();
 })();
 return end<Date.now();
}

const RESPONSES=[['accepted','Zusage',Check],['maybe','Vielleicht',HelpCircle],['declined','Absage',X]];

function ResponseButtons({event,onRespond,busy,compact=false,note=''}){
 const disabled=busy||!!event.cancelledAt;
 const deadline=Date.parse(event.responseDeadline||event.startsAt);
 const closed=!disabled&&Date.now()>=deadline;
 // Vielleicht und Absage fragen nach einem Grund, Zusage antwortet direkt.
 const [pending,setPending]=useState(null);
 function choose(status){
  if(status==='accepted'){onRespond(event,'accepted',note);return;}
  setPending({status,reason:event.myResponse?.note||note||''});
 }
 return <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-background/60 p-1" role="group" aria-label="Deine Rückmeldung">
  {RESPONSES.map(([status,label,Icon])=>{
   const active=event.myResponse?.status===status;
   return <button key={status} type="button" disabled={disabled||closed} aria-pressed={active} onClick={()=>choose(status)} className={cn('inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',active?(status==='declined'?'bg-destructive text-destructive-foreground':'bg-primary text-primary-foreground'):status==='declined'?'text-muted-foreground hover:bg-destructive/10 hover:text-destructive':'text-muted-foreground hover:bg-card hover:text-foreground')}>
    <Icon className="size-3.5"/>{label}
    {!compact&&event.summary[status]?<span className={cn('ml-0.5 tabular-nums',active?'text-white/75':'text-muted-foreground/75')}>{event.summary[status]}</span>:null}
   </button>;
  })}
  {closed&&<span className="px-1 text-xs text-muted-foreground">Rückmeldung geschlossen</span>}
  {pending&&<Dialog open onOpenChange={open=>{if(!open&&!busy)setPending(null)}}>
   <DialogContent className="sm:max-w-md">
    <DialogHeader>
     <DialogTitle>{pending.status==='declined'?'Grund für die Absage':'Grund für Vielleicht'}</DialogTitle>
     <DialogDescription>Dein Trainer sieht die Angabe zusammen mit deiner Rückmeldung. Du kannst das Feld leer lassen.</DialogDescription>
    </DialogHeader>
    <Label htmlFor="event-reason" className="sr-only">Grund</Label>
    <Textarea id="event-reason" rows={3} maxLength={500} value={pending.reason} onChange={e=>setPending(old=>({...old,reason:e.target.value}))} placeholder={pending.status==='declined'?'Zum Beispiel krank oder Termin überschneidet sich':'Zum Beispiel weiß ich noch nicht, ob ich es schaffe'}/>
    <DialogFooter>
     <Button type="button" variant="outline" disabled={!!busy} onClick={()=>setPending(null)}>Abbrechen</Button>
     <Button type="button" variant={pending.status==='declined'?'destructive':'default'} disabled={!!busy} onClick={()=>{const {status,reason}=pending;setPending(null);onRespond(event,status,reason)}}>{pending.status==='declined'?'Absage senden':'Vielleicht senden'}</Button>
    </DialogFooter>
   </DialogContent>
  </Dialog>}
 </div>;
}

function EventForm({workspaceId,teams,event,plans,boards=[],lineups=[],onSaved,onClose}){
 const editing=!!event;
 const [form,setForm]=useState(()=>({
  teamId:event?.teamId||teams[0]?.id||'',
  kind:event?.kind||'training',
  title:event?.title||'',
  startsAt:localInput(event?.startsAt)||defaultStart(),
  endsAt:localInput(event?.endsAt),
  meetAt:localInput(event?.meetAt),
  responseDeadline:localInput(event?.responseDeadline),
  location:event?.location||'',
  notes:event?.notes||'',
  trainingPlanId:event?.myTrainingPlan?.id||'',
  lineupId:event?.lineup?.id||'',
  tacticBoardId:event?.tacticBoard?.id||'',
  repeatOn:false,frequency:'weekly',weekdays:null,dayOfMonth:null,endsOn:'',
 }));
 const repeating=!editing&&form.repeatOn;
 const monthly=form.frequency==='monthly';
 const start=new Date(form.startsAt);
 const weekdays=form.weekdays??(form.startsAt?[start.getDay()||7]:[]);
 const dayOfMonth=form.dayOfMonth??(form.startsAt?start.getDate():'');
 const dayError='Bitte einen Tag zwischen 1 und 31 wählen.';
 // Vorschau derselben Slots, die der Server anlegen würde: passendes Startdatum bis zum Horizont.
 const repeatPreview=repeating?validRepeatInput({frequency:form.frequency,...(monthly?{dayOfMonth:Number(dayOfMonth)}:{weekdays}),endsOn:form.endsOn||null,timeZone:deviceTimeZone()}):null;
 const previewStart=repeatPreview&&resolveSeriesStart(repeatPreview,form.startsAt.slice(0,10));
 const previewHorizon=repeatPreview?seriesHorizon(new Date(),repeatPreview.timeZone):'';
 const previewSlots=previewStart?seriesSlots({...repeatPreview,startsOn:previewStart.startsOn},{to:previewHorizon<previewStart.startsOn?previewStart.startsOn:previewHorizon}):[];
 const [busy,setBusy]=useState(false);
 // Eine Kennung je Formularsitzung: Ein Wiederholungsversuch nach einem Fehler
 // legt keinen zweiten Termin an, sondern setzt dieselbe Anfrage fort.
 const [requestId]=useState(()=>crypto.randomUUID());
 const field=(key,value)=>setForm(old=>({...old,[key]:value}));
 async function submit(e){
  e.preventDefault();
  let repeat;
  if(repeating){
   repeat={frequency:form.frequency,...(monthly?{dayOfMonth:Number(dayOfMonth)}:{weekdays}),endsOn:form.endsOn||null,timeZone:deviceTimeZone()};
   if(!validRepeatInput(repeat))return notify.error(monthly?dayError:'Bitte mindestens einen Wochentag wählen.');
   if(!resolveSeriesStart(repeat,form.startsAt.slice(0,10)))return notify.error('Das Serienende muss ab dem ersten Termin und höchstens 730 Tage danach liegen.');
  }
  setBusy(true);
  // Der Planbezug ist persönlich. Sieht jemand beim Bearbeiten keinen eigenen
  // Bezug (Termin eines anderen Trainers), bleibt das Feld ungesetzt, damit
  // die Verknüpfung des anderen nicht gelöscht wird. Eine eigene Auswahl oder
  // das Leeren des eigenen Bezugs sendet weiterhin einen Wert.
  const planField=editing&&!event.myTrainingPlan&&!form.trainingPlanId?{}:{trainingPlanId:form.trainingPlanId||null};
  // Sichtbaren Verknüpfungen fehlen fremde private Einträge; wer sie nicht
  // sieht, darf sie beim Bearbeiten auch nicht versehentlich entfernen.
  const lineupField=editing&&!event.lineup&&!form.lineupId?{}:{lineupId:form.lineupId||null};
  const boardField=editing&&!event.tacticBoard&&!form.tacticBoardId?{}:{tacticBoardId:form.tacticBoardId||null};
  try{
   await apiFetch('/api/events',{workspaceId,body:{
    action:editing?'update':'create',...(editing?{id:event.id}:{}),...(editing?{}:{requestId}),
    ...(repeating?{repeat}:{...planField,...lineupField,...boardField}),
    teamId:form.teamId,kind:form.kind,title:form.title,
    startsAt:isoFromLocal(form.startsAt),endsAt:isoFromLocal(form.endsAt)||null,
    meetAt:isoFromLocal(form.meetAt)||null,responseDeadline:isoFromLocal(form.responseDeadline)||null,
    location:form.location,notes:form.notes,
   }});
   notify.success(editing?'Termin aktualisiert.':'Termin angelegt.');
   onSaved();
  }catch(error){notify.error(error.message)}finally{setBusy(false)}
 }
 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-xl">
   <DialogHeader>
    <DialogTitle>{editing?'Termin bearbeiten':'Neuer Termin'}</DialogTitle>
    <DialogDescription>{editing&&event.series?'Änderungen gelten nur für diesen Termin. Die Serie läuft mit ihren übrigen Terminen weiter.':'Mannschaft, Zeitpunkt und Treffpunkt. Die Mannschaft bestimmt, wer den Termin sieht.'}</DialogDescription>
   </DialogHeader>
   <form className="space-y-4" onSubmit={submit}>
    <div className="grid gap-3 sm:grid-cols-2">
     <div><Label htmlFor="event-team" className="mb-1.5">Mannschaft</Label><NativeSelect id="event-team" required value={form.teamId} onChange={e=>field('teamId',e.target.value)}>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</NativeSelect></div>
     <div><Label htmlFor="event-kind" className="mb-1.5">Art</Label><NativeSelect id="event-kind" value={form.kind} onChange={e=>field('kind',e.target.value)}><option value="training">Training</option><option value="match">Spiel</option><option value="other">Sonstiges</option></NativeSelect></div>
    </div>
    <div><Label htmlFor="event-title" className="mb-1.5">Titel</Label><Input id="event-title" required maxLength={120} placeholder="Zum Beispiel Abschlusstraining" value={form.title} onChange={e=>field('title',e.target.value)}/></div>
    <div className="grid gap-3 sm:grid-cols-2">
     <div><Label htmlFor="event-start" className="mb-1.5">Beginn</Label><Input id="event-start" type="datetime-local" required value={form.startsAt} onChange={e=>field('startsAt',e.target.value)}/></div>
     <div><Label htmlFor="event-end" className="mb-1.5">Ende (optional)</Label><Input id="event-end" type="datetime-local" value={form.endsAt} onChange={e=>field('endsAt',e.target.value)}/></div>
     {!editing&&<div className="space-y-3 sm:col-span-2">
      <div className="flex items-center gap-2">
       <Switch id="event-repeat" checked={form.repeatOn} onCheckedChange={checked=>field('repeatOn',checked)}/>
       <Label htmlFor="event-repeat">Wiederholen</Label>
      </div>
      {repeating&&<>
       <div>
        <Label htmlFor="event-frequency" className="mb-1.5">Rhythmus</Label>
        <NativeSelect id="event-frequency" value={form.frequency} onChange={e=>field('frequency',e.target.value)}>
         <option value="weekly">Jede Woche</option><option value="biweekly">Alle zwei Wochen</option><option value="monthly">Jeden Monat</option>
        </NativeSelect>
       </div>
       {monthly?<div>
        <Label htmlFor="event-month-day" className="mb-1.5">Tag im Monat</Label>
        <Input id="event-month-day" type="number" min={1} max={31} required value={dayOfMonth} onChange={e=>field('dayOfMonth',e.target.value)} onInvalid={()=>notify.error(dayError)} aria-describedby="event-month-hint"/>
        <p id="event-month-hint" className="mt-1 text-xs text-muted-foreground">Kürzere Monate enden am letzten Tag.</p>
       </div>:<div role="group" aria-label="Wochentage" className="grid grid-cols-7 gap-1">
        {Object.entries(WEEKDAY_LABELS).map(([key,label])=>{
         const day=Number(key),active=weekdays.includes(day);
         return <Button key={day} type="button" size="sm" className="px-0" variant={active?'default':'outline'} aria-pressed={active} onClick={()=>field('weekdays',active?weekdays.filter(d=>d!==day):[...weekdays,day].sort())}>{label}</Button>;
        })}
       </div>}
       <div>
        <Label htmlFor="event-series-end" className="mb-1.5">Serienende (optional)</Label>
        <Input id="event-series-end" type="date" value={form.endsOn} onChange={e=>field('endsOn',e.target.value)} aria-describedby="event-series-hint"/>
        <p id="event-series-hint" className="mt-1 text-xs text-muted-foreground">Ohne Ende werden Termine rollierend für zwölf Wochen im Voraus angelegt.</p>
       </div>
       <p id="event-series-preview" aria-live="polite" className="text-xs text-muted-foreground">{previewSlots.length?`Nächste Termine: ${previewSlots.slice(0,5).map(slot=>dateFmt.format(new Date(slot+'T12:00'))).join(', ')}${previewSlots.length>5?', …':''}`:'Keine Termine im gewählten Zeitraum.'}</p>
      </>}
     </div>}
     <div><Label htmlFor="event-meet" className="mb-1.5">Treffpunkt (optional)</Label><Input id="event-meet" type="datetime-local" value={form.meetAt} onChange={e=>field('meetAt',e.target.value)}/><p className="mt-1 text-xs text-muted-foreground">Zum Beispiel 15 Minuten vor Beginn.</p></div>
     <div><Label htmlFor="event-deadline" className="mb-1.5">Rückmeldung bis (optional)</Label><Input id="event-deadline" type="datetime-local" value={form.responseDeadline} onChange={e=>field('responseDeadline',e.target.value)}/><p className="mt-1 text-xs text-muted-foreground">Ohne Angabe bis zum Beginn.</p></div>
    </div>
    <div><Label htmlFor="event-location" className="mb-1.5">Ort</Label><Input id="event-location" maxLength={200} placeholder="Zum Beispiel Sportplatz Nord" value={form.location} onChange={e=>field('location',e.target.value)}/></div>
    {repeating?<p className="text-xs text-muted-foreground">Eigene Einheiten kannst du nach dem Anlegen mit einzelnen Terminen verknüpfen.</p>:<div>
     <Label htmlFor="event-plan" className="mb-1.5">Eigene Einheit <span className="font-normal text-muted-foreground">(optional)</span></Label>
     <NativeSelect id="event-plan" value={form.trainingPlanId} onChange={e=>field('trainingPlanId',e.target.value)}>
      <option value="">Keine Einheit verknüpfen</option>
      {plans.map(plan=><option key={plan.id} value={plan.id}>{plan.title}</option>)}
     </NativeSelect>
     <p className="mt-1 text-xs text-muted-foreground">Nur du siehst diese Verknüpfung. Mitspieler sehen den Plan nicht.</p>
    </div>}
    {!repeating&&<div className="grid gap-3 sm:grid-cols-2">
     <div>
      <Label htmlFor="event-lineup" className="mb-1.5">Aufstellung <span className="font-normal text-muted-foreground">(optional)</span></Label>
      <NativeSelect id="event-lineup" value={form.lineupId} onChange={e=>field('lineupId',e.target.value)}>
       <option value="">Keine Aufstellung</option>
       {lineups.map(entry=><option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </NativeSelect>
     </div>
     <div>
      <Label htmlFor="event-board" className="mb-1.5">Taktikboard <span className="font-normal text-muted-foreground">(optional)</span></Label>
      <NativeSelect id="event-board" value={form.tacticBoardId} onChange={e=>field('tacticBoardId',e.target.value)}>
       <option value="">Kein Taktikboard</option>
       {boards.map(entry=><option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </NativeSelect>
     </div>
     <p className="text-xs text-muted-foreground sm:col-span-2">Wird am Termin angeheftet und ist für die Trainer der Mannschaft sichtbar.</p>
    </div>}
    <div><Label htmlFor="event-notes" className="mb-1.5">Hinweise</Label><Textarea id="event-notes" rows={3} maxLength={2000} placeholder="Treffpunkt, Ausrüstung oder organisatorische Hinweise" value={form.notes} onChange={e=>field('notes',e.target.value)}/></div>
    
    <DialogFooter>
     <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Abbrechen</Button>
     <Button type="submit" disabled={busy||!teams.length}>{busy?<LoaderCircle className="animate-spin"/>:<CalendarPlus/>}{editing?'Änderungen speichern':'Termin anlegen'}</Button>
    </DialogFooter>
   </form>
  </DialogContent>
 </Dialog>;
}

function openPlayersLabel(count){return count===1?'1 offener Spieler':`${count} offene Spieler`}
// Antwort von POST /api/events/remind: {sent, skipped, failed, unreachable}.
// skipped heißt heute bereits erinnert, failed ist ein Versandfehler je Person,
// unreachable sind Spieler ohne nutzbare Adresse oder mit ausgeschalteten
// Benachrichtigungen.
function reminderFeedback(result){
 const sent=Number.isInteger(result?.sent)?result.sent:0;
 const skipped=Array.isArray(result?.skipped)?result.skipped.length:0;
 const failed=Array.isArray(result?.failed)?result.failed.length:0;
 const unreachable=Array.isArray(result?.unreachable)?result.unreachable.length:0;
 const parts=[sent===1?'1 Erinnerung versendet.':`${sent} Erinnerungen versendet.`];
 if(skipped)parts.push(skipped===1?'1 Spieler wurde heute bereits erinnert.':`${skipped} Spieler wurden heute bereits erinnert.`);
 if(failed)parts.push(failed===1?'1 Erinnerung konnte nicht versendet werden.':`${failed} Erinnerungen konnten nicht versendet werden.`);
 if(unreachable)parts.push(unreachable===1?'1 Spieler nicht erreichbar (keine E-Mail-Adresse oder Benachrichtigungen ausgeschaltet).':`${unreachable} Spieler nicht erreichbar (keine E-Mail-Adresse oder Benachrichtigungen ausgeschaltet).`);
 if(!sent&&!skipped&&!failed&&!unreachable)parts.push('Inzwischen haben vermutlich alle geantwortet.');
 return parts.join(' ');
}

// Offene Spieler kommen aus derselben Backend-Quelle, die auch der
// Erinnerungsversand nutzt. Der Abschnitt lädt unabhängig von der Terminliste,
// damit ein Fehler hier den Rest des Dialogs nicht blockiert.
function OpenReminder({workspaceId,event}){
 const [open,setOpen]=useState({status:'loading',players:[],error:''});
 const [confirming,setConfirming]=useState(false);
 const [sending,setSending]=useState(false);
 const [confirmError,setConfirmError]=useState('');
 const [feedback,setFeedback]=useState('');
 // Ein zweiter Klick in derselben Renderphase sieht sending noch nicht; der
 // Ref sperrt den Versand sofort, damit keine zweite Anfrage entsteht.
 const sendingRef=useRef(false);
 const path='/api/events/open?eventId='+encodeURIComponent(event.id);
 const apply=data=>{
  if(!data||!Array.isArray(data.openPlayers))throw Error('Die offenen Spieler konnten nicht geladen werden.');
  setOpen({status:'ready',players:data.openPlayers,error:''});
 };
 const load=useCallback(async(signal)=>{
  setOpen({status:'loading',players:[],error:''});
  try{apply(await apiFetch(path,{workspaceId,signal}))}
  catch(error){
   if(error.name==='AbortError')return;
   setOpen({status:'error',players:[],error:error.message||'Die offenen Spieler konnten nicht geladen werden.'});
  }
 },[path,workspaceId]);
 useEffect(()=>{const controller=new AbortController();load(controller.signal);return()=>controller.abort()},[load]);
 async function refresh(){
  try{apply(await apiFetch(path,{workspaceId}))}catch{/* Die bisherige Liste bleibt stehen. */}
 }
 async function remind(){
  if(sendingRef.current)return;
  sendingRef.current=true;setSending(true);setConfirmError('');
  try{
   const data=await apiFetch('/api/events/remind',{workspaceId,body:{eventId:event.id}});
   if(!Number.isInteger(data?.sent))throw Error('Die Erinnerung konnte nicht bestätigt werden. Bitte erneut versuchen.');
   setFeedback(reminderFeedback(data));
   setConfirming(false);
   await refresh();
  }catch(error){setConfirmError(error.message||'Die Erinnerung konnte nicht versendet werden. Bitte erneut versuchen.')}
  finally{sendingRef.current=false;setSending(false)}
 }
 const count=open.players.length;
 return <div className="rounded-lg border border-border bg-background/35 px-4 py-4">
  <div className="flex flex-wrap items-start justify-between gap-2">
   <div className="min-w-0">
    <h3 className="text-sm font-semibold">Noch offen</h3>
    {open.status==='ready'&&<p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{openPlayersLabel(count)}</p>}
   </div>
   {event.canManage&&!event.cancelledAt&&<Button variant="outline" className="min-h-11 shrink-0" disabled={open.status!=='ready'||!count||sending} onClick={()=>{setConfirmError('');setConfirming(true)}}><Bell/>Erinnern</Button>}
  </div>
  {open.status==='loading'&&<p role="status" className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Offene Spieler werden geladen …</p>}
  {open.status==='error'&&<div role="alert" className="mt-2 space-y-2">
   <p className="text-sm text-destructive">{open.error}</p>
   <Button type="button" variant="outline" disabled={sending} onClick={()=>load()}>Erneut versuchen</Button>
  </div>}
  {open.status==='ready'&&(count
   ?<ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Offene Spieler">
    {open.players.map(player=><li key={player.userId}><Badge variant="secondary" className="max-w-full truncate">{player.name}</Badge></li>)}
   </ul>
   :<p className="mt-2 text-sm text-muted-foreground">Alle Spieler haben geantwortet.</p>)}
  {feedback&&<p role="status" className="mt-3 rounded-lg border border-primary/20 border-l-[3px] border-l-primary bg-primary/[0.04] px-3 py-2 text-sm">{feedback}</p>}
  {confirming&&<Dialog open onOpenChange={next=>{if(!next&&!sending)setConfirming(false)}}>
   <DialogContent className="sm:max-w-md">
    <DialogHeader>
     <DialogTitle className="text-xl">{count===1?'Erinnerung an 1 offenen Spieler senden?':`Erinnerung an ${count} offene Spieler senden?`}</DialogTitle>
     <DialogDescription>{open.players.map(player=>player.name).join(', ')}. Per E-Mail, pro Spieler höchstens eine Erinnerung am Tag.</DialogDescription>
    </DialogHeader>
    {confirmError&&<p role="alert" className="text-sm text-destructive">{confirmError}</p>}
    <DialogFooter>
     <Button type="button" variant="outline" disabled={sending} onClick={()=>setConfirming(false)}>Abbrechen</Button>
     <Button type="button" disabled={sending||!count} onClick={remind}>{sending?<LoaderCircle className="animate-spin"/>:<Bell/>}Erinnerung senden</Button>
    </DialogFooter>
   </DialogContent>
  </Dialog>}
 </div>;
}

// Vorschau einer am Termin angehefteten Aufstellung oder eines Taktikboards.
// Bleibt im Termine-Tab; der Weg in die Taktikseite ist ein eigener Knopf.
function TacticPreview({workspaceId,tactic,onClose,onEdit}){
 const [state,setState]=useState({status:'loading',entry:null,error:''});
 useEffect(()=>{
  const controller=new AbortController(),{signal}=controller;
  const endpoint=tactic.kind==='lineup'?'/api/tactics/lineups':'/api/tactics/boards';
  apiFetch(endpoint+'?id='+encodeURIComponent(tactic.id),{workspaceId,signal})
   .then(data=>{
    if(signal.aborted)return;
    const entry=tactic.kind==='lineup'?data?.lineup:data?.board;
    if(!entry)throw Error('Eintrag nicht gefunden.');
    setState({status:'ready',entry,error:''});
   })
   .catch(error=>{if(error?.name!=='AbortError'&&!signal.aborted)setState({status:'error',entry:null,error:error?.message||'Der Eintrag konnte nicht geladen werden.'})});
  return()=>controller.abort();
 },[workspaceId,tactic.kind,tactic.id]);
 const entry=state.entry;
 const svg=state.status==='ready'&&entry?(tactic.kind==='lineup'
  ?lineupSvg({title:entry.name,subtitle:entry.teamName||'Privat',slots:entry.slots})
  :boardSvg({title:entry.name,subtitle:entry.teamName||'Privat',diagram:entry.diagram})):'';
 return <Dialog open onOpenChange={open=>{if(!open)onClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto bg-card sm:max-w-2xl">
   <DialogHeader>
    <DialogTitle>{tactic.kind==='lineup'?'Aufstellung':'Taktikboard'}{entry?`: ${entry.name}`:''}</DialogTitle>
    <DialogDescription>Vorschau aus dem Termin. Zum Ändern in der Taktikseite öffnen.</DialogDescription>
   </DialogHeader>
   {state.status==='loading'&&<p role="status" className="text-sm text-muted-foreground">Eintrag wird geladen …</p>}
   {state.status==='error'&&<p role="alert" className="text-sm text-destructive">{state.error}</p>}
   {state.status==='ready'&&<div className="overflow-hidden rounded-lg border border-border [&_svg]:block [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{__html:svg}}/>}
   <DialogFooter>
    <Button type="button" variant="outline" onClick={onClose}>Schließen</Button>
    <Button type="button" variant="outline" onClick={()=>onEdit?.(tactic.kind,tactic.id)}>In Taktik bearbeiten</Button>
   </DialogFooter>
  </DialogContent>
 </Dialog>;
}

function EventDetail({workspaceId,event,onChanged,onEdit,onOpenPlan,onOpenTactic,onOpenSocial,onClose}){
 const [note,setNote]=useState(event.myResponse?.note||''),[busy,setBusy]=useState('');
 const [seriesStep,setSeriesStep]=useState(null);
 const rule=event.series&&seriesLabel(event.series);
 const [teamImage,setTeamImage]=useState(null);
 useEffect(()=>{
  loadImages({team:event.teamId},workspaceId).then(d=>setTeamImage(d?.team||null)).catch(()=>{});
 },[event.teamId,workspaceId]);
 async function respond(status,text=note){
  setBusy(status);
  try{await apiFetch('/api/events/respond',{workspaceId,body:{eventId:event.id,status,note:text}});setNote(text);await onChanged()}
  catch(error){notify.error(error.message)}finally{setBusy('')}
 }
 async function saveNote(){
  if(!event.myResponse?.status)return;
  setBusy('note');
  try{await apiFetch('/api/events/respond',{workspaceId,body:{eventId:event.id,status:event.myResponse.status,note}});notify.success('Hinweis gespeichert.');await onChanged()}
  catch(error){notify.error(error.message)}finally{setBusy('')}
 }
 async function manage(action,name){
  setBusy(action);
  // Auch das Löschen braucht die Termin-ID; ohne sie kann der Server den Termin
  // nicht zuordnen und lehnt die Anfrage ab.
  try{await apiFetch('/api/events',{workspaceId,body:{action,id:event.id,...(action==='cancel'?{cancelled:!event.cancelledAt}:{})}});onChanged(name)}
  catch(error){notify.error(error.message)}finally{setBusy('')}
 }
 async function endSeries(){
  setBusy('series-end');
  try{
   await apiFetch('/api/events/series',{workspaceId,body:{action:'end',id:event.series.id,fromDate:event.seriesDate}});
   notify.success('Serie beendet.');
   await onChanged('series-end');
  }catch(error){notify.error(error.message)}finally{setBusy('')}
 }
 const responded=new Map((event.responses||[]).map(r=>[r.userId,r]));
 const people=(event.roster||[]).map(person=>{
  const response=responded.get(person.userId);
  return {...person,status:response?.status||null,note:response?.note||''};
 });
 const order={accepted:0,maybe:1,null:2,declined:3};
 people.sort((a,b)=>(order[a.status]??2)-(order[b.status]??2)||a.name.localeCompare(b.name,'de'));
 const deadline=Date.parse(event.responseDeadline||event.startsAt);
 const matchInfo=[event.competition,event.matchNumber&&`Spielnr. ${event.matchNumber}`].filter(Boolean).join(' · ');

 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
   <DialogHeader>
    <div className="flex flex-wrap items-center gap-1.5 pr-8">
     <Badge variant="secondary">{EVENT_KIND_LABELS[event.kind]}</Badge>
     {event.opponent&&event.isHome!=null&&<Badge variant="outline">{event.isHome?'Heimspiel':'Auswärtsspiel'}</Badge>}
     {event.series&&<Badge variant="outline"><Repeat/>Serientermin</Badge>}
     {teamImage&&<img src={teamImage} alt="" width="20" height="20" className="size-5 shrink-0 rounded object-cover"/>}
     <Badge variant="outline"><Users className="size-3"/>{event.teamName}</Badge>
     {event.cancelledAt&&<Badge variant="destructive">Abgesagt</Badge>}
    </div>
    <DialogTitle className="text-[1.85rem] leading-[1.05]">{event.title}</DialogTitle>
    <DialogDescription asChild>
     <div className="space-y-1.5 text-sm text-muted-foreground">
      <p className="flex items-center gap-2 text-foreground"><CalendarDays className="size-4 text-primary"/>{dateFmt.format(new Date(event.startsAt))} · {timeRange(event)}</p>
      {event.meetAt&&<p className="flex items-center gap-2"><Clock3 className="size-4 text-primary"/>Treffpunkt {timeFmt.format(new Date(event.meetAt))} Uhr</p>}
      {event.location&&<p className="flex items-center gap-2"><MapPin className="size-4 text-primary"/>{event.location}</p>}
      {matchInfo&&<p>{matchInfo}</p>}
      {rule&&<p>{rule}</p>}
     </div>
    </DialogDescription>
   </DialogHeader>

   {event.notes&&<p className="whitespace-pre-line rounded-lg border border-border bg-background/45 px-4 py-3 text-sm leading-relaxed">{event.notes}</p>}

   {event.myTrainingPlan&&<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/20 border-l-[3px] border-l-primary bg-primary/[0.04] px-4 py-3">
    <span className="min-w-0 text-sm"><span className="block text-xs font-medium text-muted-foreground">Deine Einheit</span><span className="block truncate font-semibold">{event.myTrainingPlan.title}</span></span>
    <Button variant="outline" className="min-h-11 shrink-0" onClick={()=>onOpenPlan(event.myTrainingPlan.id)}><ClipboardList/>Plan öffnen</Button>
   </div>}

   {(event.lineup||event.tacticBoard)&&<div className="space-y-3 rounded-lg border border-border bg-background/45 px-4 py-3">
    <p className="text-xs font-medium text-muted-foreground">Aufstellung und Taktik</p>
    {event.lineup&&<div className="flex flex-wrap items-center justify-between gap-2">
     <span className="min-w-0 text-sm"><span className="block text-xs text-muted-foreground">Aufstellung</span><span className="block truncate font-semibold">{event.lineup.name}</span></span>
     <Button variant="outline" className="min-h-11 shrink-0" onClick={()=>onOpenTactic?.('lineup',event.lineup.id)}><Users/>Öffnen</Button>
    </div>}
    {event.tacticBoard&&<div className="flex flex-wrap items-center justify-between gap-2">
     <span className="min-w-0 text-sm"><span className="block text-xs text-muted-foreground">Taktikboard</span><span className="block truncate font-semibold">{event.tacticBoard.name}</span></span>
     <Button variant="outline" className="min-h-11 shrink-0" onClick={()=>onOpenTactic?.('board',event.tacticBoard.id)}><ClipboardList/>Öffnen</Button>
    </div>}
   </div>}

   {!event.cancelledAt&&event.kind==='match'&&event.canSocial&&<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/45 px-4 py-3">
    <span className="min-w-0 text-sm">
     <span className="block text-xs font-medium text-muted-foreground">Social Media</span>
     <span className="block font-semibold">Story und Feed erzeugen</span>
    </span>
    <Button type="button" variant="outline" className="min-h-11 shrink-0" onClick={()=>onOpenSocial?.(event.id)}><Megaphone aria-hidden="true"/>Matchday-Bild</Button>
   </div>}

   {!event.cancelledAt&&(event.myTeamRole==='player'?<div className="space-y-2.5 rounded-lg border border-border bg-background/35 px-4 py-4">
    <p className="text-sm font-medium">Deine Rückmeldung</p>
    <ResponseButtons event={event} busy={!!busy} note={note} onRespond={(_,status,text)=>respond(status,text)}/>
    <Label htmlFor="event-response-note" className="sr-only">Hinweis zur Rückmeldung</Label>
    <div className="flex flex-wrap items-center gap-2">
     <Input id="event-response-note" className="min-w-0 flex-1" maxLength={500} value={note} onChange={e=>setNote(e.target.value)} placeholder="Optionaler Hinweis, zum Beispiel spätere Ankunft"/>
     <Button type="button" variant="outline" className="min-h-11 shrink-0" disabled={!!busy||!event.myResponse||note===(event.myResponse.note||'')} onClick={saveNote}>Hinweis speichern</Button>
    </div>
    <p className="text-xs text-muted-foreground">{Date.now()>=deadline?'Die Rückmeldefrist ist abgelaufen.':event.responseDeadline?`Rückmeldung bis ${dateFmt.format(new Date(event.responseDeadline))} um ${timeFmt.format(new Date(event.responseDeadline))} Uhr.`:'Rückmeldung bis zum Beginn möglich.'} {event.myResponse?'Der Hinweis wird mit „Hinweis speichern“ übernommen oder mit deiner nächsten Rückmeldung gesendet.':'Der Hinweis wird mit deiner Rückmeldung gespeichert.'}</p>
   </div>:(event.myTeamRole==='coach'?<p className="rounded-lg border border-border bg-background/45 px-4 py-3 text-sm leading-relaxed text-muted-foreground">Du betreust {event.teamName}. Die Rückmeldungen der Spieler siehst du unten.</p>:<p className="rounded-lg border border-border bg-background/45 px-4 py-3 text-sm leading-relaxed text-muted-foreground">Du gehörst nicht zur Mannschaft {event.teamName}. Nur Teilnehmende können zu- oder absagen; die Antworten siehst du unten.</p>))}

   <OpenReminder workspaceId={workspaceId} event={event}/>

   <div>
    <div className="flex items-center justify-between gap-2">
     <h3 className="text-sm font-semibold">Anwesenheit</h3>
     <p className="text-xs text-muted-foreground">{event.summary.accepted} zu · {event.summary.maybe} vielleicht · {event.summary.declined} ab · {event.summary.open} offen</p>
    </div>
    <div className="mt-2 divide-y divide-border overflow-hidden rounded-lg border border-border">
     {people.map(person=><div key={person.userId} className="flex items-center justify-between gap-3 px-3 py-2.5">
      <span className="flex min-w-0 items-center gap-2">
       {person.image&&<img src={person.image} alt="" width="24" height="24" className="size-6 shrink-0 rounded-full object-cover"/>}
       <span className="min-w-0 text-sm">
        <span className="block truncate">{person.name}{person.userId===event.myUserId?' (du)':''}{person.phone&&<a href={'tel:'+person.phone.replace(/[^+0-9]/g,'')} className="ml-2 text-xs font-normal text-muted-foreground underline-offset-2 hover:underline">{person.phone}</a>}</span>
        {person.note&&(event.canManage||person.userId===event.myUserId)&&<span className="mt-0.5 block whitespace-pre-line break-words text-xs text-muted-foreground">{person.note}</span>}
       </span>
      </span>
      <Badge variant={person.status==='accepted'?'default':person.status==='declined'?'destructive':'secondary'}>{person.deleted?'Gelöscht':person.status?RESPONSE_LABELS[person.status]:'Offen'}</Badge>
     </div>)}
     {!people.length&&<p className="px-3 py-3 text-sm text-muted-foreground">Noch keine Personen in dieser Mannschaft.</p>}
    </div>
   </div>

   

   {event.canManage&&<DialogFooter className="flex-wrap">
    <Button variant="outline" disabled={!!busy} onClick={onEdit}><Pencil/>Bearbeiten</Button>
    <Button variant="outline" disabled={!!busy} onClick={()=>{if(event.series&&event.seriesDate&&!isPast(event)&&!event.cancelledAt)setSeriesStep('cancel');else manage('cancel')}}><Ban/>{event.cancelledAt?'Reaktivieren':'Absagen'}</Button>
    {!event.seriesId&&!event.series&&<Button variant="ghost" className="text-destructive hover:text-destructive" disabled={!!busy} onClick={()=>{if(confirm('Diesen Termin endgültig löschen? Die Rückmeldungen werden mit gelöscht.'))manage('delete','delete')}}><Trash2/>Löschen</Button>}
    {event.series&&event.seriesDate&&!isPast(event)&&<>
     <Button variant="outline" disabled={!!busy} onClick={()=>setSeriesStep('manage')}><Repeat/>Serie</Button>
     {seriesStep&&<Dialog open onOpenChange={open=>{if(!open&&!busy)setSeriesStep(null)}}>
      <DialogContent className="sm:max-w-md">
       <DialogHeader>
        <DialogTitle>{seriesStep==='cancel'?'Termin absagen':'Serie verwalten'}</DialogTitle>
        <DialogDescription>{rule}</DialogDescription>
       </DialogHeader>
       {seriesStep==='cancel'&&<p className="text-sm">Die Serie läuft mit ihren folgenden Terminen weiter. Nur der gewählte Termin wird abgesagt.</p>}
       {seriesStep==='confirm'&&<p role="alert" className="text-sm">Dieser und alle folgenden Termine der Serie werden entfernt. Frühere Termine bleiben.</p>}
       <DialogFooter>
        <Button variant="outline" disabled={!!busy} onClick={()=>setSeriesStep(null)}>Abbrechen</Button>
        {seriesStep==='cancel'&&<Button variant="destructive" disabled={!!busy} onClick={()=>{setSeriesStep(null);manage('cancel')}}>Nur diesen Termin absagen</Button>}
        {seriesStep==='confirm'
         ?<Button variant="destructive" disabled={!!busy} onClick={endSeries}>Bestätigen</Button>
         :<Button variant="destructive" disabled={!!busy} onClick={()=>setSeriesStep('confirm')}>Serie ab hier beenden</Button>}
       </DialogFooter>
      </DialogContent>
     </Dialog>}
    </>}
   </DialogFooter>}
  </DialogContent>
 </Dialog>;
}

export default function Events({workspaceId,onOpenPlan,onOpenTactic,onOpenSocial,initialEventId=null,onInitialEventHandled}){
 // Der Antwortlink aus der Terminmail führt auf /app?event=<id>. Die ID kommt
 // aus der App und öffnet den Termin, sobald die Liste geladen ist.
 const linkedEvent=useRef(initialEventId||null);
 const [events,setEvents]=useState([]),[teams,setTeams]=useState([]),[plans,setPlans]=useState([]),[tactics,setTactics]=useState({boards:[],lineups:[]}),[preview,setPreview]=useState(null),[loading,setLoading]=useState(true),[filter,setFilter]=useState('all'),[selectedId,setSelectedId]=useState(()=>initialEventId||null),[formOpen,setFormOpen]=useState(false),[importOpen,setImportOpen]=useState(false),[editing,setEditing]=useState(null),[canManage,setCanManage]=useState(false);
 // Ansicht „Liste“ oder „Woche“; die Wahl bleibt auf diesem Gerät gespeichert.
 const [view,setView]=useState(()=>storage.get('taktelio.events.view')==='week'?'week':'list');
 // Anzahl der Termine in der angezeigten Woche (nach Filter) für die Pill.
 const viewPill=useSlidingPill(view==='week'?1:0);
 const [weekCount,setWeekCount]=useState(null);
 // Die in der Wochenansicht gewählte Woche bleibt beim Wechsel zur Liste erhalten.
 const [weekStart,setWeekStart]=useState(null);
 // Zähler, der die Wochenansicht nach Anlegen, Rückmeldung oder Absage neu lädt.
 const [weekReload,setWeekReload]=useState(0);
 // Terminobjekt aus der Wochenantwort, damit der Detail-Dialog auch ohne
 // Treffer in der Liste alle Felder hat.
 const [weekEvent,setWeekEvent]=useState(null);
 const load=useCallback(async(signal)=>{
  const [eventData,teamData]=await Promise.all([
   apiFetch('/api/events',{workspaceId,signal}),
   apiFetch('/api/teams',{workspaceId,signal}),
  ]);
  if(signal?.aborted)return;
  setEvents(eventData.events);setCanManage(eventData.canManage);setTeams(teamData.teams);
  return eventData.canManage&&eventData.needsExtend;
 },[workspaceId]);
 useEffect(()=>{
  const controller=new AbortController(),{signal}=controller;
  setLoading(true);
  load(signal).finally(()=>{if(!signal.aborted)setLoading(false)}).then(async needsExtend=>{
   if(!needsExtend||signal.aborted)return;
   const {extended}=await apiFetch('/api/events/series',{workspaceId,signal,body:{action:'extend'}});
   if(extended>0&&!signal.aborted){
    setWeekReload(value=>value+1);
    await load(signal);
   }
  }).catch(error=>{if(!signal.aborted)notify.error(error.message)});
  return()=>controller.abort();
 },[load,workspaceId]);
 // Termin aus dem Mail-Link: liegt er außerhalb des Listenfensters, holt ihn
 // die Terminansicht einzeln. Danach ist der Link verbraucht.
 useEffect(()=>{
  const eventId=linkedEvent.current;
  if(!eventId||loading)return undefined;
  const controller=new AbortController(),{signal}=controller;
  (async()=>{
   if(!events.some(event=>event.id===eventId)){
    try{
     const data=await apiFetch('/api/events/attendance?eventId='+encodeURIComponent(eventId),{workspaceId,signal});
     if(signal.aborted)return;
     if(data?.event)setWeekEvent(data.event);
    }catch(error){
     if(signal.aborted)return;
     if(error.status===404){setSelectedId(null);notify.info('Der Termin aus dem Link ist nicht mehr verfügbar.')}
     else notify.error(error.message);
    }
   }
   if(signal.aborted)return;
   linkedEvent.current=null;
   onInitialEventHandled?.();
  })();
  return()=>controller.abort();
 },[events,loading,workspaceId,onInitialEventHandled]);
 // Eigene gespeicherte Einheiten für den optionalen Planbezug. Die Liste ist
 // durch die Datenbankregeln auf den eigenen Bestand begrenzt.
 useEffect(()=>{const controller=new AbortController();apiFetch('/api/storage',{workspaceId,signal:controller.signal}).then(d=>setPlans((d.records||[]).map(r=>({id:r.id,title:typeof r.payload?.plan?.title==='string'?r.payload.plan.title:'Eigene Einheit'})))).catch(()=>{});return()=>controller.abort()},[workspaceId]);
 // Sichtbare Taktikbretter und Aufstellungen für die Verknüpfung am Termin;
 // Fehler oder Spielerrolle lassen die Listen leer.
 useEffect(()=>{
  if(!canManage)return undefined;
  const controller=new AbortController(),{signal}=controller;
  Promise.all([
   apiFetch('/api/tactics/boards',{workspaceId,signal}),
   apiFetch('/api/tactics/lineups',{workspaceId,signal}),
  ]).then(([boardData,lineupData])=>{
   if(signal.aborted)return;
   setTactics({
    boards:(Array.isArray(boardData?.boards)?boardData.boards:[]).map(entry=>({id:entry.id,name:entry.name})),
    lineups:(Array.isArray(lineupData?.lineups)?lineupData.lineups:[]).map(entry=>({id:entry.id,name:entry.name})),
   });
  }).catch(()=>{});
  return()=>controller.abort();
 },[canManage,workspaceId]);

 const visibleTeams=useMemo(()=>canManage?teams:teams.filter(t=>t.myRole),[teams,canManage]);
 const filtered=useMemo(()=>filter==='all'?events:events.filter(e=>e.teamId===filter),[events,filter]);
 const upcoming=filtered.filter(event=>!isPast(event)).sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
 const past=filtered.filter(isPast).sort((a,b)=>Date.parse(b.startsAt)-Date.parse(a.startsAt));
 // In der Wochenansicht hat die Wochenantwort Vorrang: sie hält den Termin
 // samt Rückmeldestand aktuell, auch wenn die Liste ihn noch nicht neu geladen hat.
 // In der Liste kommt der Termin aus der Liste, sonst der einzelne aus dem Mail-Link geladene.
 const selected=(view==='week'&&weekEvent?.id===selectedId?weekEvent:null)||events.find(e=>e.id===selectedId)||(weekEvent&&weekEvent.id===selectedId?weekEvent:null)||null;
 // Ohne Mannschaft zeigen beide Ansichten die bestehenden Hinweiskarten
 // anstelle von Raster und Navigation.
 const hasTeams=canManage?teams.length>0:visibleTeams.length>0;

 function changeView(next){
  setView(next);
  storage.set('taktelio.events.view',next);
  if(next==='list')setWeekCount(null);
 }
 function openWeekEvent(event){setWeekEvent(event);setSelectedId(event.id)}
 // Nach einer Antwort oder Absage liefert die Wochenansicht den Termin neu;
 // so bleibt der offene Detaildialog auch außerhalb des Listenfensters aktuell.
 const updateWeekEvent=useCallback(event=>setWeekEvent(event),[]);

 async function respond(event,status,note){
  try{await apiFetch('/api/events/respond',{workspaceId,body:{eventId:event.id,status,note:note??event.myResponse?.note??''}});await load()}
  catch(error){notify.error(error.message)}
 }
 async function refresh(close){
  if(close==='delete'||close==='series-end')setSelectedId(null);
  // Der Detail-Dialog kann aus der Wochenansicht stammen: dort ebenfalls neu laden.
  setWeekReload(value=>value+1);
  await load();
 }
 function openCreate(){setEditing(null);setFormOpen(true)}
 function openEdit(event){setSelectedId(null);setEditing(event);setFormOpen(true)}

 return <section className="space-y-5">
  <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
   <div className="min-w-0">
    <h2 className="font-display text-[2.15rem] font-semibold leading-[0.95] tracking-[0.005em] sm:text-[2.55rem]">Termine und Anwesenheit</h2>
    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Trainings, Spiele und Treffen. Alle sagen direkt in der App zu oder ab.</p>
   </div>
   {canManage&&<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
    <Button variant="outline" size="lg" className="min-h-11 sm:shrink-0" disabled={!teams.length} onClick={()=>setImportOpen(true)}><ClipboardPaste/>Spielplan einfügen</Button>
    <Button size="lg" className="min-h-11 sm:shrink-0" disabled={!teams.length} onClick={openCreate}><CalendarPlus/>Termin anlegen</Button>
   </div>}
  </div>

  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
   <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
    <div ref={viewPill.ref} role="group" aria-label="Darstellung der Termine" className="relative grid grid-cols-2 gap-1 rounded-[0.7rem] bg-secondary p-1 sm:inline-grid">
     {viewPill.rect&&<span aria-hidden="true" className="pointer-events-none absolute left-0 top-0 rounded-[0.55rem] bg-card shadow-[0_1px_2px_rgba(8,38,26,0.12)] transition-[transform,width,height] duration-200 ease-out motion-reduce:transition-none" style={{transform:`translate(${viewPill.rect.x}px,${viewPill.rect.y}px)`,width:viewPill.rect.w,height:viewPill.rect.h}}/>}
     {[['list','Liste'],['week','Woche']].map(([value,label])=>
      <button key={value} type="button" data-pill="" aria-pressed={view===value} onClick={()=>changeView(value)} className={cn('relative inline-flex min-h-11 items-center justify-center rounded-[0.55rem] px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:min-h-9',view===value?'text-foreground':'text-muted-foreground hover:text-foreground')}>{label}</button>)}
    </div>
    <div className="flex min-w-0 items-center gap-2">
     <Label htmlFor="event-filter" className="sr-only">Mannschaft filtern</Label>
     <NativeSelect id="event-filter" className="min-w-0 bg-card sm:min-w-56" value={filter} onChange={e=>setFilter(e.target.value)}>
      <option value="all">Alle Mannschaften</option>
      {visibleTeams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
     </NativeSelect>
    </div>
   </div>
   {view==='week'
    ?(weekCount?<Badge variant="secondary" className="w-fit tabular-nums">{weekCount===1?'1 Termin in dieser Woche':`${weekCount} Termine in dieser Woche`}</Badge>:null)
    :<Badge variant="secondary" className="w-fit tabular-nums">{upcoming.length} anstehend</Badge>}
  </div>

  {view==='week'&&(loading||hasTeams)&&<EventsWeek workspaceId={workspaceId} teamFilter={filter} canManage={canManage} reloadKey={weekReload} selectedId={selectedId} weekStart={weekStart} onWeekChange={setWeekStart} onSelectedEvent={updateWeekEvent} onCountChange={setWeekCount} onOpenEvent={openWeekEvent} onCreate={openCreate} onShowList={()=>changeView('list')}/>}

  {view==='list'&&loading&&<p role="status" className="flex min-h-5 items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Termine werden geladen …</p>}

  {!loading&&canManage&&!teams.length&&<Card className="border-dashed px-6 py-8 text-center">
   <Users className="mx-auto size-8 text-primary"/>
   <p className="mt-3 text-sm font-medium">Noch keine Mannschaft angelegt.</p>
   <p className="mt-1 text-xs text-muted-foreground">Lege im Profil unter „Mannschaften“ eine Mannschaft an. Danach kannst du Termine planen und Spieler einladen.</p>
  </Card>}

  {!loading&&!canManage&&!visibleTeams.length&&<Card className="border-dashed px-6 py-8 text-center">
   <Users className="mx-auto size-8 text-primary"/>
   <p className="mt-3 text-sm font-medium">Du bist noch keiner Mannschaft zugeordnet.</p>
   <p className="mt-1 text-xs text-muted-foreground">Sobald dein Trainer dich zu einer Mannschaft hinzufügt, erscheinen hier die Termine.</p>
  </Card>}

  {view==='list'&&<>
  <div className="space-y-3">
   {upcoming.map(event=><Card key={event.id} className={cn('gap-0 overflow-hidden py-0 transition-colors hover:border-primary/40',event.cancelledAt&&'opacity-70')}>
    <div className="px-4 py-4 sm:px-5">
     <div className="flex items-start gap-4">
      <span className="grid size-[3.35rem] shrink-0 place-items-center rounded-lg bg-sidebar text-white">
       <span className="text-center leading-none"><span className="block font-display text-[1.55rem] font-semibold tabular-nums text-white">{dayFmt.format(new Date(event.startsAt))}</span><span className="mt-0.5 block text-[10px] font-semibold text-brand-lime">{monthFmt.format(new Date(event.startsAt))}</span></span>
      </span>
      <div className="min-w-0 flex-1">
       <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <button type="button" onClick={()=>setSelectedId(event.id)} className="min-w-0 rounded-md text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
         <h3 className="truncate font-display text-[1.4rem] font-semibold leading-tight">{event.title}</h3>
         <p className="mt-0.5 text-xs text-muted-foreground">{weekdayFmt.format(new Date(event.startsAt))} · {timeRange(event)}{event.location?` · ${event.location}`:''}</p>
        </button>
        <span className="shrink-0 pt-1 text-xs tabular-nums text-muted-foreground">{event.summary.accepted} zu · {event.summary.open} offen</span>
       </div>
       <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge variant="outline"><Users className="size-3"/>{event.teamName}</Badge>
        <Badge variant="secondary">{EVENT_KIND_LABELS[event.kind]}{event.seriesId&&<Repeat role="img" aria-label="Serientermin"/>}</Badge>
        {event.cancelledAt&&<Badge variant="destructive">Abgesagt</Badge>}
       </div>
      </div>
     </div>
     <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-border pt-3">
      {event.cancelledAt?<p className="text-xs text-muted-foreground">Dieser Termin wurde abgesagt.</p>:event.myTeamRole==='player'?<ResponseButtons event={event} onRespond={respond}/>:event.myTeamRole==='coach'?<p className="text-xs text-muted-foreground">Du betreust diese Mannschaft und siehst alle Antworten.</p>:<p className="text-xs text-muted-foreground">Nur Teilnehmende der Mannschaft können zu- oder absagen.</p>}
     </div>
    </div>
   </Card>)}

   {!loading&&!upcoming.length&&<Card className="items-center border-dashed border-input bg-card/60 px-6 py-10 text-center">
    <EmptyPitch className="max-w-[11rem]"/>
    <p className="mt-4 text-sm font-medium">Kein anstehender Termin.</p>
    <p className="mt-1 text-xs text-muted-foreground">{canManage?'Lege den nächsten Termin an – die Mannschaft sieht ihn sofort.':'Dein Trainer trägt hier die nächsten Termine ein.'}</p>
   </Card>}
  </div>

  {past.length>0&&<details className="rounded-xl border border-border bg-card px-4 py-3">
   <summary className="cursor-pointer text-sm font-medium">Vergangene Termine ({past.length})</summary>
   <div className="mt-3 space-y-2">
    {past.map(event=><button key={event.id} type="button" onClick={()=>setSelectedId(event.id)} className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/40 px-3 py-2 text-left text-sm transition-colors hover:border-primary/30 hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
     <span className="min-w-0 truncate">{event.title} {event.seriesId&&<Repeat role="img" aria-label="Serientermin" className="inline size-3.5"/>} <span className="text-muted-foreground">· {event.teamName}</span></span>
     <span className="text-xs text-muted-foreground">{dateFmt.format(new Date(event.startsAt))}</span>
    </button>)}
   </div>
  </details>}
  </>}

  {selected&&<EventDetail key={selected.id} workspaceId={workspaceId} event={selected} onChanged={refresh} onEdit={()=>openEdit(selected)} onOpenPlan={id=>{setSelectedId(null);onOpenPlan?.(id)}} onOpenTactic={(kind,id)=>{setSelectedId(null);setPreview({kind,id})}} onOpenSocial={id=>{setSelectedId(null);onOpenSocial?.(id)}} onClose={()=>setSelectedId(null)}/>}
  {preview&&<TacticPreview workspaceId={workspaceId} tactic={preview} onClose={()=>setPreview(null)} onEdit={(kind,id)=>{setPreview(null);onOpenTactic?.(kind,id)}}/>}
  {formOpen&&<EventForm workspaceId={workspaceId} teams={teams} event={editing} plans={plans} boards={tactics.boards} lineups={tactics.lineups} onSaved={async()=>{setFormOpen(false);setEditing(null);await load();setWeekReload(value=>value+1)}} onClose={()=>{setFormOpen(false);setEditing(null)}}/>}
  {importOpen&&<MatchImportDialog workspaceId={workspaceId} teams={teams} events={events} onDone={async()=>{setImportOpen(false);await load();setWeekReload(value=>value+1)}} onClose={()=>setImportOpen(false)}/>}
 </section>;
}
