import {useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {CASH_KIND_LABELS,CASH_STATUS_LABELS,cashBalance,formatEuro,todayBerlinDate} from '../../shared/cash.mjs';
import {formatDateGerman as formatDate} from '../../shared/format-date.mjs';

function money(cents){
 return formatEuro(typeof cents==='number'&&Number.isFinite(cents)?cents:0);
}

function statusLabel(status){
 return typeof status==='string'&&Object.hasOwn(CASH_STATUS_LABELS,status)?CASH_STATUS_LABELS[status]:status||'';
}

function kindLabel(kind){
 return typeof kind==='string'&&Object.hasOwn(CASH_KIND_LABELS,kind)?CASH_KIND_LABELS[kind]:kind||'';
}

// Inhalt des Kassenberichts: Kopf, Tabelle der Beitraege mit Zahlungsstand je
// Spieler, Tabelle der Strafen, Tabelle der Ein-/Ausgaben und Abschluss mit den
// Summen. Als eigene Funktion exportiert, weil Portale in renderToStaticMarkup
// nicht erscheinen und der Test dieses Markup direkt pruefen kann.
export function CashReportMarkup({report}){
 const teamName=report?.teamName||'Mannschaft';
 const season=typeof report?.season==='string'?report.season.trim():'';
 const fees=Array.isArray(report?.fees)?report.fees:[];
 const entries=Array.isArray(report?.entries)?report.entries:[];
 const penalties=Array.isArray(report?.penalties)?report.penalties:[];
 const stand=report?.stand||{};
 const paidCents=Number.isFinite(stand.paidCents)?stand.paidCents:0;
 const incomeCents=Number.isFinite(stand.incomeCents)?stand.incomeCents:0;
 const expenseCents=Number.isFinite(stand.expenseCents)?stand.expenseCents:0;
 const penaltyPaidCents=Number.isFinite(stand.penaltyPaidCents)
  ?stand.penaltyPaidCents
  :penalties.reduce((sum,penalty)=>penalty?.status==='paid'&&Number.isFinite(penalty?.amountCents)?sum+penalty.amountCents:sum,0);
 const balanceCents=Number.isFinite(stand.balanceCents)
  ?stand.balanceCents
  :cashBalance({paidCents,penaltyPaidCents,incomeCents,expenseCents});
 const today=formatDate(todayBerlinDate());

 const feeRows=[];
 fees.forEach((fee,feeIndex)=>{
  const title=fee?.title??'';
  const amount=money(fee?.amountCents);
  const charges=Array.isArray(fee?.charges)?fee.charges:[];
  if(charges.length===0){
   feeRows.push(<tr key={`fee-${fee?.id||feeIndex}`}>
    <td>{title}</td><td>Keine Spieler im Kader</td><td className="cash-print-amount">{amount}</td><td></td><td></td>
   </tr>);
   return;
  }
  charges.forEach((charge,chargeIndex)=>{
   feeRows.push(<tr key={`${fee?.id||feeIndex}-${charge?.userId||chargeIndex}`}>
    <td>{title}</td>
    <td>{charge?.name??''}</td>
    <td className="cash-print-amount">{amount}</td>
    <td>{statusLabel(charge?.status)}</td>
    <td>{formatDate(charge?.paidOn)}</td>
   </tr>);
  });
 });

 const penaltyRows=penalties.map((penalty,index)=><tr key={penalty?.id||index}>
  <td>{penalty?.title??''}</td>
  <td>{penalty?.name??''}</td>
  <td>{statusLabel(penalty?.status)}</td>
  <td>{formatDate(penalty?.paidOn)}</td>
  <td className="cash-print-amount">{money(penalty?.amountCents)}</td>
 </tr>);

 return <div className="cash-print">
  <header className="cash-print-head">
   <p className="cash-print-team">{teamName}</p>
   <h1 className="cash-print-title">Kassenbericht</h1>
   <p className="cash-print-meta">{season?`Saison ${season}`:'Alle Saisons'} · Stand {today}</p>
  </header>

  <section className="cash-print-section">
   <h2 className="cash-print-subtitle">Beiträge</h2>
   {fees.length===0
    ?<p className="cash-print-empty">Keine Beiträge.</p>
    :<table className="cash-print-table">
      <thead>
       <tr><th>Beitrag</th><th>Spieler</th><th>Betrag</th><th>Status</th><th>Bezahlt am</th></tr>
      </thead>
      <tbody>{feeRows}</tbody>
     </table>}
  </section>

  <section className="cash-print-section">
   <h2 className="cash-print-subtitle">Strafen</h2>
   {penalties.length===0
    ?<p className="cash-print-empty">Keine Strafen.</p>
    :<table className="cash-print-table">
      <thead>
       <tr><th>Titel</th><th>Spieler</th><th>Status</th><th>Bezahlt am</th><th>Betrag</th></tr>
      </thead>
      <tbody>{penaltyRows}</tbody>
     </table>}
  </section>

  <section className="cash-print-section">
   <h2 className="cash-print-subtitle">Ein-/Ausgaben</h2>
   {entries.length===0
    ?<p className="cash-print-empty">Keine Ein-/Ausgaben.</p>
    :<table className="cash-print-table">
      <thead>
       <tr><th>Datum</th><th>Art</th><th>Beschreibung</th><th>Betrag</th></tr>
      </thead>
      <tbody>
       {entries.map((entry,index)=><tr key={entry?.id||index}>
        <td>{formatDate(entry?.entryDate)}</td>
        <td>{kindLabel(entry?.kind)}</td>
        <td>{entry?.description??''}</td>
        <td className="cash-print-amount">{money(entry?.amountCents)}</td>
       </tr>)}
      </tbody>
     </table>}
  </section>

  <section className="cash-print-section">
   <h2 className="cash-print-subtitle">Abschluss</h2>
   <table className="cash-print-table cash-print-summary">
    <tbody>
     <tr><th scope="row">Beiträge bezahlt</th><td className="cash-print-amount">{money(paidCents)}</td></tr>
     <tr><th scope="row">Strafen bezahlt</th><td className="cash-print-amount">{money(penaltyPaidCents)}</td></tr>
     <tr><th scope="row">Einnahmen</th><td className="cash-print-amount">{money(incomeCents)}</td></tr>
     <tr><th scope="row">Ausgaben</th><td className="cash-print-amount">{money(expenseCents)}</td></tr>
     <tr><th scope="row">Kassenstand</th><td className="cash-print-amount">{money(balanceCents)}</td></tr>
    </tbody>
   </table>
  </section>
 </div>;
}

// Druckansicht: haengt wie PlanPrint per Portal direkt an body, damit #root
// im Druck ausgeblendet werden kann. Druckt nach dem Mount und meldet sich
// nach afterprint oder spaetestens nach 2000 ms ab.
export default function CashReportPrint({report,onDone}){
 const onDoneRef=useRef(onDone);
 onDoneRef.current=onDone;
 useEffect(()=>{
  let finished=false;
  const finish=()=>{
   if(finished)return;
   finished=true;
   clearTimeout(timer);
   window.removeEventListener?.('afterprint',finish);
   onDoneRef.current?.();
  };
  const timer=setTimeout(finish,2000);
  window.addEventListener?.('afterprint',finish);
  window.print?.();
  return()=>{
   finished=true;
   clearTimeout(timer);
   window.removeEventListener?.('afterprint',finish);
  };
 },[]);
 return createPortal(<CashReportMarkup report={report}/>,document.body);
}
