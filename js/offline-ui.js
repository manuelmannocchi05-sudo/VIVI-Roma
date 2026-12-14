/* VIVI Roma — pannello «Scarica viaggio per l'uso offline» (nella pagina del viaggio). Caricato solo se serve. */
import {buildList,manifest,download,verify,remove,usage,record,markStarted,swReady,sum} from "./offline.js";
import {t,locale,getLang} from "./i18n.js";

let C=null,busy=null,lastCheck=null;
export function init(ctx){C=ctx;}

const mb=b=>{const v=Math.max(0.1,b/1048576);return v.toLocaleString(locale(),{maximumFractionDigits:v<10?1:0})+" MB";};
const when=ts=>new Date(ts).toLocaleDateString(locale(),{day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"});

function stopsOf(plan){return plan.days.flatMap(d=>d.stops).map(s=>({id:s.id,lat:s.lat,lng:s.lng}));}
async function listFor(plan){
  const man=await manifest();
  const P=C.photos();
  return buildList(man,stopsOf(plan),P,{screenW:Math.min(innerWidth,innerHeight>innerWidth?innerWidth:1100),dpr:window.devicePixelRatio||1});
}

/* Audioguide registrate di questo viaggio già sul dispositivo (cache delle ultime ascoltate, gestita dal service worker):
   si contano le tappe con almeno una versione nella lingua attiva. Gli MP3 non fanno parte del download del viaggio. */
async function audioStatus(plan){
  const ids=[...new Set(plan.days.flatMap(d=>d.stops).map(s=>s.id))],l=getLang();
  try{
    if(!(await caches.has("vivi-roma-audio-v1")))return {n:0,total:ids.length};
    const keys=(await (await caches.open("vivi-roma-audio-v1")).keys()).map(r=>r.url);
    return {n:ids.filter(id=>keys.some(u=>u.includes("/audio/"+l+"/"+id+"-"))).length,total:ids.length};
  }catch(e){return {n:0,total:ids.length};}
}
/* Stato del viaggio attuale: controlla davvero la cache e disegna il pannello */
export async function refresh(){
  const card=C.card(),plan=C.plan();if(!card||!plan)return;
  if(busy)return;
  const id=C.tripId();
  if(!("caches" in window)||!("serviceWorker" in navigator)){render({state:"unsupported"});return;}
  if(!id||!record(id)){
    let est=null;try{const l=await listFor(plan);est=sum(l.app)+sum(l.trip);lastCheck={list:l};}catch(e){}
    render({state:"none",est,aud:await audioStatus(plan)});return;
  }
  render({state:"checking"});
  try{
    const l=await listFor(plan);const v=await verify(id,l);lastCheck={list:l,v};
    const rec=record(id);
    if(v.ok)render({state:"ready",rec,u:await usage(),skipped:l.skipped,aud:await audioStatus(plan)});
    else render({state:"incomplete",miss:v.missing.length,bytes:v.bytesMissing,rec});
  }catch(e){render({state:"error",error:"manifest"});}
}

export async function start(){
  if(busy)return;
  const plan=C.plan();if(!plan)return;
  if(!navigator.onLine){render({state:"error",error:"offline"});return;}
  let id=C.tripId();
  if(!id){id=C.save();if(!id){render({state:"error",error:"save"});return;}}
  const ctrl=new AbortController();busy=ctrl;
  render({state:"preparing"});
  try{
    const sw=await swReady();
    if(!sw){busy=null;render({state:"unsupported"});return;}
    const l=await listFor(plan);
    markStarted(id);
    const r=await download(id,l,{signal:ctrl.signal,onProgress:p=>render({state:"downloading",...p})});
    busy=null;
    const v=await verify(id,l);
    if(v.ok){C.toast(t("off.doneToast"));render({state:"ready",rec:record(id),u:await usage(),skipped:l.skipped,fresh:true,aud:await audioStatus(plan)});}
    else render({state:"incomplete",miss:v.missing.length,bytes:v.bytesMissing,error:r.error,rec:record(id)});
  }catch(e){busy=null;render({state:"error",error:"manifest"});}
}
export function cancel(){if(busy)busy.abort();}
export async function del(){
  const id=C.tripId();if(!id)return;
  await remove(id);C.toast(t("off.deletedToast"));refresh();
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
  /* pronto per il viaggio: cosa c'è sul dispositivo e cosa richiede la rete (solo dati verificati) */
  const item=(ok,txt)=>el("li",{class:ok?"is-ok":"is-net"},icon(ok?"check":"globe"),el("span",{text:txt}));
  const audioLine=s.aud?item(s.aud.n===s.aud.total&&s.aud.total>0,t("off.audio",{n:s.aud.n,total:s.aud.total})):null;
  const ready=s.state==="ready"?el("ul",{class:"off-list","aria-label":t("off.listAria")},
    item(true,t("off.itStops")),item(true,t("off.itPhotos",{n:s.rec.photos})),item(true,t("off.itMap",{n:s.rec.tiles})),
    audioLine,item(false,t("off.itNet"))):null;
  let body=[];
  switch(s.state){
    case "unsupported":body=[head(t("off.title"),t("off.unsupported"))];break;
    case "none":body=[head(t("off.title"),t("off.intro")),
      el("div",{class:"off-act"},btn(s.est?t("off.download",{mb:mb(s.est)}):t("off.downloadShort"),start,"btn btn-red btn-sm"),
        C.tripId()?null:el("span",{class:"off-note",text:t("off.willSave")})),
      s.aud&&s.aud.n?el("p",{class:"off-note",text:t("off.audioNow",{n:s.aud.n,total:s.aud.total})}):null,fine];break;
    case "checking":body=[head(t("off.title"),t("off.checking"))];break;
    case "preparing":body=[head(t("off.title"),t("off.preparing")),el("div",{class:"off-bar",role:"progressbar","aria-valuemin":"0","aria-valuemax":"100","aria-valuenow":"0","aria-label":t("off.progressAria")},el("span",{style:"--p:0%"}))];break;
    case "downloading":{
      const pct=s.bytesTotal?Math.min(100,Math.round(s.bytesDone/s.bytesTotal*100)):(s.total?Math.round(s.done/s.total*100):100);
      body=[head(t("off.title"),t("off.progress",{pct,done:mb(s.bytesDone),total:mb(s.bytesTotal),n:s.done,of:s.total})),
        el("div",{class:"off-bar",role:"progressbar","aria-valuemin":"0","aria-valuemax":"100","aria-valuenow":String(pct),"aria-label":t("off.progressAria")},el("span",{style:"--p:"+pct+"%"})),
        el("div",{class:"off-act"},btn(t("off.cancel"),cancel,"btn-link"))];break;}
    case "ready":body=[head(t("off.readyTitle"),t("off.readyText",{date:when(s.rec.at),photos:s.rec.photos,tiles:s.rec.tiles}),"is-ready"),
      ready,
      el("p",{class:"off-space",text:t("off.space",{mb:mb(s.rec.bytes)})+(s.u&&s.u.quota?" "+t("off.spaceDevice",{used:mb(s.u.usage),free:mb(Math.max(0,s.u.quota-s.u.usage))}):"")}),
      s.skipped&&s.skipped.length?el("p",{class:"off-note",text:t("off.noPhoto",{n:s.skipped.length})}):null,
      el("div",{class:"off-act"},btn(t("off.delete"),del,"btn-link")),fine];break;
    case "incomplete":body=[head(t("off.incompleteTitle"),
      (s.error==="space"?t("off.err.space"):s.error==="offline"?t("off.err.offline"):s.error==="aborted"?t("off.err.aborted"):t("off.incomplete",{n:s.miss,mb:mb(s.bytes)})),"is-warn"),
      el("div",{class:"off-act"},btn(t("off.resume",{mb:mb(s.bytes)}),start,"btn btn-red btn-sm"),btn(t("off.delete"),del,"btn-link")),fine];break;
    case "error":body=[head(t("off.title"),t("off.err."+s.error),"is-warn"),el("div",{class:"off-act"},btn(t("off.retry"),start,"btn btn-line btn-sm"))];break;
  }
  card.replaceChildren(...body.filter(Boolean));
  card.dataset.state=s.state;
}
