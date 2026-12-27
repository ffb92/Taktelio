// Gemeinsamer Datenvertrag für Scouting: Spielerprofil und datierte Notizen.
// Der Server prüft jede Eingabe erneut; die Oberfläche nutzt dieselben Grenzen
// und Meldungen für sofortige Rückmeldung im Formular.
import {cleanText,isUuid,localDate} from './events.mjs';

export const SCOUTING_NAME_MAX=120;
export const SCOUTING_POSITION_MAX=60;
export const SCOUTING_CLUB_MAX=120;
export const SCOUTING_CURRENT_TEAM_MAX=80;
export const SCOUTING_PHONE_MAX=40;
export const SCOUTING_EMAIL_MAX=120;
export const SCOUTING_SOCIAL_MAX=300;
export const SCOUTING_SOURCE_MAX=120;
export const SCOUTING_OPPONENT_MAX=120;
export const SCOUTING_NOTE_MAX=1000;
export const SCOUTING_QUERY_MAX=100;
export const SCOUTING_TIME_ZONE='Europe/Berlin';
export const SCOUTING_MIN_DATE='2020-01-01';
export const SCOUTING_BIRTH_YEAR_MIN=1940;
export const SCOUTING_BIRTH_YEAR_MAX=2100;
export const SCOUTING_HEIGHT_MIN=100;
export const SCOUTING_HEIGHT_MAX=250;
export const SCOUTING_RATING_MIN=1;
export const SCOUTING_RATING_MAX=5;

export const SCOUTING_STATUSES=['new','watching','contact','trial','signed','declined'];
export const SCOUTING_STATUS_LABELS={
 new:'Neu',watching:'Beobachten',contact:'Kontakt',trial:'Probetraining',signed:'Zugesagt',declined:'Abgesagt',
};
export const SCOUTING_FEET=['','left','right','both'];
export const SCOUTING_FOOT_LABELS={'':'Keine Angabe',left:'Links',right:'Rechts',both:'Beidfüßig'};

export const SCOUTING_DATE_MESSAGE='Bitte ein gültiges Datum angeben (JJJJ-MM-TT).';
export const SCOUTING_FUTURE_MESSAGE='Das Datum darf nicht in der Zukunft liegen.';
export const SCOUTING_NAME_MESSAGE='Bitte einen Namen mit höchstens 120 Zeichen angeben.';
export const SCOUTING_BIRTH_YEAR_MESSAGE='Geburtsjahr: bitte eine Jahreszahl zwischen 1940 und 2100 angeben.';
export const SCOUTING_POSITION_MESSAGE='Position: höchstens 60 Zeichen.';
export const SCOUTING_FOOT_MESSAGE='Bitte einen gültigen Fuß angeben.';
export const SCOUTING_HEIGHT_MESSAGE='Größe: bitte einen Wert zwischen 100 und 250 cm angeben.';
export const SCOUTING_CLUB_MESSAGE='Aktueller Verein: höchstens 120 Zeichen.';
export const SCOUTING_CURRENT_TEAM_MESSAGE='Mannschaft: höchstens 80 Zeichen.';
export const SCOUTING_PHONE_MESSAGE='Telefon: höchstens 40 Zeichen.';
export const SCOUTING_EMAIL_MESSAGE='E-Mail: höchstens 120 Zeichen.';
export const SCOUTING_SOCIAL_MESSAGE='Social Media: höchstens 300 Zeichen.';
export const SCOUTING_STATUS_MESSAGE='Ungültiger Status.';
export const SCOUTING_RATING_MESSAGE='Bewertung: bitte 1 bis 5 Sterne oder keine Angabe.';
export const SCOUTING_SOURCE_MESSAGE='Quelle: höchstens 120 Zeichen.';
export const SCOUTING_TEAM_MESSAGE='Ungültige Mannschaft.';
export const SCOUTING_OPPONENT_MESSAGE='Gegner: höchstens 120 Zeichen.';
export const SCOUTING_NOTE_MESSAGE='Freitext: höchstens 1.000 Zeichen.';
export const SCOUTING_QUERY_MESSAGE='Suche: höchstens 100 Zeichen.';

const DATE_ONLY=/^(\d{4})-(\d{2})-(\d{2})$/;

// Heutiger Kalendertag in Berlin als JJJJ-MM-TT.
export function defaultScoutingDate(now=Date.now()){return localDate(now,SCOUTING_TIME_ZONE)}

// Prüft Format, echtes Kalenderdatum und Bereich 2020-01-01 bis heute (Berlin).
export function validScoutingDate(value,{today=defaultScoutingDate()}={}){
 const match=typeof value==='string'?DATE_ONLY.exec(value):null;
 if(!match)return {ok:false,error:SCOUTING_DATE_MESSAGE};
 const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
 const check=new Date(Date.UTC(year,month-1,day));
 if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||check.getUTCDate()!==day)return {ok:false,error:SCOUTING_DATE_MESSAGE};
 if(value<SCOUTING_MIN_DATE)return {ok:false,error:SCOUTING_DATE_MESSAGE};
 if(value>today)return {ok:false,error:SCOUTING_FUTURE_MESSAGE};
 return {ok:true,date:value};
}

// Liefert die geprüfte ganze Zahl oder null, wenn der Wert fehlt; sonst false.
function optionalInt(value,min,max){
 if(value===undefined||value===null||value==='')return null;
 return typeof value==='number'&&Number.isInteger(value)&&value>=min&&value<=max?value:false;
}

// Prüfreihenfolge: Name, Geburtsjahr, Position, Fuß, Größe, Verein,
// Mannschaft, Telefon, E-Mail, Social Media, Status, Bewertung, Quelle, Teilung.
export function normalizePlayerInput(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return {ok:false,error:SCOUTING_NAME_MESSAGE};

 const name=typeof input.name==='string'?cleanText(input.name,SCOUTING_NAME_MAX):null;
 if(!name)return {ok:false,error:SCOUTING_NAME_MESSAGE};

 const birthYear=optionalInt(input.birthYear,SCOUTING_BIRTH_YEAR_MIN,SCOUTING_BIRTH_YEAR_MAX);
 if(birthYear===false)return {ok:false,error:SCOUTING_BIRTH_YEAR_MESSAGE};

 const position=cleanText(input.position??'',SCOUTING_POSITION_MAX);
 if(position===null)return {ok:false,error:SCOUTING_POSITION_MESSAGE};

 const foot=input.foot===undefined||input.foot===null||input.foot===''?'':input.foot;
 if(typeof foot!=='string'||!SCOUTING_FEET.includes(foot))return {ok:false,error:SCOUTING_FOOT_MESSAGE};

 const heightCm=optionalInt(input.heightCm,SCOUTING_HEIGHT_MIN,SCOUTING_HEIGHT_MAX);
 if(heightCm===false)return {ok:false,error:SCOUTING_HEIGHT_MESSAGE};

 const currentClub=cleanText(input.currentClub??'',SCOUTING_CLUB_MAX);
 if(currentClub===null)return {ok:false,error:SCOUTING_CLUB_MESSAGE};

 const currentTeam=cleanText(input.currentTeam??'',SCOUTING_CURRENT_TEAM_MAX);
 if(currentTeam===null)return {ok:false,error:SCOUTING_CURRENT_TEAM_MESSAGE};

 const phone=cleanText(input.phone??'',SCOUTING_PHONE_MAX);
 if(phone===null)return {ok:false,error:SCOUTING_PHONE_MESSAGE};

 const email=cleanText(input.email??'',SCOUTING_EMAIL_MAX);
 if(email===null)return {ok:false,error:SCOUTING_EMAIL_MESSAGE};

 const socialMedia=cleanText(input.socialMedia??'',SCOUTING_SOCIAL_MAX);
 if(socialMedia===null)return {ok:false,error:SCOUTING_SOCIAL_MESSAGE};

 const status=input.status===undefined||input.status===null||input.status===''?'new':input.status;
 if(typeof status!=='string'||!SCOUTING_STATUSES.includes(status))return {ok:false,error:SCOUTING_STATUS_MESSAGE};

 const rating=optionalInt(input.rating,SCOUTING_RATING_MIN,SCOUTING_RATING_MAX);
 if(rating===false)return {ok:false,error:SCOUTING_RATING_MESSAGE};

 const source=cleanText(input.source??'',SCOUTING_SOURCE_MAX);
 if(source===null)return {ok:false,error:SCOUTING_SOURCE_MESSAGE};

 let sharedTeamId=null;
 if(input.sharedTeamId!==undefined&&input.sharedTeamId!==null&&input.sharedTeamId!==''){
  if(!isUuid(input.sharedTeamId))return {ok:false,error:SCOUTING_TEAM_MESSAGE};
  sharedTeamId=input.sharedTeamId;
 }

 return {ok:true,value:{
  name,birthYear,position,foot,heightCm,currentClub,currentTeam,phone,email,socialMedia,
  status,rating,source,sharedTeamId,
 }};
}

// Normalisiert {date, opponent, note} oder liefert {ok:false, error}.
// mode 'create': date optional (fehlt → date bleibt undefined, die DB setzt heute).
// mode 'update': date Pflicht. Prüfreihenfolge: date → opponent → note.
export function normalizeNoteInput(input,{mode='create',today=defaultScoutingDate()}={}){
 if(!input||typeof input!=='object'||Array.isArray(input))return {ok:false,error:'Ungültige Anfrage.'};
 let date;
 if(mode==='update'||input.date!==undefined){
  const checked=validScoutingDate(input.date,{today});
  if(!checked.ok)return checked;
  date=checked.date;
 }
 // null oder fehlend bedeutet ''; nur Strings sind gültig.
 const opponent=cleanText(input.opponent??'',SCOUTING_OPPONENT_MAX);
 if(opponent===null)return {ok:false,error:SCOUTING_OPPONENT_MESSAGE};
 const note=cleanText(input.note??'',SCOUTING_NOTE_MAX);
 if(note===null)return {ok:false,error:SCOUTING_NOTE_MESSAGE};
 return {ok:true,value:{date,opponent,note}};
}

// Uebergang bis die Seite umgebaut ist
export const defaultObservationDate=defaultScoutingDate;
export const validObservationDate=validScoutingDate;
