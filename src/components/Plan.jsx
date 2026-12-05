import React,{useId,useState} from 'react';
import {ClipboardPlus,LayoutTemplate,Lightbulb,ListChecks,Users,Clock,ShieldAlert,MapPinned,Wrench,Gauge,Timer,Repeat,Pencil,ArrowUp,ArrowDown,Copy,Trash2,ChevronDown} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Card} from '@/components/ui/card';
import {netPlayTarget} from '../../shared/age-rules.mjs';
import {cn} from '@/lib/utils';

export function Diagram({diagram:d}){
 const id=useId().replaceAll(':','');
 if(!d)return null;
 return <div className="overflow-hidden rounded-xl border border-brand/20 bg-brand-deep shadow-inner">
  <svg viewBox="0 0 440 280" role="img" aria-label={d.caption} className="block h-auto w-full">
   <defs><marker id={id} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7" fill="white"/></marker></defs>
   <rect width="440" height="280" rx="10" fill="#005800"/>
   <rect x="20" y="20" width="400" height="240" fill="none" stroke="#b0f800" strokeOpacity=".7"/>
   <line x1="220" y1="20" x2="220" y2="260" stroke="#b0f800" strokeOpacity=".55" strokeWidth="1.5"/>
   <circle cx="220" cy="140" r="34" fill="none" stroke="#b0f800" strokeOpacity=".55"/>
   {d.arrows?.map((a,i)=><line key={i} x1={20+a.x1*4} y1={20+a.y1*2.4} x2={20+a.x2*4} y2={20+a.y2*2.4} stroke="white" strokeWidth="2" strokeDasharray={a.kind==='pass'?'6 4':undefined} markerEnd={`url(#${id})`}/>)}
   {d.objects?.map((o,i)=>{const x=20+o.x*4,y=20+o.y*2.4;return <g key={i}>
    {o.kind==='cone'?<path d={`M${x} ${y-7}l7 14h-14z`} fill="#b0f800"/>:o.kind==='goal'?<rect x={x-10} y={y-5} width="20" height="10" fill="none" stroke="white"/>:<circle cx={x} cy={y} r={o.kind==='ball'?4:10} fill={o.team===2?'#b0f800':o.team===1?'#ffffff':'white'}/>}
    <text x={x} y={y-13} fill="white" textAnchor="middle" fontSize="10">{o.label}</text>
   </g>})}
  </svg>
  <p className="border-t border-white/10 px-3 py-2 text-[11px] text-white/70">{d.caption} · Gestrichelt: Pass · Durchgezogen: Laufweg</p>
 </div>;
}

export function ExerciseContent({exercise:e}){
 return <div className="space-y-4">
  <div className="grid gap-2 sm:grid-cols-2">
   <div className="flex items-start gap-2 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm"><MapPinned className="mt-0.5 size-4 shrink-0 text-primary"/><span><strong className="font-semibold">Fläche:</strong> <span className="text-muted-foreground">{e.fieldSize}</span></span></div>
   <div className="flex items-start gap-2 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm"><Wrench className="mt-0.5 size-4 shrink-0 text-primary"/><span><strong className="font-semibold">Material:</strong> <span className="text-muted-foreground">{e.materials}</span></span></div>
  </div>
  <section>
   <h4 className="mb-1.5 flex items-center gap-2 text-sm font-semibold"><LayoutTemplate className="size-4 text-primary"/>Aufbau</h4>
   <p className="text-sm leading-relaxed text-muted-foreground">{e.organization}</p>
  </section>
  <Diagram diagram={e.diagram}/>
  <section>
   <h4 className="mb-1.5 flex items-center gap-2 text-sm font-semibold"><ListChecks className="size-4 text-primary"/>Ablauf</h4>
   <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground marker:font-semibold marker:text-primary">{e.steps?.map((s,i)=><li key={i}>{s}</li>)}</ol>
  </section>
  <section>
   <h4 className="mb-1.5 flex items-center gap-2 text-sm font-semibold"><Lightbulb className="size-4 text-primary"/>Coachingpunkte</h4>
   <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground marker:text-primary">{e.coaching?.map((s,i)=><li key={i}>{s}</li>)}</ul>
  </section>
  <div className="grid gap-2 sm:grid-cols-2">
   <p className="rounded-lg border border-brand-lime/50 bg-brand-lime/15 px-3 py-2 text-sm text-brand-deep"><strong className="font-semibold">Einfacher:</strong> {e.easier}</p>
   <p className="rounded-lg border border-primary/20 bg-secondary px-3 py-2 text-sm text-secondary-foreground"><strong className="font-semibold">Schwerer:</strong> {e.harder}</p>
  </div>
  {(e.intensity||e.workRest||Number.isInteger(e.netPlayingMinutes))&&<section>
   <h4 className="mb-1.5 flex items-center gap-2 text-sm font-semibold"><Gauge className="size-4 text-primary"/>Belastung und Erholung</h4>
   <div className="grid gap-2 sm:grid-cols-2">
    {e.intensity&&<p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm"><strong className="font-semibold">Intensität:</strong> <span className="text-muted-foreground">{e.intensity}</span></p>}
    {Number.isInteger(e.netPlayingMinutes)&&<p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm"><strong className="font-semibold">Nettospielzeit:</strong> <span className="text-muted-foreground">{e.netPlayingMinutes} Minuten</span></p>}
   </div>
   {e.workRest&&<p className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-muted-foreground"><Repeat className="mt-0.5 size-4 shrink-0 text-primary"/>{e.workRest}</p>}
  </section>}
 </div>;
}

function PlanBlock({block,index,total,record,busy,editable,onAdopt,onEdit,onMove,onDuplicate,onRemove}){
 const bodyId=useId();
 // Auf großen Bildschirmen offen, auf dem Handy eingeklappt: erst Übersicht,
 // dann Details. Im Druck ist der Inhalt immer sichtbar.
 const [open,setOpen]=useState(()=>{try{return window.matchMedia?.('(min-width:1024px)')?.matches??false}catch{return false}});
 return <Card className="print-avoid-break gap-0 py-0">
  <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-5 py-3">
   <Badge variant="secondary">{block.phase}</Badge>
   <span className="inline-flex items-center gap-1 text-xs text-foreground/70"><Clock className="size-3.5"/>{block.minutes} Minuten</span>
   <span className="inline-flex items-center gap-1 text-xs text-foreground/70"><Users className="size-3.5"/>{block.groups.join(' + ')} Personen</span>
  </div>
  <button type="button" onClick={()=>setOpen(value=>!value)} aria-expanded={open} aria-controls={bodyId} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
   <span className="min-w-0">
    <span role="heading" aria-level={3} className="block truncate text-lg font-semibold tracking-tight">{block.title}</span>
    <span className="mt-0.5 block text-xs text-muted-foreground">{block.sourceExerciseId?'Grundstock · angepasst':'Eigener Entwurf'}</span>
   </span>
   <ChevronDown className={cn('print-hidden size-4 shrink-0 text-foreground/60 transition-transform',open&&'rotate-180')}/>
  </button>
  <div id={bodyId} data-collapsed={open?'false':'true'} className="plan-block-body border-t">
   <div className="space-y-4 px-5 py-5">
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
 if(!record)return <Card className="items-center border-dashed px-6 py-12 text-center">
  <img src="/images/empty-plan.svg" alt="" aria-hidden="true" width="160" height="160" decoding="async" className="h-40 w-40 rounded-2xl object-cover shadow-sm"/>
  <h3 className="mt-4 text-lg font-semibold">Was möchtest du mit deinem Team verbessern?</h3>
  <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">Gib eure Rahmenbedingungen ein. Hier erscheint dein vollständiger Trainingsentwurf.</p>
 </Card>;

 const totalNet=record.plan.blocks.reduce((n,b)=>n+(Number.isInteger(b.netPlayingMinutes)?b.netPlayingMinutes:0),0);
 const target=netPlayTarget(record.criteria.age,record.criteria.minutes);
 const hasNet=totalNet>0;

 return <div className="space-y-4">
  <Card className="print-avoid-break gap-0 py-0">
   <div className="px-5 py-4">
    <div className="min-w-0">
     <h2 className="text-xl font-semibold tracking-tight">{record.plan.title}</h2>
     <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{record.plan.summary}</p>
    </div>
   </div>
   <div role="group" aria-label="Eckdaten" className={cn('grid gap-px border-t bg-border text-center',hasNet?'grid-cols-2 sm:grid-cols-4':'grid-cols-3')}>
    <div className="bg-card px-2 py-3"><p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Alter</p><p className="mt-0.5 truncate text-sm font-semibold">{record.criteria.age}</p></div>
    <div className="bg-card px-2 py-3"><p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Personen</p><p className="mt-0.5 truncate text-sm font-semibold">{record.criteria.players}</p></div>
    <div className="bg-card px-2 py-3"><p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Minuten</p><p className="mt-0.5 truncate text-sm font-semibold">{record.criteria.minutes}</p></div>
    {hasNet&&<div className="bg-card px-2 py-3"><p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Spielzeit</p><p className={cn('mt-0.5 truncate text-sm font-semibold',target>0&&totalNet<target&&'text-amber-600 dark:text-amber-400')}>{totalNet}{target>0&&<span className="font-normal text-muted-foreground"> / {target}</span>}</p></div>}
   </div>
   {hasNet&&target>0&&totalNet<target&&<p className="border-t bg-amber-50 px-5 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">Unter dem Richtwert für {record.criteria.age}: geplant sind {totalNet} von mindestens {target} Minuten Nettospielzeit.</p>}
   {/* Die Übersicht beantwortet vor dem Training: Was, für wen, wie lange, womit. */}
   <dl role="group" aria-label="Schwerpunkt und Material" className="grid gap-px border-t bg-border text-sm sm:grid-cols-2">
    <div className="bg-card px-5 py-3"><dt className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Schwerpunkt</dt><dd className="mt-0.5 break-words text-muted-foreground">{record.criteria.goal}</dd></div>
    <div className="bg-card px-5 py-3"><dt className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Material</dt><dd className="mt-0.5 break-words text-muted-foreground">{record.criteria.material}</dd></div>
   </dl>
  </Card>

  {record.plan.blocks.map((block,index)=><PlanBlock key={index} block={block} index={index} total={record.plan.blocks.length} record={record} busy={busy} editable={editable} onAdopt={onAdopt} onEdit={onEdit} onMove={onMove} onDuplicate={onDuplicate} onRemove={onRemove}/>)}
 </div>;
}
