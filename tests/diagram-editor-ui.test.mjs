import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://example.com/'});
for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','HTMLDivElement','HTMLButtonElement','HTMLFormElement','SVGElement','NodeFilter','NodeList','Text','ShadowRoot','Event','CustomEvent','KeyboardEvent','MouseEvent','PointerEvent','InputEvent','FocusEvent','Element','Node','location','history','localStorage','sessionStorage','MutationObserver','IntersectionObserver','ResizeObserver','getComputedStyle','DOMRect','DOMRectReadOnly','requestAnimationFrame','cancelAnimationFrame','CSS'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
Object.defineProperty(globalThis,'getComputedStyle',{value:dom.window.getComputedStyle.bind(dom.window),configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=(await import('react')).default;
const {render,screen,fireEvent,cleanup}=await import('@testing-library/react');
const {default:DiagramEditor}=await import('../src/components/DiagramEditor.jsx');

const withObject={caption:'',objects:[{x:10,y:20,label:'A',kind:'player',team:1}],arrows:[]};

test('clearing the drawing reports an empty state and undo restores the previous objects',()=>{
 const calls=[];
 const originalConfirm=globalThis.confirm;
 globalThis.confirm=()=>true;
 try{
  render(React.createElement(DiagramEditor,{value:withObject,onChange:next=>calls.push(next)}));
  fireEvent.click(screen.getByRole('button',{name:'Leeren'}));
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0].objects,[]);
  assert.deepEqual(calls[0].arrows,[]);
  fireEvent.click(screen.getByRole('button',{name:'Rückgängig'}));
  assert.equal(calls.length,2);
  assert.deepEqual(calls[1].objects,[{x:10,y:20,label:'A',kind:'player',team:1}]);
  assert.deepEqual(calls[1].arrows,[]);
 }finally{cleanup();globalThis.confirm=originalConfirm}
});

test('showCaption false hides the caption field while the default keeps it',()=>{
 try{
  render(React.createElement(DiagramEditor,{value:withObject,onChange:()=>{},showCaption:false}));
  assert.equal(screen.queryByLabelText('Bildunterschrift'),null);
  cleanup();
  render(React.createElement(DiagramEditor,{value:withObject,onChange:()=>{}}));
  assert.ok(screen.getByLabelText('Bildunterschrift'));
 }finally{cleanup()}
});

test('undo is disabled while the history is empty',()=>{
 try{
  render(React.createElement(DiagramEditor,{value:withObject,onChange:()=>{}}));
  const undo=screen.getByRole('button',{name:'Rückgängig'});
  assert.equal(undo.disabled,true);
 }finally{cleanup()}
});
