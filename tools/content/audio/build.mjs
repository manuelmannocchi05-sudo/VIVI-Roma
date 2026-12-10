/* VIVI Voice (fase 3): costruisce i file delle audioguide da tools/content/audio/*.json e ne controlla la completezza.
   Uso: node tools/content/audio/build.mjs   (con --check controlla soltanto, senza scrivere)

   Formato di ogni luogo:
   "colosseo":{
     "src":["https://… fonti aggiunte per i contenuti nuovi"],
     "it":{"hook":"domanda d'invito (VIVI Live)?","quick":"ascolto rapido","cur":"curiosità (facoltativa, null se non documentate)",
           "full":{"intro":"…","history":"…","details":"…","look":"…","tips":"…","end":"…"}},
     "en":{…stessa struttura…}}
   Uscita: js/data/audio-it.js, js/data/audio-en.js (testi, scaricati solo quando si ascolta),
           js/data/audio-meta.js (inviti, durate stimate e fonti: piccolo, per Live e per i pulsanti). */
import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";
import {sentences,PAUSE_SENTENCE,PAUSE_CHAPTER} from "../../../js/voice.js";
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../../..");
const DIR=path.join(ROOT,"tools/content/audio");
const CHAPTERS=["intro","history","details","look","tips","end"];
const W=s=>String(s||"").trim().split(/\s+/).filter(Boolean).length;
const WPM=150;
/* limiti: ascolto rapido 30–60 s, audioguida 2–5 min, curiosità breve (a 150 parole/min) */
const LIM={quick:[78,150],full:[340,780],cur:[45,190]};   /* 30–60 s; 2–5 min; curiosità breve (a 150 parole/min, pause escluse) */

const {PLACES}=await import(path.join(ROOT,"js/data/places.js"));
const {SOURCES}=await import(path.join(ROOT,"js/data/stories-it.js"));
const all={};
for(const f of fs.readdirSync(DIR).filter(f=>f.endsWith(".json")).sort())
  for(const [id,g] of Object.entries(JSON.parse(fs.readFileSync(path.join(DIR,f),"utf8")))){
    if(all[id])throw new Error("luogo ripetuto: "+id+" ("+f+")");
    all[id]=g;
  }
const errs=[],warn=[];
const ids=PLACES.map(p=>p.id);
for(const id of ids)if(!all[id])errs.push("manca l'audioguida: "+id);
for(const id of Object.keys(all))if(!ids.includes(id))errs.push("luogo inesistente: "+id);
const meta={},out={it:{},en:{}};
for(const id of ids.filter(i=>all[i])){
  const g=all[id],p=PLACES.find(x=>x.id===id);
  const m={src:[...new Set([...(SOURCES[id]||[]),p.wiki?"https://it.wikipedia.org/wiki/"+p.wiki:null,...(g.src||[])].filter(Boolean))],it:{},en:{}};
  for(const l of ["it","en"]){
    const x=g[l];if(!x){errs.push(id+": manca la lingua "+l);continue;}
    if(!x.hook||!/\?$/.test(x.hook.trim()))errs.push(id+"/"+l+": l'invito deve essere una domanda");
    const q=W(x.quick);if(q<LIM.quick[0]||q>LIM.quick[1])errs.push(id+"/"+l+": ascolto rapido di "+q+" parole (atteso "+LIM.quick.join("–")+")");
    if(!x.full)errs.push(id+"/"+l+": manca l'audioguida completa");
    const keys=Object.keys(x.full||{});
    if(keys.join()!==CHAPTERS.join())errs.push(id+"/"+l+": capitoli "+keys.join(",")+" (attesi "+CHAPTERS.join(",")+")");
    keys.forEach(k=>{if(!String(x.full[k]||"").trim())errs.push(id+"/"+l+": capitolo vuoto "+k);});
    const fw=W(Object.values(x.full||{}).join(" "));
    if(fw<LIM.full[0]||fw>LIM.full[1])errs.push(id+"/"+l+": audioguida di "+fw+" parole (atteso "+LIM.full.join("–")+")");
    if(x.cur!=null){const c=W(x.cur);if(c<LIM.cur[0]||c>LIM.cur[1])errs.push(id+"/"+l+": curiosità di "+c+" parole");}
    if(/\b(TODO|XXX|lorem)\b/i.test(JSON.stringify(x)))errs.push(id+"/"+l+": testo provvisorio");
    out[l][id]={hook:x.hook,quick:x.quick,cur:x.cur||null,full:CHAPTERS.map(k=>[k,x.full[k]])};
    /* durata stimata a 1×: parole a 150/min + le pause che il lettore aggiunge tra frasi e capitoli */
    const est=(txt,chap=0)=>+((W(txt)/WPM+(sentences(txt).length*PAUSE_SENTENCE+chap*PAUSE_CHAPTER)/60000)).toFixed(1);
    m[l]={hook:x.hook,min:{quick:est(x.quick),full:+(Object.values(x.full).reduce((a,t)=>a+est(t),0)+(CHAPTERS.length-1)*PAUSE_CHAPTER/60000).toFixed(1),cur:x.cur?est(x.cur):null}};
    if(x.cur==null)errs.push(id+"/"+l+": manca la curiosità");
  }
  if(g.it&&g.en&&(!!g.it.cur)!==(!!g.en.cur))errs.push(id+": curiosità presente in una sola lingua");
  /* stessi numeri nelle due lingue (anni, misure): un controllo grossolano contro errori di traduzione */
  if(g.it&&g.en){
    const nums=s=>(JSON.stringify(s).match(/\d{2,}/g)||[]).map(Number).filter(n=>n!==2026).sort((a,b)=>a-b).join(",");
    const a=nums(g.it.full)+"|"+nums(g.it.quick),b=nums(g.en.full)+"|"+nums(g.en.quick);
    if(a!==b)warn.push(id+": numeri diversi tra italiano e inglese → IT "+a+" / EN "+b);
  }
  meta[id]=m;
}
const done=ids.filter(i=>all[i]).length;
console.log("audioguide: "+done+"/"+ids.length+" luoghi"+(errs.length?" · "+errs.length+" problemi":" · tutto in ordine")+(warn.length?" · "+warn.length+" avvisi":""));
errs.forEach(e=>console.log("  ERRORE "+e));warn.forEach(e=>console.log("  avviso "+e));
if(process.argv.includes("--check")){process.exit(errs.length?1:0);}
const head="/* VIVI Voice — audioguide narrative (generato da tools/content/audio/build.mjs: non modificare a mano). */\n";
for(const l of ["it","en"])fs.writeFileSync(path.join(ROOT,"js/data/audio-"+l+".js"),head+"export const GUIDES="+JSON.stringify(out[l])+";\n");
fs.writeFileSync(path.join(ROOT,"js/data/audio-meta.js"),head+"export const META="+JSON.stringify(meta)+";\n");
if(errs.length)process.exitCode=1;
