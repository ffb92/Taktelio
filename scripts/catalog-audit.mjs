// Regelprüfung über den gesamten Übungskatalog: Bericht als Markdown und JSON,
// dazu eine deterministische Stichprobe je Altersgruppe für die manuelle Fachprüfung.
// Die Prüfung ist rein lesend; data/exercises.json wird nie verändert.
// Aufruf: npm run catalog:audit [-- --seed 20261218 --size 12 --out-dir docs --no-write]
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {loadCatalog,catalogVersion} from './catalog-lib.mjs';
import {AGE_RULES} from '../shared/age-rules.mjs';
import {CATALOG_RULES,RULES,evaluateCatalog,sampleCatalog} from './catalog-rules.mjs';

const REPORT_FILE='katalog-regelpruefung.md';
const DATA_FILE='katalog-regelpruefung.json';
const SAMPLE_FILE='katalog-stichprobe.json';
const defaultOutDir=fileURLToPath(new URL('../docs/',import.meta.url));

const pct=(part,total)=>`${(total?part/total*100:0).toFixed(1).replace('.',',')} %`;
const cell=value=>String(value??'').replace(/\|/g,'\\|').replace(/\n/g,' ');

// Fasst Verstöße je Übung und Regel zusammen; Altersgruppen und Befunde werden gebündelt.
function groupedViolations(catalog,violations){
 const byId=new Map(catalog.map(e=>[e.id,e]));
 const rows=new Map();
 for(const violation of violations){
  const key=`${violation.rule}|${violation.id}`;
  const row=rows.get(key)||{...violation,ageGroups:new Set(),messages:new Set()};
  row.ageGroups.add(violation.ageGroup);
  row.messages.add(violation.message);
  rows.set(key,row);
 }
 const order=Object.keys(RULES);
 return [...rows.values()]
  .map(row=>({...row,exercise:byId.get(row.id),ageGroups:[...row.ageGroups],messages:[...row.messages]}))
  .sort((a,b)=>order.indexOf(a.rule)-order.indexOf(b.rule)||(a.id<b.id?-1:a.id>b.id?1:0));
}

export function renderMarkdown(catalog,evaluation,sample,rules=CATALOG_RULES){
 const lines=[];
 const push=(...rows)=>lines.push(...rows);
 const version=catalogVersion(catalog);
 const grouped=groupedViolations(catalog,evaluation.violations);
 const flagged=new Map();
 for(const violation of evaluation.violations){
  const set=flagged.get(violation.id)||new Set();
  set.add(violation.rule);
  flagged.set(violation.id,set);
 }

 push('# Katalog-Regelprüfung je Altersgruppe','');
 push(`Katalogversion \`${version}\` · ${evaluation.total} Übungen · Regelwerk-Version ${rules.version} · Stichprobe Seed ${sample.seed}, ${sample.size} je Altersgruppe`,'');
 push('Erzeugt mit `npm run catalog:audit`; prüft ausschließlich lesend und verändert keine Übung.','');

 push('## 1. Ergebnis','');
 push(`- Geprüfte Übungen: **${evaluation.total}**`);
 push(`- Übungen mit mindestens einem Verstoß: **${evaluation.affected}** (${pct(evaluation.affected,evaluation.total)})`);
 push(`- Verstöße insgesamt: **${evaluation.violations.length}**`);
 push(`- Verstöße je Regel: ${evaluation.rules.map(r=>`${r.label} ${r.count}`).join(', ')}`);
 push('- Das Regelwerk ist ein Planungskorridor (Heuristik) und keine DFB-Regel; die Schwellen stehen in `scripts/catalog-rules.mjs` und sind fachlich zu bestätigen.','');

 push('### 1.1 Übungen und Verstöße je Altersgruppe','');
 push('| Altersgruppe | Übungen | mit Verstoß | Verstöße | '+evaluation.rules.map(r=>r.label).join(' | ')+' |');
 push('|---|---:|---:|---:|'+evaluation.rules.map(()=>'---:').join('|')+'|');
 for(const row of evaluation.ageGroups){
  push(`| ${row.age} | ${row.total} | ${row.affected} | ${row.violations} | `+evaluation.rules.map(r=>row.byRule[r.id]).join(' | ')+' |');
 }
 const sum=(key)=>evaluation.ageGroups.reduce((total,row)=>total+row[key],0);
 push(`| **Summe (Mehrfachnennungen)** | ${sum('total')} | ${sum('affected')} | ${sum('violations')} | `+evaluation.rules.map(r=>r.count).join(' | ')+' |');
 push('','Eine Übung zählt bei jeder Altersgruppe, die sie laut Altersbereich bedient; deshalb sind die Spaltensummen größer als die Zahl der Übungen.','');

 push('### 1.2 Verstöße pro Regel','');
 push('| Regel | Schlüssel | Prüfung | Verstöße | betroffene Übungen |');
 push('|---|---|---|---:|---:|');
 for(const rule of evaluation.rules)push(`| ${cell(rule.label)} | \`${rule.id}\` | ${cell(rule.description)} | ${rule.count} | ${rule.exercises.length} |`);
 push('');

 push('## 2. Regelwerk (Konfiguration)','');
 push('### 2.1 Zeitkorridor in Minuten und Mindestfläche je Altersgruppe','');
 push('| Altersgruppe | Einstieg | Hauptteil | Spielform | Abschluss | m² je Teilnehmendem | m² je Teilnehmendem (Spielform) |');
 push('|---|---|---|---|---|---:|---:|');
 for(const [age,config] of Object.entries(rules.ageGroups)){
  const window=phase=>config.duration[phase].join('–');
  push(`| ${age} | ${window('Einstieg')} | ${window('Hauptteil')} | ${window('Spielform')} | ${window('Abschluss')} | ${config.spacePerPlayer} | ${config.spacePerPlayerGame} |`);
 }
 push('');
 push('Die Feldkapazität wird aus der Rechteckangabe in `fieldSize` berechnet: `floor(Fläche / Mindestfläche)`. In Spielformen gilt die höhere Mindestfläche; Technik- und Aufbauformen die niedrigere.','');
 push('### 2.2 Pflichtmaterial','');
 push('- Jede Übung muss einen Ball nennen.');
 push('- Thema `Torschuss` oder `Standards`: das Material muss ein Tor nennen (Tor, Minitor, Torhüter).');
 push('- Aufbau nennt Torhüter oder Mini-Tore: das Material muss ein Tor nennen. Hütchentore, Partner- und Seitentore lösen die Regel nicht aus.','');
 push('### 2.3 Altersregeln aus `shared/age-rules.mjs`','');
 push('| Altersgruppe | max. Feldlänge | Ballgröße | Kopfball | Wettbewerbsform | Teamgröße |');
 push('|---|---:|---:|---|---|---:|');
 for(const [age,rule] of Object.entries(AGE_RULES)){
  push(`| ${age} | ${rule.maxFieldLength} m | ${rule.ballSize} | ${rule.heading?'eingeschränkt: '+rule.heading:'kein Kopfballtraining'} | ${rule.gameFormat} | ${rule.maxPlayersPerTeam} |`);
 }
 push('');

 push('## 3. Auffällige Übungen','');
 if(!grouped.length)push('Keine Auffälligkeiten.','');
 for(const ruleId of Object.keys(RULES)){
  const rows=grouped.filter(row=>row.rule===ruleId);
  if(!rows.length)continue;
  push(`### ${RULES[ruleId].label} – ${rows.length} Übungen, ${rows.reduce((total,row)=>total+row.messages.length,0)} Befunde`,'');
  push('| Übungs-ID | Titel | Phase | Altersgruppen | Befund |');
  push('|---|---|---|---|---|');
  for(const row of rows)push(`| ${row.id} | ${cell(row.exercise?.title)} | ${cell(row.exercise?.phase)} | ${row.ageGroups.join(', ')} | ${cell(row.messages.join(' '))} |`);
  push('');
 }

 push('## 4. Stichprobe für die Fachprüfung','');
 push(`Ziehung: je Altersgruppe ${sample.size} Übungen, mindestens eine je Phase, danach zufällig mit Seed ${sample.seed}. Gleicher Seed und gleicher Katalog ergeben dieselbe Liste. Vollständige Angaben in \`docs/${SAMPLE_FILE}\`.`,'');
 for(const [age,entries] of Object.entries(sample.groups)){
  push(`### ${age} (${entries.length} von ${evaluation.ageGroups.find(row=>row.age===age)?.total||0} Übungen)`,'');
  for(const entry of entries){
   const rulesHit=[...(flagged.get(entry.id)||[])].map(id=>RULES[id]?.label||id);
   push(`- \`${entry.id}\` · ${entry.title} · ${entry.phase} · ${entry.duration} min · ${entry.playersMin}–${entry.playersMax} Spieler · ${entry.fieldSize} · Material: ${entry.materials}${rulesHit.length?` · auffällig: ${rulesHit.join(', ')}`:''}`);
  }
  push('');
 }

 push('## 5. Nicht maschinell auswertbar','');
 if(evaluation.fieldAreaNotEvaluable.length){
  push(`${evaluation.fieldAreaNotEvaluable.length} Übungen haben keine Rechteckangabe als Feldgröße (Halbfeld, Strafraum, Kreis, Dreieck oder Stationsgröße je Paar/Gruppe). Die Flächenregel wird dort übersprungen; die Feldgröße ist in der Sichtprüfung zu beurteilen:`,'');
  const byId=new Map(catalog.map(e=>[e.id,e]));
  for(const id of evaluation.fieldAreaNotEvaluable)push(`- \`${id}\` · ${byId.get(id)?.title} · ${byId.get(id)?.fieldSize}`);
  push('');
 }else push('Alle Feldgrößen sind als Rechteck angegeben.','');

 push('## 6. Reproduktion','');
 push('```','npm run catalog:audit','npm run catalog:validate','npm test','```','');
 push('`catalog:validate` prüft weiterhin Schema und Grundregeln und gibt die Regelprüfung nur zusammenfassend aus; sie bricht den Lauf nicht ab.');
 return lines.join('\n')+'\n';
}

export function auditJson(catalog,evaluation,sample,rules=CATALOG_RULES){
 const byId=new Map(catalog.map(e=>[e.id,e]));
 return {
  catalogVersion:catalogVersion(catalog),
  ruleSetVersion:rules.version,
  seed:sample.seed,
  sampleSize:sample.size,
  totals:{exercises:evaluation.total,affectedExercises:evaluation.affected,violations:evaluation.violations.length},
  ageGroups:evaluation.ageGroups,
  rules:evaluation.rules,
  violations:evaluation.violations.map(v=>({...v,title:byId.get(v.id)?.title||null,phase:byId.get(v.id)?.phase||null})),
  fieldAreaNotEvaluable:evaluation.fieldAreaNotEvaluable.map(id=>({id,fieldSize:byId.get(id)?.fieldSize||null})),
  sample:{seed:sample.seed,size:sample.size,groups:sample.groups},
 };
}

export async function buildAudit(catalog,{seed=CATALOG_RULES.seed,size=CATALOG_RULES.sampleSize,rules=CATALOG_RULES}={}){
 const evaluation=evaluateCatalog(catalog,rules);
 const sample=sampleCatalog(catalog,{seed,size});
 return {evaluation,sample,markdown:renderMarkdown(catalog,evaluation,sample,rules),json:auditJson(catalog,evaluation,sample,rules)};
}

function parseArgs(argv){
 const options={write:true,outDir:defaultOutDir,seed:CATALOG_RULES.seed,size:CATALOG_RULES.sampleSize};
 for(let i=0;i<argv.length;i++){
  const arg=argv[i];
  if(arg==='--no-write')options.write=false;
  else if(arg==='--out-dir')options.outDir=path.resolve(argv[++i]||'');
  else if(arg==='--seed')options.seed=Number(argv[++i]);
  else if(arg==='--size')options.size=Number(argv[++i]);
  else if(arg==='--help'||arg==='-h')options.help=true;
  else throw new Error(`Unbekannte Option: ${arg}`);
 }
 if(!Number.isInteger(options.seed))throw new Error('--seed muss eine ganze Zahl sein.');
 if(!Number.isInteger(options.size)||options.size<1)throw new Error('--size muss eine ganze Zahl ab 1 sein.');
 return options;
}

async function main(){
 const options=parseArgs(process.argv.slice(2));
 if(options.help){
  console.log('Aufruf: node scripts/catalog-audit.mjs [--seed N] [--size N] [--out-dir DIR] [--no-write]');
  return;
 }
 const catalog=await loadCatalog();
 const {evaluation,sample,markdown,json}=await buildAudit(catalog,{seed:options.seed,size:options.size});
 console.log(`Katalog: ${catalog.length} Übungen · Version ${catalogVersion(catalog)}`);
 console.log(`Regelprüfung: ${evaluation.violations.length} Verstöße in ${evaluation.affected} Übungen`);
 for(const row of evaluation.ageGroups)console.log(`  ${row.age.padEnd(12)} ${String(row.total).padStart(4)} Übungen · ${String(row.affected).padStart(3)} auffällig · ${String(row.violations).padStart(3)} Verstöße`);
 const active=evaluation.rules.filter(rule=>rule.count>0);
 console.log(`Verstöße je Regel: ${active.length?active.map(rule=>`${rule.label} ${rule.count}`).join(', '):'keine'}`);
 if(options.write){
  await mkdir(options.outDir,{recursive:true});
  await writeFile(path.join(options.outDir,REPORT_FILE),markdown);
  await writeFile(path.join(options.outDir,DATA_FILE),JSON.stringify(json,null,2)+'\n');
  await writeFile(path.join(options.outDir,SAMPLE_FILE),JSON.stringify({seed:sample.seed,size:sample.size,catalogVersion:json.catalogVersion,groups:sample.groups},null,2)+'\n');
  console.log(`Bericht:    ${path.join(options.outDir,REPORT_FILE)}`);
  console.log(`Daten:      ${path.join(options.outDir,DATA_FILE)}`);
  console.log(`Stichprobe: ${path.join(options.outDir,SAMPLE_FILE)}`);
 }else console.log('Keine Dateien geschrieben (--no-write).');
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
