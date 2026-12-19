import {useLayoutEffect, useRef, useState} from 'react';

// Gleitende Pille für Umschalter: misst den Knopf mit data-pill="" an der
// Position index und liefert seine Lage im Container. Der Container muss
// position: relative sein und die Knöpfe direkt enthalten. Wird neu gemessen,
// wenn sich die Breite ändert, etwa nach dem Laden der Schrift oder beim
// Drehen des Geräts.
export function useSlidingPill(index){
 const ref=useRef(null);
 const [rect,setRect]=useState(null);
 useLayoutEffect(()=>{
  const box=ref.current;
  if(!box)return;
  const measure=()=>{
   const active=box.querySelectorAll('[data-pill]')[index];
   if(!active){setRect(null);return}
   const next={x:active.offsetLeft,y:active.offsetTop,w:active.offsetWidth,h:active.offsetHeight};
   setRect(old=>old&&old.x===next.x&&old.y===next.y&&old.w===next.w&&old.h===next.h?old:next);
  };
  measure();
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);
  if(observer)observer.observe(box);
  window.addEventListener('resize',measure);
  document.fonts?.ready?.then(measure).catch(()=>{});
  return ()=>{observer?.disconnect();window.removeEventListener('resize',measure)};
 },[index]);
 return {ref,rect};
}
