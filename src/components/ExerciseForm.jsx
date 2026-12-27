import {useState} from 'react';
import {LoaderCircle,Plus,X} from 'lucide-react';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Textarea} from '@/components/ui/textarea';
import {NativeSelect} from '@/components/ui/native-select';
import {Dialog,DialogContent,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import DiagramEditor from './DiagramEditor.jsx';

const blank={
 title:'',topic:'',phase:'Hauptteil',
 ageMin:9,ageMax:13,playersMin:6,playersMax:12,duration:15,
 fieldSize:'',materials:'',organization:'',
 steps:[''],coaching:[''],easier:'',harder:'',
 learningGoal:'',successCriteria:'',intensity:'mittel',workRest:'',
 diagram:{caption:'',objects:[],arrows:[]},
};
const AGES=[5,6,7,8,9,10,11,12,13,14,15,16,17,18];
const PHASES=['Einstieg','Hauptteil','Spielform','Abschluss'];
const INTENSITIES=['niedrig','mittel','hoch'];

// Eigene Übung anlegen. Bewusst dieselben Felder wie im gemeinsamen Vertrag,
// damit die Übung später als Block in einem Plan verwendet werden kann.
function fromExercise(exercise){
 return {
  title:exercise.title||'',topic:exercise.topic||'',phase:exercise.phase||'Hauptteil',
  ageMin:exercise.ageMin??9,ageMax:exercise.ageMax??13,playersMin:exercise.playersMin??6,playersMax:exercise.playersMax??12,duration:exercise.duration??15,
  fieldSize:exercise.fieldSize||'',materials:exercise.materials||'',organization:exercise.organization||'',
  steps:Array.isArray(exercise.steps)&&exercise.steps.length?[...exercise.steps]:[''],
  coaching:Array.isArray(exercise.coaching)&&exercise.coaching.length?[...exercise.coaching]:[''],
  easier:exercise.easier||'',harder:exercise.harder||'',
  learningGoal:exercise.learningGoal||'',successCriteria:exercise.successCriteria||'',intensity:INTENSITIES.includes(exercise.intensity)?exercise.intensity:'mittel',workRest:exercise.workRest||'',
  diagram:exercise.diagram||{caption:'',objects:[],arrows:[]},
 };
}

export default function ExerciseForm({workspaceId,topics=[],exercise=null,initial=null,onSaved,onClose}){
 const [form,setForm]=useState(()=>fromExercise(exercise||initial||blank)),[saving,setSaving]=useState(false);
 const set=(key,value)=>setForm(old=>({...old,[key]:value}));
 const listItem=(key,index,value)=>setForm(old=>({...old,[key]:old[key].map((entry,n)=>n===index?value:entry)}));
 const addItem=(key,max)=>setForm(old=>old[key].length>=max?old:{...old,[key]:[...old[key],'']});
 const dropItem=(key,index)=>setForm(old=>old[key].length<=1?old:{...old,[key]:old[key].filter((_,n)=>n!==index)});
 const ageInvalid=!(Number.isInteger(form.ageMin)&&Number.isInteger(form.ageMax)&&form.ageMin>=5&&form.ageMax<=18&&form.ageMin<=form.ageMax);
 const playersInvalid=!(Number.isInteger(form.playersMin)&&Number.isInteger(form.playersMax)&&form.playersMin>=1&&form.playersMax<=40&&form.playersMin<=form.playersMax);
 const durationInvalid=!(Number.isInteger(form.duration)&&form.duration>=1&&form.duration<=120);
 const ageMessage=ageInvalid?(form.ageMin>form.ageMax?'„bis“ muss größer oder gleich „von“ sein.':'Alter muss zwischen 5 und 18 Jahren liegen.'):'';
 const playersMessage=playersInvalid?(form.playersMin>form.playersMax?'„bis“ muss größer oder gleich „von“ sein.':'Personen pro Feld müssen zwischen 1 und 40 liegen.'):'';
 const durationMessage=durationInvalid?'Dauer muss zwischen 1 und 120 Minuten liegen.':'';
 const learningGoalInvalid=form.learningGoal.trim().length<5||form.learningGoal.length>300;
 const criteriaInvalid=form.successCriteria.trim().length<12||form.successCriteria.length>300||!/\d/.test(form.successCriteria);
 const workRestInvalid=form.workRest.trim().length<3||form.workRest.length>300;
 const canSave=Boolean(form.title.trim()&&form.topic.trim()&&form.organization.trim()&&form.steps[0]?.trim())&&!ageInvalid&&!playersInvalid&&!durationInvalid&&!learningGoalInvalid&&!criteriaInvalid&&!workRestInvalid&&!saving;

 async function save(){
  setSaving(true);
  try{
   const payload={
    ...form,
    title:form.title.trim(),topic:form.topic.trim(),organization:form.organization.trim(),
    steps:form.steps.map(step=>step.trim()).filter(Boolean),
    coaching:form.coaching.map(point=>point.trim()).filter(Boolean),
    easier:form.easier.trim(),harder:form.harder.trim(),
    fieldSize:form.fieldSize.trim(),materials:form.materials.trim(),
    learningGoal:form.learningGoal.trim(),successCriteria:form.successCriteria.trim(),intensity:form.intensity,workRest:form.workRest.trim(),
   };
   if(!payload.steps.length)payload.steps=[''];
   if(!payload.coaching.length)payload.coaching=[''];
   const data=await apiFetch('/api/storage',{workspaceId,body:{action:'saveExercise',...(exercise?.id?{id:exercise.id}:{}),exercise:payload}});
   notify.success(exercise?'Übung aktualisiert.':data.existing?'Diese Übung gibt es bereits.':'Übung angelegt.');
   onSaved?.(data.exercise);
  }catch(error){notify.error(error.message)}finally{setSaving(false)}
 }

 const row=(key,title,max,placeholder)=> <section>
  <div className="flex items-center justify-between gap-2">
   <Label>{title}</Label>
   <Button type="button" variant="ghost" size="xs" disabled={form[key].length>=max} onClick={()=>addItem(key,max)}>Hinzufügen</Button>
  </div>
  <div className="mt-1.5 space-y-2">
   {form[key].map((entry,n)=><div key={n} className="flex items-center gap-2">
    <Input aria-label={`${title} ${n+1}`} value={entry} maxLength={2000} placeholder={n===0?placeholder:''} onChange={e=>listItem(key,n,e.target.value)}/>
    <Button type="button" variant="ghost" size="xs" className="text-destructive hover:text-destructive" disabled={form[key].length<=1} onClick={()=>dropItem(key,n)} aria-label={`${title} ${n+1} entfernen`}><X/></Button>
   </div>)}
  </div>
 </section>;

 return <Dialog open onOpenChange={open=>{if(!open&&!saving)onClose?.()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
   <DialogHeader><DialogTitle>{exercise?'Übung bearbeiten':'Übung anlegen'}</DialogTitle></DialogHeader>
   {initial&&!exercise&&<p className="rounded-lg border border-primary/15 border-l-[3px] border-l-primary bg-primary/[0.04] px-3 py-2.5 text-xs leading-relaxed">KI-Entwurf. Bitte fachlich prüfen und bei Bedarf ändern, bevor du speicherst.</p>}
   <div className="space-y-5">
    <div>
     <Label htmlFor="ex-title" className="mb-1.5">Übung</Label>
     <Input id="ex-title" value={form.title} maxLength={200} className="h-11" placeholder="Zum Beispiel Passdreieck" onChange={e=>set('title',e.target.value)}/>
    </div>
    <div>
     <Label htmlFor="ex-topic" className="mb-1.5">Schwerpunkt</Label>
     <Input id="ex-topic" list="exercise-topics" value={form.topic} maxLength={200} placeholder="Zum Beispiel Passen" onChange={e=>set('topic',e.target.value)}/>
     <datalist id="exercise-topics">{topics.map(topic=><option key={topic} value={topic}/>)}</datalist>
    </div>

    <div className="space-y-1.5">
     <div className="grid grid-cols-2 gap-3">
      <div><Label htmlFor="ex-age-min" className="mb-1.5">Alter von</Label><NativeSelect id="ex-age-min" value={form.ageMin} aria-invalid={ageInvalid||undefined} aria-describedby={ageInvalid?'ex-age-error':undefined} onChange={e=>set('ageMin',+e.target.value)}>{AGES.map(age=><option key={age} value={age}>{age} Jahre</option>)}</NativeSelect></div>
      <div><Label htmlFor="ex-age-max" className="mb-1.5">bis</Label><NativeSelect id="ex-age-max" value={form.ageMax} aria-invalid={ageInvalid||undefined} aria-describedby={ageInvalid?'ex-age-error':undefined} onChange={e=>set('ageMax',+e.target.value)}>{AGES.map(age=><option key={age} value={age}>{age} Jahre</option>)}</NativeSelect></div>
      <div><Label htmlFor="ex-players-min" className="mb-1.5">Personen von</Label><Input id="ex-players-min" type="number" min={1} max={40} value={form.playersMin} aria-invalid={playersInvalid||undefined} aria-describedby={playersInvalid?'ex-players-error':undefined} onChange={e=>set('playersMin',+e.target.value)}/></div>
      <div><Label htmlFor="ex-players-max" className="mb-1.5">bis</Label><Input id="ex-players-max" type="number" min={1} max={40} value={form.playersMax} aria-invalid={playersInvalid||undefined} aria-describedby={playersInvalid?'ex-players-error':undefined} onChange={e=>set('playersMax',+e.target.value)}/></div>
     </div>
     {ageMessage&&<p id="ex-age-error" role="alert" className="text-xs leading-relaxed text-destructive">{ageMessage}</p>}
     {playersMessage&&<p id="ex-players-error" role="alert" className="text-xs leading-relaxed text-destructive">{playersMessage}</p>}
    </div>

    <div className="space-y-1.5">
     <div className="grid grid-cols-2 gap-3">
      <div><Label htmlFor="ex-duration" className="mb-1.5">Dauer</Label><Input id="ex-duration" type="number" min={1} max={120} value={form.duration} aria-invalid={durationInvalid||undefined} aria-describedby={durationInvalid?'ex-duration-error':undefined} onChange={e=>set('duration',+e.target.value)}/></div>
      <div><Label htmlFor="ex-phase" className="mb-1.5">Phase</Label><NativeSelect id="ex-phase" value={form.phase} onChange={e=>set('phase',e.target.value)}>{PHASES.map(phase=><option key={phase}>{phase}</option>)}</NativeSelect></div>
     </div>
     {durationMessage&&<p id="ex-duration-error" role="alert" className="text-xs leading-relaxed text-destructive">{durationMessage}</p>}
    </div>

    <div><Label htmlFor="ex-organization" className="mb-1.5">Aufbau</Label><Textarea id="ex-organization" rows={2} value={form.organization} maxLength={2000} placeholder="Felder, Hütchen, Tore" onChange={e=>set('organization',e.target.value)}/></div>
    <div className="space-y-1.5">
     <Label htmlFor="ex-learning-goal" className="mb-1.5">Lernziel</Label>
     <Input id="ex-learning-goal" value={form.learningGoal} maxLength={300} aria-invalid={learningGoalInvalid||undefined} aria-describedby={learningGoalInvalid?'ex-learning-goal-error':undefined} placeholder="Zum Beispiel den Ball unter Druck behalten" onChange={e=>set('learningGoal',e.target.value)}/>
     {learningGoalInvalid&&<p id="ex-learning-goal-error" role="alert" className="text-xs leading-relaxed text-destructive">Lernziel: 5 bis 300 Zeichen.</p>}
    </div>
    <div className="space-y-1.5">
     <Label htmlFor="ex-success-criteria" className="mb-1.5">Erfolgskriterium</Label>
     <Input id="ex-success-criteria" value={form.successCriteria} maxLength={300} aria-invalid={criteriaInvalid||undefined} aria-describedby={criteriaInvalid?'ex-success-criteria-error':undefined} placeholder="Zum Beispiel 8 von 10 Pässen über 10 m in 2 Minuten" onChange={e=>set('successCriteria',e.target.value)}/>
     {criteriaInvalid&&<p id="ex-success-criteria-error" role="alert" className="text-xs leading-relaxed text-destructive">Erfolgskriterium: 12 bis 300 Zeichen mit mindestens einer Zahl.</p>}
    </div>
    <div className="space-y-1.5">
     <div className="grid gap-3 sm:grid-cols-2">
      <div><Label htmlFor="ex-intensity" className="mb-1.5">Intensität</Label><NativeSelect id="ex-intensity" value={form.intensity} onChange={e=>set('intensity',e.target.value)}>{INTENSITIES.map(level=><option key={level}>{level}</option>)}</NativeSelect></div>
      <div><Label htmlFor="ex-work-rest" className="mb-1.5">Belastung und Erholung</Label><Input id="ex-work-rest" value={form.workRest} maxLength={300} aria-invalid={workRestInvalid||undefined} aria-describedby={workRestInvalid?'ex-work-rest-error':undefined} placeholder="Zum Beispiel 4 × 2 Min., dazwischen 60 Sek. Pause" onChange={e=>set('workRest',e.target.value)}/></div>
     </div>
     {workRestInvalid&&<p id="ex-work-rest-error" role="alert" className="text-xs leading-relaxed text-destructive">Belastung und Erholung: 3 bis 300 Zeichen.</p>}
    </div>
    {row('steps','Ablauf',8,'Erster Schritt')}
    <details className="rounded-lg border border-border bg-background/45 px-3.5 py-3">
     <summary className="cursor-pointer text-sm font-medium marker:text-muted-foreground">Skizze zeichnen <span className="font-normal text-muted-foreground">(optional)</span></summary>
     <div className="mt-3"><DiagramEditor value={form.diagram} onChange={diagram=>set('diagram',diagram)}/></div>
    </details>

    <details className="rounded-lg border border-border bg-background/45 px-3.5 py-3">
     <summary className="cursor-pointer text-sm font-medium marker:text-muted-foreground">Mehr Angaben</summary>
     <div className="mt-3 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
       <div><Label htmlFor="ex-field" className="mb-1.5">Fläche</Label><Input id="ex-field" value={form.fieldSize} maxLength={2000} onChange={e=>set('fieldSize',e.target.value)}/></div>
       <div><Label htmlFor="ex-materials" className="mb-1.5">Material</Label><Input id="ex-materials" value={form.materials} maxLength={2000} onChange={e=>set('materials',e.target.value)}/></div>
      </div>
      {row('coaching','Coachingpunkte',5,'Erster Hinweis')}
      <div className="grid gap-3 sm:grid-cols-2">
       <div><Label htmlFor="ex-easier" className="mb-1.5">Leichter</Label><Input id="ex-easier" value={form.easier} maxLength={2000} onChange={e=>set('easier',e.target.value)}/></div>
       <div><Label htmlFor="ex-harder" className="mb-1.5">Schwerer</Label><Input id="ex-harder" value={form.harder} maxLength={2000} onChange={e=>set('harder',e.target.value)}/></div>
      </div>
     </div>
    </details>
   </div>
   <DialogFooter className="sticky bottom-0 border-t border-border bg-card/95 pt-3 sm:justify-between">
    <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>Abbrechen</Button>
    <Button type="button" className="min-h-11" disabled={!canSave} onClick={save}>{saving?<LoaderCircle className="animate-spin"/>:<Plus/>}{exercise?'Änderungen speichern':'Übung speichern'}</Button>
   </DialogFooter>
  </DialogContent>
 </Dialog>;
}
