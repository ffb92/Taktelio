// Diagramm bearbeiten: gleiche Struktur wie im Planvertrag.
// objects: {x,y,label,kind,team} · arrows: {x1,y1,x2,y2,kind}
// Koordinaten 0–100, ganzzahlig. Grenzen wie im Vertrag: 60 Objekte, 20 Pfeile.
export const EMPTY_DIAGRAM={caption:'',objects:[],arrows:[]};
export const MAX_OBJECTS=60;
export const MAX_ARROWS=20;

const clamp=value=>Math.max(0,Math.min(100,Math.round(Number(value)||0)));

export function emptyDiagram(){return {caption:'',objects:[],arrows:[]}}

export function normalizeDiagram(diagram){
 const source=diagram&&typeof diagram==='object'?diagram:EMPTY_DIAGRAM;
 const objects=Array.isArray(source.objects)?source.objects.slice(0,MAX_OBJECTS).map(object=>({
  x:clamp(object?.x),y:clamp(object?.y),
  label:typeof object?.label==='string'?object.label.slice(0,20):'',
  kind:['player','cone','goal','ball'].includes(object?.kind)?object.kind:'player',
  team:[0,1,2].includes(object?.team)?object.team:0,
 })):[];
 const arrows=Array.isArray(source.arrows)?source.arrows.slice(0,MAX_ARROWS).map(arrow=>({
  x1:clamp(arrow?.x1),y1:clamp(arrow?.y1),x2:clamp(arrow?.x2),y2:clamp(arrow?.y2),
  kind:arrow?.kind==='run'?'run':'pass',
 })):[];
 return {caption:typeof source.caption==='string'?source.caption.slice(0,2000):'',objects,arrows};
}

// Der Standardname neuer Objekte hilft beim Zählen; er bleibt editierbar.
export function defaultLabel(kind,team,objects){
 if(kind!=='player')return '';
 const same=objects.filter(object=>object.kind==='player'&&object.team===team).length;
 return String(same+1);
}

export function addObject(diagram,{x,y,kind='player',team=0,label}){
 const next=normalizeDiagram(diagram);
 if(next.objects.length>=MAX_OBJECTS)return next;
 const object={x:clamp(x),y:clamp(y),kind:['player','cone','goal','ball'].includes(kind)?kind:'player',team:[0,1,2].includes(team)?team:0,label:''};
 if(typeof label==='string')object.label=label.slice(0,20);
 else object.label=defaultLabel(object.kind,object.team,next.objects);
 return {...next,objects:[...next.objects,object]};
}

export function moveObject(diagram,index,x,y){
 const next=normalizeDiagram(diagram);
 if(index<0||index>=next.objects.length)return next;
 return {...next,objects:next.objects.map((object,n)=>n===index?{...object,x:clamp(x),y:clamp(y)}:object)};
}

export function updateObject(diagram,index,patch){
 const next=normalizeDiagram(diagram);
 if(index<0||index>=next.objects.length)return next;
 return {...next,objects:next.objects.map((object,n)=>n===index?{
  ...object,
  ...(patch.label!==undefined?{label:String(patch.label).slice(0,20)}:{}),
  ...(patch.kind!==undefined&&['player','cone','goal','ball'].includes(patch.kind)?{kind:patch.kind}:{}),
  ...(patch.team!==undefined&&[0,1,2].includes(patch.team)?{team:patch.team}:{}),
 }:object)};
}

export function removeObject(diagram,index){
 const next=normalizeDiagram(diagram);
 if(index<0||index>=next.objects.length)return next;
 return {...next,objects:next.objects.filter((_,n)=>n!==index)};
}

export function addArrow(diagram,start,end,kind='pass'){
 const next=normalizeDiagram(diagram);
 if(next.arrows.length>=MAX_ARROWS)return next;
 const arrow={x1:clamp(start.x),y1:clamp(start.y),x2:clamp(end.x),y2:clamp(end.y),kind:kind==='run'?'run':'pass'};
 return {...next,arrows:[...next.arrows,arrow]};
}

export function removeArrow(diagram,index){
 const next=normalizeDiagram(diagram);
 if(index<0||index>=next.arrows.length)return next;
 return {...next,arrows:next.arrows.filter((_,n)=>n!==index)};
}

export function clearDrawing(diagram){
 const next=normalizeDiagram(diagram);
 return {...next,objects:[],arrows:[]};
}
