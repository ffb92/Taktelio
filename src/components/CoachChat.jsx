import {useCallback,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Sparkles,ArrowUp,History,Plus,Trash2,Check,LoaderCircle,CalendarDays,BookOpen,ClipboardList,Info,ArrowRight,RefreshCw,Users,X,ArrowLeftRight} from 'lucide-react';
import {apiFetch,AI_REQUEST_TIMEOUT_MS} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {normalizeRecord} from '../../shared/training-plan.mjs';
import {Textarea} from '@/components/ui/textarea';
import {NativeSelect} from '@/components/ui/native-select';
import {cn} from '@/lib/utils';

// Feste Fortschrittstexte, solange die Antwort läuft. Sie stehen im
// Wartezustand als Mono-Schritte untereinander, der laufende in Limette.
const PROGRESS=['Liest deinen letzten Plan und Schwerpunkt …','Prüft Termin und Zusagen …','Schaut in den Kader …','Wählt Übungen aus der Bibliothek …','Denkt nach …'];
const DATE_FMT=new Intl.DateTimeFormat('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const SHORT_FMT=new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const PLACEHOLDER='Zum Beispiel: Plan für das Training am Dienstag, 60 Minuten, 12 Spieler, Schwerpunkt Passspiel unter Druck.';
const SUBTITLE='Ich kenne Kader, Termine und Pläne deiner Mannschaft. Sag, was ansteht – vorschlagen tue ich, entscheiden tust du.';

// Die vier Starter aus Entwurf D. Ein Klick übernimmt die volle Anfrage ins
// Eingabefeld und sendet nicht.
const STARTERS=[
 {title:'Plan für das Training am Dienstag',description:'60 Minuten, 12 Spieler, Passspiel unter Druck',prompt:'Plan für das Training am Dienstag, 60 Minuten, 12 Spieler, Schwerpunkt Passspiel unter Druck.',icon:ClipboardList},
 {title:'Wer hat für Donnerstag zugesagt?',description:'Zusagen und offene Rückmeldungen',prompt:'Wer hat für Donnerstag zugesagt?',icon:CalendarDays},
 {title:'Übungsideen für Passspiel',description:'Drei Übungen aus der Bibliothek',prompt:'Gib mir drei Übungsideen für Passspiel.',icon:BookOpen},
 {title:'Letzte Einheit leichter machen',description:'Passspiel unter Druck anpassen',prompt:'Mach mir die letzte Einheit leichter.',icon:ArrowLeftRight},
];

// Folgefragen als Pillen unter der letzten Antwort, statisch je Vorschlagsart
// (kein neuer Modellaufruf).
function followUps(proposal){
 const kind=proposal&&typeof proposal==='object'?proposal.kind:null;
 if(kind==='plan')return ['Wer hat für Donnerstag zugesagt?','Plan kürzer machen'];
 if(kind==='planChange')return ['Zeig mir die Einheit','Noch eine Änderung'];
 if(kind==='exerciseSuggestions')return ['Plan mit diesen Übungen anpassen','Übungsideen für Passspiel'];
 return ['Wer hat für Donnerstag zugesagt?','Plan kürzer machen'];
}

// Klassen der dunklen Fläche (Entwurf D): Grund #0b2a1c → #08261a, Karten
// #143b29 bzw. rgba(255,255,255,.05), Limette nur für Aktives.
const MONO='font-mono text-[12px] font-semibold uppercase tracking-[.08em] text-brand-lime';
const MUTED='text-[rgba(239,244,236,.72)]';
const FOCUS_PAGE='outline-none focus-visible:ring-3 focus-visible:ring-brand-lime focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b2a1c]';
const FOCUS_CARD='outline-none focus-visible:ring-3 focus-visible:ring-brand-lime focus-visible:ring-offset-2 focus-visible:ring-offset-[#143b29]';
const BTN_LIME='inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-brand-lime px-4 text-[15px] font-semibold text-[#0b2a1c] transition-colors hover:bg-[#d3f96a] disabled:opacity-60';
const BTN_GHOST='inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-4 text-[15px] font-semibold text-[#eff4ec] transition-colors hover:bg-white/[0.08] disabled:opacity-60';
const BTN_OUTLINE='inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-[rgba(239,244,236,.40)] px-4 text-[15px] font-semibold text-[#eff4ec] transition-colors hover:bg-white/[0.07] disabled:opacity-60';
const BTN_DANGER='inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-[#b42318] px-4 text-[15px] font-semibold text-white transition-colors hover:bg-[#9a1c13] disabled:opacity-60';
const CHIP='inline-flex min-h-11 items-center rounded-full border border-[rgba(239,244,236,.40)] px-3.5 text-sm font-semibold leading-tight text-[#eff4ec] transition-colors hover:border-brand-lime hover:text-brand-lime';

// Unter lg erscheint der Verlauf als Blatt von unten. Saemtliche festen
// Elemente der Startseite (untere Leiste, Konto-Knopf) liegen im Wurzel-
// Stacking-Context; das Blatt und sein Backdrop werden deshalb per Portal an
// document.body gehaengt und liegen so ueber der Leiste.
const SHEET_QUERY='(max-width:1023px)';
function useSheetLayout(){
 const [sheet,setSheet]=useState(()=>{try{return window.matchMedia?.(SHEET_QUERY)?.matches??false}catch{return false}});
 useEffect(()=>{
  let query;
  try{query=window.matchMedia?.(SHEET_QUERY)}catch{return}
  if(!query)return;
  const sync=()=>setSheet(query.matches===true);
  sync();
  if(query.addEventListener){query.addEventListener('change',sync);return()=>query.removeEventListener('change',sync)}
  query.addListener?.(sync);
  return()=>query.removeListener?.(sync);
 },[]);
 return sheet;
}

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
 const footer=open
  ? <>
    <button type="button" className={cn(BTN_LIME,FOCUS_CARD)} disabled={busy} onClick={onApply}>Übernehmen</button>
    <button type="button" className={cn(BTN_GHOST,FOCUS_CARD)} disabled={busy} onClick={onDiscard}>Verwerfen</button>
   </>
  : <p className="flex items-center gap-1.5 text-sm font-semibold text-[#eff4ec]"><Check className="size-4 text-brand-lime" aria-hidden="true"/>{status==='applied'?'Übernommen':'Verworfen'}</p>;

 if(proposal.kind==='plan'){
  const record=proposal.record||{};
  const plan=record.plan||{};
  const blocks=Array.isArray(plan.blocks)?plan.blocks:[];
  const minutes=planMinutes(plan);
  return <article aria-label="Vorschlag: Neuer Trainingsplan" className="mt-3 overflow-hidden rounded-[14px] border border-white/[0.10] bg-[#143b29]">
   <div className="border-b border-white/[0.10] px-4 pb-3 pt-3.5">
    <p className="flex items-center gap-2 font-mono text-[12px] font-semibold uppercase tracking-[.06em] text-brand-lime"><ClipboardList className="size-4" aria-hidden="true"/>Neuer Trainingsplan</p>
    <h3 className="mt-1.5 font-display text-[1.55rem] font-semibold leading-[1.06] tracking-[0.008em] text-[#eff4ec]">{plan.title||'Trainingsplan'}</h3>
    {plan.summary&&<p className={cn('mt-1.5 text-[13px] leading-relaxed',MUTED)}>{plan.summary}</p>}
    <p className={cn('mt-1 text-[13px] leading-relaxed',MUTED)}>{blocks.length} Blöcke · {minutes} Minuten</p>
   </div>
   {blocks.length>0&&<ol className="px-4">
    {blocks.slice(0,8).map((block,index)=><li key={index} className="grid grid-cols-[30px_minmax(0,1fr)_auto] items-start gap-2.5 border-b border-white/[0.10] py-2.5 last:border-b-0">
     <span className="grid size-[30px] place-items-center rounded-lg bg-white/[0.07] font-display text-[1.05rem] font-semibold text-brand-lime" aria-hidden="true">{index+1}</span>
     <div className="min-w-0">
      <p className="text-[15px] font-semibold leading-snug text-[#eff4ec]">{block.title||'Block'}</p>
      <p className={cn('mt-0.5 text-[13px] leading-snug',MUTED)}>{block.phase}</p>
     </div>
     <span className="whitespace-nowrap text-[13px] font-semibold tabular-nums leading-relaxed text-[#eff4ec]">{block.minutes} min</span>
    </li>)}
   </ol>}
   <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.10] px-4 py-3">
    {footer}
    {open&&<p className={cn('basis-full text-[13px] leading-relaxed',MUTED)}>„Übernehmen“ speichert den Plan als neue Einheit.</p>}
   </div>
  </article>;
 }

 if(proposal.kind==='planChange'){
  const changes=Array.isArray(proposal.changes)?proposal.changes:[];
  const title=proposal.record?.plan?.title||'deinem Plan';
  return <article aria-label="Vorschlag: Planänderung" className="mt-3 overflow-hidden rounded-[14px] border border-white/[0.10] bg-[#143b29]">
   <div className="border-b border-white/[0.10] px-4 pb-3 pt-3.5">
    <p className="flex items-center gap-2 font-mono text-[12px] font-semibold uppercase tracking-[.06em] text-brand-lime"><RefreshCw className="size-4" aria-hidden="true"/>Planänderung</p>
    <h3 className="mt-1.5 font-display text-[1.55rem] font-semibold leading-[1.06] tracking-[0.008em] text-[#eff4ec]">Änderung an „{title}“</h3>
    <p className={cn('mt-1.5 text-[13px] leading-relaxed',MUTED)}>{changes.length} {changes.length===1?'Änderung':'Änderungen'}</p>
   </div>
   <ul className="px-4">
    {changes.map((change,index)=><li key={index} className="border-b border-white/[0.10] py-2.5 text-sm leading-relaxed text-[#eff4ec] last:border-b-0">
     <span className="font-semibold">Block {(Number(change.blockIndex)||0)+1} · {change.field}:</span>{' '}
     <span className={cn('line-through',MUTED)}>{change.from}</span>{' '}
     <span aria-hidden="true">→</span>{' '}
     <span className="font-semibold text-brand-lime">{change.to}</span>
    </li>)}
   </ul>
   <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.10] px-4 py-3">
    {footer}
    {open&&<p className={cn('basis-full text-[13px] leading-relaxed',MUTED)}>„Übernehmen“ schreibt die Änderung in die bestehende Einheit.</p>}
   </div>
  </article>;
 }

 if(proposal.kind==='exerciseSuggestions'){
  const ids=Array.isArray(proposal.exerciseIds)?proposal.exerciseIds:[];
  const entries=ids.map(id=>{
   const found=(Array.isArray(catalog)?catalog:[]).find(exercise=>exercise?.id===id);
   return found||{id,title:id};
  });
  return <article aria-label="Vorschlag: Übungsvorschlag" className="mt-3 overflow-hidden rounded-[14px] border border-white/[0.10] bg-[#143b29]">
   <div className="border-b border-white/[0.10] px-4 pb-3 pt-3.5">
    <p className="flex items-center gap-2 font-mono text-[12px] font-semibold uppercase tracking-[.06em] text-brand-lime"><BookOpen className="size-4" aria-hidden="true"/>Übungsvorschlag</p>
    <h3 className="mt-1.5 font-display text-[1.55rem] font-semibold leading-[1.06] tracking-[0.008em] text-[#eff4ec]">Übungsideen</h3>
    {proposal.note&&<p className={cn('mt-1.5 text-[13px] leading-relaxed',MUTED)}>{proposal.note}</p>}
   </div>
   <ul className="px-4">
    {entries.map(entry=><li key={entry.id} className="flex flex-col gap-1 border-b border-white/[0.10] py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
     <div className="min-w-0">
      <h4 className="font-display text-[1.3rem] font-semibold leading-[1.08] text-[#eff4ec]">{entry.title||entry.id}</h4>
      <p className={cn('mt-1 text-[13px] leading-snug',MUTED)}>{[entry.duration?`${entry.duration} Min.`:null,entry.topic].filter(Boolean).join(' · ')}</p>
     </div>
     <button type="button" className={cn('inline-flex min-h-11 w-fit max-w-full shrink-0 items-center gap-1.5 text-sm font-semibold text-brand-lime underline underline-offset-4 transition-colors hover:text-[#d3f96a]',FOCUS_CARD)} onClick={()=>onOpenLibrary?.({exerciseId:entry.id})}>In der Bibliothek öffnen<ArrowRight className="size-4" aria-hidden="true"/></button>
    </li>)}
   </ul>
   <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.10] px-4 py-3">
    {footer}
    {open&&<p className={cn('basis-full text-[13px] leading-relaxed',MUTED)}>Speichert keine Übung: „Übernehmen“ merkt den Vorschlag nur als übernommen.</p>}
   </div>
  </article>;
 }

 return null;
}

export default function CoachChat({workspaceId,userName,teamId,teams,onTeamChange,catalog,onOpenPlan,onOpenLibrary,onExplainPlan}){
 const teamOptions=(Array.isArray(teams)?teams:[]).filter(team=>team&&typeof team.id==='string'&&team.id);
 const [localTeamId,setLocalTeamId]=useState(()=>teamId||'');
 const activeTeamId=teamId?teamId:localTeamId;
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
 const [dismissed,setDismissed]=useState({});
 const [applying,setApplying]=useState({});
 const [confirmDelete,setConfirmDelete]=useState(null);
 const [deleting,setDeleting]=useState('');
 const alive=useRef(true);
 const textareaRef=useRef(null);
 const historyButtonRef=useRef(null);
 const sheetRef=useRef(null);
 const historyWasOpen=useRef(false);
 const mobile=useSheetLayout();

 // Fokus beim Oeffnen ins Blatt, beim Schliessen zurueck auf den Ausloeser.
 useEffect(()=>{
  if(!mobile)return;
  if(historyOpen){
   historyWasOpen.current=true;
   sheetRef.current?.focus();
  }else if(historyWasOpen.current){
   historyWasOpen.current=false;
   historyButtonRef.current?.focus();
  }
 },[historyOpen,mobile]);

 // Escape schliesst das Blatt.
 useEffect(()=>{
  if(!mobile||!historyOpen)return;
  function onKey(event){
   if(event.key==='Escape'){event.preventDefault();setHistoryOpen(false)}
  }
  document.addEventListener('keydown',onKey);
  return()=>document.removeEventListener('keydown',onKey);
 },[mobile,historyOpen]);

 const changeTeam=useCallback(id=>{
  if(onTeamChange)onTeamChange(id);
  else setLocalTeamId(id);
 },[onTeamChange]);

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

 // Beim Einhängen Verlauf laden; Fehler bleiben still, der Chat ist auch ohne
 // gespeicherte Unterhaltungen benutzbar.
 useEffect(()=>{
  alive.current=true;
  loadConversations();
  return()=>{alive.current=false};
 },[workspaceId,loadConversations]);

 // Ohne eigene Mannschaftswahl (Aufruf ohne onTeamChange) übernimmt der Chat
 // die erste übergebene Mannschaft, sobald die Liste da ist.
 useEffect(()=>{
  if(activeTeamId||onTeamChange)return;
  const first=teamOptions[0]?.id;
  if(first)setLocalTeamId(first);
 },[activeTeamId,onTeamChange,teamOptions]);

 // Feste Hinweise gehören zur gewählten Mannschaft.
 useEffect(()=>{
  let active=true;
  const query=activeTeamId?'?teamId='+encodeURIComponent(activeTeamId):'';
  apiFetch('/api/coach/suggestions'+query,{workspaceId})
   .then(d=>{if(alive.current&&active)setHints(Array.isArray(d.hints)?d.hints:[])})
   .catch(()=>{});
  return()=>{active=false};
 },[workspaceId,activeTeamId]);

 // Fortschrittstexte im Wechsel, solange eine Antwort läuft.
 useEffect(()=>{
  if(!busy){setProgress(0);return}
  const timer=setInterval(()=>setProgress(value=>(value+1)%PROGRESS.length),1400);
  return()=>clearInterval(timer);
 },[busy]);

 // `fromComposer` unterscheidet das Senden aus dem Eingabefeld von einem
 // Klick auf Starter-Chips: ein Chip lässt einen abweichenden getippten
 // Entwurf stehen und ueberschreibt ihn auch im Fehlerfall nicht.
 async function sendText(raw,{fromComposer=false}={}){
  const text=(raw??'').trim();
  if(!text||busy)return;
  setError('');
  const pendingMessage={role:'user',content:text,pending:true};
  setMessages(old=>[...old,pendingMessage]);
  // Eingabe nur leeren, wenn sie leer ist oder dem gesendeten Text entspricht.
  setInput(current=>current.trim()===text?'':current);
  setBusy(true);
  const requestId=crypto.randomUUID();
  try{
   const d=await apiFetch('/api/coach/chat',{
    workspaceId,
    body:{teamId:activeTeamId||undefined,conversationId:conversationId||undefined,message:text,requestId},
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
   // Nur das Senden aus dem Composer stellt den Text im Feld wieder her.
   if(fromComposer)setInput(text);
   setError(e?.message||'Der Co-Trainer antwortet gerade nicht. Bitte erneut versuchen.');
  }finally{
   if(alive.current)setBusy(false);
  }
 }

 function send(event){
  event?.preventDefault();
  sendText(input,{fromComposer:true});
 }

 function onKeyDown(event){
  if(event.key==='Enter'&&!event.shiftKey){
   event.preventDefault();
   if(!busy&&input.trim())sendText(input,{fromComposer:true});
  }
 }

 function pickStarter(starter){
  setInput(starter.prompt);
  textareaRef.current?.focus();
 }

 function newConversation(){
  setConversationId(null);
  setMessages([]);
  setInput('');
  setError('');
  setConfirmDelete(null);
  setHistoryOpen(false);
 }

 async function openConversation(conversation){
  setConversationId(conversation.id);
  setError('');
  setConfirmDelete(null);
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

 // Löschen erst nach Rückfrage in der Zeile; kein window.confirm.
 async function deleteConversation(conversation){
  if(deleting)return;
  setDeleting(conversation.id);
  try{
   await apiFetch('/api/coach/conversations?id='+encodeURIComponent(conversation.id),{workspaceId,method:'DELETE'});
   if(!alive.current)return;
   setConversations(old=>old.filter(entry=>entry.id!==conversation.id));
   setConfirmDelete(null);
   if(conversation.id===conversationId){setConversationId(null);setMessages([])}
   notify.success('Unterhaltung gelöscht.');
  }catch(e){
   if(alive.current)notify.error(e?.message||'Die Unterhaltung konnte nicht gelöscht werden.');
  }finally{
   if(alive.current)setDeleting('');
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

 const empty=messages.length===0&&!busy;
 const visibleHints=hints.filter((hint,index)=>!dismissed[hint?.id||`hint-${index}`]);
 const showHints=visibleHints.length>0;
 let lastAssistantIndex=-1;
 messages.forEach((message,index)=>{if(message.role==='assistant')lastAssistantIndex=index;});
 const teamName=teamOptions.find(team=>team.id===activeTeamId)?.name||'';

 const errorBlock=error
  ? <p role="alert" className="mt-4 flex w-full items-start gap-2.5 rounded-[14px] border border-[#b42318] bg-[rgba(180,35,24,.15)] px-3.5 py-3 text-left text-sm leading-relaxed text-[#ffb4ab]"><Info className="mt-0.5 size-4 shrink-0" aria-hidden="true"/>{error}</p>
  : null;

 // Der Mannschafts-Chip im Composer: bei mehreren Mannschaften eine Auswahl,
 // bei einer nur Anzeige, ohne Mannschaften gar nichts.
 const teamChip=teamOptions.length>1
  ? <div className="relative">
    <Users className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-brand-lime" aria-hidden="true"/>
    <NativeSelect aria-label="Mannschaft wählen" value={activeTeamId} disabled={busy} onChange={event=>changeTeam(event.target.value)}
     className="min-h-11 w-auto rounded-full border-[rgba(239,244,236,.40)] bg-white/[0.06] py-1 pl-9 pr-9 text-sm font-semibold text-[#eff4ec] outline-none hover:border-[rgba(239,244,236,.6)] hover:bg-white/[0.06] focus-visible:border-brand-lime focus-visible:ring-3! focus-visible:ring-brand-lime! focus-visible:ring-offset-2! focus-visible:ring-offset-[#143b29]! md:text-sm">
     {teamOptions.map(team=><option key={team.id} value={team.id} className="bg-[#143b29] text-[#eff4ec]">{team.name||team.id}</option>)}
    </NativeSelect>
   </div>
  : teamOptions.length===1
   ? <span className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[rgba(239,244,236,.40)] bg-white/[0.06] px-3 text-sm font-semibold text-[#eff4ec]"><Users className="size-4 text-brand-lime" aria-hidden="true"/>{teamOptions[0].name||teamOptions[0].id}</span>
   : null;

 function composer(inConversation){
  return <form onSubmit={send} className={cn('w-full rounded-[22px] border border-[rgba(198,242,78,.55)] bg-[#143b29] px-4 py-3.5 text-left shadow-[0_18px_44px_-30px_rgba(0,0,0,.75)] focus-within:border-brand-lime focus-within:ring-3 focus-within:ring-[rgba(198,242,78,.35)]',inConversation?'mt-0':'mx-auto mt-[26px] max-w-[46rem]')}>
   <label htmlFor="coach-message" className="sr-only">Nachricht an den Co-Trainer</label>
   <Textarea id="coach-message" ref={textareaRef} rows={inConversation?1:2} aria-label="Nachricht an den Co-Trainer" value={input} disabled={busy} maxLength={4000}
    placeholder={inConversation?'Folgefrage stellen, zum Beispiel: Kürze Block 3 auf 20 Minuten':PLACEHOLDER}
    onChange={event=>setInput(event.target.value)} onKeyDown={onKeyDown}
    className={cn('block w-full resize-none border-0 bg-transparent px-1.5 text-[17px] leading-relaxed text-[#eff4ec] shadow-none outline-none placeholder:text-[rgba(239,244,236,.72)] focus-visible:ring-3! focus-visible:ring-brand-lime! focus-visible:ring-offset-2! focus-visible:ring-offset-[#143b29]! disabled:opacity-100 md:text-[17px]',inConversation?'min-h-[56px] py-1':'min-h-[84px] py-1.5')}/>
   <div className="mt-2 flex items-center gap-2.5 pl-0.5">
    {teamChip}
    {!inConversation&&<p className={cn('hidden font-mono text-[12px] leading-tight sm:block',MUTED)}>Antwort meist in 20 bis 30 Sekunden</p>}
    <button type="submit" aria-label="Senden" disabled={busy||!input.trim()} className={cn('ml-auto grid size-12 shrink-0 place-items-center rounded-full bg-brand-lime text-[#0b2a1c] transition-colors hover:bg-[#d3f96a] focus-visible:ring-3 focus-visible:ring-brand-lime focus-visible:ring-offset-2 focus-visible:ring-offset-[#143b29] disabled:opacity-65',FOCUS_CARD)}>
     {busy?<LoaderCircle className="size-5 animate-spin" aria-hidden="true"/>:<ArrowUp className="size-5" aria-hidden="true"/>}
    </button>
   </div>
  </form>;
 }

 // Hinweis-Karten: Mono-Kategorie, Titel, Meta, Aktion und Verwerfen (blendet
 // nur in dieser Sitzung aus, ohne Server).
 const hintCards=visibleHints.map((hint,index)=>{
  const key=hint?.id||`hint-${index}`;
  const dismiss=<button type="button" aria-label="Hinweis verwerfen" title="Hinweis verwerfen" onClick={()=>setDismissed(old=>({...old,[key]:true}))} className={cn('grid size-11 min-h-11 place-items-center rounded-[10px] text-[rgba(239,244,236,.72)] transition-colors hover:bg-white/[0.08] hover:text-[#eff4ec]',FOCUS_PAGE)}><X className="size-[18px]" aria-hidden="true"/></button>;
  if(hint?.kind==='eventWithoutPlan'){
   const date=dateText(hint.startsAt,DATE_FMT);
   return <div key={key} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 rounded-[14px] border border-white/[0.10] bg-white/[0.05] py-3 pl-4 pr-3.5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
    <span className="grid size-9 place-items-center rounded-[10px] bg-[rgba(198,242,78,.13)] text-brand-lime" aria-hidden="true"><CalendarDays className="size-[18px]"/></span>
    <div className="min-w-0">
     <p className="font-mono text-[11px] font-semibold uppercase leading-[1.4] tracking-[.08em] text-brand-lime">TERMIN</p>
     <h4 className="mt-0.5 text-[15px] font-semibold leading-[1.3] text-[#eff4ec]">{hint.title||'Nächster Termin'}</h4>
     <p className={cn('mt-0.5 text-[13.5px] leading-[1.45]',MUTED)}>{[date,'Nächster Termin ohne Trainingsplan'].filter(Boolean).join(' · ')}</p>
    </div>
    <div className="col-span-2 flex items-center gap-1.5 sm:col-span-1">
     <button type="button" className={cn(BTN_OUTLINE,'px-3 text-sm',FOCUS_PAGE)} onClick={()=>onExplainPlan?.()}>Plan erstellen</button>
     {dismiss}
    </div>
   </div>;
  }
  if(hint?.kind==='exerciseIdeas'){
   const ideas=Array.isArray(hint.exercises)?hint.exercises.map(entry=>entry?.title).filter(Boolean):[];
   return <div key={key} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 rounded-[14px] border border-white/[0.10] bg-white/[0.05] py-3 pl-4 pr-3.5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
    <span className="grid size-9 place-items-center rounded-[10px] bg-[rgba(198,242,78,.13)] text-brand-lime" aria-hidden="true"><BookOpen className="size-[18px]"/></span>
    <div className="min-w-0">
     <p className="font-mono text-[11px] font-semibold uppercase leading-[1.4] tracking-[.08em] text-brand-lime">SCHWERPUNKT</p>
     <h4 className="mt-0.5 text-[15px] font-semibold leading-[1.3] text-[#eff4ec]">Letzter Schwerpunkt: {hint.topic||'Trainingsschwerpunkt'}</h4>
     <p className={cn('mt-0.5 text-[13.5px] leading-[1.45]',MUTED)}>{ideas.length?ideas.join(' · '):'Passende Übungsideen aus der Bibliothek.'}</p>
    </div>
    <div className="col-span-2 flex items-center gap-1.5 sm:col-span-1">
     <button type="button" className={cn(BTN_OUTLINE,'px-3 text-sm',FOCUS_PAGE)} onClick={()=>onOpenLibrary?.({query:hint.topic||''})}>Übungsideen ansehen</button>
     {dismiss}
    </div>
   </div>;
  }
  return null;
 });

 // Inhalt des Verlaufs: mobil im Blatt (Dialog im Portal), auf grossen
 // Schirmen in der Seitenspalte. Der Schliessen-Knopf gehoert nur zum Blatt.
 const historyPanel=<>
  <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/25 lg:hidden" aria-hidden="true"/>
  <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2.5 pt-2 lg:px-0">
   <p className={cn(MONO,'basis-full text-left')}>START / VERLAUF</p>
   <h2 className="mt-0.5 font-display text-[1.45rem] font-semibold leading-[1.1] text-[#eff4ec]">Unterhaltungen</h2>
   <div className="flex items-center gap-1.5">
    <button type="button" className={cn(BTN_OUTLINE,'px-3 text-sm',FOCUS_CARD)} onClick={newConversation}><Plus className="size-4" aria-hidden="true"/>Neue Unterhaltung</button>
    {mobile&&<button type="button" aria-label="Verlauf schließen" onClick={()=>setHistoryOpen(false)} className={cn('grid size-11 min-h-11 place-items-center rounded-full border border-[rgba(239,244,236,.40)] text-[#eff4ec] transition-colors hover:bg-white/[0.08]',FOCUS_PAGE)}><X className="size-[18px]" aria-hidden="true"/></button>}
   </div>
  </div>
  {loading&&<p role="status" className={cn('flex items-center gap-2 border-t border-white/[0.10] px-4 py-3 text-sm lg:px-0',MUTED)}><LoaderCircle className="size-4 animate-spin" aria-hidden="true"/>Unterhaltungen werden geladen …</p>}
  {!loading&&conversations.length===0&&<p className={cn('border-t border-white/[0.10] px-4 py-3 text-sm leading-relaxed lg:px-0',MUTED)}>Noch keine Unterhaltung gespeichert.</p>}
  {!loading&&conversations.length>0&&<ul className="list-none p-0">
   {conversations.map(conversation=>{
    const title=conversation.title||'Neue Unterhaltung';
    if(confirmDelete===conversation.id){
     return <li key={conversation.id} className="border-t border-white/[0.10] px-4 py-3 lg:px-0">
      <p className="text-sm font-semibold leading-[1.35] text-[#eff4ec]">Unterhaltung „{title}“ löschen?<span className={cn('mt-0.5 block text-[13px] font-normal leading-snug',MUTED)}>Die Unterhaltung und alle Vorschläge darin werden dauerhaft entfernt.</span></p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
       <button type="button" className={cn(BTN_DANGER,'px-3 text-sm',FOCUS_CARD)} disabled={deleting===conversation.id} onClick={()=>deleteConversation(conversation)}>Löschen</button>
       <button type="button" className={cn(BTN_GHOST,'px-3 text-sm',FOCUS_CARD)} onClick={()=>setConfirmDelete(null)}>Abbrechen</button>
      </div>
     </li>;
    }
    const current=conversation.id===conversationId;
    const meta=dateText(conversation.updatedAt||conversation.createdAt);
    return <li key={conversation.id} className={cn('grid grid-cols-[minmax(0,1fr)_44px] items-center border-t border-white/[0.10]',current&&'-ml-2 rounded-[10px] border-t-transparent bg-[#143b29] pl-2 pr-1')}>
     <button type="button" aria-current={current?true:undefined} onClick={()=>openConversation(conversation)} className={cn('flex min-h-11 flex-col gap-0.5 rounded-lg px-1 py-2.5 text-left',FOCUS_CARD)}>
      <span className={cn('text-[15px] font-semibold leading-[1.3]',current?'text-brand-lime':'text-[#eff4ec]')}>{title}</span>
      {meta&&<span className={cn('text-[13px] leading-[1.3]',MUTED)}>{meta}</span>}
     </button>
     <button type="button" aria-label={`Unterhaltung „${title}“ löschen`} title="Unterhaltung löschen" onClick={()=>setConfirmDelete(conversation.id)} className={cn('grid size-11 min-h-11 place-items-center rounded-[10px] text-[rgba(239,244,236,.72)] transition-colors hover:bg-white/[0.08] hover:text-[#ffb4ab]',FOCUS_CARD)}><Trash2 className="size-[18px]" aria-hidden="true"/></button>
    </li>;
   })}
  </ul>}
 </>;
 const sidebarOpen=historyOpen&&!mobile;

 return <>
  <section className="w-full">
  <div className={cn('mx-auto grid w-full gap-8',sidebarOpen?'max-w-[80rem] lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start':'max-w-[46rem]')}>
   <div className="min-w-0 w-full">
    <div className="flex items-center justify-end">
     <button ref={historyButtonRef} type="button" aria-label={historyOpen?'Verlauf schließen':'Verlauf öffnen'} aria-expanded={historyOpen} title="Verlauf" onClick={()=>setHistoryOpen(open=>!open)}
      className={cn('grid size-11 min-h-11 place-items-center rounded-full border border-[rgba(239,244,236,.40)] text-[#eff4ec] transition-colors hover:bg-white/[0.07]',FOCUS_PAGE)}>
      <History className="size-[18px]" aria-hidden="true"/>
     </button>
    </div>

    {empty&&<>
     <div className="flex flex-col items-center pt-2 text-center lg:min-h-[452px] lg:justify-center">
      <p className={MONO}>START / CO-TRAINER</p>
      <h2 className="mt-2.5 font-display text-[2.6rem] font-semibold leading-[1.02] tracking-[0.008em] text-[#eff4ec] sm:text-[3.2rem]">Guten Tag, {userName||'Trainer'}</h2>
      <p className={cn('mt-3 max-w-[52ch] text-[17px] leading-[1.55]',MUTED)}>{SUBTITLE}</p>
      {composer(false)}
      {errorBlock}
      <div role="group" aria-label="So kann ich starten" className="mt-[26px] flex w-full flex-col gap-2.5 text-left">
       <p className={MONO}>VORSCHLÄGE</p>
       {STARTERS.map(starter=>{
        const Icon=starter.icon;
        return <button key={starter.title} type="button" onClick={()=>pickStarter(starter)}
         className={cn('grid min-h-11 w-full grid-cols-[36px_minmax(0,1fr)_18px] items-center gap-3 rounded-[14px] border border-[rgba(239,244,236,.40)] bg-white/[0.05] px-4 py-3 text-left text-[#eff4ec] transition-colors hover:bg-[#143b29]',FOCUS_PAGE)}>
         <span className="grid size-9 place-items-center rounded-[10px] bg-[rgba(198,242,78,.14)] text-brand-lime" aria-hidden="true"><Icon className="size-[18px]"/></span>
         <span className="min-w-0">
          <span className="block text-[15.5px] font-semibold leading-[1.3] text-[#eff4ec]">{starter.title}</span>
          <span className={cn('mt-0.5 block text-[13px] leading-[1.35]',MUTED)}>{starter.title==='Wer hat für Donnerstag zugesagt?'&&teamName?`${starter.description} der ${teamName}`:starter.description}</span>
         </span>
         <ArrowRight className={cn('size-[18px]',MUTED)} aria-hidden="true"/>
        </button>;
       })}
      </div>
     </div>
     {showHints&&<section className="mt-10 grid gap-2.5" aria-labelledby="coach-hints-title">
      <p className={MONO}>HINWEISE</p>
      <h3 id="coach-hints-title" className="mt-0.5 text-left font-display text-[1.4rem] font-semibold leading-[1.1] tracking-[0.008em] text-[#eff4ec]">Hinweise aus dem Verein</h3>
      {hintCards}
     </section>}
    </>}

    {!empty&&<>
     <div className="mx-auto w-full max-w-[46rem]">
      <ol aria-label="Verlauf" className="mt-[10px] flex flex-col gap-[22px]">
       {messages.map((message,index)=>message.role==='user'
        ? <li key={message.id||`user-${index}`} className="flex justify-end">
          <p className="max-w-[min(100%,34rem)] rounded-[14px_14px_4px_14px] bg-brand-lime px-3.5 py-2.5 text-[15.5px] font-semibold leading-[1.45] text-[#0b2a1c]">{message.content}</p>
         </li>
        : <li key={message.id||`bot-${index}`} className="min-w-0">
          <p className={cn('flex items-center gap-2 font-mono text-[12px] font-semibold uppercase tracking-[.04em]',MUTED)}><span className="grid size-6 place-items-center rounded-lg bg-[rgba(198,242,78,.14)] text-brand-lime" aria-hidden="true"><Sparkles className="size-3.5"/></span>Co-Trainer</p>
          <p className="mt-2 max-w-[62ch] whitespace-pre-wrap text-base leading-[1.55] text-[#eff4ec]">{message.content}</p>
          {message.proposal&&<ProposalCard proposal={message.proposal} status={message.proposalStatus} onApply={()=>decide(index,'apply')} onDiscard={()=>decide(index,'discard')} busy={Boolean(applying[message.id])} catalog={catalog} onOpenLibrary={onOpenLibrary}/>}
          {index===lastAssistantIndex&&!busy&&<div role="group" aria-label="Folgefragen" className="mt-3.5 flex flex-wrap gap-2">
           {followUps(message.proposal).map(text=><button key={text} type="button" onClick={()=>sendText(text)} className={cn(CHIP,FOCUS_PAGE)}>{text}</button>)}
          </div>}
         </li>)}
       {busy&&<li>
        <div role="status" aria-live="polite" className="max-w-[40rem] rounded-[14px] border border-white/[0.10] bg-white/[0.05] p-4">
         <div className="flex items-center gap-3 border-b border-white/[0.10] pb-3">
          <span className="grid size-6 place-items-center rounded-lg bg-[rgba(198,242,78,.14)] text-brand-lime" aria-hidden="true"><Sparkles className="size-3.5"/></span>
          <div className="min-w-0">
           <p className="text-sm font-semibold leading-tight text-[#eff4ec]">Co-Trainer arbeitet</p>
           <p className={cn('text-[13px] leading-tight',MUTED)}>Meist 20 bis 30 Sekunden</p>
          </div>
          <LoaderCircle className="ml-auto size-5 animate-spin text-brand-lime" aria-hidden="true"/>
         </div>
         <ol className="py-2">
          {PROGRESS.map((step,stepIndex)=><li key={step} className="grid grid-cols-[24px_minmax(0,1fr)] items-start gap-2.5 py-1.5">
           <span className={cn('grid size-6 place-items-center rounded-full border',stepIndex<progress?'border-brand-lime bg-brand-lime text-[#0b2a1c]':stepIndex===progress?'border-brand-lime text-brand-lime':'border-white/25 text-[rgba(239,244,236,.72)]')} aria-hidden="true">
            {stepIndex<progress?<Check className="size-3.5"/>:stepIndex===progress?<LoaderCircle className="size-3.5 animate-spin"/>:null}
           </span>
           <p className={cn('font-mono text-[12.5px] font-semibold uppercase leading-relaxed tracking-[.03em]',stepIndex<=progress?'text-brand-lime':MUTED)}>{step}</p>
          </li>)}
         </ol>
         <p className={cn('mt-2 flex items-start gap-2.5 border-t border-white/[0.10] pt-3 text-[13.5px] leading-relaxed',MUTED)}><Info className="mt-0.5 size-4 shrink-0 text-brand-lime" aria-hidden="true"/>Nach spätestens 60 Sekunden bekommst du eine Antwort mit dem, was bis dahin vorliegt.</p>
        </div>
       </li>}
      </ol>
      {errorBlock}
     </div>
     <div className="sticky bottom-0 z-10 -mx-4 mt-7 border-t border-white/[0.10] bg-[#08261a] px-4 pb-[calc(4.5rem+env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 lg:pb-4">
      <div className="mx-auto w-full max-w-[46rem]">{composer(true)}</div>
     </div>
    </>}
   </div>

   {sidebarOpen&&<aside aria-label="Deine Unterhaltungen" className="min-w-0 self-start overflow-hidden rounded-2xl border border-white/[0.10] bg-white/[0.05] px-3.5 pb-3 pt-1">
    {historyPanel}
   </aside>}
  </div>
  </section>
  {historyOpen&&mobile&&createPortal(<>
   <div aria-hidden="true" data-sheet-backdrop="" className="fixed inset-0 z-40 bg-black/50" onClick={()=>setHistoryOpen(false)}/>
   <aside ref={sheetRef} role="dialog" aria-modal="true" aria-label="Deine Unterhaltungen" tabIndex={-1} className="fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-y-auto rounded-t-[22px] border-t border-white/[0.10] bg-[#0b2a1c] pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[0_-14px_30px_-22px_rgba(0,0,0,.75)] outline-none">
    {historyPanel}
   </aside>
  </>,document.body)}
 </>;
}
