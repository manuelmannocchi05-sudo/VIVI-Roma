/* VIVI Roma — «Scarica viaggio per l'uso offline».
   Scaricato solo quando serve (pannello del viaggio). Salva in cache tutto ciò che serve per usare il viaggio senza rete:
   - involucro dell'app (se il service worker non l'ha ancora salvato: primo accesso, cache liberata dal sistema);
   - testi delle audioguide (italiano e inglese) e l'elenco offline.json;
   - foto delle tappe nella misura usata da questo dispositivo;
   - tasselli della mappa che coprono le tappe (zoom 11–15, ospitati con il sito: dati © OpenStreetMap, ODbL).
   «Disponibile offline» compare solo dopo aver controllato, file per file, che tutto sia davvero in cache;
   il controllo si ripete a ogni apertura del viaggio (il sistema può liberare spazio, un aggiornamento cambia i file). */

import {AUDIO_CACHE,fetchChecked,prune as pruneAudio,filesFor,singles} from "./audio-dl.js";
export const APP_CACHE="vivi-roma-offline-app";
export const TRIP_PREFIX="vivi-roma-offline-trip-";
export const STORE_KEY="vivi-roma:offline:v1";
const TILE_PAD=0.015;            /* margine intorno alle tappe, in gradi (~1,2 km): copre la vista della mappa su un telefono */

const readStore=()=>{try{return JSON.parse(localStorage.getItem(STORE_KEY)||"{}")||{};}catch(e){return {};}};
const writeStore=s=>{try{localStorage.setItem(STORE_KEY,JSON.stringify(s));return true;}catch(e){return false;}};
export const record=id=>readStore()[id]||null;
export const hasAnyRecord=()=>Object.keys(readStore()).length>0;

/* Tasselli XYZ che coprono un riquadro */
export function tilesFor(bbox,z){
  const x=lon=>Math.floor((lon+180)/360*2**z);
  const y=lat=>{const r=lat*Math.PI/180;return Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*2**z);};
  const out=[];
  for(let i=x(bbox[0]);i<=x(bbox[2]);i++)for(let j=y(bbox[3]);j<=y(bbox[1]);j++)out.push(z+"/"+i+"/"+j);
  return out;
}
/* Misura della foto: quella che il dispositivo usa per la scheda e per VIVI Live */
export function photoWidth(avail,screenW=390,dpr=2){
  const need=Math.min(screenW,1100)*Math.min(dpr,2);
  const ws=avail.map(Number).sort((a,b)=>a-b);
  return ws.find(w=>w>=need)||ws[ws.length-1];
}

/* Elenco dei file per un viaggio. stops: [{id,lat,lng}], photos: PHOTOS (base dei file per luogo) */
/* langs: lingue delle audioguide registrate da scaricare con il viaggio ([] = viaggio senza audioguide) */
export function buildList(man,stops,photos,{screenW=390,dpr=2,langs=[]}={}){
  const app=[],trip=[],skipped=[];
  for(const [u,b] of man.core)app.push({url:u,bytes:b,kind:"core"});
  for(const [u,b] of man.audio)app.push({url:u,bytes:b,kind:"audio"});
  app.push({url:"./offline.json",bytes:0,kind:"core"});
  const seen=new Set();
  for(const s of stops){
    const ph=photos[s.id];const base=ph&&ph.base?ph.base.replace(/^img\/places\//,""):null;
    const sizes=base&&man.photos[base];
    if(!sizes){skipped.push({kind:"photo",id:s.id});continue;}
    const w=photoWidth(Object.keys(sizes),screenW,dpr);const url="./img/places/"+base+"-"+w+".webp";
    if(!seen.has(url)){seen.add(url);trip.push({url,bytes:sizes[w],kind:"photo"});}
  }
  for(const f of filesFor(man,[...new Set(stops.map(s=>s.id))],langs))trip.push(f);
  const pts=stops.filter(s=>Number.isFinite(s.lat)&&Number.isFinite(s.lng));
  if(pts.length){
    const bbox=[Math.min(...pts.map(s=>s.lng))-TILE_PAD,Math.min(...pts.map(s=>s.lat))-TILE_PAD,Math.max(...pts.map(s=>s.lng))+TILE_PAD,Math.max(...pts.map(s=>s.lat))+TILE_PAD];
    for(let z=11;z<=15;z++)for(const k of tilesFor(bbox,z))if(man.tiles[k]!==undefined)trip.push({url:"./tiles/"+k+".mvt.gz",bytes:man.tiles[k],kind:"tile"});
  }
  return {app,trip,skipped,langs};
}

/* Dove deve stare ogni file: l'involucro può essere in qualsiasi cache dell'app (lo gestisce il service worker, che lo
   sostituisce solo con una versione completa); audioguide e file del viaggio solo nelle cache del download, che nessun
   altro svuota (la cache delle foto viste ha un limite e scarta le più vecchie). */
const abs=url=>new URL(url,document.baseURI).href;
async function present(x,id){
  if(x.kind==="core"&&x.url!=="./offline.json")return !!(await caches.match(abs(x.url)));
  if(x.kind==="rec"){const r=await caches.match(abs(x.url),{cacheName:AUDIO_CACHE});return !!r&&(!x.bytes||+r.headers.get("X-Vivi-Bytes")===x.bytes);}
  const c=await caches.open(x.kind==="audio"||x.url==="./offline.json"?APP_CACHE:TRIP_PREFIX+id);
  return !!(await c.match(abs(x.url)));
}
export async function missing(list,id){
  const all=list.app.concat(list.trip);
  const res=await Promise.all(all.map(async x=>(await present(x,id))?null:x));
  return res.filter(Boolean);
}
export const sum=a=>a.reduce((s,x)=>s+(x.bytes||0),0);

export async function manifest(){
  try{const r=await fetch("./offline.json",{cache:"no-cache"});if(r.ok)return await r.json();}catch(e){}
  const c=await caches.match(new URL("./offline.json",document.baseURI).href);
  if(c)return c.json();
  throw new Error("manifest");
}
export async function swReady(timeout=15000){
  if(!("serviceWorker" in navigator)||!("caches" in window))return false;
  if(navigator.serviceWorker.controller)return true;
  return Promise.race([navigator.serviceWorker.ready.then(()=>true),new Promise(r=>setTimeout(()=>r(false),timeout))]);
}

/* Scarica ciò che manca. onProgress({done,total,bytesDone,bytesTotal}). Restituisce {ok,failed,error} */
export async function download(id,list,{onProgress=()=>{},signal}={}){
  const todo=await missing(list,id);
  const bytesTotal=sum(todo);let bytesDone=0,done=0;
  const failed=[];let error=null;
  try{if(navigator.storage&&navigator.storage.persist)await navigator.storage.persist();}catch(e){}
  try{
    if(navigator.storage&&navigator.storage.estimate){
      const e=await navigator.storage.estimate();
      if(e.quota&&e.usage!=null&&e.quota-e.usage<bytesTotal*1.2+2e6)return {ok:false,failed:todo,error:"space"};
    }
  }catch(e){}
  const app=await caches.open(APP_CACHE),trip=await caches.open(TRIP_PREFIX+id),aud=await caches.open(AUDIO_CACHE);
  const appUrls=new Set(list.app.map(x=>x.url));
  const queue=todo.slice();
  onProgress({done,total:todo.length,bytesDone,bytesTotal});
  const worker=async()=>{
    while(queue.length&&!error){
      if(signal&&signal.aborted){error="aborted";break;}
      const x=queue.shift();let ok=false;
      for(let i=0;i<3&&!ok;i++){
        try{
          /* audioguide: cache comune, file controllati (peso e formato) */
          if(x.kind==="rec"){await aud.put(abs(x.url),await fetchChecked(x,signal));ok=true;continue;}
          /* già in un'altra cache dell'app (foto vista, tassello visto): si copia senza riscaricarla */
          const local=x.kind!=="core"||x.url==="./offline.json"?await caches.match(abs(x.url)):null;
          const res=local&&x.url!=="./offline.json"?local:await fetch(x.url,{cache:x.url.includes("?v=")||x.kind!=="core"?"default":"no-cache",signal});
          if(!res.ok)throw new Error(String(res.status));
          const body=res.redirected?new Response(await res.blob(),{status:res.status,headers:res.headers}):res;   /* /crediti.html → /crediti */
          await (appUrls.has(x.url)?app:trip).put(x.url,body);
          ok=true;
        }catch(e){
          if(e&&(e.name==="QuotaExceededError"||/quota/i.test(e.message||""))){error="space";break;}
          if(e&&e.name==="AbortError"){error="aborted";break;}
          if(!navigator.onLine){error="offline";break;}
          await new Promise(r=>setTimeout(r,500*(i+1)));
        }
      }
      if(!ok&&!error)failed.push(x);
      done++;bytesDone+=x.bytes||0;
      onProgress({done,total:todo.length,bytesDone,bytesTotal});
    }
  };
  await Promise.all([worker(),worker(),worker(),worker()]);
  return {ok:!error&&!failed.length,failed,error};
}

/* Controllo completo: ogni file deve essere in cache. Se tutto c'è, salva il record. */
export async function verify(id,list){
  const miss=await missing(list,id);
  const s=readStore();
  if(!miss.length){
    const rec=list.trip.filter(x=>x.kind==="rec");
    s[id]={at:s[id]&&s[id].at&&s[id].ok?s[id].at:Date.now(),ok:true,bytes:sum(list.app)+sum(list.trip),tripBytes:sum(list.trip),files:list.app.length+list.trip.length,
      photos:list.trip.filter(x=>x.kind==="photo").length,tiles:list.trip.filter(x=>x.kind==="tile").length,skipped:list.skipped.length,
      audio:list.langs||[],audioBytes:sum(rec),audioUrls:rec.map(x=>x.url),audioPlaces:new Set(rec.map(x=>x.id)).size};
  }else if(s[id]){s[id].ok=false;}
  writeStore(s);
  return {ok:!miss.length,missing:miss,bytesMissing:sum(miss)};
}
export function markStarted(id,langs){const s=readStore();
  /* durante il download i file audio già annotati restano protetti; si aggiungono quelli nuovi a fine verifica */
  s[id]=Object.assign(s[id]||{},{ok:false,started:Date.now(),audioWant:langs||[]});writeStore(s);}
/* indirizzi audio usati da tutti i viaggi scaricati (anche quelli in corso) */
export const audioKeep=()=>Object.values(readStore()).flatMap(r=>r.audioUrls||[]);
/* toglie le sole audioguide da un viaggio scaricato */
export async function removeAudio(id,man){
  const s=readStore();if(s[id]){const b=s[id].audioBytes||0;s[id].audio=[];s[id].audioUrls=[];s[id].audioBytes=0;s[id].audioPlaces=0;s[id].bytes=Math.max(0,(s[id].bytes||0)-b);s[id].tripBytes=Math.max(0,(s[id].tripBytes||0)-b);writeStore(s);}
  if(man)await pruneAudio(man,audioKeep());
}

export async function remove(id){
  try{await caches.delete(TRIP_PREFIX+id);}catch(e){}
  const s=readStore();delete s[id];writeStore(s);
  /* audioguide del viaggio: via quelle che nessun altro viaggio (o download singolo) usa */
  try{await pruneAudio(await manifest(),audioKeep());}catch(e){}
  if(!Object.keys(readStore()).length&&!singles().length){try{await caches.delete(AUDIO_CACHE);}catch(e){}}
  if(!Object.keys(s).length){try{await caches.delete(APP_CACHE);}catch(e){}}
}
export async function usage(){
  try{if(navigator.storage&&navigator.storage.estimate){const e=await navigator.storage.estimate();return {usage:e.usage||0,quota:e.quota||0};}}catch(e){}
  return null;
}
