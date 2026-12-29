import {cpSync,existsSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const REQUIRED=[
 'index.html','impressum.html','404.html','style.css','script.js',
 'js/vendor/gsap.min.js','js/vendor/ScrollTrigger.min.js','js/v4-g.js','js/vendor/LICENSE.txt',
 'fonts/barlow-latin-400-normal.woff2','img/app-start.webp',
];

// Benennt den Vite-Index in app.html um und legt die statische Website als
// index.html daneben. Bricht vor der ersten Änderung ab, wenn etwas fehlt.
export function buildWebsite({root=process.cwd(),out='dist/client',website='website'}={}){
 const srcDir=join(root,website),outDir=join(root,out);
 const missing=REQUIRED.filter(file=>!existsSync(join(srcDir,file)));
 if(missing.length)throw Error(`Website-Dateien fehlen: ${missing.join(', ')}`);
 if(!existsSync(join(outDir,'index.html')))throw Error(`${out}/index.html fehlt – zuerst vite build ausführen.`);
 const viteHtml=readFileSync(join(outDir,'index.html'),'utf8');
 if(!/<script[^>]+src="\/assets\//.test(viteHtml))throw Error(`${out}/index.html enthält kein Vite-Bundle.`);
 writeFileSync(join(outDir,'app.html'),viteHtml);
 const entries=readdirSync(srcDir).sort((a,b)=>a==='index.html'?1:b==='index.html'?-1:a.localeCompare(b));
 for(const entry of entries)cpSync(join(srcDir,entry),join(outDir,entry),{recursive:true});
 return {renamed:'index.html -> app.html',copied:entries};
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
 buildWebsite();
}
