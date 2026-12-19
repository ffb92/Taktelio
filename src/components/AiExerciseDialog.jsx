import {useState} from 'react';
import {LoaderCircle,Sparkles} from 'lucide-react';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {Button} from '@/components/ui/button';
import {cn} from '@/lib/utils';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {NativeSelect} from '@/components/ui/native-select';
import {Dialog,DialogContent,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';

const AGES=['U9','U11','U13','U15','U17 / U19','Senioren'];
const initial={age:'U11',players:12,minutes:60,goal:'',material:'',space:'',notes:''};

// Fragt die KI nach genau einer Übung. Das Ergebnis wird nicht automatisch
// gespeichert, sondern im Übungsformular zur Prüfung geöffnet.
export default function AiExerciseDialog({workspaceId,onReady,onClose}){
 const [criteria,setCriteria]=useState(initial),[busy,setBusy]=useState(false);
 const field=(key,value)=>setCriteria(old=>({...old,[key]:value}));
 const canSend=Boolean(criteria.goal.trim())&&!busy;

 async function generate(){
  setBusy(true);
  try{
   const data=await apiFetch('/api/exercise',{workspaceId,body:{criteria,requestId:crypto.randomUUID()}});
   onReady?.(data.exercise);
  }catch(error){notify.error(error.message)}finally{setBusy(false)}
 }

 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose?.()}}>
  <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
   <DialogHeader><DialogTitle>Übung mit KI entwerfen</DialogTitle></DialogHeader>
   <div className="space-y-4">
    <div className="grid grid-cols-2 gap-3">
     <div><Label htmlFor="ai-ex-age" className="mb-1.5">Altersgruppe</Label><NativeSelect id="ai-ex-age" value={criteria.age} onChange={e=>field('age',e.target.value)}>{AGES.map(age=><option key={age}>{age}</option>)}</NativeSelect></div>
     <div><Label htmlFor="ai-ex-players" className="mb-1.5">Teilnehmende</Label><Input id="ai-ex-players" type="number" min={6} max={24} value={criteria.players} onChange={e=>field('players',+e.target.value)}/></div>
     <div><Label htmlFor="ai-ex-minutes" className="mb-1.5">Dauer der Einheit</Label><Input id="ai-ex-minutes" type="number" min={30} max={120} value={criteria.minutes} onChange={e=>field('minutes',+e.target.value)}/></div>
     <div><Label htmlFor="ai-ex-space" className="mb-1.5">Fläche</Label><Input id="ai-ex-space" value={criteria.space} maxLength={100} placeholder="Zum Beispiel halber Platz" onChange={e=>field('space',e.target.value)}/></div>
    </div>
    <div><Label htmlFor="ai-ex-goal" className="mb-1.5">Schwerpunkt</Label><Input id="ai-ex-goal" value={criteria.goal} maxLength={200} placeholder="Zum Beispiel Dribbling oder Passspiel" onChange={e=>field('goal',e.target.value)}/></div>
    <div><Label htmlFor="ai-ex-material" className="mb-1.5">Verfügbares Material</Label><Input id="ai-ex-material" value={criteria.material} maxLength={400} placeholder="Zum Beispiel 8 Bälle, 10 Hütchen" onChange={e=>field('material',e.target.value)}/></div>
    <p className="text-xs leading-relaxed text-muted-foreground">Die KI entwirft eine Übung passend zu diesen Angaben. Du prüfst und speicherst sie anschließend selbst.</p>
   </div>
   <DialogFooter className="sticky bottom-0 border-t border-border bg-card/95 pt-3 sm:justify-between">
    <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Abbrechen</Button>
    <Button type="button" className={cn('min-h-11',busy&&'btn-progress disabled:opacity-100')} disabled={!canSend} onClick={generate}>{busy?<LoaderCircle className="animate-spin"/>:<Sparkles/>}Übung entwerfen</Button>
   </DialogFooter>
  </DialogContent>
 </Dialog>;
}
