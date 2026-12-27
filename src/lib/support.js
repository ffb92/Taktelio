// Zentrale Angaben für Hilfe- und Datenschutzseite. Eine Änderung hier wirkt
// auf beide Seiten, die Fußzeile der Anmeldung und die Karten im Profil.
// Die Support-Adresse ist eine Betreiberentscheidung: Das Postfach muss vor
// dem öffentlichen Betrieb eingerichtet oder auf ein vorhandenes weitergeleitet
// werden (offener Punkt in docs/support-und-datenschutz.md).
import {APP_BASE} from '../../shared/app-paths.mjs';
export {APP_BASE};
export const SUPPORT_EMAIL='support@taktelio.app';
export const LEGAL_UPDATED='18. Dezember 2026';

// Stabile öffentliche Routen. /support ist ein Alias auf /hilfe, damit auch
// englisch benannte Links nicht ins Leere laufen.
export const PUBLIC_PAGES={
 '/hilfe':'support',
 '/support':'support',
 '/datenschutz':'datenschutz',
};

export function publicPage(pathname){
 const path=(pathname||'/').replace(/\/+$/,'')||'/';
 return PUBLIC_PAGES[path]||null;
}

export function supportMailto(subject){
 return `mailto:${SUPPORT_EMAIL}`+(subject?`?subject=${encodeURIComponent(subject)}`:'');
}
