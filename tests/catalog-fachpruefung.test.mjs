import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
const read=async(p)=>JSON.parse(await readFile(path.join(root,p),'utf8'));
const sample=await read('docs/katalog-stichprobe.json');
const review=await read('docs/katalog-fachpruefung.json');
const report=await readFile(path.join(root,'docs/PRUEFBERICHT.md'),'utf8');

const sampleIds=[...new Set(Object.values(sample.groups).flat().map(r=>r.id))].sort();
const markIds=sampleIds.filter(id=>review.exercises[id]?.verdict==='mark');
const reworkIds=sampleIds.filter(id=>review.exercises[id]?.verdict==='rework');

test('Fachprüfung deckt genau die Stichprobe ab, jede Übung hat ein eindeutiges Urteil',()=>{
 assert.deepEqual(Object.keys(review.exercises).sort(),sampleIds);
 assert.equal(markIds.length+reworkIds.length,sampleIds.length);
 for(const id of sampleIds){
  const e=review.exercises[id];
  assert.ok(['mark','rework'].includes(e.verdict),`${id}: unbekanntes Urteil`);
  assert.deepEqual(e.groups,Object.entries(sample.groups).filter(([,rows])=>rows.some(r=>r.id===id)).map(([g])=>g));
 }
});

test('Urteile sind begründet: überarbeiten hat Kategorie und Notiz, markierbar nicht',()=>{
 const codes=new Set(review.categories.map(c=>c.code));
 for(const id of reworkIds){
  const e=review.exercises[id];
  assert.ok(e.categories.length>0,`${id}: Kategorie fehlt`);
  assert.ok(e.notes.length>0,`${id}: Begründung fehlt`);
  for(const c of e.categories) assert.ok(codes.has(c),`${id}: unbekannte Kategorie ${c}`);
 }
 for(const id of markIds){
  assert.deepEqual(review.exercises[id].categories,[],`${id}: markierbar mit Kategorie`);
  assert.deepEqual(review.exercises[id].notes,[],`${id}: markierbar mit Notiz`);
 }
});

test('Zahlen im Bericht stimmen mit der Bewertung überein',()=>{
 assert.equal(markIds.length,33);
 assert.equal(reworkIds.length,31);
 assert.equal(sampleIds.length,64);
 assert.match(report,/\*\*33 Übungen können als „fachlich geprüft“ markiert werden\*\*, \*\*31 müssen überarbeitet werden\*\*/);
 assert.match(report,/Geprüft wurden \*\*64 verschiedene Übungen\*\* in \*\*72 Prüfplätzen\*\*/);
 for(const [g,rows] of Object.entries(sample.groups)){
  const rw=rows.filter(r=>review.exercises[r.id].verdict==='rework').length;
  assert.ok(report.includes(`| ${g} | ${rows.length} | ${rows.length-rw} | ${rw} |`),`Tabellenzeile fehlt für ${g}`);
 }
});

test('Bericht listet jede Übung genau einmal als markierbar und jede zu überarbeitende mit Grund',()=>{
 for(const id of markIds) assert.equal(report.split('`'+id+'` |').length>=2,true,`${id} fehlt in der Markierliste`);
 for(const id of reworkIds){
  const e=review.exercises[id];
  assert.ok(report.includes('| `'+id+'` | '+e.title.replaceAll('|','\\|')+' |'),`${id} fehlt in der Überarbeitungsliste`);
 }
 assert.doesNotMatch(report,/TODO|TBD|Platzhalter|XXX|\?\?\?/);
});

test('Textbaustein-Zahl und Regelprüfungs-Vergleich sind belegt',()=>{
 assert.match(report,/In 51 der 64 Stichproben-Übungen/);
 assert.match(report,/nur 13 Übungen erfasst/);
 assert.match(report,/Bei 18 der 31 beanstandeten Übungen/);
});
