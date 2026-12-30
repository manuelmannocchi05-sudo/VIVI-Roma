/* VIVI Roma — service worker.
   Cosa fa:
   - Salva in anticipo solo l'«involucro» dell'app (pagine, CSS, moduli JS con impronta ?v=, font, icone, Leaflet):
     l'app si apre anche senza rete, i viaggi salvati si riaprono e il quiz funziona. Foto, tasselli della mappa e
     testi delle audioguide NON si scaricano all'avvio: si salvano mentre si usano oppure con «Scarica viaggio».
   - Pagine: dalla copia salvata, subito (apertura immediata anche con rete lenta o instabile). La copia si aggiorna
     solo con una nuova versione del service worker, insieme ai file che usa: pagina e moduli restano sempre coerenti.
   - File con impronta, font, icone: dalla copia salvata; se manca, dalla rete.
   - Foto (img/): dalla copia salvata (anche quelle scaricate con il viaggio), altrimenti dalla rete e si salvano;
     senza rete e senza la misura richiesta, un'altra misura della stessa foto già salvata.
   - Tasselli (tiles/): dalla copia salvata, altrimenti dalla rete (e si salvano).
   - Richieste ad altri siti: NON intercettate.
   Installazione robusta: ogni file si riprova fino a 3 volte; se l'involucro non si completa, resta in uso la versione
   precedente (nessuna copia a metà) e si riprova alla prossima apertura.
   Aggiornamenti: l'elenco qui sotto e VERSION sono scritti da `node tools/stamp.mjs`. Si conserva anche la versione
   precedente dell'involucro, così una pagina rimasta aperta trova ancora i moduli che sta usando. Le copie dei viaggi
   scaricati (cache vivi-roma-offline-*) non vengono mai cancellate dal service worker. */
/* precache:start */
const VERSION="e33e31bc8f22";
const TILES_VERSION="2026-11-19-dd5a2f8a";
const PRECACHE=["./",
 "./crediti.html",
 "./manifest.webmanifest",
 "./icon.svg",
 "./css/style.css?v=ca3477ab19",
 "./js/calendar.js?v=9bca7e3ae7",
 "./js/contact.js?v=c592acc8b5",
 "./js/data/audio-meta.js?v=6bd82c2bdd",
 "./js/data/photos.js?v=a0354b5a1e",
 "./js/data/places-en.js?v=00eb75461a",
 "./js/data/places.js?v=46c940883b",
 "./js/data/stories-en.js?v=52f7efd8b4",
 "./js/data/stories-it.js?v=e025d43839",
 "./js/edit-ui.js?v=1b15df4f7c",
 "./js/editor.js?v=ff282969ca",
 "./js/i18n.js?v=fb411fb8df",
 "./js/i18n/companion.js?v=aa4dd4d1df",
 "./js/i18n/en.js?v=497304308f",
 "./js/i18n/it.js?v=f5a60d58e5",
 "./js/i18n/voice.js?v=4ce966d06a",
 "./js/ics.js?v=a688f77d10",
 "./js/live-ui.js?v=4773c004d1",
 "./js/live.js?v=942ee7dac5",
 "./js/main.js?v=e97a66cca7",
 "./js/map-style.js?v=bf3dc62ad2",
 "./js/metrics-config.js?v=53ebc59861",
 "./js/metrics-schema.js?v=d4d92e7968",
 "./js/metrics.js?v=261ed07f76",
 "./js/offline-ui.js?v=7599181780",
 "./js/offline.js?v=6f2eaa0452",
 "./js/partners.js?v=1bc9305d53",
 "./js/planner.js?v=8cccf212e1",
 "./js/pwa.js?v=8fac90f78a",
 "./js/quiz-data.js?v=10e65f2bb2",
 "./js/timing.js?v=b0eb268630",
 "./js/trips.js?v=03d7c54932",
 "./js/voice-rec.js?v=ea8b1a0d1b",
 "./js/voice-ui.js?v=2c2998391c",
 "./js/voice.js?v=a5a7da4f30",
 "./fonts/dm-sans-latin-wght-normal.woff2",
 "./fonts/playfair-display-latin-wght-italic.woff2",
 "./fonts/playfair-display-latin-wght-normal.woff2",
 "./img/icons/apple-touch-icon.png",
 "./img/icons/icon-192.png",
 "./img/icons/icon-512.png",
 "./img/icons/icon-maskable-512.png",
 "./js/vendor/leaflet/leaflet.css",
 "./js/vendor/leaflet/leaflet.js",
 "./js/vendor/protomaps-leaflet/protomaps-leaflet.js"];
/* precache:end */
const SHELL="vivi-roma-shell-"+VERSION;
const IMAGES="vivi-roma-img-v1";
const HOME="vivi-roma-home-v1";            /* immagini della Home: le salva la pagina (non soggette al limite IMG_MAX) */
const IMG_MAX=160;
const TILES="vivi-roma-tiles-"+(typeof TILES_VERSION==="string"?TILES_VERSION:"0");
const OFFLINE_PREFIX="vivi-roma-offline-";  /* viaggi scaricati: li gestisce solo la pagina */
const KEEP_KEY="./__vivi-prev-shell";       /* nome della versione precedente da conservare */

async function fetchRetry(u,opts,tries=3){
  let err;
  for(let i=0;i<tries;i++){
    try{const res=await fetch(new Request(u,opts));if(res.ok)return res;err=new Error(u+": "+res.status);if(res.status<500)break;}
    catch(e){err=e;}
    await new Promise(r=>setTimeout(r,400*(i+1)));
  }
  throw err;
}

self.addEventListener("install",event=>{
  event.waitUntil((async()=>{
    const existed=await caches.has(SHELL);
    const cache=await caches.open(SHELL);
    try{
      /* poche richieste alla volta: su rete lenta non si satura la connessione della pagina */
      const queue=PRECACHE.slice();
      const worker=async()=>{while(queue.length){const u=queue.shift();
        if(await cache.match(u))continue;   /* già salvato da un tentativo precedente */
        const res=await fetchRetry(u,{cache:u.includes("?v=")?"default":"no-cache"});
        await cache.put(u,await clean(res));}};
      await Promise.all([worker(),worker(),worker(),worker()]);
    }catch(e){if(!existed){/* si tiene quanto scaricato: il prossimo tentativo riparte da lì */}throw e;}
    await self.skipWaiting();
  })());
});

self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    /* si conserva la versione precedente in uso (una pagina aperta può ancora chiederne i moduli), le altre si cancellano */
    const shells=keys.filter(k=>k.startsWith("vivi-roma-shell-")&&k!==SHELL);
    let prev=null;
    try{const c=await caches.open(SHELL);const r=await c.match(KEEP_KEY);if(r)prev=await r.text();}catch(e){}
    if(!prev){
      /* la versione precedente è quella che controllava le pagine fino a ora: la più recente fra quelle complete */
      for(const k of shells.reverse()){const c=await caches.open(k);if(await c.match("./")){prev=k;break;}}
      try{const c=await caches.open(SHELL);await c.put(KEEP_KEY,new Response(prev||""));}catch(e){}
    }
    await Promise.all(keys.filter(k=>(k.startsWith("vivi-roma-shell-")&&k!==SHELL&&k!==prev)||(k.startsWith("vivi-roma-tiles-")&&k!==TILES)).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});

const sameOrigin=url=>url.origin===self.location.origin;
/* Cloudflare Pages reindirizza /crediti.html → /crediti e /index.html → /: una risposta «reindirizzata» non può
   servire una navigazione dalla cache, quindi se ne salva una copia pulita. */
async function clean(res){
  if(!res.redirected)return res;
  return new Response(await res.blob(),{status:res.status,statusText:res.statusText,headers:res.headers});
}
const pageKey=url=>/\/crediti(\.html)?$/.test(url.pathname)?"./crediti.html":"./";
const scopePath=new URL(self.registration.scope).pathname;

async function fromShell(request,opts){
  const cache=await caches.open(SHELL);
  return cache.match(request,opts);
}

/* Pagine: copia salvata subito; senza copia (primo accesso), la rete. */
async function navigate(event){
  const request=event.request,url=new URL(request.url);
  const page=pageKey(url);
  const hit=await fromShell(page);
  if(hit)return hit;
  try{return await fetch(request);}
  catch(e){const any=await caches.match(page,{ignoreSearch:true})||await caches.match("./",{ignoreSearch:true});if(any)return any;throw e;}
}

/* Foto: copia salvata (qualsiasi cache) subito; altrimenti rete e si salva; senza rete, un'altra misura della stessa foto. */
const isImg=res=>res&&res.ok&&/^image\//.test(res.headers.get("content-type")||"");
async function otherSize(url){
  const m=url.pathname.match(/^(.*-)(\d+)(\.(?:webp|avif))$/);if(!m)return null;
  for(const name of await caches.keys()){
    if(!(name.startsWith(OFFLINE_PREFIX)||name===IMAGES||name===HOME))continue;
    const c=await caches.open(name);
    for(const req of await c.keys()){const p=new URL(req.url).pathname;if(p.startsWith(m[1])&&p.endsWith(m[3])&&/^\d+$/.test(p.slice(m[1].length,-m[3].length)))return c.match(req);}
  }
  return null;
}
async function image(event){
  const request=event.request,url=new URL(request.url);
  const hit=await caches.match(request,{ignoreVary:true});
  if(hit)return hit;
  try{
    const res=await fetch(request);
    if(isImg(res)){
      event.waitUntil((async()=>{
        const cache=await caches.open(IMAGES);
        await cache.put(request,res.clone());
        const keys=await cache.keys();
        for(let i=0;i<keys.length-IMG_MAX;i++)await cache.delete(keys[i]);
      })().catch(()=>{}));
    }
    return res;
  }catch(e){
    const alt=await otherSize(url);
    if(alt)return alt;
    throw e;
  }
}

/* Tasselli: dalla copia salvata (anche del viaggio scaricato), altrimenti dalla rete (e si salvano). */
async function tile(request){
  const hit=await caches.match(request);
  if(hit)return hit;
  const res=await fetch(request);
  if(res.ok&&!/text\/html/.test(res.headers.get("content-type")||"")){const cache=await caches.open(TILES);await cache.put(request,res.clone());}
  return res;
}

/* La pagina chiede la versione installata (riga «Versione» delle impostazioni) e l'elenco dell'involucro. */
self.addEventListener("message",event=>{
  const d=event.data,port=event.ports&&event.ports[0];
  if(!d||!port)return;
  if(d.type==="vivi:version")port.postMessage({version:VERSION});
  if(d.type==="vivi:shell")port.postMessage({version:VERSION,shell:SHELL,files:PRECACHE});
});

/* Audio registrato. Si scarica solo quando l'utente preme Ascolta (mai all'avvio); i download offline lo mettono nella
   cache delle audioguide. Il service worker risponde sempre alle richieste parziali (Range) con 206: Safari e iPhone le
   usano per l'audio e non riproducono un file servito per intero, e Cloudflare Pages risponde 200 anche a una richiesta
   parziale. Online l'audio arriva in streaming: ogni richiesta parziale riceve i byte appena arrivano dalla rete
   (un solo download per file, anche se il browser chiede molti pezzi); spostarsi più avanti aspetta solo quei byte.
   Il file ascoltato resta nella cache automatica (ultimi AUDIO_MAX file, circa 20–30 MB), con i suoi tempi delle frasi:
   un'audioguida già ascoltata riparte subito e funziona anche senza connessione. Nessun download manuale. */
const AUDIO="vivi-roma-audio-v1",AUDIO_MAX=20,TIMES="vivi-roma-audio-t-v1",TIMES_MAX=120;
const loaders=new Map();
function wake(L){const w=L.waiters;L.waiters=[];w.forEach(f=>f());}
function loader(url){
  let L=loaders.get(url);if(L)return L;
  L={size:0,type:"audio/mpeg",chunks:[],got:0,done:false,err:null,waiters:[]};
  L.ready=(async()=>{
    const res=await fetch(url,{credentials:"same-origin"});
    if(!res.ok||!res.body)throw new Error("http "+res.status);
    L.type=res.headers.get("Content-Type")||"audio/mpeg";L.size=+res.headers.get("Content-Length")||0;
    const reader=res.body.getReader();
    (async()=>{
      try{
        for(;;){const {done,value}=await reader.read();if(done)break;L.chunks.push(value);L.got+=value.length;wake(L);}
        if(L.size&&L.got!==L.size)throw new Error("incompleto");
        L.size=L.got;L.done=true;wake(L);
        const blob=new Blob(L.chunks,{type:L.type}),c=await caches.open(AUDIO);
        await c.put(url,new Response(blob,{headers:{"Content-Type":L.type,"Content-Length":String(blob.size),"X-Vivi-Bytes":String(blob.size)}}));
        const keys=await c.keys();for(const k of keys.slice(0,Math.max(0,keys.length-AUDIO_MAX)))await c.delete(k);
      }catch(e){L.err=e;wake(L);loaders.delete(url);}
      finally{setTimeout(()=>{if(loaders.get(url)===L)loaders.delete(url);},20000);}
    })();
    return L;
  })();
  L.ready.catch(()=>loaders.delete(url));
  loaders.set(url,L);return L;
}
/* byte [start,end] del file, man mano che arrivano */
function bytesFrom(L,start,end){
  let pos=start;
  return new ReadableStream({async pull(ctrl){
    for(;;){
      if(pos>end){ctrl.close();return;}
      if(pos<L.got){let off=0;for(const c of L.chunks){if(pos<off+c.length){const e=Math.min(c.length,end-off+1);ctrl.enqueue(c.slice(pos-off,e));pos=off+e;return;}off+=c.length;}}
      if(L.err){ctrl.error(L.err);return;}
      if(L.done){ctrl.close();return;}
      await new Promise(r=>L.waiters.push(r));
    }
  }});
}
function parseRange(range,size){
  const m=/bytes=(\d*)-(\d*)/.exec(range||"");if(!m)return null;
  let start=m[1]!==""?+m[1]:0,end=m[2]!==""?+m[2]:size-1;
  if(m[1]===""&&m[2]!==""){start=Math.max(0,size-+m[2]);end=size-1;}
  return {start,end:Math.min(end,size-1)};
}
const headers206=(type,start,end,size)=>({"Content-Type":type,"Content-Length":String(end-start+1),"Content-Range":"bytes "+start+"-"+end+"/"+size,"Accept-Ranges":"bytes"});
async function media(request){
  const url=request.url,range=request.headers.get("range");
  const hit=await caches.match(url,{ignoreVary:true});
  if(hit){
    if(!range)return hit;
    const buf=await hit.arrayBuffer(),size=buf.byteLength,r=parseRange(range,size);
    if(!r||r.start>=size||r.start>r.end)return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+size}});
    return new Response(buf.slice(r.start,r.end+1),{status:206,statusText:"Partial Content",headers:headers206(hit.headers.get("Content-Type")||"audio/mpeg",r.start,r.end,size)});
  }
  if(!/\.mp3$/.test(new URL(url).pathname)){
    /* tempi delle frasi (pochi byte): rete, poi copia in cache per l'ascolto senza connessione */
    const res=await fetch(request);
    if(res.ok&&/\.json$/.test(new URL(url).pathname)){const c=await caches.open(TIMES);await c.put(url,res.clone());
      const keys=await c.keys();for(const k of keys.slice(0,Math.max(0,keys.length-TIMES_MAX)))await c.delete(k);}
    return res;
  }
  const L=loader(url);await L.ready;
  if(!L.size){await new Promise(res=>{const chk=()=>{if(L.done||L.err)res();else L.waiters.push(chk);};chk();});if(L.err)throw L.err;}
  const size=L.size;
  if(!range)return new Response(bytesFrom(L,0,size-1),{status:200,headers:{"Content-Type":L.type,"Content-Length":String(size),"Accept-Ranges":"bytes"}});
  const r=parseRange(range,size);
  if(!r||r.start>=size||r.start>r.end)return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+size}});
  return new Response(bytesFrom(L,r.start,r.end),{status:206,statusText:"Partial Content",headers:headers206(L.type,r.start,r.end,size)});
}

self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET")return;
  const url=new URL(request.url);
  if(!sameOrigin(url))return;
  if(request.mode==="navigate"){event.respondWith(navigate(event));return;}
  if(url.pathname===scopePath+"sw.js")return;
  if(url.pathname.startsWith(scopePath+"tiles/")){event.respondWith(tile(request));return;}
  if(url.pathname.startsWith(scopePath+"audio/")){event.respondWith(media(request));return;}
  if(url.pathname.startsWith(scopePath+"img/")&&!url.pathname.startsWith(scopePath+"img/icons/")){event.respondWith(image(event));return;}
  event.respondWith((async()=>{
    const hit=await fromShell(request)||await caches.match(request);
    if(hit)return hit;
    try{const res=await fetch(request);if(VOICE_DATA_RE.test(url.pathname)&&res.ok)keepVoiceData(request.url,res.clone());return res;}
    catch(e){const loose=await caches.match(request,{ignoreSearch:true});if(loose)return loose;throw e;}
  })());
});
/* Testi delle audioguide ed elenco dell'audio registrato: non si scaricano all'avvio, ma una volta aperti restano sul
   dispositivo (solo l'ultima versione di ciascun file), così un'audioguida già ascoltata funziona anche senza rete
   dopo aver chiuso l'app. */
const VOICE_DATA="vivi-roma-voice-data-v1",VOICE_DATA_RE=/\/js\/data\/audio-(it|en|rec)\.js$/;
async function keepVoiceData(href,res){
  try{
    const c=await caches.open(VOICE_DATA),path=new URL(href).pathname;
    for(const k of await c.keys())if(new URL(k.url).pathname===path&&k.url!==href)await c.delete(k);
    await c.put(href,res);
  }catch(e){}
}
