import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildWebsite} from '../scripts/website-build.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const read=rel=>readFileSync(join(root,rel),'utf8');
const animationFiles=['js/vendor/gsap.min.js','js/vendor/ScrollTrigger.min.js','js/v4-g.js'];
const files=['impressum.html','404.html','style.css','script.js',...animationFiles,'js/vendor/LICENSE.txt'];

function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'taktelio-website-'));
 const write=(rel,content)=>{const full=join(dir,rel);mkdirSync(dirname(full),{recursive:true});writeFileSync(full,content)};
 write('dist/client/index.html','<!doctype html><html><head><script type="module" src="/assets/index-x.js"></script></head><body><div id="root"></div></body></html>');
 for(const file of files)write('website/'+file,file+' Inhalt');
 write('website/index.html','<h1>Meine Zeit auf dem Platz.</h1>');
 write('website/fonts/barlow-latin-400-normal.woff2','font');
 write('website/img/app-start.webp','bild');
 return dir;
}

test('Build legt den Vite-Index als app.html ab und kopiert die Website nach dist/client',()=>{
 const dir=fixture();
 try{
  const result=buildWebsite({root:dir});
  const out=join(dir,'dist/client');
  assert.ok(existsSync(join(out,'app.html')),'app.html existiert');
  assert.ok(readFileSync(join(out,'app.html'),'utf8').includes('<script type="module" src="/assets/index-x.js">'),'Bundle-Tag in app.html');
  assert.match(readFileSync(join(out,'index.html'),'utf8'),/Meine Zeit auf dem Platz/, 'index.html ist die Startseite');
  for(const file of [...files,'fonts/barlow-latin-400-normal.woff2','img/app-start.webp']){
   assert.ok(existsSync(join(out,file)),`kopiert: ${file}`);
  }
  assert.ok(result.renamed,'renamed gemeldet');
  assert.ok(result.copied.includes('index.html'),'copied meldet index.html');
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('Build bricht ab, wenn eine Pflichtdatei der Website fehlt',()=>{
 const dir=fixture();
 try{
  const missing=['style.css',...animationFiles];
  for(const file of missing)rmSync(join(dir,'website',file));
  assert.throws(()=>buildWebsite({root:dir}),err=>missing.every(file=>err.message.includes(file)));
  assert.ok(!existsSync(join(dir,'dist/client/app.html')),'kein halber Build');
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('Build bricht ab, wenn vite build noch nicht gelaufen ist',()=>{
 const dir=fixture();
 try{
  rmSync(join(dir,'dist/client/index.html'));
  assert.throws(()=>buildWebsite({root:dir}),/vite build/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('package.json baut die Website nach vite build',()=>{
 assert.match(JSON.parse(read('package.json')).scripts.build,/vite build && node scripts\/website-build\.mjs$/);
});

test('vercel.json schreibt App und Info-Seiten auf app.html und das Impressum auf impressum.html',()=>{
 const rewrites=JSON.parse(read('vercel.json')).rewrites;
 const target=source=>rewrites.find(rule=>rule.source===source)?.destination;
 for(const source of ['/app','/app/','/hilfe','/hilfe/','/support','/support/','/datenschutz','/datenschutz/'])assert.equal(target(source),'/app.html',source);
 assert.equal(target('/impressum'),'/impressum.html');
 assert.ok(rewrites.every(rule=>rule.destination!=='/index.html'),'keine Rewrite-Regel mehr auf /index.html');
});
