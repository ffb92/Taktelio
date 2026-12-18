// Fachliches Regelwerk für den Übungskatalog (Planungskorridor, keine Wettbewerbsregel).
// Alle Schwellen stehen hier als Konfiguration; Prüfung und Bericht lesen nur daraus.
// Die Altersregeln (Ballgröße, Feldlänge, Kopfball, Spielform) kommen aus shared/age-rules.mjs.
import {ageRule,blockRuleIssues,fieldLengths,mentionedBallSizes,mentionedFormats} from '../shared/age-rules.mjs';
import {AGE_GROUPS,PHASES,exerciseAges} from './catalog-lib.mjs';

export const RULES={
 duration_window:{label:'Dauer',description:'Dauer außerhalb des Zeitkorridors der Altersgruppe und Phase'},
 players_per_field:{label:'Spieler/Feld',description:'Zu viele Teilnehmende für die Feldfläche'},
 required_material:{label:'Material',description:'Pflichtmaterial fehlt (Ball oder Tor)'},
 field_length:{label:'Feldlänge',description:'Feld länger als für die Altersgruppe zulässig'},
 ball_size:{label:'Ballgröße',description:'Ballgröße über der Altersgrenze'},
 heading:{label:'Kopfball',description:'Kopfball bei Altersgruppe ohne Kopfballtraining'},
 game_format:{label:'Spielform',description:'Spielform größer als das Wettbewerbsformat der Altersgruppe'},
};

export const CATALOG_RULES={
 version:1,
 seed:20261218,
 sampleSize:12,
 // Zeitkorridor in Minuten je Phase und Altersgruppe (Minimum, Maximum).
 // spacePerPlayer: Mindestfläche in m² je Teilnehmendem für Technik- und Aufbauformen.
 // spacePerPlayerGame: Mindestfläche in m² je Teilnehmendem in Spielformen (Phase "Spielform").
 ageGroups:{
  'U9':{duration:{Einstieg:[5,12],Hauptteil:[8,15],Spielform:[10,20],Abschluss:[5,12]},spacePerPlayer:20,spacePerPlayerGame:40},
  'U11':{duration:{Einstieg:[5,12],Hauptteil:[8,18],Spielform:[10,22],Abschluss:[5,15]},spacePerPlayer:22,spacePerPlayerGame:35},
  'U13':{duration:{Einstieg:[5,15],Hauptteil:[10,20],Spielform:[12,25],Abschluss:[5,15]},spacePerPlayer:24,spacePerPlayerGame:35},
  'U15':{duration:{Einstieg:[5,15],Hauptteil:[10,22],Spielform:[15,25],Abschluss:[5,15]},spacePerPlayer:24,spacePerPlayerGame:35},
  'U17 / U19':{duration:{Einstieg:[5,15],Hauptteil:[10,25],Spielform:[15,30],Abschluss:[5,15]},spacePerPlayer:25,spacePerPlayerGame:40},
  'Senioren':{duration:{Einstieg:[5,15],Hauptteil:[10,25],Spielform:[15,30],Abschluss:[5,15]},spacePerPlayer:25,spacePerPlayerGame:40},
 },
 // Pflichtmaterial: Schlüsselwortmuster im Feld materials.
 materialTerms:{
  ball:/ball|bälle/i,
  tor:/tor/i,
 },
 material:{
  // gilt für jede Übung
  always:['ball'],
  // gilt zusätzlich für diese Themen
  byTopic:{Torschuss:['tor'],Standards:['tor']},
  // Aufbau nennt ausdrücklich Torhüter oder Mini-Tore; Hütchentore sind davon nicht betroffen
  byOrganization:[{term:'tor',pattern:/mini-?tor|torhüter/i,reason:'Aufbau nennt Torhüter oder Mini-Tore'}],
 },
};

// Liest die Feldfläche aus einer Rechteckangabe wie "30 × 20 m".
// Angaben "je Paar"/"je Gruppe" sind Stationsgrößen und werden nicht als Gruppenfeld gewertet.
export function fieldArea(fieldSize){
 const source=String(fieldSize||'');
 const match=source.match(/(\d+(?:[.,]\d+)?)\s*[×xX*]\s*(\d+(?:[.,]\d+)?)\s*(?:m|meter)\b/);
 if(!match)return null;
 const num=value=>Number(String(value).replace(',','.'));
 return {area:Math.round(num(match[1])*num(match[2])),perUnit:/je\s+(Paar|Trio|Gruppe|Vierergruppe|Person)/i.test(source)};
}

// Prüft eine Übung gegen das Regelwerk für eine Altersgruppe.
export function exerciseRuleViolations(e,ageGroup,rules=CATALOG_RULES){
 const config=rules.ageGroups[ageGroup],ageRuleEntry=ageRule(ageGroup);
 if(!config||!ageRuleEntry)return [];
 const violations=[];
 const add=(rule,message)=>violations.push({id:e.id,ageGroup,rule,message});
 const window=config.duration[e.phase];
 if(window){
  const [min,max]=window;
  if(e.duration<min||e.duration>max)add('duration_window',`Dauer ${e.duration} min außerhalb des Korridors ${min}–${max} min für ${e.phase} (${ageGroup}).`);
 }
 const area=fieldArea(e.fieldSize);
 if(area&&!area.perUnit){
  const space=e.phase==='Spielform'?config.spacePerPlayerGame:config.spacePerPlayer;
  const capacity=Math.floor(area.area/space);
  if(e.playersMax>capacity)add('players_per_field',`Feld ${area.area} m² bei ${space} m² je Teilnehmendem erlaubt höchstens ${capacity} Teilnehmende, angegeben sind ${e.playersMax} (${ageGroup}).`);
 }
 const material=String(e.materials||''),missing=new Map();
 const miss=(term,reason)=>{const list=missing.get(term)||[];if(reason&&!list.includes(reason))list.push(reason);missing.set(term,list)};
 for(const term of rules.material.always)if(!rules.materialTerms[term].test(material))miss(term,null);
 for(const term of rules.material.byTopic[e.topic]||[])if(!rules.materialTerms[term].test(material))miss(term,`Thema ${e.topic}`);
 for(const {term,pattern,reason} of rules.material.byOrganization||[]){
  if(pattern.test(String(e.organization||''))&&!rules.materialTerms[term].test(material))miss(term,reason);
 }
 for(const [term,reasons] of missing){
  const missingNoun=term==='ball'?'keinen Ball':'kein Tor';
  add('required_material',`Material nennt ${missingNoun}${reasons.length?` (${reasons.join(', ')})`:''}.`);
 }
 for(const code of blockRuleIssues(e,ageRuleEntry)){
  if(code==='heading')add('heading',`Übung nennt Kopfball, für ${ageGroup} ist kein Kopfballtraining vorgesehen.`);
  else if(code==='ball'){
   const max=Math.max(0,...mentionedBallSizes([e.title,e.organization,e.materials,...(e.steps||[]),...(e.coaching||[])].join(' ')));
   add('ball_size',`Ballgröße ${max} über der für ${ageGroup} zulässigen ${ageRuleEntry.ballSize}.`);
  }else if(code==='field'){
   const longest=Math.max(0,...fieldLengths(e.fieldSize));
   add('field_length',`Feldlänge ${longest} m überschreitet die für ${ageGroup} zulässige Länge von ${ageRuleEntry.maxFieldLength} m.`);
  }else if(code==='game_format'){
   const largest=Math.max(0,...mentionedFormats([e.title,e.organization,...(e.steps||[]),...(e.coaching||[])].join(' ')).flat());
   add('game_format',`Spielform mit bis zu ${largest} je Team überschreitet ${ageRuleEntry.maxPlayersPerTeam} je Team für ${ageGroup}.`);
  }
 }
 return violations;
}

// Prüft den gesamten Katalog: je Altersgruppe nur die Übungen, die diese Gruppe laut Altersbereich bedient.
export function evaluateCatalog(catalog,rules=CATALOG_RULES){
 const ageNames=AGE_GROUPS.map(([name])=>name);
 const violations=[],unscoredFields=new Set(),byRule={},byAgeGroup={};
 for(const ageGroup of ageNames){
  const eligible=catalog.filter(e=>exerciseAges(e).includes(ageGroup));
  const row={age:ageGroup,total:eligible.length,violations:0,affected:0,byRule:Object.fromEntries(Object.keys(RULES).map(id=>[id,0]))};
  const flagged=new Set();
  for(const e of eligible){
   const area=fieldArea(e.fieldSize);
   if(!area||area.perUnit)unscoredFields.add(e.id);
   for(const violation of exerciseRuleViolations(e,ageGroup,rules)){
    violations.push(violation);
    row.violations++;
    row.byRule[violation.rule]=(row.byRule[violation.rule]||0)+1;
    flagged.add(e.id);
    const bucket=(byRule[violation.rule]??={count:0,exercises:new Set()});
    bucket.count++;
    bucket.exercises.add(e.id);
   }
  }
  row.affected=flagged.size;
  byAgeGroup[ageGroup]=row;
 }
 const ruleRows=Object.keys(RULES).map(id=>({id,label:RULES[id].label,description:RULES[id].description,count:byRule[id]?.count||0,exercises:[...(byRule[id]?.exercises||[])].sort()}));
 const affected=new Set(violations.map(v=>v.id));
 return {
  total:catalog.length,
  ageGroups:ageNames.map(name=>byAgeGroup[name]),
  rules:ruleRows,
  violations,
  affected:affected.size,
  fieldAreaNotEvaluable:[...unscoredFields].sort(),
 };
}

// Deterministische Stichprobe je Altersgruppe: erst mindestens eine Übung je Phase,
// danach mit Seed zufällig auffüllen. Gleicher Seed und gleicher Katalog ergeben dieselbe Liste.
function hashText(text){let hash=2166136261;for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619)}return hash>>>0}
function mulberry32(seed){let state=seed>>>0;return()=>{state=(state+0x6D2B79F5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}

export function sampleCatalog(catalog,{seed=CATALOG_RULES.seed,size=CATALOG_RULES.sampleSize}={}){
 const groups={};
 for(const [ageGroup] of AGE_GROUPS){
  const eligible=catalog.filter(e=>exerciseAges(e).includes(ageGroup)).slice().sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const random=mulberry32((seed^hashText(ageGroup))>>>0);
  const shuffled=eligible.slice();
  for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]}
  const picked=[];
  for(const phase of PHASES){
   const first=shuffled.find(e=>e.phase===phase&&!picked.includes(e));
   if(first&&picked.length<size)picked.push(first);
  }
  for(const e of shuffled){if(picked.length>=size)break;if(!picked.includes(e))picked.push(e)}
  groups[ageGroup]=picked.slice(0,size).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map(e=>({
   id:e.id,title:e.title,topic:e.topic,phase:e.phase,ageMin:e.ageMin,ageMax:e.ageMax,
   playersMin:e.playersMin,playersMax:e.playersMax,duration:e.duration,fieldSize:e.fieldSize,materials:e.materials,
  }));
 }
 return {seed,size,groups};
}
