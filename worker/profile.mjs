// Persönliches Profil. Die Feldliste ist die einzige Quelle für Speichern,
// Lesen und Sichtbarkeit. Neue Felder gehören hier eingetragen, sonst tauchen
// sie weder in der Oberfläche noch in der Datenbank auf.
//
// 'team' wird nicht mehr gespeichert: Die Mannschaft kommt aus der echten
// Zuordnung in team_members. Beim Lesen wird der alte Wert noch geliefert, beim
// Speichern fällt er weg, damit er nicht dauerhaft einer echten Zuordnung
// widerspricht.
export const profileFields={firstName:80,lastName:80,displayName:80,qualification:100,phone:40};
export const legacyProfileFields={team:100};

// Sichtbarkeit je Feld für die eigene Mannschaft. 'clubs' bedeutet alle
// Vereinsmitglieder, 'coaches' nur Trainer und Administratoren. Name und
// Anzeigename bleiben immer sichtbar, Rolle und Telefon sind nicht betroffen.
export const visibilityFields={phone:'coaches'};
export const VISIBILITIES=['clubs','coaches'];
export const DEFAULT_VISIBILITY={phone:'coaches'};

// Telefonnummern für Deutschland und Österreich: optional +49/+43, Leerzeichen,
// Bindestriche, Klammern und Schrägstriche. Bewusst liberal, aber begrenzt.
const phonePattern=/^\+?[0-9][0-9 ()/-]{4,38}$/;

export function readVisibility(metadata){
 const source=metadata?.taktelio_visibility;
 return Object.fromEntries(Object.entries(visibilityFields).map(([key,fallback])=>[
  key,typeof source?.[key]==='string'&&VISIBILITIES.includes(source[key])?source[key]:fallback,
 ]));
}

export function readProfile(metadata){
 const source=metadata?.taktelio_profile;
 // Alte Werte, die nicht mehr angezeigt oder geschrieben werden, bleiben lesbar.
 return Object.fromEntries(Object.entries({...legacyProfileFields,...profileFields}).map(([key,max])=>[key,typeof source?.[key]==='string'?source[key].trim().slice(0,max):'']));
}

export function validateProfile(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Bitte gültige Profildaten eingeben.');
 const profile={};
 for(const [key,max] of Object.entries(profileFields)){
  const value=input[key]??'';
  // eslint-disable-next-line no-control-regex -- lehnt Steuerzeichen in Profilfeldern ab.
  if(typeof value!=='string'||value.length>max||/[\u0000-\u001f\u007f]/.test(value))throw Error('Bitte gültige Profildaten innerhalb der angegebenen Länge eingeben.');
  profile[key]=value.trim();
 }
 if(!profile.firstName||!profile.lastName)throw Error('Bitte Vorname und Nachname eingeben.');
 if(profile.phone&&!phonePattern.test(profile.phone))throw Error('Bitte eine gültige Telefonnummer eingeben, zum Beispiel +49 170 1234567.');
 return profile;
}

// Sichtbarkeit wird getrennt vom Profil validiert, weil sie eine eigene
// Nutzlast ist. Unbekannte Schlüssel werden ignoriert, ungültige abgelehnt.
export function validateVisibility(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Bitte gültige Sichtbarkeit eingeben.');
 const visibility={};
 for(const [key] of Object.entries(visibilityFields)){
  const value=input[key]??DEFAULT_VISIBILITY[key];
  if(typeof value!=='string'||!VISIBILITIES.includes(value))throw Error('Bitte für jedes Feld eine gültige Sichtbarkeit wählen.');
  visibility[key]=value;
 }
 return visibility;
}

// E-Mail-Benachrichtigungen zu Terminen. Der Schalter liegt als eigener
// Schluessel taktelio_notifications im Auth-Profil, weil das Profilformular
// sonst nur Textfelder enthaelt. Fehlt er oder ist er ungueltig, gilt true:
// Abbestellen muss ausdruecklich mit false erfolgen.
export function readEmailNotifications(metadata){
 const value=[metadata?.taktelio_notifications?.emailNotificationsEnabled,metadata?.taktelio_profile?.emailNotificationsEnabled].find(x=>typeof x==='boolean');
 return value!==false;
}

export function validateEmailNotifications(input){
 if(typeof input!=='boolean')throw Error('Bitte E-Mail-Benachrichtigungen ein- oder ausschalten.');
 return input;
}

// Opt-out-Filter fuer Empfaengerlisten. Akzeptiert Profilobjekte
// (emailNotificationsEnabled an der Person oder in profile) und
// Roster-Zeilen aus workspace_roster (email_notifications_enabled).
// Unbekannt oder fehlend bedeutet benachrichtigen.
export function shouldNotify(person){
 if(!person||typeof person!=='object')return true;
 const value=[person.emailNotificationsEnabled,person.email_notifications_enabled,person.profile?.emailNotificationsEnabled,person.user_metadata?readEmailNotifications(person.user_metadata):undefined].find(x=>typeof x==='boolean');
 return value!==false;
}

export function notifyRecipients(people){return (people||[]).filter(shouldNotify)}

export function publicUser(user){return {id:user.id,email:user.email,profile:readProfile(user.user_metadata),visibility:readVisibility(user.user_metadata),emailNotificationsEnabled:readEmailNotifications(user.user_metadata)}}
export function profileName(user){const p=readProfile(user.user_metadata);return p.displayName||[p.firstName,p.lastName].filter(Boolean).join(' ')}
