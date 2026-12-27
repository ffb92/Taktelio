import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://www.taktelio.app/hilfe'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLButtonElement','Element','Node','NodeFilter','Event','CustomEvent','MouseEvent','KeyboardEvent','location','history','localStorage','sessionStorage','MutationObserver','getComputedStyle','requestAnimationFrame','cancelAnimationFrame'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,cleanup}=await import('@testing-library/react');
const {default:App}=await import('../src/App.jsx');
const {SUPPORT_EMAIL,supportMailto,publicPage}=await import('../src/lib/support.js');

const realFetch=globalThis.fetch;
function noFetch(){let calls=0;globalThis.fetch=async()=>{calls+=1;throw Error('Öffentliche Seite darf keine API aufrufen')};return()=>calls}

test('öffentliche Routen werden erkannt, unbekannte Pfade bleiben in der App',()=>{
 assert.equal(publicPage('/hilfe'),'support');
 assert.equal(publicPage('/hilfe/'),'support');
 assert.equal(publicPage('/support'),'support');
 assert.equal(publicPage('/datenschutz'),'datenschutz');
 assert.equal(publicPage('/datenschutz/'),'datenschutz');
 assert.equal(publicPage('/'),null);
 assert.equal(publicPage('/app'),null);
 assert.equal(publicPage('/profil'),null);
 assert.equal(publicPage('/hilfe/export'),null);
 assert.equal(supportMailto('Frage zu Taktelio'),`mailto:${SUPPORT_EMAIL}?subject=Frage%20zu%20Taktelio`);
 assert.equal(supportMailto(),`mailto:${SUPPORT_EMAIL}`);
});

test('die Hilfeseite lädt ohne Anmeldung und nennt einen sichtbaren Kontaktweg',async()=>{
 const calls=noFetch();
 try{
  render(React.createElement(App));
  await screen.findByRole('heading',{name:'Hilfe und Support.',level:1});
  assert.equal(calls(),0,'kein API-Aufruf ohne Anmeldung');
  assert.equal(document.title,'Hilfe und Support · Taktelio');
  const mail=screen.getAllByRole('link',{name:/support@taktelio\.app/});
  assert.ok(mail.some(a=>a.getAttribute('href').startsWith(`mailto:${SUPPORT_EMAIL}`)),'Kontaktadresse als mailto');
  // Die Kernfragen aus dem Auftrag müssen als FAQ vorhanden sein.
  for(const question of ['Wie melde ich mich an?','Wie lade ich meine Daten herunter?','Wie lösche ich mein Konto?','Wie erreiche ich den Support?']){
   assert.ok(screen.getByText(question),`FAQ-Frage fehlt: ${question}`);
  }
  assert.ok(screen.getByText(/Der Export ist auf 10 MB begrenzt/));
  assert.ok(screen.getByText(/melden sich mit E-Mail-Adresse und Passwort an/));
 assert.ok(screen.getByText(/Nach dem Setzen eines neuen Passworts wirst du abgemeldet/));
  assert.ok(screen.getByText(/Eine Einladung gilt sieben Tage/));
  assert.ok(screen.getAllByText(/LÖSCHEN/).length>0,'Tippbestätigung LÖSCHEN wird erklärt');
 }finally{cleanup();globalThis.fetch=realFetch}
});

test('die Datenschutzseite verweist auf die umgesetzte Export- und Löschstrategie',async()=>{
 const calls=noFetch();
 try{
  history.replaceState(null,'','/datenschutz');
  render(React.createElement(App));
  await screen.findByRole('heading',{name:'Deine Daten. Klar erklärt.',level:1});
  assert.equal(calls(),0,'kein API-Aufruf ohne Anmeldung');
  assert.equal(document.title,'Datenschutz · Taktelio');
  assert.ok(screen.getByText(/Entwurf – rechtliche Prüfung ausstehend/),'Entwurfshinweis sichtbar');
  assert.ok(screen.getByRole('heading',{name:'Noch zu prüfen'}));
  // Gelöschte personenbezogene Daten (docs/loeschstrategie.md, Abschnitt 3 und 4).
  for(const needle of [/E-Mail-Adresse, Passwort und allen Sitzungen/,/Deine Termin-Rückmeldungen samt Hinweistext/,/Deine persönlichen Trainingseinheiten/,/Das Kontaktfeld deiner Übungsmeldungen/,/Einträge im Versandprotokoll an deine Adresse/,/Profilbild/]){
   assert.ok(screen.getAllByText(needle).length>0,`Löschangabe fehlt: ${needle}`);
  }
  // Erhaltene Inhalte ohne Personenbezug.
  assert.ok(screen.getAllByText(/ohne Autorenangabe/).length>0);
  assert.ok(screen.getAllByText(/Monatsbudget des Vereins/).length>0);
  // Exportangaben, die zur Route GET /api/account/export gehören.
  assert.ok(screen.getByText(/taktelio-datenexport-JJJJ-MM-TT\.json/));
  assert.ok(screen.getByText(/Der Export ist auf 10 MB begrenzt/));
  // Inhaber-Sperre.
  assert.ok(screen.getByText(/Ein Verein wird nie mitgelöscht/));
 }finally{cleanup();globalThis.fetch=realFetch}
});

test('alle internen Links und Sprungmarken beider Seiten zeigen auf existierende Ziele',async()=>{
 const calls=noFetch();
 const pages=[['/hilfe','Hilfe und Support.'],['/datenschutz','Deine Daten. Klar erklärt.']];
 try{
  for(const [path,heading] of pages){
   history.replaceState(null,'',path);
   const {container,unmount}=render(React.createElement(App));
   await screen.findByRole('heading',{name:heading,level:1});
   for(const a of container.querySelectorAll('a[href]')){
    const href=a.getAttribute('href');
    if(href.startsWith('mailto:')){assert.ok(href.includes(SUPPORT_EMAIL));continue}
    if(href.startsWith('https://'))continue;
    if(href.startsWith('#')){assert.ok(container.querySelector(`[id="${href.slice(1)}"]`),`Sprungmarke fehlt auf ${path}: ${href}`);continue}
    const [pathname,hash]=href.split('#');
    assert.ok(['/','/app','/hilfe','/datenschutz','/impressum'].includes(pathname),`unerwartetes Linkziel auf ${path}: ${href}`);
    if(pathname===path&&hash)assert.ok(container.querySelector(`[id="${hash}"]`),`Sprungmarke fehlt: ${href}`);
   }
   // Beide Seiten verlinken sich gegenseitig.
   assert.ok(container.querySelector(path==='/hilfe'?'a[href="/datenschutz"]':'a[href="/hilfe"]'));
   unmount();
  }
  assert.equal(calls(),0);
 }finally{cleanup();globalThis.fetch=realFetch}
});
