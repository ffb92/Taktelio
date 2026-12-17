import React from 'react';
import {cn} from '@/lib/utils';

// Kleine, eigene Taktikbrett-Grafik für leere Zustände. Bewusst als
// Zeichnung statt als generisches Illustrationsbild.
export default function EmptyPitch({className}){
 return <svg viewBox="0 0 260 170" role="img" aria-label="Taktikbrett mit Spielzug" className={cn('h-auto w-full max-w-[13.5rem]',className)}>
  <rect width="260" height="170" rx="10" fill="#0b2a1c"/>
  <g fill="none" stroke="#c6f24e" strokeOpacity=".5" strokeWidth="1.2">
   <rect x="14" y="14" width="232" height="142" rx="2"/>
   <line x1="130" y1="14" x2="130" y2="156"/>
   <circle cx="130" cy="85" r="24"/>
   <rect x="14" y="58" width="26" height="54"/>
   <rect x="220" y="58" width="26" height="54"/>
  </g>
  <circle cx="130" cy="85" r="2" fill="#c6f24e" fillOpacity=".7"/>
  <path d="M62 118 C 92 100, 108 72, 142 58" fill="none" stroke="#c6f24e" strokeWidth="2" strokeDasharray="6 5" strokeLinecap="round"/>
  <path d="M142 58 l-10 1.5 M142 58 l-3.5 9.5" fill="none" stroke="#c6f24e" strokeWidth="2" strokeLinecap="round"/>
  <circle cx="62" cy="118" r="8" fill="#c6f24e"/>
  <circle cx="196" cy="112" r="8" fill="none" stroke="#ffffff" strokeOpacity=".9" strokeWidth="1.6"/>
  <circle cx="98" cy="52" r="8" fill="none" stroke="#ffffff" strokeOpacity=".9" strokeWidth="1.6"/>
  <path d="M110 136 l7 13 h-14 z" fill="#c6f24e" fillOpacity=".55"/>
  <path d="M178 40 l7 13 h-14 z" fill="#c6f24e" fillOpacity=".55"/>
  <circle cx="166" cy="140" r="4" fill="#ffffff" fillOpacity=".9"/>
 </svg>;
}
