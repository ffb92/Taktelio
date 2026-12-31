// Kompaktdruck des Trainingsplans: teilt die Blöcke in Seiten zu je vier.
// Reine Funktion ohne React, damit die Seitengrenzen einzeln prüfbar sind.
export function printPages(blocks,perPage=4){
 const list=Array.isArray(blocks)?blocks:[];
 const size=Math.max(1,Math.floor(perPage)||4);
 const pages=[];
 for(let i=0;i<list.length;i+=size)pages.push(list.slice(i,i+size));
 return pages;
}
