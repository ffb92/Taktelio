import {useState} from 'react';
import {LoaderCircle,Send} from 'lucide-react';
import {REPORT_CATEGORIES,REPORT_MESSAGE_MIN,REPORT_MESSAGE_MAX,REPORT_CONTACT_MAX} from '../../shared/exercise-reports.mjs';
import {apiFetch} from '../lib/api.js';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Textarea} from '@/components/ui/textarea';
import {NativeSelect} from '@/components/ui/native-select';

// Formular „Problem melden“ in der Übungsansicht. Speichert die Meldung über
// POST /api/exercise-report; der Server prüft zusätzlich. Eingaben bleiben bei
// einem Fehler erhalten, damit nichts neu getippt werden muss.
export default function ExerciseReportForm({exercise,workspaceId,onClose}){
 const [category,setCategory]=useState('Sonstiges');
 const [message,setMessage]=useState('');
 const [contact,setContact]=useState('');
 const [website,setWebsite]=useState('');
 const [sending,setSending]=useState(false);
 const [sent,setSent]=useState(false);
 const [error,setError]=useState('');
 const trimmed=message.trim();
 const canSend=trimmed.length>=REPORT_MESSAGE_MIN&&!sending&&!sent;

 async function submit(event){
  event.preventDefault();
  if(!canSend)return;
  setSending(true);setError('');
  try{
   await apiFetch('/api/exercise-report',{workspaceId,body:{exerciseId:exercise.id,category,message:trimmed,contact:contact.trim(),website}});
   setSent(true);setMessage('');setContact('');
  }catch(err){setError(err.message||'Die Meldung konnte nicht gesendet werden.')}
  finally{setSending(false)}
 }

 if(sent)return <div className="space-y-4">
  <p role="status" className="rounded-lg border border-primary/15 border-l-2 border-l-primary bg-primary/5 px-3.5 py-3 text-sm leading-relaxed">Danke, die Meldung ist eingegangen und liegt beim Taktelio-Team. Eine Rückmeldung gibt es, wenn du einen Kontakt angegeben hast.</p>
  <div className="flex justify-end"><Button type="button" variant="outline" className="min-h-11" onClick={onClose}>Schließen</Button></div>
 </div>;

 return <form onSubmit={submit} className="space-y-4" noValidate>
  <p className="text-sm leading-relaxed text-muted-foreground">Melde ein fachliches Problem zu <strong className="text-foreground">{exercise.title}</strong>. Die Meldung wird gespeichert und an das Taktelio-Team weitergegeben.</p>
  <div>
   <Label htmlFor="report-category" className="mb-1.5">Kategorie <span className="font-normal text-muted-foreground">(optional)</span></Label>
   <NativeSelect id="report-category" value={category} onChange={e=>setCategory(e.target.value)}>{REPORT_CATEGORIES.map(entry=><option key={entry}>{entry}</option>)}</NativeSelect>
  </div>
  <div>
   <Label htmlFor="report-message" className="mb-1.5">Was stimmt nicht? <span className="font-normal text-muted-foreground">(Pflicht, mindestens {REPORT_MESSAGE_MIN} Zeichen)</span></Label>
   <Textarea id="report-message" rows={4} required minLength={REPORT_MESSAGE_MIN} maxLength={REPORT_MESSAGE_MAX} value={message} aria-invalid={error?true:undefined} placeholder="Zum Beispiel: Die Feldgröße passt nicht zur Altersgruppe, weil …" onChange={e=>setMessage(e.target.value)}/>
   <p className="mt-1 text-xs text-muted-foreground"><span className="tabular-nums">{trimmed.length}</span> / {REPORT_MESSAGE_MAX} Zeichen</p>
  </div>
  <div>
   <Label htmlFor="report-contact" className="mb-1.5">Kontakt <span className="font-normal text-muted-foreground">(optional, für Rückfragen)</span></Label>
   <Input id="report-contact" maxLength={REPORT_CONTACT_MAX} value={contact} placeholder="Name oder E-Mail" onChange={e=>setContact(e.target.value)}/>
  </div>
  <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
   <label htmlFor="report-website">Website</label>
   <input id="report-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={e=>setWebsite(e.target.value)}/>
  </div>
  {error&&<p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-sm text-destructive">{error}</p>}
  <div className="flex flex-wrap justify-end gap-2">
   <Button type="button" variant="ghost" className="min-h-11" disabled={sending} onClick={onClose}>Abbrechen</Button>
   <Button type="submit" className="min-h-11" disabled={!canSend}>{sending?<LoaderCircle className="animate-spin"/>:<Send/>}Meldung senden</Button>
  </div>
 </form>;
}
