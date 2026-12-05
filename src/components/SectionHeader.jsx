import React from 'react';
import {cn} from '@/lib/utils';

// Einheitlicher Seitenkopf für Planen, Übungen und Einheiten.
// Auf dem Handy stehen Aktionen unter der Beschreibung, ab sm rechts daneben.
export default function SectionHeader({eyebrow,title,description,actions,className}){
 return <div className={cn('mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between',className)}>
  <div className="min-w-0">
   <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{eyebrow}</p>
   <h2 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h2>
   {description&&<p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>}
  </div>
  {actions&&<div className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div>}
 </div>;
}
