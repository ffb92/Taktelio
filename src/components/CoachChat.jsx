import {useCallback,useEffect,useRef,useState} from 'react';
import {Sparkles,Pencil,ArrowUp,History,Plus,Trash2,Check,LoaderCircle,CalendarDays,BookOpen,ClipboardList,Info,ArrowRight,RefreshCw} from 'lucide-react';
import {apiFetch,AI_REQUEST_TIMEOUT_MS} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {normalizeRecord} from '../../shared/training-plan.mjs';
import {Button} from '@/components/ui/button';
import {Textarea} from '@/components/ui/textarea';
import {NativeSelect} from '@/components/ui/native-select';
import {cn} from '@/lib/utils';

// Feste Fortschrittstexte, solange die Antwort läuft. Die Anzeige wechselt
// im Takt, damit während der 20 bis 30 Sekunden nicht nur ein Spinner steht.
const PROGRESS=['Liest deinen letzten Plan und Schwerpunkt …','Prüft Termin und Zusagen …','Schaut in den Kader …','Wählt Übungen aus der Bibliothek …','Denkt nach …'];
const DATE_FMT=new Intl.DateTimeFormat('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const SHORT_FMT=new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});

function dateText(value,fmt=SHORT_FMT){
 if(!value)return '';
 const date=new Date(value);
 return Number.isNaN(date.getTime())?'':fmt.format(date);
}

function planMinutes(plan){
 const blocks=Array.isArray(plan?.blocks)?plan.blocks:[];
 return blocks.reduce((sum,block)=>sum+(Number.isFinite(block?.minutes)?block.minutes:0),0);
}

// Eine Vorschlagskarte im Gespräch: Kopf mit Art und Titel, Hauptteil je
// Vorschlagsform, Fußzeile mit „Übernehmen“/„Verwerfen“ oder Statusvermerk.
function ProposalCard({proposal,status,onApply,onDiscard,busy,catalog,onOpenLibrary}){
 const open=!status||status==='open';
 if(!proposal||typeof proposal!=='object')return null;

 if(proposal.kind==='plan'){
  const record=proposal.record||{};
  const plan=record.plan||{};
  const blocks=Array.isArray(plan.blocks)?plan.blocks:[];
  const minutes=planMinutes(plan);
  return <article aria-label="Vorschlag: Neuer Trainingsplan" className="mt-3 overflow-hidden rounded-[0.875rem] border border-border bg-card">
   <div className="border-b border-border px-4 pb-3 pt-3.5">
    <p className="flex items-center gap-2 text-[13px] font-semibold text-primary"><ClipboardList className="size-4" aria-hidden="true"/>Neuer Trainingsplan</p>
    <h3 className="mt-1.5 font-display text-[1.55rem] font-semibold leading-[1.06] tracking-[0.008em]">{plan.title||'Trainingsplan'}</h3>
    {plan.summary&&<p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{plan.summary}</p>}
    <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{blocks.length} Blöcke · {minutes} Minuten</p>
   </div>
   {blocks.length>0&&<ol className="px-4">
    {blocks.slice(0,8).map((block,index)=><li key={index} className="grid grid-cols-[30px_minmax(0,1fr)_auto] items-start gap-2.5 border-b border-border py-2.5 last:border-b-0">
     <span className="grid size-[30px] place-items-center rounded-lg bg-secondary font-display text-[1.05rem] font-semibold text-primary" aria-hidden="true">{index+1}</span>
     <div className="min-w-0">
      <p className="text-[15px] font-semibold leading-snug">{block.title||'Block'}</p>
      <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{block.phase}</p>
     </div>
     <span className="text-[13px] font-semibold tabular-nums leading-relaxed">{block.minutes} min</span>
    </li>)}
   </ol>}
   <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
    {open
     ? <>
       <Button type="button" className="min-h-11" disabled={busy} onClick={onApply}>Übernehmen</Button>
       <Button type="button" variant="ghost" className="min-h-11" disabled={busy} onClick={onDiscard}>Verwerfen</Button>
       <p className="basis-full text-[13px] leading-relaxed text-muted-foreground">„Übernehmen“ speichert den Plan als neue Einheit.</p>
      </>
     : <p className="flex items-center gap-1.5 text-sm font-semibold"><Check className="size-4 text-primary" aria-hidden="true"/>{status==='applied'?'Übernommen':'Verworfen'}</p>}
   </div>
  </article>;
 }

 if(proposal.kind==='planChange'){
  const changes=Array.isArray(proposal.changes)?proposal.changes:[];
  const title=proposal.record?.plan?.title||'deinem Plan';
  return <article aria-label="Vorschlag: Planänderung" className="mt-3 overflow-hidden rounded-[0.875rem] border border-border bg-card">
   <div className="border-b border-border px-4 pb-3 pt-3.5">
    <p className="flex items-center gap-2 text-[13px] font-semibold text-primary"><RefreshCw className="size-4" aria-hidden="true"/>Planänderung</p>
    <h3 className="mt-1.5 font-display text-[1.55rem] font-semibold leading-[1.06] tracking-[0.008em]">Änderung an „{title}“</h3>
    <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{changes.length} {changes.length===1?'Änderung':'Änderungen'}</p>
   </div>
   <ul className="px-4">
    {changes.map((change,index)=><li key={index} className="border-b border-border py-2.5 text-sm leading-relaxed last:border-b-0">
     <span className="font-semibold">Block {(Number(change.blockIndex)||0)+1} · {change.field}:</span>{' '}
     <span className="text-muted-foreground line-through">{change.from}</span>{' '}
     <span aria-hidden="true">→</span>{' '}
     <span className="font-semibold">{change.to}</span>
    </li>)}
   </ul>
   <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
    {open
     ? <>
       <Button type="button" className="min-h-11" disabled={busy} onClick={onApply}>Übernehmen</Button>
       <Button type="button" variant="ghost" className="min-h-11" disabled={busy} onClick={onDiscard}>Verwerfen</Button>
       <p className="basis-full text-[13px] leading-relaxed text-muted-foreground">„Übernehmen“ schreibt die Änderung in die bestehende Einheit.</p>
      </>
     : <p className="flex items-center gap-1.5 text-sm font-semibold"><Check className="size-4 text-primary" aria-hidden="true"/>{status==='applied'?'Übernommen':'Verworfen'}</p>}
   </div>
  </article>;
 }

 if(proposal.kind==='exerciseSuggestions'){
  const ids=Array.isArray(proposal.exerciseIds)?proposal.exerciseIds:[];
  const entries=ids.map(id=>{
   const found=(Array.isArray(catalog)?catalog:[]).find(exercise=>exercise?.id===id);
   return found||{id,title:id};
  });
  return <article aria-label="Vorschlag: Übungsvorschlag" className="mt-3 overflow-hidden rounded-[0.875rem] border border-border bg-card">
   <div className="border-b border-border px-4 pb-3 pt-3.5">
    <p className="flex items-center gap-2 text-[13px] font-semibold text-primary"><BookOpen className="size-4" aria-hidden="true"/>Übungsvorschlag</p>
    <h3 className="mt-1.5 font-display text-[1.55rem] font-semibold leading-[1.06] tracking-[0.008em]">Übungsideen</h3>
    {proposal.note&&<p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{proposal.note}</p>}
   </div>
   <ul className="px-4">
    {entries.map(entry=><li key={entry.id} className="flex flex-col gap-1 border-b border-border py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
     <div className="min-w-0">
      <h4 className="font-display text-[1.3rem] font-semibold leading-[1.08]">{entry.title||entry.id}</h4>
      <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{[entry.duration?`${entry.duration} Min.`:null,entry.topic].filter(Boolean).join(' · ')}</p>
     </div>
     <Button type="button" variant="ghost" className="min-h-11 w-fit max-w-full shrink-0 px-0 text-primary underline underline-offset-4 hover:bg-transparent hover:text-primary" onClick={()=>onOpenLibrary?.({exerciseId:entry.id})}>In der Bibliothek öffnen<ArrowRight className="size-4" aria-hidden="true"/></Button>
    </li>)}
   </ul>
   <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
    {open
     ? <>
       <Button type="button" className="min-h-11" disabled={busy} onClick={onApply}>Übernehmen</Button>
       <Button type="button" variant="ghost" className="min-h-11" disabled={busy} onClick={onDiscard}>Verwerfen</Button>
       <p className="basis-full text-[13px] leading-relaxed text-muted-foreground">Speichert keine Übung: „Übernehmen“ merkt den Vorschlag nur als übernommen.</p>
      </>
     : <p className="flex items-center gap-1.5 text-sm font-semibold"><Check className="size-4 text-primary" aria-hidden="true"/>{status==='applied'?'Übernommen':'Verworfen'}</p>}
   </div>
  </article>;
 }

 return null;
}

export default function CoachChat({workspaceId,teamId,teams,catalog,onOpenPlan,onOpenLibrary,onExplainPlan,onManual}){
 const teamOptions=Array.isArray(teams)?teams.filter(team=>team&&typeof team.id==='string'&&team.id):[];
 const [coachTeamId,setCoachTeamId]=useState(()=>teamId||teamOptions[0]?.id||'');
 const [conversations,setConversations]=useState([]);
 const [conversationId,setConversationId]=useState(null);
 const [messages,setMessages]=useState([]);
 const [input,setInput]=useState('');
 const [busy,setBusy]=useState(false);
 const [progress,setProgress]=useState(0);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(false);
 const [historyOpen,setHistoryOpen]=useState(false);
 const [hints,setHints]=useState([]);
 const [applying,setApplying]=useState({});
 const alive=useRef(true);

 const loadConversations=useCallback(async()=>{
  setLoading(true);
  try{
   const d=await apiFetch('/api/coach/conversations',{workspaceId});
   if(alive.current)setConversations(Array.isArray(d.conversations)?d.conversations:[]);
  }catch{
   // Ein fehlender Verlauf darf den Chat nicht blockieren.
  }finally{
   if(alive.current)setLoading(false);
  }
 },[workspaceId]);

 // Beim Einhängen Verlauf und feste Hinweise laden; Fehler bleiben still,
 // der Chat ist auch ohne beide Listen benutzbar.
 useEffect(()=>{
  alive.current=true;
  loadConversations();
  return()=>{alive.current=false};
 },[workspaceId,loadConversations]);

 // Die Mannschaftsliste kann erst nach dem ersten Rendern eintreffen; dann
 // übernimmt der Chat die übergebene Mannschaft oder die erste nutzbare.
 useEffect(()=>{
  if(coachTeamId)return;
  const initial=teamId||(Array.isArray(teams)?teams.find(team=>team&&typeof team.id==='string'&&team.id)?.id:'')||'';
  if(initial)setCoachTeamId(initial);
 },[coachTeamId,teamId,teams]);

 // Feste Hinweise gehören zur gewählten Mannschaft.
 useEffect(()=>{
  let active=true;
  const query=coachTeamId?'?teamId='+encodeURIComponent(coachTeamId):'';
  apiFetch('/api/coach/suggestions'+query,{workspaceId})
   .then(d=>{if(alive.current&&active)setHints(Array.isArray(d.hints)?d.hints:[])})
   .catch(()=>{});
  return()=>{active=false};
 },[workspaceId,coachTeamId]);

 // Fortschrittstexte im Wechsel, solange eine Antwort läuft.
 useEffect(()=>{
  if(!busy){setProgress(0);return}
  const timer=setInterval(()=>setProgress(value=>(value+1)%PROGRESS.length),1400);
  return()=>clearInterval(timer);
 },[busy]);

 async function send(event){
  event?.preventDefault();
  const text=input.trim();
  if(!text||busy)return;
  setError('');
  const pendingMessage={role:'user',content:text,pending:true};
  setMessages(old=>[...old,pendingMessage]);
  setInput('');
  setBusy(true);
  const requestId=crypto.randomUUID();
  try{
   const d=await apiFetch('/api/coach/chat',{
    workspaceId,
    body:{teamId:coachTeamId||undefined,conversationId:conversationId||undefined,message:text,requestId},
    timeoutMs:AI_REQUEST_TIMEOUT_MS,
   });
   if(!alive.current)return;
   setConversationId(d.conversationId||conversationId||null);
   setMessages(old=>[
    ...old.map(message=>message===pendingMessage?{...message,pending:false}:message),
    {id:d.messageId,role:'assistant',content:d.reply||'',proposal:d.proposal??null,proposalStatus:'open'},
   ]);
   loadConversations();
  }catch(e){
   if(!alive.current)return;
   setMessages(old=>old.filter(message=>message!==pendingMessage));
   setInput(text);
   setError(e?.message||'Der Co-Trainer antwortet gerade nicht. Bitte erneut versuchen.');
  }finally{
   if(alive.current)setBusy(false);
  }
 }

 function onKeyDown(event){
  if(event.key==='Enter'&&!event.shiftKey){
   event.preventDefault();
   if(!busy&&input.trim())send();
  }
 }

 function newConversation(){
  setConversationId(null);
  setMessages([]);
  setInput('');
  setError('');
  setHistoryOpen(false);
 }

 async function openConversation(conversation){
  setConversationId(conversation.id);
  setError('');
  setHistoryOpen(false);
  setLoading(true);
  try{
   const d=await apiFetch('/api/coach/messages?conversationId='+encodeURIComponent(conversation.id),{workspaceId});
   if(!alive.current)return;
   setMessages((Array.isArray(d.messages)?d.messages:[]).map(message=>({
    id:message.id,role:message.role,content:message.content||'',proposal:message.proposal??null,
    proposalStatus:message.proposalStatus||(message.proposal?'open':undefined),
   })));
  }catch(e){
   if(alive.current)setError(e?.message||'Der Verlauf konnte nicht geladen werden.');
  }finally{
   if(alive.current)setLoading(false);
  }
 }

 async function deleteConversation(conversation){
  if(!confirm(`Unterhaltung „${conversation.title||'Neue Unterhaltung'}“ löschen?`))return;
  try{
   await apiFetch('/api/coach/conversations?id='+encodeURIComponent(conversation.id),{workspaceId,method:'DELETE'});
   if(!alive.current)return;
   setConversations(old=>old.filter(entry=>entry.id!==conversation.id));
   if(conversation.id===conversationId){setConversationId(null);setMessages([])}
   notify.success('Unterhaltung gelöscht.');
  }catch(e){
   if(alive.current)notify.error(e?.message||'Die Unterhaltung konnte nicht gelöscht werden.');
  }
 }

 async function decide(index,action){
  const message=messages[index];
  if(!message?.id||!message.proposal)return;
  const key=message.id;
  if(applying[key])return;
  setApplying(old=>({...old,[key]:action}));
  try{
   const d=await apiFetch('/api/coach/apply',{workspaceId,body:{messageId:message.id,action}});
   if(!alive.current)return;
   setMessages(old=>old.map((entry,entryIndex)=>{
    const same=entry.id?entry.id===message.id:entryIndex===index;
    return same?{...entry,proposalStatus:action==='apply'?'applied':'discarded'}:entry;
   }));
   if(action==='discard'){notify.info('Vorschlag verworfen.');return}
   if(d?.record){
    const plan=normalizeRecord(d.record.payload);
    if(plan){onOpenPlan?.({...plan,id:d.record.id,teamId:d.record.teamId||null});return}
   }
   notify.success('Vorschlag übernommen.');
  }catch(e){
   if(alive.current)notify.error(e?.message||'Der Vorschlag konnte nicht gespeichert werden.');
  }finally{
   if(alive.current)setApplying(old=>{const next={...old};delete next[key];return next});
  }
 }

 const showHints=hints.length>0;

 return <section className="w-full">
  <div className={cn('grid gap-6',historyOpen&&'lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start')}>
   <div className={cn('min-w-0 w-full',!historyOpen&&'mx-auto max-w-[46rem]')}>
    <div className="flex items-start justify-between gap-3">
     <div className="min-w-0">
      <h2 className="font-display text-[1.8rem] font-semibold leading-[1.02] tracking-[0.008em] sm:text-[2rem]">Was steht an?</h2>
      <p className="mt-2.5 max-w-[50ch] text-base leading-relaxed">Ich kenne Kader, Termine und Pläne deiner Mannschaft. Sag einfach, was du brauchst – vorschlagen tue ich, entscheiden tust du.</p>
     </div>
     <Button type="button" variant="outline" size="icon" className="min-h-11 size-11 shrink-0" aria-label={historyOpen?'Verlauf schließen':'Verlauf öffnen'} title="Verlauf" aria-expanded={historyOpen} onClick={()=>setHistoryOpen(open=>!open)}><History className="size-[18px]" aria-hidden="true"/></Button>
    </div>

    {teamOptions.length>1&&<div className="mt-4">
     <label htmlFor="coach-team" className="sr-only">Mannschaft wählen</label>
     <NativeSelect id="coach-team" aria-label="Mannschaft wählen" className="min-h-11" value={coachTeamId} disabled={busy} onChange={e=>setCoachTeamId(e.target.value)}>
      {teamOptions.map(team=><option key={team.id} value={team.id}>{team.name||team.id}</option>)}
     </NativeSelect>
    </div>}

    <form onSubmit={send} className="mt-[18px] rounded-2xl border border-border bg-card px-3 pb-3 pt-2.5 shadow-[0_1px_0_rgba(15,59,38,0.03)] focus-within:border-primary focus-within:ring-[3px] focus-within:ring-ring/10">
     <label htmlFor="coach-message" className="sr-only">Nachricht an den Co-Trainer</label>
     <Textarea id="coach-message" rows={2} aria-label="Nachricht an den Co-Trainer" value={input} disabled={busy} maxLength={4000}
      placeholder="Zum Beispiel: Plan für Donnerstag, 60 Minuten, 12 Spieler, Schwerpunkt Passspiel unter Druck"
      onChange={e=>setInput(e.target.value)} onKeyDown={onKeyDown}
      className="min-h-11 resize-none border-0 bg-transparent px-1.5 py-1.5 text-base shadow-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-100"/>
     <div className="mt-1.5 flex items-center justify-between gap-2.5 pl-1.5">
      <p className="text-[13px] leading-snug text-muted-foreground">Antwort meist in 20 bis 30 Sekunden</p>
      <Button type="submit" className="min-h-11" aria-label="Senden" disabled={busy||!input.trim()}>
       {busy?<LoaderCircle className="animate-spin" aria-hidden="true"/>:<ArrowUp aria-hidden="true"/>}Senden
      </Button>
     </div>
    </form>

    <div role="group" aria-label="Bisherige Wege" className="mt-2 flex flex-wrap items-center gap-1.5">
     <span className="mr-1 text-[13px] text-muted-foreground">Bisherige Wege</span>
     <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={()=>onExplainPlan?.()}><Sparkles className="size-4" aria-hidden="true"/>Genauer planen</Button>
     <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={()=>onManual?.()}><Pencil className="size-4" aria-hidden="true"/>Manuell</Button>
    </div>

    {error&&<p role="alert" className="mt-4 flex items-start gap-2.5 rounded-lg border border-destructive/25 bg-destructive/5 px-3.5 py-3 text-sm leading-relaxed text-foreground"><Info className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true"/>{error}</p>}

    {(messages.length>0||busy)&&<ol className="mt-6 flex flex-col gap-[22px]" aria-label="Verlauf">
     {messages.map((message,index)=>message.role==='user'
      ? <li key={message.id||`user-${index}`} className="flex justify-end">
        <p className="max-w-[min(100%,34rem)] rounded-[14px_14px_4px_14px] bg-secondary px-3.5 py-2.5 text-[15.5px] leading-relaxed">{message.content}</p>
       </li>
      : <li key={message.id||`bot-${index}`} className="min-w-0">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-muted-foreground"><span className="grid size-6 place-items-center rounded-lg bg-primary text-brand-lime" aria-hidden="true"><Sparkles className="size-3.5"/></span>Co-Trainer</p>
        <p className="mt-2 max-w-[62ch] whitespace-pre-wrap text-base leading-relaxed">{message.content}</p>
        {message.proposal&&<ProposalCard proposal={message.proposal} status={message.proposalStatus} onApply={()=>decide(index,'apply')} onDiscard={()=>decide(index,'discard')} busy={Boolean(applying[message.id])} catalog={catalog} onOpenLibrary={onOpenLibrary}/>}
       </li>)}
     {busy&&<li>
      <div role="status" aria-live="polite" className="max-w-[40rem] rounded-[0.875rem] border border-border bg-card p-4">
       <div className="flex items-center gap-3 border-b border-border pb-3">
        <span className="grid size-6 place-items-center rounded-lg bg-primary text-brand-lime" aria-hidden="true"><Sparkles className="size-3.5"/></span>
        <div className="min-w-0">
         <p className="text-sm font-semibold leading-tight">Co-Trainer arbeitet</p>
         <p className="text-[13px] leading-tight text-muted-foreground">Meist 20 bis 30 Sekunden</p>
        </div>
        <LoaderCircle className="ml-auto size-5 animate-spin text-primary" aria-hidden="true"/>
       </div>
       <p className="pt-3 text-[15px] leading-relaxed">{PROGRESS[progress]}</p>
       <p className="mt-2 flex items-start gap-2 text-[13px] leading-relaxed text-muted-foreground"><Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true"/>Nach spätestens 60 Sekunden bekommst du eine Antwort mit dem, was bis dahin vorliegt.</p>
      </div>
     </li>}
    </ol>}

    {showHints&&<section className="mt-8" aria-labelledby="coach-hints-title">
     <h3 id="coach-hints-title" className="font-display text-[1.4rem] font-semibold leading-[1.1] tracking-[0.008em]">Hinweise aus dem Verein</h3>
     <div className="mt-1">
      {hints.map((hint,index)=>{
       if(hint?.kind==='eventWithoutPlan'){
        const date=dateText(hint.startsAt,DATE_FMT);
        return <div key={hint.id||`event-${index}`} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 border-t border-border py-3.5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
         <span className="grid size-9 place-items-center rounded-[10px] bg-secondary text-primary" aria-hidden="true"><CalendarDays className="size-[18px]"/></span>
         <div className="min-w-0">
          <h4 className="text-[15.5px] font-semibold leading-snug">{hint.title||'Nächster Termin'}</h4>
          <p className="mt-1 text-[13.5px] leading-snug text-muted-foreground">{[date,'Nächster Termin ohne Trainingsplan'].filter(Boolean).join(' · ')}</p>
         </div>
         <Button type="button" variant="outline" className="col-span-2 min-h-11 justify-self-start sm:col-span-1 sm:justify-self-end" onClick={()=>onExplainPlan?.()}>Plan erstellen</Button>
        </div>;
       }
       if(hint?.kind==='exerciseIdeas'){
        const ideas=Array.isArray(hint.exercises)?hint.exercises.map(entry=>entry?.title).filter(Boolean):[];
        return <div key={hint.id||`ideas-${index}`} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 border-t border-border py-3.5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
         <span className="grid size-9 place-items-center rounded-[10px] bg-secondary text-primary" aria-hidden="true"><BookOpen className="size-[18px]"/></span>
         <div className="min-w-0">
          <h4 className="text-[15.5px] font-semibold leading-snug">Letzter Schwerpunkt: {hint.topic||'Trainingsschwerpunkt'}</h4>
          <p className="mt-1 text-[13.5px] leading-snug text-muted-foreground">{ideas.length?ideas.join(' · '):'Passende Übungsideen aus der Bibliothek.'}</p>
         </div>
         <Button type="button" variant="outline" className="col-span-2 min-h-11 justify-self-start sm:col-span-1 sm:justify-self-end" onClick={()=>onOpenLibrary?.({query:hint.topic||''})}>Übungsideen ansehen</Button>
        </div>;
       }
       return null;
      })}
     </div>
    </section>}
   </div>

   {historyOpen&&<aside aria-label="Deine Unterhaltungen" className="min-w-0 self-start rounded-[0.875rem] border border-border bg-card px-3 pb-2.5 pt-1.5">
    <div className="flex items-center justify-between gap-2 py-2">
     <h3 className="font-display text-[1.45rem] font-semibold leading-[1.1]">Unterhaltungen</h3>
     <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={newConversation}><Plus className="size-4" aria-hidden="true"/>Neue Unterhaltung</Button>
    </div>
    {loading&&<p role="status" className="flex items-center gap-2 border-t border-border py-3 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" aria-hidden="true"/>Unterhaltungen werden geladen …</p>}
    {!loading&&conversations.length===0&&<p className="border-t border-border py-3 text-sm leading-relaxed text-muted-foreground">Noch keine Unterhaltung gespeichert.</p>}
    {conversations.length>0&&<ul className="list-none">
     {conversations.map(conversation=>{
      const current=conversation.id===conversationId;
      const meta=dateText(conversation.updatedAt||conversation.createdAt);
      return <li key={conversation.id} className={cn('grid grid-cols-[minmax(0,1fr)_44px] items-center border-t border-border',current&&'-ml-2 rounded-[10px] bg-muted pl-2 pr-1')}>
       <button type="button" aria-current={current?true:undefined} onClick={()=>openConversation(conversation)} className="flex min-h-11 flex-col gap-0.5 rounded-lg px-1 py-2 text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <span className={cn('text-[15px] font-semibold leading-snug',current&&'text-primary')}>{conversation.title||'Neue Unterhaltung'}</span>
        {meta&&<span className="text-[13px] leading-snug text-muted-foreground">{meta}</span>}
       </button>
       <button type="button" aria-label="Unterhaltung löschen" title="Unterhaltung löschen" onClick={()=>deleteConversation(conversation)} className="grid size-11 min-h-11 place-items-center rounded-[10px] text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><Trash2 className="size-[18px]" aria-hidden="true"/></button>
      </li>;
     })}
    </ul>}
   </aside>}
  </div>
 </section>;
}
