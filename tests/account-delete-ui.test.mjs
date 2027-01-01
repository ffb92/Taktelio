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
const {clearToasts}=await import('../src/lib/toast.js');
const realFetch=globalThis.fetch;

const user={id:'user-1',email:'benni@example.com',profile:{firstName:'Benni',lastName:'Westphal'},visibility:{phone:'coaches'}};

function mount({ownedClubs=[],onLogout}){
 const calls=[];
 globalThis.fetch=async(path,options={})=>{
  calls.push({path,options,body:options.body?JSON.parse(options.body):null});
  if(path==='/api/teams')return Response.json({teams:[]});
  if(path==='/api/cash/mine')return Response.json({charges:[]});
  if(path.startsWith('/api/images'))return Response.json({images:{}});
  if(path==='/api/account/status')return Response.json({status:{ownedClubs}});
  if(path==='/api/account/delete')return Response.json({ok:true});
  throw Error('Unexpected request: '+path);
 };
 render(React.createElement(Profile,{user,workspaceId:'workspace-1',workspaces:[{id:'workspace-1',name:'SC 27',role:'trainer'}],onSwitch:()=>{},onUserUpdate:()=>{},onLogout,busy:false}));
 return calls;
}

test('deletion requires typing the confirmation word before the destructive button is enabled',async()=>{
 try{
  let loggedOut=0;
  const calls=mount({onLogout:()=>{loggedOut++}});
  fireEvent.click(await screen.findByRole('button',{name:'Konto löschen'}));
  const button=await screen.findByRole('button',{name:'Endgültig löschen'});
  assert.equal(button.disabled,true);
  const input=screen.getByLabelText(/LÖSCHEN/);
  fireEvent.change(input,{target:{value:'löschen'}});
  assert.equal(button.disabled,true);
  fireEvent.change(input,{target:{value:'LÖSCHEN'}});
  assert.equal(button.disabled,false);
  fireEvent.click(button);
  await waitFor(()=>assert.equal(loggedOut,1));
  const call=calls.find(c=>c.path==='/api/account/delete');
  assert.equal(call.options.method,'POST');
  assert.deepEqual(call.body,{confirm:true,confirmation:'LÖSCHEN'});
  assert.ok(!JSON.stringify(call.body).includes('workspace'));
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts()}
});

test('an owner still sees the ownership block and no delete button',async()=>{
 try{
  const calls=mount({ownedClubs:[{id:'11111111-1111-4111-8111-111111111111',name:'SV A'}]});
  fireEvent.click(await screen.findByRole('button',{name:'Konto löschen'}));
  await screen.findByText(/Übergib diese Vereine zuerst/);
  assert.equal(screen.queryByRole('button',{name:'Endgültig löschen'}),null);
  assert.ok(calls.some(c=>c.path==='/api/account/status'));
 }finally{cleanup();globalThis.fetch=realFetch;clearToasts()}
});
