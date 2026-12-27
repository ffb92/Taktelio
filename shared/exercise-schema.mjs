import {object,string,array,integer,point,matches} from './training-plan.mjs';
import {ageRule,blockRuleIssues} from './age-rules.mjs';

// Feste Schwerpunktliste des Übungskatalogs und der Übungsentwürfe.
export const EXERCISE_TOPICS=['Dribbling','Ballgefühl','Passspiel','Ballannahme','Torschuss','Flanken','Kopfball','Ballhalten','Freilaufen','Überzahl','Spielaufbau','Spielverlagerung','Verteidigen','Pressing','Umschalten','Spielform','Standards','Torwart','Koordination','Schnelligkeit'];
export const INTENSITIES=['niedrig','mittel','hoch'];
// Untergrenzen der Textfelder, die auch Katalog, Vereinsspeicher und Formular prüfen.
export const EXERCISE_TEXT_LIMITS={learningGoal:[5,300],successCriteria:[12,300],workRest:[3,300]};

// Ein einzelner Übungsentwurf. Gleiche Felder wie im Planblock, aber mit
// Alters- und Teilnehmerbereich statt fester Einheit.
export const exerciseSchema=object({
 title:string,topic:{type:'string',enum:EXERCISE_TOPICS},
 phase:{type:'string',enum:['Einstieg','Hauptteil','Spielform','Abschluss']},
 ageMin:integer(5,18),ageMax:integer(5,18),
 playersMin:integer(1,40),playersMax:integer(1,40),
 duration:integer(1,120),
 fieldSize:string,materials:string,organization:string,
 steps:array(string,1,8),
 coaching:array(string,1,5),
 easier:string,harder:string,
 learningGoal:{type:'string',minLength:EXERCISE_TEXT_LIMITS.learningGoal[0],maxLength:EXERCISE_TEXT_LIMITS.learningGoal[1]},
 successCriteria:{type:'string',minLength:EXERCISE_TEXT_LIMITS.successCriteria[0],maxLength:EXERCISE_TEXT_LIMITS.successCriteria[1]},
 intensity:{type:'string',enum:INTENSITIES},
 workRest:{type:'string',minLength:EXERCISE_TEXT_LIMITS.workRest[0],maxLength:EXERCISE_TEXT_LIMITS.workRest[1]},
 diagram:object({
  caption:string,
  objects:array(point,0,60),
  arrows:array(object({x1:integer(0,100),y1:integer(0,100),x2:integer(0,100),y2:integer(0,100),kind:{type:'string',enum:['pass','run']}}),0,20),
 }),
});

export const TARGET_AGE={'U9':9,'U11':11,'U13':13,'U15':15,'U17 / U19':17,'Senioren':18};

// Prüft die Antwort der KI gegen Vertrag, Vorgaben und Altersregeln.
export function exerciseProblems(exercise,criteria){
 if(!matches(exercise,exerciseSchema))return ['schema'];
 const issues=[];
 const age=TARGET_AGE[criteria.age];
 if(!Number.isInteger(age))issues.push('age_range');
 else if(exercise.ageMin>age||exercise.ageMax<age)issues.push('age_range');
 if(exercise.playersMin>criteria.players||exercise.playersMax<criteria.players)issues.push('players_range');
 if(exercise.duration<1||exercise.duration>criteria.minutes)issues.push('duration_range');
 for(const code of blockRuleIssues(exercise,ageRule(criteria.age)))issues.push(code);
 return issues;
}

export function exerciseIssueMessage(issues){
 if(issues.includes('schema'))return 'Die KI-Antwort hatte keinen gültigen Aufbau.';
 if(issues.includes('age_range'))return 'Die Altersangabe passt nicht zur gewählten Gruppe.';
 if(issues.includes('players_range'))return 'Die Teilnehmerzahl passt nicht zur Vorgabe.';
 if(issues.includes('duration_range'))return 'Die Übungsdauer ist länger als die ganze Einheit.';
 if(issues.includes('heading'))return 'Der Entwurf enthielt Kopfballtraining, das für diese Altersgruppe nicht vorgesehen ist.';
 if(issues.includes('ball'))return 'Die Ballgröße passt nicht zur Altersgruppe.';
 if(issues.includes('field'))return 'Die Feldgröße passt nicht zur Altersgruppe.';
 if(issues.includes('game_format'))return 'Die Spielform ist für diese Altersgruppe zu groß.';
 return 'Die KI konnte die Übung nicht regelgerecht erstellen.';
}
