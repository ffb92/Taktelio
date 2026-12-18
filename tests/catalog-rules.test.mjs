import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {loadCatalog,exerciseAges,PHASES,AGE_GROUPS} from '../scripts/catalog-lib.mjs';
import {CATALOG_RULES,RULES,fieldArea,exerciseRuleViolations,evaluateCatalog,sampleCatalog} from '../scripts/catalog-rules.mjs';
import {buildAudit} from '../scripts/catalog-audit.mjs';

const run=promisify(execFile);
const root=fileURLToPath(new URL('..',import.meta.url));
const rulesHit=(violations,rule)=>violations.filter(v=>v.rule===rule);

const catalog=await loadCatalog();
const base=catalog.find(e=>e.id==='sc27-001');
// Neutrale Übung für Einzelfallprüfungen: keine Auffälligkeit im Ausgangszustand.
const clean={...base,id:'test-clean',title:'Testübung',topic:'Dribbling',phase:'Hauptteil',ageMin:7,ageMax:11,playersMin:4,playersMax:8,duration:12,fieldSize:'30 × 20 m',materials:'1 Ball pro Person, 8 Hütchen',organization:'Im Feld dribbeln und auf ein Signal die Richtung wechseln.',steps:['Schritt eins.','Schritt zwei.'],coaching:['Punkt eins.']};

test('Regelwerk deckt jede Altersgruppe mit Zeitkorridor und Flächenschwellen ab',()=>{
 assert.deepEqual(Object.keys(RULES),['duration_window','players_per_field','required_material','field_length','ball_size','heading','game_format']);
 for(const [age] of AGE_GROUPS){
  const config=CATALOG_RULES.ageGroups[age];
  assert.ok(config,`Konfiguration fehlt für ${age}`);
  for(const phase of PHASES){
   const window=config.duration[phase];
   assert.ok(Array.isArray(window)&&window.length===2,`${age}/${phase} braucht [min,max]`);
   const [min,max]=window;
   assert.ok(Number.isInteger(min)&&Number.isInteger(max)&&min>0&&min<max,`${age}/${phase}: unplausibler Korridor`);
  }
  assert.ok(Number.isInteger(config.spacePerPlayer)&&config.spacePerPlayer>0);
  assert.ok(config.spacePerPlayerGame>=config.spacePerPlayer);
 }
 assert.ok(CATALOG_RULES.material.byTopic.Torschuss.includes('tor'));
 assert.ok(CATALOG_RULES.material.byTopic.Standards.includes('tor'));
 assert.equal(CATALOG_RULES.materialTerms.ball.test('3 Bälle'),true);
 assert.equal(CATALOG_RULES.materialTerms.tor.test('2 Minitore'),true);
});

test('Feldfläche wird nur aus Rechteckangaben gelesen',()=>{
 assert.deepEqual(fieldArea('30 × 20 m'),{area:600,perUnit:false});
 assert.deepEqual(fieldArea('24 × 18 m, Endzonen je 3 m'),{area:432,perUnit:false});
 assert.equal(fieldArea('18x12m').area,216);
 assert.equal(fieldArea('Je Paar 8 × 4 m').perUnit,true);
 assert.equal(fieldArea('6 × 6 m je Paar').perUnit,true);
 assert.equal(fieldArea('Halbfeld mit einem Tor'),null);
 assert.equal(fieldArea('Dreieck mit 8 m Seitenlänge'),null);
 assert.equal(fieldArea('Kreis etwa 8 m Durchmesser'),null);
});

test('saubere Übung hat keine Verstöße, erkannte Abweichungen werden einzeln benannt',()=>{
 assert.deepEqual(exerciseRuleViolations(clean,'U9'),[]);
 const long=exerciseRuleViolations({...clean,duration:18},'U9');
 assert.equal(long.length,1);
 assert.equal(long[0].rule,'duration_window');
 assert.match(long[0].message,/18 min/);
 assert.match(long[0].message,/8–15 min/);
 assert.deepEqual(exerciseRuleViolations({...clean,duration:18},'U11'),[],'18 min liegt für U11 im Korridor');
});

test('zu viele Teilnehmende für die Feldfläche werden erkannt',()=>{
 const small={...clean,phase:'Spielform',fieldSize:'24 × 16 m',playersMax:12,duration:20};
 const u11=rulesHit(exerciseRuleViolations(small,'U11'),'players_per_field');
 assert.equal(u11.length,1);
 assert.match(u11[0].message,/384 m²/);
 assert.match(u11[0].message,/höchstens 10/);
 assert.equal(rulesHit(exerciseRuleViolations({...small,playersMax:10},'U11'),'players_per_field').length,0);
 assert.equal(rulesHit(exerciseRuleViolations({...small,fieldSize:'40 × 26 m'},'U11'),'players_per_field').length,0,'größeres Feld trägt 12 Teilnehmende');
 assert.equal(rulesHit(exerciseRuleViolations({...small,fieldSize:'Je Paar 24 × 16 m'},'U11'),'players_per_field').length,0,'Stationsgröße wird nicht als Gruppenfeld gewertet');
});

test('Pflichtmaterial verlangt Ball und bei Tor-Themen ein Tor',()=>{
 assert.equal(rulesHit(exerciseRuleViolations({...clean,materials:'8 Hütchen'},'U9'),'required_material').length,1);
 assert.match(rulesHit(exerciseRuleViolations({...clean,materials:'8 Hütchen'},'U9'),'required_material')[0].message,/Ball/);
 const shooting={...clean,topic:'Torschuss',phase:'Abschluss',duration:10};
 const missing=rulesHit(exerciseRuleViolations(shooting,'U9'),'required_material');
 assert.equal(missing.length,1);
 assert.match(missing[0].message,/Thema Torschuss/);
 assert.equal(rulesHit(exerciseRuleViolations({...shooting,materials:'1 Ball, 1 Tor, 8 Hütchen'},'U9'),'required_material').length,0);
 const mini={...clean,organization:'Zwei Mini-Tore gegenüber auf 30 × 20 m.'};
 assert.equal(rulesHit(exerciseRuleViolations(mini,'U9'),'required_material').length,1);
 assert.equal(rulesHit(exerciseRuleViolations({...mini,materials:'1 Ball, 2 Minitore, 8 Hütchen'},'U9'),'required_material').length,0);
 const cone={...clean,organization:'Spiel auf vier Hüttentore; hinter jedem Hütchentor eine Fangzone.'};
 assert.equal(rulesHit(exerciseRuleViolations(cone,'U9'),'required_material').length,0,'Hüttentore brauchen kein Tor im Material');
});

test('Altersregeln melden Kopfball, Ballgröße, Feldlänge und zu große Spielform',()=>{
 const bad={...clean,title:'Kopfball-Duell',phase:'Spielform',fieldSize:'50 × 30 m',materials:'1 Ball, Ballgröße 5, 8 Hütchen',organization:'8 gegen 8 auf 50 × 30 m.'};
 const rules=new Set(exerciseRuleViolations(bad,'U9').map(v=>v.rule));
 for(const rule of ['heading','ball_size','field_length','game_format'])assert.ok(rules.has(rule),`${rule} fehlt`);
 assert.deepEqual(exerciseRuleViolations(bad,'U17 / U19').filter(v=>['heading','ball_size','field_length','game_format'].includes(v.rule)),[],'U17 verträgt Ballgröße 5, Kopfball, 50 m Feld und 8 gegen 8');
});

test('Katalogprüfung zählt je Altersgruppe nur bediente Übungen und bleibt strukturell konsistent',()=>{
 const result=evaluateCatalog(catalog);
 assert.equal(result.total,catalog.length);
 assert.equal(result.ageGroups.length,AGE_GROUPS.length);
 let violationSum=0;
 for(const row of result.ageGroups){
  const eligible=catalog.filter(e=>exerciseAges(e).includes(row.age));
  assert.equal(row.total,eligible.length,`${row.age}: Gesamtzahl`);
  const rowViolations=result.violations.filter(v=>v.ageGroup===row.age);
  assert.equal(row.violations,rowViolations.length,`${row.age}: Verstöße`);
  assert.equal(row.affected,new Set(rowViolations.map(v=>v.id)).size,`${row.age}: betroffene Übungen`);
  for(const [rule,count] of Object.entries(row.byRule))assert.equal(count,rowViolations.filter(v=>v.rule===rule).length,`${row.age}/${rule}`);
  violationSum+=row.violations;
 }
 assert.equal(violationSum,result.violations.length);
 assert.equal(result.affected,new Set(result.violations.map(v=>v.id)).size);
 for(const violation of result.violations){
  assert.ok(Object.hasOwn(RULES,violation.rule),`unbekannte Regel ${violation.rule}`);
  assert.ok(catalog.some(e=>e.id===violation.id),`unbekannte Übung ${violation.id}`);
  assert.ok(violation.message.length>10);
  assert.ok(exerciseAges(catalog.find(e=>e.id===violation.id)).includes(violation.ageGroup),'Altersgruppe muss zur Übung passen');
 }
 for(const rule of result.rules){
  assert.equal(rule.count,result.violations.filter(v=>v.rule===rule.id).length);
  assert.equal(rule.exercises.length,new Set(result.violations.filter(v=>v.rule===rule.id).map(v=>v.id)).size);
 }
 assert.ok(result.affected>0,'der Katalog hat bekannte Auffälligkeiten');
 assert.ok(result.affected<result.total,'die Prüfung sperrt nicht den ganzen Katalog');
 assert.ok(result.fieldAreaNotEvaluable.length>0,'Feldangaben ohne Rechteck werden ausgewiesen');
 assert.ok(result.fieldAreaNotEvaluable.every(id=>catalog.some(e=>e.id===id)));
});

test('Stichprobe ist je Altersgruppe deterministisch, phasendeckend und seed-abhängig',()=>{
 const first=sampleCatalog(catalog,{seed:42,size:10});
 const second=sampleCatalog(catalog,{seed:42,size:10});
 assert.deepEqual(first,second,'gleicher Seed ergibt dieselbe Liste');
 assert.notDeepEqual(sampleCatalog(catalog,{seed:43,size:10}),first,'anderer Seed wählt anders');
 assert.equal(first.seed,42);
 assert.equal(first.size,10);
 for(const [age] of AGE_GROUPS){
  const entries=first.groups[age];
  assert.equal(entries.length,10,`${age}: Stichprobengröße`);
  const ids=entries.map(e=>e.id);
  assert.equal(new Set(ids).size,ids.length,'keine doppelten IDs');
  const eligible=catalog.filter(e=>exerciseAges(e).includes(age));
  for(const entry of entries){
   const source=eligible.find(e=>e.id===entry.id);
   assert.ok(source,`${entry.id} bedient ${age} nicht`);
   assert.equal(entry.title,source.title);
   assert.equal(entry.phase,source.phase);
  }
  for(const phase of PHASES)assert.ok(entries.some(e=>e.phase===phase),`${age}: Phase ${phase} fehlt in der Stichprobe`);
 }
 const defaults=sampleCatalog(catalog);
 assert.equal(defaults.seed,CATALOG_RULES.seed);
 for(const [age] of AGE_GROUPS)assert.equal(defaults.groups[age].length,CATALOG_RULES.sampleSize);
 const small=sampleCatalog(catalog,{seed:1,size:3});
 for(const [age] of AGE_GROUPS)assert.equal(small.groups[age].length,3);
});

test('Bericht und Berichtsdaten liegen aktuell im Projekt',async()=>{
 const {markdown,json}=await buildAudit(catalog);
 const storedMarkdown=await readFile(new URL('../docs/katalog-regelpruefung.md',import.meta.url),'utf8');
 const storedJson=JSON.parse(await readFile(new URL('../docs/katalog-regelpruefung.json',import.meta.url),'utf8'));
 assert.equal(storedMarkdown,markdown,'docs/katalog-regelpruefung.md mit npm run catalog:audit neu erzeugen');
 assert.deepEqual(storedJson,json,'docs/katalog-regelpruefung.json mit npm run catalog:audit neu erzeugen');
 assert.ok(markdown.includes(`Geprüfte Übungen: **${catalog.length}**`));
 for(const row of json.ageGroups)assert.ok(markdown.includes(`| ${row.age} | ${row.total} |`),`${row.age} fehlt im Bericht`);
 for(const violation of json.violations)assert.ok(markdown.includes(violation.id),`${violation.id} fehlt in der Verstoßliste`);
});

test('CLI schreibt Bericht und Stichprobe, ohne den Katalog zu verändern',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'taktelio-audit-'));
 try{
  const before=await readFile(new URL('../data/exercises.json',import.meta.url),'utf8');
  const {stdout,stderr}=await run(process.execPath,['scripts/catalog-audit.mjs','--out-dir',dir,'--seed','7','--size','5'],{cwd:root});
  assert.match(stdout,/Regelprüfung: \d+ Verstöße in \d+ Übungen/);
  assert.equal(stderr,'');
  const after=await readFile(new URL('../data/exercises.json',import.meta.url),'utf8');
  assert.equal(after,before,'data/exercises.json bleibt unverändert');
  const files=(await readdir(dir)).sort();
  assert.deepEqual(files,['katalog-regelpruefung.json','katalog-regelpruefung.md','katalog-stichprobe.json']);
  const sample=JSON.parse(await readFile(path.join(dir,'katalog-stichprobe.json'),'utf8'));
  assert.equal(sample.seed,7);
  assert.equal(sample.size,5);
  assert.deepEqual(Object.keys(sample.groups),AGE_GROUPS.map(([age])=>age));
  for(const entries of Object.values(sample.groups))assert.equal(entries.length,5);
  const json=JSON.parse(await readFile(path.join(dir,'katalog-regelpruefung.json'),'utf8'));
  assert.equal(json.totals.exercises,catalog.length);
  assert.equal(json.seed,7);
  assert.equal(json.sampleSize,5);

  const quiet=await mkdtemp(path.join(os.tmpdir(),'taktelio-audit-quiet-'));
  try{
   await run(process.execPath,['scripts/catalog-audit.mjs','--out-dir',quiet,'--no-write'],{cwd:root});
   assert.deepEqual(await readdir(quiet),[],'--no-write schreibt keine Dateien');
  }finally{await rm(quiet,{recursive:true,force:true})}
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('catalog:validate bleibt grün und meldet die Regelprüfung nur zusammenfassend',async()=>{
 const {stdout}=await run(process.execPath,['scripts/catalog-validate.mjs'],{cwd:root});
 assert.match(stdout,new RegExp(`${catalog.length} Übungen gültig`));
 assert.match(stdout,/Regelprüfung: \d+ Verstöße in \d+ Übungen/);
});
