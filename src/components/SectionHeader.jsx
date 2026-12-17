import React from 'react';
import {cn} from '@/lib/utils';

// Einheitlicher Seitenkopf für Planen, Übungen und Einheiten.
// Auf dem Handy stehen Aktionen unter der Beschreibung, ab sm rechts daneben.
export default function SectionHeader({title,description,actions,className}){
 return <div className={cn('mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between',className)}>
  <div className="min-w-0">
   <h2 className="font-display text-[2.15rem] font-semibold leading-[0.95] tracking-[0.005em] sm:text-[2.55rem]">{title}</h2>
   {description&&<p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>}
  </div>
  {actions&&<div className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div>}
 </div>;
}
