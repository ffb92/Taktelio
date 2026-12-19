// Meldungen zu Übungen aus der Übungsansicht: Kategorien, Grenzen und
// serverseitige Prüfung, gemeinsam für Formular und API. Die Datenbank setzt
// dieselben Grenzen in public.create_exercise_report durch.
export const REPORT_CATEGORIES=['Feldgröße','Spielerzahl','Zeit','Material','Sonstiges'];
export const REPORT_MESSAGE_MIN=10;
export const REPORT_MESSAGE_MAX=2000;
export const REPORT_CONTACT_MAX=200;
export const REPORT_EXERCISE_ID=/^[A-Za-z0-9_-]{1,100}$/;

// Prüft eine Meldung und liefert entweder einen verständlichen Fehler oder
// die normalisierten Werte. exerciseId und Übungstitel werden zusätzlich in
// der Datenbank gegen die sichtbaren Übungen geprüft.
export function validateReportInput(input){
 const raw=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
 const exerciseId=typeof raw.exerciseId==='string'?raw.exerciseId.trim():'';
 if(!REPORT_EXERCISE_ID.test(exerciseId))return {ok:false,error:'Diese Übung wurde nicht gefunden.'};
 const message=typeof raw.message==='string'?raw.message.trim():'';
 if(message.length<REPORT_MESSAGE_MIN)return {ok:false,error:`Bitte beschreibe das Problem in mindestens ${REPORT_MESSAGE_MIN} Zeichen.`};
 if(message.length>REPORT_MESSAGE_MAX)return {ok:false,error:`Die Meldung darf höchstens ${REPORT_MESSAGE_MAX} Zeichen lang sein.`};
 const category=raw.category===undefined||raw.category===null||raw.category===''?'Sonstiges':raw.category;
 if(typeof category!=='string'||!REPORT_CATEGORIES.includes(category))return {ok:false,error:'Bitte eine gültige Kategorie wählen.'};
 if(raw.contact!==undefined&&raw.contact!==null&&typeof raw.contact!=='string')return {ok:false,error:'Kontakt bitte als Text eingeben.'};
 const contact=typeof raw.contact==='string'?raw.contact.trim():'';
 if(contact.length>REPORT_CONTACT_MAX)return {ok:false,error:`Kontakt darf höchstens ${REPORT_CONTACT_MAX} Zeichen lang sein.`};
 if(contact.length>0&&contact.length<3)return {ok:false,error:'Kontakt: mindestens 3 Zeichen oder leer lassen.'};
 return {ok:true,value:{exerciseId,category,message,contact:contact||null}};
}
