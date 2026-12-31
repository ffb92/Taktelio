import {useId,useState} from 'react';
import {ClipboardPlus,LayoutTemplate,Lightbulb,ListChecks,Users,Clock,MapPinned,Wrench,Gauge,Repeat,Pencil,ArrowUp,ArrowDown,Copy,Trash2,ChevronDown,Target} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Card} from '@/components/ui/card';
import {netPlayTarget} from '../../shared/age-rules.mjs';
import {PROGRESSION_LABELS,GOALKEEPER_LABELS} from '../../shared/plan-quality.mjs';
import {cn} from '@/lib/utils';
import EmptyPitch from './EmptyPitch.jsx';

const PHASE_COLORS={
 'Einstieg':'bg-[#86ae32]',
 'Hauptteil':'bg-primary',
 'Spielform':'bg-[#2c7c58]',
 'Abschluss':'bg-[#667b6f]',
 'Pause':'bg-[#c3cdc3]',
};

export function Diagram({diagram:d,compact=false}){
 const id=useId().replaceAll(':','');
 if(!d)return null;
 return <div className="overflow-hidden rounded-lg border border-brand-deep/30 bg-brand-deep">
  <svg viewBox="0 0 440 280" role="img" aria-label={d.caption} className="block h-auto w-full">
   <defs><marker id={id} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7" fill="white"/></marker></defs>
   <rect width="440" height="280" rx="10" fill="#0b2f1f"/>
   <rect x="20" y="20" width="400" height="240" fill="none" stroke="#c6f24e" strokeOpacity=".65"/>
   <line x1="220" y1="20" x2="220" y2="260" stroke="#c6f24e" strokeOpacity=".55" strokeWidth="1.5"/>
   <circle cx="220" cy="140" r="34" fill="none" stroke="#c6f24e" strokeOpacity=".55"/>
   {d.arrows?.map((a,i)=><line key={i} x1={20+a.x1*4} y1={20+a.y1*2.4} x2={20+a.x2*4} y2={20+a.y2*2.4} stroke="white" strokeWidth="2" strokeDasharray={a.kind==='pass'?'6 4':undefined} markerEnd={`url(#${id})`}/>)}
   {d.objects?.map((o,i)=>{const x=20+o.x*4,y=20+o.y*2.4;return <g key={i}>
    {o.kind==='cone'?<path d={`M${x} ${y-7}l7 14h-14z`} fill="#c6f24e"/>:o.kind==='goal'?<rect x={x-10} y={y-5} width="20" height="10" fill="none" stroke="#0b1220" strokeWidth="1.8"/>:<circle cx={x} cy={y} r={o.kind==='ball'?4:10} fill={o.team===2?'#c6f24e':o.team===1?'#ffffff':'white'} stroke={o.kind==='ball'?'#0b1220':undefined} strokeWidth={o.kind==='ball'?1.8:undefined}/>}
    <text x={x} y={y-13} fill="white" textAnchor="middle" fontSize="10">{o.label}</text>
   </g>})}
  </svg>
  {!compact&&<p className="border-t border-white/10 bg-black/15 px-3 py-2 text-[11px] text-white/65">{d.caption} · Gestrichelt: Pass · Durchgezogen: Laufweg</p>}
 </div>;
}

export function ExerciseContent({exercise:e}){
 const progressionLabel=PROGRESSION_LABELS[e.progressionType]||'';
 const goalkeeperLabel=GOALKEEPER_LABELS[e.goalkeeperRole]||'';
 const hasSteering=Boolean(e.learningGoal||e.successCriteria||progressionLabel||e.progressionNote||goalkeeperLabel||e.goalkeeperNote||Number.isInteger(e.bufferMinutes));
 return <div className="space-y-6">
  <div className="grid overflow-hidden rounded-lg border border-border bg-background/45 text-sm sm:grid-cols-2 sm:divide-x sm:divide-border">
   <div className="flex items-start gap-2.5 px-3.5 py-3">
    <MapPinned className="mt-0.5 size-4 shrink-0 text-primary"/>
    <div className="min-w-0"><p className="text-[11px] font-medium text-muted-foreground">Fläche</p><p className="mt-0.5 leading-snug text-foreground/90">{e.fieldSize}</p></div>
   </div>
   <div className="flex items-start gap-2.5 border-t border-border px-3.5 py-3 sm:border-t-0">
    <Wrench className="mt-0.5 size-4 shrink-0 text-primary"/>
    <div className="min-w-0"><p className="text-[11px] font-medium text-muted-foreground">Material</p><p className="mt-0.5 leading-snug text-foreground/90">{e.materials}</p></div>
   </div>
  </div>

  <section>
   <h4 className="mb-2.5 flex items-center gap-2 text-sm font-semibold"><LayoutTemplate className="size-4 text-primary"/>Aufbau</h4>
   <p className="text-sm leading-relaxed text-foreground/80">{e.organization}</p>
  </section>

  <Diagram diagram={e.diagram}/>

  <section>
   <h4 className="mb-2.5 flex items-center gap-2 text-sm font-semibold"><ListChecks className="size-4 text-primary"/>Ablauf</h4>
   <ol className="space-y-2.5">{e.steps?.map((s,i)=><li key={i} className="flex gap-3 text-sm leading-relaxed text-foreground/80"><span className="mt-px grid size-5 shrink-0 place-items-center rounded-md bg-secondary font-display text-[0.8rem] font-semibold leading-none text-primary" aria-hidden="true">{i+1}</span><span>{s}</span></li>)}</ol>
  </section>

  {hasSteering&&<section>
   <h4 className="mb-2.5 flex items-center gap-2 text-sm font-semibold"><Target className="size-4 text-primary"/>Lernziel und Steuerung</h4>
   <div className="grid gap-2.5 sm:grid-cols-2">
    {e.learningGoal&&<div className="rounded-lg border border-border bg-background/45 px-4 py-3 text-sm sm:col-span-2"><p className="text-[11px] font-medium text-muted-foreground">Lernziel</p><p className="mt-0.5 leading-relaxed text-foreground/90">{e.learningGoal}</p></div>}
    {e.successCriteria&&<div className="rounded-lg border border-border bg-background/45 px-4 py-3 text-sm sm:col-span-2"><p className="text-[11px] font-medium text-muted-foreground">Erfolgskriterium</p><p className="mt-0.5 leading-relaxed text-foreground/90">{e.successCriteria}</p></div>}
    {(progressionLabel||e.progressionNote)&&<div className="rounded-lg border border-border bg-background/45 px-4 py-3 text-sm">
     <p className="text-[11px] font-medium text-muted-foreground">Progression</p>
     {progressionLabel&&<p className="mt-0.5 font-medium">{progressionLabel}</p>}
     {e.progressionNote&&<p className="mt-0.5 leading-relaxed text-foreground/85">{e.progressionNote}</p>}
    </div>}
    {(goalkeeperLabel||e.goalkeeperNote)&&<div className="rounded-lg border border-border bg-background/45 px-4 py-3 text-sm">
     <p className="text-[11px] font-medium text-muted-foreground">Torwart</p>
     {goalkeeperLabel&&<p className="mt-0.5 font-medium">{goalkeeperLabel}</p>}
     {e.goalkeeperNote&&<p className="mt-0.5 leading-relaxed text-foreground/85">{e.goalkeeperNote}</p>}
    </div>}
    {Number.isInteger(e.bufferMinutes)&&<div className="rounded-lg border border-border bg-background/45 px-4 py-3 text-sm"><p className="text-[11px] font-medium text-muted-foreground">Puffer für Umbau, Erklärung, Trinken</p><p className="mt-0.5 font-medium">{e.bufferMinutes} Minuten</p></div>}
   </div>
  </section>}

  <section>
   <h4 className="mb-2.5 flex items-center gap-2 text-sm font-semibold"><Lightbulb className="size-4 text-primary"/>Coachingpunkte</h4>
   <ul className="space-y-2">{e.coaching?.map((s,i)=><li key={i} className="flex gap-3 text-sm leading-relaxed text-foreground/80"><span className="mt-[0.45rem] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true"/><span>{s}</span></li>)}</ul>
  </section>

  <div className="grid gap-2.5 sm:grid-cols-2">
   <div className="rounded-lg border border-primary/15 bg-accent/45 px-4 py-3 text-sm">
    <p className="text-[11px] font-semibold text-primary/80">Einfacher</p>
    <p className="mt-1 leading-relaxed text-foreground/85">{e.easier}</p>
   </div>
   <div className="rounded-lg border border-border bg-secondary/45 px-4 py-3 text-sm">
    <p className="text-[11px] font-semibold text-secondary-foreground/70">Schwerer</p>
    <p className="mt-1 leading-relaxed text-foreground/85">{e.harder}</p>
   </div>
  </div>

  {(e.intensity||e.workRest||Number.isInteger(e.netPlayingMinutes))&&<section>
   <h4 className="mb-2.5 flex items-center gap-2 text-sm font-semibold"><Gauge className="size-4 text-primary"/>Belastung und Erholung</h4>
   <div className="grid gap-2.5 sm:grid-cols-2">
    {e.intensity&&<div className="rounded-lg border border-border bg-background/45 px-4 py-3 text-sm"><p className="text-[11px] font-medium text-muted-foreground">Intensität</p><p className="mt-0.5 font-medium">{e.intensity}</p></div>}
    {Number.isInteger(e.netPlayingMinutes)&&<div className="rounded-lg border border-border bg-background/45 px-4 py-3 text-sm"><p className="text-[11px] font-medium text-muted-foreground">Nettospielzeit</p><p className="mt-0.5 font-medium">{e.netPlayingMinutes} Minuten</p></div>}
   </div>
   {e.workRest&&<p className="mt-2.5 flex items-start gap-2.5 text-sm leading-relaxed text-foreground/80"><Repeat className="mt-0.5 size-4 shrink-0 text-primary"/>{e.workRest}</p>}
  </section>}
 </div>;
}

function PlanBlock({block,index,total,record,busy,editable,onAdopt,onEdit,onMove,onDuplicate,onRemove}){
 const bodyId=useId();
 // Auf großen Bildschirmen offen, auf dem Handy eingeklappt: erst Übersicht,
 // dann Details. Im Druck ist der Inhalt immer sichtbar.
 const [open,setOpen]=useState(()=>{try{return window.matchMedia?.('(min-width:1024px)')?.matches??false}catch{return false}});
 return <Card className="print-avoid-break gap-0 overflow-hidden py-0">
  <div className="flex items-center gap-3 px-4 pb-3 pt-4 sm:px-5">
   <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sidebar font-display text-xl font-semibold leading-none text-brand-lime" aria-hidden="true">{index+1}</span>
   <button type="button" onClick={()=>setOpen(value=>!value)} aria-expanded={open} aria-controls={bodyId} className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
    <span className="min-w-0">
     <span role="heading" aria-level={3} className="block truncate font-display text-[1.45rem] font-semibold leading-tight">{block.title}</span>
     <span className="mt-0.5 block text-[11px] text-muted-foreground">{block.sourceExerciseId?'Fertige Übung · angepasst':'Eigener Entwurf'}</span>
    </span>
    <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-background/50 text-muted-foreground transition-colors hover:bg-secondary"><ChevronDown className={cn('print-hidden size-4 transition-transform',open&&'rotate-180')}/></span>
   </button>
  </div>
  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-y border-border bg-background/55 px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
   <Badge variant="secondary">{block.phase}</Badge>
   <span className="inline-flex items-center gap-1.5 tabular-nums"><Clock className="size-3.5"/>{block.minutes} Minuten</span>
   <span className="inline-flex items-center gap-1.5 tabular-nums"><Users className="size-3.5"/>{block.groups.join(' + ')} Personen</span>
   {block.intensity&&<span className="inline-flex items-center gap-1.5"><Gauge className="size-3.5"/>{block.intensity}</span>}
   {PROGRESSION_LABELS[block.progressionType]&&<span>{PROGRESSION_LABELS[block.progressionType]}</span>}
   {Number.isInteger(block.bufferMinutes)&&<span className="tabular-nums" title="Umbau, Erklärung und Trinken">{block.bufferMinutes} Min. Puffer</span>}
  </div>
  <div id={bodyId} data-collapsed={open?'false':'true'} className="plan-block-body">
   <div className="space-y-5 px-4 py-5 sm:px-5">
    <div className="print-hidden flex flex-wrap items-center justify-between gap-2">
     {editable&&<div className="print-hidden flex flex-wrap items-center gap-1">
      <Button type="button" variant="outline" size="xs" disabled={busy} onClick={()=>onEdit?.(index)}><Pencil/>Bearbeiten</Button>
      <Button type="button" variant="ghost" size="xs" disabled={busy||index===0} onClick={()=>onMove?.(index,-1)} aria-label={'Block '+(index+1)+' nach oben'}><ArrowUp/></Button>
      <Button type="button" variant="ghost" size="xs" disabled={busy||index===total-1} onClick={()=>onMove?.(index,1)} aria-label={'Block '+(index+1)+' nach unten'}><ArrowDown/></Button>
      <Button type="button" variant="ghost" size="xs" disabled={busy||total>=12} onClick={()=>onDuplicate?.(index)} aria-label={'Block '+(index+1)+' duplizieren'}><Copy/></Button>
      <Button type="button" variant="ghost" size="xs" className="text-destructive hover:text-destructive" disabled={busy||total<=2} onClick={()=>onRemove?.(index)} aria-label={'Block '+(index+1)+' entfernen'}><Trash2/></Button>
     </div>}
     {block.phase!=='Pause'&&<Button variant="outline" size="sm" disabled={busy} onClick={()=>onAdopt(block)}><ClipboardPlus/>Als Übungsentwurf übernehmen</Button>}
    </div>
    <ExerciseContent exercise={block}/>
   </div>
  </div>
 </Card>;
}

export default function Plan({record,onAdopt,busy,editable=false,onEdit,onMove,onDuplicate,onRemove}){
 if(!record)return <Card className="items-center border-dashed border-input bg-card/60 px-6 py-12 text-center">
  <EmptyPitch/>
  <h3 className="mt-5 font-display text-[1.7rem] font-semibold leading-tight">Was möchtest du mit deinem Team verbessern?</h3>
  <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">Gib eure Rahmenbedingungen ein. Hier erscheint dein vollständiger Trainingsentwurf.</p>
 </Card>;

 const blocks=record.plan.blocks;
 const totalNet=blocks.reduce((n,b)=>n+(Number.isInteger(b.netPlayingMinutes)?b.netPlayingMinutes:0),0);
 const target=netPlayTarget(record.criteria.age,record.criteria.minutes);
 const hasNet=totalNet>0;
 const phases=[];
 for(const block of blocks){const entry=phases.find(p=>p.name===block.phase);if(entry)entry.minutes+=block.minutes;else phases.push({name:block.phase,minutes:block.minutes})}
 const totalMinutes=blocks.reduce((sum,block)=>sum+block.minutes,0);
 // Progressionsstufen in Blockreihenfolge, direkt aufeinanderfolgende Doppelungen zusammengefasst.
 const progressionChain=[];
 for(const block of blocks){
  const label=PROGRESSION_LABELS[block.progressionType];
  if(label&&progressionChain.at(-1)!==label)progressionChain.push(label);
 }
 const bufferMinutes=blocks.reduce((sum,block)=>sum+(Number.isInteger(block.bufferMinutes)?block.bufferMinutes:0),0);
 const hasBuffer=blocks.some(block=>Number.isInteger(block.bufferMinutes));

 return <div className="space-y-4">
  <Card className="print-avoid-break gap-0 overflow-hidden py-0">
   <div className="px-5 pb-5 pt-5 sm:px-6 sm:pb-5 sm:pt-6">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
     <div className="min-w-0">
      <h2 className="font-display text-[2.2rem] font-semibold leading-[0.95]">{record.plan.title}</h2>
      <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-muted-foreground">{record.plan.summary}</p>
     </div>
     <span className="hidden shrink-0 rounded-lg border border-border bg-background/50 px-3 py-2 text-right sm:block">
      <span className="block font-display text-2xl font-semibold leading-none tabular-nums">{totalMinutes}</span>
      <span className="mt-0.5 block text-[11px] text-muted-foreground">Minuten gesamt</span>
     </span>
    </div>
   </div>

   <div className="border-t border-border px-5 py-4 sm:px-6">
    <div className="flex items-center justify-between gap-3 text-[11px] font-medium text-muted-foreground">
     <span>Trainingsverlauf</span>
     <span className="tabular-nums">{blocks.length} Blöcke</span>
    </div>
    <div className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-secondary" role="img" aria-label="Zeitlicher Ablauf der Trainingsblöcke">
     {blocks.map((block,index)=><span key={index} style={{flexGrow:block.minutes}} title={`Block ${index+1}: ${block.title} (${block.minutes} Min.)`} className={cn(PHASE_COLORS[block.phase]||'bg-primary/60')}/>)}
    </div>
    <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground">
     {phases.map(phase=><span key={phase.name} className="inline-flex items-center gap-1.5"><span className={cn('size-2 rounded-full',PHASE_COLORS[phase.name]||'bg-primary/60')} aria-hidden="true"/>{phase.name} <span className="tabular-nums text-foreground/60">{phase.minutes} Min.</span></span>)}
    </div>
    {(progressionChain.length>0||hasBuffer)&&<div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
     {progressionChain.length>0&&<span>Progression: {progressionChain.join(' → ')}</span>}
     {hasBuffer&&<span className="tabular-nums" title="Puffer für Umbau, Erklärung und Trinken">Puffer: {bufferMinutes} Min.</span>}
    </div>}
   </div>

   <div role="group" aria-label="Eckdaten" className={cn('grid divide-x divide-border border-y border-border text-left',hasNet?'grid-cols-2 sm:grid-cols-4':'grid-cols-3')}>
    <div className="px-5 py-4 sm:px-6"><p className="text-[11px] font-medium text-muted-foreground">Alter</p><p className="mt-1.5 truncate font-display text-[1.8rem] font-semibold leading-none">{record.criteria.age}</p></div>
    <div className="px-5 py-4 sm:px-6"><p className="text-[11px] font-medium text-muted-foreground">Personen</p><p className="mt-1.5 truncate font-display text-[1.8rem] font-semibold leading-none tabular-nums">{record.criteria.players}</p></div>
    <div className="border-t border-border px-5 py-4 sm:border-t-0 sm:px-6"><p className="text-[11px] font-medium text-muted-foreground">Minuten</p><p className="mt-1.5 truncate font-display text-[1.8rem] font-semibold leading-none tabular-nums">{record.criteria.minutes}</p></div>
    {hasNet&&<div className="border-t border-border px-5 py-4 sm:border-t-0 sm:px-6"><p className="text-[11px] font-medium text-muted-foreground">Nettospielzeit</p><p className={cn('mt-1.5 truncate font-display text-[1.8rem] font-semibold leading-none tabular-nums',target>0&&totalNet<target&&'text-amber-700')}>{totalNet}{target>0&&<span className="text-base font-medium text-muted-foreground"> / {target}</span>}</p></div>}
   </div>
   {hasNet&&target>0&&totalNet<target&&<p className="border-b border-border bg-amber-50 px-5 py-2.5 text-xs text-amber-900 sm:px-6">Unter dem Richtwert für {record.criteria.age}: geplant sind {totalNet} von mindestens {target} Minuten Nettospielzeit.</p>}

   {/* Die Übersicht beantwortet vor dem Training: Was, für wen, wie lange, womit. */}
   <dl role="group" aria-label="Schwerpunkt und Material" className="grid divide-y divide-border text-sm sm:grid-cols-2 sm:divide-x sm:divide-y-0">
    <div className="px-5 py-4 sm:px-6"><dt className="text-[11px] font-medium text-muted-foreground">Schwerpunkt</dt><dd className="mt-1 break-words leading-relaxed text-foreground/90">{record.criteria.goal}</dd></div>
    <div className="px-5 py-4 sm:px-6"><dt className="text-[11px] font-medium text-muted-foreground">Material</dt><dd className="mt-1 break-words leading-relaxed text-foreground/90">{record.criteria.material}</dd></div>
   </dl>
  </Card>

  {blocks.map((block,index)=><PlanBlock key={index} block={block} index={index} total={blocks.length} record={record} busy={busy} editable={editable} onAdopt={onAdopt} onEdit={onEdit} onMove={onMove} onDuplicate={onDuplicate} onRemove={onRemove}/>)}
 </div>;
}
