/* VIVI Roma — ramo prototipi-cinematic: prepara la cartella da pubblicare su Cloudflare Pages.
   Usa lo stesso comando di build del progetto («node tools/cf-dist.mjs», cartella «dist»),
   ma copia soltanto i prototipi in site/: niente app, niente service worker, niente Analytics. */
import fs from "node:fs";
import path from "node:path";
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const SRC=path.join(ROOT,"site"),OUT=path.join(ROOT,"dist");
const MAX_FILES=20000,MAX_SIZE=25*1024*1024;
fs.rmSync(OUT,{recursive:true,force:true});
let n=0,bytes=0;
const copy=rel=>{
  const src=path.join(SRC,rel),dst=path.join(OUT,rel),st=fs.statSync(src);
  if(st.isDirectory()){for(const e of fs.readdirSync(src))copy(path.join(rel,e));return;}
  if(st.size>MAX_SIZE)throw new Error(rel+": oltre il limite di 25 MiB di Cloudflare Pages");
  fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(src,dst);n++;bytes+=st.size;
};
copy("");
if(n>MAX_FILES)throw new Error(n+" file: oltre il limite di Cloudflare Pages");
/* controlli: le quattro pagine ci sono, nessun service worker, nessuno script di misurazione */
for(const p of ["index.html","concept-a.html","concept-b.html","concept-c.html"])if(!fs.existsSync(path.join(OUT,p)))throw new Error("manca "+p);
for(const f of fs.readdirSync(OUT).filter(f=>/\.(html|js)$/.test(f))){
  const t=fs.readFileSync(path.join(OUT,f),"utf8");
  if(/serviceWorker\.register|sw\.js/.test(t))throw new Error(f+": i prototipi non devono registrare service worker");
  if(/plausible|googletagmanager|gtag\(|analytics/i.test(t))throw new Error(f+": i prototipi non devono contenere misurazioni");
}
console.log("dist pronta: "+n+" file, "+(bytes/1048576).toFixed(1)+" MiB");
