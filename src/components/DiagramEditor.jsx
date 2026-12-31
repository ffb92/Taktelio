import {useId,useRef,useState} from 'react';
import {MousePointer2,Trash2,Undo2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {NativeSelect} from '@/components/ui/native-select';
import {notify} from '../lib/toast.js';
import {addArrow,addObject,clearDrawing,moveObject,normalizeDiagram,removeArrow,removeObject,updateObject} from '../../shared/diagram-edit.mjs';
import {RESPONSE_LABELS} from '../../shared/events.mjs';
import {cn} from '@/lib/utils';

const TOOLS=[
 ['select','Auswahl'],
 ['player1','Spieler A'],
 ['player2','Spieler B'],
 ['cone','Hütchen'],
 ['goal','Tor'],
 ['ball','Ball'],
 ['pass','Pass'],
 ['run','Laufweg'],
];

function ToolGlyph({tool}){
 if(tool==='select')return <MousePointer2 className="size-4"/>;
 if(tool==='player1')return <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true"><circle cx="11" cy="8" r="5.5" fill="#ffffff" stroke="currentColor" strokeWidth="1.6"/></svg>;
 if(tool==='player2')return <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true"><circle cx="11" cy="8" r="5.5" fill="#c6f24e" stroke="currentColor" strokeWidth="1.6"/></svg>;
 if(tool==='cone')return <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true"><path d="M11 3 L17 13 H5 Z" fill="#c6f24e" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/></svg>;
 if(tool==='goal')return <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true"><rect x="4" y="5" width="14" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.8"/></svg>;
 if(tool==='ball')return <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true"><circle cx="11" cy="8" r="5" fill="#ffffff" stroke="currentColor" strokeWidth="1.6"/><circle cx="11" cy="8" r="1.5" fill="currentColor"/></svg>;
 const dashed=tool==='pass';
 return <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true"><line x1="3" y1="8" x2="15" y2="8" stroke="currentColor" strokeWidth="1.8" strokeDasharray={dashed?'3 2.5':undefined}/><path d="M13 4.5 L18 8 L13 11.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}

// Zeichnet auf einem Spielfeld im selben Datenmodell wie der Planvertrag.
// Auf dem Handy legt man per Tippen ab; Ziehen funktioniert mit Touch.
export default function DiagramEditor({value,onChange,captionLabel='Bildunterschrift',className='',showCaption=true,kader=[],zugesagt=[],antworten={}}){
 const diagram=normalizeDiagram(value);
 const kaderNames=Array.from(new Set((Array.isArray(kader)?kader:[]).filter(name=>typeof name==='string'&&name.trim()).map(name=>name.trim().slice(0,20))));
 const zugesagtNames=Array.from(new Set((Array.isArray(zugesagt)?zugesagt:[]).filter(name=>typeof name==='string'&&name.trim()).map(name=>name.trim().slice(0,20))));
 // Rückmeldestatus je Name (aus dem Kader geladen); fehlt er, gilt nur die Zusagenliste.
 const statusByName=new Map(Object.entries(antworten&&typeof antworten==='object'&&!Array.isArray(antworten)?antworten:{}).filter(([name,status])=>typeof name==='string'&&typeof status==='string').map(([name,status])=>[name.trim().slice(0,20),status]));
 const istZugesagt=name=>zugesagtNames.includes(name)||statusByName.get(name)==='accepted';
 // Zugesagte stehen oben; die übrigen behalten ihre Reihenfolge.
 const sortierteNamen=[...kaderNames].sort((a,b)=>Number(istZugesagt(b))-Number(istZugesagt(a)));
 const statusLabel=name=>{const status=statusByName.get(name)||(zugesagtNames.includes(name)?'accepted':null);const text=status?RESPONSE_LABELS[status]:'';return text?name+' · '+text.toLowerCase():name};
 const [tool,setTool]=useState('select');
 const [kaderFilter,setKaderFilter]=useState('alle');
 const [selected,setSelected]=useState(null);
 const [pending,setPending]=useState(null);
 const [canUndo,setCanUndo]=useState(false);
 const history=useRef([]);
 const drag=useRef(null);
 const svg=useRef(null);
 const marker=useId().replaceAll(':','');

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

 function hitTest(point){
  let best=-1,bestDistance=13;
  diagram.objects.forEach((object,index)=>{
   const distance=Math.hypot((point.y-object.y)*2.4,(point.x-object.x)*4);
   if(distance<bestDistance){best=index;bestDistance=distance}
  });
  return best;
 }

 function change(next){
  if(!next)return;
  if(history.current.length>=30)history.current.shift();
  history.current.push(normalizeDiagram(diagram));
  setCanUndo(true);
  onChange?.(next);
 }

 function undo(){
  const last=history.current.pop();
  if(last===undefined)return;
  setCanUndo(history.current.length>0);
  onChange?.(last);
 }

 function down(event){
  if(event.pointerType==='mouse'&&event.button!==0)return;
  const point=pointOf(event);
  if(!point)return;
  if(tool==='select'){
   const index=hitTest(point);
   setSelected(index>=0?index:null);
   if(index>=0){drag.current={index};event.currentTarget.setPointerCapture?.(event.pointerId)}
   return;
  }
  if(tool==='pass'||tool==='run'){
   if(!pending){setPending({...point,kind:tool});return}
   const next=addArrow(diagram,pending,point,tool);
   if(next.arrows.length===diagram.arrows.length)notify.error('Mehr als 20 Pfeile sind nicht vorgesehen.');
   else change(next);
   setPending(null);
   return;
  }
  const kind=tool==='cone'?'cone':tool==='goal'?'goal':tool==='ball'?'ball':'player';
  const team=tool==='player2'?2:tool==='player1'?1:0;
  const next=addObject(diagram,{...point,kind,team});
  if(next.objects.length===diagram.objects.length)return notify.error('Mehr als 60 Objekte sind nicht vorgesehen.');
  change(next);
  setSelected(next.objects.length-1);
 }

 function move(event){
  if(!drag.current)return;
  const point=pointOf(event);
  if(!point)return;
  change(moveObject(diagram,drag.current.index,point.x,point.y));
 }

 function up(event){
  if(drag.current){
   drag.current=null;
   try{event.currentTarget.releasePointerCapture?.(event.pointerId)}catch{}
  }
 }

 const selectedObject=selected===null?null:diagram.objects[selected];
 const kaderOptions=kaderFilter==='zugesagt'?sortierteNamen.filter(istZugesagt):sortierteNamen;

 return <div className={cn('space-y-2',className)}>
  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Werkzeug">
   {TOOLS.map(([id,label])=><button key={id} type="button" aria-pressed={tool===id} onClick={()=>{setTool(id);setPending(null)}} className={cn('flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1 text-[10px] font-medium leading-tight transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',tool===id?'border-primary bg-primary text-primary-foreground':'border-border bg-card text-muted-foreground hover:bg-secondary')} aria-label={label} title={label}><ToolGlyph tool={id}/><span>{label}</span></button>)}
  </div>

  <div className="relative mx-auto w-full max-w-[24rem] overflow-hidden rounded-lg border border-border">
   <svg ref={svg} viewBox="0 0 280 440" role="img" aria-label="Spielfeld zum Zeichnen" className="block h-auto w-full touch-none select-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
    <defs><marker id={marker} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7" fill="white"/></marker></defs>
    <rect width="280" height="440" rx="10" fill="#0b2f1f"/>
    <rect x="20" y="20" width="240" height="400" fill="none" stroke="#c6f24e" strokeOpacity=".7"/>
    <line x1="20" y1="220" x2="260" y2="220" stroke="#c6f24e" strokeOpacity=".55" strokeWidth="1.5"/>
    <circle cx="140" cy="220" r="34" fill="none" stroke="#c6f24e" strokeOpacity=".55"/>
    {diagram.arrows.map((arrow,index)=><line key={'a'+index} x1={20+arrow.y1*2.4} y1={420-arrow.x1*4} x2={20+arrow.y2*2.4} y2={420-arrow.x2*4} stroke="white" strokeWidth="2" strokeDasharray={arrow.kind==='pass'?'6 4':undefined} markerEnd={'url(#'+marker+')'}/>)}
    {diagram.objects.map((object,index)=>{
     const x=20+object.y*2.4,y=420-object.x*4,chosen=index===selected;
     return <g key={index}>
      {chosen&&<circle cx={x} cy={y} r="15" fill="none" stroke="#c6f24e" strokeWidth="2" strokeDasharray="3 3"/>}
      {object.kind==='cone'?<path d={'M'+x+' '+(y-7)+'l7 14h-14z'} fill="#c6f24e"/>:object.kind==='goal'?<rect x={x-10} y={y-5} width="20" height="10" fill="none" stroke="#0b1220" strokeWidth="1.8"/>:<circle cx={x} cy={y} r={object.kind==='ball'?4:10} fill={object.team===2?'#c6f24e':object.team===1?'#ffffff':'white'} stroke={object.kind==='ball'?'#0b1220':undefined} strokeWidth={object.kind==='ball'?1.8:undefined}/>}
      {object.label&&<text x={x} y={y+24} fill="white" stroke="#0b2f1f" strokeWidth="3" paintOrder="stroke" textAnchor="middle" fontSize="9">{object.label}</text>}
     </g>;
    })}
    {pending&&<circle cx={20+pending.y*2.4} cy={420-pending.x*4} r="6" fill="none" stroke="#c6f24e" strokeWidth="2"/>}
   </svg>
  </div>

  <div className="flex flex-wrap items-center justify-between gap-2">
   <p className="text-xs text-muted-foreground">{diagram.objects.length}/60 Objekte · {diagram.arrows.length}/20 Pfeile</p>
   <div className="flex gap-2">
    <Button type="button" variant="ghost" size="xs" className="min-h-11" disabled={!canUndo} aria-label="Rückgängig" onClick={undo}><Undo2/>Rückgängig</Button>
    <Button type="button" variant="ghost" size="xs" className="min-h-11" disabled={!diagram.arrows.length} onClick={()=>change(removeArrow(diagram,diagram.arrows.length-1))}><Undo2/>Pfeil zurück</Button>
    <Button type="button" variant="ghost" size="xs" className="min-h-11 text-destructive hover:text-destructive" disabled={!diagram.objects.length&&!diagram.arrows.length} onClick={()=>{if(confirm('Zeichnung vollständig löschen?'))change(clearDrawing(diagram))}}><Trash2/>Leeren</Button>
   </div>
  </div>

  {selectedObject&&<div className="space-y-2 rounded-lg border border-border bg-background/50 px-3.5 py-3">
   <div className="grid grid-cols-2 gap-2">
    <div><Label htmlFor="diagram-label" className="mb-1">Beschriftung</Label><Input id="diagram-label" className="min-h-11" value={selectedObject.label} maxLength={20} onChange={e=>change(updateObject(diagram,selected,{label:e.target.value}))}/></div>
    <div><Label htmlFor="diagram-kind" className="mb-1">Art</Label><NativeSelect id="diagram-kind" className="min-h-11" value={selectedObject.kind} onChange={e=>change(updateObject(diagram,selected,{kind:e.target.value}))}>
     <option value="player">Spieler</option><option value="cone">Hütchen</option><option value="goal">Tor</option><option value="ball">Ball</option>
    </NativeSelect></div>
    {selectedObject.kind==='player'&&<div className="col-span-2"><Label htmlFor="diagram-team" className="mb-1">Mannschaft</Label><NativeSelect id="diagram-team" className="min-h-11" value={selectedObject.team} onChange={e=>change(updateObject(diagram,selected,{team:+e.target.value}))}><option value={1}>A (weiß)</option><option value={2}>B (grün)</option></NativeSelect></div>}
    {selectedObject.kind==='player'&&selectedObject.team===1&&kaderNames.length>0&&<div className="col-span-2"><Label htmlFor="diagram-kader" className="mb-1">Aus Kader</Label><div className="mb-2 flex gap-2" role="group" aria-label="Kaderfilter">{[['zugesagt','Zugesagt'],['alle','Alle']].map(([filter,label])=><button key={filter} type="button" aria-pressed={kaderFilter===filter} onClick={()=>setKaderFilter(filter)} className={cn('min-h-11 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',kaderFilter===filter?'border-primary bg-primary text-primary-foreground':'border-border bg-card text-muted-foreground hover:bg-secondary')}>{label}</button>)}</div><NativeSelect id="diagram-kader" className="min-h-11" value={kaderOptions.includes(selectedObject.label)?selectedObject.label:''} onChange={e=>{if(e.target.value)change(updateObject(diagram,selected,{label:e.target.value}))}}><option value="">Aus Kader wählen …</option>{kaderOptions.map((name,index)=><option key={name+'-'+index} value={name}>{statusLabel(name)}</option>)}</NativeSelect>{kaderFilter==='zugesagt'&&kaderOptions.length===0&&<p className="mt-1 text-xs text-muted-foreground">Niemand zugesagt</p>}</div>}
   </div>
   <Button type="button" variant="ghost" size="xs" className="min-h-11 text-destructive hover:text-destructive" onClick={()=>{change(removeObject(diagram,selected));setSelected(null)}}><Trash2/>Objekt entfernen</Button>
  </div>}

  {showCaption&&<div>
   <Label htmlFor="diagram-caption" className="mb-1">{captionLabel}</Label>
   <Input id="diagram-caption" className="min-h-11" value={diagram.caption} maxLength={2000} placeholder="Zum Beispiel 6 gegen 2 im Feld" onChange={e=>change({...diagram,caption:e.target.value})}/>
  </div>}
 </div>;
}
