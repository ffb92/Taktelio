import {useState} from 'react';
import {Search,BookOpen,Sparkles,Filter,Plus,Pencil,Trash2,Flag,BadgeCheck} from 'lucide-react';
import {cn} from '@/lib/utils';
import {ExerciseContent} from './Plan.jsx';
import EmptyPitch from './EmptyPitch.jsx';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Badge} from '@/components/ui/badge';
import {NativeSelect} from '@/components/ui/native-select';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import ExerciseForm from './ExerciseForm.jsx';
import AiExerciseDialog from './AiExerciseDialog.jsx';
import ExerciseReportForm from './ExerciseReportForm.jsx';
import SectionHeader from './SectionHeader.jsx';

function reviewDay(value){const match=/^(\d{4})-(\d{2})-(\d{2})/.exec(value||'');return match?`${match[3]}.${match[2]}.${match[1]}`:''}
function reviewedNote(exercise){
 const day=reviewDay(exercise.reviewedAt);
 if(exercise.reviewedBy&&day)return `Geprüft von ${exercise.reviewedBy} am ${day}`;
 if(exercise.reviewedBy)return `Geprüft von ${exercise.reviewedBy}`;
 if(day)return `Geprüft am ${day}`;
 return '';
}
// Abzeichen nur für geprüfte Übungen; ungeprüfte bleiben ohne Sperre nutzbar
// und tragen weiter den dezenten Hinweis.
function ReviewMark({exercise,className}){
 return exercise.reviewed
  ?<span className={cn('inline-flex items-center gap-1 font-semibold text-primary',className)}><BadgeCheck className="size-3.5 shrink-0" aria-hidden="true"/>Fachlich geprüft</span>
  :<span className={cn('inline-flex items-center gap-1.5',className)}><span className="size-1.5 rounded-full bg-amber-500/80" aria-hidden="true"/>fachlich ungeprüft</span>;
}

function Detail({exercise,workspaceId,onClose,onEdit,onDelete}){
 const [reporting,setReporting]=useState(false);
 const note=reviewedNote(exercise);
 return <Dialog open onOpenChange={open=>{if(!open)onClose()}}>
  <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-3xl">
   <DialogHeader className="gap-2">
    {exercise.reviewed
     ?<div className="flex flex-wrap items-center gap-x-2.5 gap-y-1"><Badge className="w-fit"><BadgeCheck/>Fachlich geprüft</Badge>{note&&<span className="text-xs text-muted-foreground">{note}</span>}</div>
     :<Badge variant="secondary" className="w-fit">Übungsentwurf · ungeprüft</Badge>}
    <DialogTitle className="text-[2rem] font-semibold leading-[1.02]">{exercise.title}</DialogTitle>
    <DialogDescription className="text-sm">{exercise.topic} · {exercise.ageMin}–{exercise.ageMax} Jahre · {exercise.playersMin}–{exercise.playersMax} Personen pro Feld</DialogDescription>
   </DialogHeader>
   {reporting
    ? <ExerciseReportForm exercise={exercise} workspaceId={workspaceId} onClose={()=>setReporting(false)}/>
    : <>
      <ExerciseContent exercise={exercise}/>
      <p className="rounded-lg border border-border bg-background/50 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">{exercise.notes}<br/>{exercise.origin} · Version {exercise.version}</p>
      <DialogFooter className="flex-wrap sm:justify-between">
       <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={()=>setReporting(true)}><Flag/>Problem melden</Button>
        {exercise.mine&&<>
         <Button variant="outline" onClick={()=>onEdit?.(exercise)}><Pencil/>Bearbeiten</Button>
         <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={()=>onDelete?.(exercise)}><Trash2/>Löschen</Button>
        </>}
       </div>
       <Button variant="outline" onClick={onClose}>Schließen</Button>
      </DialogFooter>
     </>}
  </DialogContent>
 </Dialog>;
}

export default function Library({catalog,onPlan,message,workspaceId,onCreated}){
 const [query,setQuery]=useState(''),[topic,setTopic]=useState(''),[age,setAge]=useState(''),[detail,setDetail]=useState(null),[creating,setCreating]=useState(false),[editing,setEditing]=useState(null),[aiOpen,setAiOpen]=useState(false),[aiDraft,setAiDraft]=useState(null);
 const found=catalog.filter(e=>(!query||(e.title+' '+e.topic+' '+e.organization).toLowerCase().includes(query.toLowerCase()))&&(!topic||e.topic===topic)&&(!age||(+age>=e.ageMin&&+age<=e.ageMax)));
 return <section>
  <SectionHeader title="Übungsbibliothek" description="Übungsentwürfe als Grundstock für eure Planung. Fachlich geprüfte Übungen sind mit einem Abzeichen gekennzeichnet." actions={<>
    <Button variant="outline" className="min-h-11" onClick={()=>{setAiDraft(null);setCreating(true)}}><Plus/>Übung anlegen</Button>
    <Button className="min-h-11" onClick={()=>setAiOpen(true)}><Sparkles/>Mit KI entwerfen</Button>
   </>}/>

  <div className="mb-4 rounded-xl border border-border bg-card p-2.5">
   <div className="grid gap-2.5 md:grid-cols-[minmax(0,1fr)_200px_200px]">
    <div className="relative">
     <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/>
     <Input aria-label="Übung suchen" placeholder="Übung oder Schwerpunkt suchen …" className="bg-background/45 pl-9" value={query} onChange={e=>setQuery(e.target.value)}/>
    </div>
    <div>
     <Label htmlFor="catalog-topic" className="sr-only">Schwerpunkt</Label>
     <NativeSelect id="catalog-topic" className="bg-background/45" value={topic} onChange={e=>setTopic(e.target.value)}>
      <option value="">Alle Schwerpunkte</option>
      {[...new Set(catalog.map(e=>e.topic))].map(t=><option key={t}>{t}</option>)}
     </NativeSelect>
    </div>
    <div>
     <Label htmlFor="catalog-age" className="sr-only">Alter</Label>
     <NativeSelect id="catalog-age" className="bg-background/45" value={age} onChange={e=>setAge(e.target.value)}>
      <option value="">Alle Altersbereiche</option>
      {[9,11,13,15,17,18].map(a=><option key={a} value={a}>{a===18?'Senioren':a===17?'U17 / U19':'U'+a}</option>)}
     </NativeSelect>
    </div>
   </div>
  </div>

  {message&&<p role="status" className="mb-4 rounded-lg border border-primary/15 border-l-2 border-l-primary bg-primary/5 px-3 py-2 text-sm text-foreground">{message}</p>}
  <p className="mb-4 flex items-start gap-2 text-xs text-muted-foreground"><Filter className="mt-0.5 size-3.5 shrink-0"/><span><span className="tabular-nums">{found.length} von {catalog.length}</span> Übungen<span className="hidden sm:inline"> · Suchen und Ansehen verbraucht kein API-Guthaben</span></span></p>

  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
   {found.map(e=><Card key={e.id} className="group gap-0 overflow-hidden py-0 transition-colors hover:border-primary/40">
    <div className="flex flex-1 flex-col px-5 pb-4 pt-5">
     <div className="flex items-center justify-between gap-2">
      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary"><span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true"/>{e.topic}</p>
      <span className="text-[10px] tabular-nums tracking-wide text-muted-foreground/60">{e.id}</span>
     </div>
     <h3 className="mt-2 font-display text-[1.65rem] font-semibold leading-[1.03]">{e.title}</h3>
     <p className="mt-1.5 text-xs text-muted-foreground">{e.ageMin}–{e.ageMax} Jahre · {e.playersMin}–{e.playersMax} Personen pro Gruppe · ca. {e.duration} min</p>
     <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-muted-foreground">{e.organization}</p>
     <div className="mt-auto flex items-center gap-2 pt-5">
      <Button size="sm" className="min-h-11" onClick={()=>onPlan(e)}><Sparkles/>Training damit planen</Button>
      <Button variant="outline" size="icon-sm" className="size-11 shrink-0" aria-label="Aufbau & Ablauf" title="Aufbau & Ablauf" onClick={()=>setDetail(e)}><BookOpen/></Button>
     </div>
    </div>
    <div className="flex items-center justify-between gap-2 border-t border-border bg-background/45 px-5 py-2.5 text-[11px] text-muted-foreground">
     <span>{e.scope==='global'?'Gemeinsamer Grundstock':'Eigener Verein'}</span>
     <ReviewMark exercise={e} className="text-[11px]"/>
    </div>
   </Card>)}
  </div>
  {!found.length&&<Card className="items-center border-dashed border-input bg-card/60 px-6 py-12 text-center">
   <EmptyPitch className="max-w-[11rem]"/>
   <p className="mt-4 text-sm text-muted-foreground">Keine passende Übung gefunden.</p>
  </Card>}
  {detail&&<Detail exercise={detail} workspaceId={workspaceId} onClose={()=>setDetail(null)} onEdit={exercise=>{setDetail(null);setEditing(exercise)}} onDelete={async exercise=>{if(!confirm('Diese Übung löschen?'))return;try{await apiFetch('/api/storage',{workspaceId,body:{action:'deleteExercise',id:exercise.id}});notify.success('Übung gelöscht.');setDetail(null);await onCreated?.()}catch(error){notify.error(error.message)}}}/>}
  {aiOpen&&workspaceId&&<AiExerciseDialog workspaceId={workspaceId} onReady={exercise=>{setAiOpen(false);setAiDraft(exercise)}} onClose={()=>setAiOpen(false)}/>}
  {(creating||editing||aiDraft)&&workspaceId&&<ExerciseForm workspaceId={workspaceId} exercise={editing||undefined} initial={aiDraft||undefined} topics={[...new Set(catalog.map(e=>e.topic))]} onSaved={async()=>{setCreating(false);setEditing(null);setAiDraft(null);await onCreated?.()}} onClose={()=>{setCreating(false);setEditing(null);setAiDraft(null)}}/>}
 </section>;
}
