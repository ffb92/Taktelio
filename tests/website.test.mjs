import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dir=join(root,'website');
const read=file=>readFileSync(join(dir,file),'utf8');
const exists=file=>existsSync(join(dir,file));
const SITE='https://www.taktelio.app';

// Prüft, dass alle lokalen Ressourcen (src, Stylesheets/Icons, CSS-url())
// als Datei vorliegen und nichts von fremden Hosts geladen wird.
function checkLocalResources(html,css=''){
 const assets=[...html.matchAll(/<script[^>]+\bsrc="([^"]+)"/g),...html.matchAll(/<link[^>]+\bhref="([^"]+\.(?:css|png|svg|ico|webp))"/g),...html.matchAll(/<img[^>]+\bsrc="([^"]+)"/g)].map(m=>m[1]);
 for(const raw of assets){
  assert.ok(!/^[a-z]+:|^\/\//i.test(raw),`externe Ressource: ${raw}`);
  const path=raw.split(/[?#]/)[0].replace(/^\//,'');
  assert.ok(exists(path),`lokale Datei fehlt: ${raw}`);
 }
 for(const raw of [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(m=>m[1])){
  if(raw.startsWith('#')||raw.startsWith('mailto:')||raw.startsWith(SITE)||raw.startsWith('/'))continue;
  assert.fail(`unerwartete Adresse: ${raw}`);
 }
 for(const m of css.matchAll(/url\("?([^")]+)"?\)/g)){
  const raw=m[1];
  assert.ok(!/^(?:https?:)?\/\//i.test(raw),`externe CSS-Ressource: ${raw}`);
  assert.ok(exists(raw.replace(/^\//,'')),`CSS-Datei fehlt: ${raw}`);
 }
 assert.ok(!/@import\s+url\(\s*["']?https?:/i.test(css),'externer CSS-Import');
}

test('Startseite verlinkt App, Info-Seiten und hat Metadaten ohne Kostenaussage',()=>{
 const html=read('index.html'),css=read('style.css');
 assert.match(html,/^<!doctype html>/i);
 assert.match(html,/<html lang="de">/);
 assert.ok(html.includes(`<link rel="canonical" href="${SITE}/">`));
 assert.ok(html.includes('property="og:image" content="'+SITE+'/img/og-image.png"'),'og:image absolut');
 assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
 assert.ok(html.includes('application/ld+json'),'JSON-LD vorhanden');
 assert.ok(html.includes('"@type":"SoftwareApplication"')||html.includes('"@type": "SoftwareApplication"'));
 assert.ok((html.match(/href="\/app"/g)||[]).length>=2,'mindestens zwei CTA-Links auf /app');
 for(const path of ['/hilfe','/datenschutz','/impressum'])assert.ok(html.includes(`href="${path}"`),`Link fehlt: ${path}`);
 assert.ok(!/kostenlos/i.test(html),'keine Kostenaussage');
 assert.ok(!html.includes('€'),'kein Preis');
 assert.ok(html.includes('Mehr Zeit')&&html.includes('auf dem Platz'));
 assert.ok(html.includes('Über 300 Übungen'),'Übungszahl');
 const header=html.slice(0,html.indexOf('</header>'));
 assert.ok(header.includes('src="/img/brand-icon.webp"'),'Logo-Icon im Kopf');
 for(const img of ['app-start.webp','app-bibliothek.webp','app-termine-liste.webp','taktikboard.webp']){
  assert.ok(html.includes(`src="/img/${img}"`),`Screenshot eingebunden: ${img}`);
 }
 for(const img of ['app-trainingsplan.webp','app-plan-uebersicht.webp','app-uebung-detail.webp','app-termine.webp']){
  assert.ok(!html.includes(img),`alte Screenshots nicht mehr eingebunden: ${img}`);
 }
 assert.ok(html.includes('<noscript>')&&html.includes('href="/app"'),'Hinweis ohne JavaScript');
 checkLocalResources(html,css);
});

test('Impressum nennt die Pflichtangaben und verlinkt Datenschutz',()=>{
 const html=read('impressum.html'),css=read('style.css');
 for(const needle of ['Benjamin Westphal','Waldheimer Weg 11','51515 Kürten','info@taktelio.app','§ 5 DDG'])assert.ok(html.includes(needle),`Impressum fehlt: ${needle}`);
 assert.ok(html.includes('href="/datenschutz"'));
 assert.ok(!/kostenlos/i.test(html)&&!html.includes('€'));
 assert.ok(html.includes('<link rel="stylesheet" href="/style.css">'));
 checkLocalResources(html,css);
});

test('404-Seite führt zur Startseite zurück',()=>{
 const html=read('404.html');
 assert.ok(html.includes('Seite nicht gefunden'));
 assert.ok(html.includes('href="/"'));
 checkLocalResources(html,read('style.css'));
});

test('script.js leitet alte App-Links mit Query und Hash nach /app um',()=>{
 const source=read('script.js');
 const run=(search,hash)=>{
  const calls=[];
  const location={search,hash,replace:url=>calls.push(url)};
  new Function('location',source)(location);
  return calls;
 };
 for(const [search,hash] of [['?invite=abc',''],['?event=123',''],['?flow=reset',''],['?code=xyz',''],['','#access_token=secret&type=recovery']]){
  assert.deepEqual(run(search,hash),['/app'+search+hash],`Weiterleitung für ${search}${hash}`);
 }
 assert.deepEqual(run('',''),[],'ohne App-Parameter keine Weiterleitung');
 assert.deepEqual(run('?utm_source=flyer',''),[]);
});

test('Manifest startet die App unter /app',()=>{
 const manifest=JSON.parse(readFileSync(join(root,'public/manifest.json'),'utf8'));
 assert.equal(manifest.start_url,'/app');
 assert.equal(manifest.scope,'/');
 assert.equal(manifest.id,'/');
});

test('robots.txt, sitemap.xml und og-image sind vorhanden',()=>{
 const robots=read('robots.txt'),sitemap=read('sitemap.xml');
 assert.ok(robots.includes('Sitemap: '+SITE+'/sitemap.xml'));
 for(const path of ['/','/impressum','/hilfe','/datenschutz'])assert.ok(sitemap.includes('<loc>'+SITE+path+'</loc>'),`Sitemap-Eintrag fehlt: ${path}`);
 const png=readFileSync(join(dir,'img/og-image.png'));
 assert.equal(png.readUInt32BE(16),1200,'og-image Breite');
 assert.equal(png.readUInt32BE(20),630,'og-image Höhe');
});
