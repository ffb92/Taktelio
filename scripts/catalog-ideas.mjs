// Prüft die Ideenliste des neuen Übungskatalogs (data/catalog/ideas.tsv).
//
// Format je Zeile, durch | getrennt:
//   topic|phase|ageMin|ageMax|playersMin|playersMax|duration|title|idea
//
// Geprüft werden: Feldform, feste Themenliste, Alters-/Spielergrenzen,
// Dauerfenster der Regelprüfung, doppelte Titel, ähnliche Ideen und die
// Abdeckung je Altersgruppe, Phase und Teilnehmerzahl (6–24).
// Mit --write entsteht data/catalog/ideas.json mit den IDs tk-001 bis tk-300.
import {readFile,writeFile} from 'node:fs/promises';
import {CATALOG_RULES} from './catalog-rules.mjs';
import {PHASES,exerciseAges,coverage} from './catalog-lib.mjs';
import {EXERCISE_TOPICS} from '../shared/exercise-schema.mjs';

export const TOPICS=EXERCISE_TOPICS;

const url=new URL('../data/catalog/ideas.tsv',import.meta.url);
const outUrl=new URL('../data/catalog/ideas.json',import.meta.url);

export function parseIdeas(text){
 const entries=[],problems=[];
 text.split(/\r?\n/).forEach((line,index)=>{
  if(!line.trim())return;
  const parts=line.split('|');
  if(parts.length!==9){problems.push(`Zeile ${index+1}: ${parts.length} Felder statt 9`);return}
  const [topic,phase,ageMin,ageMax,playersMin,playersMax,duration,title,idea]=parts;
  entries.push({topic,phase,ageMin:+ageMin,ageMax:+ageMax,playersMin:+playersMin,playersMax:+playersMax,duration:+duration,title:title.trim(),idea:idea.trim(),line:index+1});
 });
 return {entries,problems};
}

const words=text=>new Set(text.toLowerCase().replace(/[^a-zäöüß0-9 ]/g,' ').split(/\s+/).filter(w=>w.length>2));

export function checkIdeas(entries){
 const problems=[],ids=new Set(),titles=new Map();
 for(const e of entries){
  const add=message=>problems.push(`${e.line??e.id} (${e.title||'?'}): ${message}`);
  if(!TOPICS.includes(e.topic))add(`Thema "${e.topic}" nicht in der festen Liste`);
  if(!PHASES.includes(e.phase))add(`Phase "${e.phase}" ungültig`);
  if(!Number.isInteger(e.ageMin)||!Number.isInteger(e.ageMax)||e.ageMin<5||e.ageMax>18||e.ageMin>e.ageMax)add('Alter außerhalb 5–18 oder von > bis');
  else if(!exerciseAges(e).length)add('keine Altersgruppe passt');
  if(!Number.isInteger(e.playersMin)||!Number.isInteger(e.playersMax)||e.playersMin<2||e.playersMax>24||e.playersMin>e.playersMax)add('Spielerzahl außerhalb 2–24 oder von > bis');
  if(!Number.isInteger(e.duration)||e.duration<5||e.duration>30)add('Dauer außerhalb 5–30');
  if(!e.title||e.title.length>200)add('Titel leer oder zu lang');
  if(!e.idea||e.idea.length<20||e.idea.length>400)add('Kernidee leer oder zu lang');
  const key=(e.title||'').trim().toLowerCase();
  if(titles.has(key))add(`Titel doppelt (Zeile ${titles.get(key)})`);else titles.set(key,e.line??e.id);
  if(e.id){if(ids.has(e.id))add('id doppelt');ids.add(e.id)}
  for(const age of exerciseAges(e)){
   const window=CATALOG_RULES.ageGroups[age]?.duration?.[e.phase];
   if(window&&(e.duration<window[0]||e.duration>window[1]))add(`Dauer ${e.duration} min außerhalb ${window[0]}–${window[1]} für ${age} ${e.phase}`);
  }
 }
 return problems;
}

// Ähnliche Ideen: Anteil gemeinsamer Wörter an Titel plus Kernidee.
export function similarPairs(entries,threshold=0.5){
 const sets=entries.map(e=>words(e.title+' '+e.idea)),pairs=[];
 for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length;j++){
  let common=0;
  for(const w of sets[i])if(sets[j].has(w))common++;
  const score=common/(sets[i].size+sets[j].size-common);
  if(score>=threshold)pairs.push({a:entries[i].title,b:entries[j].title,score:+score.toFixed(2)});
 }
 return pairs.sort((x,y)=>y.score-x.score);
}

if(process.argv[1]===import.meta.filename){
 const text=await readFile(url,'utf8');
 const {entries,problems:parseProblems}=parseIdeas(text);
 const problems=[...parseProblems,...checkIdeas(entries)];
 const pairs=similarPairs(entries,0.3);
 const withIds=entries.map((e,i)=>({...e,id:e.id||('tk-'+String(i+1).padStart(3,'0'))}));
 const cov=coverage(withIds);
 console.log(`Ideen: ${entries.length}`);
 console.log(`Probleme: ${problems.length}`);
 for(const p of problems)console.log('  '+p);
 console.log(`Ähnliche Paare (>= 0,45): ${pairs.filter(p=>p.score>=0.45).length}, (>= 0,30): ${pairs.length}`);
 for(const p of pairs.slice(0,15))console.log(`  ${p.score} ${p.a} <> ${p.b}`);
 console.log('Abdeckung:');
 for(const row of cov)console.log(`  ${row.age.padEnd(12)} gesamt ${String(row.total).padStart(3)}  fehlend: ${row.missing.length?row.missing.map(m=>m.players+':'+m.phases.join('/')).join(' '):'nichts'}`);
 if(process.argv.includes('--write')){
  const json=entries.map((e,i)=>({id:`tk-${String(i+1).padStart(3,'0')}`,topic:e.topic,phase:e.phase,ageMin:e.ageMin,ageMax:e.ageMax,playersMin:e.playersMin,playersMax:e.playersMax,duration:e.duration,title:e.title,idea:e.idea}));
  await writeFile(outUrl,JSON.stringify(json,null,2)+'\n');
  console.log(`Geschrieben: ${entries.length} Einträge -> data/catalog/ideas.json`);
 }
}
