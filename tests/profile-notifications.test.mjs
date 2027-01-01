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
const {default:Profile}=await import('../src/components/Profile.jsx');
const {clearToasts,subscribe}=await import('../src/lib/toast.js');
const realFetch=globalThis.fetch;

const label='E-Mail-Benachrichtigungen zu Terminen und Zahlungserinnerungen';
function user(enabled){return {id:'user-1',email:'benni@example.com',profile:{firstName:'Benni',lastName:'Westphal'},visibility:{phone:'coaches'},...(enabled===undefined?{}:{emailNotificationsEnabled:enabled})}}
function mount({enabled=false,onSave,onUserUpdate=()=>{}}={}){
 const calls=[];
 globalThis.fetch=async(path,options={})=>{
  calls.push({path,options,body:options.body?JSON.parse(options.body):null});
  if(path==='/api/teams')return Response.json({teams:[]});
  if(path==='/api/cash/mine')return Response.json({charges:[]});
  if(path.startsWith('/api/images'))return Response.json({images:{}});
  if(path==='/api/auth/profile')return onSave(JSON.parse(options.body));
  throw Error('Unexpected request: '+path);
 };
 render(React.createElement(Profile,{user:user(enabled),workspaceId:'workspace-1',workspaces:[{id:'workspace-1',name:'SC 27',role:'trainer'}],onSwitch:()=>{},onUserUpdate,onLogout:()=>{},busy:false}));
 return calls;
}

test('the switch is labelled, described and reflects the stored profile value',async()=>{
 try{
  mount({enabled:false});
  const toggle=await screen.findByRole('switch',{name:label});
  assert.equal(toggle.getAttribute('aria-checked'),'false');
  assert.equal(toggle.id,'profile-event-emails');
  const hint=document.getElementById(toggle.getAttribute('aria-describedby'));
  assert.match(hint.textContent,/neuen Termin|neu angelegt/);
  assert.match(hint.textContent,/geändert/);
  assert.match(hint.textContent,/abgesagt/);
  assert.match(hint.textContent,/Zahlungserinnerungs-Mails|Zahlungserinnerungen/);
  assert.match(hint.textContent,/offenen Beitrag/);
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts()}
});

test('turning the switch on saves the profile flag and reports the new user',async()=>{
 try{
  let updated=null;
  const calls=mount({enabled:false,onUserUpdate:u=>{updated=u},onSave:body=>Response.json({user:{...user(true),profile:body.profile,visibility:body.visibility}})});
  const toggle=await screen.findByRole('switch',{name:label});
  fireEvent.click(toggle);
  // Optimistisch: Der Schalter steht sofort auf an, bevor die Antwort da ist.
  assert.equal(toggle.getAttribute('aria-checked'),'true');
  await waitFor(()=>assert.equal(updated?.emailNotificationsEnabled,true));
  const save=calls.find(c=>c.path==='/api/auth/profile');
  assert.deepEqual(save.body,{profile:user(false).profile,visibility:{phone:'coaches'},emailNotificationsEnabled:true});
  assert.equal(screen.getByRole('switch',{name:label}).getAttribute('aria-checked'),'true');
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts()}
});

test('a failed save rolls the switch back and shows the error',async()=>{
 const messages=[];const unsubscribe=subscribe(items=>messages.splice(0,messages.length,...items));
 try{
  mount({enabled:true,onSave:()=>Response.json({error:'Speichern nicht möglich.'},{status:400})});
  const toggle=await screen.findByRole('switch',{name:label});
  assert.equal(toggle.getAttribute('aria-checked'),'true');
  fireEvent.click(toggle);
  assert.equal(toggle.getAttribute('aria-checked'),'false');
  await waitFor(()=>assert.equal(toggle.disabled,false));
  assert.equal(toggle.getAttribute('aria-checked'),'true');
  assert.ok(messages.some(m=>m.type==='error'&&m.message==='Speichern nicht möglich.'));
 }finally{unsubscribe();cleanup();globalThis.fetch=realFetch;clearToasts()}
});
