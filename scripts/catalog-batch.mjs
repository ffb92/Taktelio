// Prüft die ausgearbeiteten Übungen (data/catalog/exercises/*.json) gegen das
// neue Übungsschema, den Ideenplatz (data/catalog/ideas.json) und die
// Regelprüfung. Skizzen entstehen dabei aus scripts/catalog-diagrams.mjs.
//
//   node scripts/catalog-batch.mjs            Prüfbericht
//   node scripts/catalog-batch.mjs --build    schreibt data/catalog/built.json
import {readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {buildDiagram} from './catalog-diagrams.mjs';
import {exerciseRuleViolations} from './catalog-rules.mjs';
import {exerciseAges} from './catalog-lib.mjs';

const ROOT=path.resolve(import.meta.dirname,'..');
const EX_DIR=path.join(ROOT,'data/catalog/exercises');
const ideas=JSON.parse(await readFile(path.join(ROOT,'data/catalog/ideas.json'),'utf8'));
const slots=new Map(ideas.map(i=>[i.id,i]));

const KEY_LIST=['id','title','topic','phase','ageMin','ageMax','playersMin','playersMax','duration','fieldSize','materials','organization','steps','coaching','easier','harder','learningGoal','successCriteria','intensity','workRest','diagram','createdAt','version'];
const INTENSITIES=['niedrig','mittel','hoch'];
const isStr=(v,min=1,max=2000)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max;
const isInt=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const words=t=>new Set(t.toLowerCase().replace(/[^a-zäöüß0-9 ]/g,' ').split(/\s+/).filter(w=>w.length>2));
const jaccard=(a,b)=>{let common=0;for(const w of a)if(b.has(w))common++;return common/(a.size+b.size-common)};

const problems=[],violations=[],records=[];
let files=[];
try{files=(await readdir(EX_DIR)).filter(f=>f.endsWith('.json')).sort()}catch{}

for(const file of files){
 let list;
 try{list=JSON.parse(await readFile(path.join(EX_DIR,file),'utf8'))}
 catch(error){problems.push(`${file}: ungültiges JSON (${error.message})`);continue}
 if(!Array.isArray(list)){problems.push(`${file}: Array erwartet`);continue}
 for(const raw of list){
  const e=raw,id=raw?.id||'?';
  const add=m=>problems.push(`${id} (${raw?.title||'?'}): ${m}`);
  const keys=Object.keys(e).sort().join(',');
  if(keys!==[...KEY_LIST].sort().join(','))add(`Felder weichen ab: ${keys}`);
  const slot=slots.get(id);
  if(!slot)add('kein Platz in ideas.json');
  else for(const k of ['title','topic','phase','ageMin','ageMax','playersMin','playersMax','duration']){
   if(e[k]!==slot[k])add(`${k}=${JSON.stringify(e[k])}, im Raster ${JSON.stringify(slot[k])}`);
  }
  if(!isStr(e.fieldSize,3,100)||!/(\d+(?:[.,]\d+)?)\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*(?:m|meter)/i.test(e.fieldSize||''))add('fieldSize braucht Maße wie „30 × 20 m“');
  if(!isStr(e.materials,1,300)||!/ball|bälle/i.test(e.materials||''))add('materials muss einen Ball nennen');
  if(!isStr(e.organization,20,500))add('organization 20–500 Zeichen');
  if(!Array.isArray(e.steps)||e.steps.length<3||e.steps.length>8||!e.steps.every(s=>isStr(s,10,500)))add('steps: 3–8 Schritte à 10–500 Zeichen');
  if(!Array.isArray(e.coaching)||e.coaching.length<2||e.coaching.length>5||!e.coaching.every(s=>isStr(s,8,500)))add('coaching: 2–5 Punkte à 8–500 Zeichen');
  if(!isStr(e.easier,8,500))add('easier 8–500 Zeichen');
  if(!isStr(e.harder,8,500))add('harder 8–500 Zeichen');
  if(!isStr(e.learningGoal,10,300))add('learningGoal 10–300 Zeichen');
  if(!isStr(e.successCriteria,12,300)||!/\d/.test(e.successCriteria||''))add('successCriteria braucht eine Zahl (12–300 Zeichen)');
  if(!INTENSITIES.includes(e.intensity))add('intensity: niedrig, mittel oder hoch');
  if(!isStr(e.workRest,3,300))add('workRest 3–300 Zeichen');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(e.createdAt||''))add('createdAt JJJJ-MM-TT');
  if(!isInt(e.version,1,10000))add('version ab 1');

  let diagram=null;
  try{diagram=buildDiagram(e.diagram)}catch(error){add(`diagram: ${error.message}`)}
  if(diagram){
   if(!isStr(diagram.caption,3,120))add('diagram.caption 3–120 Zeichen');
   if(diagram.objects.length>60)add('diagram: höchstens 60 Objekte');
   if(diagram.arrows.length>20)add('diagram: höchstens 20 Pfeile');
   for(const o of diagram.objects){
    if(!['player','cone','goal','ball'].includes(o.kind)||!isInt(o.x,0,100)||!isInt(o.y,0,100)||!isInt(o.team,0,2)||typeof o.label!=='string'||o.label.length>20)add(`diagram-Objekt ungültig: ${JSON.stringify(o)}`);
   }
   for(const a of diagram.arrows){
    if(!['pass','run'].includes(a.kind)||![a.x1,a.y1,a.x2,a.y2].every(v=>isInt(v,0,100)))add(`diagram-Pfeil ungültig: ${JSON.stringify(a)}`);
   }
  }

  if(slot){
   const full={...slot,...e,diagram:diagram||{caption:'',objects:[],arrows:[]}};
   for(const age of exerciseAges(slot)){
    for(const v of exerciseRuleViolations(full,age))violations.push(v);
   }
  }
  if(diagram)records.push({...e,diagram});
 }
}

// Doppelungen in den ausgearbeiteten Texten (Aufbau plus Ablauf).
const pairs=[];
for(let i=0;i<records.length;i++)for(let j=i+1;j<records.length;j++){
 const a=words(records[i].organization+' '+records[i].steps.join(' ')),b=words(records[j].organization+' '+records[j].steps.join(' '));
 const score=jaccard(a,b);
 if(score>=0.45)pairs.push({a:records[i].title,b:records[j].title,score:+score.toFixed(2)});
}
pairs.sort((x,y)=>y.score-x.score);

const done=new Set(records.map(r=>r.id));
const missing=ideas.filter(i=>!done.has(i.id));
const byTopic={};
for(const r of records)byTopic[r.topic]=(byTopic[r.topic]||0)+1;

console.log(`Dateien: ${files.join(', ')||'keine'}`);
console.log(`Ausgearbeitet: ${records.length} von ${ideas.length}`);
console.log('Je Schwerpunkt: '+Object.entries(byTopic).map(([t,n])=>`${t} ${n}`).join(', '));
console.log(`Offene Plätze: ${missing.length}${missing.length?` (z. B. ${missing.slice(0,6).map(m=>m.id).join(', ')})`:''}`);
console.log(`Schema-Probleme: ${problems.length}`);
for(const p of problems)console.log('  '+p);
console.log(`Regelprüfung: ${violations.length} Verstöße`);
for(const v of violations.slice(0,30))console.log(`  ${v.id} ${v.ageGroup} ${v.rule}: ${v.message}`);
console.log(`Ähnliche Paare (>= 0,45): ${pairs.length}`);
for(const p of pairs.slice(0,10))console.log(`  ${p.score} ${p.a} <> ${p.b}`);

if(process.argv.includes('--build')){
 if(problems.length||violations.length){console.log('Nicht gebaut: erst Probleme und Verstöße beheben.');process.exit(1)}
 records.sort((a,b)=>a.id<b.id?-1:1);
 await writeFile(path.join(ROOT,'data/catalog/built.json'),JSON.stringify(records,null,2)+'\n');
 console.log(`Gebaut: data/catalog/built.json (${records.length} Übungen mit Skizzen)`);
}
