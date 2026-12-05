import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','Element','Node','Event','CustomEvent','MutationObserver'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;

const React=(await import('react')).default;
const {render,screen,cleanup,act}=await import('@testing-library/react');
const {default:Toaster}=await import('../src/components/Toaster.jsx');
const {dismiss,toast}=await import('../src/lib/toast.js');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('a toast slides in and out instead of popping',async()=>{
 try{
  render(React.createElement(Toaster));
  let id;
  await act(async()=>{id=toast('Gespeichert.',{duration:0})});
  const entry=screen.getByText('Gespeichert.');
  assert.ok(entry.parentElement.className.includes('toast-enter'),'entry animation missing');
  await act(async()=>{dismiss(id)});
  // Beim Entfernen bleibt die Meldung kurz im Baum und gleitet aus.
  const leaving=screen.queryByText('Gespeichert.');
  assert.ok(leaving?.parentElement.className.includes('toast-leave'),'exit animation missing');
  await act(async()=>{await wait(260)});
  assert.equal(screen.queryByText('Gespeichert.'),null,'toast stayed after its exit animation');
 }finally{cleanup()}
});

test('an error toast is marked separately from a success toast',async()=>{
 try{
  render(React.createElement(Toaster));
  await act(async()=>{
   toast('Geklappt.',{duration:0,type:'success'});
   toast('Fehlgeschlagen.',{duration:0,type:'error'});
  });
  const error=screen.getByText('Fehlgeschlagen.');
  assert.ok(error.parentElement.className.includes('border-destructive/30'));
 }finally{cleanup()}
});
