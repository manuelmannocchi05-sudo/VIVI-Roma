/* VIVI Roma — service worker.
   Cosa fa:
   - Salva in anticipo l'«involucro» del sito (pagine, CSS, moduli JS con impronta ?v=, font, icone, Leaflet):
     così il sito si apre anche senza rete, i viaggi salvati si riaprono e il quiz funziona.
   - Pagine: prima la rete (con un limite di attesa), altrimenti la copia salvata.
   - File con impronta: dalla copia salvata (non cambiano mai: un nuovo contenuto ha una nuova impronta).
   - Foto (img/): copia salvata subito, aggiornata in background; al massimo IMG_MAX foto.
   - Richieste ad altri siti (tasselli OpenStreetMap, link esterni): NON intercettate. La politica OSM
     vieta l'uso offline dei suoi tasselli, quindi la mappa resta solo online.
   Aggiornamenti: l'elenco qui sotto e VERSION sono scritti da `node tools/stamp.mjs`. Quando un file cambia,
   cambia VERSION: il nuovo service worker scarica la nuova versione, prende il posto del vecchio e cancella
   le copie vecchie. La pagina già aperta non viene ricaricata (un quiz in corso non si perde): la nuova
   versione si vede alla prossima apertura. */
/* precache:start */
const VERSION="c81424af61ec";
const TILES_VERSION="2026-11-19-dd5a2f8a";
const PRECACHE=["./",
 "./crediti.html",
 "./manifest.webmanifest",
 "./icon.svg",
 "./css/style.css?v=b89d6f26b9",
 "./js/contact.js?v=c592acc8b5",
 "./js/data/audio-en.js?v=4349f00999",
 "./js/data/audio-it.js?v=4b70f881d4",
 "./js/data/audio-meta.js?v=d94b4f7fa8",
 "./js/data/photos.js?v=42bfb2f6cc",
 "./js/data/places-en.js?v=a97f135004",
 "./js/data/places.js?v=b32897a4f0",
 "./js/data/stories-en.js?v=52f7efd8b4",
 "./js/data/stories-it.js?v=5e57748de8",
 "./js/edit-ui.js?v=1b15df4f7c",
 "./js/editor.js?v=b8391a3280",
 "./js/i18n.js?v=fb411fb8df",
 "./js/i18n/companion.js?v=d7d782f7a0",
 "./js/i18n/en.js?v=100f5d2013",
 "./js/i18n/it.js?v=2b9a8cffea",
 "./js/i18n/voice.js?v=87f928dc43",
 "./js/live-ui.js?v=e950d7d602",
 "./js/live.js?v=674d7fb3b3",
 "./js/main.js?v=4a2f158763",
 "./js/map-style.js?v=bf3dc62ad2",
 "./js/metrics-config.js?v=53ebc59861",
 "./js/metrics-schema.js?v=d4d92e7968",
 "./js/metrics.js?v=261ed07f76",
 "./js/planner.js?v=6a1e73a8a9",
 "./js/pwa.js?v=8fac90f78a",
 "./js/quiz-data.js?v=10e65f2bb2",
 "./js/trips.js?v=65493d660d",
 "./js/voice-ui.js?v=fca4511183",
 "./js/voice.js?v=7f1995f24b",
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
/* Immagini della Home (copertina nella misura usata da questo dispositivo, illustrazione e mappa del riquadro):
   le salva la pagina appena il service worker la controlla, così sono disponibili offline già dopo il primo
   accesso completo. Cache separata, non soggetta al limite IMG_MAX: la copertina non viene mai scartata. */
const HOME="vivi-roma-home-v1";
const IMG_MAX=160;
/* prototipo Protomaps: tasselli vettoriali (tiles/). Salvati mentre si guarda la mappa e poi disponibili offline.
   Il nome della cache cambia quando cambiano i dati (TILES_VERSION, data di estrazione scritta da stamp). */
const TILES="vivi-roma-tiles-"+(typeof TILES_VERSION==="string"?TILES_VERSION:"0");
const NAV_TIMEOUT=4000;

self.addEventListener("install",event=>{
  event.waitUntil((async()=>{
    const existed=await caches.has(SHELL);   /* stessa versione già in uso (cambia solo sw.js): non va mai cancellata */
    const cache=await caches.open(SHELL);
    try{
    /* file con impronta ?v=: vanno bene anche dalla cache HTTP (già scaricati con la pagina);
       gli altri vengono riconvalidati col server (risposta 304 se invariati).
       Se un file manca o risponde con un errore, l'installazione si interrompe e resta in uso la versione precedente. */
    await Promise.all(PRECACHE.map(async u=>{
      const res=await fetch(new Request(u,{cache:u.includes("?v=")?"default":"no-cache"}));
      if(!res.ok)throw new Error("precache "+u+": "+res.status);
      await cache.put(u,await clean(res));
    }));
    }catch(e){if(!existed)await caches.delete(SHELL);throw e;}   /* niente copie a metà: resta attiva la versione precedente */
    await self.skipWaiting();
  })());
});

self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>(k.startsWith("vivi-roma-shell-")&&k!==SHELL)||(k.startsWith("vivi-roma-tiles-")&&k!==TILES)).map(k=>caches.delete(k)));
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
/* le due pagine del sito, con o senza .html (GitHub Pages / Cloudflare Pages) */
const pageKey=url=>/\/crediti(\.html)?$/.test(url.pathname)?"./crediti.html":"./";
const scopePath=new URL(self.registration.scope).pathname;

async function fromShell(request,opts){
  const cache=await caches.open(SHELL);
  return cache.match(request,opts);
}

/* Pagine: rete con limite di attesa; se la rete manca o è troppo lenta, la copia salvata. */
async function navigate(event){
  const request=event.request,url=new URL(request.url);
  const page=pageKey(url);
  const network=fetch(request).then(async res=>{
    if(res&&res.ok&&res.type==="basic"&&!res.redirected){
      const cache=await caches.open(SHELL);
      await cache.put(page,res.clone());
    }
    return res;
  });
  event.waitUntil(network.catch(()=>{}));
  const cached=async()=>(await fromShell(page))||(await fromShell("./"));
  const timeout=new Promise(resolve=>setTimeout(()=>resolve(null),NAV_TIMEOUT));
  try{
    const first=await Promise.race([network,timeout]);
    if(first)return first;
    return (await cached())||await network;
  }catch(e){
    const c=await cached();
    if(c)return c;
    throw e;
  }
}

/* Foto: copia salvata subito, aggiornamento in background; elenco limitato alle ultime IMG_MAX. */
async function image(event){
  const request=event.request;
  const home=await caches.open(HOME);
  const kept=await home.match(request);
  if(kept){   /* immagine della Home: dalla copia salvata, aggiornata in background */
    event.waitUntil(fetch(request).then(res=>{if(res&&res.ok&&/^image\//.test(res.headers.get("content-type")||""))return home.put(request,res);}).catch(()=>{}));
    return kept;
  }
  const cache=await caches.open(IMAGES);
  const cached=await cache.match(request);
  const update=fetch(request).then(async res=>{
    if(res&&res.ok&&/^image\//.test(res.headers.get("content-type")||"")){   /* mai una pagina HTML al posto di una foto */
      await cache.put(request,res.clone());
      const keys=await cache.keys();
      for(let i=0;i<keys.length-IMG_MAX;i++)await cache.delete(keys[i]);
    }
    return res;
  });
  if(cached){event.waitUntil(update.catch(()=>{}));return cached;}
  return update;
}

/* Tasselli: dalla copia salvata, altrimenti dalla rete (e si salvano). Mai una pagina HTML al posto di un tassello. */
async function tile(request){
  const cache=await caches.open(TILES);
  const hit=await cache.match(request);
  if(hit)return hit;
  const res=await fetch(request);
  if(res.ok&&!/text\/html/.test(res.headers.get("content-type")||""))await cache.put(request,res.clone());
  return res;
}

/* La pagina chiede la versione installata (riga «Versione» delle impostazioni). */
self.addEventListener("message",event=>{
  if(event.data&&event.data.type==="vivi:version"&&event.ports&&event.ports[0])event.ports[0].postMessage({version:VERSION});
});

self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET")return;
  const url=new URL(request.url);
  if(!sameOrigin(url))return;                      /* tasselli OSM e siti esterni: solo rete */
  if(request.mode==="navigate"){event.respondWith(navigate(event));return;}
  if(url.pathname.startsWith(scopePath+"tiles/")){event.respondWith(tile(request));return;}
  if(url.pathname.startsWith(scopePath+"img/")&&!url.pathname.startsWith(scopePath+"img/icons/")){event.respondWith(image(event));return;}
  event.respondWith((async()=>{
    const hit=await fromShell(request);
    if(hit)return hit;
    try{return await fetch(request);}
    catch(e){const loose=await fromShell(request,{ignoreSearch:true});if(loose)return loose;throw e;}
  })());
});
