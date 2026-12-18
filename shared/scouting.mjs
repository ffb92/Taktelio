// Gemeinsamer Datenvertrag für Scouting-Beobachtungen (Datum, Gegner, Freitext).
// Der Server prüft jede Eingabe erneut; die Oberfläche nutzt dieselben Grenzen
// und Meldungen für sofortige Rückmeldung im Formular.
// Grundlage: docs/scouting-beobachtungen-spezifikation.md §5.
import {cleanText,localDate} from './events.mjs';

export const SCOUTING_OPPONENT_MAX=120;
export const SCOUTING_NOTE_MAX=1000;
export const SCOUTING_MIN_DATE='2020-01-01';
// Nur Doku/Konstante; die Frist rechnet der DB-Trigger (created_at + 12 Monate).
export const SCOUTING_RETENTION_MONTHS=12;
export const SCOUTING_SORTS=['datum_ab','datum_auf','erstellt_neu'];
export const SCOUTING_TIME_ZONE='Europe/Berlin';
// Höchstlänge der Suchbegriffe (Query-Parameter q und gegner).
export const SCOUTING_QUERY_MAX=100;

export const SCOUTING_DATE_MESSAGE='Bitte ein gültiges Datum angeben (JJJJ-MM-TT).';
export const SCOUTING_FUTURE_MESSAGE='Das Datum darf nicht in der Zukunft liegen.';
export const SCOUTING_OPPONENT_MESSAGE='Gegner: höchstens 120 Zeichen.';
export const SCOUTING_NOTE_MESSAGE='Freitext: höchstens 1.000 Zeichen.';
export const SCOUTING_QUERY_MESSAGE='Suche: höchstens 100 Zeichen.';
export const SCOUTING_TEAM_MESSAGE='Ungültige Mannschaft.';

const DATE_ONLY=/^(\d{4})-(\d{2})-(\d{2})$/;

// Heutiger Kalendertag in Berlin als JJJJ-MM-TT.
export function defaultObservationDate(now=Date.now()){return localDate(now,SCOUTING_TIME_ZONE)}

// Prüft Format, echtes Kalenderdatum und Bereich 2020-01-01 bis heute (Berlin).
export function validObservationDate(value,{today=defaultObservationDate()}={}){
 const match=typeof value==='string'?DATE_ONLY.exec(value):null;
 if(!match)return {ok:false,error:SCOUTING_DATE_MESSAGE};
 const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
 const check=new Date(Date.UTC(year,month-1,day));
 if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||check.getUTCDate()!==day)return {ok:false,error:SCOUTING_DATE_MESSAGE};
 if(value<SCOUTING_MIN_DATE)return {ok:false,error:SCOUTING_DATE_MESSAGE};
 if(value>today)return {ok:false,error:SCOUTING_FUTURE_MESSAGE};
 return {ok:true,date:value};
}

// Normalisiert {date, opponent, note} oder liefert {ok:false, error}.
// mode 'create': date optional (fehlt → date bleibt undefined, die DB setzt heute).
// mode 'update': date Pflicht. Prüfreihenfolge: date → opponent → note.
export function validObservationInput(input,{mode='create',today=defaultObservationDate()}={}){
 if(!input||typeof input!=='object'||Array.isArray(input))return {ok:false,error:'Ungültige Anfrage.'};
 let date;
 if(mode==='update'||input.date!==undefined){
  const checked=validObservationDate(input.date,{today});
  if(!checked.ok)return checked;
  date=checked.date;
 }
 // null oder fehlend bedeutet ''; nur Strings sind gültig.
 const opponent=cleanText(input.opponent??'',SCOUTING_OPPONENT_MAX);
 if(opponent===null)return {ok:false,error:SCOUTING_OPPONENT_MESSAGE};
 const note=cleanText(input.note??'',SCOUTING_NOTE_MAX);
 if(note===null)return {ok:false,error:SCOUTING_NOTE_MESSAGE};
 return {ok:true,date,opponent,note};
}
