/* VIVI Roma 2.0 — VIVI Voice (fase 3): lettore delle audioguide, mini player e raccolta.
   Si scarica solo al primo «Ascolta». Due motori con la stessa interfaccia:
   - audio registrato (voice-rec.js, progetto pilota): per i luoghi che lo hanno, file MP3 scaricato solo al primo play;
   - sintesi vocale del dispositivo (voice.js): per tutti gli altri luoghi e come alternativa gratuita.
   Le audioguide (testi) sono in js/data/audio-it.js e audio-en.js, l'elenco dell'audio registrato in audio-rec.js.

   Mostra solo controlli che funzionano davvero:
   - avanzamento per capitoli e frasi (la sintesi non dà una posizione al secondo), durata stimata;
   - niente controlli sulla schermata di blocco (la sintesi vocale non li offre);
   - senza sintesi vocale: solo la trascrizione completa;
   - con una voce che usa un servizio online del browser: lo diciamo prima di usarla. */
import {t,getLang,placeText,areaText,addTexts} from "./i18n.js";
import {IT as TXT_IT,EN as TXT_EN} from "./i18n/voice.js";
import {supported,createPlayer,buildTrack,voicesFor,loadVoices,estimateMin,RATES,chapterOf,words} from "./voice.js";
import {createRecPlayer,mediaSession,fmtTime} from "./voice-rec.js";
import {state as dlState,download as dlAudio,markSingles,isSingle,prune,AUDIO_CACHE} from "./audio-dl.js";
addTexts(TXT_IT,TXT_EN);

const PREF_KEY="vivi-roma:ascolto:v1";
const MODES=["quick","full","cur"];
let allVoices=null,voicesLoading=false;
async function getVoices(){if(allVoices&&allVoices.length)return allVoices;allVoices=await loadVoices();
  if(!allVoices.length&&window.speechSynthesis)window.speechSynthesis.addEventListener("voiceschanged",()=>{allVoices=window.speechSynthesis.getVoices();if(cur){voices=voicesFor(allVoices,cur.lang);applyVoice();render();}},{once:true});
  return allVoices;}
let C=null,player=null,tts=null,rec=null,cur=null,guides={},metaP=null,meta=null,voices=[],ui=null,mini=null,lib=null,returnFocus=null,showText=false;
let recP=null,REC=null,ms=null;
const loadRec=()=>recP||(recP=import("./data/audio-rec.js").then(m=>(REC=m.REC)).catch(()=>{recP=null;return null;}));
/* audio registrato per questa guida (se esiste); i tempi delle frasi sono in un piccolo file accanto all'MP3 */
const recFor=(id,l,mode)=>{const r=REC&&REC.p[id]&&REC.p[id][l]&&REC.p[id][l][mode];return r||null;};
const timesCache=new Map();
async function loadTimes(r,track){
  const u=r.f.replace(/\.mp3$/,".json");
  if(!timesCache.has(u))timesCache.set(u,fetch(u).then(x=>x.ok?x.json():null).catch(()=>null));
  const j=await timesCache.get(u);if(!j)timesCache.delete(u);
  /* solo se corrisponde frase per frase al testo attuale */
  return j&&Array.isArray(j.t)&&j.t.length===track.flat.length?j.t:null;
}
export const RATES_REC=[0.75,1,1.25,1.5,1.75,2];
/* ---------- Audioguida offline: tutti i file registrati di un luogo in una lingua ---------- */
const recFiles=(id,l)=>Object.values((REC&&REC.p[id]&&REC.p[id][l])||{}).flatMap(r=>[{url:"./"+r.f,bytes:r.b},{url:"./"+r.f.replace(/\.mp3$/,".json"),bytes:r.jb}]);
let dl=null;            /* download in corso: {key,pct,ctrl} */
const offInfo={};       /* luogo|lingua → "all" | "partial" | "none" */
async function refreshOff(id,l){
  const f=recFiles(id,l);if(!f.length||typeof caches==="undefined")return null;
  const st=await dlState(f);offInfo[id+"|"+l]={st:st.state,bytes:st.bytes,miss:st.bytesMissing};return offInfo[id+"|"+l];
}
async function getOffline(){
  if(!cur||!cur.rec)return;
  const key=cur.id+"|"+cur.lang,files=recFiles(cur.id,cur.lang),ctrl=new AbortController();
  dl={key,pct:0,ctrl};render();
  markSingles([cur.id],cur.lang,true);
  const r=await dlAudio(files,{signal:ctrl.signal,onProgress:p=>{if(dl&&dl.key===key){dl.pct=p.bytesTotal?Math.round(p.bytesDone/p.bytesTotal*100):100;paintOff();}}});
  dl=null;
  const [id,l]=key.split("|");await refreshOff(id,l);
  C.toast(r.ok?t("voice.offDone"):r.error?t("off.err."+r.error):t("off.dayFail"));
  render();
}
async function delOffline(){
  if(!cur)return;
  markSingles([cur.id],cur.lang,false);
  try{const man=await fetch("./offline.json").then(r=>r.json());const {audioKeep}=await import("./offline.js");await prune(man,audioKeep());}catch(e){}
  await refreshOff(cur.id,cur.lang);C.toast(t("off.audioDeleted"));render();
}
function offRow(){
  const {el}=C;if(!cur||!cur.rec||typeof caches==="undefined")return null;
  const key=cur.id+"|"+cur.lang,o=offInfo[key];
  if(dl&&dl.key===key)return el("div",{class:"vp-off is-busy"},
    el("span",{class:"vp-off-t",role:"status",text:t("voice.offProg",{pct:dl.pct})}),
    el("span",{class:"vp-off-bar","aria-hidden":"true",style:"--p:"+dl.pct+"%"}),
    el("button",{type:"button",class:"vp-off-b",onclick:()=>dl.ctrl.abort()},t("off.cancel")));
  if(!o)return null;
  if(o.st==="all")return el("div",{class:"vp-off is-ok"},el("span",{class:"vp-off-t"},ic("check"),t("voice.offReady",{mb:mbTxt(o.bytes)})),
    isSingle(cur.id,cur.lang)?el("button",{type:"button",class:"vp-off-b",onclick:delOffline},t("off.dayDelete")):null);
  return el("div",{class:"vp-off"},el("span",{class:"vp-off-t",text:t("voice.offHint")}),
    el("button",{type:"button",class:"vp-off-b is-get",onclick:getOffline,disabled:!!dl},ic("dl"),t(o.st==="partial"?"voice.offResume":"voice.offGet",{mb:mbTxt(o.st==="partial"?o.miss:o.bytes)})));
}
function paintOff(){const r=ui&&!ui.hidden&&ui.querySelector(".vp-off");const n=offRow();if(r&&n)r.replaceWith(n);}
const mbTxt=b=>{const v=Math.max(0.1,b/1048576);return v.toLocaleString(getLang()==="en"?"en-GB":"it-IT",{maximumFractionDigits:1})+" MB";};
const ratesNow=()=>isRec()?RATES_REC:RATES;
const nearest=(list,r)=>list.reduce((a,b)=>Math.abs(b-r)<Math.abs(a-r)?b:a,list[1]);
const isRec=()=>!!(player&&player===rec);
/* durata di una modalità: reale per l'audio registrato (se scelto), stimata per la sintesi */
const recMin=(id,l,k)=>{const r=REC&&REC.p[id]&&REC.p[id][l]&&REC.p[id][l][k];return r&&rec&&engineFor(l)==="rec"?r.d/60:null;};
const engineFor=l=>(prefs().engine||{})[l]||"rec";

/* ---------- Preferenze (solo su questo dispositivo): velocità, voce scelta, punto di ascolto ---------- */
function prefs(){try{return JSON.parse(localStorage.getItem(PREF_KEY)||"null")||{};}catch(e){return {};}}
function savePrefs(p){try{localStorage.setItem(PREF_KEY,JSON.stringify(p));}catch(e){}}
function setPref(k,v){const p=prefs();p[k]=v;savePrefs(p);}
const posKey=()=>cur?cur.id+"|"+cur.mode+"|"+cur.lang:"";
function savePos(){if(!cur||!player)return;const p=prefs();p.pos=p.pos||{};const s=player.state();
  if(s.ended)delete p.pos[posKey()];else p.pos[posKey()]=isRec()?{i:s.idx,t:Math.round(s.time*10)/10}:s.idx;
  /* al massimo 40 punti di ascolto ricordati */
  const ks=Object.keys(p.pos);if(ks.length>40)ks.slice(0,ks.length-40).forEach(k=>delete p.pos[k]);
  savePrefs(p);}

/* ---------- Dati ---------- */
const loadGuides=l=>guides[l]||(guides[l]=import(l==="en"?"./data/audio-en.js":"./data/audio-it.js").then(m=>m.GUIDES).catch(()=>{delete guides[l];return null;}));
export const loadMeta=()=>metaP||(metaP=import("./data/audio-meta.js").then(m=>(meta=m.META)).catch(()=>{metaP=null;return null;}));
const place=id=>C.place(id);
const modeLabel=m=>t("voice.mode."+m);

/* ---------- Avvio ---------- */
export function init(ctx){
  C=ctx;
  tts=supported()?createPlayer({onChange:onState}):null;
  rec=typeof Audio!=="undefined"?createRecPlayer({onChange:onState}):null;
  player=tts;
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")savePos();else if(player)syncWake(player.state().playing);});
  window.addEventListener("pagehide",savePos);
}
export const isActive=()=>!!cur;
export async function hookFor(id){const m=await loadMeta();const l=getLang();return m&&m[id]?m[id][l].hook:null;}

/* Apre il lettore. Un'audioguida non parte mai da sola: si ascolta premendo play (autostart solo per chi lo chiede esplicitamente). */
export async function open(id,mode="full",{autostart=false}={}){
  const l=getLang();
  const [g]=await Promise.all([loadGuides(l),loadMeta(),loadRec()]);
  if(!g||!g[id]){C.toast(t(navigator.onLine===false?"voice.loadErrOffline":"voice.loadErr"));return;}
  const G=g[id];
  if(mode==="cur"&&!G.cur)mode="quick";
  const chapters=mode==="full"?G.full.map(([k,x])=>[k,x]):[[mode,mode==="quick"?G.quick:G.cur]];
  const same=cur&&cur.id===id&&cur.mode===mode&&cur.lang===l;
  if(!same){
    if(player)player.stop();
    const track=buildTrack(chapters);
    cur={id,mode,lang:l,track,G,rec:recFor(id,l,mode),recT:null};
    const me=cur;
    if(cur.rec)refreshOff(id,l).then(()=>{if(cur===me)render();});
    if(cur.rec&&rec&&engineFor(l)==="rec"){
      showPlayer();
      me.recT=await loadTimes(me.rec,track);
      if(cur!==me)return;
      if(!me.recT&&tts)C.toast(t("voice.recFallback"));
    }
    loadEngine(cur.recT&&rec&&engineFor(l)==="rec"?rec:tts);
    if(tts&&!(allVoices&&allVoices.length)){voicesLoading=true;showPlayer();}  /* il lettore compare subito, le voci arrivano dopo */
    if(tts){voices=voicesFor(await getVoices(),l);voicesLoading=false;applyVoice();}
    if(!cur||cur.id!==id)return;
  }
  showPlayer();
  if(autostart&&player&&!player.state().playing)startIfAllowed();
  C.track("voice_open",{place:id,mode});
}
/* Carica la guida corrente nel motore scelto, dal punto di ascolto salvato */
function loadEngine(eng,{idx=null}={}){
  if(player&&player!==eng){player.stop();if(player===rec)rec.unload();}
  player=eng;offlineBlocked=false;recFailed=false;
  if(isRec())setupSession();else clearSession();
  if(!player)return;
  const sv=(prefs().pos||{})[posKey()];
  const at=idx!=null?idx:typeof sv==="number"?sv:sv&&sv.i||0;
  if(isRec())player.load(cur.track,{at,time:idx==null&&sv&&typeof sv==="object"?sv.t:null,src:cur.rec.f,times:cur.recT,duration:cur.rec.d});
  else player.load(cur.track,{at,lang:cur.lang==="en"?"en-GB":"it-IT"});
  const r=prefs().rate;if(typeof r==="number")player.setRate(nearest(ratesNow(),r));
  if(!isRec())applyVoice();
}
async function switchEngine(toRec,{play=false}={}){
  const idx=player?player.state().idx:0;
  if(toRec&&!cur.recT){const me=cur;me.recT=await loadTimes(me.rec,me.track);if(cur!==me)return;if(!me.recT){C.toast(t("voice.recFallbackNone"));render();return;}}
  const p0=prefs();p0.engine=p0.engine||{};p0.engine[cur.lang]=toRec?"rec":"tts";savePrefs(p0);
  loadEngine(toRec?rec:tts,{idx});
  if(play)startIfAllowed();else render();
}
/* Controlli multimediali del telefono, solo con l'audio registrato */
function setupSession(){
  clearSession();
  const p=place(cur.id),ph=C.PHOTOS[cur.id],art=ph&&ph.base?[{src:ph.base+"-480.webp",sizes:"480x320",type:"image/webp"}]:[];
  ms=mediaSession({title:p.name,artist:"VIVI Voice · "+modeLabel(cur.mode),album:"VIVI Roma",artwork:art,handlers:{
    play:()=>startIfAllowed(),pause:()=>player.pause(),
    seekbackward:e=>player.skip(-((e&&e.seekOffset)||15)),seekforward:e=>player.skip((e&&e.seekOffset)||15),
    seekto:e=>{if(e&&isFinite(e.seekTime))player.seekTime(e.seekTime);},
    previoustrack:cur.track.chapters.length>1?()=>player.chapter(-1):null,nexttrack:cur.track.chapters.length>1?()=>player.chapter(1):null}});
}
function clearSession(){if(ms){ms.clear();ms=null;}}
let recFailed=false;
function applyVoice(){
  if(!player||isRec())return;
  const want=(prefs().voice||{})[cur.lang];
  const v=voices.find(x=>x.id===want)||voices.find(x=>x.local)||voices[0]||null;
  player.setVoice(v);
}
const curVoice=()=>isRec()?{id:"rec",name:(REC.voices[cur.lang]||{}).name||"VIVI",local:true,rec:true}:voices.find(v=>v.id===(player&&player.state().voice))||null;
const netOk=()=>!!((prefs().net||{})[cur.lang]);
let offlineBlocked=false;
function startIfAllowed(){
  if(isRec()){recFailed=false;player.play();return;}
  let v=curVoice();offlineBlocked=false;
  if(!v){render();return;}                         /* nessuna voce per questa lingua: resta la trascrizione */
  /* senza rete una voce online non può leggere: si passa a una voce del dispositivo, se c'è */
  if(!v.local&&navigator.onLine===false){
    const loc=voices.find(x=>x.local);
    if(loc){player.setVoice(loc);v=loc;C.toast(t("voice.switchedLocal",{name:loc.name}));}
    else{offlineBlocked=true;render();return;}
  }
  if(!v.local&&!netOk()){render();return;}          /* voce online: prima il consenso (riquadro nel lettore) */
  player.play();
}

/* ---------- Stato del lettore ---------- */
let lastIdx=-1,saveT=0,lastSig="";
function updateTime(s){
  if(!cur||!cur.recT)return;
  const D=s.duration||cur.rec.d,f=D?Math.min(100,s.time/D*100):0;
  if(Date.now()-saveT>5000){saveT=Date.now();savePos();}
  if(ui&&!ui.hidden){
    const r=ui.querySelector(".vp-range");if(r&&!dragging){r.value=String(Math.min(s.time,D));r.style.setProperty("--f",f.toFixed(2)+"%");r.setAttribute("aria-valuetext",t("voice.seekText",{now:fmtTime(s.time),total:fmtTime(D)}));}
    const a=ui.querySelector(".vp-tnow"),b=ui.querySelector(".vp-ttot");if(a&&!dragging)a.textContent=fmtTime(s.time);if(b)b.textContent="-"+fmtTime(Math.max(0,D-s.time));
    const T=cur.recT,ci=s.chapter,c=cur.track.chapters[ci],seg=ui.querySelectorAll(".vp-seg")[ci];
    if(seg&&c){const len=Math.max(0.1,(T[c.end]??D)-T[c.start]);seg.style.setProperty("--f",Math.round(Math.max(0,s.time-T[c.start])/len*100)+"%");}
  }
  if(mini&&!mini.hidden){const m=mini.querySelector(".vm-bar");if(m)m.style.setProperty("--f",Math.round(f)+"%");}
}
/* Schermo acceso durante l'ascolto (Screen Wake Lock), solo se il browser lo permette e l'utente non l'ha spento */
let wake=null;
const wakeOn=()=>prefs().awake!==false;
function syncWake(playing){
  if(!("wakeLock" in navigator))return;
  if(playing&&wakeOn()&&document.visibilityState==="visible"){
    if(!wake)navigator.wakeLock.request("screen").then(l=>{wake=l;l.addEventListener("release",()=>{wake=null;});if(!(player&&player.state().playing))l.release().catch(()=>{});}).catch(()=>{});
  }else if(wake){const l=wake;wake=null;l.release().catch(()=>{});}
}
function onState(s){
  if(!cur)return;
  /* audio registrato non raggiungibile (senza rete e non scaricato): si passa alla voce del dispositivo */
  if(isRec()&&s.status==="error:net"&&!recFailed){recFailed=true;
    const offline=navigator.onLine===false;
    if(tts&&voicesFor(allVoices||[],cur.lang).some(v=>v.local||!offline)){C.toast(t("voice.recFallback"));
      const i=s.idx;loadEngine(tts,{idx:i});render();return;}
    C.toast(t("voice.recFallbackNone"));showText=true;render();return;}
  if(ms&&isRec())ms.update(s);
  syncWake(s.playing&&!isRec());
  /* audio registrato: ogni secondo cambia solo il tempo; si aggiornano barra e orari senza ridisegnare (il focus resta dov'è) */
  const sig=[isRec(),s.idx,s.playing,s.status,s.rate,s.ended].join("|");
  if(isRec()&&cur.recT&&sig===lastSig){updateTime(s);return;}
  lastSig=sig;
  if(s.idx!==lastIdx){lastIdx=s.idx;if(Date.now()-saveT>3000){saveT=Date.now();savePos();}}
  if(s.ended||s.status==="paused"||s.status==="interrupted")savePos();
  render();
}

/* ---------- Disegno ---------- */
const put=(n,...k)=>n.replaceChildren(...k.filter(x=>x!=null&&x!==false));
function photo(p,w,cls){const {el}=C;const b=el("span",{class:"vp-ph "+(cls||""),"aria-hidden":"true"});const ph=C.PHOTOS[p.id];if(ph)C.placePhoto(b,ph,"",w);else b.append(C.icon("pin"));return b;}
const IC={
  play:'<path d="M8 5.5v13l11-6.5Z" fill="currentColor" stroke="none"/>',
  pause:'<rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
  prev:'<path d="M6 5.5v13"/><path d="M18.5 5.5 9 12l9.5 6.5Z"/>',
  next:'<path d="M18 5.5v13"/><path d="M5.5 5.5 15 12l-9.5 6.5Z"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  headphones:'<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3.5" y="14" width="4.5" height="6.5" rx="1.6"/><rect x="16" y="14" width="4.5" height="6.5" rx="1.6"/>',
  text:'<path d="M5 6h14M5 10h14M5 14h10M5 18h7"/>',
  back:'<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v3.2h3.2"/><text x="12" y="15.3" text-anchor="middle" font-size="7.2" font-weight="700" fill="currentColor" stroke="none" font-family="inherit">15</text>',
  fwd:'<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v3.2h-3.2"/><text x="12" y="15.3" text-anchor="middle" font-size="7.2" font-weight="700" fill="currentColor" stroke="none" font-family="inherit">15</text>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  dl:'<path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/>'
};
function ic(n){const s=C.el("span",{class:"ico","aria-hidden":"true"});s.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">'+IC[n]+'</svg>';return s;}
const minTxt=m=>m<1?t("voice.lessMin"):t("voice.aboutMin",{n:Math.max(1,Math.round(m))});

function showPlayer(){
  if(!ui){
    ui=C.el("div",{id:"vPlayer",class:"vp",role:"dialog","aria-modal":"true","aria-labelledby":"vpTitle",hidden:true});
    ui.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();minimize();}else if(e.key===" "&&e.target===ui){e.preventDefault();if(player)player.toggle();}});
    document.body.append(ui);
  }
  if(ui.hidden){returnFocus=document.activeElement;ui.hidden=false;document.documentElement.classList.add("vp-open");
    if(!C.reduceMotion()){ui.classList.remove("vp-in");void ui.offsetWidth;ui.classList.add("vp-in");}}
  render();
  const h=ui.querySelector(".vp-play")||ui.querySelector("#vpTitle");if(h)h.focus({preventScroll:true});
}
function minimize(){
  if(!ui||ui.hidden)return;
  ui.hidden=true;document.documentElement.classList.remove("vp-open");
  render();
  if(returnFocus&&returnFocus.isConnected)returnFocus.focus({preventScroll:true});
}
export function close(){
  if(player){savePos();player.stop();if(isRec())rec.unload();}
  clearSession();
  syncWake(false);
  cur=null;if(ui){ui.hidden=true;ui.replaceChildren();}document.documentElement.classList.remove("vp-open");
  renderMini();
}
let dragging=false;
function render(){if(ui&&!ui.hidden&&!dragging)renderPlayer();renderMini();}

function renderPlayer(){
  const {el,icon}=C,p=place(cur.id),s=player?player.state():{idx:0,playing:false,rate:1,status:"none",total:cur.track.flat.length,chapter:0};
  const tr=cur.track,ci=tr.flat.length?chapterOf(tr,s.idx):0,ch=tr.chapters[ci];
  const m=meta&&meta[cur.id]?meta[cur.id][cur.lang].min:null;
  const R=isRec()&&!!cur.recT,T=R?cur.recT:null,D=R?(s.duration||cur.rec.d):0;
  const est=R?D/60/(s.rate||1):estimateMin(tr.words,s.rate||1,tr.flat.length,Math.max(0,tr.chapters.length-1));
  const has=k=>k!=="cur"||!!cur.G.cur;
  const sc=ui.querySelector(".vp-scroll"),y=sc?sc.scrollTop:0;
  const v=curVoice();
  const needNet=player&&v&&!v.local&&!netOk();
  const noVoice=player&&!v&&!voicesLoading;
  /* capitoli: segmenti riempiti in base alle frasi lette */
  const segs=tr.chapters.map((c,k)=>{
    const len=R?Math.max(0.1,(T[c.end]??D)-T[c.start]):Math.max(1,c.end-c.start);
    const done=k<ci?len:k===ci?Math.max(0,R?s.time-T[c.start]:s.idx-c.start):0;
    return el("button",{type:"button",class:"vp-seg"+(k===ci?" on":""),style:"--f:"+Math.round(done/len*100)+"%","aria-label":t("voice.chapterAria",{n:k+1,title:t("voice.ch."+c.k)}),onclick:()=>player?player.seek(c.start):null},el("span"));
  });
  const status=R&&(s.status==="starting"||s.status==="buffering")?t("voice.recLoading"):!player?t("voice.unsupported"):noVoice?t("voice.noVoice"):offlineBlocked?t("voice.netOffline"):s.status==="interrupted"?t("voice.interrupted"):s.status&&s.status.startsWith("error")?t("voice.error"):s.ended?t("voice.ended"):null;
  put(ui,
    el("div",{class:"vp-bg","aria-hidden":"true"},photo(p,480,"vp-bg-ph")),
    el("div",{class:"vp-scroll"},
      el("div",{class:"vp-top"},
        el("button",{type:"button",class:"vp-round","aria-label":t("voice.minimize"),onclick:minimize},ic("down")),
        el("p",{class:"vp-brand"},ic("headphones"),el("span",{text:"VIVI Voice"})),
        el("button",{type:"button",class:"vp-round","aria-label":t("voice.close"),onclick:close},ic("x"))),
      el("div",{class:"vp-main"},
        el("div",{class:"vp-art"+(s.playing?" playing":"")},photo(p,720,"vp-art-ph")),
        el("div",{class:"vp-info"},
          el("p",{class:"vp-kicker",text:modeLabel(cur.mode)+" · "+areaText(p.area)}),
          el("h2",{id:"vpTitle",tabindex:"-1",lang:"it",text:p.name}),
          el("p",{class:"vp-sub",text:minTxt(est)+(tr.chapters.length>1?" · "+t("voice.chapters",{n:tr.chapters.length}):"")})),
        el("div",{class:"vp-modes",role:"radiogroup","aria-label":t("voice.modesAria")},MODES.filter(has).map(k=>el("button",{type:"button",role:"radio","aria-checked":String(k===cur.mode),class:"vp-mode",onclick:()=>{if(k!==cur.mode){savePos();open(cur.id,k);}}},
          el("span",{text:modeLabel(k)}),recMin(cur.id,cur.lang,k)!=null?el("small",{text:minTxt(recMin(cur.id,cur.lang,k))}):m&&m[k]!=null?el("small",{text:minTxt(m[k])}):null))),
        offRow(),
        el("div",{class:"vp-progress"},
          el("div",{class:"vp-segs"},segs),
          R?el("div",{class:"vp-time"},
            el("input",{type:"range",class:"vp-range",min:"0",max:String(Math.round(D*10)/10),step:"0.1",value:String(Math.min(s.time,D)),
              "aria-label":t("voice.seek"),"aria-valuetext":t("voice.seekText",{now:fmtTime(s.time),total:fmtTime(D)}),
              style:"--f:"+(D?Math.min(100,s.time/D*100):0).toFixed(2)+"%",
              oninput:e=>{dragging=true;const v=+e.target.value;e.target.style.setProperty("--f",(D?v/D*100:0).toFixed(2)+"%");const l=ui.querySelector(".vp-tnow");if(l)l.textContent=fmtTime(v);},
              onchange:e=>{dragging=false;player.seekTime(+e.target.value);}}),
            el("span",{class:"vp-tnow",text:fmtTime(s.time)}),el("span",{class:"vp-ttot",text:"-"+fmtTime(Math.max(0,D-s.time))})):null,
          el("p",{class:"vp-pos","aria-live":"polite"},
            el("strong",{text:t("voice.ch."+ch.k)}),
            el("span",{text:(tr.chapters.length>1?t("voice.chapterOf",{n:ci+1,total:tr.chapters.length})+" · ":"")+t("voice.sentenceOf",{n:Math.min(s.idx+1,tr.flat.length),total:tr.flat.length})}))),
        status?el("p",{class:"vp-status",role:"status",text:status}):null,
        needNet?el("div",{class:"vp-net",role:"note"},
          el("p",{text:t("voice.netNotice",{name:v.name})}),
          el("div",{class:"vp-net-b"},
            el("button",{type:"button",class:"btn btn-red btn-sm",onclick:()=>{const p0=prefs();p0.net=p0.net||{};p0.net[cur.lang]=true;savePrefs(p0);player.play();}},t("voice.netOk")),
            el("button",{type:"button",class:"btn btn-line btn-sm",onclick:()=>{showText=true;render();}},t("voice.readInstead")))):null,
        player&&!noVoice?el("div",{class:"vp-ctrl"},
          el("button",{type:"button",class:"vp-skip","aria-label":t("voice.prev"),disabled:tr.chapters.length<2&&s.idx===0&&!(R&&s.time>1),onclick:()=>player.chapter(-1)},ic("prev")),
          R?el("button",{type:"button",class:"vp-skip vp-15","aria-label":t("voice.back15"),onclick:()=>player.skip(-15)},ic("back")):null,
          el("button",{type:"button",class:"vp-play"+(s.playing?" on":""),"aria-label":t(s.playing?"voice.pause":s.idx>0&&!s.ended?"voice.resume":"voice.play"),disabled:needNet||(!R&&voicesLoading),onclick:()=>{s.playing?player.pause():startIfAllowed();}},ic(s.playing?"pause":"play")),
          R?el("button",{type:"button",class:"vp-skip vp-15","aria-label":t("voice.fwd15"),onclick:()=>player.skip(15)},ic("fwd")):null,
          el("button",{type:"button",class:"vp-skip","aria-label":t("voice.next"),disabled:ci>=tr.chapters.length-1,onclick:()=>player.chapter(1)},ic("next"))):null,
        player&&!noVoice?el("div",{class:"vp-opts"},
          el("div",{class:"vp-rates",role:"radiogroup","aria-label":t("voice.rate")},el("span",{class:"vp-lbl",text:t("voice.rate")}),
            ratesNow().map(r=>el("button",{type:"button",role:"radio","aria-checked":String(r===s.rate),class:"vp-rate",onclick:()=>{player.setRate(r);setPref("rate",r);}},String(r).replace(".",getLang()==="en"?".":",")+"×"))),
          voices.length||cur.rec?el("label",{class:"vp-voice"},el("span",{class:"vp-lbl",text:t("voice.voice")}),
            el("select",{onchange:e=>{const val=e.target.value,go=player.state().playing;
                if(val==="rec"){switchEngine(true,{play:go});return;}
                const nv=voices.find(x=>x.id===val);const p0=prefs();p0.voice=p0.voice||{};p0.voice[cur.lang]=nv.id;savePrefs(p0);
                if(isRec()){switchEngine(false);player.setVoice(nv);render();}else{player.setVoice(nv);render();}}},
              cur.rec&&rec?el("option",{value:"rec",selected:R?"":null,text:t("voice.recVoice",{name:(REC.voices[cur.lang]||{}).name||"VIVI"})}):null,
              voices.map(x=>el("option",{value:x.id,selected:!R&&x.id===(v&&v.id)?"":null,text:(cur.rec?t("voice.deviceVoice",{name:x.name}):x.name)+" · "+t(x.local?"voice.local":"voice.online")})))):null,
          !R&&"wakeLock" in navigator?el("label",{class:"vp-awake"},
            el("input",{type:"checkbox",checked:wakeOn()?"":null,onchange:e=>{setPref("awake",e.target.checked);syncWake(player.state().playing);}}),
            el("span",null,el("strong",{text:t("voice.awake")}),el("small",{text:t("voice.awakeHint")}))):null):null,
        el("button",{type:"button",class:"vp-textbtn","aria-expanded":String(showText||!player||noVoice),onclick:()=>{showText=!showText;render();}},ic("text"),t(showText||!player||noVoice?"voice.hideText":"voice.showText")),
        showText||!player||noVoice?transcript(s.idx):null,
        el("details",{class:"vp-about"},
          el("summary",{text:t("voice.aboutTitle")}),
          R?el("p",{text:t("voice.recAbout")}):el("p",{text:t("voice.aboutProgress")}),
          R?null:el("p",{text:t("voice.aboutDevice")}),
          R?el("p",{text:t("voice.recCredit",REC.voices[cur.lang])}):el("p",{text:t("voice.aboutVoices")}),
          el("p",{class:"vp-src-t",text:t("voice.sources")}),
          el("ul",{class:"vp-src"},(meta&&meta[cur.id]?meta[cur.id].src:[]).map(u=>el("li",null,el("a",{href:u,target:"_blank",rel:"noopener noreferrer",text:u.replace(/^https?:\/\/(www\.)?/,"").replace(/\/$/,"")}))))))));
  const nsc=ui.querySelector(".vp-scroll");if(nsc)nsc.scrollTop=y;
  const now=ui.querySelector(".vp-tx .now");
  if(now&&s.playing&&nsc){const r=now.getBoundingClientRect(),vr=nsc.getBoundingClientRect();if(r.top<vr.top+80||r.bottom>vr.bottom-40)now.scrollIntoView({block:"center",behavior:C.reduceMotion()?"auto":"smooth"});}
}
function transcript(idx){
  const {el}=C,tr=cur.track;
  return el("section",{class:"vp-tx","aria-label":t("voice.transcript")},tr.chapters.map(c=>el("div",{class:"vp-tx-ch"},
    tr.chapters.length>1?el("h3",{text:t("voice.ch."+c.k)}):null,
    el("p",null,c.sentences.map((x,k)=>{const i=c.start+k;
      return player?el("button",{type:"button",class:"vp-sent"+(i===idx?" now":"")+(i<idx?" read":""),onclick:()=>{player.seek(i);if(!player.state().playing)startIfAllowed();}},x+" "):el("span",{class:"vp-sent",text:x+" "});})))));
}

/* ---------- Mini player: resta disponibile mentre si usa il resto dell'app ---------- */
function renderMini(){
  const {el}=C;
  if(!cur||(ui&&!ui.hidden)){if(mini)mini.hidden=true;return;}
  if(!mini){mini=el("div",{id:"vMini",class:"vmini",role:"region","aria-label":t("voice.miniAria")});document.body.append(mini);}
  const p=place(cur.id),s=player?player.state():{playing:false,idx:0};
  const tr=cur.track,ci=tr.flat.length?chapterOf(tr,s.idx):0;
  const pct=isRec()&&s.duration?Math.round(s.time/s.duration*100):tr.flat.length?Math.round(s.idx/tr.flat.length*100):0;
  mini.hidden=false;
  put(mini,
    el("span",{class:"vm-bar",style:"--f:"+pct+"%","aria-hidden":"true"}),
    el("button",{type:"button",class:"vm-open",onclick:showPlayer,title:t("voice.openPlayer",{name:p.name})},
      photo(p,120,"vm-ph"),
      el("span",{class:"vm-txt"},el("strong",{lang:"it",text:p.name}),el("span",{text:modeLabel(cur.mode)+(tr.chapters.length>1?" · "+t("voice.ch."+tr.chapters[ci].k):"")}))),
    player&&curVoice()?el("button",{type:"button",class:"vm-play","aria-label":t(s.playing?"voice.pause":"voice.play"),onclick:()=>{s.playing?player.pause():startIfAllowed();if(!s.playing&&curVoice()&&!curVoice().local&&!netOk())showPlayer();}},ic(s.playing?"pause":"play")):null,
    el("button",{type:"button",class:"vm-x","aria-label":t("voice.close"),onclick:close},ic("x")));
}

/* ---------- Raccolta: tutte le audioguide (sezione Esplora) ---------- */
export async function openLibrary(){
  const {el}=C;
  await Promise.all([loadMeta(),loadRec()]);
  if(!lib){
    lib=el("dialog",{class:"dlg vlib","aria-labelledby":"vlibT"});
    lib.addEventListener("click",e=>{if(e.target===lib)lib.close();});
    document.body.append(lib);
  }
  const l=getLang(),all=C.places().slice().sort((a,b)=>a.name.localeCompare(b.name,"it"));
  const norm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
  const list=el("ul",{class:"vlib-list"});
  const fill=q=>{const k=norm(q).trim();list.replaceChildren(...all.filter(p=>!k||norm(p.name).includes(k)||norm(p.area).includes(k)).map(p=>{
    const mm=meta&&meta[p.id]?meta[p.id][l].min:null;
    return el("li",null,el("button",{type:"button",class:"vlib-item",onclick:()=>{lib.close();open(p.id,"full");}},
      photo(p,160,"vlib-ph"),
      el("span",{class:"vlib-t"},el("strong",{lang:"it",text:p.name}),el("span",{text:areaText(p.area)}),
        mm?el("small",{text:t("voice.libDur",{q:minTxt(recMin(p.id,l,"quick")??mm.quick),f:minTxt(recMin(p.id,l,"full")??mm.full)})}):null,
        REC&&REC.p[p.id]&&REC.p[p.id][l]?el("small",{class:"vlib-rec"+((offInfo[p.id+"|"+l]||{}).st==="all"?" is-off":""),"data-off":p.id,text:t("voice.recBadge")+((offInfo[p.id+"|"+l]||{}).st==="all"?" · "+t("voice.offBadge"):"")}):null),
      ic("play")));}));};
  const input=el("input",{type:"search",class:"ed-search",placeholder:t("voice.libSearch"),"aria-label":t("voice.libSearch"),oninput:e=>fill(e.target.value)});
  fill("");
  /* audioguide disponibili offline in questa lingua: etichetta «Offline» */
  if(typeof caches!=="undefined")for(const p of all)refreshOff(p.id,l).then(o=>{if(o&&o.st==="all"){const b=lib.querySelector('[data-off="'+p.id+'"]');if(b){b.classList.add("is-off");b.textContent=t("voice.recBadge")+" · "+t("voice.offBadge");}}});
  put(lib,
    el("div",{class:"ed-head"},el("div",null,el("h3",{id:"vlibT",text:t("voice.libTitle")}),el("p",{class:"ed-sub",text:t("voice.libSub",{n:all.length})})),
      el("button",{type:"button",class:"ed-close","aria-label":t("voice.close"),onclick:()=>lib.close()},"×")),
    el("div",{class:"ed-body"},input,list,el("p",{class:"ed-fine",text:supported()?t("voice.libFine"):t("voice.unsupported")})));
  if(!lib.open)lib.showModal();
}
/* cambio di lingua: la guida in ascolto passa all'altra lingua dall'inizio del capitolo */
export function onLang(){
  if(!cur)return;
  const {id,mode}=cur,was=player&&player.state().playing;
  if(player){player.stop();if(isRec())rec.unload();}
  clearSession();
  cur=null;open(id,mode,{autostart:false}).then(()=>{if(ui&&!was)minimize();});
}
export const _test={get cur(){return cur;},get player(){return player;}};
