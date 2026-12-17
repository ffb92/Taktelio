import React,{useEffect,useRef,useState} from 'react';
import {CheckCircle2,CircleAlert,Info,X} from 'lucide-react';
import {cn} from '@/lib/utils';
import {clearToasts,dismiss,subscribe} from '@/lib/toast.js';

const ICONS={success:CheckCircle2,error:CircleAlert,info:Info};
// Zeit für das Ausblenden. Muss zur CSS-Animation passen.
const LEAVE_MS=170;

// Liegt einmal ganz oben in der App. Auf dem Handy sitzt die untere Navigation
// fest am Rand, deshalb halten die Meldungen dort Abstand; am Desktop stehen
// sie unten rechts. Eintreffende Meldungen gleiten kurz herein, entfernte
// gleiten aus, statt zu verschwinden.
export default function Toaster(){
 const [items,setItems]=useState([]);
 const timers=useRef(new Map());
 useEffect(()=>{
  const scheduleRemoval=id=>{
   if(timers.current.has(id))return;
   const timer=setTimeout(()=>{
    timers.current.delete(id);
    setItems(list=>list.filter(item=>item.id!==id));
   },LEAVE_MS);
   timer.unref?.();
   timers.current.set(id,timer);
  };
  const unsubscribe=subscribe(next=>{
   setItems(current=>{
    const nextIds=new Set(next.map(item=>item.id));
    // Meldungen, die wieder da sind, nicht mehr ausblenden.
    for(const id of nextIds){
     const timer=timers.current.get(id);
     if(timer){clearTimeout(timer);timers.current.delete(id)}
    }
    const leaving=current
     .filter(item=>!nextIds.has(item.id))
     .map(item=>item.leaving?item:{...item,leaving:true});
    for(const item of leaving)scheduleRemoval(item.id);
    const merged=next.map(item=>{
     const before=current.find(entry=>entry.id===item.id);
     // 'entering' nur beim ersten Erscheinen; spätere Renderings übernehmen
     // die Klasse unverändert und starten die Animation nicht erneut.
     return {...item,entering:before?before.entering:true,leaving:false};
    });
    return [...merged,...leaving];
   });
  });
  return()=>{
   unsubscribe();
   clearToasts();
   for(const timer of timers.current.values())clearTimeout(timer);
   timers.current.clear();
  };
 },[]);
 if(!items.length)return null;
 return <div aria-live="polite" aria-relevant="additions" className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-[max(1rem,env(safe-area-inset-right))] sm:w-[22rem] lg:bottom-6">
  {items.map(item=>{
   const Icon=ICONS[item.type]||Info;
   return <div key={item.id} role="status" className={cn('toast pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm shadow-[0_16px_40px_-14px_rgba(6,22,13,0.45)] backdrop-blur-md',
    item.leaving?'toast-leave pointer-events-none':item.entering?'toast-enter':'',
    item.type==='error'?'border-destructive/30 bg-destructive/10 text-foreground':'border-border bg-card/95 text-foreground')}>
    <Icon className={cn('mt-0.5 size-4 shrink-0',item.type==='error'?'text-destructive':item.type==='success'?'text-primary':'text-muted-foreground')}/>
    <span className="min-w-0 flex-1 leading-relaxed">{item.message}</span>
    <button type="button" onClick={()=>dismiss(item.id)} aria-label="Meldung schließen" className="-m-1 rounded-md p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
     <X className="size-3.5"/>
    </button>
   </div>;
  })}
 </div>;
}
