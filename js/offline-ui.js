/* VIVI Roma — pannello «Scarica viaggio per l'uso offline» (nella pagina del viaggio). Caricato solo se serve. */
import {buildList,manifest,download,verify,remove,usage,record,markStarted,swReady,sum,removeAudio,audioKeep} from "./offline.js";
import {filesFor,state as audioState,download as downloadAudio,markSingles,isSingle,prune} from "./audio-dl.js";
import {t,locale,getLang} from "./i18n.js";

let C=null,busy=null,lastCheck=null;
/* audioguide da scaricare con il viaggio: [] (A), ["it"] (B), ["en"] (C), ["it","en"] (D). Predefinita: la lingua dell'app */
let choice=null;
const CHOICES=[[],["it"],["en"],["it","en"]];
const sameL=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
export function init(ctx){C=ctx;}

const mb=b=>{const v=Math.max(0.1,b/1048576);return v.toLocaleString(locale(),{maximumFractionDigits:v<10?1:0})+" MB";};
const when=ts=>new Date(ts).toLocaleDateString(locale(),{day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"});

function stopsOf(plan){return plan.days.flatMap(d=>d.stops).map(s=>({id:s.id,lat:s.lat,lng:s.lng}));}
const idsOf=plan=>[...new Set(stopsOf(plan).map(s=>s.id))];
let manP=null;
async function listFor(plan,langs){
  const man=await manifest();manP=man;
  const P=C.photos();
  return buildList(man,stopsOf(plan),P,{screenW:Math.min(innerWidth,innerHeight>innerWidth?innerWidth:1100),dpr:window.devicePixelRatio||1,langs});
}
const wanted=()=>{const id=C.tripId(),r=id&&record(id);return r?(r.ok?(r.audio||[]):(r.audioWant||choice||[getLang()])):(choice||[getLang()]);};
/* peso di ogni opzione (A–D): viaggio + audioguide delle tappe in quella lingua */
function options(base,man,plan){
  const ids=idsOf(plan),b=sum(base.app)+sum(base.trip.filter(x=>x.kind!=="rec"));
  return CHOICES.map(langs=>({langs,bytes:b+sum(filesFor(man,ids,langs)),audio:sum(filesFor(man,ids,langs))}));
}

/* Stato del viaggio attuale: controlla davvero la cache e disegna il pannello */
export async function refresh(){
  const card=C.card(),plan=C.plan();if(!card||!plan)return;
  if(busy)return;
  const id=C.tripId();
  if(!("caches" in window)||!("serviceWorker" in navigator)){render({state:"unsupported"});return;}
  if(!id||!record(id)){
    let est=null,opts=null;try{const l=await listFor(plan,[]);opts=options(l,manP,plan);if(!choice)choice=opts[1].audio||opts[2].audio?[getLang()]:[];est=opts.find(o=>sameL(o.langs,choice)).bytes;lastCheck={list:l};}catch(e){}
    render({state:"none",est,opts});return;
  }
  render({state:"checking"});
  try{
    const rec0=record(id);
    const l=await listFor(plan,rec0.ok?(rec0.audio||[]):(rec0.audioWant||[getLang()]));const v=await verify(id,l);lastCheck={list:l,v};
    const rec=record(id);
    if(v.ok){render({state:"ready",rec,u:await usage(),skipped:l.skipped,opts:options(l,manP,plan)});prune(manP,audioKeep()).catch(()=>{});}
    else render({state:"incomplete",miss:v.missing.length,bytes:v.bytesMissing,rec});
  }catch(e){render({state:"error",error:"manifest"});}
}

export async function start(langs){
  if(busy)return;
  const plan=C.plan();if(!plan)return;
  if(!Array.isArray(langs))langs=wanted();
  if(!navigator.onLine){render({state:"error",error:"offline"});return;}
  let id=C.tripId();
  if(!id){id=C.save();if(!id){render({state:"error",error:"save"});return;}}
  const ctrl=new AbortController();busy=ctrl;
  render({state:"preparing"});
  try{
    const sw=await swReady();
    if(!sw){busy=null;render({state:"unsupported"});return;}
    const l=await listFor(plan,langs);
    markStarted(id,langs);
    const r=await download(id,l,{signal:ctrl.signal,onProgress:p=>render({state:"downloading",...p})});
    busy=null;
    const v=await verify(id,l);
    if(v.ok){C.toast(t("off.doneToast"));render({state:"ready",rec:record(id),u:await usage(),skipped:l.skipped,fresh:true,opts:options(l,manP,plan)});prune(manP,audioKeep()).catch(()=>{});}
    else render({state:"incomplete",miss:v.missing.length,bytes:v.bytesMissing,error:r.error,rec:record(id)});
  }catch(e){busy=null;render({state:"error",error:"manifest"});}
}
export function cancel(){if(busy)busy.abort();}
export async function del(){
  const id=C.tripId();if(!id)return;
  await remove(id);C.toast(t("off.deletedToast"));refresh();
}
/* elimina soltanto le audioguide del viaggio (foto, mappa e testi restano) */
export async function delAudio(){
  const id=C.tripId();if(!id)return;
  await removeAudio(id,await manifest());C.toast(t("off.audioDeleted"));refresh();
}

/* ---------- Audioguide per giornata (nella lingua dell'app) ---------- */
let dayBusy=null,dayProg=null;
async function dayRows(){
  const plan=C.plan(),man=manP||await manifest(),l=getLang();
  return Promise.all(plan.days.map(async(d,i)=>{
    const ids=[...new Set(d.stops.map(s=>s.id))],files=filesFor(man,ids,[l]);
    return {i,ids,files,n:ids.filter(id=>files.some(f=>f.id===id)).length,st:await audioState(files)};
  }));
}
async function dayDownload(i){
  if(dayBusy)return;
  const rows=await dayRows(),r=rows[i];if(!r)return;
  const ctrl=new AbortController();dayBusy={i,ctrl};dayProg={pct:0};paintDays();
  markSingles(r.ids,getLang(),true);
  const res=await downloadAudio(r.files,{signal:ctrl.signal,onProgress:p=>{dayProg={pct:p.bytesTotal?Math.round(p.bytesDone/p.bytesTotal*100):100,done:p.bytesDone,total:p.bytesTotal};paintDays();}});
  dayBusy=null;dayProg=null;
  if(res.ok)C.toast(t("off.dayDone",{n:i+1}));
  else C.toast(res.error?t("off.err."+res.error):t("off.dayFail"));
  paintDays();
}
async function dayDelete(i){
  const rows=await dayRows(),r=rows[i];if(!r)return;
  markSingles(r.ids,getLang(),false);await prune(manP||await manifest(),audioKeep());
  C.toast(t("off.audioDeleted"));paintDays();
}
async function paintDays(){
  const box=C.card()&&C.card().querySelector(".off-days");if(!box)return;
  const {el}=C;let rows;
  try{rows=await dayRows();}catch(e){box.remove();return;}   /* elenco dei file non disponibile (offline senza download) */
  const list=el("ul",{class:"off-dlist"},rows.filter(r=>r.files.length).map(r=>{
    const busyHere=dayBusy&&dayBusy.i===r.i;
    const all=r.st.state==="all";
    const own=r.ids.every(id=>isSingle(id,getLang()));
    return el("li",{class:"off-day"+(all?" is-ok":"")},
      el("div",{class:"off-dtxt"},el("strong",{text:t("off.day",{n:r.i+1})}),
        el("span",{text:busyHere?t("off.dayProg",{pct:dayProg.pct}):all?t("off.dayReady",{n:r.n,mb:mb(r.st.bytes)}):r.st.state==="partial"?t("off.dayPartial",{n:r.n,mb:mb(r.st.bytesMissing)}):t("off.dayNone",{n:r.n,mb:mb(r.st.bytes)})})),
      busyHere?el("button",{type:"button",class:"btn-link",onclick:()=>dayBusy.ctrl.abort()},t("off.cancel")):
      all?(own?el("button",{type:"button",class:"btn-link",onclick:()=>dayDelete(r.i)},t("off.dayDelete")):el("span",{class:"off-dok","aria-hidden":"true"},"✓")):
      el("button",{type:"button",class:"btn-line btn-sm off-dbtn",disabled:!!dayBusy,onclick:()=>dayDownload(r.i)},t(r.st.state==="partial"?"off.dayResume":"off.dayGet")));
  }));
  box.replaceChildren(el("summary",{text:t("off.daysTitle",{lang:t("off.lang."+getLang())})}),el("p",{class:"off-note",text:t("off.daysText")}),list);
}
/* il viaggio è stato eliminato dai salvati: via anche i suoi file */
export async function forget(id){await remove(id);}

function render(s){
  const card=C.card();if(!card)return;
  const {el,icon}=C;card.hidden=false;
  const head=(title,txt,cls="")=>el("div",{class:"off-head "+cls},el("span",{class:"off-ico"},icon(s.state==="ready"?"check":"download")),
    el("div",{class:"off-txt"},el("h3",{text:title}),txt?el("p",{text:txt}):null));
  const btn=(label,fn,cls="btn btn-line btn-sm")=>el("button",{type:"button",class:cls,onclick:fn},label);
  const fine=el("details",{class:"off-more"},el("summary",{text:t("off.whatTitle")}),
    el("p",{text:t("off.what")}),el("p",{text:t("off.notOffline")}));
  let body=[];
  switch(s.state){
    case "unsupported":body=[head(t("off.title"),t("off.unsupported"))];break;
    case "none":body=[head(t("off.title"),t("off.intro")),
      s.opts&&(s.opts[1].audio||s.opts[2].audio)?el("fieldset",{class:"off-choice"},el("legend",{text:t("off.choiceTitle")}),
        s.opts.map((o,k)=>el("label",{class:"off-opt"},
          el("input",{type:"radio",name:"offAudio",value:String(k),checked:sameL(o.langs,choice||[])?"":null,onchange:()=>{choice=o.langs;render({...s,est:o.bytes});}}),
          el("span",null,t("off.opt"+k)),el("small",{text:mb(o.bytes)})))):null,
      el("div",{class:"off-act"},btn(s.est?t("off.download",{mb:mb(s.est)}):t("off.downloadShort"),()=>start(choice||[getLang()]),"btn btn-red btn-sm"),
        C.tripId()?null:el("span",{class:"off-note",text:t("off.willSave")})),fine];break;
    case "checking":body=[head(t("off.title"),t("off.checking"))];break;
    case "preparing":body=[head(t("off.title"),t("off.preparing")),el("div",{class:"off-bar",role:"progressbar","aria-valuemin":"0","aria-valuemax":"100","aria-valuenow":"0","aria-label":t("off.progressAria")},el("span",{style:"--p:0%"}))];break;
    case "downloading":{
      const pct=s.bytesTotal?Math.min(100,Math.round(s.bytesDone/s.bytesTotal*100)):(s.total?Math.round(s.done/s.total*100):100);
      body=[head(t("off.title"),t("off.progress",{pct,done:mb(s.bytesDone),total:mb(s.bytesTotal),n:s.done,of:s.total})),
        el("div",{class:"off-bar",role:"progressbar","aria-valuemin":"0","aria-valuemax":"100","aria-valuenow":String(pct),"aria-label":t("off.progressAria")},el("span",{style:"--p:"+pct+"%"})),
        el("div",{class:"off-act"},btn(t("off.cancel"),cancel,"btn-link"))];break;}
    case "ready":body=[head(t("off.readyTitle"),t("off.readyText",{date:when(s.rec.at),photos:s.rec.photos,tiles:s.rec.tiles}),"is-ready"),
      el("p",{class:"off-space",text:t("off.space",{mb:mb(s.rec.bytes)})+(s.u&&s.u.quota?" "+t("off.spaceDevice",{used:mb(s.u.usage),free:mb(Math.max(0,s.u.quota-s.u.usage))}):"")}),
      s.skipped&&s.skipped.length?el("p",{class:"off-note",text:t("off.noPhoto",{n:s.skipped.length})}):null,
      el("div",{class:"off-act"},btn(t("off.delete"),del,"btn-link")),
      audioBox(s),fine];break;
    case "incomplete":body=[head(t("off.incompleteTitle"),
      (s.error==="space"?t("off.err.space"):s.error==="offline"?t("off.err.offline"):s.error==="aborted"?t("off.err.aborted"):t("off.incomplete",{n:s.miss,mb:mb(s.bytes)})),"is-warn"),
      el("div",{class:"off-act"},btn(t("off.resume",{mb:mb(s.bytes)}),start,"btn btn-red btn-sm"),btn(t("off.delete"),del,"btn-link")),fine];break;
    case "error":body=[head(t("off.title"),t("off.err."+s.error),"is-warn"),el("div",{class:"off-act"},btn(t("off.retry"),start,"btn btn-line btn-sm"))];break;
  }
  if(["none","ready","incomplete"].includes(s.state))body.push(el("details",{class:"off-days"},el("summary",{text:t("off.daysTitle",{lang:t("off.lang."+getLang())})})));
  card.replaceChildren(...body.filter(Boolean));
  card.dataset.state=s.state;
  if(card.querySelector(".off-days"))paintDays();
}
/* audioguide del viaggio scaricato: lingue presenti, aggiunta dell'altra lingua, eliminazione delle sole audioguide */
function audioBox(s){
  const {el}=C,have=s.rec.audio||[];
  const o=s.opts||[];
  const add=["it","en"].filter(l=>!have.includes(l)).map(l=>{const target=have.concat([l]),opt=o.find(x=>sameL(x.langs,target)),cur=o.find(x=>sameL(x.langs,have));
    const extra=opt&&cur?Math.max(0,opt.audio-cur.audio):0;
    return extra?el("button",{type:"button",class:"btn btn-line btn-sm",onclick:()=>start(target)},t("off.addAudio",{lang:t("off.lang."+l),mb:mb(extra)})):null;}).filter(Boolean);
  return el("div",{class:"off-aud"},
    el("p",{class:"off-audtxt",text:have.length?t("off.audioHave",{langs:have.map(l=>t("off.lang."+l)).join(" + "),n:s.rec.audioPlaces||0,mb:mb(s.rec.audioBytes||0)}):t("off.audioNone")}),
    el("div",{class:"off-audact"},...add,have.length?el("button",{type:"button",class:"btn-link",onclick:delAudio},t("off.delAudio")):null));
}
