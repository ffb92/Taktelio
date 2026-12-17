import {normalizeRecord,validCriteria} from '../../shared/training-plan.mjs';
import {ageRule,blockRuleIssues,netPlayTarget} from '../../shared/age-rules.mjs';
import {blankPlan,duplicateBlock,missingBlockFields,planProblems,rebalanceGroups,rebalanceMinutes,removeBlock} from '../../shared/plan-edit.mjs';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Sparkles,SlidersHorizontal,LibraryBig,ClipboardList,LoaderCircle,Save,Printer,Undo2,WandSparkles,CircleAlert,CheckCircle2,Info,Pencil,ArrowLeft,Plus,ArrowRight,ShieldCheck} from 'lucide-react';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {loadTrainingSession,saveTrainingSession} from '../lib/training-session.js';
import Plan from './Plan.jsx';
import Library from './Library.jsx';
import SavedPlans from './SavedPlans.jsx';
import DiagramEditor from './DiagramEditor.jsx';
import SectionHeader from './SectionHeader.jsx';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Textarea} from '@/components/ui/textarea';
import {NativeSelect} from '@/components/ui/native-select';
import {Dialog,DialogContent,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {cn} from '@/lib/utils';

const initial={age:'U11',players:12,minutes:75,goal:'Passspiel und Freilaufen',material:'8 Bälle, 12 Hütchen, Leibchen, 2 Minitore',space:'Halber Platz',notes:''};
const TABS=[['ai','Planen',Sparkles],['library','Übungen',LibraryBig],['saved','Einheiten',ClipboardList]];

const WARNING_LABELS={net_play_time:'Unter dem Richtwert für die Nettospielzeit.',game_block:'Kein Spielform-Block mit echter Spielzeit.'};
const BLOCK_WARNINGS={ball:'Ballgröße passt nicht zur Altersgruppe',field:'Feldgröße passt nicht zur Altersgruppe',heading:'Kopfballtraining ist hier nicht vorgesehen',game_format:'Spielform ist zu groß für die Altersgruppe',intensity:'Intensität fehlt',recovery:'Belastung und Erholung fehlen',net_play:'Spielzeit passt nicht zur Blockdauer'};
function warningLabel(code){
 if(WARNING_LABELS[code])return WARNING_LABELS[code];
 const match=/^block_(\d+):(.+)$/.exec(code);
 return match&&BLOCK_WARNINGS[match[2]]?`Block ${match[1]}: ${BLOCK_WARNINGS[match[2]]}`:'';
}

function AgeRuleHint({age,minutes}){
 const rule=ageRule(age);
 if(!rule)return null;
 const target=netPlayTarget(age,minutes);
 return <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{rule.level}: {rule.gameFormat} · Ballgröße {rule.ballSize} · {rule.heading?`Kopfball ${rule.heading}`:'kein Kopfballtraining'}{target>0?` · mind. ${target} Min. Nettospielzeit`:''}.</p>;
}

export default function Training({workspaceId,userId,openPlanId,onPlanOpened,onBusy}){
 // Beim Neuladen werden Entwurf und laufende Anfrage für dieses Konto und diesen
 // Verein wiederhergestellt; ein anderes Konto sieht sie nie.
 const [restored]=useState(()=>{
  const session=loadTrainingSession(userId,workspaceId);
  if(!session)return null;
  // Ein beschädigter Entwurf wird verworfen, die laufende Anfrage bleibt nutzbar.
  return {...session,draft:session.draft?normalizeRecord(session.draft):null};
 });
 const [view,setView]=useState('ai'),[criteria,setCriteria]=useState(restored?.draft?.criteria||initial),[mode,setMode]=useState(restored?.draft?.mode||'hybrid'),[record,setRecord]=useState(restored?.draft||null),[previous,setPrevious]=useState(null),[change,setChange]=useState(''),[busy,setBusy]=useState(false),[saving,setSaving]=useState(false),[message,setMessage]=useState(()=>restored?.pending?'Eine Generierung wurde unterbrochen. „KI-Training erstellen“ setzt dieselbe Anfrage fort, ohne eine zweite zu starten.':restored?.draft?'Dein letzter Entwurf wurde wiederhergestellt.':'');
 const [status,setStatus]=useState({ready:false,message:'Modellzugang wird geprüft …'}),[catalog,setCatalog]=useState([]),[catalogMessage,setCatalogMessage]=useState('');
 // Mannschaftsfreigabe und Blockbearbeitung.
 const [teams,setTeams]=useState([]),[teamId,setTeamId]=useState('');
 const [editing,setEditing]=useState(null);
 // Startauswahl: erst KI oder selbst erstellen, dann das Formular.
 const [startMode,setStartMode]=useState(()=>(restored?.draft||restored?.pending)?'ai':null);
 const [formOpen,setFormOpen]=useState(true);
 const [online,setOnline]=useState(()=>navigator.onLine!==false);
 const pending=useRef(restored?.pending||null),flight=useRef(false),alive=useRef(true),form=useRef(null);
 const offlineMessage='Keine Verbindung. Dein bisheriger Entwurf und gespeicherte Einheiten bleiben nutzbar. Speichern und neue Generierungen brauchen eine Verbindung.';
 const refreshStatus=useCallback(async()=>{try{const d=await apiFetch('/api/status',{workspaceId});if(alive.current)setStatus(d)}catch(e){if(alive.current)setStatus({ready:false,message:navigator.onLine===false?offlineMessage:e.message})}},[workspaceId]);
 const reloadCatalog=useCallback(async()=>{try{const d=await apiFetch('/api/exercises',{workspaceId});if(alive.current){setCatalog(d.exercises);setCatalogMessage('')}}catch(e){if(alive.current)setCatalogMessage(navigator.onLine===false?offlineMessage:e.message)}},[workspaceId]);
 useEffect(()=>{alive.current=true;refreshStatus();reloadCatalog();return()=>{alive.current=false}},[refreshStatus,reloadCatalog]);
 // Mannschaften, für die die Einheit freigegeben werden kann: eigene als Coach,
 // für Administratoren alle des Vereins.
 useEffect(()=>{
  const controller=new AbortController();
  apiFetch('/api/teams',{workspaceId,signal:controller.signal}).then(d=>{
   const usable=(d.teams||[]).filter(team=>team.myRole==='coach'||['owner','admin'].includes(d.role));
   setTeams(usable);
   setTeamId(current=>current||(usable.length===1?usable[0].id:''));
  }).catch(()=>{});
  return()=>controller.abort();
 },[workspaceId]);
 useEffect(()=>{const up=()=>setOnline(true),down=()=>setOnline(false);window.addEventListener('online',up);window.addEventListener('offline',down);return()=>{window.removeEventListener('online',up);window.removeEventListener('offline',down)}},[]);
 // Der letzte Entwurf wird bei jeder Änderung gesichert, damit ein Neuladen ihn nicht verliert.
 useEffect(()=>{saveTrainingSession(userId,workspaceId,{draft:record,pending:pending.current})},[userId,workspaceId,record]);
 const field=(name,value)=>setCriteria(old=>({...old,[name]:value}));
 const load=input=>{const r=normalizeRecord(input);if(!r){notify.error('Diese Einheit ist unvollständig und kann nicht geöffnet werden.');return}setPrevious(record);setRecord(r);setCriteria(r.criteria);setMode(r.mode||'hybrid');setTeamId(r.teamId||'');setStartMode(current=>current||'ai');setView('ai');setMessage('')};
 const snapshot=()=>record?record.plan.blocks.map(block=>structuredClone(block)):null;
 const openEditor=index=>{if(!record)return;setEditing({index,snapshot:snapshot()})};
 const closeEditor=()=>setEditing(null);
 const revertEditor=()=>{if(editing?.snapshot)setRecord(old=>old?{...old,plan:{...old.plan,blocks:editing.snapshot}}:old);setEditing(null)};
 const updateBlock=(index,patch)=>setRecord(old=>{if(!old)return old;return {...old,plan:{...old.plan,blocks:old.plan.blocks.map((block,i)=>i===index?{...block,...patch}:block)}}});
 const changeMinutes=(index,value)=>setRecord(old=>{if(!old)return old;return {...old,plan:{...old.plan,blocks:rebalanceMinutes(old.plan.blocks,index,value)}}});
 const changeGroup=(index,groupIndex,value)=>setRecord(old=>{if(!old)return old;const blocks=old.plan.blocks.map((block,i)=>i===index?{...block,groups:rebalanceGroups(block.groups,groupIndex,value,old.criteria.players)}:block);return {...old,plan:{...old.plan,blocks}}});
 const moveBlock=(index,direction)=>setRecord(old=>{if(!old)return old;const target=index+direction;if(target<0||target>=old.plan.blocks.length)return old;const blocks=[...old.plan.blocks];[blocks[index],blocks[target]]=[blocks[target],blocks[index]];return {...old,plan:{...old.plan,blocks}}});
 const duplicateBlockAt=(index)=>setRecord(old=>{if(!old||old.plan.blocks.length>=12)return old;return {...old,plan:{...old.plan,blocks:duplicateBlock(old.plan.blocks,index)}}});
 const dropBlock=(index)=>setRecord(old=>{if(!old||old.plan.blocks.length<=2)return old;return {...old,plan:{...old.plan,blocks:removeBlock(old.plan.blocks,index)}}});
 const editList=(index,key,listIndex,value)=>setRecord(old=>{if(!old)return old;const blocks=old.plan.blocks.map((block,i)=>i===index?{...block,[key]:block[key].map((entry,n)=>n===listIndex?value:entry)}:block);return {...old,plan:{...old.plan,blocks}}});
 const addList=(index,key)=>{const max=key==='steps'?8:5;const block=record?.plan.blocks[index];if(!block||block[key].length>=max)return;updateBlock(index,{[key]:[...block[key],'']})};
 const dropList=(index,key,listIndex)=>{const block=record?.plan.blocks[index];if(!block||block[key].length<=1)return;updateBlock(index,{[key]:block[key].filter((_,n)=>n!==listIndex)})};
 function newPlan(){setRecord(null);setPrevious(null);setMessage('');setStartMode(null);setFormOpen(false);setEditing(null)}
 function startBlank(){
  if(!validCriteria(criteria)||!criteria.goal.trim())return notify.error('Bitte zuerst Altersgruppe, Teilnehmende, Dauer und Schwerpunkt angeben.');
  const next=blankPlan(criteria);
  setPrevious(null);setRecord(next);setMessage('');setView('ai');setStartMode('manual');setFormOpen(false);
  setEditing({index:0,snapshot:next.plan.blocks.map(block=>structuredClone(block))});
 }
 // Öffnen aus einem Termin: Die Einheit wird über die gespeicherte Liste geladen.
 // Die Liste enthält durch die Datenbankregeln nur eigene Einheiten.
 useEffect(()=>{
  if(!openPlanId)return;
  let active=true;
  (async()=>{
   try{
    const d=await apiFetch('/api/storage',{workspaceId});
    const found=(d.records||[]).find(r=>r.id===openPlanId);
    if(!active)return;
    if(found)load({...found.payload,id:found.id,teamId:found.team_id||null,mine:found.mine});
    else notify.error('Diese Einheit ist nicht mehr vorhanden.');
   }catch(e){if(active)notify.error(e.message)}
   finally{if(active)onPlanOpened?.()}
  })();
  return()=>{active=false};
 },[openPlanId,workspaceId]);
 async function generate(adjust=false){
  // Das Formular ist beim Anpassen ausgeblendet; dann gibt es nichts zu prüfen.
  if(flight.current)return;
  if(form.current&&!form.current.reportValidity())return;
  if(adjust&&!change.trim())return setMessage('Beschreibe zuerst die gewünschte Änderung.');
  if(navigator.onLine===false)return setMessage(offlineMessage);
  if(!status.ready&&!pending.current)return setMessage(status.message);
  flight.current=true;setBusy(true);onBusy(true);setMessage(adjust?'Die KI überarbeitet deine Einheit …':'Die KI plant deine Einheit. Das kann bis zu einer Minute dauern …');
  const payload={criteria,mode,change:adjust?change:'',previous:adjust?record.plan:null};
  const fingerprint=JSON.stringify([workspaceId,payload]);
  // Solange derselbe Auftrag aussteht, bleibt seine Kennung erhalten. Nach einem
  // Neuladen wird dieselbe Anfrage fortgesetzt statt einer zweiten gestartet.
  if(!pending.current||pending.current.fingerprint!==fingerprint)pending.current={fingerprint,id:crypto.randomUUID()};
  saveTrainingSession(userId,workspaceId,{draft:record,pending:pending.current});
  try{
   const d=await apiFetch('/api/plan',{workspaceId,body:{...payload,requestId:pending.current.id}});
   pending.current=null;if(!alive.current)return;
   // Eine überarbeitete, bereits gespeicherte Einheit behält ihre Zeile; sonst
   // entstünde beim Speichern eine zweite Kopie derselben Einheit.
   const next={...d,criteria,...(record?.id?{id:record.id}:{})};
   setPrevious(record);setRecord(next);setFormOpen(false);saveTrainingSession(userId,workspaceId,{draft:next,pending:null});setMessage('Entwurf erstellt. Aufbau, Zeiten und Spielerzahlen geprüft; Inhalte bitte fachlich prüfen.');
  }catch(e){
   if(e.code==='already_finished'||e.code==='conflict'||(e.status&&![401,503,409,429].includes(e.status)))pending.current=null;
   saveTrainingSession(userId,workspaceId,{draft:record,pending:pending.current});
   if(alive.current)setMessage(e.status?e.message||'Anfrage fehlgeschlagen. Dein bisheriger Plan bleibt erhalten.':navigator.onLine===false?offlineMessage:'Verbindung unterbrochen. Dein bisheriger Plan bleibt erhalten. „KI-Training erstellen“ setzt dieselbe Anfrage fort.');
  }
  finally{flight.current=false;if(alive.current){setBusy(false);onBusy(false);await refreshStatus()}}
 }
 async function save(){setSaving(true);const updating=!!record.id;try{const d=await apiFetch('/api/storage',{workspaceId,body:{action:'save',id:record.id||null,payload:record,teamId:teamId||null}});if(alive.current){if(d.record?.id)setRecord(old=>old?{...old,id:d.record.id}:old);notify.success(updating?'Einheit aktualisiert.':'Einheit für deinen Verein gespeichert.')}}catch(e){if(alive.current){if(e.status===404&&updating){setRecord(old=>old?{...old,id:null}:old);notify.error('Diese Einheit ist nicht mehr vorhanden. Erneutes Speichern legt eine neue Einheit an.')}else notify.error(e.message)}}finally{if(alive.current)setSaving(false)}}
 async function adopt(block){setSaving(true);try{const age={'U9':9,'U11':11,'U13':13,'U15':15,'U17 / U19':17,'Senioren':18}[record.criteria.age];const payload={title:block.title,topic:record.criteria.goal,phase:block.phase,ageMin:age,ageMax:age,playersMin:Math.min(...block.groups),playersMax:Math.max(...block.groups),duration:block.minutes,fieldSize:block.fieldSize,materials:block.materials,organization:block.organization,steps:block.steps,coaching:block.coaching,easier:block.easier,harder:block.harder,diagram:block.diagram,notes:'Aus einer KI-Einheit übernommen. Fachlich ungeprüft.'};const d=await apiFetch('/api/storage',{workspaceId,body:{action:'adopt',payload}});if(alive.current)notify.success(d.existing?'Dieser Entwurf ist bereits vorhanden.':'Übung im Verein gespeichert.');await reloadCatalog()}catch(e){if(alive.current)notify.error(e.message)}finally{if(alive.current)setSaving(false)}}

 const problems=record?planProblems(record):{structural:[],warnings:[]};
 const missing=record?record.plan.blocks.flatMap((block,i)=>missingBlockFields(block).map(name=>`Block ${i+1}: ${name}`)):[];
 const blockMinutes=record?record.plan.blocks.reduce((sum,block)=>sum+block.minutes,0):0;
 const warningText=[...new Set(problems.warnings.map(warningLabel).filter(Boolean))];
 const canSave=Boolean(record)&&record.mine!==false&&problems.structural.length===0;
 const formVisible=startMode!==null&&formOpen;

 return <section>
  <nav aria-label="Training" className="print-hidden mb-6 grid w-full grid-cols-3 items-center gap-1 rounded-lg border border-border bg-card p-1 sm:inline-flex sm:w-auto">
   {TABS.map(([id,title,Icon])=>{const active=view===id;return <button key={id} type="button" disabled={busy||saving} aria-current={active?'page':undefined} onClick={()=>setView(id)} className={cn('flex min-h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',active?'bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]':'text-muted-foreground hover:bg-secondary/70 hover:text-foreground')}><Icon className={cn('size-4',active?'text-brand-lime':'text-muted-foreground')}/>{title}</button>})}
  </nav>
  {view==='ai'&&<SectionHeader title="Deine nächste Einheit" description="Rahmenbedingungen festlegen, Entwurf prüfen, am Platz nutzen." actions={record?<>
    <Button variant="outline" className="min-h-11" onClick={newPlan}><Plus/>Neue Einheit</Button>
    {!formOpen&&startMode!=='manual'&&<Button variant="ghost" className="min-h-11" onClick={()=>setFormOpen(true)}>Vorgaben ändern</Button>}
   </>:null}/>}

  {view==='library'&&<Library catalog={catalog} message={catalogMessage} workspaceId={workspaceId} onCreated={reloadCatalog} onPlan={e=>{setCriteria(old=>({...old,goal:e.topic,notes:`Bitte die Übung „${e.title}“ (${e.id}) als einen Baustein verwenden, sofern Alter, Gruppengröße und Material passen.`}));setMode('hybrid');setView('ai')}}/>}
  {view==='saved'&&<SavedPlans workspaceId={workspaceId} onOpen={load}/>}

  <div hidden={view!=='ai'} id="ai">
   {!record&&startMode===null
    ? <div className="space-y-5">
      <div>
       <h3 className="font-display text-[1.9rem] font-semibold leading-none">Wie möchtest du planen?</h3>
       <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">Beide Wege führen zum selben Plan. Blöcke lassen sich anschließend in jedem Fall bearbeiten.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
       <button type="button" onClick={()=>{setStartMode('ai');setFormOpen(true)}} className="group relative min-h-[17.5rem] overflow-hidden rounded-xl bg-sidebar p-6 text-left text-white ring-1 ring-inset ring-white/[0.06] transition hover:bg-[#0e3524] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
        <span className="pitch-lines pointer-events-none absolute inset-0 opacity-80" aria-hidden="true"/>
        <svg aria-hidden="true" viewBox="0 0 240 220" className="pointer-events-none absolute -right-10 -bottom-6 h-[13rem] w-[13rem] text-brand-lime/30 opacity-35 sm:-right-6 sm:bottom-0 sm:h-[15rem] sm:w-[15rem] sm:opacity-100" fill="none" stroke="currentColor" strokeWidth="1.4">
         <rect x="12" y="12" width="216" height="196" rx="2" strokeOpacity=".35"/>
         <line x1="120" y1="12" x2="120" y2="208" strokeOpacity=".35"/>
         <circle cx="120" cy="110" r="34" strokeOpacity=".35"/>
         <path d="M55 168 C 92 148, 134 112, 170 70" stroke="#c6f24e" strokeWidth="2" strokeDasharray="6 5"/>
         <path d="M170 70 l-3 14 M170 70 l-13 3" stroke="#c6f24e" strokeWidth="2"/>
         <circle cx="55" cy="168" r="6" fill="#c6f24e" fillOpacity=".9" stroke="none"/>
         <circle cx="170" cy="70" r="6" fill="none" stroke="#ffffff" strokeOpacity=".8" strokeWidth="1.6"/>
         <path d="M110 52 h20 v20 h-20 z" stroke="#ffffff" strokeOpacity=".45"/>
         <path d="M150 152 l8 16 h-16 z" fill="#c6f24e" fillOpacity=".5" stroke="none"/>
        </svg>
        <span className="relative flex h-full flex-col">
         <span className="flex items-start justify-between gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-brand-lime text-ink"><Sparkles className="size-5"/></span>
          <span className="text-xs font-medium text-white/45">Automatisch</span>
         </span>
         <span className="mt-7 block font-display text-[2.2rem] font-semibold leading-none text-white">Mit KI planen</span>
         <span className="mt-2.5 block max-w-[19rem] text-sm leading-relaxed text-white/70">Vorgaben eingeben, einen vollständigen Entwurf erhalten und anschließend anpassen.</span>
         <span className="mt-auto flex items-center justify-between gap-3 border-t border-white/10 pt-4 text-sm font-semibold text-brand-lime">Vorgaben eingeben<ArrowRight className="size-4 transition-transform group-hover:translate-x-1"/></span>
        </span>
       </button>
       <button type="button" onClick={()=>{setStartMode('manual');setFormOpen(true)}} className="group relative flex min-h-[17.5rem] flex-col rounded-xl border border-border bg-card p-6 text-left transition hover:border-primary/40 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <span className="flex items-start justify-between gap-3">
         <span className="grid size-10 place-items-center rounded-lg bg-secondary text-primary"><Pencil className="size-5"/></span>
         <span className="text-xs font-medium text-muted-foreground">Manuell</span>
        </span>
        <span className="mt-7 block font-display text-[2.2rem] font-semibold leading-none">Selbst erstellen</span>
        <span className="mt-2.5 block max-w-[19rem] text-sm leading-relaxed text-muted-foreground">Leere Einheit mit drei Blöcken. Du füllst Übungen, Zeiten und Ablauf selbst.</span>
        <span className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-4 text-sm font-semibold text-primary">Loslegen<ArrowRight className="size-4 transition-transform group-hover:translate-x-1"/></span>
       </button>
      </div>
     </div>
    : <div className={!record?'grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start':formVisible?'grid gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)] xl:items-start':'space-y-4'}>
   {formVisible&&<Card className={cn('print-hidden gap-0 overflow-hidden py-0',record?'xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto':'')}>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-card px-5 py-4">
     {!record&&<Button type="button" variant="ghost" size="sm" className="-ml-2 min-h-9 shrink-0 px-2 text-muted-foreground hover:text-foreground" onClick={()=>{setStartMode(null);setFormOpen(false)}}><ArrowLeft/>Zurück zur Auswahl</Button>}
     <p className="min-w-0 font-display text-[1.65rem] font-semibold leading-none text-foreground">{startMode==='manual'?'Rahmenbedingungen festlegen':'Dein Ziel. Dein Training.'}</p>
    </div>
    <form ref={form} onSubmit={e=>{e.preventDefault();if(startMode==='manual')startBlank();else generate()}}>
     <fieldset disabled={busy||saving} className="@container px-5 py-5">
      {startMode==='manual'?<div className="grid gap-5 md:grid-cols-2">
       <section aria-labelledby="manual-age">
        <p id="manual-age" className="text-sm font-medium text-foreground">Altersgruppe</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
         {['U9','U11','U13','U15','U17 / U19','Senioren'].map(age=><button key={age} type="button" aria-pressed={criteria.age===age} onClick={()=>field('age',age)} className={cn('min-h-11 rounded-lg border px-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',criteria.age===age?'border-primary bg-primary text-primary-foreground':'border-input bg-card text-foreground/80 hover:border-primary/30 hover:bg-secondary')}>{age}</button>)}
        </div>
       </section>

       <div className="grid grid-cols-2 gap-4">
        <section aria-labelledby="manual-players">
         <p id="manual-players" className="text-sm font-medium text-foreground">Teilnehmende</p>
         <div className="mt-2 flex items-center gap-2">
          <Button type="button" variant="outline" className="size-11 shrink-0 p-0" aria-label="Weniger Teilnehmende" onClick={()=>field('players',Math.max(6,criteria.players-1))}>−</Button>
          <span aria-live="polite" className="min-w-0 flex-1 text-center text-xl font-semibold tabular-nums">{criteria.players}</span>
          <Button type="button" variant="outline" className="size-11 shrink-0 p-0" aria-label="Mehr Teilnehmende" onClick={()=>field('players',Math.min(24,criteria.players+1))}>+</Button>
         </div>
        </section>
        <section aria-labelledby="manual-minutes">
         <p id="manual-minutes" className="text-sm font-medium text-foreground">Dauer</p>
         <div className="mt-2 grid grid-cols-3 gap-1.5">
          {[30,45,60,75,90,120].map(minutes=><button key={minutes} type="button" aria-pressed={criteria.minutes===minutes} onClick={()=>field('minutes',minutes)} className={cn('min-h-11 rounded-lg border px-1 text-sm font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',criteria.minutes===minutes?'border-primary bg-primary text-primary-foreground':'border-input bg-card text-foreground/80 hover:border-primary/30 hover:bg-secondary')}>{minutes}</button>)}
         </div>
        </section>
       </div>

       <div>
        <Label htmlFor="manual-goal" className="mb-1.5">Schwerpunkt</Label>
        <Input id="manual-goal" value={criteria.goal} maxLength={200} placeholder="Zum Beispiel Dribbling oder Passspiel" onChange={e=>field('goal',e.target.value)}/>
       </div>

       <details className="rounded-lg border border-border bg-background/50 px-3.5 py-3">
        <summary className="cursor-pointer text-sm font-medium marker:text-muted-foreground">Material und Platz <span className="font-normal text-muted-foreground">(optional)</span></summary>
        <div className="mt-3 space-y-2">
         <Input aria-label="Material" value={criteria.material} maxLength={400} placeholder="Zum Beispiel 8 Bälle, 10 Hütchen" onChange={e=>field('material',e.target.value)}/>
         <Input aria-label="Fläche" value={criteria.space} maxLength={100} placeholder="Zum Beispiel halber Platz" onChange={e=>field('space',e.target.value)}/>
        </div>
       </details>

       <div className="flex flex-col gap-2 sm:flex-row sm:items-center md:col-span-2">
        <Button type="submit" size="lg" className="min-h-12 w-full sm:w-auto sm:min-w-64" disabled={busy||saving||!criteria.goal.trim()}><Pencil/>Einheit anlegen</Button>
       </div>
      </div>:<div className="grid gap-4 @md:grid-cols-2">
       <div>
        <Label htmlFor="ai-age" className="mb-1.5">Altersgruppe</Label>
        <NativeSelect id="ai-age" required value={criteria.age} onChange={e=>field('age',e.target.value)}>
         {['U9','U11','U13','U15','U17 / U19','Senioren'].map(a=><option key={a}>{a}</option>)}
        </NativeSelect>
        <AgeRuleHint age={criteria.age} minutes={criteria.minutes}/>
       </div>
       <div>
        <Label htmlFor="ai-mode" className="mb-1.5">Planungsmodus</Label>
        <NativeSelect id="ai-mode" value={mode} onChange={e=>setMode(e.target.value)}>
         <option value="hybrid">Grundstock + neue Ideen</option>
         <option value="library">Nur auf Basis des Grundstocks</option>
         <option value="new">Neue Übungen entwerfen</option>
        </NativeSelect>
       </div>
       <div>
        <Label htmlFor="ai-players" className="mb-1.5">Teilnehmende</Label><Input id="ai-players" type="number" min={6} max={24} value={criteria.players} onChange={e=>field('players',+e.target.value)} required/>
       </div>
       <div>
        <Label htmlFor="ai-minutes" className="mb-1.5">Minuten</Label><Input id="ai-minutes" type="number" min={30} max={120} value={criteria.minutes} onChange={e=>field('minutes',+e.target.value)} required/>
       </div>
       <div className="@md:col-span-2"><Label htmlFor="ai-goal" className="mb-1.5">Schwerpunkt</Label><Input id="ai-goal" value={criteria.goal} maxLength={200} onChange={e=>field('goal',e.target.value)} required/></div>
       <div><Label htmlFor="ai-material" className="mb-1.5">Verfügbares Material</Label><Input id="ai-material" value={criteria.material} maxLength={400} onChange={e=>field('material',e.target.value)} required/></div>
       <div><Label htmlFor="ai-space" className="mb-1.5">Fläche</Label><Input id="ai-space" value={criteria.space} maxLength={100} onChange={e=>field('space',e.target.value)} required/></div>
       <div className="flex gap-2.5 rounded-lg border border-border bg-background/55 px-3.5 py-3 text-xs leading-relaxed text-foreground/80 @md:col-span-2">
        <Info className="mt-0.5 size-3.5 shrink-0 text-primary"/>Übungsentwürfe als Grundlage. Alle fachlich ungeprüft. Die KI passt Gruppen und Ablauf an eure Vorgaben an.
       </div>
       <div className="@md:col-span-2"><Label htmlFor="ai-notes" className="mb-1.5">Weitere Wünsche <span className="font-normal text-muted-foreground">(optional)</span></Label><Textarea id="ai-notes" rows={3} maxLength={1000} value={criteria.notes} onChange={e=>field('notes',e.target.value)}/></div>
       <div className="@md:col-span-2">
        <p className="mb-2 text-xs leading-relaxed text-muted-foreground">Alle Angaben außer „Weitere Wünsche“ sind Pflichtfelder.</p>
        <Button type="submit" size="lg" className="min-h-11 w-full sm:w-auto sm:min-w-64" disabled={busy||!online||!(status.ready||pending.current)}>{busy?<LoaderCircle className="animate-spin"/>:<Sparkles/>}KI-Training erstellen</Button>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Bitte keine Spielernamen oder Gesundheitsdaten eingeben. KI-Entwürfe vor dem Training fachlich prüfen.</p>
       </div>
      </div>}
     </fieldset>
    </form>
   </Card>}

   {!record&&formVisible&&<aside className="print-hidden hidden lg:block">
    <div className="sticky top-24 space-y-3">
     {(()=>{const rule=ageRule(criteria.age);const target=netPlayTarget(criteria.age,criteria.minutes);if(!rule)return null;return <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-4">
       <div>
        <p className="text-xs font-medium text-muted-foreground">Altersregeln</p>
        <p className="mt-0.5 font-display text-2xl font-semibold leading-none">{criteria.age}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{rule.level}</p>
       </div>
       <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-brand-lime"><ShieldCheck className="size-4"/></span>
      </div>
      <dl className="divide-y divide-border text-sm">
       <div className="px-4 py-3"><dt className="text-[11px] font-medium text-muted-foreground">Spielform</dt><dd className="mt-1 text-foreground/90">{rule.gameFormat}</dd></div>
       <div className="grid grid-cols-2 gap-3 px-4 py-3">
        <div><dt className="text-[11px] font-medium text-muted-foreground">Ballgröße</dt><dd className="mt-1 font-display text-xl font-semibold leading-none">{rule.ballSize}</dd></div>
        <div><dt className="text-[11px] font-medium text-muted-foreground">Nettospielzeit</dt><dd className="mt-1 font-display text-xl font-semibold leading-none">{target>0?`${target} min`:'–'}</dd></div>
       </div>
       <div className="px-4 py-3"><dt className="text-[11px] font-medium text-muted-foreground">Kopfball</dt><dd className="mt-1 text-xs leading-relaxed text-muted-foreground">{rule.heading||'Kein Kopfballtraining vorgesehen.'}</dd></div>
      </dl>
     </div>})()}
     <div className="rounded-xl border border-dashed border-input px-4 py-3.5 text-xs leading-relaxed text-muted-foreground">
      <p className="font-semibold text-foreground">Entwurf statt fertiger Plan</p>
      <p className="mt-1">Die Angaben oben steuern, welche Übungen und Spielformen die KI vorschlägt. Vor dem Training bitte fachlich prüfen.</p>
     </div>
    </div>
   </aside>}

   <div className="min-w-0 space-y-4">
    <p role="status" aria-live="polite" className={cn('print-hidden flex items-start gap-2.5 text-sm leading-relaxed',message?'rounded-lg border border-border border-l-[3px] border-l-primary bg-card px-4 py-3':'sr-only')}>
     {message&&<CircleAlert className="mt-0.5 size-4 shrink-0 text-primary"/>}{message}
    </p>

    {!online&&<div role="status" className="print-hidden flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-950">
     <CircleAlert className="mt-0.5 size-4 shrink-0"/><span>{offlineMessage}</span>
    </div>}

    {startMode==='ai'&&<p role="status" className="print-hidden flex items-center gap-2 px-0.5 text-xs text-foreground/70"><span className={cn('size-1.5 rounded-full',status.ready?'bg-primary':'bg-amber-500')}/>{status.message}</p>}

    {record&&<Plan record={record} onAdopt={adopt} busy={busy||saving} editable={record?.mine!==false} onEdit={openEditor} onMove={moveBlock} onDuplicate={duplicateBlockAt} onRemove={dropBlock}/>}

    {record&&<Card className="print-hidden gap-0 overflow-hidden py-0">
     <div className="border-b border-border px-5 py-3.5">
      <p className="font-display text-xl font-semibold leading-tight">Einheit anpassen</p>
     </div>
     <div className="space-y-3 px-5 py-5">
      <Label htmlFor="ai-change" className="sr-only">Einheit anpassen</Label>
      <Input id="ai-change" value={change} maxLength={1000} disabled={busy||saving} onChange={e=>setChange(e.target.value)} placeholder="Zum Beispiel: einfachere Übungen, weniger Umbauten"/>
      {teams.length>0&&<div>
       <Label htmlFor="plan-team" className="mb-1.5">Für die Mannschaft freigeben</Label>
       <NativeSelect id="plan-team" value={teamId} disabled={busy||saving} onChange={e=>setTeamId(e.target.value)}>
        <option value="">Nur für mich</option>
        {teams.map(team=><option key={team.id} value={team.id}>{team.name}</option>)}
       </NativeSelect>
       <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{teamId?'Alle Trainer dieser Mannschaft sehen die gespeicherte Einheit.':'Die Einheit bleibt privat und ist für niemanden sonst sichtbar.'}</p>
      </div>}
    {record&&problems.structural.length>0&&<div role="status" className="print-hidden rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm leading-relaxed">
     <p className="font-medium text-destructive">Noch nicht vollständig</p>
     {missing.length>0&&<ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-foreground/75">{missing.slice(0,6).map((name,i)=><li key={i}>{name}</li>)}{missing.length>6&&<li>und {missing.length-6} weitere Angaben</li>}</ul>}
     {problems.structural.includes('duration')&&<p className="mt-1 text-xs text-foreground/75">Die Blockzeiten ergeben {blockMinutes} von {criteria.minutes} Minuten.</p>}
     {problems.structural.some(code=>code.endsWith(':players'))&&<p className="mt-1 text-xs text-foreground/75">Die Gruppengrößen ergeben nicht in jedem Block {criteria.players} Personen.</p>}
     <p className="mt-1 text-xs font-medium text-foreground/80">Speichern ist möglich, sobald diese Angaben stimmen.</p>
    </div>}
    {record&&warningText.length>0&&<div role="status" className="print-hidden rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm leading-relaxed">
     <p className="font-medium">Hinweise für {criteria.age}</p>
     <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-foreground/75">{warningText.slice(0,4).map((text,i)=><li key={i}>{text}</li>)}</ul>
    </div>}
      <div className="flex flex-wrap gap-2">
       <Button variant="default" className="min-h-11" disabled={busy||saving||!online||!(status.ready||pending.current)} onClick={()=>generate(true)}><WandSparkles/>Anpassung vorschlagen</Button>
       <Button variant="outline" className="min-h-11" disabled={busy||saving||!previous} onClick={()=>{setPrevious(record);setRecord(previous);setCriteria(previous.criteria);setMode(previous.mode||'hybrid')}}><Undo2/>Vorherige Version</Button>
       <Button variant="outline" className="min-h-11" disabled={busy||saving||!online||!canSave} onClick={save}><Save/>Einheit speichern</Button>
       <Button variant="ghost" className="min-h-11" onClick={()=>window.print()}><Printer/>Drucken / PDF</Button>
      </div>
      {record.mine===false&&<p className="text-xs leading-relaxed text-muted-foreground">Diese Einheit gehört einer anderen Trainerin oder einem anderen Trainer. Du kannst sie lesen und drucken, aber nicht überschreiben.</p>}
      {record.mine!==false&&!canSave&&<p className="text-xs leading-relaxed text-muted-foreground">Speichern wird frei, sobald die fehlenden Angaben ergänzt sind.</p>}
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CheckCircle2 className="size-3.5"/>Gespeicherte Einheiten findest du jederzeit unter „Einheiten“.</p>
     </div>
    </Card>}
   </div>
   </div>}
  </div>

  {editing&&record&&record.plan.blocks[editing.index]&&(()=>{
   const block=record.plan.blocks[editing.index];
   const rule=ageRule(record.criteria.age);
   const blockWarnings=blockRuleIssues(block,rule).map(code=>BLOCK_WARNINGS[code]).filter(Boolean);
   const listField=(key,title,max)=>{
    return <section>
     <div className="flex items-center justify-between gap-2">
      <Label>{title}</Label>
      <Button type="button" variant="ghost" size="xs" disabled={block[key].length>=max} onClick={()=>addList(editing.index,key)}>Hinzufügen</Button>
     </div>
     <div className="mt-1.5 space-y-2">
      {block[key].map((entry,n)=><div key={n} className="flex items-center gap-2">
       <Input aria-label={`${title} ${n+1}`} value={entry} maxLength={2000} onChange={e=>editList(editing.index,key,n,e.target.value)}/>
       <Button type="button" variant="ghost" size="xs" className="text-destructive hover:text-destructive" disabled={block[key].length<=1} onClick={()=>dropList(editing.index,key,n)} aria-label={`${title} ${n+1} entfernen`}>×</Button>
      </div>)}
     </div>
    </section>;
   };
   return <Dialog open onOpenChange={open=>{if(!open)closeEditor()}}>
    <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
     <DialogHeader>
      <DialogTitle>Block {editing.index+1} · {block.phase}</DialogTitle>
     </DialogHeader>
     <div className="space-y-5">
      <div>
       <Label htmlFor="edit-title" className="mb-1.5">Übung</Label>
       <Input id="edit-title" value={block.title} maxLength={2000} placeholder="Zum Beispiel Passdreieck" className="h-11" onChange={e=>updateBlock(editing.index,{title:e.target.value})}/>
      </div>

      <div className="grid grid-cols-2 gap-4">
       <div>
        <p className="text-sm font-medium text-foreground">Dauer</p>
        <div className="mt-2 flex items-center gap-2">
         <Button type="button" variant="outline" className="size-11 shrink-0 p-0" aria-label="Dauer verringern" onClick={()=>changeMinutes(editing.index,Math.max(1,block.minutes-5))}>−</Button>
         <span className="min-w-0 flex-1 text-center text-xl font-semibold tabular-nums">{block.minutes}<span className="ml-0.5 text-xs font-normal text-muted-foreground">min</span></span>
         <Button type="button" variant="outline" className="size-11 shrink-0 p-0" aria-label="Dauer erhöhen" onClick={()=>changeMinutes(editing.index,Math.min(120,block.minutes+5))}>+</Button>
        </div>
       </div>
       <div>
        <p className="text-sm font-medium text-foreground">Gruppen</p>
        <div className="mt-2 space-y-2">
         {block.groups.map((size,n)=><div key={n} className="flex items-center gap-2">
          <Button type="button" variant="outline" className="size-9 shrink-0 p-0" aria-label={`Gruppe ${n+1} verringern`} onClick={()=>changeGroup(editing.index,n,Math.max(1,size-1))}>−</Button>
          <span aria-live="polite" className="min-w-0 flex-1 text-center text-sm font-semibold tabular-nums">{size}</span>
          <Button type="button" variant="outline" className="size-9 shrink-0 p-0" aria-label={`Gruppe ${n+1} erhöhen`} onClick={()=>changeGroup(editing.index,n,size+1)}>+</Button>
         </div>)}
         <p className="text-right text-[11px] text-muted-foreground">{block.groups.reduce((sum,n)=>sum+n,0)} von {record.criteria.players}</p>
        </div>
       </div>
      </div>

      <div><Label htmlFor="edit-organization" className="mb-1.5">Aufbau</Label><Textarea id="edit-organization" rows={2} value={block.organization} maxLength={2000} placeholder="Felder, Hütchen, Tore" onChange={e=>updateBlock(editing.index,{organization:e.target.value})}/></div>
      {listField('steps','Ablauf',8)}
      <details className="rounded-lg border border-border bg-background/50 px-3.5 py-3">
       <summary className="cursor-pointer text-sm font-medium marker:text-muted-foreground">Skizze zeichnen</summary>
       <div className="mt-3"><DiagramEditor value={block.diagram} onChange={diagram=>updateBlock(editing.index,{diagram})}/></div>
      </details>

      <details className="rounded-lg border border-border bg-background/60 px-3.5 py-3" open={blockWarnings.length>0}>
       <summary className="cursor-pointer text-sm font-medium marker:text-muted-foreground">Mehr Angaben</summary>
       <div className="mt-3 space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
         <div><Label htmlFor="edit-phase" className="mb-1.5">Phase</Label><NativeSelect id="edit-phase" value={block.phase} onChange={e=>updateBlock(editing.index,{phase:e.target.value})}>{['Einstieg','Hauptteil','Spielform','Pause','Abschluss'].map(phase=><option key={phase}>{phase}</option>)}</NativeSelect></div>
         <div><Label htmlFor="edit-materials" className="mb-1.5">Material</Label><Input id="edit-materials" value={block.materials} maxLength={2000} onChange={e=>updateBlock(editing.index,{materials:e.target.value})}/></div>
         <div><Label htmlFor="edit-field" className="mb-1.5">Fläche</Label><Input id="edit-field" value={block.fieldSize} maxLength={2000} onChange={e=>updateBlock(editing.index,{fieldSize:e.target.value})}/></div>
        </div>
        {listField('coaching','Coachingpunkte',5)}
        <div className="grid gap-3 sm:grid-cols-2">
         <div><Label htmlFor="edit-easier" className="mb-1.5">Leichter</Label><Input id="edit-easier" value={block.easier} maxLength={2000} onChange={e=>updateBlock(editing.index,{easier:e.target.value})}/></div>
         <div><Label htmlFor="edit-harder" className="mb-1.5">Schwerer</Label><Input id="edit-harder" value={block.harder} maxLength={2000} onChange={e=>updateBlock(editing.index,{harder:e.target.value})}/></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
         <div><Label htmlFor="edit-intensity" className="mb-1.5">Intensität</Label><NativeSelect id="edit-intensity" value={block.intensity||'mittel'} onChange={e=>updateBlock(editing.index,{intensity:e.target.value})}>{['niedrig','mittel','hoch'].map(level=><option key={level}>{level}</option>)}</NativeSelect></div>
         <div><Label htmlFor="edit-net" className="mb-1.5">Spielzeit</Label><Input id="edit-net" type="number" min={0} max={120} value={block.netPlayingMinutes??0} onChange={e=>updateBlock(editing.index,{netPlayingMinutes:Math.max(0,Math.min(120,Number(e.target.value)||0))})}/></div>
         <div><Label htmlFor="edit-workrest" className="mb-1.5">Belastung/Erholung</Label><Input id="edit-workrest" value={block.workRest||''} maxLength={300} placeholder="4 × 3 Min., 90 Sek. Pause" onChange={e=>updateBlock(editing.index,{workRest:e.target.value})}/></div>
        </div>
       </div>
      </details>

      {blockWarnings.length>0&&<p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs leading-relaxed">{blockWarnings.join(' · ')}</p>}
     </div>
     <DialogFooter className="sticky bottom-0 border-t border-border bg-card/95 pt-3 sm:justify-between">
      <Button type="button" variant="ghost" onClick={revertEditor}>Verwerfen</Button>
      <Button type="button" className="min-h-11" onClick={closeEditor}>Fertig</Button>
     </DialogFooter>
    </DialogContent>
   </Dialog>;
  })()}
 </section>;
}
