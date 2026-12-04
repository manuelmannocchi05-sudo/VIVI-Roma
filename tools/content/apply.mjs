/* VIVI Roma — applica le schede di revisione dei contenuti (tools/content/luoghi/*.json) al catalogo.
   node tools/content/apply.mjs
   Per ogni luogo una scheda JSON può contenere:
   - story: {it:[paragrafi], en:[paragraphs]}  → js/data/stories-it.js e stories-en.js
   - sources: [url]                             → fonti del racconto e della verifica (SOURCES in stories-it.js)
   - set: {campo: valore}                       → js/data/places.js; i testi sono coppie [italiano, inglese]
                                                  (la traduzione va in places-en.js), null toglie il campo
   - unverified: "nota"                         → cosa non è stato possibile verificare (UNVERIFIED in stories-it.js)
   Le traduzioni inglesi che nessun luogo usa più vengono tolte da places-en.js. */
import fs from "node:fs";
import path from "node:path";
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"../..");
const DIR=path.join(ROOT,"tools/content/luoghi");
const P=f=>path.join(ROOT,f);
const TEXT_FIELDS=["desc","chicca","consiglio","cost","hours","hoursNote","closed","bookingNote","when"];

export function setField(line,field,value){
  const re=new RegExp(","+field+":(\"(?:[^\"\\\\]|\\\\.)*\"|true|false|-?[0-9.]+)");
  if(value===null)return line.replace(re,"");
  const v=JSON.stringify(value);
  if(re.test(line))return line.replace(re,()=>","+field+":"+v);
  return line.replace(/,desc:/,","+field+":"+v+",desc:");
}
export function apply(){
  const cards={};
  /* le schede successive (in ordine di nome file) completano o correggono quelle precedenti, campo per campo */
  for(const f of fs.readdirSync(DIR).filter(f=>f.endsWith(".json")).sort())
    for(const [id,c] of Object.entries(JSON.parse(fs.readFileSync(path.join(DIR,f),"utf8")))){
      const o=cards[id]||(cards[id]={});
      for(const [k,v] of Object.entries(c))o[k]=k==="set"?{...(o.set||{}),...v}:v;
    }
  let places=fs.readFileSync(P("js/data/places.js"),"utf8");
  const en=fs.readFileSync(P("js/data/places-en.js"),"utf8");
  const tStart=en.indexOf("export const TEXT={"),tEnd=en.indexOf("\n};",tStart);
  const TEXT=Function("return "+en.slice(tStart+"export const TEXT=".length,tEnd+3).replace(/;$/,""))();
  const stories={it:{},en:{}},sources={},unverified={};
  for(const [id,c] of Object.entries(cards)){
    const lines=places.split("\n"),k=lines.findIndex(l=>l.startsWith('{id:"'+id+'",'));
    if(k<0)throw new Error("luogo sconosciuto: "+id);
    let line=lines[k];
    for(const [field,val] of Object.entries(c.set||{})){
      if(Array.isArray(val)&&TEXT_FIELDS.includes(field)){
        const [it,tr]=val;if(!it||!tr)throw new Error(id+"."+field+": servono italiano e inglese");
        line=setField(line,field,it);TEXT[it]=tr;
      }else line=setField(line,field,val);
    }
    lines[k]=line;places=lines.join("\n");
    if(c.story){
      if(!Array.isArray(c.story.it)||!Array.isArray(c.story.en)||c.story.it.length!==c.story.en.length)throw new Error(id+": racconto in italiano e inglese con lo stesso numero di paragrafi");
      stories.it[id]=c.story.it;stories.en[id]=c.story.en;
    }
    if(c.sources)sources[id]=c.sources;
    if(c.unverified)unverified[id]=c.unverified;
  }
  fs.writeFileSync(P("js/data/places.js"),places);
  /* traduzioni: solo quelle usate da qualche luogo */
  const used=new Set();
  for(const m of places.matchAll(new RegExp(",("+TEXT_FIELDS.join("|")+"):(\"(?:[^\"\\\\]|\\\\.)*\")","g")))used.add(JSON.parse(m[2]));
  const keep=Object.entries(TEXT).filter(([k])=>used.has(k));
  const body="export const TEXT={\n"+keep.map(([k,v])=>JSON.stringify(k)+": "+JSON.stringify(v)).join(",\n")+"\n};";
  fs.writeFileSync(P("js/data/places-en.js"),en.slice(0,tStart)+body+en.slice(tEnd+3));
  const head=fs.readFileSync(P("js/data/stories-it.js"),"utf8").split("export const STORIES=")[0];
  const ser=o=>"{\n"+Object.keys(o).sort().map(k=>JSON.stringify(k)+":"+JSON.stringify(o[k])).join(",\n")+"\n}";
  fs.writeFileSync(P("js/data/stories-it.js"),head+"export const STORIES="+ser(stories.it)+";\nexport const SOURCES="+ser(sources)+";\n/* informazioni che non è stato possibile verificare, luogo per luogo */\nexport const UNVERIFIED="+ser(unverified)+";\n");
  const headEn=fs.readFileSync(P("js/data/stories-en.js"),"utf8").split("export const STORIES=")[0];
  fs.writeFileSync(P("js/data/stories-en.js"),headEn+"export const STORIES="+ser(stories.en)+";\n");
  return {cards:Object.keys(cards).length,missing:[]};
}
if(process.argv[1]&&process.argv[1].endsWith("apply.mjs")){const r=apply();console.log("schede applicate:",r.cards);}
