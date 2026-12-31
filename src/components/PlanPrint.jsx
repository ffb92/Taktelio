import {printPages} from '../lib/plan-print.js';
import {Diagram} from './Plan.jsx';

// Kompakte Druckansicht: vier Blöcke je Seite, je Block Nummer, Titel, Dauer,
// Skizze und zwei Zeilen Text. Keine Bedienelemente, nur Inhalt fürs Papier.
export default function PlanPrint({record}){
 const blocks=record?.plan?.blocks||[];
 const pages=printPages(blocks);
 const title=record?.plan?.title||'Trainingsplan';
 const criteria=record?.criteria;
 const meta=[criteria?.age,criteria?.players?`${criteria.players} Personen`:null,criteria?.minutes?`${criteria.minutes} Minuten`:null].filter(Boolean).join(' · ');
 return <div className="plan-print">
  {pages.map((page,pageIndex)=>{
   const offset=pages.slice(0,pageIndex).reduce((sum,entry)=>sum+entry.length,0);
   return <section key={pageIndex} className="plan-print-page">
    <header className="plan-print-head">
     <p className="plan-print-title">{title}</p>
     <p className="plan-print-meta">{meta?`${meta} · `:''}Seite {pageIndex+1} von {pages.length}</p>
    </header>
    <div className="space-y-3">
     {page.map((block,index)=>{
      const steps=(Array.isArray(block.steps)?block.steps:[]).filter(step=>String(step||'').trim()).slice(0,2);
      return <article key={index} className="plan-print-block">
       <div className="flex items-baseline gap-2 border-b border-border pb-1">
        <span className="font-display text-lg font-semibold leading-none tabular-nums">{offset+index+1}</span>
        <h2 className="min-w-0 flex-1 truncate font-display text-lg font-semibold leading-tight">{block.title}</h2>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{block.minutes} Minuten</span>
       </div>
       <div className={block.diagram?'mt-1.5 grid grid-cols-[minmax(0,30%)_minmax(0,1fr)] items-start gap-3':'mt-1.5 space-y-1 text-[13px] leading-snug'}>
        {block.diagram&&<div className="plan-print-diagram"><Diagram diagram={block.diagram}/></div>}
        <div className="space-y-1 text-[13px] leading-snug">
         {block.organization&&<p><span className="font-semibold">Aufbau: </span>{block.organization}</p>}
         {steps.length>0&&<ol className="list-decimal space-y-0.5 pl-4">
          {steps.map((step,i)=><li key={i}>{step}</li>)}
         </ol>}
        </div>
       </div>
      </article>;
     })}
    </div>
   </section>;
  })}
 </div>;
}
