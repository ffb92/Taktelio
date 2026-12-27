import {useMemo,useState} from 'react';
import {ArrowLeft,Printer,Save,Share2} from 'lucide-react';
import DiagramEditor from './DiagramEditor.jsx';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {NativeSelect} from '@/components/ui/native-select';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {boardSvg,printSvg,sharePng,tacticFilename} from '../lib/tactic-export.js';
import {TACTIC_FORMATIONS,formationDiagram,normalizeBoardInput} from '../../shared/tactics.mjs';
import {normalizeDiagram} from '../../shared/diagram-edit.mjs';

// Vergleichsstand für ungespeicherte Änderungen: dieselbe Form, die auch
// normalizeBoardInput und die API verwenden.
function snapshotOf({name,teamId,formation,diagram}){
 return JSON.stringify({name:typeof name==='string'?name.trim():'',teamId:teamId||null,formation,diagram:normalizeDiagram(diagram)});
}

// Ein Brett bearbeiten: Name, Mannschaft, Formation, Feld und die drei
// Abschlussknöpfe. Die Zeichnung selbst kommt aus dem DiagramEditor.
export default function TacticBoardEditor({workspaceId,teams=[],initial=null,onSaved,onBack}){
 const initialName=typeof initial?.name==='string'?initial.name.slice(0,80):'';
 const initialTeam=typeof initial?.teamId==='string'?initial.teamId:'';
 const initialFormation=TACTIC_FORMATIONS.includes(initial?.formation)?initial.formation:'4-4-2';
 const initialDiagram=normalizeDiagram(initial?.diagram);

 const [name,setName]=useState(initialName);
 const [teamId,setTeamId]=useState(initialTeam);
 const [formation,setFormation]=useState(initialFormation);
 const [diagram,setDiagram]=useState(initialDiagram);
 const [editorKey,setEditorKey]=useState(0);
 const [saved,setSaved]=useState(()=>snapshotOf({name:initialName,teamId:initialTeam,formation:initialFormation,diagram:initialDiagram}));
 const [saving,setSaving]=useState(false);
 const [sharing,setSharing]=useState(false);

 const current=useMemo(()=>snapshotOf({name,teamId,formation,diagram}),[name,teamId,formation,diagram]);
 const dirty=current!==saved;
 const team=teams.find(entry=>entry.id===teamId)||null;
 const teamName=team?.name||'';

 function changeFormation(next){
  if(next===formation)return;
  if(diagram.objects.length||diagram.arrows.length){
   if(!confirm('Zeichnung durch die Formation ersetzen?'))return;
  }
  setFormation(next);
  setDiagram(formationDiagram(next));
  // Neuer Editorstand: der Rückgängig-Verlauf beginnt nach dem Wechsel leer.
  setEditorKey(key=>key+1);
 }

 function exportSvg(){
  const title=name.trim()||'Taktikboard';
  const subtitle=[teamName,formation,new Date().toLocaleDateString('de-DE')].filter(Boolean).join(' · ');
  return boardSvg({title,subtitle,diagram});
 }

 async function save(){
  if(saving)return;
  const normalized=normalizeBoardInput({name,teamId:teamId||null,formation,diagram});
  if(!normalized.ok){notify.error(normalized.error);return}
  const value=normalized.value;
  setSaving(true);
  try{
   const data=await apiFetch('/api/tactics/boards',{
    workspaceId,
    method:initial?.id?'PUT':'POST',
    body:{...(initial?.id?{id:initial.id}:{}),name:value.name,teamId:value.teamId,formation:value.formation,diagram:value.diagram},
   });
   // Während des Speicherns getippte Namen stehen lassen; nur unveränderte
   // Eingaben auf den getrimmten Wert bringen.
   setName(current=>current.trim()===value.name?value.name:current);
   setSaved(snapshotOf(value));
   notify.success('Taktikboard gespeichert.');
   onSaved?.(data.board);
  }catch(error){
   notify.error(error?.message||'Das Taktikboard konnte nicht gespeichert werden.');
  }finally{setSaving(false)}
 }

 async function share(){
  if(sharing)return;
  setSharing(true);
  try{
   const result=await sharePng(exportSvg(),tacticFilename(name.trim()||'Taktikboard'));
   if(result==='cancelled')return;
   notify.success('Bild erstellt.');
  }catch(error){
   notify.error(error?.message||'Das Bild konnte nicht erstellt werden.');
  }finally{setSharing(false)}
 }

 function printBoard(){
  printSvg(exportSvg());
 }

 function back(){
  if(dirty&&!confirm('Änderungen verwerfen?'))return;
  onBack?.();
 }

 return <div className="mx-auto w-full max-w-[44rem] space-y-3">
  <Button type="button" variant="ghost" size="sm" className="min-h-11 self-start" aria-label="Zurück zur Liste" onClick={back}><ArrowLeft/>Zurück zur Liste</Button>

  <Card className="gap-4 px-4 py-4 sm:px-5 sm:py-5">
   <h2 className="font-display text-2xl font-semibold leading-tight">{initial?.id?'Brett bearbeiten':'Neues Brett'}</h2>

   <div>
    <Label htmlFor="tactic-name" className="mb-1.5">Name</Label>
    <Input id="tactic-name" className="min-h-11" value={name} maxLength={80} placeholder="Zum Beispiel Spielzug über außen" onChange={e=>setName(e.target.value)}/>
   </div>

   <div className="grid gap-3.5 sm:grid-cols-2">
    <div>
     <Label htmlFor="tactic-team" className="mb-1.5">Mannschaft</Label>
     <NativeSelect id="tactic-team" className="min-h-11" value={teamId} onChange={e=>setTeamId(e.target.value)}>
      <option value="">Keine Mannschaft</option>
      {teamId&&!team&&<option value={teamId}>Unbekannte Mannschaft</option>}
      {teams.map(entry=><option key={entry.id} value={entry.id}>{entry.name}</option>)}
     </NativeSelect>
    </div>
    <div>
     <Label htmlFor="tactic-formation" className="mb-1.5">Formation</Label>
     <NativeSelect id="tactic-formation" className="min-h-11" value={formation} onChange={e=>changeFormation(e.target.value)}>
      {TACTIC_FORMATIONS.map(value=><option key={value} value={value}>{value}</option>)}
     </NativeSelect>
    </div>
   </div>

   <DiagramEditor key={editorKey} value={diagram} onChange={setDiagram} showCaption={false}/>

   <div className="flex flex-wrap gap-2 border-t border-border pt-3.5">
    <Button type="button" className="min-h-11" disabled={saving} onClick={save}><Save/>Speichern</Button>
    <Button type="button" variant="outline" className="min-h-11" disabled={sharing} onClick={share}><Share2/>Teilen</Button>
    <Button type="button" variant="ghost" className="min-h-11" onClick={printBoard}><Printer/>Drucken</Button>
   </div>
  </Card>
 </div>;
}
