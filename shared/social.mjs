// Social Media: gemeinsamer Vertrag für Matchday-Bilder.
// Server (Worker) und Browser nutzen dieselben Grenzen, Formate und Dateinamen;
// die KI erzeugt nur den Hintergrund, Texte und Logos zeichnet der Browser.
import {teamKey} from './fussball-de.mjs';

export const SOCIAL_BUCKET='social';
export const SOCIAL_LOGO_MAX_BYTES=2000000;
export const SOCIAL_CUTOUT_MAX_BYTES=3000000;
export const SOCIAL_PROMPT_GUARD='no text, no letters, no numbers, no logos, no crests, no badges, no watermarks, no people, no faces';

// Feste englische Prompts je Stimmung. Der Sperrtext steht am Ende, damit die
// KI weder Text noch Wappen in den Hintergrund zeichnet.
const moodPrompt=text=>`${text}, vertical 9:16, ${SOCIAL_PROMPT_GUARD}`;
export const SOCIAL_MOODS=[
 {id:'flutlicht',label:'Flutlicht',prompt:moodPrompt('Cinematic empty football stadium at night under bright floodlights, wet green grass pitch, light mist in the air, deep green and dark navy tones, dramatic light beams, wide vertical shot from the halfway line, minimal, high contrast')},
 {id:'spieltag',label:'Spieltag',prompt:moodPrompt('Sunny German amateur football pitch on a Saturday afternoon, fresh green grass, white goal net, blue sky with soft clouds, empty pitch, crisp daylight, clean bright atmosphere, wide vertical shot, minimal, high contrast')},
 {id:'grafik',label:'Grafisch',prompt:moodPrompt('Abstract modern football poster background, deep green and black geometric shapes, diagonal lime lines, subtle halftone texture, minimal flat graphic design, wide vertical composition')},
];
export const SOCIAL_TEMPLATES=[
 {id:'poster',label:'Poster'},
 {id:'zeit',label:'Zeit'},
 {id:'grafik',label:'Grafik'},
];
export const MATCHDAY_FORMATS={
 feed:{id:'feed',width:1080,height:1350},
 story:{id:'story',width:1080,height:1920},
};
export const SOCIAL_TEXT_LIMITS={team:80,opponent:80,competition:120,location:120,clubName:100};

/**
 * Normalisierter Schlüssel eines Gegnernamens, identisch zu teamKey.
 * @param {string} name
 * @returns {string}
 */
export function opponentKey(name){return teamKey(name)}

/**
 * Initialen-Badge: bis zu drei Großbuchstaben aus den ersten Wörtern.
 * Reine Zahlen (auch mit Punkt) und Vereinszusätze wie e.V. werden übersprungen.
 * @param {string} name
 * @returns {string}
 */
export function monogram(name){
 const cleaned=String(name??'')
  .replaceAll('\u200b','')
  .replace(/\be\s*\.?\s*v\s*\.?(?=\s|$)/gi,' ')
  .trim();
 const letters=[];
 for(const word of cleaned.split(/\s+/).filter(Boolean)){
  if(/^\d+\.?$/.test(word))continue;
  const lettersOnly=word.replace(/[^\p{L}]/gu,'');
  if(!lettersOnly)continue;
  letters.push(lettersOnly[0].toUpperCase());
  if(letters.length===3)break;
 }
 return letters.join('');
}

function slugify(value){
 return String(value??'')
  .toLowerCase()
  .replace(/ä/g,'ae')
  .replace(/ö/g,'oe')
  .replace(/ü/g,'ue')
  .replace(/ß/g,'ss')
  .replace(/[^a-z0-9]+/g,'-')
  .replace(/^-+|-+$/g,'');
}

/**
 * Dateiname für den Download: matchday-<slug>-<JJJJ-MM-TT>-<format>.png,
 * höchstens 60 Zeichen; die Endung bleibt beim Kürzen erhalten.
 * @param {{team?: string, opponent?: string, date?: string, format?: string}} input
 * @returns {string}
 */
export function matchdayFilename({team='',opponent='',date='',format='story'}={}){
 const slug=`${slugify(team)}-${slugify(opponent)}`.replace(/^-+|-+$/g,'');
 const dateText=String(date??'').slice(0,10);
 const formatText=String(format??'').toLowerCase().replace(/[^a-z0-9]+/g,'-')||'story';
 const base='matchday-';
 const tail=`${dateText}-${formatText}.png`;
 const room=Math.max(0,60-base.length-tail.length-1);
 const cut=slug.slice(0,room).replace(/-+$/g,'');
 return cut?`${base}${cut}-${tail}`:`${base}${tail}`;
}

/**
 * Mittlerer 4:5-Streifen eines Bildes für das Feed-Format.
 * @param {number} width
 * @param {number} height
 * @returns {{x:number,y:number,width:number,height:number}}
 */
export function feedCrop(width,height){
 const cropHeight=Math.round(width*1350/1080);
 return {x:0,y:Math.round((height-cropHeight)/2),width,height:cropHeight};
}

/**
 * Öffentliche Storage-URL eines Social-Bildes, optional mit Version.
 * @param {string} base
 * @param {string} path
 * @param {string|number} [version]
 * @returns {string}
 */
export function socialImageUrl(base,path,version){
 const root=String(base??'').replace(/\/$/,'');
 return `${root}/storage/v1/object/public/${SOCIAL_BUCKET}/${path}${version?'?v='+version:''}`;
}

// eslint-disable-next-line no-control-regex -- prüft absichtlich Steuerzeichen in Eingaben.
const CONTROL=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

function clean(value,max){
 if(typeof value!=='string'||value.length>max||CONTROL.test(value))return null;
 return value.trim();
}

function validDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const [year,month,day]=value.split('-').map(Number);
 const check=new Date(Date.UTC(year,month-1,day));
 return check.getUTCFullYear()===year&&check.getUTCMonth()===month-1&&check.getUTCDate()===day;
}

function validTime(value){
 if(typeof value!=='string'||!/^\d{2}:\d{2}$/.test(value))return false;
 const [hour,minute]=value.split(':').map(Number);
 return hour>=0&&hour<=23&&minute>=0&&minute<=59;
}

/**
 * Prüft und normalisiert die Angaben zum Bild. Pflicht sind team und opponent
 * mit mindestens 2 Zeichen sowie date und time; optionale Felder werden auf
 * leere Zeichenketten gesetzt, isHome auf true, false oder null.
 * @param {{team?: string, opponent?: string, competition?: string, location?: string, clubName?: string, isHome?: boolean|null, date?: string, time?: string}} input
 * @returns {{team:string,opponent:string,competition:string,location:string,clubName:string,isHome:boolean|null,date:string,time:string}|null}
 */
export function validSocialOverlay(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const team=clean(input.team,SOCIAL_TEXT_LIMITS.team);
 if(!team||team.length<2)return null;
 const opponent=clean(input.opponent,SOCIAL_TEXT_LIMITS.opponent);
 if(!opponent||opponent.length<2)return null;
 const competition=clean(input.competition??'',SOCIAL_TEXT_LIMITS.competition);
 if(competition===null)return null;
 const location=clean(input.location??'',SOCIAL_TEXT_LIMITS.location);
 if(location===null)return null;
 const clubName=clean(input.clubName??'',SOCIAL_TEXT_LIMITS.clubName);
 if(clubName===null)return null;
 let isHome=null;
 if(input.isHome===true||input.isHome===false)isHome=input.isHome;
 else if(input.isHome!==null&&input.isHome!==undefined)return null;
 if(!validDate(input.date)||!validTime(input.time))return null;
 return {team,opponent,competition,location,clubName,isHome,date:input.date,time:input.time};
}
