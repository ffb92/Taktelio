// Export der Scouting-Detailansicht: eigenständiges SVG für ein Spielerprofil
// mit allen gesetzten Feldern und Notizen. Teilen und Drucken laufen über
// sharePng/printSvg aus tactic-export.js.
import {SCOUTING_FOOT_LABELS,SCOUTING_STATUS_LABELS} from '../../shared/scouting.mjs';
import {tacticFilename} from './tactic-export.js';

const VIEW_WIDTH=640;
const OUTPUT_WIDTH=1280;
const FONT='Arial, Helvetica, sans-serif';
const COLORS={background:'#08261a',lime:'#c6f24e',text:'#ffffff',muted:'#b9c7c0'};
const PAD_X=56;
const VALUE_X=170;
const VALUE_MAX_CHARS=54;
const NOTE_MAX_CHARS=74;
const ROW_HEIGHT=24;
const NOTE_LINE_HEIGHT=19;
const NOTE_GAP=14;
const BOTTOM_PADDING=32;
const MIN_HEIGHT=140;

const escapeXml=value=>String(value??'')
 .replace(/&/g,'&amp;')
 .replace(/</g,'&lt;')
 .replace(/>/g,'&gt;')
 .replace(/"/g,'&quot;')
 .replace(/'/g,'&apos;');

const textOf=value=>value==null?'':String(value).trim();

// Umbruch an Leerzeichen, harte Woerter an der Zeichengrenze trennen,
// Zeilenumbrueche als Absaetze erhalten (leere Zeile = Abstand).
function wrapText(value,maxChars){
 const paragraphs=String(value??'').replace(/\r\n?/g,'\n').split('\n');
 const lines=[];
 for(const paragraph of paragraphs){
  const words=paragraph.split(/[ \t]+/).filter(Boolean);
  if(words.length===0){lines.push('');continue}
  let current='';
  for(const word of words){
   if(current&&current.length+1+word.length<=maxChars){current+=' '+word;continue}
   if(current){lines.push(current);current=''}
   let rest=word;
   while(rest.length>maxChars){lines.push(rest.slice(0,maxChars));rest=rest.slice(maxChars)}
   current=rest;
  }
  if(current)lines.push(current);
 }
 return lines;
}

function dateLabel(value){
 if(typeof value!=='string')return '';
 const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
 if(!match)return '';
 const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
 const check=new Date(Date.UTC(year,month-1,day));
 if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||check.getUTCDate()!==day)return '';
 return `${match[3]}.${match[2]}.${match[1]}`;
}

function labelFor(map,key){
 if(!key)return '';
 const name=String(key);
 return Object.hasOwn(map,name)?map[name]:name;
}

function dataRows(player){
 const rows=[
  ['Geburtsjahr',player.birthYear?String(player.birthYear):''],
  ['Position',textOf(player.position)],
  ['Fuß',player.foot?labelFor(SCOUTING_FOOT_LABELS,player.foot):''],
  ['Größe',player.heightCm?`${player.heightCm} cm`:''],
  ['Aktueller Verein',textOf(player.currentClub)],
  ['Mannschaft',textOf(player.currentTeam)],
  ['Status',player.status?labelFor(SCOUTING_STATUS_LABELS,player.status):''],
  ['Bewertung',player.rating?`${player.rating} von 5`:''],
  ['Quelle',textOf(player.source)],
  ['Telefon',textOf(player.phone)],
  ['E-Mail',textOf(player.email)],
  ['Social Media',textOf(player.socialMedia)],
 ];
 return rows.filter(row=>String(row[1]??'').trim()!=='');
}

function headerMarkup(name){
 const title=textOf(name)||'Spieler';
 return `<text x="${PAD_X}" y="46" fill="${COLORS.text}" font-family="${FONT}" font-size="26" font-weight="700">${escapeXml(title)}</text>`;
}

// Spielerprofil als eigenstaendige SVG-Zeichnung: Titel, Untertitel,
// Datenzeilen und Notizen; die Hoehe waechst mit dem Inhalt.
export function playerSvg({player={},notes=[]}={}){
 const data=player&&typeof player==='object'?player:{};
 const list=Array.isArray(notes)?notes:[];
 const name=textOf(data.name);
 const subtitle=[textOf(data.position),textOf(data.currentClub)].filter(Boolean).join(' · ')||'Spielerprofil';
 const rows=dataRows(data);
 const lines=[];
 let y=122;

 lines.push(headerMarkup(data.name));
 lines.push(`<text x="${PAD_X}" y="76" fill="${COLORS.lime}" font-family="${FONT}" font-size="15">${escapeXml(subtitle)}</text>`);

 for(const [label,value] of rows){
  const wrapped=wrapText(value,VALUE_MAX_CHARS);
  wrapped.forEach((line,index)=>{
   if(index===0)lines.push(`<text x="${PAD_X}" y="${y}" fill="${COLORS.lime}" font-family="${FONT}" font-size="13" font-weight="700">${escapeXml(label)}</text>`);
   if(line!=='')lines.push(`<text x="${VALUE_X}" y="${y}" fill="${COLORS.text}" font-family="${FONT}" font-size="14">${escapeXml(line)}</text>`);
   y+=ROW_HEIGHT;
  });
 }

 if(list.length>0){
  const headingY=rows.length?y+12:122;
  lines.push(`<text x="${PAD_X}" y="${headingY}" fill="${COLORS.lime}" font-family="${FONT}" font-size="15" font-weight="700">Notizen</text>`);
  y=headingY+26;
  list.forEach((entry,index)=>{
   const note=entry&&typeof entry==='object'?entry:{};
   const date=dateLabel(note.date);
   const opponent=textOf(note.opponent);
   if(date||opponent){
    const datePart=date?escapeXml(date):'';
    const opponentPart=opponent?`<tspan fill="${COLORS.lime}">${date?' · ':''}${escapeXml(opponent)}</tspan>`:'';
    lines.push(`<text x="${PAD_X}" y="${y}" fill="${COLORS.text}" font-family="${FONT}" font-size="13" font-weight="700">${datePart}${opponentPart}</text>`);
    y+=NOTE_LINE_HEIGHT;
   }
   const body=note.note==null?'':String(note.note);
   if(body.trim()!==''){
    for(const line of wrapText(body,NOTE_MAX_CHARS)){
     if(line!=='')lines.push(`<text x="${PAD_X}" y="${y}" fill="${COLORS.text}" font-family="${FONT}" font-size="13">${escapeXml(line)}</text>`);
     y+=NOTE_LINE_HEIGHT;
    }
   }
   if(index<list.length-1)y+=NOTE_GAP;
  });
 }

 const height=Math.max(MIN_HEIGHT,Math.round(y+BOTTOM_PADDING));
 return [
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW_WIDTH} ${height}" width="${OUTPUT_WIDTH}" height="${height*2}" role="img" aria-label="${escapeXml(name||'Spielerprofil')}">`,
  `<rect width="${VIEW_WIDTH}" height="${height}" fill="${COLORS.background}"/>`,
  ...lines,
  '</svg>',
 ].join('');
}

// Dateiname: scouting-<slug>-JJJJ-MM-TT.png mit derselben Slug-Logik wie
// tacticFilename (Umlaute zu ae/oe/ue/ss, max 40 Zeichen).
export function scoutingFilename(name,iso=new Date().toISOString()){
 return tacticFilename(name,iso).replace(/^taktik/,'scouting');
}
