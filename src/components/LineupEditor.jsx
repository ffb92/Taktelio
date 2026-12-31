import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,Printer,Save,Share2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {NativeSelect} from '@/components/ui/native-select';
import {apiFetch} from '../lib/api.js';
import {notify} from '../lib/toast.js';
import {lineupSvg,printSvg,sharePng,tacticFilename} from '../lib/tactic-export.js';
import {cn} from '@/lib/utils';
import {RESPONSE_LABELS} from '../../shared/events.mjs';
import {SLOT_LABEL_MAX,TACTIC_FORMATIONS,formationPositions,normalizeLineupInput,normalizeSlots} from '../../shared/tactics.mjs';

// Vergleichsstand für ungespeicherte Änderungen: dieselbe Form, die auch
// normalizeLineupInput und die API verwenden.
function snapshotOf({name,teamId,formation,slots}){
 return JSON.stringify({name:typeof name==='string'?name.trim():'',teamId:teamId||null,formation,slots:normalizeSlots(slots)});
}

// Eine Aufstellung bearbeiten: Name, Mannschaft, Feld mit elf Plätzen in
// der Standardformation und die drei Abschlussknöpfe. Die Plätze werden nur
// per Pointer bewegt; Tippen öffnet unter dem Feld die Bezeichnung.
export default function LineupEditor({workspaceId,teams=[],initial=null,onSaved,onBack}){
 const initialName=typeof initial?.name==='string'?initial.name.slice(0,80):'';
 const initialTeam=typeof initial?.teamId==='string'?initial.teamId:'';
 // Standard ist 4-2-3-1; gespeicherte Aufstellungen behalten ihre Formation.
 const formation=TACTIC_FORMATIONS.includes(initial?.formation)?initial.formation:'4-2-3-1';
 const initialSlots=initial?.slots?normalizeSlots(initial.slots):formationPositions(formation).map(position=>({x:position.x,y:position.y,label:''}));

 const [name,setName]=useState(initialName);
 const [teamId,setTeamId]=useState(initialTeam);
 const [slots,setSlots]=useState(initialSlots);
 const [selected,setSelected]=useState(null);
 const [members,setMembers]=useState([]);
 const [kaderFilter,setKaderFilter]=useState('alle');
 const [saved,setSaved]=useState(()=>snapshotOf({name:initialName,teamId:initialTeam,formation,slots:initialSlots}));
 const [saving,setSaving]=useState(false);
 const [sharing,setSharing]=useState(false);
 const drag=useRef(null);
 const svg=useRef(null);

 const current=useMemo(()=>snapshotOf({name,teamId,formation,slots}),[name,teamId,formation,slots]);
 const dirty=current!==saved;
 const team=teams.find(entry=>entry.id===teamId)||null;
 const teamName=team?.name||'';
 const selectedSlot=selected===null?null:slots[selected]||null;
 const showRoster=Boolean(teamId)&&members.length>0&&selected!==null;
 // Zugesagte Spieler stehen oben; die übrigen behalten ihre Reihenfolge. Der
 // Status erscheint als Vermerk hinter dem Namen, der Optionswert bleibt der Name.
 const istZugesagt=member=>member.response==='accepted';
 const sortierteMitglieder=useMemo(()=>[...members].sort((a,b)=>Number(istZugesagt(b))-Number(istZugesagt(a))),[members]);
 const kaderMembers=kaderFilter==='zugesagt'?sortierteMitglieder.filter(istZugesagt):sortierteMitglieder;
 const mitgliedLabel=member=>{const text=RESPONSE_LABELS[member.response];return text?member.name+' · '+text.toLowerCase():member.name};

 // Kader der gewählten Mannschaft laden. Fehler leeren den Kader still und
 // melden sich nur als Toast, damit die freie Bezeichnung nutzbar bleibt.
 useEffect(()=>{
  if(!teamId){setMembers([]);return}
  let active=true;
  setMembers([]);
  apiFetch('/api/teams/roster?teamId='+encodeURIComponent(teamId),{workspaceId})
   .then(data=>{
    if(!active)return;
    const list=Array.isArray(data?.members)?data.members:[];
    setMembers(list.filter(member=>member&&!member.deleted&&typeof member.name==='string'&&member.name.trim()));
   })
   .catch(error=>{
    if(!active)return;
    setMembers([]);
    notify.error(error?.message||'Der Kader konnte nicht geladen werden.');
   });
  return ()=>{active=false};
 },[teamId,workspaceId]);

 function pointOf(event){
  const element=svg.current;
  if(!element)return null;
  const rect=element.getBoundingClientRect();
  if(!rect.width||!rect.height)return null;
  const scale=Math.min(rect.width/280,rect.height/440);
  const offsetX=(rect.width-280*scale)/2,offsetY=(rect.height-440*scale)/2;
  const px=(event.clientX-rect.left-offsetX)/scale,py=(event.clientY-rect.top-offsetY)/scale;
  const x=Math.round(((420-py)/400)*100),y=Math.round(((px-20)/240)*100);
  return {x:Math.max(0,Math.min(100,x)),y:Math.max(0,Math.min(100,y))};
 }

 function down(event,index){
  if(event.pointerType==='mouse'&&event.button!==0)return;
  const element=event.currentTarget;
  const slot=slots[index];
  if(!slot)return;
  drag.current={
   index,
   element,
   startX:Number(event.clientX)||0,
   startY:Number(event.clientY)||0,
   startPoint:pointOf(event),
   startSlot:{x:slot.x,y:slot.y},
   moved:false,
  };
  element?.setPointerCapture?.(event.pointerId);
 }

 function move(event){
  const active=drag.current;
  if(!active)return;
  const dx=(Number(event.clientX)||0)-active.startX;
  const dy=(Number(event.clientY)||0)-active.startY;
  // Erst ab sechs Bildschirmpixeln gilt die Geste als Ziehen; Fingerzittern
  // beim Tippen verschiebt keinen Platz.
  if(!active.moved){
   if(Math.hypot(dx,dy)<6)return;
   active.moved=true;
  }
  const point=pointOf(event);
  if(!point||!active.startPoint)return;
  // Verschiebung als Delta zum Startpunkt, damit der Platz beim Überschreiten
  // der Schwelle nicht auf den Berührpunkt springt.
  const x=Math.max(0,Math.min(100,Math.round(active.startSlot.x+(point.x-active.startPoint.x))));
  const y=Math.max(0,Math.min(100,Math.round(active.startSlot.y+(point.y-active.startPoint.y))));
  setSlots(currentSlots=>{
   const slot=currentSlots[active.index];
   if(!slot||(slot.x===x&&slot.y===y))return currentSlots;
   return currentSlots.map((entry,index)=>index===active.index?{...entry,x,y}:entry);
  });
 }

 function up(event){
  const active=drag.current;
  if(!active)return;
  drag.current=null;
  try{active.element?.releasePointerCapture?.(event.pointerId)}catch{}
  if(!active.moved)setSelected(active.index);
 }

 function changeTeam(next){
  setTeamId(next);
  setMembers([]);
 }

 function changeLabel(value){
  if(selected===null)return;
  const label=typeof value==='string'?value.slice(0,SLOT_LABEL_MAX):'';
  setSlots(currentSlots=>currentSlots.map((slot,index)=>index===selected?{...slot,label}:slot));
 }

 function exportSvg(){
  const title=name.trim()||'Aufstellung';
  const subtitle=[teamName,new Date().toLocaleDateString('de-DE')].filter(Boolean).join(' · ');
  return lineupSvg({title,subtitle,slots});
 }

 async function save(){
  if(saving)return;
  const normalized=normalizeLineupInput({name,teamId:teamId||null,formation,slots});
  if(!normalized.ok){notify.error(normalized.error);return}
  const value=normalized.value;
  setSaving(true);
  try{
   const data=await apiFetch('/api/tactics/lineups',{
    workspaceId,
    method:initial?.id?'PUT':'POST',
    body:{...(initial?.id?{id:initial.id}:{}),name:value.name,teamId:value.teamId,formation:value.formation,slots:value.slots},
   });
   // Während des Speicherns getippte Namen stehen lassen; nur unveränderte
   // Eingaben auf den getrimmten Wert bringen.
   setName(current=>current.trim()===value.name?value.name:current);
   setSaved(snapshotOf(value));
   notify.success('Aufstellung gespeichert.');
   onSaved?.(data.lineup);
  }catch(error){
   notify.error(error?.message||'Die Aufstellung konnte nicht gespeichert werden.');
  }finally{setSaving(false)}
 }

 async function share(){
  if(sharing)return;
  setSharing(true);
  try{
   const result=await sharePng(exportSvg(),tacticFilename(name.trim()||'Aufstellung'));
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
   <h2 className="font-display text-2xl font-semibold leading-tight">{initial?.id?'Aufstellung bearbeiten':'Neue Aufstellung'}</h2>

   <div>
    <Label htmlFor="lineup-name" className="mb-1.5">Name</Label>
    <Input id="lineup-name" className="min-h-11" value={name} maxLength={80} placeholder="Zum Beispiel Startelf Spieltag 12" onChange={e=>setName(e.target.value)}/>
   </div>

   <div>
    <Label htmlFor="lineup-team" className="mb-1.5">Mannschaft</Label>
    <NativeSelect id="lineup-team" className="min-h-11" value={teamId} onChange={e=>changeTeam(e.target.value)}>
     <option value="">Keine Mannschaft</option>
     {teamId&&!team&&<option value={teamId}>Unbekannte Mannschaft</option>}
     {teams.map(entry=><option key={entry.id} value={entry.id}>{entry.name}</option>)}
    </NativeSelect>
   </div>

   <div className="relative mx-auto w-full max-w-[24rem] overflow-hidden rounded-lg border border-border">
    <svg ref={svg} viewBox="0 0 280 440" role="img" aria-label="Spielfeld Aufstellung" className="block h-auto w-full touch-none select-none" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
     <rect width="280" height="440" rx="10" fill="#0b2f1f"/>
     <rect x="20" y="20" width="240" height="400" fill="none" stroke="#c6f24e" strokeOpacity=".7"/>
     <line x1="20" y1="220" x2="260" y2="220" stroke="#c6f24e" strokeOpacity=".55" strokeWidth="1.5"/>
     <circle cx="140" cy="220" r="34" fill="none" stroke="#c6f24e" strokeOpacity=".55"/>
     {slots.map((slot,index)=>{
      const x=20+slot.y*2.4,y=420-slot.x*4,chosen=index===selected;
      return <g key={index} onPointerDown={event=>down(event,index)}>
       <circle cx={x} cy={y} r="17" fill="transparent" data-slot-hit={index}/>
       {chosen&&<circle cx={x} cy={y} r="17" fill="none" stroke="#c6f24e" strokeWidth="2" strokeDasharray="3 3"/>}
       <circle cx={x} cy={y} r="12" fill="#ffffff"/>
       {slot.label&&<text x={x} y={y+27} fill="white" stroke="#0b2f1f" strokeWidth="3" paintOrder="stroke" textAnchor="middle" fontSize="9">{slot.label}</text>}
      </g>;
     })}
    </svg>
   </div>
   <p className="text-xs text-muted-foreground">Plätze per Ziehen verschieben. Tippen wählt einen Platz aus.</p>

   {selectedSlot&&<div className="space-y-2 rounded-lg border border-border bg-background/50 px-3.5 py-3">
    <p className="text-sm font-semibold">Platz {selected+1}</p>
    <div className="grid gap-3 sm:grid-cols-2">
     <div>
      <Label htmlFor="lineup-slot-label" className="mb-1.5">Bezeichnung</Label>
      <Input id="lineup-slot-label" className="min-h-11" value={selectedSlot.label} maxLength={SLOT_LABEL_MAX} placeholder="Zum Beispiel Sechser" onChange={e=>changeLabel(e.target.value)}/>
     </div>
     {showRoster&&<div>
      <Label htmlFor="lineup-slot-squad" className="mb-1.5">Aus Kader</Label>
      <div className="mb-2 flex gap-2" role="group" aria-label="Kaderfilter">
       {[['zugesagt','Zugesagt'],['alle','Alle']].map(([value,label])=><button key={value} type="button" aria-pressed={kaderFilter===value} onClick={()=>setKaderFilter(value)} className={cn('min-h-11 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',kaderFilter===value?'border-primary bg-primary text-primary-foreground':'border-border bg-card text-muted-foreground hover:bg-secondary')}>{label}</button>)}
      </div>
      <NativeSelect id="lineup-slot-squad" className="min-h-11" value="" onChange={e=>changeLabel(e.target.value)}>
       <option value="">Aus Kader wählen …</option>
       {kaderMembers.map((member,index)=><option key={member.userId||member.name+'-'+index} value={member.name}>{mitgliedLabel(member)}</option>)}
      </NativeSelect>
      {kaderFilter==='zugesagt'&&kaderMembers.length===0&&<p className="mt-1 text-xs text-muted-foreground">Niemand zugesagt</p>}
     </div>}
    </div>
    <p className="text-xs text-muted-foreground">Ohne Mannschaft bleibt nur die freie Bezeichnung. Aus dem Kader übernommene Namen werden auf 20 Zeichen gekürzt.</p>
   </div>}

   <div className="flex flex-wrap gap-2 border-t border-border pt-3.5">
    <Button type="button" className="min-h-11" disabled={saving} onClick={save}><Save/>Speichern</Button>
    <Button type="button" variant="outline" className="min-h-11" disabled={sharing} onClick={share}><Share2/>Teilen</Button>
    <Button type="button" variant="ghost" className="min-h-11" onClick={printBoard}><Printer/>Drucken</Button>
   </div>
  </Card>
 </div>;
}
