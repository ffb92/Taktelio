// Datum als TT.MM.JJJJ fuer die Oberflaeche (ISO-Datum oder ISO-Zeitstempel).
const DATE_FMT=new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'});

export function formatDateGerman(value){
 if(!value)return '';
 const raw=String(value);
 const date=new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw)?raw+'T12:00:00':raw);
 return Number.isFinite(date.getTime())?DATE_FMT.format(date):raw;
}
