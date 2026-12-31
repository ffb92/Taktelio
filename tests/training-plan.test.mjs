import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matches,normalizeRecord,schema,strictSchema,validatePlan} from '../shared/training-plan.mjs';
import {trainingRecord} from './fixtures/training-plan.mjs';

const blankRecord={criteria:{age:'U11',players:12,minutes:60,goal:'Passen',material:'',space:'',notes:''},mode:'new',plan:{title:'Neue Einheit',summary:'Selbst geplant.',blocks:['Einstieg','Abschluss'].map(phase=>({sourceExerciseId:'',title:phase,phase,minutes:30,groups:[12],organization:'',materials:'',fieldSize:'',steps:[''],coaching:[''],easier:'',harder:'',diagram:{caption:'',objects:[],arrows:[]}}))}};

test('complete legacy records are normalized without changing or losing their content',()=>{
 const record=trainingRecord();delete record.mode;delete record.plan.blocks[0].sourceExerciseId;
 record.createdAt='2026-11-14';
 const normalized=normalizeRecord(record);
 assert.equal(normalized.mode,'hybrid');assert.equal(normalized.plan.blocks[0].sourceExerciseId,'');
 assert.equal(normalized.createdAt,record.createdAt);assert.equal(record.mode,undefined);
 assert.equal(Object.hasOwn(record.plan.blocks[0],'sourceExerciseId'),false);
});

test('malformed records, unsafe diagrams and inconsistent training totals are rejected',()=>{
 const changes=[
  r=>r.criteria={},r=>r.criteria.age='unknown',r=>r.criteria.players=25,
  r=>r.criteria.notes=[],r=>r.mode='other',r=>r.plan.blocks={},r=>r.plan.blocks=[{}],
  r=>r.plan.blocks[0]=null,r=>delete r.plan.blocks[0].groups,
  r=>r.plan.blocks[0].groups=[6],r=>r.plan.blocks[0].minutes=10,
  r=>r.plan.blocks[0].steps='wrong',r=>r.plan.blocks[0].diagram.objects=[{x:101,y:0,label:'',kind:'player',team:0}],
 ];
 for(const change of changes){const record=trainingRecord();change(record);assert.equal(normalizeRecord(record),null)}
 for(const record of [null,[],{},'plan'])assert.equal(normalizeRecord(record),null);
});

test('stored plans tolerate empty free text, fresh AI output stays strict',()=>{
 assert.ok(matches(blankRecord.plan,schema));
 assert.ok(normalizeRecord(blankRecord));
 assert.ok(!matches(blankRecord.plan,strictSchema));
 for(const change of [
  block=>block.organization='',
  block=>block.materials='',
  block=>block.fieldSize='',
  block=>block.easier='',
  block=>block.harder='',
  block=>block.steps=[''],
  block=>block.coaching=[''],
  block=>block.diagram.caption='',
 ]){
  const record=structuredClone(trainingRecord());change(record.plan.blocks[0]);
  assert.ok(matches(record.plan,schema),'tolerantes Schema lehnt leeres Feld ab');
  assert.ok(!matches(record.plan,strictSchema),'strictSchema muss leere Felder ablehnen');
  assert.ok(normalizeRecord(record),'gespeicherter Entwurf bleibt lesbar');
 }
 // Pflichtfelder bleiben für beide Schemata Pflicht.
 for(const change of [b=>b.title='',b=>b.minutes=0,b=>b.groups=[],b=>b.steps=[]]){
  const record=structuredClone(trainingRecord());change(record.plan.blocks[0]);
  assert.ok(!matches(record.plan,schema));
  assert.ok(!matches(record.plan,strictSchema));
 }
});

test('plan quality fields keep old plans readable and reject invalid values in both schemas',()=>{
 const legacy=trainingRecord().plan;
 assert.ok(matches(legacy,schema));
 const example=JSON.parse(readFileSync(new URL('../docs/beispiel-plan-c-jugend.json',import.meta.url),'utf8'));
 assert.ok(matches(example,schema)&&matches(example,strictSchema));
 assert.ok(validatePlan(example,{minutes:90,players:18}));
 const withChange=change=>({...example,blocks:example.blocks.map((b,i)=>i?b:{...b,...change})});
 // Ungültige Werte lehnen beide Schemata ab.
 for(const change of [{bufferMinutes:-1},{bufferMinutes:2.5},{bufferMinutes:121},{progressionType:'aufwaermen'},{goalkeeperRole:'zuschauer'},{learningGoal:'x'.repeat(301)}]){
  assert.ok(!matches(withChange(change),schema),JSON.stringify(change));
  assert.ok(!matches(withChange(change),strictSchema),JSON.stringify(change));
 }
 // Zu kurze Texte duldet das gespeicherte Schema (Warnung im Editor), frische KI-Ausgaben nicht.
 for(const change of [{learningGoal:'kurz'},{successCriteria:'8 von 10'},{progressionNote:'zu kurz'},{goalkeeperNote:'hilft'}]){
  assert.ok(matches(withChange(change),schema),JSON.stringify(change));
  assert.ok(!matches(withChange(change),strictSchema),JSON.stringify(change));
 }
});
