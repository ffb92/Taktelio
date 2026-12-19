import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','Element','Node','NodeFilter','location','history','localStorage','sessionStorage','MutationObserver'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,waitFor,cleanup}=await import('@testing-library/react');
const {default:Auth}=await import('../src/components/Auth.jsx');
const realFetch=globalThis.fetch;
const inviteToken='a'.repeat(72);

test('players sign in with an email link only and can ask for a new link afterwards',async()=>{
 const calls=[];
 try{
  globalThis.fetch=async(path,options={})=>{
   calls.push({path,body:options.body?JSON.parse(options.body):null});
   if(path==='/api/auth/player-link')return Response.json({ok:true,message:'Wir haben dir einen Anmeldelink geschickt.'});
   throw Error('Unexpected request: '+path);
  };
  render(React.createElement(Auth,{onLogin:()=>{throw Error('link click opens the session, not the form')}}));
  assert.ok(screen.getByRole('heading',{name:'Dein Anmeldelink'}));
  assert.equal(screen.queryByLabelText('Passwort'),null);
  fireEvent.change(screen.getByLabelText('E-Mail'),{target:{value:' pia@example.invalid '}});
  fireEvent.click(screen.getByRole('button',{name:'Anmeldelink senden'}));
  await screen.findByText('Wir haben dir einen Anmeldelink geschickt.');
  assert.deepEqual(calls.at(-1),{path:'/api/auth/player-link',body:{email:'pia@example.invalid'}});
  assert.ok(screen.getByRole('button',{name:'Neuen Link senden'}));
  assert.match(screen.getByText(/15 Minuten gültig/).textContent,/einmal/);
  assert.equal(localStorage.getItem('taktelio-player-email'),'pia@example.invalid');
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear();sessionStorage.clear()}
});

test('an expired link shows a clear message with "Neuen Link senden" and unknown addresses get a friendly answer',async()=>{
 try{
  globalThis.fetch=async(path)=>{
   if(path==='/api/auth/player-link')return Response.json({error:'Zu dieser E-Mail-Adresse gibt es noch kein Spieler-Konto. Öffne den Einladungslink von deinem Trainer oder frag ihn nach einer Einladung.'},{status:404});
   throw Error('Unexpected request: '+path);
  };
  render(React.createElement(Auth,{onLogin:()=>{},initialMessage:'Der Link ist abgelaufen oder wurde schon benutzt. Bitte fordere einen neuen Link an.'}));
  await screen.findByText(/Der Link ist abgelaufen oder wurde schon benutzt/);
  assert.ok(screen.getByRole('button',{name:'Neuen Link senden'}));
  fireEvent.change(screen.getByLabelText('E-Mail'),{target:{value:'unbekannt@example.invalid'}});
  fireEvent.click(screen.getByRole('button',{name:'Neuen Link senden'}));
  await screen.findByText(/noch kein Spieler-Konto/);
  assert.ok(screen.getByText(/Einladungslink von deinem Trainer/));
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear();sessionStorage.clear()}
});

test('a rate limited request keeps the entered address and shows the wait hint',async()=>{
 try{
  globalThis.fetch=async()=>Response.json({error:'Du hast in kurzer Zeit mehrere Links angefordert. Bitte warte etwa 2 Minuten und versuche es dann erneut.',code:'rate_limited',retryAfter:90},{status:429});
  render(React.createElement(Auth,{onLogin:()=>{}}));
  fireEvent.change(screen.getByLabelText('E-Mail'),{target:{value:'pia@example.invalid'}});
  fireEvent.click(screen.getByRole('button',{name:'Anmeldelink senden'}));
  await screen.findByText(/Bitte warte etwa 2 Minuten/);
  assert.equal(screen.getByLabelText('E-Mail').value,'pia@example.invalid');
  assert.ok(screen.getByRole('button',{name:'Anmeldelink senden'}));
  assert.equal(screen.queryByText(/15 Minuten gültig/),null);
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear();sessionStorage.clear()}
});

test('trainers still log in with email and password behind the separate switch',async()=>{
 const calls=[];let entered=false;
 try{
  globalThis.fetch=async(path,options={})=>{
   calls.push({path,body:options.body?JSON.parse(options.body):null});
   if(path==='/api/auth/login')return Response.json({ok:true});
   throw Error('Unexpected request: '+path);
  };
  render(React.createElement(Auth,{onLogin:()=>{entered=true}}));
  fireEvent.click(screen.getByRole('button',{name:'Mit Passwort anmelden'}));
  await screen.findByRole('button',{name:'Anmelden',exact:true});
  fireEvent.change(screen.getByLabelText('E-Mail'),{target:{value:'coach@example.invalid'}});
  fireEvent.change(screen.getByLabelText('Passwort'),{target:{value:'test-password'}});
  fireEvent.submit(screen.getByLabelText('Passwort').closest('form'));
  await waitFor(()=>assert.equal(entered,true));
  assert.deepEqual(calls.at(-1),{path:'/api/auth/login',body:{email:'coach@example.invalid',password:'test-password'}});
  // Der Trainer-Login bleibt unverändert: Konto erstellen und Bestätigung erneut senden sind vorhanden.
  assert.ok(screen.getByRole('button',{name:'Mit E-Mail-Link anmelden'}));
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear();sessionStorage.clear()}
});

test('a player invitation shows only the email link and carries the invitation token',async()=>{
 const calls=[];
 try{
  globalThis.fetch=async(path,options={})=>{
   calls.push({path,body:options.body?JSON.parse(options.body):null});
   if(path==='/api/invitation')return Response.json({invitation:{inviter:'Trainer A',club:'Verein B',role:'player',team:'U13'}});
   if(path==='/api/auth/player-link')return Response.json({ok:true,message:'Wir haben dir einen Anmeldelink geschickt.'});
   throw Error('Unexpected request: '+path);
  };
  render(React.createElement(Auth,{onLogin:()=>{},invite:inviteToken}));
  await screen.findByText(/Du trittst als Spieler der Mannschaft U13 bei/);
  await waitFor(()=>assert.equal(screen.queryByRole('button',{name:'Mit Passwort anmelden'}),null));
  assert.equal(screen.queryByLabelText('Passwort'),null);
  fireEvent.change(screen.getByLabelText('E-Mail'),{target:{value:'neu@example.invalid'}});
  fireEvent.click(screen.getByRole('button',{name:'Anmeldelink senden'}));
  await screen.findByText('Wir haben dir einen Anmeldelink geschickt.');
  assert.deepEqual(calls.at(-1),{path:'/api/auth/player-link',body:{email:'neu@example.invalid',invite:inviteToken}});
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear();sessionStorage.clear()}
});

test('a trainer invitation keeps the password registration and sends the invitation token',async()=>{
 const calls=[];
 try{
  globalThis.fetch=async(path,options={})=>{
   calls.push({path,body:options.body?JSON.parse(options.body):null});
   if(path==='/api/invitation')return Response.json({invitation:{inviter:'Trainer A',club:'Verein B',role:'trainer',team:null}});
   if(path==='/api/auth/register')return Response.json({ok:true,message:'Bitte bestätige deine E-Mail und melde dich anschließend an.'});
   throw Error('Unexpected request: '+path);
  };
  render(React.createElement(Auth,{onLogin:()=>{},invite:inviteToken}));
  await screen.findByRole('button',{name:'Anmelden',exact:true});
  assert.equal(screen.queryByRole('button',{name:'Anmeldelink senden'}),null);
  fireEvent.click(screen.getByRole('button',{name:'Konto erstellen'}));
  fireEvent.change(screen.getByLabelText('E-Mail'),{target:{value:'coach@example.invalid'}});
  fireEvent.change(screen.getByLabelText('Passwort'),{target:{value:'test-password'}});
  fireEvent.submit(screen.getByLabelText('Passwort').closest('form'));
  await screen.findByText('Bitte bestätige deine E-Mail und melde dich anschließend an.');
  assert.deepEqual(calls.at(-1),{path:'/api/auth/register',body:{email:'coach@example.invalid',password:'test-password',invite:inviteToken}});
 }finally{cleanup();globalThis.fetch=realFetch;localStorage.clear();sessionStorage.clear()}
});
