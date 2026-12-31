import {createPortal} from 'react-dom';
import {printPages} from '../lib/plan-print.js';
import {Diagram} from './Plan.jsx';

// Kompakte Druckansicht: vier Blöcke je Seite, je Block Nummer, Titel, Dauer,
// Skizze und bis zu drei Ablaufschritte auf je einer Zeile. Ohne Aufbau,
// Material, Coaching und Leichter/Schwerer. Die Kürzung hält jeden Block
// gleich hoch, damit vier Blöcke samt Skizze auf eine Seite passen. Die Ansicht
// hängt per Portal direkt an body, damit #root im Druck ausgeblendet werden
// kann, ohne leere Folgeseiten zu erzeugen. Keine Bedienelemente.
export default function PlanPrint({record}){
 const blocks=record?.plan?.blocks||[];
 const pages=printPages(blocks);
 const title=record?.plan?.title||'Trainingsplan';
 const criteria=record?.criteria;
 const meta=[criteria?.age,criteria?.players?`${criteria.players} Personen`:null,criteria?.minutes?`${criteria.minutes} Minuten`:null].filter(Boolean).join(' · ');
 return createPortal(<div className="plan-print">
  {pages.map((page,pageIndex)=>{
   const offset=pages.slice(0,pageIndex).reduce((sum,entry)=>sum+entry.length,0);
   return <section key={pageIndex} className="plan-print-page">
    <header className="plan-print-head">
     <p className="plan-print-title">{title}</p>
     <p className="plan-print-meta">{meta?`${meta} · `:''}Seite {pageIndex+1} von {pages.length}</p>
    </header>
    <div className="space-y-3">
     {page.map((block,index)=>{
      const steps=(Array.isArray(block.steps)?block.steps:[]).filter(step=>String(step||'').trim()).slice(0,3);
      return <article key={index} className="plan-print-block">
       <div className="flex items-baseline gap-2 border-b border-border pb-1">
        <span className="font-display text-lg font-semibold leading-none tabular-nums">{offset+index+1}</span>
        <h2 className="min-w-0 flex-1 truncate font-display text-lg font-semibold leading-tight">{block.title}</h2>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{block.minutes} Minuten</span>
       </div>
       <div className={block.diagram?'mt-1.5 grid grid-cols-[minmax(0,30%)_minmax(0,1fr)] items-start gap-3':'mt-1.5 space-y-1 text-[13px] leading-snug'}>
        {block.diagram&&<div className="plan-print-diagram"><Diagram diagram={block.diagram} compact/></div>}
        <div className="space-y-1 text-[13px] leading-snug">
         {steps.length>0&&<ol className="space-y-0.5">
          {steps.map((step,i)=><li key={i} className="flex gap-1.5">
           <span className="shrink-0 font-semibold tabular-nums">{i+1}.</span>
           <span className="line-clamp-1 min-w-0 flex-1">{step}</span>
          </li>)}
         </ol>}
        </div>
       </div>
      </article>;
     })}
    </div>
   </section>;
  })}
 </div>,document.body);
}
