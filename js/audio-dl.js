/* VIVI Roma — audioguide registrate per l'uso offline.
   Un'unica cache per tutti i file audio scaricati (viaggio, giornata, singola audioguida): lo stesso file non si scarica
   due volte. Chi ha chiesto ogni file è annotato (viaggi in offline.js, audioguide singole qui): si cancella un file solo
   quando nessuno lo usa più, o quando una nuova versione del testo lo ha sostituito.
   Integrità: ogni file è controllato al download (peso esatto, intestazione MP3 o JSON valido) e il peso è salvato
   accanto al file; «disponibile offline» compare solo se tutti i file della guida ci sono, con il peso giusto. */
export const AUDIO_CACHE="vivi-roma-offline-audio-v1";
const KEY="vivi-roma:audio-dl:v1";
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||"{}")||{};}catch(e){return {};}};
const write=s=>{try{localStorage.setItem(KEY,JSON.stringify(s));return true;}catch(e){return false;}};
const abs=u=>new URL(u,document.baseURI).href;

/* File di una o più audioguide (luogo × lingua): tutte le modalità, MP3 e tempi delle frasi */
export function filesFor(man,ids,langs){
  const out=[],seen=new Set();
  for(const l of langs)for(const id of ids)for(const [url,bytes] of (man&&man.rec&&man.rec[l]&&man.rec[l][id])||[]){
    if(seen.has(url))continue;seen.add(url);out.push({url,bytes,kind:"rec",id,lang:l});
  }
  return out;
}
export const hasAudio=(man,id,lang)=>!!(man&&man.rec&&man.rec[lang]&&man.rec[lang][id]&&man.rec[lang][id].length);
export const sum=a=>a.reduce((s,x)=>s+(x.bytes||0),0);

/* Quali file sono già sul dispositivo (con il peso giusto) */
export async function missing(files){
  if(!files.length||typeof caches==="undefined"||!(await caches.has(AUDIO_CACHE)))return files.slice();
  const c=await caches.open(AUDIO_CACHE);
  const res=await Promise.all(files.map(async f=>{const r=await c.match(abs(f.url));return r&&(!f.bytes||+r.headers.get("X-Vivi-Bytes")===f.bytes)?null:f;}));
  return res.filter(Boolean);
}
/* Stato di un gruppo di file: "all" (offline), "partial", "none" */
export async function state(files){
  if(!files.length)return {state:"none",bytes:0,missing:[],bytesMissing:0};
  const miss=await missing(files);
  return {state:miss.length===0?"all":miss.length===files.length?"none":"partial",bytes:sum(files),missing:miss,bytesMissing:sum(miss)};
}

/* Scarica un file e ne controlla l'integrità prima di salvarlo */
export async function fetchChecked(x,signal){
  const res=await fetch(x.url,{signal});
  if(!res.ok)throw new Error("http "+res.status);
  const b=await res.blob();
  if(x.bytes&&b.size!==x.bytes)throw new Error("integrity");
  const head=new Uint8Array(await b.slice(0,3).arrayBuffer());
  if(/\.mp3$/.test(x.url)&&!((head[0]===0xFF&&(head[1]&0xE0)===0xE0)||(head[0]===0x49&&head[1]===0x44&&head[2]===0x33)))throw new Error("integrity");
  if(/\.json$/.test(x.url))JSON.parse(await b.text());
  return new Response(b,{headers:{"Content-Type":/\.json$/.test(x.url)?"application/json":"audio/mpeg","Content-Length":String(b.size),"X-Vivi-Bytes":String(b.size)}});
}
/* Scarica ciò che manca. onProgress({done,total,bytesDone,bytesTotal}). Si può interrompere (signal) e riprendere:
   alla ripresa si scarica solo ciò che manca. Restituisce {ok,failed,error} (error: space|offline|aborted) */
export async function download(files,{onProgress=()=>{},signal}={}){
  const todo=await missing(files);
  const bytesTotal=sum(todo);let bytesDone=0,done=0,error=null;const failed=[];
  if(!todo.length){onProgress({done:0,total:0,bytesDone:0,bytesTotal:0});return {ok:true,failed,error};}
  if(navigator.onLine===false)return {ok:false,failed:todo,error:"offline"};
  try{if(navigator.storage&&navigator.storage.persist)await navigator.storage.persist();}catch(e){}
  try{if(navigator.storage&&navigator.storage.estimate){const e=await navigator.storage.estimate();
    if(e.quota&&e.usage!=null&&e.quota-e.usage<bytesTotal*1.2+2e6)return {ok:false,failed:todo,error:"space"};}}catch(e){}
  const c=await caches.open(AUDIO_CACHE),queue=todo.slice();
  onProgress({done,total:todo.length,bytesDone,bytesTotal});
  const worker=async()=>{
    while(queue.length&&!error){
      if(signal&&signal.aborted){error="aborted";break;}
      const x=queue.shift();let ok=false;
      for(let i=0;i<3&&!ok&&!error;i++){
        try{await c.put(abs(x.url),await fetchChecked(x,signal));ok=true;}
        catch(e){
          if(e&&(e.name==="QuotaExceededError"||/quota/i.test(e.message||""))){error="space";break;}
          if(e&&e.name==="AbortError"||(signal&&signal.aborted)){error="aborted";break;}
          if(navigator.onLine===false){error="offline";break;}
          await new Promise(r=>setTimeout(r,500*(i+1)));
        }
      }
      if(!ok&&!error)failed.push(x);
      if(ok){done++;bytesDone+=x.bytes||0;}
      onProgress({done,total:todo.length,bytesDone,bytesTotal});
    }
  };
  /* due alla volta: l'audio non deve rallentare foto e mappa che si stanno caricando */
  await Promise.all([worker(),worker()]);
  return {ok:!error&&!failed.length,failed,error};
}

/* Audioguide scaricate una per una (o per giornata): luogo|lingua */
export const singles=()=>Object.keys(read().s||{});
export const isSingle=(id,lang)=>!!((read().s||{})[id+"|"+lang]);
export function markSingles(ids,lang,on){const s=read();s.s=s.s||{};for(const id of ids){if(on)s.s[id+"|"+lang]=1;else delete s.s[id+"|"+lang];}write(s);}

/* Cancella i file audio che nessuno usa più. keep: indirizzi usati dai viaggi scaricati (offline.js) */
export async function prune(man,keep=[]){
  if(typeof caches==="undefined"||!(await caches.has(AUDIO_CACHE)))return 0;
  const want=new Set(keep.map(abs));
  for(const k of singles()){const [id,l]=k.split("|");for(const f of filesFor(man,[id],[l]))want.add(abs(f.url));}
  const c=await caches.open(AUDIO_CACHE);let n=0;
  for(const r of await c.keys())if(!want.has(r.url)){await c.delete(r);n++;}
  return n;
}
/* Spazio occupato dalle audioguide scaricate */
export async function usage(){
  if(typeof caches==="undefined"||!(await caches.has(AUDIO_CACHE)))return 0;
  const c=await caches.open(AUDIO_CACHE);let b=0;
  for(const r of await c.keys()){const x=await c.match(r);b+=+(x&&x.headers.get("X-Vivi-Bytes"))||0;}
  return b;
}
