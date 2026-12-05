// Kurze Rückmeldungen unten rechts. Ein globaler Speicher, damit jede Ansicht
// und auch Hilfsfunktionen (etwa der Bild-Upload) Meldungen auslösen können,
// ohne dass eine Komponente sie durchreichen muss.
let items=[];
let nextId=1;
const listeners=new Set();
const timers=new Map();

function emit(){
 const snapshot=items.slice();
 for(const listener of listeners)listener(snapshot);
}

export function subscribe(listener){
 listeners.add(listener);
 listener(items.slice());
 return()=>listeners.delete(listener);
}

export function dismiss(id){
 const timer=timers.get(id);
 if(timer)clearTimeout(timer);
 timers.delete(id);
 items=items.filter(item=>item.id!==id);
 emit();
}

export function clearToasts(){
 for(const timer of timers.values())clearTimeout(timer);
 timers.clear();
 items=[];
 emit();
}

// duration 0 lässt die Meldung stehen, bis sie geschlossen wird.
export function toast(message,{type='success',duration=4500}={}){
 if(!message)return null;
 const id=nextId++;
 items=[...items,{id,message,type}];
 emit();
 // Höchstens drei gleichzeitig; ältere weichen, damit nichts den Bildschirm füllt.
 if(items.length>3)dismiss(items[0].id);
 if(duration>0){
  const timer=setTimeout(()=>dismiss(id),duration);
  // In Node-Tests soll ein offener Timer den Lauf nicht festhalten.
  timer.unref?.();
  timers.set(id,timer);
 }
 return id;
}

export const notify={
 success:(message,options)=>toast(message,{...options,type:'success'}),
 error:(message,options)=>toast(message,{...options,type:'error'}),
 info:(message,options)=>toast(message,{...options,type:'info'}),
};
