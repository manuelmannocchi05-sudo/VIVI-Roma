/* VIVI Roma 2.0 — VIVI Voice (fase 3): lettore delle audioguide, mini player e raccolta.
   Si scarica solo al primo «Ascolta». Usa la sintesi vocale del dispositivo (voice.js): nessun audio registrato,
   nessun servizio esterno. Le audioguide (testi) sono in js/data/audio-it.js e audio-en.js, scaricati al primo ascolto.

   Mostra solo controlli che funzionano davvero:
   - avanzamento per capitoli e frasi (la sintesi non dà una posizione al secondo), durata stimata;
   - niente controlli sulla schermata di blocco (la sintesi vocale non li offre);
   - senza sintesi vocale: solo la trascrizione completa;
   - con una voce che usa un servizio online del browser: lo diciamo prima di usarla. */
import {t,getLang,placeText,areaText,addTexts} from "./i18n.js";
import {IT as TXT_IT,EN as TXT_EN} from "./i18n/voice.js";
import {supported,createPlayer,buildTrack,voicesFor,loadVoices,estimateMin,RATES,chapterOf,words} from "./voice.js";
addTexts(TXT_IT,TXT_EN);

const PREF_KEY="vivi-roma:ascolto:v1";
const MODES=["quick","full","cur"];
let allVoices=null,voicesLoading=false;
async function getVoices(){if(allVoices&&allVoices.length)return allVoices;allVoices=await loadVoices();
  if(!allVoices.length&&window.speechSynthesis)window.speechSynthesis.addEventListener("voiceschanged",()=>{allVoices=window.speechSynthesis.getVoices();if(cur){voices=voicesFor(allVoices,cur.lang);applyVoice();render();}},{once:true});
  return allVoices;}
let C=null,player=null,cur=null,guides={},metaP=null,meta=null,voices=[],ui=null,mini=null,lib=null,returnFocus=null,showText=false;

/* ---------- Preferenze (solo su questo dispositivo): velocità, voce scelta, punto di ascolto ---------- */
function prefs(){try{return JSON.parse(localStorage.getItem(PREF_KEY)||"null")||{};}catch(e){return {};}}
function savePrefs(p){try{localStorage.setItem(PREF_KEY,JSON.stringify(p));}catch(e){}}
function setPref(k,v){const p=prefs();p[k]=v;savePrefs(p);}
const posKey=()=>cur?cur.id+"|"+cur.mode+"|"+cur.lang:"";
function savePos(){if(!cur||!player)return;const p=prefs();p.pos=p.pos||{};const s=player.state();
  if(s.ended)delete p.pos[posKey()];else p.pos[posKey()]=s.idx;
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
  player=supported()?createPlayer({onChange:onState}):null;
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")savePos();else if(player)syncWake(player.state().playing);});
  window.addEventListener("pagehide",savePos);
}
export const isActive=()=>!!cur;
export async function hookFor(id){const m=await loadMeta();const l=getLang();return m&&m[id]?m[id][l].hook:null;}

/* Apre il lettore. autostart: inizia subito (solo dopo un tocco dell'utente). */
export async function open(id,mode="full",{autostart=true}={}){
  const l=getLang();
  const [g]=await Promise.all([loadGuides(l),loadMeta()]);
  if(!g||!g[id]){C.toast(t(navigator.onLine===false?"voice.loadErrOffline":"voice.loadErr"));return;}
  const G=g[id];
  if(mode==="cur"&&!G.cur)mode="quick";
  const chapters=mode==="full"?G.full.map(([k,x])=>[k,x]):[[mode,mode==="quick"?G.quick:G.cur]];
  const same=cur&&cur.id===id&&cur.mode===mode&&cur.lang===l;
  if(!same){
    if(player)player.stop();
    const track=buildTrack(chapters);
    cur={id,mode,lang:l,track,G};
    const at=(prefs().pos||{})[posKey()]||0;
    if(player){player.load(track,{at,lang:l==="en"?"en-GB":"it-IT"});const r=prefs().rate;if(RATES.includes(r))player.setRate(r);}
    if(player&&!(allVoices&&allVoices.length)){voicesLoading=true;showPlayer();}  /* il lettore compare subito, le voci arrivano dopo */
    if(player){voices=voicesFor(await getVoices(),l);voicesLoading=false;applyVoice();}
    if(!cur||cur.id!==id)return;
  }
  showPlayer();
  if(autostart&&player&&!player.state().playing)startIfAllowed();
  C.track("voice_open",{place:id,mode});
}
function applyVoice(){
  if(!player)return;
  const want=(prefs().voice||{})[cur.lang];
  const v=voices.find(x=>x.id===want)||voices.find(x=>x.local)||voices[0]||null;
  player.setVoice(v);
}
const curVoice=()=>voices.find(v=>v.id===(player&&player.state().voice))||null;
const netOk=()=>!!((prefs().net||{})[cur.lang]);
let offlineBlocked=false;
function startIfAllowed(){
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
let lastIdx=-1,saveT=0;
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
  syncWake(s.playing);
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
  x:'<path d="M6 6l12 12M18 6 6 18"/>'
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
  if(player){savePos();player.stop();}
  syncWake(false);
  cur=null;if(ui){ui.hidden=true;ui.replaceChildren();}document.documentElement.classList.remove("vp-open");
  renderMini();
}
function render(){if(ui&&!ui.hidden)renderPlayer();renderMini();}

function renderPlayer(){
  const {el,icon}=C,p=place(cur.id),s=player?player.state():{idx:0,playing:false,rate:1,status:"none",total:cur.track.flat.length,chapter:0};
  const tr=cur.track,ci=tr.flat.length?chapterOf(tr,s.idx):0,ch=tr.chapters[ci];
  const m=meta&&meta[cur.id]?meta[cur.id][cur.lang].min:null;
  const est=estimateMin(tr.words,s.rate||1,tr.flat.length,Math.max(0,tr.chapters.length-1));
  const has=k=>k!=="cur"||!!cur.G.cur;
  const sc=ui.querySelector(".vp-scroll"),y=sc?sc.scrollTop:0;
  const v=curVoice();
  const needNet=player&&v&&!v.local&&!netOk();
  const noVoice=player&&!v&&!voicesLoading;
  /* capitoli: segmenti riempiti in base alle frasi lette */
  const segs=tr.chapters.map((c,k)=>{
    const len=Math.max(1,c.end-c.start),done=k<ci?len:k===ci?Math.max(0,s.idx-c.start):0;
    return el("button",{type:"button",class:"vp-seg"+(k===ci?" on":""),style:"--f:"+Math.round(done/len*100)+"%","aria-label":t("voice.chapterAria",{n:k+1,title:t("voice.ch."+c.k)}),onclick:()=>player?player.seek(c.start):null},el("span"));
  });
  const status=!player?t("voice.unsupported"):noVoice?t("voice.noVoice"):offlineBlocked?t("voice.netOffline"):s.status==="interrupted"?t("voice.interrupted"):s.status&&s.status.startsWith("error")?t("voice.error"):s.ended?t("voice.ended"):null;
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
        el("div",{class:"vp-modes",role:"radiogroup","aria-label":t("voice.modesAria")},MODES.filter(has).map(k=>el("button",{type:"button",role:"radio","aria-checked":String(k===cur.mode),class:"vp-mode",onclick:()=>{if(k!==cur.mode){const go=player&&player.state().playing;savePos();open(cur.id,k,{autostart:go});}}},
          el("span",{text:modeLabel(k)}),m&&m[k]!=null?el("small",{text:minTxt(m[k])}):null))),
        el("div",{class:"vp-progress"},
          el("div",{class:"vp-segs"},segs),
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
          el("button",{type:"button",class:"vp-skip","aria-label":t("voice.prev"),disabled:tr.chapters.length<2&&s.idx===0,onclick:()=>player.chapter(-1)},ic("prev")),
          el("button",{type:"button",class:"vp-play"+(s.playing?" on":""),"aria-label":t(s.playing?"voice.pause":s.idx>0&&!s.ended?"voice.resume":"voice.play"),disabled:needNet||voicesLoading,onclick:()=>{s.playing?player.pause():startIfAllowed();}},ic(s.playing?"pause":"play")),
          el("button",{type:"button",class:"vp-skip","aria-label":t("voice.next"),disabled:ci>=tr.chapters.length-1,onclick:()=>player.chapter(1)},ic("next"))):null,
        player&&!noVoice?el("div",{class:"vp-opts"},
          el("div",{class:"vp-rates",role:"radiogroup","aria-label":t("voice.rate")},el("span",{class:"vp-lbl",text:t("voice.rate")}),
            RATES.map(r=>el("button",{type:"button",role:"radio","aria-checked":String(r===s.rate),class:"vp-rate",onclick:()=>{player.setRate(r);setPref("rate",r);}},String(r).replace(".",getLang()==="en"?".":",")+"×"))),
          voices.length?el("label",{class:"vp-voice"},el("span",{class:"vp-lbl",text:t("voice.voice")}),
            el("select",{onchange:e=>{const nv=voices.find(x=>x.id===e.target.value);const p0=prefs();p0.voice=p0.voice||{};p0.voice[cur.lang]=nv.id;savePrefs(p0);player.setVoice(nv);render();}},
              voices.map(x=>el("option",{value:x.id,selected:x.id===(v&&v.id)?"":null,text:x.name+" · "+t(x.local?"voice.local":"voice.online")})))):null,
          "wakeLock" in navigator?el("label",{class:"vp-awake"},
            el("input",{type:"checkbox",checked:wakeOn()?"":null,onchange:e=>{setPref("awake",e.target.checked);syncWake(player.state().playing);}}),
            el("span",null,el("strong",{text:t("voice.awake")}),el("small",{text:t("voice.awakeHint")}))):null):null,
        el("button",{type:"button",class:"vp-textbtn","aria-expanded":String(showText||!player||noVoice),onclick:()=>{showText=!showText;render();}},ic("text"),t(showText||!player||noVoice?"voice.hideText":"voice.showText")),
        showText||!player||noVoice?transcript(s.idx):null,
        el("details",{class:"vp-about"},
          el("summary",{text:t("voice.aboutTitle")}),
          el("p",{text:t("voice.aboutProgress")}),
          el("p",{text:t("voice.aboutDevice")}),
          el("p",{text:t("voice.aboutVoices")}),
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
  const pct=tr.flat.length?Math.round(s.idx/tr.flat.length*100):0;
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
  await loadMeta();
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
        mm?el("small",{text:t("voice.libDur",{q:minTxt(mm.quick),f:minTxt(mm.full)})}):null),
      ic("play")));}));};
  const input=el("input",{type:"search",class:"ed-search",placeholder:t("voice.libSearch"),"aria-label":t("voice.libSearch"),oninput:e=>fill(e.target.value)});
  fill("");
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
  if(player)player.stop();
  cur=null;open(id,mode,{autostart:false}).then(()=>{if(ui&&!was)minimize();});
}
export const _test={get cur(){return cur;},get player(){return player;}};
