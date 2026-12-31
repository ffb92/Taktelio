import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matches,schema,validatePlan,normalizeRecord} from '../shared/training-plan.mjs';
import {
 FLAKOES,bufferForBlock,bufferIssue,bufferProblem,bufferSessionBounds,bufferSessionIssue,blockQualityIssues,blockQualityMessages,
 goalkeeperGameIssue,goalkeeperNoteIssue,goalkeeperRoleIssue,goalkeeperSessionIssue,learningGoalIssue,
 netPlayBufferIssue,netPlayBounds,netPlayCeilingIssue,netPlayTotal,placeholderPhrase,planQualityIssues,planQualityMessages,progressionNoteIssue,
 progressionOrderIssue,progressionTypeIssue,progressionVarietyIssue,successCriteriaIssue,successCriteriaProblem,
} from '../shared/plan-quality.mjs';
import {planProblems} from '../shared/plan-edit.mjs';
import {planIssues,planPrompt} from '../worker/api.mjs';
import {trainingRecord} from './fixtures/training-plan.mjs';
import {catalog} from '../worker/catalog.mjs';

const criteria={age:'U15',players:18,minutes:90,goal:'Passspiel und Verlagerung',material:'Bälle, Hütchen, 2 Tore',space:'Großfeld',notes:''};

// Vollständiger, gültiger Block (Nicht-Pause) als Ausgangspunkt für Negativfälle.
const goodBlock=(overrides={})=>({
 sourceExerciseId:'',title:'Passspiel über 15 m',phase:'Hauptteil',minutes:30,groups:[9,9],
 organization:'Zwei Felder 35 × 25 m',materials:'4 Bälle, 16 Hütchen',fieldSize:'35 × 25 m',
 steps:['Passen über 15 m','Anspieler wechseln'],coaching:['Kontakt zur freien Seite'],easier:'Anspieler nimmt an',
 harder:'Direktpass',intensity:'mittel',workRest:'4 × 3 Min., 90 Sek. Pause',netPlayingMinutes:12,
 learningGoal:'Passspiel über 15 m unter Gegnerdruck',
 successCriteria:'8 von 10 Pässen über 15 m kommen in 4 Minuten zum Mitspieler',
 progressionType:'isoliert',progressionNote:'Steigert das Passspiel durch längere Distanz und Gegnerdruck.',
 goalkeeperRole:'eigene_torwartuebung',goalkeeperNote:'Torwart übt parallel Fangtechnik mit dem Co-Trainer.',
 bufferMinutes:4,diagram:{caption:'Gruppe',objects:[],arrows:[]},
 ...overrides,
});
const goodPlan=blocks=>({title:'Training',summary:'Passspiel und Verlagerung',blocks});

test('each rule has a positive and a negative example',()=>{
 // Lernziel
 assert.equal(learningGoalIssue(goodBlock()),null);
 assert.equal(learningGoalIssue(goodBlock({learningGoal:'kurz'})),'learning_goal');
 assert.equal(learningGoalIssue(goodBlock({learningGoal:'   '})),'learning_goal');
 assert.equal(learningGoalIssue(goodBlock({phase:'Pause',learningGoal:undefined})),null);

 // Erfolgskriterium: Länge, Ziffer, Floskel
 assert.equal(successCriteriaProblem(goodBlock()),null);
 assert.equal(successCriteriaProblem(goodBlock({successCriteria:'8 von 10'})),'short');
 assert.equal(successCriteriaIssue(goodBlock({successCriteria:'8 von 10'})),'success_criteria');
 assert.equal(successCriteriaProblem(goodBlock({successCriteria:''})),'missing');
 assert.equal(successCriteriaProblem(goodBlock({successCriteria:'Besseres Zusammenspiel im Angriff'})),'placeholder');
 assert.equal(successCriteriaProblem(goodBlock({successCriteria:'Zeigt Verbesserung der Technik im Angriff'})),'placeholder');
 assert.equal(successCriteriaProblem(goodBlock({successCriteria:'Die Pässe kommen sicher beim Mitspieler an'})),'no_digit');
 assert.equal(placeholderPhrase('Verbesserung der Technik'),'verbesserung der technik');
 for(const phrase of FLAKOES)assert.equal(placeholderPhrase(`Bitte ${phrase} zeigen`),phrase);

 // Methodische Progression je Block
 assert.equal(progressionTypeIssue(goodBlock()),null);
 assert.equal(progressionTypeIssue(goodBlock({progressionType:'aufwaermen'})),'progression_type');
 assert.equal(progressionTypeIssue(goodBlock({progressionType:undefined})),'progression_type');
 assert.equal(progressionNoteIssue(goodBlock()),null);
 assert.equal(progressionNoteIssue(goodBlock({progressionNote:'zu kurz'})),'progression_note');

 // Torwartrolle
 assert.equal(goalkeeperRoleIssue(goodBlock()),null);
 assert.equal(goalkeeperRoleIssue(goodBlock({goalkeeperRole:'zuschauer'})),'goalkeeper_role');
 assert.equal(goalkeeperRoleIssue(goodBlock({goalkeeperRole:undefined})),'goalkeeper_role');
 assert.equal(goalkeeperNoteIssue(goodBlock()),null);
 assert.equal(goalkeeperNoteIssue(goodBlock({goalkeeperNote:'hilft'})),'goalkeeper_note');
 assert.equal(goalkeeperGameIssue(goodBlock({phase:'Spielform',goalkeeperRole:'integriert_aktiv'})),null);
 assert.equal(goalkeeperGameIssue(goodBlock({phase:'Spielform',goalkeeperRole:'nicht_beteiligt'})),'goalkeeper_game');
 assert.equal(goalkeeperGameIssue(goodBlock({phase:'Hauptteil',progressionType:'spiel',goalkeeperRole:'eigene_torwartuebung'})),'goalkeeper_game');
 assert.equal(goalkeeperGameIssue(goodBlock({phase:'Hauptteil',progressionType:'spiel',goalkeeperRole:'integriert_passiv'})),null);

 // Zeitpuffer je Block
 assert.equal(bufferProblem(goodBlock()),null);
 assert.equal(bufferProblem(goodBlock({bufferMinutes:undefined})),'missing');
 assert.equal(bufferProblem(goodBlock({bufferMinutes:-1})),'negative');
 assert.equal(bufferProblem(goodBlock({bufferMinutes:2.5})),'not_integer');
 assert.equal(bufferProblem(goodBlock({minutes:10,bufferMinutes:11})),'over_block');
 assert.equal(bufferProblem(goodBlock({minutes:30,bufferMinutes:8})),'over_quarter');
 assert.equal(bufferProblem(goodBlock({minutes:10,bufferMinutes:0})),'under_min');
 assert.equal(bufferProblem(goodBlock({minutes:15,bufferMinutes:2})),null);
 assert.equal(bufferProblem(goodBlock({minutes:10,bufferMinutes:2})),null);
 assert.equal(bufferProblem(goodBlock({phase:'Pause',bufferMinutes:0})),null);
 assert.equal(bufferProblem(goodBlock({phase:'Pause',bufferMinutes:undefined})),null);
 assert.equal(bufferProblem(goodBlock({phase:'Pause',bufferMinutes:1})),'pause');
 assert.equal(bufferIssue(goodBlock({minutes:30,bufferMinutes:20})),'buffer');
 assert.equal(bufferIssue(goodBlock({phase:'Pause',bufferMinutes:2})),'buffer');

 // Spielzeit + Puffer gegen Blockdauer
 assert.equal(netPlayBufferIssue(goodBlock()),null);
 assert.equal(netPlayBufferIssue(goodBlock({netPlayingMinutes:27,bufferMinutes:4})),'net_play');
 assert.equal(netPlayBufferIssue(goodBlock({netPlayingMinutes:26,bufferMinutes:4})),null);

 // Progression über die Einheit
 assert.equal(progressionVarietyIssue(goodPlan([goodBlock(),goodBlock({progressionType:'spielform',phase:'Spielform'})])),null);
 assert.equal(progressionVarietyIssue(goodPlan([goodBlock(),goodBlock()])),'progression_variety');
 assert.equal(progressionOrderIssue(goodPlan([goodBlock({progressionType:'einstieg'}),goodBlock({progressionType:'spielform'}),goodBlock({progressionType:'abschluss'})])),null);
 assert.equal(progressionOrderIssue(goodPlan([goodBlock({progressionType:'spielform'}),goodBlock({progressionType:'isoliert'})])),'progression_order');
 // Pausen zählen weder bei Vielfalt noch bei der Rangfolge mit.
 assert.equal(progressionVarietyIssue(goodPlan([goodBlock({progressionType:'isoliert'}),goodBlock({phase:'Pause',bufferMinutes:0})])),'progression_variety');
 assert.equal(progressionOrderIssue(goodPlan([goodBlock({progressionType:'spiel'}),goodBlock({phase:'Pause',bufferMinutes:0}),goodBlock({progressionType:'isoliert'})])),'progression_order');

 // Torwart über die Einheit
 assert.equal(goalkeeperSessionIssue(goodPlan([goodBlock(),goodBlock({goalkeeperRole:'integriert_aktiv'})])),null);
 assert.equal(goalkeeperSessionIssue(goodPlan([goodBlock({goalkeeperRole:'nicht_beteiligt'}),goodBlock({goalkeeperRole:'nicht_beteiligt'})])),'goalkeeper_session');

 // Zeitpuffer über die Einheit (Toleranz: 8–25 %, gerundet auf ganze Minuten)
 assert.deepEqual(bufferSessionBounds(90),{min:8,max:22});
 assert.deepEqual(bufferSessionBounds(60),{min:5,max:15});
 assert.deepEqual(bufferSessionBounds(47),{min:4,max:11});
 const three=a=>goodPlan([goodBlock({bufferMinutes:a}),goodBlock({bufferMinutes:a}),goodBlock({bufferMinutes:a})]);
 assert.equal(bufferSessionIssue(three(4),criteria),null); // 12 von 8–22
 assert.equal(bufferSessionIssue(three(2),criteria),'buffer_session'); // 6 < 8
 assert.equal(bufferSessionIssue(three(7),criteria),null); // 21 ≤ 22
 assert.equal(bufferSessionIssue(three(8),criteria),'buffer_session'); // 24 > 22
});

test('combined block and plan rules report codes and clear German messages with block numbers',()=>{
 const bad=goodBlock({successCriteria:'Besseres Zusammenspiel im Angriff',goalkeeperRole:'zuschauer',bufferMinutes:8});
 assert.deepEqual(blockQualityIssues(bad),['success_criteria','goalkeeper_role','buffer']); // 8 > floor(30/4)=7, 12+8 ≤ 30

 const plan=goodPlan([goodBlock({progressionType:'spielform',phase:'Spielform',goalkeeperRole:'nicht_beteiligt'}),goodBlock({progressionType:'isoliert'})]);
 assert.deepEqual(planQualityIssues(plan,criteria),['block_1:goalkeeper_game','progression_order']);
 const messages=planQualityMessages(plan,criteria);
 assert.ok(messages.some(m=>/^Block 1 ist eine Spielform ohne Torwart/.test(m)));
 assert.ok(messages.some(m=>/Block 2 \(isoliert\) fällt methodisch hinter Block 1 \(spielform\) zurück/.test(m)));

 assert.ok(blockQualityMessages(goodBlock({successCriteria:'Besseres Zusammenspiel im Angriff'}),1).some(m=>/^Block 2: Das Erfolgskriterium ist eine Floskel \(„besseres zusammenspiel“\)/.test(m)));
 assert.ok(blockQualityMessages(goodBlock({bufferMinutes:undefined}),0).some(m=>/^Block 1 hat keinen Zeitpuffer/.test(m)));
 assert.ok(blockQualityMessages(goodBlock({phase:'Pause',bufferMinutes:2}),2).some(m=>/^Block 3 ist eine Pause\. Pausenblöcke haben bufferMinutes 0\./.test(m)));
 const session=planQualityMessages(goodPlan([goodBlock({goalkeeperRole:'nicht_beteiligt',bufferMinutes:3})]),{...criteria,minutes:30});
 assert.ok(session.some(m=>/Kein Block bezieht den Torwart ein/.test(m)));
 const buffer=planQualityMessages(goodPlan([goodBlock({bufferMinutes:1})]),{...criteria,minutes:30});
 assert.ok(buffer.some(m=>/Zeitpuffer im Plan beträgt 1 Minuten; vorgesehen sind 3 bis 7 Minuten/.test(m)));
});

test('the documented example plan passes every quality rule without warnings',()=>{
 const plan=JSON.parse(readFileSync(new URL('../docs/beispiel-plan-c-jugend.json',import.meta.url),'utf8'));
 assert.ok(matches(plan,schema));
 assert.ok(validatePlan(plan,criteria));
 assert.deepEqual(planQualityIssues(plan,criteria),[]);
 assert.deepEqual(planQualityMessages(plan,criteria),[]);
 assert.deepEqual(planIssues(plan,criteria,catalog,'new'),[]);
 const result=planProblems({criteria,mode:'hybrid',plan});
 assert.deepEqual(result.structural,[]);
 assert.deepEqual(result.warnings,[]);
});

test('legacy plans without the new fields stay valid and only warn in the editor',()=>{
 const record=trainingRecord();
 assert.ok(matches(record.plan,schema));
 assert.ok(validatePlan(record.plan,record.criteria));
 assert.deepEqual(normalizeRecord(record),record);
 const result=planProblems(record);
 assert.deepEqual(result.structural,[]);
 for(const code of ['block_1:learning_goal','block_1:success_criteria','block_1:progression_type','block_1:progression_note','block_1:goalkeeper_role','block_1:goalkeeper_note','block_1:buffer','block_2:buffer','progression_variety','goalkeeper_session','buffer_session'])assert.ok(result.warnings.includes(code),code);
 assert.equal(new Set(result.warnings).size,result.warnings.length);
});

test('fresh AI plans are checked strictly and the error message names the concrete block problem',()=>{
 // Minuten 30+60=90, Puffer 4+10=14, Spielzeit je 12 netto.
 const issues=planIssues(goodPlan([
  goodBlock({successCriteria:'Besseres Zusammenspiel im Angriff'}),
  goodBlock({minutes:60,progressionType:'spielform',phase:'Spielform',goalkeeperRole:'integriert_aktiv',goalkeeperNote:'Torwart spielt aktiv mit und wird angespielt.',bufferMinutes:10}),
 ]),criteria,catalog,'new');
 assert.deepEqual(issues,['block_1:success_criteria']);
 const messages=planQualityMessages(goodPlan([goodBlock({successCriteria:'Besseres Zusammenspiel im Angriff'}),goodBlock()]),criteria);
 assert.match(messages[0],/^Block 1: Das Erfolgskriterium ist eine Floskel/);

 const withoutFields=goodBlock();
 delete withoutFields.learningGoal;
 delete withoutFields.goalkeeperRole;
 const missing=planIssues(goodPlan([
  withoutFields,
  goodBlock({minutes:60,progressionType:'spielform',phase:'Spielform',goalkeeperRole:'integriert_aktiv',goalkeeperNote:'Torwart spielt aktiv mit und wird angespielt.'}),
 ]),criteria,catalog,'new');
 assert.deepEqual(missing,['block_1:learning_goal','block_1:goalkeeper_role']);
});

test('falling progression warns without rejecting a varied plan; a single stage still fails',()=>{
 const game=goodBlock({phase:'Spielform',progressionType:'spielform',goalkeeperRole:'integriert_aktiv',minutes:60});
 const plan=goodPlan([game,goodBlock()]);
 assert.deepEqual(planProblems({criteria,plan}).warnings,['progression_order']);
 assert.deepEqual(planIssues(plan,criteria,catalog,'new'),[]);
 assert.deepEqual(planIssues(goodPlan([game,goodBlock({progressionType:'spielform'})]),criteria,catalog,'new'),['progression_variety']);
});

test('a fresh plan that breaks the hard schema falls back to the generic schema code',()=>{
 // Grenzen wie Zusatzfelder oder Enum-Verstöße scheitern schon an strictSchema;
 // das Modellschema erzwingt sie, deshalb greift dort nur die Sammelmeldung.
 const game=goodBlock({phase:'Spielform',progressionType:'spielform',goalkeeperRole:'integriert_aktiv',minutes:60});
 for(const bad of [null,{blocks:[null,{}]},goodPlan([game,goodBlock({groups:null})]),goodPlan([game,goodBlock({learningGoal:'x'.repeat(301)})])]){
  assert.deepEqual(planIssues(bad,criteria,catalog,'new'),['schema']);
 }
});

test('buffer tolerance is documented and enforced at the boundaries',()=>{
 // 15 % Richtwert, mindestens 1 Minute ab 10 Minuten Blockzeit, höchstens ein Viertel.
 assert.equal(bufferProblem(goodBlock({minutes:5,bufferMinutes:0})),null);
 assert.equal(bufferProblem(goodBlock({minutes:5,bufferMinutes:1})),null);
 assert.equal(bufferProblem(goodBlock({minutes:5,bufferMinutes:2})),'over_quarter');
 assert.equal(bufferProblem(goodBlock({minutes:9,bufferMinutes:0})),null);
 assert.equal(bufferProblem(goodBlock({minutes:10,bufferMinutes:0})),'under_min');
 assert.equal(bufferProblem(goodBlock({minutes:10,bufferMinutes:1})),null);
 assert.equal(bufferProblem(goodBlock({minutes:10,bufferMinutes:3})),'over_quarter');
 assert.equal(bufferProblem(goodBlock({minutes:120,bufferMinutes:30})),null);
 assert.equal(bufferProblem(goodBlock({minutes:120,bufferMinutes:31})),'over_quarter');
 // Gesamteinheit: ceil(8 %) bis floor(25 %).
 assert.deepEqual(bufferSessionBounds(30),{min:3,max:7});
 assert.equal(bufferSessionIssue(goodPlan([goodBlock({bufferMinutes:2})]),{...criteria,minutes:30}),'buffer_session');
 assert.equal(bufferSessionIssue(goodPlan([goodBlock({bufferMinutes:3})]),{...criteria,minutes:30}),null);
 assert.equal(bufferSessionIssue(goodPlan([goodBlock({bufferMinutes:7})]),{...criteria,minutes:30}),null);
});

test('the deterministic buffer follows 15 percent inside the quarter and minimum limits',()=>{
 assert.equal(bufferForBlock(0),0);
 assert.equal(bufferForBlock(5),1);
 assert.equal(bufferForBlock(10),2);
 assert.equal(bufferForBlock(15),2);
 assert.equal(bufferForBlock(30),5);
 assert.equal(bufferForBlock(120),18);
 assert.equal(bufferForBlock('30'),0);
 for(let minutes=1;minutes<=120;minutes++){
  const value=bufferForBlock(minutes);
  assert.ok(Number.isInteger(value)&&value>=0);
  assert.ok(value<=Math.floor(0.25*minutes));
  if(minutes>=10)assert.ok(value>=1);
 }
});

test('net playing time is capped at 1.5 times the target and 70 percent of the session',()=>{
 assert.deepEqual(netPlayBounds({age:'U15',minutes:90}),{min:24,max:36});
 assert.deepEqual(netPlayBounds({age:'U17 / U19',minutes:90}),{min:16,max:24});
 assert.deepEqual(netPlayBounds({age:'U11',minutes:30}),{min:15,max:21});
 const game=goodBlock({phase:'Spielform',netPlayingMinutes:20,progressionType:'spielform',progressionNote:'Überträgt das Passspiel in die Spielform 4 gegen 4 plus Torwart.',goalkeeperRole:'integriert_aktiv',goalkeeperNote:'Torwart spielt aktiv mit und wird angespielt.'});
 const over=goodPlan([goodBlock({netPlayingMinutes:20}),game]);
 assert.equal(netPlayTotal(over),40);
 assert.equal(netPlayCeilingIssue(over,criteria),'net_play_max');
 assert.ok(planQualityIssues(over,criteria).includes('net_play_max'));
 const messages=planQualityMessages(over,criteria);
 assert.ok(messages.some(m=>/Nettospielzeit im Plan: 40 Minuten\. Vorgesehen sind 24 bis 36 Minuten/.test(m)),messages.join(' | '));
 // Unterhalb der Obergrenze bleibt die Regel still.
 const within=goodPlan([goodBlock({netPlayingMinutes:16}),{...game,netPlayingMinutes:16}]);
 assert.equal(netPlayCeilingIssue(within,criteria),null);
 assert.ok(!planQualityIssues(within,criteria).includes('net_play_max'));
 // 30 Minuten U11: 15 ist Pflicht, mehr als 21 wird angemahnt.
 const short=goodPlan([goodBlock({netPlayingMinutes:22})]);
 assert.equal(netPlayCeilingIssue(short,{age:'U11',minutes:30}),'net_play_max');
});

test('every quality rule explains itself in a concrete German message',()=>{
 const message=block=>blockQualityMessages(block,0).join(' ');
 assert.match(message(goodBlock({learningGoal:''})),/^Block 1 hat kein Lernziel\./);
 assert.match(message(goodBlock({successCriteria:''})),/^Block 1 hat kein Erfolgskriterium\./);
 assert.match(message(goodBlock({successCriteria:'Die Pässe kommen sicher beim Mitspieler an'})),/^Block 1: Das Erfolgskriterium enthält keine Zahl/);
 assert.match(message(goodBlock({progressionType:'aufwaermen'})),/^Block 1 hat keinen gültigen Progressionstyp\. Erlaubt sind: einstieg, isoliert, spielform, spiel, abschluss\./);
 assert.match(message(goodBlock({progressionNote:'kurz'})),/^Block 1: Die Progressionsnotiz fehlt oder ist zu kurz/);
 assert.match(message(goodBlock({goalkeeperRole:'zuschauer'})),/^Block 1 hat keine gültige Torwartrolle\. Erlaubt sind:/);
 assert.match(message(goodBlock({goalkeeperNote:'hilft'})),/^Block 1: Die Torwartaufgabe fehlt oder ist zu kurz/);
 assert.match(message(goodBlock({bufferMinutes:undefined})),/^Block 1 hat keinen Zeitpuffer\./);
 assert.match(message(goodBlock({bufferMinutes:-1})),/^Block 1: Der Zeitpuffer darf nicht negativ sein\./);
 assert.match(message(goodBlock({bufferMinutes:2.5})),/^Block 1: Der Zeitpuffer \(bufferMinutes\) muss eine ganze Zahl/);
 assert.ok(planQualityMessages(goodPlan([goodBlock(),goodBlock()]),criteria).some(m=>/^Alle 2 Trainingsblöcke haben denselben Progressionstyp \(„isoliert“\)\./.test(m)));
});

test('the plan prompt states the quality requirements for every new field',()=>{
 const prompt=planPrompt(criteria);
 for(const marker of ['learningGoal','successCriteria','Ziffer','Floskel','progressionType','progressionNote','mindestens zwei verschiedene Typen','goalkeeperRole','goalkeeperNote','bufferMinutes']){
  assert.ok(prompt.includes(marker),marker);
 }
});
