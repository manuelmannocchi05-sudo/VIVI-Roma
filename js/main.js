/* VIVI Roma — interfaccia: quiz, risultati, foto, mappa, navigazione. */
import {PLACES,buildItinerary,restoreItinerary,timeRange,km} from "./planner.js";
import {createStore,tripFromPlan,tripTitle,MAX_TRIPS,NAME_MAX,shareUrl,shareText,decodeShare,applyExtra} from "./trips.js";
import {RULES,closedOn,conflicts,betterOrder,dateOf,cleanStart,localDate} from "./calendar.js";
import {dayTimes,fixDay,legMins,sunset,entry,BEGIN_MIN,BEGIN_MAX} from "./timing.js";
import {PARTNER,partnerUrl} from "./partners.js";
import {activeSteps,STEPS,QUIZ,moodsOf,engineAnswers} from "./quiz-data.js";
import {loadLang,t,getLang,setLang,detectLang,onLangChange,locale,num1,numHalf,qText,optText,stepText,moodLabels,answerLabel,durationLabel,paceLabel,placeText,placeGloss,areaText,foodTip,applyStatic} from "./i18n.js";
import {PHOTOS} from "./data/photos.js";
import {registerSW} from "./pwa.js";

/* Misurazione anonima (js/metrics.js): caricata solo quando il browser è libero o al primo evento,
   così non pesa sul primo caricamento. Gli eventi precedenti restano in coda, nell'ordine. */
let metricsMod=null,metricsP=null;const metricsQueue=[];
function loadMetrics(){
  if(!metricsP)metricsP=import("./metrics.js").then(m=>{metricsMod=m;metricsQueue.splice(0).forEach(a=>m.track(...a));return m;},()=>null);
  return metricsP;
}
function track(name,fields){
  if(metricsMod){metricsMod.track(name,fields);return;}
  metricsQueue.push([name,fields]);loadMetrics();
}

/* ==========================================================================
   UTILITÀ
   ========================================================================== */
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const reduceMotion=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function el(tag,props,...kids){
  const e=document.createElement(tag);
  if(props)for(const[k,v]of Object.entries(props)){
    if(v===null||v===undefined||v===false)continue;
    if(k==="class")e.className=v;
    else if(k==="text")e.textContent=v;
    else if(k.slice(0,2)==="on")e.addEventListener(k.slice(2),v);
    else e.setAttribute(k,v===true?"":v);
  }
  kids.flat().forEach(c=>{if(c===null||c===undefined||c===false)return;e.append(c.nodeType?c:document.createTextNode(c));});
  return e;
}
const ICON_PATHS={
  sparkle:'<path d="M12 3.5l1.7 5 5 1.7-5 1.7-1.7 5-1.7-5-5-1.7 5-1.7z"/><path d="M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  bulb:'<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9S14.5 18.4 12 21c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z"/>',
  ext:'<path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5"/>',
  book:'<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5zM4 19.5A1.5 1.5 0 0 0 5.5 21H20"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  download:'<path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14"/>',
  up:'<path d="M12 19V5M6 11l6-6 6 6"/>',
  down:'<path d="M12 5v14M6 13l6 6 6-6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  swap:'<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.01"/>',
  headphones:'<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3.5" y="14" width="4.5" height="6.5" rx="1.6"/><rect x="16" y="14" width="4.5" height="6.5" rx="1.6"/>',
  chevL:'<path d="m15 6-6 6 6 6"/>',
  chevR:'<path d="m9 6 6 6-6 6"/>',
  /* quiz: persone, passeggino, monumento (tratto 1,5 come le altre) */
  solo:'<circle cx="12" cy="7.2" r="3.4"/><path d="M5.5 20.5c.5-4 3.1-6.6 6.5-6.6s6 2.6 6.5 6.6"/>',
  couple:'<circle cx="8.3" cy="7.8" r="2.9"/><path d="M2.8 19.8c.4-3.4 2.5-5.6 5.5-5.6s5.1 2.2 5.5 5.6"/><circle cx="15.9" cy="7.8" r="2.9"/><path d="M13.2 14.6c.8-.3 1.7-.4 2.7-.4 3 0 5.1 2.2 5.5 5.6"/>',
  friends:'<circle cx="12" cy="7" r="2.7"/><path d="M7.4 19c.4-3.1 2.2-5 4.6-5s4.2 1.9 4.6 5"/><circle cx="5.6" cy="9.6" r="2.2"/><path d="M2 19c.2-2.5 1.5-4 3.4-4.1"/><circle cx="18.4" cy="9.6" r="2.2"/><path d="M22 19c-.2-2.5-1.5-4-3.4-4.1"/>',
  family:'<circle cx="6.8" cy="6.6" r="2.5"/><path d="M2.6 19.5c.3-3.4 1.9-5.4 4.2-5.4 1 0 1.9.4 2.6 1.1"/><circle cx="17.2" cy="6.6" r="2.5"/><path d="M21.4 19.5c-.3-3.4-1.9-5.4-4.2-5.4-1 0-1.9.4-2.6 1.1"/><circle cx="12" cy="12.2" r="1.9"/><path d="M9 19.5c.2-2.2 1.3-3.5 3-3.5s2.8 1.3 3 3.5"/>',
  stroller:'<path d="M12.5 3.5v7h8a8 8 0 0 0-8-7z"/><path d="M2.5 6h2.2l1.5 4.5h14.3a6 6 0 0 1-6 5.6H9.6a3.6 3.6 0 0 1-3.4-2.4"/><circle cx="8.5" cy="19.3" r="1.7"/><circle cx="17" cy="19.3" r="1.7"/>',
  adults:'<circle cx="8.3" cy="7.8" r="2.9"/><path d="M2.8 19.8c.4-3.4 2.5-5.6 5.5-5.6s5.1 2.2 5.5 5.6"/><circle cx="15.9" cy="7.8" r="2.9"/><path d="M13.2 14.6c.8-.3 1.7-.4 2.7-.4 3 0 5.1 2.2 5.5 5.6"/>',
  classic:'<path d="M2.5 20.5h19"/><path d="M4 20.5v-9.8C6.6 7.4 9.2 6 12 6s5.4 1.4 8 4.7v9.8"/><path d="M4 12.5h16M7.5 20.5v-4a1.5 1.5 0 0 1 3 0v4M13.5 20.5v-4a1.5 1.5 0 0 1 3 0v4"/><path d="M7.5 12.5v-1.8M10.5 12.5v-2.6M13.5 12.5v-2.6M16.5 12.5v-1.8"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
  heart:'<path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.9 3.1-7 7-7s7 3.1 7 7"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14c3 0 5 2.2 5 5"/>',
  home:'<path d="M3 11l9-8 9 8v10H3z"/><path d="M9 21v-6h6v6"/>',
  star:'<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  refresh:'<path d="M20 11a8 8 0 0 0-14.5-4M4 5v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4M20 19v-4h-4"/>',
  column:'<path d="M4 21h16M5 10h14M6 10v8m4-8v8m4-8v8m4-8v8M3 10l9-6 9 6"/>',
  frame:'<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 16l5-5 4 4 3-3 6 6"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  leaf:'<path d="M5 19C5 10 11 4 20 4c0 9-6 15-15 15z"/><path d="M5 19l8-8"/>',
  utensils:'<path d="M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 21V3c-2.5 1.5-4 4.5-4 8h4"/>',
  dome:'<path d="M12 2v5M9.5 4.5h5"/><path d="M5 21v-5a7 7 0 0 1 14 0v5z"/>',
  pin:'<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  smile:'<circle cx="12" cy="12" r="9"/><path d="M8 14c1 1.5 2.4 2 4 2s3-.5 4-2M9 10h.01M15 10h.01"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19"/>',
  coffee:'<path d="M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h2a2 2 0 0 1 0 4h-2M7 3v2M11 3v2"/>',
  sliders:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  bolt:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  pen:'<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  share:'<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
  trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  coin:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  walk:'<circle cx="13.5" cy="4.5" r="1.8"/><path d="M10 21l2.2-6.2L9.5 12l1.3-4.5 3.8 3 3 .9M9.2 12.2 7 16.5l-3 .8M12.2 14.8 15 17l1 4"/>',
  route:'<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H16"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  ticket:'<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
  closed:'<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
  cloudok:'<path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4 4 0 0 1-.5 8.5z"/><path d="m9.5 13.5 2 2 3.5-3.5"/>'
};
function icon(name){
  const s=el("span",{class:"ico","aria-hidden":"true"});
  s.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false">'+(ICON_PATHS[name]||ICON_PATHS.star)+'</svg>';
  return s;
}
let toastTimer=null;
function toast(msg){
  const t=$("#toast");t.textContent=msg;t.classList.add("show");
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove("show"),3200);
}
function scrollToEl(node,block){node.scrollIntoView({behavior:reduceMotion()?"auto":"smooth",block:block||"start"});}

/* ==========================================================================
   QUIZ: 8 passaggi (STEPS, 9 «In famiglia»), una domanda per schermata (QUIZ). Le domande multi:true accettano più risposte.
   ========================================================================== */
const state={step:0,answers:{company:null,familiarity:null,duration:null,days:null,interests:[],mood:[],pace:null,budget:null,walking:"medium",kids:null},plan:null,active:0,map:null,mapLayers:[],tiles:null,tileOk:false,tileWarned:false,savedId:null,selected:null,status:null};
/* Itinerario ricostruito dal catalogo con le modifiche dell'utente (pause e durate scelte): VIVI Roma 2.0, fase 1. */
const restorePlan=(a,days,extra=null)=>applyExtra(restoreItinerary(engineAnswers(a),days),extra);
const isNarrow=()=>window.matchMedia("(max-width:760px)").matches;
const stepEls=[];
const Q=Object.fromEntries(QUIZ.map(q=>[q.key,q]));

const CHECK_SVG='<svg viewBox="0 0 24 24" focusable="false"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
/* Risposte del quiz: sistema ibrido. Foto solo dove raccontano la scelta (interessi, atmosfere);
   altrove icone, schede di testo, pagine di calendario e indicatori grafici, tutti in blu petrolio. */
const OPT_KIND={company:"ico",kids:"ico",familiarity:"text",duration:"cal",days:"day",pace:"meter",walking:"walk",budget:"spend"};
const SVGNS="http://www.w3.org/2000/svg";
function svgEl(n,at){const e=document.createElementNS(SVGNS,n);for(const k in at)e.setAttribute(k,at[k]);return e;}
/* camminata: tratto tratteggiato più o meno lungo fino al segnaposto */
function walkGraphic(idx){
  const end=[30,58,86][idx]||58;
  const s=svgEl("svg",{viewBox:"0 0 96 32",class:"wk","aria-hidden":"true",focusable:"false"});
  s.append(svgEl("path",{d:"M8 22H88",class:"wk-track"}),svgEl("path",{d:"M8 22H"+end,class:"wk-path",pathLength:"1"}),svgEl("circle",{cx:"8",cy:"22",r:"3.5",class:"wk-start"}));
  const pin=svgEl("g",{class:"wk-pin",transform:"translate("+end+" 22)"});
  pin.append(svgEl("path",{d:"M0 0c-4.6-5-6.6-8.3-6.6-11.2a6.6 6.6 0 0 1 13.2 0C6.6-8.3 4.6-5 0 0z"}),svgEl("circle",{cx:"0",cy:"-11.2",r:"2.4",class:"wk-hole"}));
  s.append(pin);return s;
}
function optionButton(q,o,idx){
  const isText=o[1].charAt(0)==="#",photo=o[5]&&PHOTOS[o[5]],kind=OPT_KIND[q.key];
  const tx=optText(q,o);
  const check=el("span",{class:"opt-check","aria-hidden":"true"});check.innerHTML=CHECK_SVG;
  const copy=el("span",{class:"opt-copy"},el("strong",{text:tx.title}),o[3]?el("small",{text:tx.desc}):null);
  const attrs=cls=>({type:"button",class:"option "+cls,"aria-pressed":"false","data-key":q.key,"data-value":o[0]});
  const glyph=()=>{const ic=el("span",{class:"opt-icon"+(isText?" opt-glyph":""),"aria-hidden":"true"});if(isText)ic.textContent=o[1].slice(1);else ic.append(icon(o[1]));return ic;};
  const ico=()=>el("span",{class:"oc-ico","aria-hidden":"true"},icon(o[1]));
  const bars=()=>el("span",{class:"oc-bars","aria-hidden":"true"},[0,1,2].map(k=>el("i",{class:k<=idx?"on":null,style:"--k:"+k})));
  let btn;
  if(photo){
    /* scheda fotografica (interessi, atmosfere): foto locale, licenza nei crediti */
    const media=el("span",{class:"opt-media","aria-hidden":"true"});
    media.style.backgroundColor=photo.color;
    lazyLoad(media,()=>media.append(photoImg(photo,"",isNarrow()?240:340)));
    btn=el("button",attrs("opt-photo"),media,el("span",{class:"opt-body"},glyph(),copy),check);
  }else if(kind==="ico"){
    btn=el("button",attrs("opt-card opt-ico"),ico(),copy,check);
  }else if(kind==="text"){
    btn=el("button",attrs("opt-card opt-text"),ico(),copy,check);
  }else if(kind==="cal"){
    /* durata: una pagina di calendario con il numero grande */
    btn=el("button",attrs("opt-card opt-cal"),
      el("span",{class:"cal","aria-hidden":"true"},el("span",{class:"cal-top"},el("i"),el("i")),el("span",{class:"cal-n",text:o[1].slice(1)}),el("span",{class:"cal-u",text:t("quiz.cal."+o[0])})),
      copy,check);
  }else if(kind==="day"){
    btn=el("button",attrs("opt-day"),el("span",{class:"cal-top","aria-hidden":"true"},el("i"),el("i")),el("strong",{"aria-hidden":"true",text:o[1].charAt(0)==="#"?o[1].slice(1):o[0]}),el("span",{class:"sr-only",text:tx.title}));
  }else if(kind==="meter"){
    btn=el("button",attrs("opt-card opt-meter"),ico(),copy,bars(),check);
  }else if(kind==="walk"){
    btn=el("button",attrs("opt-card opt-walk"),el("span",{class:"oc-vis"},walkGraphic(idx)),copy,check);
  }else if(kind==="spend"){
    btn=el("button",attrs("opt-card opt-spend"),el("span",{class:"oc-vis eur","aria-hidden":"true"},[0,1,2].map(k=>el("b",{class:k<=idx?"on":null,style:"--k:"+k,text:"€"}))),copy,check);
  }else if(q.compact&&!isText){
    btn=el("button",attrs("opt-row"),bars(),copy,check);
  }else{
    btn=el("button",attrs(q.compact?"opt-compact":"opt-tile"),q.compact?null:glyph(),copy,check);
  }
  btn.addEventListener("click",e=>onOption(q,o[0],btn,e));
  return btn;
}
function questionBlock(q,single){
  const id="q-"+q.key;
  const label=el("p",{class:"q-label"+(single?" sr-only":""),id:id+"-label",text:qText(q,"title")});
  const group=el("div",{class:"options opts-"+q.key+(q.multi?" multi":"")+(q.compact?" compact":""),role:"group","aria-labelledby":id+"-label"});
  q.opts.forEach((o,i)=>group.append(optionButton(q,o,i)));
  const box=el("div",{class:"q-block",id},label,group);
  if(q.followUp){
    /* domanda aggiuntiva, visibile solo con l'opzione "when" (giorni per «Più giorni», bambini per «In famiglia») */
    const f=q.followUp,lid=f.key==="days"?"daysLabel":"q-"+f.key+"-label";
    const fg=el("div",{class:"options opts-"+f.key+" compact",role:"group","aria-labelledby":lid});
    f.opts.forEach((o,i)=>fg.append(optionButton({...f,compact:true},o,i)));
    box.append(el("div",{class:"q-follow",id:f.key==="days"?"daysQ":"q-"+f.key+"-follow",hidden:true},el("p",{class:"q-label",id:lid,text:qText(f,"title")}),fg));
  }
  if(q.multi){
    label.after(el("p",{class:"q-multi"},el("span",{class:"q-multi-ico","aria-hidden":"true"}),el("span",{class:"q-multi-t",text:t("quiz.multiHint")})));
    box.append(el("p",{class:"sel-count",id:"selCount-"+q.key,"aria-live":"polite"}));
  }
  return box;
}
function buildQuiz(){
  const host=$("#quizSteps"),bar=$("#stepsBar");
  STEPS.forEach((s,si)=>{
    const legend=el("legend",{text:stepText(s,"title"),tabindex:"-1"});
    const fs=el("fieldset",{class:"step step-"+s.id,hidden:si!==0,"data-step":si},legend,el("p",{class:"sub",text:stepText(s,"sub")}));
    s.keys.forEach(k=>fs.append(questionBlock(Q[k],s.keys.length===1)));
    host.append(fs);stepEls.push(fs);
  });
}
/* Passaggi visibili con le risposte attuali: 6, oppure 7 con «In famiglia» (domanda sui bambini). */
const visible=()=>activeSteps(state.answers);
function renderBar(){
  const v=visible(),bar=$("#stepsBar"),pos=v.indexOf(state.step);
  while(bar.children.length<v.length)bar.append(el("span",null,el("i")));
  while(bar.children.length>v.length)bar.lastElementChild.remove();
  [...bar.children].forEach((s,i)=>{s.className=i<pos?"done":i===pos?"now":"";});
  bar.setAttribute("aria-valuenow",String(pos+1));bar.setAttribute("aria-valuemax",String(v.length));
  $("#qCounter").textContent=t("quiz.counter",{n:pos+1,total:v.length});
  const fr=$("#qzFrac");if(fr)fr.textContent=t("quiz.frac",{n:pos+1,total:v.length});
  $("#crea").style.setProperty("--qz-p",String((pos+1)/v.length));
  renderRecap();
  const last=pos===v.length-1;
  $("#nextBtn").hidden=last;$("#createBtn").hidden=!last;
}
/* Riepilogo laterale (computer): i passaggi con le risposte già date, aggiornato a ogni scelta. Solo visivo:
   le stesse informazioni sono nelle domande (aria-pressed), per questo il pannello è aria-hidden. */
function recapText(s){
  const a=state.answers,k=s.keys[0],v=a[k];
  if(k==="duration")return v&&(v!=="multi"||a.days)?durationLabel(a):"";
  if(Array.isArray(v))return v.map(x=>answerLabel(k,x)).join(", ");
  return v?answerLabel(k,v):"";
}
function renderRecap(){
  const list=$("#qzRecap");if(!list)return;
  const v=visible(),pos=v.indexOf(state.step);
  list.replaceChildren(...v.map((si,i)=>{
    const s=STEPS[si],txt=i<pos?recapText(s):"",cur=i===pos;
    const st=cur?"now":txt?"done":"todo";
    const n=el("span",{class:"rc-n"});
    if(st==="done")n.innerHTML=CHECK_SVG;else n.textContent=String(i+1);
    return el("li",{class:"rc rc-"+st},n,el("span",{class:"rc-t"},el("b",{text:stepText(s,"name")}),el("small",{text:txt||(cur?"":t("quiz.recapTodo"))})));
  }));
}
/* Scelte multiple: quante risposte sono segnate, accanto a «Continua» */
function syncSelPill(){
  const p=$("#qzSel");if(!p)return;
  const k=STEPS[state.step].keys[0],q=Q[k];
  if(!q.multi){p.textContent="";p.classList.remove("on");return;}
  const n=state.answers[k].length;
  p.textContent=n?t("quiz.selCount."+k,{n}):"";p.classList.toggle("on",n>0);
}
const ORDER=k=>Q[k].opts.map(o=>o[0]);
/* Domande a scelta singola: con un tocco si passa alla successiva (un tocco in meno per domanda). Solo con dito o mouse: da tastiera
   si resta sulla domanda e si usa «Avanti». Mai sull'ultima, e mai se manca ancora qualcosa (es. quanti giorni). */
let autoT=0;
function autoNext(q,ev){
  clearTimeout(autoT);
  if(q.multi||!ev||!(ev.detail>0))return;   /* detail 0 = tastiera */
  const step=state.step,v=visible();
  if(v.indexOf(step)===v.length-1||stepError(step))return;
  autoT=setTimeout(()=>{if(state.step===step&&!stepError(step)&&histState()&&histState().r==="crea")goNext();},reduceMotion()?250:420);
}
function onOption(q,value,btn,ev){
  /* il quiz è iniziato: la mappa si prepara in sottofondo, quando il browser è libero (non rallenta il quiz) */
  if(!window.L)(window.requestIdleCallback||(f=>setTimeout(f,1200)))(()=>loadLeaflet(),{timeout:4000});
  track("quiz_start",{lang:getLang()});   /* una sola volta per pagina */
  if(q.multi){
    const list=state.answers[q.key];
    const next=list.includes(value)?list.filter(v=>v!==value):list.concat(value);
    /* le atmosfere seguono l'ordine del quiz; gli interessi restano nell'ordine di scelta, come nelle versioni precedenti */
    state.answers[q.key]=q.key==="mood"?ORDER("mood").filter(v=>next.includes(v)):next;
  }else{
    state.answers[q.key]=value;
    if(q.key==="duration"&&value!=="multi")state.answers.days=null;
    if(q.key==="company"&&value!=="family")state.answers.kids=null;
  }
  if(btn&&!reduceMotion()){btn.classList.remove("tap");void btn.offsetWidth;btn.classList.add("tap");}
  syncOptions();$("#quizError").textContent="";
  quizPhoto();
  if(q.multi&&!reduceMotion()){const pill=$("#qzSel");if(pill){pill.classList.remove("bump");void pill.offsetWidth;pill.classList.add("bump");}}
  autoNext(q,ev);
  if(q.key==="company")renderBar();   /* «In famiglia» aggiunge il passaggio sui bambini: 7 invece di 6 */
}
function syncOptions(){
  $$(".option[data-key]").forEach(b=>{
    const v=state.answers[b.dataset.key];
    const on=Array.isArray(v)?v.includes(b.dataset.value):v===b.dataset.value;
    b.setAttribute("aria-pressed",String(on));
  });
  const dq=$("#daysQ");if(dq)dq.hidden=state.answers.duration!=="multi";
  syncDur();
  if(stepEls.length){syncSelPill();renderRecap();syncReady();}
  for(const k of ["interests","mood"]){
    const n=state.answers[k].length,c=$("#selCount-"+k);
    if(c)c.textContent=n?t("quiz.selCount."+k,{n}):t("quiz.selNone."+k);
  }
}
/* Avanti e «Crea il mio itinerario»: tenui finché manca la risposta (restano premibili e spiegano cosa manca),
   pieni appena la domanda è completa */
function syncReady(){
  const ready=!stepError(state.step);
  for(const b of [$("#nextBtn"),$("#createBtn")]){
    if(!b)continue;const was=!b.classList.contains("wait");
    b.classList.toggle("wait",!ready);
    if(ready&&!was&&!reduceMotion()){b.classList.remove("wake");void b.offsetWidth;b.classList.add("wake");}
  }
}
function stepError(i){
  for(const k of STEPS[i].keys){
    const q=Q[k],v=state.answers[k];
    if(!(q.multi?v.length>0:!!v))return qText(q,"err");
    if(q.followUp&&v===q.followUp.when&&!state.answers[q.followUp.key])return qText(q.followUp,"err");
  }
  return "";
}
function setStep(n,focus){
  const prev=state.step;
  state.step=Math.max(0,Math.min(STEPS.length-1,n));
  const dir=state.step<prev?"back":"fwd";
  stepEls.forEach((s,i)=>{
    const on=i===state.step;
    if(on&&s.hidden){s.hidden=false;s.classList.remove("enter","enter-back");void s.offsetWidth;if(!reduceMotion())s.classList.add(dir==="back"?"enter-back":"enter");}
    else if(!on)s.hidden=true;
  });
  $("#prevBtn").disabled=visible()[0]===state.step;
  $("#qName").textContent=stepText(STEPS[state.step],"name");
  const qn=$("#qzName");if(qn)qn.textContent=stepText(STEPS[state.step],"name");
  renderBar();
  syncSelPill();
  syncDurPill();
  $("#quizError").textContent="";
  quizPhoto();
  stepEls[state.step].querySelectorAll(".option").forEach(b=>b.classList.remove("wake"));
  {const nb=$("#nextBtn"),cb=$("#createBtn");const ready=!stepError(state.step);if(nb)nb.classList.toggle("wait",!ready);if(cb)cb.classList.toggle("wait",!ready);}
  if(focus){
    /* ogni domanda riparte dall'inizio del pannello, con il titolo come punto di partenza per la lettura */
    const sc=$("#qzScroll");if(sc)sc.scrollTop=0;
    $("legend",stepEls[state.step]).focus({preventScroll:true});
  }
}
function goNext(){
  const err=stepError(state.step);
  if(err){$("#quizError").textContent=err;return;}
  const v=visible();let idx=v.indexOf(state.step)+1;
  /* durata già scelta nella Home: non si chiede di nuovo (resta modificabile con «Cambia») */
  while(idx<v.length-1&&state.quickDuration&&STEPS[v[idx]].id==="time"&&!stepError(v[idx]))idx++;
  const next=v[idx];
  const st=histState();
  pushState("crea",{qs:next,q0:st&&st.r==="crea"?st.q0:0});   /* ogni domanda è un passo della cronologia: il tasto Indietro torna alla precedente */
  setStep(next,true);
  track("quiz_step",{step:STEPS[next].id});
}
function goBack(){
  const v=visible(),i=v.indexOf(state.step);
  if(i<=0){closeQuiz();return;}
  const st=histState();
  if(st&&st.r==="crea"&&st.d>st.q0)history.back();   /* la domanda precedente è nella cronologia */
  else{pushState("crea",{qs:v[i-1],q0:st?st.q0:0},true);setStep(v[i-1],true);}
}
function submitQuiz(){
  for(const i of visible()){
    const err=stepError(i);
    if(err){setStep(i,true);$("#quizError").textContent=err;return;}
  }
  trackComplete(state.answers);
  generateItinerary();
}
/* Risposte del quiz: solo valori fissi delle opzioni (niente bambini: non serve alle decisioni di prodotto). */
function trackComplete(a){
  track("quiz_complete",{company:a.company,familiarity:a.familiarity,duration:a.duration,days:a.duration==="multi"?Number(a.days)||0:0,
    interests:a.interests,mood:moodsOf(a),pace:a.pace,walking:a.walking,budget:a.budget,lang:getLang()});
}
/* Cambio lingua: aggiorna i testi del quiz senza toccare risposte, passo corrente o selezioni. */
function relabelQuiz(){
  STEPS.forEach((s,si)=>{
    const fs=stepEls[si];
    $("legend",fs).textContent=stepText(s,"title");
    $(".sub",fs).textContent=stepText(s,"sub");
    s.keys.forEach(k=>{
      const q=Q[k];
      $("#q-"+k+"-label").textContent=qText(q,"title");
      [q].concat(q.followUp?[q.followUp]:[]).forEach(g=>g.opts.forEach(o=>{
        const b=$(`.option[data-key="${g.key}"][data-value="${o[0]}"]`,fs);if(!b)return;
        const tx=optText(g,o);$("strong",b).textContent=tx.title;const sm=$("small",b);if(sm)sm.textContent=tx.desc;
      }));
      if(q.followUp)$(q.followUp.key==="days"?"#daysLabel":"#q-"+q.followUp.key+"-label").textContent=qText(q.followUp,"title");
    });
  });
  $$(".q-multi-t").forEach(x=>{x.textContent=t("quiz.multiHint");});
  const shown=!!$("#quizError").textContent;
  setStep(state.step,false);syncOptions();
  if(shown){const err=stepError(state.step);$("#quizError").textContent=err;}
}
/* Risposte ricevute da un viaggio salvato o da un link: copia indipendente, con le atmosfere sempre in elenco. */
function loadAnswers(a){state.answers={...a,interests:[...a.interests],mood:moodsOf(a).slice()};state.quickDuration=false;syncOptions();}

/* ==========================================================================
   IMMAGINI: solo file locali WebP (img/), generati da tools/photos/build.py con licenza verificata.
   Nessuna richiesta a servizi esterni. Senza foto resta il segnaposto (gradiente + icona).
   ========================================================================== */
const srcsetOf=ph=>ph.w.map(w=>ph.base+"-"+w+".webp "+w+"w").join(", ");
const LICENSE_SHORT=l=>/^public domain$/i.test(l||"")?t("photo.pd"):(l||"");
const AUTHOR=a=>a==="Autore non indicato"?t("photo.noAuthor"):a;
/* Testo dell'attribuzione: autore, licenza, fonte (obbligatoria per CC BY e CC BY-SA). */
function creditText(ph){return t("photo.credit",{author:AUTHOR(ph.author),license:LICENSE_SHORT(ph.license)});}
function creditNode(ph,cls){
  return el("p",{class:cls},
    el("a",{href:ph.source,target:"_blank",rel:"noopener noreferrer","aria-label":t("photo.creditAria",{author:AUTHOR(ph.author),license:LICENSE_SHORT(ph.license)}),text:creditText(ph)}));
}
/* Inserisce la foto nel contenitore. width = larghezza CSS da coprire (object-fit:cover), per scegliere il file giusto.
   Oltre 2× di densità la differenza non si vede su una foto: sugli schermi 3× si scarica il file per 2× (meno dati su smartphone). */
const sizesFor=width=>{const dpr=window.devicePixelRatio||1;return Math.ceil(width*Math.min(dpr,2)/dpr)+"px";};
function photoImg(ph,alt,width,{eager,now}={}){
  /* ordine degli attributi: caricamento e dimensione PRIMA dell'elenco dei file e della sorgente, altrimenti il browser
     sceglie subito il file per tutta la larghezza dello schermo (download doppio, file da 1280 px su ogni card) */
  const img=el("img",{alt:alt||"",width:ph.w[ph.w.length-1],height:Math.round(ph.w[ph.w.length-1]/ph.ratio),decoding:"async",
    loading:eager||now?"eager":"lazy",sizes:sizesFor(width),srcset:srcsetOf(ph),src:ph.base+"-"+ph.w[0]+".webp"});
  if(eager)img.setAttribute("fetchpriority","high");
  const show=()=>requestAnimationFrame(()=>img.classList.add("in"));
  img.addEventListener("load",show);
  /* errore: con rete instabile si riprova una volta (subito dopo, o quando torna la connessione); poi resta il segnaposto */
  let retried=false;
  img.addEventListener("error",()=>{
    if(retried){img.remove();return;}
    retried=true;
    const again=()=>{const s=img.srcset;img.removeAttribute("srcset");img.srcset=s;};
    if(navigator.onLine)setTimeout(again,1500);else window.addEventListener("online",again,{once:true});
  });
  if(img.complete&&img.naturalWidth)show();
  return img;
}
/* Riquadro alto (copertine e schede sul telefono): se c'è, si usa il ritaglio verticale. Una foto orizzontale verrebbe ingrandita
   quasi tre volte e apparirebbe sfocata. Se il ritaglio non arriva (es. senza rete), si torna alla foto normale. */
function fitPhoto(ph,alt,w,h,opts){
  if(!ph.p||!(h>w*1.2)||h<300)return null;
  const img=photoImg({...ph,...ph.p},alt,Math.ceil(Math.max(w,h*ph.p.ratio)),opts);
  img.addEventListener("error",e=>{e.stopImmediatePropagation();img.replaceWith(photoImg(ph,alt,Math.max(w,h*ph.ratio),opts));},{capture:true,once:true});
  return img;
}
function placePhoto(container,ph,alt,width){
  container.style.backgroundColor=ph.color;            /* segnaposto: colore medio della foto mentre si carica */
  /* Larghezza da coprire misurata sul riquadro reale (object-fit:cover: conta anche l'altezza × proporzioni della foto):
     una card piccola non scarica più il file da 1280 px. Riquadro non ancora misurabile (nascosto): vale la stima passata. */
  const r=container.getBoundingClientRect();
  if(r.width>0&&r.height>0)width=Math.ceil(Math.max(r.width,r.height*(ph.ratio||1.5)));
  /* già vicino allo schermo (di solito arriva da lazyLoad): caricamento subito, senza un secondo rinvio del browser
     (con loading="lazy" dentro le file scorrevoli orizzontali Safari può non avviare mai il caricamento) */
  const near=r.width>0&&r.bottom>-innerHeight&&r.top<innerHeight*2&&r.right>-innerWidth&&r.left<innerWidth*2;
  container.append((r.width>0&&fitPhoto(ph,alt,r.width,r.height,{now:near}))||photoImg(ph,alt,width,{now:near}));
  container.classList.add("has-photo");
}
function afterLoad(fn){if(document.readyState==="complete")fn();else window.addEventListener("load",()=>fn(),{once:true});}
function lazyLoad(node,fn){
  if(!("IntersectionObserver"in window)){fn();return;}
  const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();fn();}},{rootMargin:"300px"});
  io.observe(node);
}

/* ==========================================================================
   RISULTATI
   ========================================================================== */
const CAT_ICON={history:"column",art:"frame",hidden:"compass",romantic:"heart",nature:"leaf",food:"utensils",religious:"dome",local:"pin",night:"moon",family:"smile",iconic:"star",peaceful:"leaf",lively:"sun"};
const interestLabel=i=>answerLabel("interests",i);
const dirUrl=p=>"https://www.google.com/maps/dir/?api=1&destination="+p.lat+","+p.lng+"&hl="+getLang();
const osmUrl=p=>"https://www.openstreetmap.org/?mlat="+p.lat+"&mlon="+p.lng+"#map=17/"+p.lat+"/"+p.lng;
const wikiUrl=p=>"https://it.wikipedia.org/wiki/"+encodeURIComponent(p.wiki);
const fmtKm=k=>k<0.1?t("res.legLess"):t("res.legKm",{km:num1(k)});

/* Schermata di generazione: il sole sorge nell'arco mentre il motore compone le giornate.
   L'itinerario è calcolato davvero dal motore con le risposte date (buildItinerary). Nessuna attesa artificiale:
   la schermata resta solo finché la foto di copertina dell'itinerario non è pronta (al massimo 1,2 s),
   così l'itinerario non si apre su un riquadro vuoto; con la foto già in memoria si passa subito. */
let genBusy=false;
function generateItinerary(){
  if(genBusy)return;
  genBusy=true;
  const gs=$("#genScreen"),t0=performance.now();
  gs.hidden=false;gs.classList.remove("out");
  requestAnimationFrame(()=>setTimeout(()=>{
    let plan=null;
    try{plan=buildItinerary(engineAnswers(state.answers));}catch(e){plan=null;}
    if(!plan||!plan.days.length){genBusy=false;gs.hidden=true;toast(t("toast.linkEmpty"));return;}
    showPlan(plan,{savedId:null,source:"quiz"});
    const img=$("#resCoverMedia img");
    const ready=Promise.race([img&&img.decode?img.decode().catch(()=>{}):Promise.resolve(),new Promise(r=>setTimeout(r,1200))]);
    ready.then(()=>leaveQuizTo("itinerario",()=>{
      $(".gen-text",gs).textContent=t("gen.done");
      gs.classList.add("out");
      setTimeout(()=>{gs.hidden=true;gs.classList.remove("out");$(".gen-text",gs).textContent=t("gen.text");genBusy=false;},reduceMotion()?0:260);
    }));
  },40));
}
/* ==========================================================================
   ITINERARIO DINAMICO (VIVI Roma 2.0, fase 1): modifiche dopo la generazione.
   Logica in editor.js, interfaccia in edit-ui.js: si scaricano solo quando l'utente apre la modifica.
   ========================================================================== */
let editMod=null,editP=null;
function loadEdit(){
  if(!editP)editP=import("./edit-ui.js").then(m=>{m.init(editCtx());editMod=m;return m;},()=>{editP=null;return null;});
  return editP;
}
function toggleEdit(di){
  loadEdit().then(m=>{
    if(!m){toast(t("edit.loadErr"));return;}
    m.toggle(di);
  });
}
/* Applica un itinerario modificato: ricostruisce dal catalogo, conserva tappe visitate e tappa corrente, salva da solo. */
function applyEdit(days,extra,{status="status.edited"}={}){
  const old=state.plan,vis=new Set(),curIds=old.days.map((d,di)=>(d.stops[state.cur?state.cur[di]:0]||{}).id);
  old.days.forEach((d,di)=>d.stops.forEach((x,i)=>{if(isVisited(di,i))vis.add(x.id);}));
  if(!state.orig)state.orig=old.days.map(d=>d.stops.map(x=>x.id));
  const plan=restorePlan(state.answers,days,extra);
  if(!plan.days.length)return false;
  plan.start=old.start||null;
  state.plan=plan;
  state.visited=plan.days.map(d=>d.stops.map(x=>vis.has(x.id)));
  state.cur=plan.days.map((d,di)=>{const k=d.stops.findIndex(x=>x.id===curIds[di]);return k>=0?k:0;});
  if(state.active>=plan.days.length)state.active=plan.days.length-1;
  /* salvataggio automatico: aggiorna il viaggio salvato, oppure lo salva la prima volta */
  const st=getStore();let r;
  if(state.savedId&&st.get(state.savedId))r=st.update(state.savedId,{days,extra,orig:state.orig});
  else{r=st.save(tripFromPlan(state.answers,plan,undefined,{orig:state.orig}));if(r.ok){state.savedId=r.trip.id;setLast(r.trip.id);if(!r.existing)track("trip_save");}}
  if(r.ok){
    setTripStatus([[status]]);
    if(offMod)offMod.then(m=>m&&m.refresh());   /* tappe cambiate: il download va ricontrollato */
  }else setTripStatus([["err."+(["quota","full"].includes(r.error)?r.error:"unavailable"),{max:MAX_TRIPS}]]);
  leaveLink();
  rerenderResults();
  saveSession();renderTrips();
  return r.ok;
}
function editCtx(){
  return {state,$,$$,el,icon,toast,confirmDialog,fmtKm,track,interestLabel,dayTitle,reduceMotion,
    PHOTOS,placePhoto,lazyLoad,isVisited,applyEdit,rerender:rerenderResults,
    here:()=>{try{if(state.meDot){const ll=state.meDot.getLatLng();return {lat:ll.lat,lng:ll.lng};}}catch(e){}return null;}};
}
/* Mostra un itinerario: appena creato, riaperto da «I miei viaggi», ricevuto da un link o ripreso dopo una ricarica.
   Prepara la schermata «itinerario» senza aprirla: la apre chi chiama (openItinerary / il quiz). */
function showPlan(plan,{savedId=null,status=null,source="quiz",cur=null,visited=null,orig=null}={}){
  if(!("extra" in plan))applyExtra(plan,null);
  state.orig=orig;state.editing=false;
  /* viaggio salvato: si riprende anche l'avanzamento della visita (tappa corrente e tappe visitate) */
  if(savedId&&!cur){const pr=readProgress(savedId);if(pr){cur=pr.cur;visited=pr.visited;}}
  state.plan=plan;state.active=0;state.savedId=savedId;state.source=source;state.cur=cur;state.visited=visited;state.mapAll=false;
  TM.all=false;
  closeSheetUI();
  if(["quiz","saved","link"].includes(source))track("result_view",{source,days:plan.days.length,stops:plan.days.reduce((n,d)=>n+d.stops.length,0)});
  renderResults();
  const r=$("#results");r.classList.add("visible");
  state.selected=null;
  scrollMem.itinerario=0;
  showDay(0);mountMap();
  setTripStatus(status);syncSaveBtn();
  saveSession();renderResume();
}
/* Elenco leggibile: "a, b e c" / "a, b and c"; oltre max voci: "a, b, c e molto altro". */
function listText(items,max){
  const l=items.slice(0,max||items.length),more=max&&items.length>max;
  if(more)return l.join(", ")+t("list.more");
  return l.length<2?(l[0]||""):l.slice(0,-1).join(", ")+t("list.and")+l[l.length-1];
}
const lowerFirst=s=>s?s.charAt(0).toLowerCase()+s.slice(1):s;
/* «3 giorni tra storia, sapori romani e romanticismo»: dalle risposte, senza nulla di inventato (copertina e «I miei viaggi»). */
function coverTheme(a){
  if(a.interests.length===1)return durationLabel(a)+" "+t("theme1."+a.interests[0]);
  return t("res.cover.theme",{dur:durationLabel(a),themes:listText(a.interests.map(i=>t("theme."+i)),3)});
}
/* Copertina: foto della tappa più pertinente dell'itinerario (solo foto locali con licenza verificata). */
function coverPlace(plan){
  const all=plan.days.flatMap(d=>d.stops).filter(p=>PHOTOS[p.id]&&PHOTOS[p.id].ratio>=1.2);
  const rank=p=>(p.cats.includes("iconic")?2:0)+(p.must?1:0)+p.matches.length;   /* un luogo simbolo e pertinente, per una copertina riconoscibile */
  return all.sort((x,y)=>(rank(y)-rank(x))||(y.score-x.score))[0]||null;
}
function renderCover(plan,a){
  const media=$("#resCoverMedia"),credit=$("#resCoverCredit");
  const p=coverPlace(plan);
  if(media.dataset.place!==(p?p.id:"")){
    media.replaceChildren();media.dataset.place=p?p.id:"";
    if(p){const ph=PHOTOS[p.id];media.style.backgroundColor=ph.color;const box=media.getBoundingClientRect(),bw=box.width||window.innerWidth,bh=box.height||(isNarrow()?window.innerHeight*.9:520),w=Math.max(bw,bh*ph.ratio);   /* schermata ancora nascosta dietro il quiz: altezza stimata, non 400 px */
    media.append(fitPhoto(ph,"",bw,bh,{eager:true})||photoImg(ph,"",Math.min(w,1280),{eager:true}));}
  }
  if(p){
    const ph=PHOTOS[p.id];
    credit.replaceChildren(el("a",{href:ph.source,target:"_blank",rel:"noopener noreferrer",lang:null,text:p.name+" · "+creditText(ph)+(/commons\.wikimedia/.test(ph.source)?t("photo.commons"):"")}));
    credit.hidden=false;
  }else credit.hidden=true;
  /* computer: accanto alla copertina altre due tappe del viaggio (preferibilmente di altre giornate) */
  const mos=$("#resMosaic");
  const key=plan.days.map(d=>d.stops.map(x=>x.id).join(",")).join("|");
  if(mos.dataset.key!==key){
    mos.dataset.key=key;mos.replaceChildren();
    const used=new Set(p?[p.id]:[]),pick=[];
    const pool=plan.days.map(d=>d.stops.filter(x=>PHOTOS[x.id]));
    for(let round=0;round<4&&pick.length<2;round++)for(const d of pool){if(pick.length>=2)break;const x=d.find(s=>!used.has(s.id));if(x){used.add(x.id);pick.push(x);}}
    pick.forEach((x,k)=>{const f=el("figure",{class:"thm-tile t"+k},el("figcaption",{lang:"it",text:x.name}));
      lazyLoad(f,()=>{f.style.backgroundColor=PHOTOS[x.id].color;f.prepend(photoImg(PHOTOS[x.id],"",520));});mos.append(f);});
    mos.classList.toggle("is-one",pick.length===1);$("#tripHero").classList.toggle("no-mosaic",!pick.length);
  }
}
/* Titolo della copertina nello stile dello slogan: «Roma *per due*», «La tua Roma, *a modo tuo*».
   Il testo resta quello della traduzione (textContent invariato), cambia solo l'evidenza grafica. */
const SWASH='<svg class="swash" viewBox="0 0 240 26" aria-hidden="true" focusable="false"><path pathLength="1" d="M5 19C58 9 150 4 235 12"/></svg>';
function setTitle(h,txt,{swash=false}={}){
  const k=txt.lastIndexOf(", "),sp=txt.indexOf(" ");
  const cut=k>0?k+1:sp;
  if(cut<1){h.textContent=txt;return;}
  const em=el("em",{text:txt.slice(cut).trim()});
  if(swash)em.insertAdjacentHTML("beforeend",SWASH);
  h.replaceChildren(el("span",{text:txt.slice(0,cut)})," ",em);
}
const dayTitle=day=>{const areas=day.areas.map(areaText);return areas.length>2?areas.slice(0,2).join(", ")+t("res.areasMore"):listText(areas);};
function renderResults(){
  const a=state.answers,plan=state.plan;
  const all=plan.days.flatMap(d=>d.stops);
  /* Titolo e testi: solo dalle risposte del quiz e dai dati dell'itinerario. */
  setTitle($("#resultTitle"),t("res.cover.title."+a.company),{swash:true});
  $("#resMeta").textContent=durationLabel(a)+" · "+t("res.stops",{n:all.length});
  $("#resultTheme").textContent=coverTheme(a);
  const span=a.duration==="half"?t("res.span.half"):plan.days.length===1?t("res.span.one"):t("res.span.days",{n:plan.days.length});
  const who=t("res.who."+a.company)+(a.company==="family"&&a.kids==="yes"?t("res.who.kids"):"")+" "+t("res.fam."+a.familiarity);
  const moods=listText(moodLabels(a).map(lowerFirst));
  $("#resultSubtitle").textContent=t("res.cover.intro",{stops:all.length,span,who,moods});
  const pills=$("#pills");pills.replaceChildren();
  a.interests.forEach(i=>pills.append(el("span",{class:"pill"},icon(CAT_ICON[i]||"star"),interestLabel(i))));
  moodLabels(a).forEach(x=>pills.append(el("span",{class:"pill pill-mood",text:x})));
  /* caratteristiche del viaggio: solo le risposte del quiz */
  const feat=(ic,x)=>el("li",null,icon(ic),el("span",{text:x}));
  $("#resFeats").replaceChildren(feat("clock",paceLabel(a.pace)),feat("walk",answerLabel("walking",a.walking)),feat("coin",answerLabel("budget",a.budget)));
  renderCover(plan,a);
  renderWhen();renderBookings();
  renderOfflineCard();
  const free=all.filter(s=>s.fee==="free").length;
  const walk=plan.days.reduce((s,d)=>s+d.walkKm,0);
  /* il viaggio in breve, sulla copertina: durata, tappe, distanze in linea d'aria, ingressi liberi (dati del motore) */
  const fact=(ic,x)=>el("li",null,icon(ic),el("span",{text:x}));
  $("#tripFacts").replaceChildren(fact("calendar",durationLabel(a)),fact("pin",t("res.stops",{n:all.length})),
    all.length>1?fact("walk",t("res.fact.km",{km:num1(walk)})):null,free?fact("ticket",t("res.fact.free",{n:free})):null);
  const notes=$("#notes");notes.replaceChildren();
  const nl=plan.notes.map(n=>t("note."+n.k,n)).concat([t("res.noteData",{km:num1(walk)})]);
  nl.forEach(x=>notes.append(el("li",{text:x})));
  $("#notesCount").textContent=String(nl.length);
  /* selettore delle giornate: nell'elenco (schede con la foto della prima tappa) e sulla mappa a schermo intero (pulsanti) */
  const tabs=$("#dayTabs");tabs.replaceChildren();
  $("#dayBar").hidden=plan.days.length<2;
  const md=$("#mapDays");md.replaceChildren();md.hidden=plan.days.length<2;
  plan.days.forEach((d,i)=>{
    const th=el("span",{class:"tab-thumb","aria-hidden":"true"});
    const ph=PHOTOS[(d.stops.find(x=>PHOTOS[x.id])||{}).id];if(ph)lazyLoad(th,()=>placePhoto(th,ph,"",56));
    tabs.append(el("button",{type:"button",class:"day-tab",role:"tab",id:"tab-"+i,"aria-controls":"day-"+i,"aria-selected":"false",tabindex:"-1",
      onclick:()=>showDay(i,{scroll:true}),
      onkeydown:e=>{
        const n=plan.days.length;let k=null;
        if(e.key==="ArrowRight")k=(i+1)%n;else if(e.key==="ArrowLeft")k=(i-1+n)%n;else if(e.key==="Home")k=0;else if(e.key==="End")k=n-1;
        if(k!==null){e.preventDefault();showDay(k);$("#tab-"+k).focus();}
      }},th,el("span",{class:"tab-txt"},el("span",{class:"tab-day",text:t("res.day",{n:i+1})+(plan.start?" · "+shortDate(dateOf(plan.start,i)):"")}),el("span",{class:"tab-area",text:areaText(d.areas[0]||"")}))));
    md.append(el("button",{type:"button",class:"md-btn","data-day":String(i),"aria-pressed":"false",onclick:()=>{const was=state.mapAll,same=state.active===i;state.mapAll=false;showDay(i);if(was||same)updateMap({animate:true});}},
      el("i",{class:"md-dot","aria-hidden":"true",style:"--dc:"+DAY_COLORS[i%DAY_COLORS.length]}),t("res.day",{n:i+1})));
  });
  if(plan.days.length>1)md.append(el("button",{type:"button",class:"md-btn md-all","data-day":"all","aria-pressed":"false",onclick:()=>setMapAll(true)},icon("route"),t("map.all")));
  if(!state.cur||state.cur.length!==plan.days.length)state.cur=plan.days.map(()=>0);
  state.cur=state.cur.map((c,i)=>Math.min(Math.max(0,c|0),plan.days[i].stops.length-1));
  /* tappe visitate: segnate dall'utente (o lasciate passando alla tappa successiva) */
  if(!Array.isArray(state.visited)||state.visited.length!==plan.days.length||state.visited.some((v,i)=>!Array.isArray(v)||v.length!==plan.days[i].stops.length))
    state.visited=plan.days.map(d=>d.stops.map(()=>false));
  state.visited=state.visited.map(v=>v.map(Boolean));
  const host=$("#days");host.replaceChildren();
  plan.days.forEach((d,i)=>host.append(renderDay(d,i,plan.days.length)));
  host.classList.toggle("is-editing",!!state.editing);
  watchTripCards();
  if(state.editing&&editMod)editMod.decorate();
}
/* ---------- Date del viaggio (facoltative): chiusure nei giorni scelti e riordino delle giornate ----------
   La data resta sul dispositivo, nel viaggio salvato e nel link condiviso. Regole in js/calendar.js. */
const dfmt=(d,o)=>d?new Date(d+"T00:00:00Z").toLocaleDateString(locale(),{timeZone:"UTC",...o}):"";
const longDate=d=>dfmt(d,{weekday:"long",day:"numeric",month:"long"});
const shortDate=d=>dfmt(d,{weekday:"short",day:"numeric",month:"short"});
const shutOn=(p,di)=>state.plan&&state.plan.start?closedOn(p.id,dateOf(state.plan.start,di)):null;
/* giornata di oggi secondo la data di partenza; -1 fuori dal viaggio o senza data */
const todayIndex=plan=>plan&&plan.start?plan.days.findIndex((_,i)=>dateOf(plan.start,i)===localDate()):-1;
/* «Tra 6 giorni», «Domani», «In corso»: per la raccolta dei viaggi e la scheda della data */
function countdown(plan){
  if(!plan.start)return "";
  if(todayIndex(plan)>=0)return t("when.now",{n:todayIndex(plan)+1,total:plan.days.length});
  const n=Math.round((Date.parse(plan.start)-Date.parse(localDate()))/864e5);
  return n<0?t("when.past"):n===1?t("when.tomorrow"):t("when.in",{n});
}
/* Aggiunge il viaggio al calendario: un evento per giornata, con le tappe in ordine (js/ics.js) */
function toCalendar(){
  const plan=state.plan;if(!plan||!plan.start)return;
  import("./ics.js").then(({tripIcs})=>{
    const url=shareUrl(location.href,state.answers,plan),total=plan.days.length;
    const ev=plan.days.map((d,i)=>({date:dateOf(plan.start,i),next:dateOf(plan.start,i+1),url,
      title:"VIVI Roma · "+(total>1?t("res.day",{n:i+1})+": ":"")+dayTitle(d),
      text:(tm=>d.stops.map((s,k)=>t("time.about",{time:hhmm(tm.stops[k].at)})+" · "+s.name+(shutOn(s,i)==="full"?" ("+t("when.shutTag")+")":"")).join("\n")+"\n\n"+t("time.note")+"\n"+t("share.check"))(timesOf(d,i))}));
    const a=el("a",{href:URL.createObjectURL(new Blob([tripIcs(ev,{id:state.savedId||"v"+plan.start})],{type:"text/calendar;charset=utf-8"})),download:"VIVI-Roma-"+plan.start+".ics"});
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    toast(t("when.calDone"));
  }).catch(()=>toast(t("edit.loadErr")));
}
const planIds=()=>state.plan.days.map(d=>d.stops.map(s=>s.id));
/* Viaggio aperto da un link e poi modificato: l'indirizzo non riporta più al viaggio originale, così una ricarica conserva le modifiche. */
function leaveLink(){if(/[#&]itinerario=/.test(location.hash))history.replaceState(history.state,"","#itinerario");}
function setStart(v){
  const s=cleanStart(v);if(!state.plan||(state.plan.start||null)===s)return;
  state.plan.start=s;
  leaveLink();
  if(state.savedId)getStore().setStart(state.savedId,s);
  rerenderResults();saveSession();renderTrips();
}
function reorderDays(order){
  const x=state.plan.extra,ids=planIds();
  const extra=x?{...x,brk:order.map(k=>(x.brk&&x.brk[k])||[])}:null;
  if(applyEdit(order.map(k=>ids[k]),extra))toast(t("when.reordered"));
}
/* Sostituisce una tappa chiusa con la migliore alternativa aperta quel giorno (stesse regole della modifica: vicinanza, interessi, budget). */
function swapClosed(c){
  import("./editor.js").then(E=>{
    const m=E.makeModel(planIds(),state.plan.extra),r=E.alternatives(m,c.di,state.answers,{replace:c.i,limit:30});
    const alt=r.list.find(x=>closedOn(x.p.id,c.date)!=="full");
    if(!alt){toast(t("when.noAlt"));return;}
    const n=E.replaceStop(m,c.di,c.i,alt.p.id);
    if(!n.ok){toast(t("when.noAlt"));return;}
    if(applyEdit(n.model.days,E.extraOf(n.model)))toast(t("when.swapped",{old:PLACES.find(p=>p.id===c.id).name,name:alt.p.name}));
  }).catch(()=>toast(t("edit.loadErr")));
}
function renderWhen(){
  const box=$("#whenCard");if(!box||!state.plan)return;
  const start=state.plan.start||null,n=state.plan.days.length,ids=planIds(),focus=document.activeElement&&document.activeElement.id==="whenDate";
  const input=el("input",{type:"date",id:"whenDate",class:"wh-date",min:localDate(),"aria-describedby":"whenText",onchange:e=>{const v=e.target.value;if(!v||cleanStart(v))setStart(v);}});
  if(start)input.value=start;
  const all=start?conflicts(ids,start):[],full=all.filter(c=>c.kind==="full"),part=all.filter(c=>c.kind==="part"),better=start?betterOrder(ids,start):null;
  const name=c=>PLACES.find(p=>p.id===c.id).name;
  const row=c=>el("li",{class:"wh-row"},icon("closed"),
    el("span",{class:"wh-row-t"},el("strong",{lang:"it",text:name(c)}),el("small",{text:t(c.kind==="full"?"when.shut":"when.part",{date:longDate(c.date)})})),
    c.kind==="full"&&!better?el("button",{type:"button",class:"wh-swap",onclick:()=>swapClosed(c),"aria-label":t("when.swapAria",{name:name(c)})},t("when.swap")):null);
  box.classList.toggle("has-date",!!start);
  box.replaceChildren(...[
    el("div",{class:"wh-head"},el("span",{class:"wh-ico","aria-hidden":"true"},icon("calendar")),
      el("div",null,el("label",{class:"wh-t",for:"whenDate",text:t("when.title")}),
        el("p",{class:"wh-s",id:"whenText",text:!start?t("when.text"):(n>1?t("when.range",{from:longDate(start),to:longDate(dateOf(start,n-1))}):longDate(start))+" · "+countdown(state.plan)}))),
    el("div",{class:"wh-field"},input,start?el("button",{type:"button",class:"wh-clear",onclick:()=>setStart(null)},t("when.clear")):null),
    start&&!all.length?el("p",{class:"wh-ok"},icon("check"),el("span",{text:t("when.ok")})):null,
    all.length?el("ul",{class:"wh-list"},full.concat(part).map(row)):null,
    better?el("button",{type:"button",class:"btn btn-red wh-fix",onclick:()=>reorderDays(better.order)},t(better.after<100?"when.fix":"when.fixSome")):null,
    start?el("button",{type:"button",class:"btn btn-line wh-cal",onclick:toCalendar},icon("calendar"),el("span",{text:t("when.cal")})):null,
    start?el("p",{class:"wh-note",text:t("when.note")}):null].filter(Boolean));
  if(focus)$("#whenDate").focus({preventScroll:true});
}
/* Il percorso del giorno: schizzo con le tappe nella loro posizione reciproca e l'ordine di visita.
   Linee tratteggiate in linea d'aria, dichiarate come tali: non è un percorso a piedi. */
function routeSketch(day,di){
  const W=340,H=190,PAD=30;
  const lat0=day.stops.reduce((s,p)=>s+p.lat,0)/day.stops.length,k=Math.cos(lat0*Math.PI/180);
  const xs=day.stops.map(p=>p.lng*k),ys=day.stops.map(p=>-p.lat);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const sc=Math.min((W-2*PAD)/Math.max(maxX-minX,1e-6),(H-2*PAD)/Math.max(maxY-minY,1e-6));
  const ox=(W-(maxX-minX)*sc)/2,oy=(H-(maxY-minY)*sc)/2;
  const P=day.stops.map((p,i)=>day.stops.length===1?[W/2,H/2]:[ox+(xs[i]-minX)*sc,oy+(ys[i]-minY)*sc]);
  const NS="http://www.w3.org/2000/svg",mk=(n,at)=>{const e=document.createElementNS(NS,n);for(const k2 in at)e.setAttribute(k2,at[k2]);return e;};
  const svg=mk("svg",{viewBox:"0 0 "+W+" "+H,class:"rs-svg","aria-hidden":"true",focusable:"false"});
  if(P.length>1){
    const d=P.map((q,i)=>(i?"L":"M")+q[0].toFixed(1)+" "+q[1].toFixed(1)).join(" ");
    svg.append(mk("path",{d,class:"rs-line"}),mk("path",{d,class:"rs-draw",pathLength:"1"}));
  }
  /* il gruppo esterno posiziona, quello interno si anima (l'animazione CSS non deve sostituire la traslazione) */
  P.forEach((q,i)=>{const pos=mk("g",{transform:"translate("+q[0].toFixed(1)+" "+q[1].toFixed(1)+")"}),g=mk("g",{class:"rs-node",style:"--i:"+i});
    g.append(mk("circle",{r:"13"}));const tx=mk("text",{y:"4.5","text-anchor":"middle"});tx.textContent=String(i+1);g.append(tx);pos.append(g);svg.append(pos);});
  return el("button",{type:"button",class:"route-card",onclick:()=>openMapView()},
    el("span",{class:"rc-head"},el("span",{class:"rc-title",text:t("res.routeTitle")}),el("span",{class:"rc-open"},icon("route"),t("res.routeOpen"))),
    svg,
    el("span",{class:"rc-note",text:t("res.routeNote")}));
}
/* ---------- Da prenotare prima di partire ----------
   Tappe con prenotazione obbligatoria o consigliata (catalogo verificato). Un solo biglietto per i luoghi che lo condividono.
   Sito ufficiale sempre per primo; il link del partner compare solo se l'affiliazione è accesa, ed è dichiarato. */
function partnerLink(p){
  const u=partnerUrl(p.id,getLang());if(!u)return null;
  return el("a",{class:"bk-part",href:u,target:"_blank",rel:"sponsored noopener",onclick:()=>track("ext_click",{kind:"official",place:p.id})},
    el("span",{text:t("book.tours",{name:PARTNER.name})}),el("small",{text:t("book.aff")}));
}
function renderBookings(){
  const box=$("#bookCard");if(!box||!state.plan)return;
  const groups=[];
  state.plan.days.forEach((d,di)=>{const T=timesOf(d,di);d.stops.forEach((p,i)=>{
    if(p.booking!=="required"&&p.booking!=="recommended")return;
    const g=p.ticket&&groups.find(x=>x.p.ticket===p.ticket);
    if(g){g.also.push(p.name);return;}
    groups.push({p,di,at:T.stops[i].at,also:[]});
  });});
  groups.sort((a,b)=>(a.p.booking==="required"?0:1)-(b.p.booking==="required"?0:1));
  box.hidden=!groups.length;
  box.replaceChildren(...(groups.length?[
    el("div",{class:"wh-head"},el("span",{class:"wh-ico","aria-hidden":"true"},icon("ticket")),
      el("div",null,el("h2",{class:"wh-t",id:"bookTitle",text:t("book.title")}),el("p",{class:"wh-s",text:t("book.text")}))),
    el("ul",{class:"bk-list"},groups.map(({p,di,at,also})=>{
      const site=officialSite(p)||p.source,note=placeText(p.bookingNote);
      return el("li",{class:"bk-row"},
        el("div",{class:"bk-top"},el("strong",{lang:"it",text:p.name}),el("span",{class:"bk-tag bk-"+p.booking,text:t("fact.book."+p.booking)})),
        el("p",{class:"bk-when",text:(state.plan.start?longDate(dateOf(state.plan.start,di)):t("res.day",{n:di+1}))+" · "+t("time.about",{time:hhmm(at)})}),
        also.length?el("p",{class:"bk-note",text:t("book.also",{name:listText(also,3)})}):note?el("p",{class:"bk-note",text:note}):null,
        site?el("a",{class:"bk-link",href:site,target:"_blank",rel:"noopener noreferrer","aria-label":t("book.siteAria",{name:p.name}),onclick:()=>track("ext_click",{kind:"official",place:p.id})},t("book.site"),icon("ext")):null,
        partnerLink(p));
    }))]:[]));
}
/* ---------- Orari indicativi della giornata (js/timing.js) ---------- */
const hhmm=m=>Math.floor(m/60)%24+":"+String(m%60).padStart(2,"0");
const midOf=p=>{if(p.customMins)return p.customMins;const r=timeRange(p);return Math.round((r[0]+r[1])/2);};
const timeStops=day=>day.stops.map(p=>({id:p.id,mins:midOf(p),legKm:p.legKm,transit:p.transit,slot:p.slot}));
const timeOpts=(day,di,plan=state.plan)=>({begin:day.begin,breaks:day.breaks||[],date:plan.start?dateOf(plan.start,di):null});
const timesOf=(day,di,plan)=>dayTimes(timeStops(day),timeOpts(day,di,plan));
function withBegin(di,min,x=state.plan.extra){
  const n=state.plan.days.length,beg=Array.from({length:n},(_,i)=>x&&x.beg?x.beg[i]??null:null);beg[di]=min;
  return {brk:x?x.brk:state.plan.days.map(()=>[]),mins:x?x.mins:{},beg};
}
function setBegin(di,min){
  if(applyEdit(planIds(),withBegin(di,min),{status:"time.saved"})){const s=$("#begin-"+di);if(s)s.focus({preventScroll:true});}
}
const dayFix=(day,di)=>{const leg=state.plan.cfg.walk.leg;
  return fixDay(timeStops(day),timeOpts(day,di),(x,y)=>{const f=id=>day.stops.find(s=>s.id===id.id),d=km(f(x),f(y));return {legKm:d,transit:d>leg};});};
function fixTimes(di){
  const f=dayFix(state.plan.days[di],di);if(!f)return;
  const ids=planIds();ids[di]=f.ids;
  if(applyEdit(ids,withBegin(di,f.begin),{status:"time.saved"}))toast(t(f.moved?"time.fixedOrder":"time.fixed",{time:hhmm(f.begin)}));
}
/* Programma della giornata (fase 5): le tappe in ordine di visita, a colpo d'occhio, con la durata di visita del catalogo
   la distanza in linea d'aria e l'ora di arrivo stimata, dichiarata come indicativa. Tocco → tappa nell'elenco. */
function dayProgram(day,di){
  const items=[],T=timesOf(day,di),date=state.plan.start?dateOf(state.plan.start,di):null,fix=T.issues?dayFix(day,di):null;
  const pauseRow=(at,label)=>items.push(el("li",{class:"dp-leg dp-pause"},icon("coffee"),el("span",{text:label+(at!=null?" · "+hhmm(at):"")})));
  const userRow=k=>day.breaks.filter(b=>b.at===k).forEach(b=>pauseRow(null,t("brk."+b.kind)+" · "+t("brk.mins",{min:b.mins})));
  day.stops.forEach((p,i)=>{
    userRow(i);
    if(i>0&&p.legKm!=null)items.push(el("li",{class:"dp-leg"+(p.transit?" dp-far":""),"aria-hidden":"true"},icon(p.transit?"route":"walk"),
      el("span",{text:fmtKm(p.legKm)+" · "+t("time.leg",{min:Math.max(5,Math.round(legMins(p.legKm,p.transit)/5)*5)})+(p.transit?" · "+t("prog.transit"):"")})));
    const main=p.must||p.cats.includes("iconic"),tm=T.stops[i],shut=shutOn(p,di)==="full";
    const eve=(p.slot==="evening"||p.slot==="late")&&tm.at<960&&!tm.issue;
    items.push(el("li",{class:"dp-item"+(main?" dp-main":"")},
      el("button",{type:"button",class:"dp-btn",onclick:()=>jumpToStop(di,i)},
        el("span",{class:"dp-n","aria-hidden":"true",text:String(i+1)}),
        el("span",{class:"dp-t"},el("strong",{lang:"it",text:p.name}),
          el("small",{text:[areaText(p.area),p.time?t("prog.visit",{time:p.customMins?p.customMins+" min":p.time}):""].filter(Boolean).join(" · ")}),
          eve?el("small",{class:"dp-best",text:t("time.best",{time:placeText(p.when).toLowerCase()})}):null),
        el("span",{class:"dp-side"},el("span",{class:"dp-time"},el("span",{class:"sr-only",text:t("time.arrive")+" "}),hhmm(tm.at)),
          shut?el("span",{class:"dp-free dp-shut",text:t("when.shutTag")}):p.fee==="free"?el("span",{class:"dp-free",text:t("ex.freeTag")}):null)),
      tm.issue&&!shut?el("p",{class:"dp-warn"},icon("clock"),el("span",{text:t(tm.issue.k==="early"?"time.early":"time.late",{time:hhmm(tm.issue.at)})})):null));
    if(T.pause&&T.pause.i===i&&i<day.stops.length-1)pauseRow(null,t("time.pause"));
  });
  userRow(day.stops.length);
  const opts=[];for(let m=BEGIN_MIN;m<=BEGIN_MAX;m+=30)opts.push(el("option",{value:String(m),text:hhmm(m)}));
  const begin=el("select",{id:"begin-"+di,class:"dp-sel",onchange:e=>setBegin(di,+e.target.value)},opts);begin.value=String(T.begin);
  const sun=date?sunset(date):null;
  return el("nav",{class:"day-prog","aria-label":t("prog.aria",{n:di+1})},
    el("p",{class:"dp-k"},el("i",{class:"dp-dot","aria-hidden":"true"}),el("span",{text:t("prog.title")}),el("small",{text:t("res.stops",{n:day.stops.length})})),
    el("div",{class:"dp-when"},
      el("label",{class:"dp-begin",for:"begin-"+di},el("span",{text:t("time.begin")}),begin),
      el("p",{class:"dp-end"},el("span",{text:t("time.end",{time:hhmm(T.end)})}),sun?el("span",{text:t("time.sunset",{time:hhmm(sun)})}):null)),
    el("ol",{class:"dp-list"},items),
    fix?el("button",{type:"button",class:"btn btn-red dp-fix",onclick:()=>fixTimes(di)},t(fix.issues?"time.fixSome":"time.fix")):null,
    el("p",{class:"dp-note",text:t("time.note")}));
}
/* Pausa scelta dall'utente (pranzo, cena, riposo): durata indicativa decisa da lui, nessun locale suggerito. */
const BRK_ICON={lunch:"utensils",dinner:"moon",rest:"coffee"};
function userBreak(b,di,bi){
  return el("div",{class:"break break-user brk-"+b.kind,"data-di":String(di),"data-k":String(bi)},icon(BRK_ICON[b.kind]),
    el("div",null,el("strong",{text:t("brk."+b.kind)}),el("span",{class:"brk-mins",text:t("brk.mins",{min:b.mins})})));
}
function renderDay(day,di,total){
  const intro=day.stops.length>1?(()=>{const f=day.stops[0],l=day.stops[day.stops.length-1],via=day.areas.filter(x=>x!==f.area&&x!==l.area&&x!==f.name&&x!==l.name).map(areaText);
      return via.length?t("res.dayIntroVia",{first:f.name,last:l.name,areas:listText(via,3)}):t("res.dayIntro",{first:f.name,last:l.name});})():t("res.dayIntroOne",{first:day.stops[0].name});
  const head=el("header",{class:"day-head"},
    el("div",{class:"dh-text"},
      el("p",{class:"day-kicker",text:(total===1?t("res.single"):t("res.dayOf",{n:di+1,total}))+(state.plan.start?" · "+longDate(dateOf(state.plan.start,di)):"")}),
      /* titolo dalle prime zone della giornata, introduzione da prima e ultima tappa: solo dati dell'itinerario */
      el("h3",{text:dayTitle(day)}),
      el("p",{class:"areas",text:intro}),
      el("ul",{class:"day-facts"},
        el("li",null,icon("clock"),day.minMins===day.maxMins?t("res.visitsOne",{min:numHalf(day.minMins)}):t("res.visits",{min:numHalf(day.minMins),max:numHalf(day.maxMins)})),
        day.breakMins?el("li",null,icon("coffee"),t("res.pauses",{min:numHalf(day.breakMins)})):null,
        day.stops.length>1&&total>1?el("li",null,icon("route"),t("res.distance",{km:num1(day.walkKm)})):null),
      /* itinerario dinamico: modifica della giornata (il modulo si scarica solo al primo uso) */
      el("button",{type:"button",class:"day-edit"+(state.editing?" on":""),"aria-pressed":String(!!state.editing),onclick:()=>toggleEdit(di)},
        icon(state.editing?"check":"pen"),el("span",{text:t(state.editing?"edit.done":"edit.start")}))),
    day.stops.length>1?routeSketch(day,di):null);
  const list=el("ol",{class:"stops timeline","aria-label":t("res.indexAria")});
  /* pausa suggerita a metà giornata, solo se l'utente non ha scelto le sue pause */
  const pz=timesOf(day,di).pause,breakAfter=pz?pz.i+1:-1;
  const userBreaks=k=>day.breaks.map((b,bi)=>[b,bi]).filter(([b])=>b.at===k).map(([b,bi])=>userBreak(b,di,bi));
  const bt=state.answers.budget==="low"?t("res.break.low"):state.answers.budget==="high"?t("res.break.high"):"";
  if(day.breaks.some(b=>b.at===0))list.append(el("li",{class:"stop-item brk-item"},userBreaks(0)));
  day.stops.forEach((p,i)=>{
    const li=el("li",{class:"stop-item","data-n":String(i+1)});
    /* distanza in linea d'aria calcolata dalle coordinate: nessun tempo o percorso stradale inventato */
    if(i>0)li.append(el("p",{class:"leg"+(p.transit?" leg-transit":"")},
      el("span",null,icon(p.transit?"route":"walk"),el("span",{class:"leg-t"},t("res.leg",{dist:fmtKm(p.legKm)}),p.transit?el("strong",{text:t("res.transit")}):null))));
    li.append(el("span",{class:"tl-node","aria-hidden":"true",text:String(i+1)}),renderStop(p,di,i));
    if(i+1===breakAfter&&i<day.stops.length-1){
      li.append(el("div",{class:"break"},icon("coffee"),el("div",null,
        el("strong",{text:t("res.break.title")}),
        t("res.break.text",{name:p.name,food:foodTip(day,day.foodTip)})+bt+t("res.break.note"))));
    }
    li.append(...userBreaks(i+1));
    list.append(li);
  });
  return el("section",{class:"day",id:"day-"+di,role:"tabpanel","aria-labelledby":total>1?"tab-"+di:null,"aria-label":total===1?t("res.singleAria"):null,hidden:di!==state.active,
    style:"--dc:"+DAY_COLORS[di%DAY_COLORS.length]},head,dayProgram(day,di),list,dayEnd(di,total));
}
/* fine della giornata: la giornata successiva con la sua foto, oppure la fine del viaggio */
function dayEnd(di,total){
  const plan=state.plan;
  const prev=di>0?el("button",{type:"button",class:"day-prev",onclick:()=>showDay(di-1,{scroll:true})},t("res.dayPrev",{n:di})):null;
  if(di<total-1){
    const nd=plan.days[di+1],p=nd.stops.find(x=>PHOTOS[x.id])||nd.stops[0],ph=PHOTOS[p.id];
    const media=el("span",{class:"dn-media","aria-hidden":"true"});if(ph)lazyLoad(media,()=>placePhoto(media,ph,"",isDesk()?600:420));
    return el("div",{class:"day-nav"},
      el("button",{type:"button",class:"day-next",onclick:()=>showDay(di+1,{scroll:true})},media,
        el("span",{class:"dn-text"},el("small",{text:t("res.nextDayKicker")}),el("strong",{text:t("res.day",{n:di+2})}),el("em",{text:dayTitle(nd)+" · "+t("res.stops",{n:nd.stops.length})})),
        el("span",{class:"dn-go","aria-hidden":"true"},icon("route"))),
      prev);
  }
  return el("div",{class:"day-nav trip-end"},
    el("p",{class:"te-k",text:t("res.endKicker")}),
    el("p",{class:"te-t"},el("span",{text:t("res.endTitle")})),
    el("div",{class:"te-actions"},
      el("button",{type:"button",class:"btn btn-red",onclick:shareCurrent},t("res.share")),
      el("button",{type:"button",class:"btn btn-line",onclick:()=>{track("print");window.print();}},t("res.printShort"))),
    prev);
}
function budgetBox(p){
  const b=state.answers.budget;
  if(p.fee==="free")return null;
  if(b==="high")return el("div",{class:"box"},el("b",{text:t("budget.high.title")}),t("budget.high.text"));
  if(b==="low")return el("div",{class:"box"},el("b",{text:t("budget.low.title")}),t("budget.low.text"));
  return null;
}
/* Informazioni pratiche: costo, orari, giorni di chiusura, momento ideale, prenotazione e fonte della verifica.
   I dati non verificati sono dichiarati come tali: niente prezzi o orari inventati. */
const bookingLabel=b=>b==="required"||b==="recommended"?t("booking."+b):null;
const fmtDate=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d||"");if(!m)return "";
  return getLang()==="en"?new Date(Date.UTC(+m[1],+m[2]-1,+m[3])).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}):m[3]+"/"+m[2]+"/"+m[1];};
function practicalInfo(p){
  const box=el("div",{class:"practical"});
  const line=(label,text)=>{if(text)box.append(el("p",{class:"cost-note"},el("strong",{text:label+": "}),text));};
  line(t("info.cost"),placeText(p.cost));
  const hours=placeText(p.hours||p.hoursNote),closed=p.closed?" "+t("info.closed")+": "+placeText(p.closed)+".":"";
  line(t("info.hours"),hours?hours+closed:closed.trim());
  line(t("info.when"),placeText(p.when));
  line(t("info.booking"),placeText(p.bookingNote));
  if(p.source&&p.checked){
    box.append(el("p",{class:"cost-note verify-note"},t("info.verified",{date:fmtDate(p.checked)}),
      el("a",{href:p.source,target:"_blank",rel:"noopener noreferrer",text:t("info.source")}),
      t("info.verifiedEnd")));
  }else if(!p.public){
    box.append(el("p",{class:"cost-note verify-note",text:t("info.notVerified")}));
  }
  return box;
}
/* motivi della scelta: solo dalle risposte e dalle categorie del luogo */
function whyOf(p){
  const why=p.matches.map(interestLabel);
  if(state.answers.familiarity==="first"&&p.cats.includes("iconic"))why.push(t("why.must"));
  if(state.answers.budget==="low"&&p.fee==="free")why.push(t("why.budget"));
  if(state.answers.familiarity==="often"&&p.cats.includes("hidden"))why.push(t("why.hidden"));
  return why;
}
/* giorno della settimana di chiusura («lunedì»), solo se il luogo chiude per intero */
const weeklyClosed=p=>{const r=RULES[p.id];return r&&r.w&&!r.part?new Date(Date.UTC(2027,0,3+r.w[0])).toLocaleDateString(locale(),{weekday:"long",timeZone:"UTC"}):null;};
const closedToday=p=>closedOn(p.id,localDate())==="full";
function essentials(p,di=-1){
  const date=di>=0&&state.plan&&state.plan.start?dateOf(state.plan.start,di):null,shut=date?closedOn(p.id,date):null;
  const bk=bookingLabel(p.booking);
  return el("ul",{class:"essentials"},
    el("li",{class:"ess"+(p.customMins?" ess-custom":"")},icon("clock"),p.customMins?t("stop.visitCustom",{min:p.customMins}):t("stop.visit",{time:p.time})),
    el("li",{class:"ess fee-"+p.fee},icon("coin"),t("fee."+p.fee)),
    bk?el("li",{class:"ess ess-book"},icon("ticket"),bk):null,
    /* con la data del viaggio: solo se quel giorno è davvero chiuso; senza data: i giorni di chiusura */
    date?(shut?el("li",{class:"ess ess-closed"},icon("closed"),t(shut==="full"?"when.shut":"when.part",{date:longDate(date)})):null)
      :weeklyClosed(p)?el("li",{class:"ess"},icon("calendar"),t("info.closedOn",{date:weeklyClosed(p)})):null);
}
/* Approfondimento della tappa: nella scheda (dal basso o di lato) e, in stampa, sotto ogni tappa. */
function stopDetail(p){
  return [
    el("div",{class:"box box-gem"},el("b",{text:t("stop.chicca")}),placeText(p.chicca)),
    el("div",{class:"box"},el("b",{text:t("stop.consiglio")}),placeText(p.consiglio)),
    budgetBox(p),
    el("h3",{class:"sh-sub",text:t("sheet.practical")}),
    practicalInfo(p),
    el("div",{class:"links"},
      el("a",{href:osmUrl(p),target:"_blank",rel:"noopener noreferrer",onclick:()=>track("ext_click",{kind:"osm",place:p.id}),text:t("stop.osm")}),
      el("a",{href:wikiUrl(p),target:"_blank",rel:"noopener noreferrer",onclick:()=>track("ext_click",{kind:"wiki",place:p.id}),hreflang:"it",text:t("stop.wiki")})),
    reportLine(p)];
}
function renderStop(p,di,i){
  const n=i+1;
  const main=p.cats.find(c=>CAT_ICON[c])||"star";
  /* ritmo delle schede: la prima tappa del giorno grande, poi formati alternati (niente elenco di riquadri uguali) */
  const shape=i===0?"st-hero":i%2?"st-wide":"st-tall";
  /* gerarchia (fase 5): i classici da non perdere restano con la foto grande, le altre tappe in formato compatto */
  const minor=i>0&&!p.must&&!p.cats.includes("iconic");
  const photo=el("div",{class:"photo"},icon(CAT_ICON[main]),el("span",{class:"photo-n","aria-hidden":"true",text:String(n)}),el("span",{class:"cur-tag",text:t("cur.tag")}));
  const why=whyOf(p),gloss=placeGloss(p);
  /* i nomi dei luoghi restano in italiano; in inglese, sotto il nome, una breve spiegazione */
  const card=el("article",{class:"stop "+shape+(minor?" st-minor":""),id:"stop-"+di+"-"+n,tabindex:"-1","data-di":String(di),"data-i":String(i),"data-pid":p.id,"aria-label":t("stop.aria",{n,name:p.name+(gloss?" ("+gloss+")":"")})},
    photo,
    el("div",{class:"stop-body"},
      el("p",{class:"stop-top"},el("span",{class:"badge-n","aria-hidden":"true",text:String(n)}),el("span",{text:t("stop.top",{n,area:areaText(p.area)})}),el("span",{class:"st-time",text:t("time.about",{time:hhmm(timesOf(state.plan.days[di],di).stops[i].at)})})),
      /* tutta la scheda apre l'approfondimento: il nome è il pulsante, esteso a tutta la scheda */
      el("h4",null,el("button",{type:"button",class:"stop-open",lang:"it",onclick:()=>openStop(di,i)},p.name)),
      gloss?el("p",{class:"gloss",text:gloss}):null,
      essentials(p,di),
      el("p",{class:"stop-desc",text:placeText(p.desc)}),
      why.length?el("div",{class:"chips"},why.map(w=>el("span",{class:"chip",text:w}))):null,
      el("div",{class:"stop-actions"},
        el("a",{class:"btn btn-line btn-sm st-dir",href:dirUrl(p),target:"_blank",rel:"noopener noreferrer",onclick:()=>track("ext_click",{kind:"directions",place:p.id}),"aria-label":t("stop.directionsAria",{name:p.name})},icon("pin"),t("stop.directions")),
        listenBtn(p),
        el("span",{class:"stop-more","aria-hidden":"true"},t("stop.openCard"),el("span",{class:"arrow",text:"→"})))),
    el("div",{class:"stop-print"},stopDetail(p)));
  const ph=PHOTOS[p.id];
  if(ph){
    photo.append(creditNode(ph,"photo-credit"));
    lazyLoad(card,()=>{
      const box=photo.getBoundingClientRect(),bw=box.width||360,bh=(box.height||220)*1.16;   /* margine per la parallasse */
      placePhoto(photo,ph,p.name+", Roma",Math.max(bw*1.08,bh*ph.ratio));   /* larghezza necessaria per coprire il riquadro */
    });
  }
  /* computer: passando sulla scheda si evidenzia il numero sulla mappa */
  card.addEventListener("mouseenter",()=>hoverMarker(di,i,true));
  card.addEventListener("mouseleave",()=>hoverMarker(di,i,false));
  if(state.cur&&state.cur[di]===i)card.classList.add("is-current");
  if(isVisited(di,i))card.classList.add("is-visited");
  return card;
}
function hoverMarker(di,i,on){
  if(di!==state.active||!state.mapLayers||!state.mapLayers[di])return;
  const m=state.mapLayers[di].markers[i],e=m&&m.getElement();
  if(e){e.classList.toggle("is-hover",on);m.setZIndexOffset(on?900:(state.selected&&state.selected[1]===i?1000:0));}
}
/* Movimento della schermata: schede che entrano scorrendo, foto in parallasse, linea del percorso che si
   disegna, mappa che segue la tappa al centro (computer). Con movimento ridotto: tutto fermo e visibile. */
let cardIO=null,syncIO=null;const visPhotos=new Set();
function watchTripCards(){
  if(cardIO)cardIO.disconnect();if(syncIO)syncIO.disconnect();visPhotos.clear();
  const items=$$("#days .stop, #days .day-head, #days .leg, #days .break, #days .day-nav");
  if(!("IntersectionObserver"in window)||reduceMotion()){items.forEach(x=>x.classList.add("in"));return;}
  items.forEach(x=>x.classList.add("rv"));
  cardIO=new IntersectionObserver(es=>es.forEach(e=>{
    const ph=e.target.querySelector&&e.target.querySelector(":scope > .photo, :scope .dh-shot");
    if(e.isIntersecting){e.target.classList.add("in");if(ph)visPhotos.add(e.target);}
    else visPhotos.delete(e.target);
  }),{rootMargin:"0px 0px -8% 0px",threshold:0.06});
  items.forEach(x=>cardIO.observe(x));
  /* computer: la tappa al centro dello schermo diventa quella evidenziata sulla mappa */
  syncIO=new IntersectionObserver(es=>{
    if(!isDesk()||screen!=="itinerario"||!$("#stopSheet").hidden||Date.now()<syncQuiet)return;
    const e=es.filter(x=>x.isIntersecting)[0];if(!e)return;
    const di=+e.target.dataset.di,i=+e.target.dataset.i;
    if(di===state.active&&!(state.selected&&state.selected[0]===di&&state.selected[1]===i))selectStop(di,i,{pan:true,from:"scroll"});
  },{rootMargin:"-42% 0px -52% 0px"});
  $$("#days .stop").forEach(x=>syncIO.observe(x));
}
let syncQuiet=0;
function initTripMotion(){
  let ticking=false;
  const frame=()=>{
    ticking=false;
    if(screen!=="itinerario"||!state.plan)return;
    const vh=window.innerHeight,r=$("#results"),hero=$("#tripHero"),hr=hero.getBoundingClientRect();
    /* la barra della tappa corrente compare dopo la copertina */
    r.classList.toggle("hero-in",hr.bottom>vh*0.42&&!r.classList.contains("map-mode"));
    if(reduceMotion())return;
    const img=$("#resCoverMedia img"),inner=$(".th-inner");
    if(hr.bottom>0){
      const y=Math.max(0,-hr.top);
      if(img)img.style.transform="translate3d(0,"+(y*0.32).toFixed(1)+"px,0) scale("+(1.06+y/hr.height*0.05).toFixed(4)+")";
      if(inner){inner.style.opacity=String(Math.max(0,1-y/(hr.height*0.55)).toFixed(3));inner.style.transform="translate3d(0,"+(y*0.12).toFixed(1)+"px,0)";}
    }
    /* foto delle schede e della composizione del giorno: si spostano più lentamente della pagina */
    visPhotos.forEach(c=>{
      const b=c.getBoundingClientRect(),k=(b.top+b.height/2-vh/2)/vh;
      if(c.classList.contains("day-head")){
        c.querySelectorAll(".dh-shot").forEach((s,j)=>{s.style.setProperty("--py",(k*(j?-34:-14)).toFixed(1)+"px");});
      }else{const im=c.querySelector(":scope > .photo img");if(im)im.style.setProperty("--py",(k*-28).toFixed(1)+"px");}
    });
    /* linea del percorso della giornata: si disegna scorrendo */
    const tl=$("#day-"+state.active+" .timeline");
    if(tl){const b=tl.getBoundingClientRect();tl.style.setProperty("--tl",Math.max(0,Math.min(1,(vh*0.62-b.top)/Math.max(b.height,1))).toFixed(4));}
  };
  const ask=()=>{if(!ticking){ticking=true;requestAnimationFrame(frame);}};
  window.addEventListener("scroll",ask,{passive:true});
  window.addEventListener("resize",ask,{passive:true});
  document.addEventListener("vivi:screen",ask);
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change",()=>{
    const img=$("#resCoverMedia img"),inner=$(".th-inner");
    if(reduceMotion()){if(img)img.style.transform="";if(inner){inner.style.opacity="";inner.style.transform="";}}
    if(state.plan)watchTripCards();ask();
  });
  setInterval(()=>{if(screen==="itinerario")ask();},1200);   /* dopo cambi di giornata o di dimensioni senza scorrimento */
  ask();
}
/* «Inizia il viaggio»: la tappa corrente della giornata (all'inizio la prima) diventa quella attiva e si apre la sua scheda */
function startTrip(){
  if(!state.plan)return;
  const td=todayIndex(state.plan);if(td>=0&&td!==state.active)showDay(td);   /* viaggio con data: si parte dalla giornata di oggi */
  const di=state.active,i=state.cur?state.cur[di]||0:0;
  setCurrent(di,i);
  navigate("live");   /* VIVI Live: il compagno di viaggio durante la visita */
}
/* ---------- VIVI Live (VIVI Roma 2.0, fase 2): moduli live.js (regole) e live-ui.js (schermata), scaricati al primo uso ---------- */
let liveMod=null,liveP=null;
function loadLive(){
  if(!liveP)liveP=import("./live-ui.js").then(m=>{m.init(liveCtx());liveMod=m;return m;},()=>{liveP=null;return null;});
  return liveP;
}
/* ---------- VIVI Voice (VIVI Roma 2.0, fase 3): audioguide con la sintesi vocale del dispositivo ----------
   Moduli voice.js e voice-ui.js e testi delle audioguide, scaricati al primo «Ascolta». */
let voiceMod=null,voiceP=null;
function loadVoice(){
  if(!voiceP)voiceP=import("./voice-ui.js").then(m=>{m.init({el,icon,toast,track,PHOTOS,placePhoto,reduceMotion,place:id=>PLACES.find(p=>p.id===id),places:()=>PLACES});voiceMod=m;return m;},()=>{voiceP=null;return null;});
  return voiceP;
}
/* Su iPhone la sintesi vocale parte solo dentro un tocco dell'utente: una lettura vuota e muta, subito, «sblocca» la voce
   per l'audioguida che parte appena il modulo è pronto. */
function unlockSpeech(){
  try{if("speechSynthesis" in window&&!speechSynthesis.speaking&&!speechSynthesis.pending){const u=new SpeechSynthesisUtterance(" ");u.volume=0;speechSynthesis.speak(u);}}catch(e){}
}
function listen(id,mode="full",opts){
  unlockSpeech();
  loadVoice().then(m=>{if(!m){toast(t("voice.loadErrShort"));return;}m.open(id,mode,opts);});
}
function listenBtn(p,cls="btn btn-line btn-sm st-listen"){
  return el("button",{type:"button",class:cls,onclick:e=>{e.stopPropagation();listen(p.id,"full");},"aria-label":t("voice.listenAria",{name:p.name})},icon("headphones"),el("span",{text:t("voice.listen")}));
}
function liveCtx(){
  return {state,$,$$,el,icon,toast,confirmDialog,track,interestLabel,dayTitle,reduceMotion,PHOTOS,placePhoto,lazyLoad,
    isVisited,setVisited,setCurrent,showDay,openStop,applyEdit,dirUrl,navigate,appBack,listen,shareCurrent:()=>shareContent(state.answers,state.plan,shareUrl(location.href,state.answers,state.plan)),
    editDay:di=>{navigate("itinerario");setTimeout(()=>{showDay(di);if(!state.editing)toggleEdit(di);},60);},
    here:()=>{try{if(state.meDot){const ll=state.meDot.getLatLng();return {lat:ll.lat,lng:ll.lng};}}catch(e){}return null;}};
}
/* Contatti (js/contact.js): modulo caricato quando il browser è libero, fuori dal primo caricamento.
   Se un link viene usato prima che il modulo sia pronto, il clic attende il modulo e poi apre l'email. */
let contactMod=null,contactP=null;
function loadContact(){
  if(!contactP)contactP=import("./contact.js").then(m=>(contactMod=m),()=>{contactP=null;return null;});
  return contactP;
}
function armMail(a,build,onUse){
  const arm=()=>{ if(contactMod)a.href=contactMod.mailtoUrl(build()); else loadContact(); };
  a.addEventListener("pointerenter",arm);a.addEventListener("focus",arm);
  a.addEventListener("touchstart",arm,{passive:true});
  a.addEventListener("click",e=>{
    if(onUse)onUse();
    if(contactMod){a.href=contactMod.mailtoUrl(build());return;}
    e.preventDefault();
    loadContact().then(m=>{if(m)location.href=m.mailtoUrl(build());});
  });
  return a;
}
/* «Segnala un errore»: email precompilata con nome e ID del luogo (js/contact.js).
   Si misura solo il clic (error_report_click, con il solo ID del luogo): l'invio dell'email non è osservabile. */
function reportLine(p){
  const a=el("a",{class:"report-link",href:"crediti.html#contatti","aria-label":t("stop.reportAria",{name:p.name}),text:t("stop.report")});
  armMail(a,()=>({subject:t("report.subject",{name:p.name,id:p.id}),body:t("report.body",{name:p.name,id:p.id})}),
    ()=>track("error_report_click",{place:p.id}));
  return el("p",{class:"report"},el("span",{text:t("stop.reportQ")}),a);
}
/* ==========================================================================
   GIORNATE, TAPPA CORRENTE, SCHEDA DELLA TAPPA
   ========================================================================== */
const isDesk=()=>window.matchMedia("(min-width:1024px)").matches;
function showDay(i,{scroll}={}){
  const prev=state.active;
  state.active=i;syncQuiet=Date.now()+900;
  if(state.selected&&state.selected[0]!==i)state.selected=null;
  $$(".day").forEach((d,k)=>{
    const was=d.hidden;d.hidden=k!==i;
    /* cambio di giornata: la nuova entra dal lato verso cui si va */
    if(k===i&&was&&!reduceMotion()){d.classList.remove("enter","from-l","from-r");void d.offsetWidth;d.classList.add("enter",i<prev?"from-l":"from-r");}
  });
  $$(".day-tab").forEach((t,k)=>{
    const on=k===i;
    t.setAttribute("aria-selected",String(on));t.tabIndex=on?0:-1;t.classList.toggle("active",on);
  });
  syncMapDays();
  updateMap({animate:mapModeOn()&&prev!==i});renderCurBar();renderMapSheet();
  TM.all=false;drawTripMap();   /* giornata scelta (elenco o mappa del riepilogo): la mappa la segue */
  const tb=$("#tab-"+i);if(tb&&tb.scrollIntoView)tb.scrollIntoView({block:"nearest",inline:"center",behavior:reduceMotion()?"auto":"smooth"});
  /* cambiando giornata più in basso nella pagina, si riparte dall'inizio della giornata */
  if(scroll){const target=$("#day-"+i);if(target&&target.getBoundingClientRect().top<appBarH())scrollToEl(target,"start");}
}
/* Indice delle tappe: porta alla scheda nell'elenco e la evidenzia sulla mappa (computer). Non cambia la tappa corrente. */
function jumpToStop(di,i){
  const c=$("#stop-"+di+"-"+(i+1));if(!c)return;
  selectStop(di,i,{pan:true,from:"index"});
  const y=c.getBoundingClientRect().top+window.scrollY-appBarH()-($("#dayBar")&&!$("#dayBar").hidden?$("#dayBar").offsetHeight:0)-12;
  window.scrollTo({top:Math.max(0,y),behavior:reduceMotion()?"auto":"smooth"});
  c.focus({preventScroll:true});
}
/* Tappa corrente: quella a cui si è arrivati camminando. «Successiva» la fa avanzare e apre la scheda della nuova tappa.
   Non registra nulla di definitivo: vale per questa sessione dell'itinerario. */
function setCurrent(di,i){
  if(!state.cur)return;
  state.cur[di]=i;
  $$(".stop.is-current").forEach(c=>c.classList.remove("is-current"));
  const c=$("#stop-"+di+"-"+(i+1));if(c)c.classList.add("is-current");
  markMarkers();renderCurBar();renderMapSheet();saveSession();
  if(liveMod&&liveMod.isOpen())liveMod.refresh();
}
/* Tappe visitate: le segna l'utente («Visitata» nel pannello della mappa) o si segnano lasciando una tappa con
   «Successiva». Segnando la tappa corrente, la corrente diventa la prima tappa successiva non ancora visitata. */
const isVisited=(di,i)=>!!(state.visited&&state.visited[di]&&state.visited[di][i]);
function setVisited(di,i,on,{advance=true}={}){
  if(!state.visited||!state.visited[di])return;
  state.visited[di][i]=!!on;
  if(on&&advance&&state.cur[di]===i){
    const day=state.plan.days[di];let k=i+1;while(k<day.stops.length&&state.visited[di][k])k++;
    if(k<day.stops.length)state.cur[di]=k;
  }
  syncVisitState();saveSession();
}
function syncVisitState(){
  if(liveMod&&liveMod.isOpen())liveMod.refresh();
  $$("#days .stop").forEach(c=>{const di=+c.dataset.di,i=+c.dataset.i;c.classList.toggle("is-visited",isVisited(di,i));c.classList.toggle("is-current",di===state.active&&state.cur[di]===i);});
  markMarkers();renderCurBar();renderMapSheet();
  if(state.sheet)syncSheetVisit(state.sheet[0],state.sheet[1]);
}
const PROGRESS_KEY="vivi-roma:progress:";
function saveProgress(){
  if(!state.savedId||!state.cur)return;
  try{localStorage.setItem(PROGRESS_KEY+state.savedId,JSON.stringify({cur:state.cur,visited:state.visited||null}));}catch(e){}
}
function readProgress(id){
  try{const x=JSON.parse(localStorage.getItem(PROGRESS_KEY+id)||"null");return x&&Array.isArray(x.cur)?{cur:x.cur,visited:Array.isArray(x.visited)?x.visited:null}:null;}catch(e){return null;}
}
function renderCurBar(){
  const bar=$("#curBar");if(!bar||!state.plan)return;
  const di=state.active,day=state.plan.days[di],i=state.cur?state.cur[di]:0,p=day.stops[i],n=day.stops.length;
  $("#curN").textContent=String(i+1);
  /* «Inizia il viaggio» diventa «Riprendi il viaggio» quando una tappa è già stata raggiunta */
  const sl=$("#startTripLabel");if(sl)sl.textContent=state.cur&&state.cur.some(c=>c>0)?t("res.resumeTrip"):t("res.start");
  $("#curLabel").textContent=t("cur.label",{n:i+1,total:n});
  $("#curName").textContent=p.name;
  const last=i>=n-1,nextDay=di<state.plan.days.length-1,nx=$("#curNext");
  $("#curNextLabel").textContent=last?(nextDay?t("cur.nextDay",{n:di+2}):t("cur.done")):t("cur.next");
  nx.disabled=last&&!nextDay;
  nx.setAttribute("aria-label",last?(nextDay?t("cur.nextDayAria",{n:di+2}):t("cur.done")):t("cur.nextAria",{name:day.stops[i+1].name}));
}
function goNextStop(){
  const di=state.active,day=state.plan.days[di],i=state.cur[di];
  if(state.visited&&state.visited[di]){state.visited[di][i]=true;syncVisitState();}   /* la tappa lasciata è visitata */
  if(i<day.stops.length-1){setCurrent(di,i+1);openStop(di,i+1);}
  else if(di<state.plan.days.length-1){showDay(di+1,{scroll:true});setCurrent(di+1,state.cur[di+1]||0);openStop(di+1,state.cur[di+1]||0);}
}
/* Scheda del luogo (fase 5): una piccola guida. Foto grande con nome e categoria, azioni (indicazioni,
   visitata, mappa, sito ufficiale), dati essenziali, racconto, curiosità e consiglio, informazioni pratiche con
   la data di verifica, approfondimenti e, in fondo, la tappa successiva. Solo dati del catalogo: quello che
   manca non si mostra. */
/* Sito ufficiale: solo quando la fonte verificata è il sito del luogo stesso (non un portale turistico o ministeriale). */
const OFFICIAL_HOSTS=["colosseo.it","museivaticani.va","arapacis.it","museicapitolini.org","mercatiditraiano.it","museivillatorlonia.it","centralemontemartini.org","villafarnesina.it",
  "basilicasanpietro.va","basilicasanclemente.com","basilicasangiovanni.va","basilicasanpaolo.org","museoebraico.roma.it","cosmedin.org","museonazionaleromano.it","catacombesancallisto.it","museodellemuraroma.it","galleriaborghese.cultura.gov.it","doriapamphilj.it","barberinicorsini.org","saintlouis-rome.net","santamariadelpopoloroma.it","chiesasantignazio.it","vive.cultura.gov.it","ortobotanicodiroma.it","bioparco.it","mdbr.it","santaprassede.wordpress.com","scala-santa.com","museoecriptacappuccini.it","parcoarcheologicoappiaantica.it"];
function officialSite(p){
  if(p.site)return p.site;   /* sito del luogo indicato nel catalogo quando la fonte verificata è un portale */
  if(!p.source)return null;
  try{const u=new URL(p.source),h=u.hostname.replace(/^www\./,"");return OFFICIAL_HOSTS.includes(h)?u.origin+"/":null;}catch(e){return null;}
}
function sheetFacts(p){
  const tile=(ic,label,value,cls)=>value?el("li",{class:"sf-tile"+(cls?" "+cls:"")},icon(ic),el("span",{class:"sf-k",text:label}),el("span",{class:"sf-v",text:value})):null;
  return el("ul",{class:"sh-facts","aria-label":t("sheet.factsAria")},
    tile("clock",t("fact.time"),t("fact.timeV",{time:p.time})),
    tile("coin",t("fact.entry"),t("fee."+p.fee),"fee-"+p.fee),
    p.booking?tile("ticket",t("fact.booking"),t("fact.book."+p.booking),"bk-"+p.booking):null,
    tile("sun",t("fact.when"),placeText(p.when)));
}
/* Avviso in cima alla scheda: chiuso nel giorno del viaggio oppure, senza data, chiuso oggi */
function sheetShut(p,di){
  const date=di>=0&&state.plan.start?dateOf(state.plan.start,di):localDate(),k=closedOn(p.id,date);
  /* viaggio in corso, giornata di oggi: avvisa anche se a quest'ora non si entra */
  if(!k&&di>=0&&state.plan.start&&date===localDate()){
    const d=new Date(),e=entry(p.id,d.getHours()*60+d.getMinutes(),date);
    if(e&&e.k)return el("p",{class:"sh-shut"},icon("clock"),el("span",{text:t(e.k==="early"?"time.shutNow":"time.lateNow",{time:hhmm(e.at)})}));
  }
  if(!k||(k==="part"&&!(di>=0&&state.plan.start)))return null;
  return el("p",{class:"sh-shut"},icon("closed"),el("span",{text:date===localDate()?t(k==="full"?"when.shutToday":"when.partToday"):t(k==="full"?"when.shut":"when.part",{date:longDate(date)})}));
}
function sheetPractical(p){
  const rows=[];
  const row=(ic,label,text,cls)=>{if(text)rows.push(el("div",{class:"sp-row"+(cls?" "+cls:"")},icon(ic),el("dt",{text:label}),el("dd",{text})));};
  const hours=placeText(p.hours||p.hoursNote);
  row("clock",t("info.hours"),hours);
  if(p.closed)row("closed",t("info.closedDays"),placeText(p.closed));
  row("coin",t("sheet.tickets"),placeText(p.cost));
  row("ticket",t("info.booking"),placeText(p.bookingNote));
  const box=el("div",{class:"practical sh-practical"},rows.length?el("dl",{class:"sp-list"},rows):null);
  if(p.source&&p.checked){
    box.append(el("p",{class:"cost-note verify-note sp-verified"},icon("check"),
      el("span",null,t("info.verified",{date:fmtDate(p.checked)}),
        el("a",{href:p.source,target:"_blank",rel:"noopener noreferrer",text:t("info.source")}),
        t("info.verifiedEnd"))));
  }else if(p.public){
    box.append(el("p",{class:"cost-note sp-public"},icon("pin"),el("span",{text:t("sheet.public")})));
  }else{
    box.append(el("p",{class:"cost-note verify-note sp-unverified"},icon("info"),el("span",{text:t("info.notVerified")})));
  }
  const pl=partnerLink(p);if(pl)box.append(pl);
  return box;
}
function sheetVisitBtn(di,i){
  const vis=isVisited(di,i);
  return el("button",{type:"button",class:"sh-act sh-visit"+(vis?" on":""),"aria-pressed":String(vis),
    onclick:e=>{const on=!isVisited(di,i);setVisited(di,i,on);syncSheetVisit(di,i,true);}},
    el("span",{class:"sh-act-i"},icon("check")),el("span",{class:"sh-act-t",text:t("visit.done")}));
}
function syncSheetVisit(di,i,pop){
  if(!state.sheet||state.sheet[0]!==di||state.sheet[1]!==i)return;
  const vis=isVisited(di,i),b=$("#sheetBody .sh-visit"),tag=$("#sheetBody .sh-vtag");
  if(b){b.setAttribute("aria-pressed",String(vis));b.classList.toggle("on",vis);if(pop&&vis&&!reduceMotion()){b.classList.remove("pop");void b.offsetWidth;b.classList.add("pop");}}
  if(tag)tag.hidden=!vis;
}
function sheetNextBtn(di,i){
  const day=state.plan.days[di],total=day.stops.length,last=i===total-1,nextDay=di<state.plan.days.length-1;
  const q=last?(nextDay?state.plan.days[di+1].stops[0]:null):day.stops[i+1];
  const thumb=el("span",{class:"snx-thumb","aria-hidden":"true"},icon("pin"));
  if(q&&PHOTOS[q.id])placePhoto(thumb,PHOTOS[q.id],"",56);
  const kicker=last?(nextDay?t("sheet.nextDay",{n:di+2}):t("sheet.lastStop")):t("sheet.upNext",{n:i+2});
  return el("div",{class:"sh-foot"},
    el("button",{type:"button",class:"sh-next",id:"sheetNext",disabled:last&&!nextDay,onclick:sheetNext},
      q?thumb:null,
      el("span",{class:"snx-txt"},el("span",{class:"snx-k",text:kicker}),q?el("span",{class:"snx-n",lang:"it",text:q.name}):null),
      q?el("span",{class:"snx-go","aria-hidden":"true"},icon("chevR")):null));
}
/* Racconto del luogo: file separati per lingua, scaricati alla prima scheda aperta (e salvati per l'uso offline). */
const storyMods={};
const loadStories=l=>storyMods[l]||(storyMods[l]=import(l==="en"?"./data/stories-en.js":"./data/stories-it.js").catch(()=>{delete storyMods[l];return null;}));
function storyBlock(p){
  const box=el("div",{class:"sh-story-more"});
  loadStories(getLang()).then(m=>{const st=m&&m.STORIES[p.id];if(st&&st.length&&box.isConnected!==false)box.replaceChildren(...st.map(x=>el("p",{text:x})));});
  return box;
}
function sheetContent(di,i){return placeSheet(state.plan.days[di].stops[i],{di,i});}
/* Scheda di un luogo: tappa di un itinerario (ctx con giornata e posizione) o luogo del catalogo aperto da Esplora
   (ctx nullo: niente «Visitata», «Sulla mappa», motivi della scelta e frecce tra le tappe). Stesso contenuto. */
function placeSheet(p,ctx){
  const di=ctx?ctx.di:-1,i=ctx?ctx.i:-1,day=ctx?state.plan.days[di]:null,n=i+1,total=day?day.stops.length:0,ph=PHOTOS[p.id],gloss=placeGloss(p),why=ctx?whyOf(p):[];
  const main=p.cats.find(c=>CAT_ICON[c])||"star",cat=stopCat(p),site=officialSite(p);
  const photo=el("div",{class:"sh-photo"},el("span",{class:"sh-ph-ico","aria-hidden":"true"},icon(CAT_ICON[main])));
  if(ph){placePhoto(photo,ph,p.name+", Roma",Math.min(window.innerWidth,isDesk()?520:window.innerWidth));photo.append(creditNode(ph,"photo-credit"));}
  const vis=ctx?isVisited(di,i):false;
  const hero=el("header",{class:"sh-hero"},photo,
    el("div",{class:"sh-hero-txt"},
      ctx?el("p",{class:"sh-kicker"},el("span",{class:"badge-n","aria-hidden":"true",text:String(n)}),
        el("span",{text:t("sheet.kicker",{n,total,area:areaText(p.area)})+(state.plan.days.length>1?" · "+t("res.day",{n:di+1}):"")})):
        el("p",{class:"sh-kicker"},el("span",{text:t("ex.sheetKicker",{area:areaText(p.area)})})),
      el("h2",{id:"sheetTitle",lang:"it",tabindex:"-1",text:p.name}),
      gloss?el("p",{class:"gloss",text:gloss}):null,
      el("p",{class:"sh-tags"},
        cat?el("span",{class:"sh-cat"},icon(CAT_ICON[main]),el("span",{text:cat})):null,
        el("span",{class:"sh-vtag",hidden:!vis},icon("check"),el("span",{text:t("visit.done")})))));
  const act=(cls,ic,txt,attrs)=>el(attrs.href?"a":"button",{class:"sh-act "+cls,...(attrs.href?{}:{type:"button"}),...attrs},el("span",{class:"sh-act-i"},icon(ic)),el("span",{class:"sh-act-t",text:txt}));
  const actions=el("div",{class:"sh-actions"+(ctx?"":" is-cat")},
    act("sh-dir","route",t("stop.directions"),{href:dirUrl(p),target:"_blank",rel:"noopener noreferrer",onclick:()=>track("ext_click",{kind:"directions",place:p.id}),"aria-label":t("stop.directionsAria",{name:p.name})}),
    act("sh-listen","headphones",t("voice.listen"),{onclick:()=>listen(p.id,"full"),"aria-label":t("voice.listenAria",{name:p.name})}),
    ctx?sheetVisitBtn(di,i):null,
    ctx?act("sh-onmap","pin",t("sheet.mapShort"),{onclick:()=>showOnMap(di,i),"aria-label":t("stop.onMapAria",{name:p.name})}):null,
    null);
  const sec=(cls,title,...kids)=>el("section",{class:"sh-sec "+cls},title?el("h3",{class:"sh-sub",text:title}):null,...kids);
  /* orientamento (fase 5): dove sono, tappa precedente e successiva, ritorno alla giornata; sempre in vista scorrendo */
  const arrow=(k,dir)=>el("button",{type:"button",class:"sh-nav-btn sh-step-a","aria-label":t(dir<0?"map.prev":"map.next")+(k>=0&&k<total?": "+day.stops[k].name:""),disabled:k<0||k>=total,
    onclick:()=>openStop(di,k,{replace:true})},icon(dir<0?"chevL":"chevR"));
  const stepper=ctx?el("div",{class:"sh-step"},arrow(i-1,-1),
    el("button",{type:"button",class:"sh-step-mid",onclick:()=>backToDay(di,i)},
      el("span",{class:"sh-step-dots","aria-hidden":"true"},day.stops.map((x,k)=>el("i",{class:k===i?"on":k<i?"past":""}))),
      el("strong",{text:t("sheet.kicker",{n,total,area:areaText(p.area)}).split(" · ")[0]+(state.plan.days.length>1?" · "+t("res.day",{n:di+1}):"")}),
      el("small",{text:t("step.back")})),
    arrow(i+1,1)):null;
  return [
    hero,
    stepper,
    el("div",{class:"sh-main"},
      actions,
      sheetShut(p,di),
      sheetFacts(p),
      /* ordine della scheda: in breve → chicca e consiglio → storia → audioguida → informazioni pratiche → link */
      (p.chicca||p.consiglio)?el("div",{class:"sh-tips"},
        p.chicca?el("div",{class:"box box-gem sh-tip"},el("span",{class:"tip-i","aria-hidden":"true"},icon("sparkle")),el("b",{text:t("stop.chicca")}),el("p",{text:placeText(p.chicca)})):null,
        p.consiglio?el("div",{class:"box sh-tip"},el("span",{class:"tip-i","aria-hidden":"true"},icon("bulb")),el("b",{text:t("stop.consiglio")}),el("p",{text:placeText(p.consiglio)})):null):null,
      sec("sh-story",t("sheet.story"),
        el("p",{class:"sh-desc",text:placeText(p.desc)}),
        storyBlock(p),
        why.length?el("div",{class:"sh-why"},el("p",{class:"sh-why-k",text:t("sheet.why")}),el("div",{class:"chips"},why.map(w=>el("span",{class:"chip",text:w})))):null),
      sec("sh-voice",t("voice.sheetTitle"),
        el("p",{class:"sh-voice-t",text:t("voice.sheetText")}),
        el("div",{class:"sh-voice-b"},["quick","full","cur"].map(m=>el("button",{type:"button",class:"sh-voice-m",onclick:()=>listen(p.id,m)},icon(m==="cur"?"sparkle":"headphones"),el("span",{text:t("voice.mode."+m)}))))),
      sec("sh-info",t("sheet.practical"),sheetPractical(p),ctx?budgetBox(p):null),
      sec("sh-more",t("sheet.more"),
        el("ul",{class:"sh-links"},
          placeWhere(p),
          site?el("li",null,sheetLink("globe",t("sheet.site"),t("link.siteSub"),site,"official",p,{"aria-label":t("sheet.siteAria",{name:p.name})})):null,
          p.wiki?el("li",null,sheetLink("book","Wikipedia",t("link.wikiSub"),wikiUrl(p),"wiki",p,{hreflang:"it"})):null,
          el("li",null,sheetLink("route","OpenStreetMap",t("link.osmSub"),osmUrl(p),"osm",p)))),
      reportLine(p),
      null),
    ctx?sheetNextBtn(di,i):null];
}
/* Link utili: righe tutte uguali (icona, nome, a cosa serve, simbolo di pagina esterna) */
function sheetLink(ic,title,sub,href,kind,p,attrs={}){
  return el("a",{href,target:"_blank",rel:"noopener noreferrer",onclick:()=>track("ext_click",{kind,place:p.id}),...attrs},
    el("span",{class:"sl-i","aria-hidden":"true"},icon(ic)),
    el("span",{class:"sl-t"},el("strong",{text:title}),el("small",{text:sub}),el("span",{class:"sr-only",text:" "+t("link.ext")})),
    icon("ext"));
}
/* Posizione esatta su Google Maps (coordinate del catalogo; nessun indirizzo inventato) */
const gmapsUrl=p=>"https://www.google.com/maps/search/?api=1&query="+p.lat+","+p.lng+"&hl="+getLang();
function placeWhere(p){
  return el("li",null,sheetLink("pin",t("where.gmaps"),t("link.gmapsSub",{area:areaText(p.area)}),gmapsUrl(p),"directions",p,{"aria-label":t("where.gmapsAria",{name:p.name})}));
}
/* «Torna alla giornata»: chiude la scheda e mostra la tappa nell'elenco della giornata */
function backToDay(di,i){
  const go=()=>{closeSheetUI();if(!mapModeOn()&&!(liveMod&&liveMod.isOpen()))requestAnimationFrame(()=>jumpToStop(di,i));};
  const st=histState();
  if(st&&st.sheet){pendingNav=go;history.back();}else go();
}
/* «Tappa successiva» nella scheda: la tappa dopo diventa la tappa corrente (fine giornata: giorno dopo). */
function sheetNext(){
  const [di,i]=state.sheet||[state.active,state.cur[state.active]];
  const total=state.plan.days[di].stops.length;
  if(state.visited&&state.visited[di]){state.visited[di][i]=true;syncVisitState();}   /* la tappa lasciata è visitata */
  if(i<total-1){setCurrent(di,i+1);openStop(di,i+1,{replace:true});}
  else if(di<state.plan.days.length-1){showDay(di+1);setCurrent(di+1,0);openStop(di+1,0,{replace:true});}
}
let sheetReturn=null;
function openStop(di,i,{replace=false,fromPop=false}={}){
  if(!state.plan||!state.plan.days[di]||!state.plan.days[di].stops[i])return;
  if(di!==state.active)showDay(di);
  const sh=$("#stopSheet"),body=$("#sheetBody"),wasOpen=!sh.hidden;
  if(!wasOpen)sheetReturn=document.activeElement;
  body.replaceChildren(...sheetContent(di,i).filter(Boolean));body.scrollTop=0;
  if(wasOpen&&!reduceMotion()){body.classList.remove("sh-swap");void body.offsetWidth;body.classList.add("sh-swap");}
  state.sheet=[di,i];
  selectStop(di,i,{pan:true,from:"sheet"});
  const desk=isDesk();
  if(!wasOpen){
    sh.hidden=false;sh.classList.toggle("side",desk);
    sh.setAttribute("aria-modal",String(!desk));
    if(!desk){$("#sheetScrim").hidden=false;$("#app").inert=true;document.documentElement.classList.add("sheet-open");}
    if(!reduceMotion()){sh.classList.remove("sh-in");void sh.offsetWidth;sh.classList.add("sh-in");}
  }
  if(!fromPop){
    const st=histState(),r=st?st.r:"itinerario",keep=st&&st.from?{from:st.from}:{};
    pushState(r,{...keep,sheet:[di,i]},replace||wasOpen&&!!(st&&st.sheet));   /* aprire una scheda è un passo indietro-abile; cambiarla no */
  }
  ($("#sheetTitle")||sh).focus({preventScroll:true});
}
/* Scheda di un luogo del catalogo (Esplora): stessa scheda delle tappe, aperta senza itinerario; voce della cronologia. */
function openPlace(id,{fromPop=false}={}){
  const p=PLACES.find(x=>x.id===id);if(!p)return;
  const sh=$("#stopSheet"),body=$("#sheetBody"),wasOpen=!sh.hidden;
  if(!wasOpen)sheetReturn=document.activeElement;
  body.replaceChildren(...placeSheet(p,null).filter(Boolean));body.scrollTop=0;
  if(wasOpen&&!reduceMotion()){body.classList.remove("sh-swap");void body.offsetWidth;body.classList.add("sh-swap");}
  state.sheet=null;state.place=id;
  const desk=isDesk();
  if(!wasOpen){
    sh.hidden=false;sh.classList.toggle("side",desk);
    sh.setAttribute("aria-modal",String(!desk));
    if(!desk){$("#sheetScrim").hidden=false;$("#app").inert=true;document.documentElement.classList.add("sheet-open");}
    if(!reduceMotion()){sh.classList.remove("sh-in");void sh.offsetWidth;sh.classList.add("sh-in");}
  }
  if(!fromPop){const st=histState();pushState(st?st.r:"luoghi",{place:id},wasOpen&&!!(st&&st.place));}
  ($("#sheetTitle")||sh).focus({preventScroll:true});
}
function closeSheetUI(){
  const sh=$("#stopSheet");if(sh.hidden)return;
  sh.hidden=true;sh.style.transform="";$("#sheetScrim").hidden=true;
  $("#app").inert=!$("#crea").hidden;document.documentElement.classList.remove("sheet-open");
  const sel=state.sheet;state.sheet=null;state.place=null;
  const back=sheetReturn;sheetReturn=null;
  if(back&&document.contains(back)&&back.offsetParent)back.focus({preventScroll:true});
  else if(sel){const c=$("#stop-"+sel[0]+"-"+(sel[1]+1));if(c&&c.offsetParent)c.focus({preventScroll:true});}
}
/* chiusura: X, tocco sullo sfondo, gesto verso il basso, Esc o tasto Indietro (la scheda è una voce della cronologia) */
function closeStop(){const st=histState();if(st&&(st.sheet||st.place))history.back();else closeSheetUI();}
function initSheet(){
  const sh=$("#stopSheet");
  $("#sheetClose").addEventListener("click",closeStop);
  $("#sheetScrim").addEventListener("click",closeStop);
  sh.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();closeStop();}});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!sh.hidden&&!sh.contains(document.activeElement)&&$("#crea").hidden)closeStop();});
  /* gesto: trascinando verso il basso dalla maniglia, dalla foto o dall'inizio della scheda */
  let y0=null,dy=0,drag=false;
  sh.addEventListener("touchstart",e=>{
    if(sh.classList.contains("side")||e.touches.length>1){y0=null;return;}
    const body=$("#sheetBody");
    if(body.scrollTop>2&&!e.target.closest(".sh-grab,.sh-photo")){y0=null;return;}
    y0=e.touches[0].clientY;dy=0;drag=false;
  },{passive:true});
  sh.addEventListener("touchmove",e=>{
    if(y0===null)return;
    dy=e.touches[0].clientY-y0;
    if(!drag&&dy<-4){y0=null;return;}
    if(dy>8)drag=true;
    if(drag){e.preventDefault();sh.style.transition="none";sh.style.transform="translateY("+Math.max(0,dy)+"px)";}
  },{passive:false});
  sh.addEventListener("touchend",()=>{
    if(y0===null)return;
    sh.style.transition="";
    if(drag&&dy>110)closeStop();
    sh.style.transform="";y0=null;drag=false;
  });
}
/* «Vedi sulla mappa»: su computer la mappa è già accanto; su smartphone si apre la mappa a schermo intero */
function showOnMap(di,i){
  if(isDesk()){selectStop(di,i,{pan:true,from:"sheet"});return;}
  const go=()=>{openMapView();requestAnimationFrame(()=>selectStop(di,i,{pan:true,from:"sheet"}));};
  const st=histState();
  if(st&&st.sheet){pendingNav=go;history.back();}else{closeSheetUI();go();}
}
function openMapView(){
  if(isDesk()){navigate("mappa");return;}
  const st=histState();
  pushState("mappa",{from:st&&st.r==="itinerario"?"itinerario":null});
  render("mappa",histState());
}
function setMapMode(on){
  const r=$("#results"),was=r.classList.contains("map-mode");r.classList.toggle("map-mode",on);
  document.documentElement.classList.toggle("map-open",on);
  if(on){requestAnimationFrame(syncDaysFade);if(!was){$("#mapSheet").dataset.snap="peek";if(!reduceMotion()){const sh=$("#mapSheet");sh.classList.remove("ms-in");void sh.offsetWidth;sh.classList.add("ms-in");}}renderMapSheet();setSnap($("#mapSheet").dataset.snap||"peek");}
  else{applySnap();if(!isDesk())stopLocate();}
  if(state.map)requestAnimationFrame(()=>{state.map.invalidateSize();if(on||state.mapNeedsFit){state.mapNeedsFit=false;fitDay(false);}else declutter();attachTiles();
    if(on&&state.selected&&state.selected[0]===state.active)selectStop(state.selected[0],state.selected[1],{from:"mapmode"});});
  /* Ingresso animato della schermata (es. «Mappa» dalla barra di navigazione): finché dura l'animazione (transform)
     la mappa a schermo intero ha ancora le misure della pagina e la giornata verrebbe inquadrata su un riquadro
     sbagliato. A fine animazione si rimisura la mappa e si inquadrano di nuovo le tappe (o la tappa selezionata). */
  if(on&&!isDesk()&&r.getAnimations&&r.getAnimations().length){
    const done=e=>{
      if(e.target!==r)return;
      r.removeEventListener("animationend",done);r.removeEventListener("animationcancel",done);
      if(!state.map||!r.classList.contains("map-mode"))return;
      state.map.invalidateSize();fitDay(false);
      if(state.selected&&state.selected[0]===state.active)selectStop(state.selected[0],state.selected[1],{from:"mapmode"});
    };
    r.addEventListener("animationend",done);r.addEventListener("animationcancel",done);
  }
}

/* ==========================================================================
   PANNELLO DELLA MAPPA — tappa selezionata (foto, nome, categoria, informazioni essenziali, Indicazioni,
   scheda completa, Visitata) e tappe del giorno. Smartphone e tablet: dal basso, tre altezze (anteprima,
   metà, schermo quasi intero) da trascinare; computer: pannello a sinistra della mappa a tutto schermo.
   ========================================================================== */
const escHtml=x=>String(x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
/* categoria leggibile della tappa: il primo interesse del luogo; per i soli luoghi simbolo «Classico da non perdere» */
const stopCat=p=>{const c=p.cats.find(x=>CAT_ICON[x]&&x!=="iconic");return c?interestLabel(c):p.cats.includes("iconic")?t("why.must"):"";};
function sheetStop(){
  const di=state.active,sel=state.selected&&state.selected[0]===di?state.selected[1]:(state.cur?state.cur[di]:0);
  return [di,Math.min(sel,state.plan.days[di].stops.length-1)];
}
let msShown=null;
function renderMapSheet(){
  const card=$("#msCard");if(!card||!state.plan||!state.visited)return;
  const [di,i]=sheetStop(),day=state.plan.days[di],p=day.stops[i],ph=PHOTOS[p.id],n=day.stops.length;
  const vis=isVisited(di,i),cur=state.cur[di]===i,key=di+"-"+i;
  const thumb=el("span",{class:"ms-thumb","aria-hidden":"true"},el("b",{text:String(i+1)}));if(ph)placePhoto(thumb,ph,"",72);
  const big=el("div",{class:"ms-photo"});if(ph){placePhoto(big,ph,p.name+", Roma",isDesk()?420:Math.min(window.innerWidth,600));big.append(creditNode(ph,"photo-credit"));}
  const badge=vis?el("span",{class:"ms-badge is-visited"},icon("check"),t("visit.done")):cur?el("span",{class:"ms-badge is-current",text:t("cur.tag")}):null;
  const nav=(k,txt,cls)=>el("button",{type:"button",class:"ms-step "+cls,disabled:k<0||k>=n,"aria-label":k<i?t("map.prev"):t("map.next"),onclick:()=>selectStop(di,k,{pan:true,from:"sheet"})},txt);
  card.replaceChildren(
    /* il nome ha tutta la larghezza (fino a due righe); lo stato sta sulla riga sopra, accanto al numero della tappa */
    el("div",{class:"ms-head",id:"msHead"},thumb,
      el("div",{class:"ms-title"},
        el("p",{class:"ms-top"},el("span",{class:"ms-kicker",text:t("sheet.kicker",{n:i+1,total:n,area:areaText(p.area)})+(state.plan.days.length>1?" · "+t("res.day",{n:di+1}):"")}),badge),
        el("h3",{lang:"it",text:p.name}),
        el("p",{class:"ms-cat",text:[stopCat(p),t("stop.visit",{time:p.time})].filter(Boolean).join(" · ")}))),
    el("div",{class:"ms-actions"},
      el("a",{class:"btn btn-red ms-dir",href:dirUrl(p),target:"_blank",rel:"noopener noreferrer",onclick:()=>track("ext_click",{kind:"directions",place:p.id}),"aria-label":t("stop.directionsAria",{name:p.name})},icon("route"),el("span",{text:t("stop.directions")})),
      el("button",{type:"button",class:"ms-btn ms-visit","aria-pressed":String(vis),onclick:()=>setVisited(di,i,!vis)},icon("check"),el("span",{text:t("visit.done")})),
      el("button",{type:"button",class:"ms-btn ms-listen",onclick:()=>listen(p.id,"full"),"aria-label":t("voice.listenAria",{name:p.name})},icon("headphones"),el("span",{text:t("voice.listen")})),
      el("button",{type:"button",class:"ms-btn ms-open",onclick:()=>openStop(di,i)},icon("info"),el("span",{text:t("map.fullCard")}))),
    big,
    essentials(p,di),
    el("div",{class:"ms-nav"},nav(i-1,"",""+"ms-prev"),el("span",{class:"ms-pos",text:t("cur.label",{n:i+1,total:n})}),nav(i+1,"","ms-next")));
  $(".ms-prev",card).append(icon("chevL"),el("span",{text:t("map.prevShort")}));
  $(".ms-next",card).append(el("span",{text:t("map.nextShort")}),icon("chevR"));
  /* cambio di tappa: il contenuto entra dal lato della tappa scelta */
  if(msShown&&msShown!==key&&!reduceMotion()){const [pd,pi]=msShown.split("-").map(Number);card.classList.remove("swap-l","swap-r");void card.offsetWidth;card.classList.add(pd===di&&pi>i?"swap-l":"swap-r");}
  msShown=key;
  /* tappe del giorno */
  $("#msListTitle").textContent=state.plan.days.length>1?t("map.dayStops",{n:di+1}):t("map.stops");
  $("#msCount").textContent=t("visit.count",{n:state.visited[di].filter(Boolean).length,total:n});
  $("#msList").replaceChildren(...day.stops.map((q,k)=>{const v=isVisited(di,k),c=state.cur[di]===k;
    return el("li",null,el("button",{type:"button",class:"ms-item"+(k===i?" is-active":"")+(v?" is-visited":"")+(c?" is-current":""),"aria-current":k===i?"true":null,onclick:()=>selectStop(di,k,{pan:true,from:"list"})},
      el("span",{class:"msi-n","aria-hidden":"true"},v?icon("check"):String(k+1)),
      el("span",{class:"msi-t"},el("strong",{lang:"it",text:q.name}),el("small",{text:areaText(q.area)+" · "+t("stop.visit",{time:q.time})})),
      el("span",{class:"msi-s",text:v?t("visit.done"):c?t("cur.tag"):""})));}));
  applySnap();
}
/* altezze del pannello (smartphone e tablet) */
function sheetHeights(){
  const vh=window.innerHeight,head=$("#msHead"),act=$("#msCard .ms-actions");
  const top=$(".map-top")?$(".map-top").getBoundingClientRect().bottom:60;
  const peek=Math.round((head?head.offsetHeight:76)+(act?act.offsetHeight:52)+30);
  const full=Math.round(vh-Math.max(top,60)-10);
  return {peek,half:Math.min(full,Math.round(Math.max(peek+150,vh*.58))),full};
}
function sheetVis(){
  const sh=$("#mapSheet");if(!sh||isDesk()||!mapModeOn())return 0;
  return sheetHeights()[sh.dataset.snap]||0;
}
function applySnap(){
  const sh=$("#mapSheet");if(!sh)return;
  if(isDesk()||!mapModeOn()){sh.style.height="";sh.style.transform="";return;}
  const H=sheetHeights(),vis=H[sh.dataset.snap]||H.peek;
  sh.style.height=H.full+"px";sh.style.transform="translateY("+(H.full-vis)+"px)";
  $("#mapCol").style.setProperty("--sheet-vis",vis+"px");
  $("#msScroll").classList.toggle("scrolls",sh.dataset.snap==="full");
}
function setSnap(name){
  const sh=$("#mapSheet");if(!sh)return;
  sh.dataset.snap=name;if(name!=="full")$("#msScroll").scrollTop=0;
  const h=$("#msHandle");h.setAttribute("aria-expanded",String(name!=="peek"));h.setAttribute("aria-label",t(name==="full"?"map.collapse":"map.expand"));
  applySnap();
}
function initMapSheet(){
  const sh=$("#mapSheet");if(!sh)return;
  $("#msHandle").addEventListener("click",()=>{const s0=sh.dataset.snap;setSnap(s0==="peek"?"half":s0==="half"?"full":"peek");});
  /* gesti: trascinando la maniglia o l'intestazione (e il contenuto quando è all'inizio) il pannello segue il dito;
     al rilascio si ferma all'altezza più vicina, tenendo conto della velocità. In orizzontale sull'intestazione:
     tappa precedente o successiva. */
  let d=null;
  sh.addEventListener("touchstart",e=>{
    if(isDesk()||!mapModeOn()||e.touches.length>1){d=null;return;}
    const head=!!e.target.closest(".ms-grab,.ms-head"),sc=$("#msScroll");
    if(!head&&sh.dataset.snap==="full"&&sc.scrollTop>0){d=null;return;}
    const H=sheetHeights();
    d={y0:e.touches[0].clientY,x0:e.touches[0].clientX,t0:Date.now(),H,base:H.full-(H[sh.dataset.snap]||H.peek),head,axis:null,dy:0,dx:0};
  },{passive:true});
  sh.addEventListener("touchmove",e=>{
    if(!d)return;
    d.dy=e.touches[0].clientY-d.y0;d.dx=e.touches[0].clientX-d.x0;
    if(!d.axis){if(Math.abs(d.dy)<7&&Math.abs(d.dx)<7)return;d.axis=Math.abs(d.dy)>=Math.abs(d.dx)?"y":"x";}
    if(d.axis==="x"){if(!d.head)d=null;return;}
    if(!d.head&&sh.dataset.snap==="full"&&d.dy<0){d=null;return;}   /* contenuto: si scorre */
    e.preventDefault();
    const y=Math.min(d.H.full-d.H.peek+40,Math.max(0,d.base+d.dy));
    sh.style.transition="none";sh.style.transform="translateY("+y+"px)";
    $("#mapCol").style.setProperty("--sheet-vis",(d.H.full-y)+"px");
  },{passive:false});
  sh.addEventListener("touchend",()=>{
    if(!d)return;const g=d;d=null;sh.style.transition="";
    if(g.axis==="x"){if(Math.abs(g.dx)>60){const [di,i]=sheetStop(),k=i+(g.dx<0?1:-1);if(k>=0&&k<state.plan.days[di].stops.length)selectStop(di,k,{pan:true,from:"sheet"});}return;}
    if(g.axis!=="y")return;
    const vis=g.H.full-Math.max(0,g.base+g.dy),v=g.dy/Math.max(1,Date.now()-g.t0),order=["peek","half","full"];
    let cur=order.indexOf(sh.dataset.snap);
    if(v<-.45)cur=Math.min(2,cur+1);else if(v>.45)cur=Math.max(0,cur-1);
    else cur=order.map((k,j)=>[Math.abs(g.H[k]-vis),j]).sort((a,b)=>a[0]-b[0])[0][1];
    setSnap(order[cur]);
  });
  window.addEventListener("resize",()=>{if(mapModeOn())applySnap();syncDaysFade();},{passive:true});
  /* pannello non del tutto aperto: il contenuto non deve scorrere sotto. Se ci si arriva con la tastiera
     (Tab su un elemento ancora nascosto) il pannello si apre del tutto, così l'elemento è visibile */
  const sc=$("#msScroll");
  sc.addEventListener("scroll",()=>{
    if(isDesk()||!mapModeOn()||sh.dataset.snap==="full"||sc.scrollTop===0)return;
    if(sc.contains(document.activeElement)){setSnap("full");requestAnimationFrame(()=>document.activeElement.scrollIntoView({block:"nearest"}));}
    else sc.scrollTop=0;
  },{passive:true});
  sc.addEventListener("focusin",e=>{
    if(isDesk()||!mapModeOn()||sh.dataset.snap==="full")return;
    const r=e.target.getBoundingClientRect();
    if(r.bottom>window.innerHeight-4)setSnap("full");
  });
  $("#mapDays").addEventListener("scroll",syncDaysFade,{passive:true});
}
/* giornate in alto sulla mappa: sfumatura sul lato dove ce ne sono altre da scorrere */
function syncDaysFade(){
  const d=$("#mapDays");if(!d)return;
  d.classList.toggle("more-r",d.scrollLeft+d.clientWidth<d.scrollWidth-4);
  d.classList.toggle("more-l",d.scrollLeft>4);
}
/* ---------- La mia posizione: solo dopo il consenso del browser, mai salvata né inviata ---------- */
let geoWatch=null;
function toggleLocate(){
  if(geoWatch!==null){stopLocate();return;}
  if(!navigator.geolocation||!state.map||!window.L){toast(t("map.locNone"));return;}
  const b=$("#mapLocate");b.classList.add("busy");let first=true;
  geoWatch=navigator.geolocation.watchPosition(pos=>{
    if(!state.map)return;
    b.classList.remove("busy");b.setAttribute("aria-pressed","true");
    const ll=L.latLng(pos.coords.latitude,pos.coords.longitude),acc=Math.min(pos.coords.accuracy||30,1500);
    if(!state.meDot){
      state.meAcc=L.circle(ll,{radius:acc,className:"vm-acc",interactive:false,weight:1}).addTo(state.map);
      state.meDot=L.marker(ll,{icon:L.divIcon({className:"vm-me",html:"<span></span>",iconSize:[24,24],iconAnchor:[12,12]}),interactive:false,keyboard:false,zIndexOffset:3000}).addTo(state.map);
    }else{state.meDot.setLatLng(ll);state.meAcc.setLatLng(ll).setRadius(acc);}
    if(first){
      first=false;
      const area=state.map.options.maxBounds||L.latLngBounds([41.65,12.2],[42.15,12.8]);
      if(!area.contains(ll)){toast(t("map.locFar"));return;}
      flyToPoint(ll,16);
    }
  },err=>{stopLocate();toast(t(err&&err.code===1?"map.locDenied":"map.locNone"));},{enableHighAccuracy:true,maximumAge:15000,timeout:20000});
}
function stopLocate(){
  if(geoWatch!==null&&navigator.geolocation){navigator.geolocation.clearWatch(geoWatch);}
  geoWatch=null;
  if(state.meDot){state.meDot.remove();state.meAcc.remove();state.meDot=state.meAcc=null;}
  const b=$("#mapLocate");if(b){b.classList.remove("busy");b.setAttribute("aria-pressed","false");}
}

/* ==========================================================================
   MAPPA (Leaflet, tasselli OpenStreetMap)
   La libreria (≈150 KB) si scarica solo quando serve: all'inizio del quiz o all'apertura di un itinerario.
   ========================================================================== */
let leafletP=null,mapStyle=null;
function loadLeaflet(){
  if(window.L)return Promise.resolve(true);
  if(leafletP)return leafletP;
  leafletP=new Promise(res=>{
    const css=el("link",{rel:"stylesheet",href:"js/vendor/leaflet/leaflet.css"});
    document.head.insertBefore(css,document.querySelector('link[rel="stylesheet"]'));   /* prima di style.css: i nostri stili restano prioritari */
    const sc=el("script",{src:"js/vendor/leaflet/leaflet.js"});
    /* prototipo Protomaps: dopo Leaflet si carica il motore dei tasselli vettoriali (se manca, si torna a OSM) */
    sc.onload=()=>{
      if(!window.L)return res(false);
      /* stile e sorgente della mappa vettoriale: modulo caricato solo qui (non pesa su home e quiz) */
      const pm=el("script",{src:"js/vendor/protomaps-leaflet/protomaps-leaflet.js"});
      pm.onload=()=>import("./map-style.js").then(m=>{mapStyle=m;},()=>{}).then(()=>res(true));
      pm.onerror=()=>res(true);
      document.head.append(pm);
    };
    sc.onerror=()=>{leafletP=null;sc.remove();res(false);};
    document.head.append(sc);
  });
  return leafletP;
}
/* margini interni per non coprire le tappe con i controlli (in alto a destra) e con «Sposta la mappa» (in alto a sinistra) */
const fitPad=()=>{const P=mapPads();return {paddingTopLeft:[P.l,P.t],paddingBottomRight:[P.r,P.b],maxZoom:16};};   /* margini per pulsanti, giornate e carosello */
function initMap(){
  const mapEl=$("#map");
  if(state.map)return;
  if(window.L&&mapEl.dataset.failed){delete mapEl.dataset.failed;mapEl.replaceChildren();mapEl.style.height="";mapEl.style.minHeight="";}   /* la rete è tornata: si riprova */
  if(mapEl.dataset.failed)return;
  if(!window.L){
    mapEl.dataset.failed="1";
    mapEl.replaceChildren(el("div",{class:"map-fallback","data-i18n":"map.failed",text:t("map.failed")}));
    mapEl.style.height="auto";mapEl.style.minHeight="0";
    return;
  }
  /* La mappa ha una schermata tutta sua (smartphone) o una colonna fissa (computer): si trascina sempre con un dito. */
  const S=mapStyle;
  const vector=!!(window.protomapsL&&S&&S.canDecompress());
  const bb=a=>L.latLngBounds([a.south,a.west],[a.north,a.east]);
  state.map=L.map(mapEl,{scrollWheelZoom:false,
    /* mappa vettoriale: si resta dentro l'area dei dati (niente sfondo vuoto) */
    ...(vector?{minZoom:S.MAP_MIN_ZOOM,maxBounds:bb(S.TILE_AREA_DETAIL),maxBoundsViscosity:1}:{}),dragging:true,touchZoom:true,tap:false,zoomControl:false,bounceAtZoomLimits:false,
    zoomAnimation:!reduceMotion(),fadeAnimation:!reduceMotion(),markerZoomAnimation:!reduceMotion()}).setView([41.9028,12.4964],12);
  state.map.attributionControl.setPrefix(false);
  /* Prototipo: tasselli vettoriali Protomaps ospitati con il sito (tiles/: tutta l'area dei 77 luoghi, zoom 12–15;
     oltre il 15 si ingrandiscono i vettori). Se il motore non è disponibile o il browser non sa decomprimere
     (DecompressionStream: Safari 16.4+, Chrome 80+, Firefox 113+): tasselli pubblici OSM come prima.
     Caricamento progressivo: solo i tasselli della zona visibile, nessun tassello durante le animazioni di zoom,
     e il livello si aggiunge solo quando la mappa è vicina allo schermo e già inquadrata sulla giornata. */
  const tileFailed=()=>{
    /* senza connessione: avviso chiaro, la mappa mostra solo le zone già consultate */
    if(!navigator.onLine){mapNotice("map.offline");return;}
    if(state.tileOk||state.tileWarned)return;
    state.tileWarned=true;setTimeout(()=>{if(!state.tileOk)mapNotice("map.notice");},4000);
  };
  const tiles=vector
    ?protomapsL.leafletLayer({url:S.tileSource(S.TILE_URL,{onError:tileFailed}),maxDataZoom:S.TILE_MAX_DATA_ZOOM,minZoom:S.MAP_MIN_ZOOM,maxZoom:19,bounds:bb(S.TILE_AREA_WIDE),
        updateWhenZooming:false,keepBuffer:1,...S.mapRules(protomapsL),attribution:S.ATTRIBUTION})
    :L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'});
  mapEl.classList.toggle("map-vector",vector);
  track("map_view",{kind:vector?"vector":"raster"});
  state.tiles=tiles;
  if(!vector)tiles.addTo(state.map);
  tiles.on("tileload",()=>{state.tileOk=true;});
  /* connessione tornata dopo un periodo offline: si richiedono di nuovo i tasselli mancanti */
  window.addEventListener("online",()=>{if(!state.tiles)return;state.tileWarned=false;mapNotice(null);if(state.map.hasLayer(state.tiles))state.tiles.redraw();});
  tiles.on("tileerror",tileFailed);
  $("#mapCtrl").hidden=false;
  $("#mapZoomIn").onclick=()=>state.map.zoomIn();
  $("#mapZoomOut").onclick=()=>state.map.zoomOut();
  $("#mapFit").onclick=()=>fitDay(true);
  $("#mapLocate").onclick=toggleLocate;
  state.map.on("zoomend",declutter);
  window.addEventListener("resize",()=>{if(state.map){state.map.invalidateSize();declutter();}},{passive:true});
}
/* Tappe molto vicine (es. Vittoriano e Campidoglio): i numeri vengono allontanati quanto basta per non sovrapporsi
   (rilassamento a coppie, partendo dalle posizioni vere); un punto sottile resta sulla posizione vera.
   Ricalcolato a ogni livello di zoom. */
function declutter(){
  const l=state.mapLayers[state.active];if(!state.map||!l)return;
  const MIN=44,O=l.markers.map(m=>state.map.latLngToContainerPoint(m.getLatLng())),P=O.map(p=>({x:p.x,y:p.y}));
  for(let it=0;it<40;it++){
    let moved=false;
    for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++){
      let dx=P[j].x-P[i].x,dy=P[j].y-P[i].y,d=Math.hypot(dx,dy);
      if(d>=MIN)continue;
      if(d<0.01){const a=(i+j)*2.39996;dx=Math.cos(a);dy=Math.sin(a);d=1;}   /* stessa posizione: direzione fissa e ripetibile */
      const push=(MIN-d)/2+0.5,ux=dx/d,uy=dy/d;
      P[i].x-=ux*push;P[i].y-=uy*push;P[j].x+=ux*push;P[j].y+=uy*push;moved=true;
    }
    if(!moved)break;
  }
  l.markers.forEach((m,i)=>{
    const e=m.getElement();if(!e)return;
    const dx=P[i].x-O[i].x,dy=P[i].y-O[i].y,shifted=Math.hypot(dx,dy)>0.5;
    e.querySelector(".vm-pin").style.transform=shifted?"translate("+dx.toFixed(1)+"px,"+dy.toFixed(1)+"px)":"";
    e.classList.toggle("vm-shifted",shifted);
  });
}
function fitDay(animate){
  const l=state.mapLayers[state.active];if(!state.map||!l)return;
  const pts=state.mapAll?state.mapLayers.flatMap(x=>x.pts):l.pts;
  const anim=!!animate&&!reduceMotion(),opt={...fitPad()};
  if(pts.length===1)state.map.setView(pts[0],16,{animate:anim});
  else if(anim)state.map.flyToBounds(pts,{...opt,duration:.7});
  else state.map.fitBounds(pts,{...opt,animate:false});
  declutter();
}
/* margini della zona di mappa libera: sotto la barra in alto, sopra il pannello (smartphone), a destra del pannello (computer) */
function mapPads(){
  const mapEl=$("#map");
  if(!mapModeOn())return isDesk()?{t:40,b:48,l:40,r:80}:{t:84,b:150,l:28,r:72};
  const m=mapEl.getBoundingClientRect();
  if(isDesk()){const pnl=$("#mapSheet").getBoundingClientRect();return {t:96,b:40,l:Math.max(40,pnl.right-m.left+36),r:84};}
  const top=$(".map-top").getBoundingClientRect().bottom-m.top+18;
  return {t:Math.max(70,top),b:sheetVis()+24,l:24,r:72};
}
/* vola verso un punto lasciandolo al centro della zona libera */
function flyToPoint(ll,zMin){
  const m=state.map;if(!m||!$("#map").offsetWidth)return;
  const P=mapPads(),z=Math.min(17,Math.max(m.getZoom(),zMin||15));
  const c=m.unproject(m.project(ll,z).subtract(L.point((P.l-P.r)/2,(P.t-P.b)/2)),z);
  if(reduceMotion())m.setView(c,z,{animate:false});else m.flyTo(c,z,{duration:.6,easeLinearity:.3});
}
function flyToStop(di,i){const l=state.mapLayers&&state.mapLayers[di];if(l&&l.markers[i])flyToPoint(l.markers[i].getLatLng(),15);}
/* avviso sotto la mappa: testo secondo il caso (rete assente / tasselli non caricati); null = nascosto */
function mapNotice(key){
  const n=$("#mapNotice");if(!n)return;
  if(!key){n.hidden=true;return;}
  const p=n.querySelector("[data-i18n]")||n;p.setAttribute("data-i18n",key);p.textContent=t(key);n.hidden=false;
  if(key==="map.offline")track("map_offline");
}
/* il livello dei tasselli entra in mappa solo quando la mappa è vicina allo schermo (600 px, circa mezzo schermo
   prima che appaia) ed è già inquadrata sulla giornata: nessun tassello per una mappa che non si guarda */
let tileIO=null;
function attachTiles(){
  if(!state.tiles||state.map.hasLayer(state.tiles))return;
  const mapEl=$("#map");
  if(!("IntersectionObserver" in window)){state.tiles.addTo(state.map);return;}
  if(tileIO)return;
  tileIO=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){tileIO.disconnect();tileIO=null;state.tiles.addTo(state.map);}},{rootMargin:"600px 0px"});
  tileIO.observe(mapEl);
}
function buildMapLayers(){
  state.mapLayers=[];
  if(!state.map)return;
  /* tappe numerate e, sotto, una linea sottile tratteggiata che le unisce nell'ordine di visita: è in linea d'aria
     (lo dice la didascalia della mappa), non un percorso a piedi; per quello c'è «Indicazioni» in ogni tappa */
  state.plan.days.forEach((day,di)=>{
    const group=L.layerGroup(),markers=[],pts=[];
    if(day.stops.length>1)group.addLayer(L.polyline(day.stops.map(p=>[p.lat,p.lng]),{className:"vm-route",weight:3,dashArray:"1 9",lineCap:"round",interactive:false,smoothFactor:1}));
    day.stops.forEach((p,i)=>{
      const m=L.marker([p.lat,p.lng],{keyboard:true,riseOnHover:true,
        icon:L.divIcon({className:"vm",html:'<span class="vm-pin" aria-hidden="true"><span class="vm-n">'+(i+1)+'</span><span class="vm-ok">'+CHECK_SVG+'</span></span><span class="vm-lbl" lang="it" aria-hidden="true" data-name="'+escHtml(p.name)+'"></span>',iconSize:[44,44],iconAnchor:[22,22]})});
      /* marker come pulsante accessibile: nome letto dagli screen reader, Invio o clic per selezionare */
      m.on("add",()=>{const e=m.getElement();if(!e)return;e.setAttribute("role","button");
        if(!e.dataset.keys){e.dataset.keys="1";e.addEventListener("keydown",ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();markerTap(di,i);}});}e.setAttribute("aria-label",t("map.markerAria",{n:i+1,name:p.name}));e.removeAttribute("title");
        markMarkers();});
      m.on("click",()=>markerTap(di,i));
      group.addLayer(m);markers.push(m);pts.push([p.lat,p.lng]);
    });
    state.mapLayers.push({group,markers,pts});
  });
}
/* tocco su un numero: su smartphone la tappa va in primo piano nel carosello; su computer si apre la scheda di lato */
/* tocco su un numero: con la mappa a schermo intero la tappa va nel pannello e la mappa la inquadra;
   nella colonna della mappa accanto all'itinerario (computer) si apre la scheda di lato */
function markerTap(di,i){
  if(mapModeOn())selectStop(di,i,{pan:true,from:"marker"});
  else openStop(di,i);
}
const mapModeOn=()=>{const r=$("#results");return !!r&&r.classList.contains("map-mode");};
function markMarkers(){
  if(!state.mapLayers)return;
  state.mapLayers.forEach((l,di)=>{
    if(!l)return;
    const act=di===state.active,cur=state.cur?state.cur[di]:-1,sel=act&&state.selected&&state.selected[0]===di?state.selected[1]:-1;
    l.markers.forEach((m,k)=>{const e=m.getElement();if(!e)return;
      e.classList.toggle("is-active",k===sel);e.classList.toggle("is-current",k===cur&&act);e.classList.toggle("is-visited",isVisited(di,k));e.classList.toggle("is-other",!act);
      m.setZIndexOffset(k===sel?1000:(k===cur&&act)?500:act?100:0);});
  });
}
let shownLayer=null;
/* colori delle giornate quando si guarda tutto il viaggio (una giornata da sola resta in petrolio) */
const DAY_COLORS=["#005064","#24828C","#A87322","#56743F","#7A4E6B","#3E5C78","#A2553A"];
let shownAll=false;
function updateMap({animate=false}={}){
  if(!state.map)return;
  const all=!!state.mapAll;
  /* tutto il viaggio già mostrato: cambia solo la giornata attiva (niente nuova caduta dei numeri) */
  if(all&&shownAll&&!animate){markMarkers();return;}
  state.mapLayers.forEach(l=>{if(l&&state.map.hasLayer(l.group))state.map.removeLayer(l.group);});
  shownLayer=null;shownAll=all;
  const show=all?state.mapLayers.map((l,di)=>[l,di]):[[state.mapLayers[state.active],state.active]];
  if(!show[0]||!show[0][0])return;
  show.forEach(([l,di])=>{
    l.group.addTo(state.map);
    const col=all?DAY_COLORS[di%DAY_COLORS.length]:DAY_COLORS[0];
    l.group.eachLayer(x=>{if(x.setStyle)x.setStyle({color:col});});
    l.markers.forEach(m=>{const e=m.getElement();if(e){if(all)e.style.setProperty("--dc",col);else e.style.removeProperty("--dc");}});
  });
  shownLayer=state.mapLayers[state.active].group;
  $("#mapCol").classList.toggle("all-days",all);
  /* i numeri della giornata cadono sulla mappa uno dopo l'altro */
  if(!reduceMotion())requestAnimationFrame(()=>show.forEach(([l,di])=>l.markers.forEach((m,k)=>{const e=m.getElement();if(!e)return;e.style.setProperty("--d",((all?di*90:0)+k*70)+"ms");e.classList.remove("vm-drop");void e.offsetWidth;e.classList.add("vm-drop");})));
  state.map.invalidateSize();
  if(!$("#map").offsetWidth)state.mapNeedsFit=true;   /* mappa nascosta: si inquadra quando diventa visibile */
  fitDay(animate);
  attachTiles();markMarkers();
}
function setMapAll(on){
  state.mapAll=!!on;
  syncMapDays();updateMap({animate:true});renderMapSheet();
  const b=$('#mapDays [data-day="all"]');if(b&&b.scrollIntoView)b.scrollIntoView({block:"nearest",inline:"nearest",behavior:reduceMotion()?"auto":"smooth"});
}
function syncMapDays(){
  $$("#mapDays .md-btn").forEach(b=>{const k=b.dataset.day;b.setAttribute("aria-pressed",String(k==="all"?!!state.mapAll:!state.mapAll&&+k===state.active));});
  requestAnimationFrame(syncDaysFade);
}
/* Tappa selezionata: numero evidenziato sulla mappa, scheda dell'elenco e pannello della mappa allineati. */
function selectStop(di,i,{pan,from}={}){
  if(di!==state.active)showDay(di);
  state.selected=[di,i];
  markMarkers();
  $$(".stop.is-active").forEach(c=>c.classList.remove("is-active"));
  const c=$("#stop-"+di+"-"+(i+1));if(c)c.classList.add("is-active");
  if(from==="marker"&&isDesk()&&c&&!mapModeOn())scrollToEl(c,"center");
  if(mapModeOn()){renderMapSheet();if(pan)flyToStop(di,i);return;}
  if(pan&&state.map&&state.mapLayers[di]&&$("#map").offsetWidth){
    const ll=state.mapLayers[di].markers[i].getLatLng();
    if(!state.map.getBounds().pad(-0.2).contains(ll))state.map.panTo(ll,{animate:!reduceMotion()});
  }
}
/* Mappa pronta (libreria scaricata): costruisce i livelli dell'itinerario mostrato. */
function mountMap(){
  return loadLeaflet().then(()=>{
    if(!state.plan)return;
    initMap();buildMapLayers();updateMap();
    mountTripMap();
  });
}
/* ---------- Mappa del viaggio nel riepilogo (smartphone e tablet) ----------
   Prima qui c'era uno schema disegnato (cerchi numerati su fondo chiaro, nessuna cartografia): la mappa vera era solo
   nella schermata «Mappa». Ora il riepilogo ha una mappa Leaflet vera, con gli stessi tasselli della mappa grande.
   Causa tipica delle mappe bianche: la mappa creata quando il riquadro è nascosto o ancora senza misure (il riepilogo
   si prepara prima di essere mostrato). Qui la mappa nasce solo quando il riquadro ha misure reali (ResizeObserver),
   e a ogni cambio di misura si aggiorna e si inquadra di nuovo: niente tasselli calcolati su un riquadro di 0 px.
   Su computer la mappa è già nella colonna accanto all'elenco: lì questo riquadro non c'è. */
const TM={map:null,tiles:null,group:null,ro:null,all:false,size:"",fitted:""};
function mountTripMap(){
  const box=$("#tmapCanvas");if(!box||!state.plan||!window.L)return;
  if(!TM.ro&&"ResizeObserver" in window){
    TM.ro=new ResizeObserver(()=>{const w=box.clientWidth,h=box.clientHeight,k=w+"x"+h;if(!w||!h||k===TM.size)return;TM.size=k;
      if(!TM.map)createTripMap();else{TM.map.invalidateSize({pan:false});fitTripMap();}});
    TM.ro.observe(box);
  }
  if(!TM.map&&box.clientWidth&&box.clientHeight)createTripMap();
  else drawTripMap();
}
function createTripMap(){
  const box=$("#tmapCanvas");if(TM.map||!window.L||!state.plan)return;
  const S=mapStyle,vector=!!(window.protomapsL&&S&&S.canDecompress());
  const bb=a=>L.latLngBounds([a.south,a.west],[a.north,a.east]);
  const touch=window.matchMedia("(pointer:coarse)").matches;
  /* con il dito la pagina continua a scorrere: si tocca una tappa per la scheda o la mappa per aprirla a tutto schermo */
  TM.map=L.map(box,{zoomControl:false,attributionControl:true,dragging:!touch,touchZoom:false,scrollWheelZoom:false,doubleClickZoom:!touch,boxZoom:false,keyboard:false,tap:false,
    ...(vector?{minZoom:S.MAP_MIN_ZOOM,maxBounds:bb(S.TILE_AREA_DETAIL),maxBoundsViscosity:1}:{}),
    zoomAnimation:!reduceMotion(),fadeAnimation:!reduceMotion(),markerZoomAnimation:!reduceMotion()}).setView([41.8986,12.4769],14);
  TM.map.attributionControl.setPrefix(false);
  /* i tasselli si chiedono solo dopo l'inquadratura sulle tappe (drawTripMap): nessuna richiesta per la vista iniziale */
  /* connessione tornata: di nuovo la mappa completa */
  window.addEventListener("online",()=>{if(TM.map&&TM.area)tripTiles(null);});
  /* tocco sulla mappa (non su una tappa): la mappa a tutto schermo, con il pannello delle tappe */
  TM.map.on("click",()=>openMapView());
  drawTripMap();
}
/* Senza rete, con il viaggio scaricato: l'area salvata dal download (tappe ± 0,015°, lo stesso margine di js/offline.js).
   La mappa chiede tasselli solo lì (nessuna richiesta che fallirebbe) e la segna con un riquadro. Altrimenti null. */
function tmOfflineArea(){
  if(navigator.onLine||!state.savedId||!state.plan)return null;
  let rec=null;try{rec=(JSON.parse(localStorage.getItem("vivi-roma:offline:v1")||"{}")||{})[state.savedId];}catch(e){}
  if(!rec||!rec.ok)return null;
  const st=state.plan.days.flatMap(d=>d.stops),P=0.015,la=st.map(p=>p.lat),ln=st.map(p=>p.lng);
  return L.latLngBounds([Math.min(...la)-P,Math.min(...ln)-P],[Math.max(...la)+P,Math.max(...ln)+P]);
}
/* livello dei tasselli della mappa del riepilogo (ricreato quando cambia l'area disponibile) */
function tripTiles(area){
  const S=mapStyle,vector=!!(window.protomapsL&&S&&S.canDecompress()),box=$("#tmapCanvas"),note=$("#tmapNote");
  const bb=a=>L.latLngBounds([a.south,a.west],[a.north,a.east]);
  const detail=vector?bb(S.TILE_AREA_DETAIL):null;
  /* tasselli richiesti solo dentro l'area dei dati di dettaglio (zoom 12–15) e, senza rete, dentro l'area scaricata */
  /* un soffio all'interno (≈20 m): i tasselli che toccano appena il bordo non vengono chiesti */
  const inset=x=>x&&L.latLngBounds([x.getSouth()+2e-4,x.getWest()+2e-4],[x.getNorth()-2e-4,x.getEast()-2e-4]);
  const bounds0=area&&detail?L.latLngBounds([Math.max(area.getSouth(),detail.getSouth()),Math.max(area.getWest(),detail.getWest())],[Math.min(area.getNorth(),detail.getNorth()),Math.min(area.getEast(),detail.getEast())]):area||detail;
  const bounds=inset(bounds0);
  const failed=()=>{$("#tripMap").classList.add("tm-ready");if(!note||TM.area)return;note.textContent=t(navigator.onLine?"map.notice":"map.offline");note.hidden=false;};
  if(TM.tiles){TM.map.removeLayer(TM.tiles);TM.tiles=null;}
  if(TM.areaRect){TM.map.removeLayer(TM.areaRect);TM.areaRect=null;}
  TM.area=area;
  TM.tiles=vector
    ?protomapsL.leafletLayer({url:S.tileSource(S.TILE_URL,{onError:failed}),maxDataZoom:S.TILE_MAX_DATA_ZOOM,minZoom:S.MAP_MIN_ZOOM,maxZoom:19,bounds,
        updateWhenZooming:false,keepBuffer:1,...S.mapRules(protomapsL),attribution:S.ATTRIBUTION})
    :L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,...(area?{bounds:area}:{}),attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'});
  box.classList.toggle("map-vector",vector);
  TM.tiles.on("tileload",()=>{$("#tripMap").classList.add("tm-ready");});
  TM.tiles.on("tileerror",failed);
  TM.tiles.addTo(TM.map);
  if(area){
    TM.areaRect=L.rectangle(area,{className:"tm-area",fill:false,weight:1.5,dashArray:"6 6",interactive:false}).addTo(TM.map);
    if(note){note.textContent=t("tmap.offArea");note.hidden=false;}
  }else if(note&&note.textContent===t("tmap.offArea"))note.hidden=true;
}
/* tappe della giornata mostrata (o di tutto il viaggio): numeri nell'ordine di visita, linea tratteggiata in linea d'aria */
function drawTripMap(){
  if(!TM.map||!state.plan)return;
  const days=state.plan.days,all=TM.all&&days.length>1;
  renderTripMapHead();
  if(TM.group)TM.map.removeLayer(TM.group);
  const g=L.featureGroup(),pts=[];
  (all?days.map((d,di)=>[d,di]):[[days[state.active],state.active]]).forEach(([d,di])=>{
    if(!d)return;
    const col=all?DAY_COLORS[di%DAY_COLORS.length]:DAY_COLORS[0];
    if(d.stops.length>1)g.addLayer(L.polyline(d.stops.map(p=>[p.lat,p.lng]),{className:"tm-route",color:col,weight:3.5,opacity:.95,dashArray:"1 9",lineCap:"round",interactive:false}));
    d.stops.forEach((p,i)=>{
      const vis=isVisited(di,i),cur=di===state.active&&state.cur&&state.cur[di]===i;
      const m=L.marker([p.lat,p.lng],{keyboard:false,riseOnHover:true,icon:L.divIcon({className:"tm-mk"+(vis?" is-visited":"")+(cur?" is-current":""),iconSize:[36,36],iconAnchor:[18,18],
        html:'<span class="tm-n" style="--dc:'+col+'" aria-hidden="true">'+(i+1)+'</span>'})});
      m.on("add",()=>{const e=m.getElement();if(!e)return;e.setAttribute("role","button");e.tabIndex=0;e.setAttribute("aria-label",t("map.markerAria",{n:i+1,name:p.name})+(all?" · "+t("res.day",{n:di+1}):""));
        e.addEventListener("keydown",ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();openStop(di,i);}});});
      m.on("click",ev=>{L.DomEvent.stopPropagation(ev);openStop(di,i);});
      g.addLayer(m);pts.push([p.lat,p.lng]);
    });
  });
  TM.group=g.addTo(TM.map);TM.pts=pts;TM.fitted="";
  fitTripMap();
  /* tasselli dopo l'inquadratura; di nuovo se cambia l'area disponibile (altro viaggio, rete persa o tornata) */
  const ar=tmOfflineArea();if(!TM.tiles||!!ar!==!!TM.area||ar&&!ar.equals(TM.area))tripTiles(ar);
}
function fitTripMap(){
  if(!TM.map||!TM.pts||!TM.pts.length)return;
  const box=$("#tmapCanvas");if(!box.clientWidth)return;
  if(TM.pts.length===1)TM.map.setView(TM.pts[0],16,{animate:false});
  else TM.map.fitBounds(TM.pts,{padding:[40,40],maxZoom:16,animate:false});
}
function renderTripMapHead(){
  const days=state.plan.days,all=TM.all&&days.length>1,d=days[state.active];
  const h=$("#tmapTitle");if(h)h.textContent=all?t("map.all"):(days.length>1?t("res.day",{n:state.active+1})+" · ":"")+dayTitle(d);
  const n=$("#tmapCount");if(n)n.textContent=t("res.stops",{n:all?days.reduce((s,x)=>s+x.stops.length,0):d.stops.length});
  const box=$("#tmapDays");if(!box)return;
  box.hidden=days.length<2;if(days.length<2){box.replaceChildren();return;}
  const b=(k,txt,on,fn,col)=>el("button",{type:"button",class:"tm-day","aria-pressed":String(on),onclick:fn},col?el("i",{class:"md-dot","aria-hidden":"true",style:"--dc:"+col}):null,el("span",{text:txt}));
  box.replaceChildren(...days.map((x,i)=>b(i,t("res.day",{n:i+1}),!all&&i===state.active,()=>{TM.all=false;if(i!==state.active)showDay(i);else drawTripMap();},DAY_COLORS[i%DAY_COLORS.length])),
    b("all",t("map.all"),all,()=>{TM.all=true;drawTripMap();}));
}

/* ==========================================================================
   ESPLORA: i 77 luoghi del catalogo. Temi con foto, ricerca, filtro «ingresso libero»; ogni luogo apre la sua
   scheda completa (racconto, informazioni pratiche, audioguida). Solo dati del catalogo, nessun luogo escluso.
   ========================================================================== */
const EX_THEMES=[["all","navona","sparkle"],["iconic","trevi","star"],["history","cat-history","column"],["art","cat-art","frame"],
  ["religious","cat-religious","dome"],["romantic","cat-romantic","heart"],["nature","cat-nature","leaf"],["food","cat-food","utensils"],
  ["hidden","cat-hidden","compass"],["night","castel","moon"],["family","bioparco","smile"]];
const ex={q:"",theme:"all",free:false,built:false,lang:""};
const exLabel=k=>k==="all"?t("ex.all"):k==="iconic"?t("ex.iconic"):k==="family"?t("ex.family"):interestLabel(k);
const exNorm=x=>String(x||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
function exList(){
  const q=exNorm(ex.q).trim();
  return PLACES.filter(p=>(ex.theme==="all"||p.cats.includes(ex.theme))&&(!ex.free||p.fee==="free")&&
    (!q||[p.name,p.area,areaText(p.area),stopCat(p)].some(v=>exNorm(v).includes(q))));
}
/* ordine: prima i luoghi simbolo, poi alfabetico (la scelta del tema o la ricerca non cambia la regola) */
const exSort=(a,b)=>(b.cats.includes("iconic")-a.cats.includes("iconic"))||((b.must?1:0)-(a.must?1:0))||a.name.localeCompare(b.name,"it");
function buildExplore(){
  const rail=$("#exThemes");if(!rail)return;
  rail.replaceChildren(...EX_THEMES.map(([k,ph,ic])=>{
    const n=k==="all"?PLACES.length:PLACES.filter(p=>p.cats.includes(k)).length;
    const media=el("span",{class:"ext-ph","aria-hidden":"true"});
    if(PHOTOS[ph])lazyLoad(media,()=>placePhoto(media,PHOTOS[ph],"",300));
    return el("button",{type:"button",class:"ex-theme","data-theme":k,"aria-pressed":String(ex.theme===k),onclick:()=>setExTheme(k)},
      media,el("span",{class:"ext-txt"},el("span",{class:"ext-ico","aria-hidden":"true"},icon(ic)),el("strong",{text:exLabel(k)}),el("small",{text:t("ex.count",{n})})));
  }));
  ex.built=true;ex.lang=getLang();
}
function setExTheme(k){
  ex.theme=k;
  $$("#exThemes .ex-theme").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.theme===k)));
  const b=$('#exThemes [data-theme="'+k+'"]');if(b&&b.scrollIntoView)b.scrollIntoView({block:"nearest",inline:"center",behavior:reduceMotion()?"auto":"smooth"});
  renderExGrid(true);
}
function renderExplore(){
  if(!$("#exGrid"))return;
  if(!ex.built||ex.lang!==getLang())buildExplore();
  renderExGrid(false);
}
function exCard(p,k){
  const ph=PHOTOS[p.id],main=p.cats.find(c=>CAT_ICON[c]&&c!=="iconic")||"star",cat=stopCat(p);
  const media=el("span",{class:"exc-ph","aria-hidden":"true"},el("span",{class:"exc-ico"},icon(CAT_ICON[main])));
  const feat=k===0&&!ex.q;
  if(ph)lazyLoad(media,()=>placePhoto(media,ph,"",feat?900:480));
  return el("li",{class:"ex-item"+(feat?" ex-feat":""),style:"--i:"+Math.min(k,12)},
    el("button",{type:"button",class:"ex-card",onclick:()=>openPlace(p.id)},
      media,
      el("span",{class:"exc-body"},
        cat?el("span",{class:"exc-cat"},el("span",{text:cat})):null,
        el("strong",{class:"exc-name",lang:"it",text:p.name}),
        el("span",{class:"exc-meta",text:areaText(p.area)+(p.time?" · "+p.time.replace(/ /g,"\u00a0").replace(/–/g,"\u2060–\u2060"):"")}),
        el("span",{class:"exc-tags"},
          closedToday(p)?el("span",{class:"exc-tag exc-shut"},icon("closed"),el("span",{text:t("ex.shutToday")})):null,
          p.fee==="free"?el("span",{class:"exc-tag exc-free"},el("span",{text:t("ex.freeTag")})):null,
          p.booking==="required"?el("span",{class:"exc-tag"},icon("ticket"),el("span",{text:t("ex.bookTag")})):null))));
}
function renderExGrid(anim){
  const list=exList().sort(exSort),grid=$("#exGrid");
  grid.replaceChildren(...list.map(exCard));
  grid.classList.toggle("ex-anim",!!anim&&!reduceMotion());
  if(anim&&!reduceMotion()){void grid.offsetWidth;}
  const filt=ex.theme!=="all"||ex.free||ex.q.trim();
  $("#exCount").textContent=filt?t("ex.found",{n:list.length,total:PLACES.length}):t("ex.total",{n:PLACES.length});
  $("#exEmpty").hidden=list.length>0;
  $("#exReset").hidden=!filt;
  $("#exFree").setAttribute("aria-pressed",String(ex.free));
}
/* Home: la prima giornata del viaggio di esempio, con gli stessi orari che si vedono aprendolo */
function buildHomeDay(){
  const box=$("#homeDay");if(!box)return;
  if(!samplePlan)samplePlan=applyExtra(buildItinerary(engineAnswers(SAMPLE)),null);
  const day=samplePlan.days[0],T=dayTimes(timeStops(day),{}),rows=[];
  day.stops.forEach((p,i)=>{
    if(i)rows.push(el("li",{class:"hd-leg"},icon(p.transit?"route":"walk"),el("span",{text:t("time.leg",{min:Math.max(5,Math.round(legMins(p.legKm,p.transit)/5)*5)})})));
    const ph=el("span",{class:"hd-ph","aria-hidden":"true"});if(PHOTOS[p.id])lazyLoad(ph,()=>placePhoto(ph,PHOTOS[p.id],"",160));
    rows.push(el("li",{class:"hd-stop"},el("span",{class:"hd-time",text:hhmm(T.stops[i].at)}),ph,
      el("span",{class:"hd-txt"},el("strong",{lang:"it",text:p.name}),el("small",{text:t("prog.visit",{time:p.time})}))));
    if(T.pause&&T.pause.i===i&&i<day.stops.length-1)rows.push(el("li",{class:"hd-leg hd-pause"},icon("utensils"),el("span",{text:t("hd.lunch",{time:hhmm(T.pause.at)})})));
  });
  box.replaceChildren(el("ol",{class:"hd-list"},rows),
    el("div",{class:"hd-act"},
      el("a",{class:"btn btn-red",href:"#crea",onclick:e=>{e.preventDefault();navigate("crea");}},t("hd.cta")),
      el("button",{type:"button",class:"btn btn-line",onclick:openSample},t("hd.open"))));
}
/* Home: foto delle tre esperienze e «Luoghi da scoprire» (classici e angoli nascosti, solo dal catalogo) */
const HP_IDS=["trastevere","coppede","spagna","malta","borghese","sanclemente","aranci","acquedotti","navona","montemartini"];
function buildHomePlaces(){
  const rail=$("#hpRail");if(!rail)return;
  rail.replaceChildren(...HP_IDS.map(id=>PLACES.find(p=>p.id===id)).filter(Boolean).map((p,k)=>{
    const media=el("span",{class:"hpc-ph","aria-hidden":"true"});
    if(PHOTOS[p.id])afterLoad(()=>lazyLoad(media,()=>placePhoto(media,PHOTOS[p.id],"",k?420:560)));
    const cat=stopCat(p);
    return el("li",null,el("button",{type:"button",class:"hp-card",onclick:()=>openPlace(p.id)},
      media,el("span",{class:"hpc-txt"},cat?el("small",{text:cat}):null,el("strong",{lang:"it",text:p.name}),el("span",{text:areaText(p.area)}))));
  }));
}
function initHomeXp(){
  $$(".xp-ph").forEach(n=>{const ph=PHOTOS[n.dataset.ph];if(ph)afterLoad(()=>lazyLoad(n,()=>placePhoto(n,ph,"",600)));});
  const b=$("#xpSample");if(b)b.addEventListener("click",openSample);
  buildHomePlaces();afterLoad(()=>whenIdle(buildHomeDay));
}
function initExplore(){
  const q=$("#exSearch");if(!q)return;
  let tmr=0;
  q.addEventListener("input",()=>{clearTimeout(tmr);tmr=setTimeout(()=>{ex.q=q.value;renderExGrid(false);},120);});
  q.addEventListener("search",()=>{ex.q=q.value;renderExGrid(false);});
  $("#exFree").addEventListener("click",()=>{ex.free=!ex.free;renderExGrid(true);});
  const reset=()=>{ex.q="";q.value="";ex.free=false;setExTheme("all");};
  $("#exReset").addEventListener("click",reset);$("#exEmptyReset").addEventListener("click",reset);
}

/* ==========================================================================
   I MIEI VIAGGI (salvataggio locale) E CONDIVISIONE
   ========================================================================== */
let store=null;
function getStore(){
  if(store)return store;
  let ls=null;try{ls=window.localStorage;}catch(e){ls=null;}
  store=createStore(ls||{getItem(){throw new Error("no storage");},setItem(){throw new Error("no storage");}});
  return store;
}
const fmtSaved=iso=>{const d=new Date(iso);return isNaN(d)?"":d.toLocaleDateString(locale(),{day:"numeric",month:"long",year:"numeric"});};
const errText=code=>t("err."+(["quota","full","corrupt"].includes(code)?code:"unavailable"),{max:MAX_TRIPS});
/* Il messaggio di stato è conservato come chiavi, così cambia lingua insieme al resto. */
function setTripStatus(parts){
  state.status=parts&&parts.length?parts:null;
  const p=$("#tripStatus");
  p.textContent=state.status?state.status.map(x=>t(x[0],x[1])).join(""):"";
  p.hidden=!state.status;
}
function syncSaveBtn(){
  const b=$("#saveBtn");
  const saved=!!state.savedId;
  $("#saveLabel").textContent=saved?t("res.savedShort"):t("res.saveShort");
  b.setAttribute("aria-label",saved?t("res.savedAria"):t("res.save"));
  b.classList.toggle("is-saved",saved);
  b.disabled=saved;
}
/* «Scarica viaggio per l'uso offline»: pannello nella pagina del viaggio. Il modulo (offline-ui.js) si scarica
   solo quando il pannello diventa visibile o si preme il pulsante; prima c'è soltanto il riquadro con il pulsante. */
let offMod=null;
function loadOffline(){
  if(!offMod)offMod=import("./offline-ui.js").then(m=>{m.init({el,icon,toast,card:()=>$("#offCard"),plan:()=>state.plan,tripId:()=>state.savedId,
    save:()=>{saveCurrent();return state.savedId;},photos:()=>PHOTOS});return m;},()=>{offMod=null;return null;});
  return offMod;
}
function renderOfflineCard(){
  const card=$("#offCard");if(!card||!state.plan)return;
  if(card.dataset.state&&card.dataset.state!=="none"&&offMod){offMod.then(m=>m&&m.refresh());return;}
  card.hidden=false;card.dataset.state="none";
  card.replaceChildren(el("div",{class:"off-head"},el("span",{class:"off-ico"},icon("download")),
      el("div",{class:"off-txt"},el("h3",{text:t("off.title")}),el("p",{text:t("off.intro")}))),
    el("div",{class:"off-act"},el("button",{type:"button",class:"btn btn-red btn-sm",onclick:()=>loadOffline().then(m=>m&&m.start())},t("off.downloadShort")),
      state.savedId?null:el("span",{class:"off-note",text:t("off.willSave")})));
  lazyLoad(card,()=>loadOffline().then(m=>m&&m.refresh()));
}
function saveCurrent(){
  if(!state.plan)return;
  const r=getStore().save(tripFromPlan(state.answers,state.plan,undefined,{orig:state.orig}));
  if(!r.ok){toast(errText(r.error));setTripStatus([["err."+(["quota","full"].includes(r.error)?r.error:"unavailable"),{max:MAX_TRIPS}]]);return;}
  state.savedId=r.trip.id;syncSaveBtn();setLast(r.trip.id);saveSession();
  if(!r.existing)track("trip_save");
  setTripStatus([[r.existing?"status.already":"status.saved"]]);
  renderTrips();
}
/* «I miei viaggi»: raccolta con copertina (foto della tappa più rappresentativa), titolo, durata, tappe e interessi.
   Più recenti per primi; oltre TRIPS_PAGE viaggi compare «Mostra altri». */
const TRIPS_PAGE=6;
let tripsShown=TRIPS_PAGE;
const tripPlan=trip=>Object.assign(restorePlan(trip.answers,trip.days,trip.extra),{start:trip.start||null});
/* Raccolta dei viaggi (fase 6): copertina fotografica a mosaico, titolo personalizzabile, durata e tappe,
   avanzamento delle visite (salvato su questo dispositivo), riprendi, condividi, rinomina, elimina. */
const tripName=trip=>trip.name||t("res.cover.title."+trip.answers.company);
function tripProgress(trip,plan){
  const total=plan.days.reduce((n,d)=>n+d.stops.length,0),pr=readProgress(trip.id);
  let done=0;
  if(pr&&pr.visited)plan.days.forEach((d,di)=>d.stops.forEach((_,i)=>{if(pr.visited[di]&&pr.visited[di][i])done++;}));
  const started=!!(pr&&(done>0||pr.cur.some(c=>c>0)));
  return {done,total,started};
}
function coverPlaces(plan,k){
  const first=coverPlace(plan),seen=new Set(first?[first.id]:[]),out=first?[first]:[];
  const rest=plan.days.flatMap(d=>d.stops).filter(p=>PHOTOS[p.id]&&!seen.has(p.id)).sort((x,y)=>(y.must?1:0)-(x.must?1:0)||y.score-x.score);
  for(const p of rest){if(out.length>=k)break;if(!seen.has(p.id)){seen.add(p.id);out.push(p);}}
  return out;
}
function tripCard(trip,last,feature){
  const a=trip.answers,plan=tripPlan(trip),pr=tripProgress(trip,plan);
  const name=tripName(trip),full=name+" · "+durationLabel(a);
  const cover=el("div",{class:"tc-cover"});
  let pics=coverPlaces(plan,feature&&!isNarrow()?3:1);if(pics.length===2)pics=pics.slice(0,1);   /* mosaico solo con tre foto */
  pics.forEach((p,k)=>{
    const cell=el("div",{class:"tc-pic tc-pic-"+k});cover.append(cell);
    lazyLoad(cell,()=>placePhoto(cell,PHOTOS[p.id],"",k?260:(isNarrow()?window.innerWidth:feature?760:480)));
  });
  if(pics.length>1)cover.classList.add("is-mosaic");
  const ints=a.interests.map(interestLabel);
  const now=!!state.plan&&state.savedId===trip.id;   /* il viaggio aperto in questo momento */
  const flags=el("div",{class:"tc-flags"},
    now?el("span",{class:"tc-last tc-now",text:t("trips.now")}):last?el("span",{class:"tc-last",text:t("trips.last")}):null,
    el("span",{class:"tc-off",hidden:true},icon("cloudok"),el("span",{text:t("trips.offlineFlag")})));
  const pct=pr.total?Math.round(pr.done/pr.total*100):0;
  const prog=el("div",{class:"tc-prog"+(pr.done===pr.total&&pr.total?" is-done":"")},
    el("div",{class:"tc-bar",role:"progressbar","aria-valuemin":"0","aria-valuemax":String(pr.total),"aria-valuenow":String(pr.done),"aria-label":t("trips.progressAria")},el("span",{style:"--p:"+pct+"%"})),
    el("p",{class:"tc-prog-t",text:pr.done?t("visit.count",{n:pr.done,total:pr.total}):t(pr.started?"trips.started":"trips.notStarted")}));
  const resume=pr.started;
  const ib=(cls,ic,label,aria,fn)=>el("button",{type:"button",class:"tc-icon "+cls,title:label,"aria-label":aria,onclick:fn},icon(ic));
  return el("li",{class:"trip-card"+(last||now?" is-last":"")+(now?" is-now":"")+(feature?" is-feature":""),"data-trip":trip.id},
    el("article",{class:"tc","aria-label":full},
      cover,flags,
      el("div",{class:"tc-over"},
        el("p",{class:"tc-kick"},el("span",{text:durationLabel(a)}),el("span",{text:t("res.stops",{n:pr.total})})),
        el("h2",{class:"tc-h"},el("button",{type:"button",class:"tc-open",onclick:()=>openTrip(trip.id)},name)),
        el("p",{class:"tc-theme",text:coverTheme(a)})),
      el("div",{class:"tc-body"},
        plan.start?el("p",{class:"tc-when"},icon("calendar"),el("span",{text:(plan.days.length>1?shortDate(plan.start)+" – "+shortDate(dateOf(plan.start,plan.days.length-1)):longDate(plan.start))+" · "+countdown(plan)})):null,
        prog,
        /* le giornate a colpo d'occhio: la zona di partenza di ciascuna (dati dell'itinerario) */
        plan.days.length>1?el("ol",{class:"tc-days","aria-label":t("trips.daysAria")},plan.days.map((d,k)=>el("li",null,
          el("i",{"aria-hidden":"true",style:"--dc:"+DAY_COLORS[k%DAY_COLORS.length]}),el("span",{text:t("res.day",{n:k+1})+" · "+areaText(d.areas[0]||"")})))):null,
        el("ul",{class:"tc-tags","aria-label":t("trips.interests")},ints.slice(0,3).map(x=>el("li",{text:x})),ints.length>3?el("li",{class:"more",text:"+"+(ints.length-3)}):null),
        el("p",{class:"tc-offline",hidden:true}),
        el("div",{class:"tc-foot"},
          el("button",{type:"button",class:"btn btn-wine btn-sm tc-go","aria-label":t(resume?"trips.resumeAria":"trips.openAria",{title:full}),onclick:()=>openTrip(trip.id,resume?{live:true}:undefined)},
            el("span",{text:t(resume?"trips.resume":"trips.open")}),icon("chevR")),
          el("div",{class:"tc-actions"},
            ib("tc-share","share",t("trips.share"),t("trips.shareAria",{title:full}),()=>shareTrip(trip)),
            ib("tc-rename","pen",t("trips.rename"),t("trips.renameAria",{title:full}),()=>renameTrip(trip)),
            ib("tc-del","trash",t("trips.delete"),t("trips.deleteAria",{title:full}),()=>deleteTrip(trip)))),
        el("p",{class:"tc-date",text:trip.savedAt?t("trips.savedOn",{date:fmtSaved(trip.savedAt)}):""}))));
}
/* Rinomina: finestra con un campo di testo; vuoto = torna al titolo automatico. */
function renameTrip(trip){
  const d=$("#renameDlg"),inp=$("#renameInput");
  inp.value=trip.name||"";inp.placeholder=t("res.cover.title."+trip.answers.company);inp.maxLength=NAME_MAX;
  const done=()=>{
    if(d.returnValue!=="ok")return;
    const r=getStore().rename(trip.id,inp.value);
    if(!r.ok){toast(r.error==="missing"?t("toast.tripGone"):errText(r.error));renderTrips();return;}
    renderTrips();toast(t("toast.renamed"));
    const b=$('#tripList [data-trip="'+trip.id+'"] .tc-open');if(b){b.focus();const c=b.closest(".trip-card");if(c&&!reduceMotion()){c.classList.remove("tc-flash");void c.offsetWidth;c.classList.add("tc-flash");}}
  };
  if(typeof d.showModal!=="function"){const v=window.prompt(t("dlg.rename.title"),trip.name||"");if(v===null)return;inp.value=v;d.returnValue="ok";done();return;}
  d.addEventListener("close",done,{once:true});
  inp.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();d.close("ok");}};   /* Invio = Salva */
  d.returnValue="";d.showModal();inp.focus();inp.select();
}
/* Disponibilità offline, verificata davvero: il service worker controlla la pagina e nella Cache Storage
   ci sono la pagina e tutti i file con cui l'app si avvia (CSS, moduli). Le foto di ogni viaggio si contano
   una per una nella cache delle immagini (il service worker le salva quando vengono mostrate). */
async function offlineCheck(){
  if(!("serviceWorker" in navigator)||!navigator.serviceWorker.controller||!("caches" in window))return null;
  try{
    const hero=$("#heroMedia img"),heroUrl=hero&&(hero.currentSrc||hero.src);
    const urls=[new URL("./",document.baseURI).href,import.meta.url,
      ...$$('link[rel="stylesheet"][href*="?v="],link[rel="modulepreload"]').map(l=>l.href),
      ...(heroUrl?[heroUrl]:[])];   /* la copertina della Home è una risorsa essenziale: senza, niente «Pronto» */
    const hits=await Promise.all(urls.map(u=>caches.match(u)));
    if(hits.some(h=>!h))return {shell:false};
    const keys=await caches.has(IMG_CACHE)?(await (await caches.open(IMG_CACHE)).keys()).map(r=>new URL(r.url).pathname):[];
    return {shell:true,imgs:keys};
  }catch(e){return null;}
}
const IMG_CACHE="vivi-roma-img-v1",HOME_CACHE="vivi-roma-home-v1";
/* Salva per l'uso offline le immagini della Home nella misura scelta da questo browser (la copertina subito,
   illustrazione e mappa quando vengono mostrate). Serve il service worker attivo: al primo accesso si aspetta
   che prenda il controllo della pagina. Poi si ricontrolla lo stato offline. */
async function keepHomeImage(img){
  if(!img||!("caches" in window)||!navigator.serviceWorker||!navigator.serviceWorker.controller)return;
  if(!img.complete)await new Promise(res=>img.addEventListener("load",res,{once:true}));
  const url=img.currentSrc||img.src;if(!url||!img.naturalWidth)return;
  try{const c=await caches.open(HOME_CACHE);if(!(await c.match(url)))await c.add(url);}catch(e){}
}
async function keepHomeImages(){
  await keepHomeImage($("#heroMedia img"));
  refreshOffline();
  for(const img of $$(".qc-art,.mc-img,.hb-photo")){if(img.complete&&img.naturalWidth)keepHomeImage(img);else img.addEventListener("load",()=>keepHomeImage(img),{once:true});}
}
let offlineState=null;
async function refreshOffline(){
  offlineState=await offlineCheck();
  syncSettings();
  /* Stato offline di ogni viaggio: solo il download del viaggio (pannello «Usa il viaggio senza rete») lo rende
     disponibile; il registro dice cosa è stato verificato file per file, e la cache del viaggio deve esserci ancora
     (il sistema può liberare spazio). Nessuna promessa per i viaggi non scaricati. */
  let reg={};try{reg=JSON.parse(localStorage.getItem("vivi-roma:offline:v1")||"{}")||{};}catch(e){}
  const has=async id=>{try{return "caches" in window&&await caches.has("vivi-roma-offline-trip-"+id);}catch(e){return false;}};
  for(const li of $$("#tripList .trip-card")){
    const id=li.dataset.trip,flag=$(".tc-off",li),line=$(".tc-offline",li),rec=reg[id];
    const ready=!!(rec&&rec.ok&&await has(id));
    flag.hidden=!ready;line.hidden=false;
    line.classList.toggle("is-ready",ready);line.classList.toggle("is-partial",!!rec&&!ready);
    line.replaceChildren(icon(ready?"cloudok":"download"),el("span",{text:ready?t("trips.offReady",{photos:rec.photos,tiles:rec.tiles,mb:fmtMB(rec.bytes)}):rec?t("trips.offPartial"):t("trips.offNone")}));
  }
}
const fmtMB=b=>{const v=Math.max(0.1,(b||0)/1048576);return v.toLocaleString(getLang()==="en"?"en-GB":"it-IT",{maximumFractionDigits:v<10?1:0})+" MB";};
function renderTrips(){
  const r=getStore().list(),list=$("#tripList"),err=$("#tripsError"),n=r.trips.length;
  err.hidden=r.ok;err.textContent=r.ok?"":errText(r.error);
  const badge=$("#navTripsCount");badge.hidden=!n;badge.textContent=n?String(n):"";
  $("#navTripsSr").textContent=n?" ("+t("trips.count",{n})+")":"";
  $("#tripsCount").textContent=n?t("trips.count",{n}):"";
  $("#tripsEmpty").hidden=!!n||!r.ok;
  const em=$("#tripsEmptyMedia");
  if(!n&&r.ok&&em&&!em.childElementCount){const ph=PHOTOS.gianicolo||PHOTOS.trevi;if(ph){placePhoto(em,ph,"",isNarrow()?window.innerWidth:900);em.append(creditNode(ph,"photo-credit"));em.removeAttribute("aria-hidden");$("img",em).alt="";}}
  $("#tripsNote").hidden=!n;
  list.replaceChildren();
  const last=getLast();
  list.classList.toggle("cols3",Math.min(n,tripsShown)-1>=3);
  r.trips.slice(0,tripsShown).forEach((trip,k)=>{const li=tripCard(trip,trip.id===last,k===0);li.style.setProperty("--k",String(Math.min(k,6)));list.append(li);});
  if(n)refreshOffline();
  const more=$("#tripsMore");
  more.hidden=n<=tripsShown;
  if(n>tripsShown)more.textContent=t("trips.more",{n:n-tripsShown});
  renderResume();
}
async function shareTrip(trip){
  const plan=tripPlan(trip),url=shareUrl(location.href,trip.answers,plan);
  shareContent(trip.answers,plan,url);
}
function openTrip(id,opts){
  const trip=getStore().get(id);
  if(!trip){toast(t("toast.tripGone"));renderTrips();return;}
  loadAnswers(trip.answers);
  const plan=restorePlan(state.answers,trip.days,trip.extra);plan.start=trip.start||null;
  showPlan(plan,{savedId:trip.id,source:"saved",orig:trip.orig||null,status:[["status.reopened"]].concat(plan.missing.length?[["status.missing",{n:plan.missing.length}]]:[])});
  setLast(trip.id);
  if(opts&&opts.live){const td=todayIndex(state.plan);if(td>=0&&td!==state.active)showDay(td);navigate("live");}
  else if(!opts||opts.open!==false)openItinerary();
}
function confirmDialog(text,{title="dlg.delete.title",ok="dlg.delete"}={}){
  const d=$("#confirmDlg");
  if(typeof d.showModal!=="function")return Promise.resolve(window.confirm(text));
  $("#confirmTitle").textContent=t(title);$("#confirmOk").textContent=t(ok);
  $("#confirmText").textContent=text;
  return new Promise(res=>{
    d.addEventListener("close",()=>res(d.returnValue==="ok"),{once:true});
    d.returnValue="";d.showModal();$("#confirmDlg [value=cancel]").focus();
  });
}
async function deleteTrip(trip){
  if(!await confirmDialog(t("dlg.delete.text",{title:tripName(trip)})))return;
  const r=getStore().remove(trip.id);
  if(!r.ok){toast(r.error?errText(r.error):t("toast.deleteFailed"));return;}
  if(state.savedId===trip.id){state.savedId=null;syncSaveBtn();setTripStatus(null);saveSession();}
  if(getLast()===trip.id)setLast(null);
  try{localStorage.removeItem(PROGRESS_KEY+trip.id);}catch(e){}
  try{if(JSON.parse(localStorage.getItem("vivi-roma:offline:v1")||"{}")[trip.id])loadOffline().then(m=>m&&m.forget(trip.id));}catch(e){}   /* via anche i file scaricati */
  const li=$('#tripList [data-trip="'+trip.id+'"]');
  if(li&&!reduceMotion()){li.classList.add("tc-out");await new Promise(r=>setTimeout(r,260));}
  renderTrips();toast(t("toast.deleted"));
  const first=$("#tripList .tc-open")||$("#tripsEmpty a");if(first)first.focus();else $("#tripsTitle").setAttribute("tabindex","-1"),$("#tripsTitle").focus();
}
async function shareCurrent(){
  if(!state.plan)return;
  shareContent(state.answers,state.plan,shareUrl(location.href,state.answers,state.plan));
}
async function shareContent(a,plan,url){
  const text=shareText(a,plan,url);
  if(navigator.share){
    try{await navigator.share({title:t("share.title",{title:tripTitle(a)}),text});track("share",{method:"native"});return;}
    catch(e){if(e&&e.name==="AbortError")return;}   /* annullato dall'utente: nessun messaggio */
  }
  const d=$("#shareDlg");$("#shareText").value=text;$("#shareStatus").textContent="";
  if(typeof d.showModal==="function"){d.showModal();$("#shareText").focus();$("#shareText").select();track("share",{method:"manual"});}
  else if(await copyText(text))track("share",{method:"copy"});
}
async function copyText(text){
  try{await navigator.clipboard.writeText(text);$("#shareStatus").textContent=t("dlg.copied");toast(t("toast.copied"));return true;}
  catch(e){
    const ta=$("#shareText");ta.value=text;ta.focus();ta.select();
    let ok=false;try{ok=document.execCommand("copy");}catch(_){}
    $("#shareStatus").textContent=ok?t("dlg.copied"):t("dlg.copyFailed");
    return ok;
  }
}
/* Itinerario ricevuto con un link (#itinerario=…): si apre senza rifare il quiz. */
function openFromLink(){
  const m=/[#&]itinerario=([^&]+)/.exec(location.hash);
  if(!m)return false;
  const data=decodeShare(decodeURIComponent(m[1]));
  if(!data){toast(t("toast.linkInvalid"));return false;}
  loadAnswers(data.answers);
  const plan=restorePlan(state.answers,data.days,data.extra||null);plan.start=data.start||null;
  if(!plan.days.length){toast(t("toast.linkEmpty"));return false;}
  const saved=getStore().find(tripFromPlan(state.answers,plan));
  track("share_open");
  showPlan(plan,{savedId:saved?saved.id:null,source:"link",status:[["status.fromLink"],[saved?"status.linkSaved":"status.linkCanSave"]]});
  /* la voce della cronologia resta quella del link: ricaricando, l'itinerario si riapre */
  history.replaceState({vivi:1,r:"itinerario",d:0},"",location.href);
  render("itinerario",histState(),{initial:true});
  return true;
}

/* ==========================================================================
   LINGUA: italiano / inglese. Cambia solo i testi: risposte, itinerario, mappa e viaggi salvati restano gli stessi.
   ========================================================================== */
function storageOrNull(){try{return window.localStorage;}catch(e){return null;}}
function applyLang(){
  const l=getLang();
  document.documentElement.lang=l;
  document.title=t("meta.title");
  applyStatic(document);
  $("#langToggle").setAttribute("lang",l==="it"?"en":"it");
  syncSettings();
  relabelQuiz();syncDurPill();
  $$(".cat-card").forEach(card=>{const img=$("img",card);if(img)img.alt=t("cat."+card.dataset.interest+".alt");});
  renderTrips();
  if(state.plan)rerenderResults();
  else if(state.place){const p=PLACES.find(x=>x.id===state.place);if(p)$("#sheetBody").replaceChildren(...placeSheet(p,null).filter(Boolean));}
  if(ex.built){ex.built=false;if(screen==="luoghi")renderExplore();}
  buildHomePlaces();buildHomeDay();
  if(voiceMod)voiceMod.onLang();
}
/* Ridisegna i risultati nella nuova lingua mantenendo giornata attiva, vista della mappa e tappa selezionata. */
function rerenderResults(){
  const view=state.map?{c:state.map.getCenter(),z:state.map.getZoom()}:null,sel=state.selected,y=window.scrollY;
  renderResults();
  if(state.map){
    if(shownLayer){state.map.removeLayer(shownLayer);shownLayer=null;}
    buildMapLayers();updateMap();
    if(view)state.map.setView(view.c,view.z,{animate:false});
    declutter();
  }
  drawTripMap();
  $$(".day").forEach((d,k)=>{d.hidden=k!==state.active;});
  $$(".day-tab").forEach((tb,k)=>{const on=k===state.active;tb.setAttribute("aria-selected",String(on));tb.tabIndex=on?0:-1;tb.classList.toggle("active",on);});
  $$("#mapDays .md-btn").forEach((b,k)=>b.setAttribute("aria-pressed",String(k===state.active)));
  if(liveMod&&liveMod.isOpen())liveMod.refresh();
  renderCurBar();
  if(sel&&sel[0]===state.active)selectStop(sel[0],sel[1],{from:"lang"});
  if(state.sheet){const [di,i]=state.sheet;$("#sheetBody").replaceChildren(...sheetContent(di,i).filter(Boolean));}
  if(state.place){const p=PLACES.find(x=>x.id===state.place);if(p)$("#sheetBody").replaceChildren(...placeSheet(p,null).filter(Boolean));}
  syncSaveBtn();setTripStatus(state.status);
  window.scrollTo({top:y,behavior:"instant"});
}
async function toggleLang(){
  const next=getLang()==="it"?"en":"it";
  if(!await loadLang(next)){toast(t("lang.loadFailed"));return;}   /* senza connessione l'inglese può non arrivare: si resta in italiano */
  setLang(next,storageOrNull());
  applyLang();
  track("lang_switch",{to:next});
  toast(t("lang.changed"));
}

/* ==========================================================================
   NAVIGAZIONE, CATEGORIE, EVENTI GLOBALI
   ========================================================================== */
function initCategories(){
  $$(".cat-card").forEach(card=>{
    card.addEventListener("click",()=>{
      const k=card.dataset.interest,list=state.answers.interests;
      const label=interestLabel(k);
      if(list.includes(k))toast(t("cat.already",{label}));
      else{list.push(k);syncOptions();toast(t("cat.added",{label}));}
    });
    const ph=PHOTOS[card.dataset.photo];
    /* dopo il caricamento della pagina: le categorie non competono con la copertina sulle reti lente */
    if(ph)afterLoad(()=>lazyLoad(card,()=>placePhoto(card,ph,t("cat."+card.dataset.interest+".alt"),card.getBoundingClientRect().width||300)));
  });
}
function initRail(){
  const rail=$("#catRail"),prev=$("#catPrev"),next=$("#catNext");if(!rail)return;
  const sync=()=>{const max=rail.scrollWidth-rail.clientWidth-2;prev.disabled=rail.scrollLeft<=2;next.disabled=rail.scrollLeft>=max;};
  const go=d=>rail.scrollBy({left:d*rail.clientWidth*.9,behavior:reduceMotion()?"auto":"smooth"});
  prev.addEventListener("click",()=>go(-1));next.addEventListener("click",()=>go(1));
  rail.addEventListener("scroll",()=>requestAnimationFrame(sync),{passive:true});
  window.addEventListener("resize",sync,{passive:true});sync();
}
function initHero(){
  /* la copertina è già nell'HTML (index.html), così il browser la scarica prima del JavaScript:
     qui si aggiungono solo il colore medio di riserva e il credito della foto */
  const media=$("#heroMedia"),land=PHOTOS.hero;
  if(!land)return;
  media.style.backgroundColor=land.color;
}
/* Esempio: un itinerario vero, calcolato adesso dal motore con risposte di esempio (nessun dato inventato). */
const SAMPLE={company:"couple",familiarity:"first",duration:"multi",days:"2",interests:["history","art","food"],mood:["iconic"],pace:"balanced",budget:"high",walking:"medium"};
let samplePlan=null;
function initReveal(){
  const items=$$(".reveal");
  if(!("IntersectionObserver"in window)||reduceMotion()){items.forEach(i=>i.classList.add("in"));return;}
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target);}}),{threshold:.12});
  items.forEach(i=>io.observe(i));
}

/* Controllo di tutte le foto: aprire la pagina con ?photocheck in fondo all'indirizzo.
   Per ogni tappa, categoria e copertina mostra se il file locale si carica, le sue dimensioni e l'attribuzione. */
async function runPhotoAudit(){
  const box=el("div",{style:"position:fixed;inset:0;z-index:5000;overflow:auto;background:#fffcf7;color:#252321;padding:20px;font:14px/1.5 Inter,Arial,sans-serif"});
  const sum=el("p",{style:"margin:0 0 14px",text:"Verifica in corso…"});
  const table=el("table",{style:"border-collapse:collapse;width:100%"});
  box.append(el("button",{type:"button",style:"float:right;padding:8px 14px",text:"Chiudi",onclick:()=>box.remove()}),
    el("h2",{style:"margin:0 0 6px;font-size:28px",text:"Controllo foto VIVI Roma"}),sum,table);
  document.body.append(box);
  const rows=PLACES.map(p=>({tipo:"Tappa",nome:p.name,key:p.id}))
    .concat($$(".cat-card").map(c=>({tipo:"Categoria",nome:c.dataset.label,key:c.dataset.photo})))
    .concat([{tipo:"Copertina",nome:"Orizzontale",key:"hero"},{tipo:"Copertina",nome:"Verticale (smartphone)",key:"hero-portrait"}]);
  const loads=src=>new Promise(res=>{const i=new Image();i.onload=()=>res(i.naturalWidth+"×"+i.naturalHeight);i.onerror=()=>res(null);i.src=src;});
  let ok=0;
  for(const r of rows){
    const ph=PHOTOS[r.key],cell=(t,st)=>el("td",{style:"padding:6px 8px;vertical-align:middle;"+(st||"")},t);
    const sizes=ph?await Promise.all(ph.w.map(w=>loads(ph.base+"-"+w+".webp"))):[];
    const good=ph&&sizes.every(Boolean);if(good)ok++;
    table.append(el("tr",{style:"border-top:1px solid #ddd4c4"},cell(r.tipo),cell(r.nome),
      cell(good?"ok":ph?"FILE ROTTO":"SEGNAPOSTO","font-weight:600;color:"+(good?"#3d4f2a":"#762F3B")),
      cell(ph?el("img",{src:ph.base+"-"+ph.w[0]+".webp",alt:"",style:"width:96px;height:64px;object-fit:cover"}):""),
      cell(ph?sizes.join(" · "):""),cell(ph?creditNode(ph,""):"")));
  }
  sum.textContent=ok+" foto locali caricate su "+rows.length+(ok===rows.length?": tutte ok.":". Le altre usano il segnaposto.");
}

/* ==========================================================================
   APP: schermate, cronologia (tasto Indietro), transizioni
   Ogni schermata è una voce della cronologia (#scopri, #viaggi, #mappa, #impostazioni, #itinerario, #crea),
   così il tasto Indietro del telefono e del browser torna davvero alla schermata precedente.
   Le domande del quiz sono passi della cronologia: Indietro torna alla domanda precedente.
   ========================================================================== */
const SCREENS=["scopri","luoghi","viaggi","mappa","impostazioni","itinerario"];
const OLD_HASH={home:"scopri",esplora:"luoghi",anteprima:"scopri","come-funziona":"scopri",results:"itinerario"};
let screen=null,pendingNav=null;
const scrollMem={};
function routeOf(hash){
  const h=String(hash||"").replace(/^#/,"");
  if(/^itinerario=/.test(h))return "link";
  if(h==="crea"||h==="live"||SCREENS.includes(h))return h;
  return OLD_HASH[h]||"scopri";
}
function histState(){const s=history.state;return s&&typeof s==="object"&&s.vivi?s:null;}
const urlFor=r=>r==="scopri"?location.pathname+location.search:"#"+r;
function pushState(route,extra,replace){
  const cur=histState(),d=replace?(cur?cur.d:0):(cur?cur.d+1:1);
  history[replace?"replaceState":"pushState"]({vivi:1,r:route,d,...(extra||{})},"",urlFor(route));
}
function navigate(route,{replace=false}={}){
  const liveOn=!!(liveMod&&liveMod.isOpen());   /* sotto VIVI Live c'è già l'itinerario: andarci significa uscire da Live */
  if(route===screen&&route!=="crea"&&!replace&&!liveOn){window.scrollTo({top:0,behavior:reduceMotion()?"auto":"smooth"});return;}   /* tocco sulla scheda già aperta: si torna all'inizio */
  if(route==="crea"){const cur=histState();pushState("crea",{qs:firstOpenStep(),q0:replace?(cur?cur.d:0):(cur?cur.d+1:1)},replace);}
  else pushState(route,null,replace);
  render(route,histState());
}
/* Indietro dentro l'app (frecce in alto): se c'è una schermata precedente si torna lì, altrimenti a «Scopri». */
function appBack(){const st=histState();if(st&&st.d>0)history.back();else navigate("scopri",{replace:true});}
function render(route,st,{initial=false}={}){
  closeMenu();
  if(route!=="itinerario"&&route!=="mappa")stopLocate();
  if(route==="crea"){openQuiz(st,initial);return;}
  closeQuizUI();
  /* VIVI Live (fase 2): schermata a tutto schermo sopra l'itinerario; la scheda del luogo si apre sopra Live */
  if(route==="live"){
    if(!state.plan&&!restoreSession()){navigate("scopri",{replace:true});return;}
    setMapMode(false);
    if(screen!=="itinerario")showScreen("itinerario",{focus:false});
    loadLive().then(m=>{if(!m){toast(t("live.loadErr"));navigate("itinerario",{replace:true});return;}m.open();syncSheet(st);});
    return;
  }
  if(liveMod)liveMod.close();
  if(route==="itinerario"){
    if(!state.plan&&!restoreSession()){navigate("scopri",{replace:true});return;}
    setMapMode(false);
    showScreen("itinerario",{focus:!initial&&!(st&&st.sheet)});
    syncSheet(st);return;
  }
  if(route==="mappa"){openMapRoute(initial,st);return;}
  if(route==="luoghi"){setMapMode(false);showScreen("luoghi",{focus:!initial&&!(st&&st.place)});renderExplore();syncSheet(st);return;}
  closeSheetUI();setMapMode(false);
  showScreen(route,{focus:!initial});
}
function showScreen(name,{focus=true,nav=null}={}){
  const prev=screen;
  if(prev&&prev!==name)scrollMem[prev]=window.scrollY;
  screen=name;
  $$("#main [data-screen]").forEach(s=>{
    const on=s.dataset.screen===name;
    if(on&&s.hidden){s.hidden=false;if(prev&&!reduceMotion()){s.classList.remove("screen-in");void s.offsetWidth;s.classList.add("screen-in");}}
    else if(!on&&!s.hidden)s.hidden=true;
  });
  const navKey=nav||(name==="itinerario"?(state.savedId?"viaggi":null):name);
  $$("#appNav [data-route]").forEach(a=>{if(a.dataset.route===navKey&&!a.classList.contains("an-brand"))a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});
  document.documentElement.dataset.screen=name;
  if(name==="viaggi"&&prev!==name)renderTrips();   /* «Ultimo aperto» e disponibilità offline sempre aggiornati */
  window.scrollTo(0,prev===name?window.scrollY:(scrollMem[name]||0));
  if(name==="impostazioni")refreshOffline();
  if(name==="impostazioni")syncData();
  if(name==="itinerario"){
    syncResBar();
    if(state.map)requestAnimationFrame(()=>{state.map.invalidateSize();if(state.mapNeedsFit){state.mapNeedsFit=false;fitDay(false);}else declutter();});
  }
  if(focus){const h=$("#"+(name==="itinerario"?"resultTitle":name==="scopri"?"main":({luoghi:"exTitle",viaggi:"tripsTitle",mappa:"mapEmptyTitle",impostazioni:"settingsTitle"})[name]));if(h)h.focus({preventScroll:true});}
}
function openItinerary(){navigate("itinerario");}
/* «Mappa»: la mappa del viaggio aperto (a schermo intero su smartphone, accanto all'elenco su computer);
   senza un viaggio aperto, l'ultimo viaggio aperto o salvato; altrimenti un invito a crearne uno. */
function openMapRoute(initial,st){
  if(!state.plan&&!restoreSession()){
    const tg=resumeTarget();
    if(tg&&tg.trip)openTrip(tg.trip.id,{open:false});
  }
  if(!state.plan){closeSheetUI();setMapMode(false);showScreen("mappa",{focus:!initial});return;}
  showScreen("itinerario",{focus:false,nav:"mappa"});
  setMapMode(true);
  if(isDesk()&&!initial){const m=$("#mapCol");m.setAttribute("tabindex","-1");m.focus({preventScroll:true});}
  syncSheet(st);
}
/* la scheda segue la cronologia: aperta se la voce la prevede, chiusa altrimenti */
function syncSheet(st){
  if(st&&Array.isArray(st.sheet))openStop(st.sheet[0],st.sheet[1],{fromPop:true});
  else if(st&&typeof st.place==="string")openPlace(st.place,{fromPop:true});
  else closeSheetUI();
}
const appBarH=()=>{const b=$("#resBar");return b?b.offsetHeight:0;};
function syncResBar(){
  const bar=$("#resBar"),h=$("#resultTitle");if(!bar||!h)return;
  $("#resBarTitle").textContent=h.textContent;
  bar.classList.toggle("solid",screen==="itinerario"&&h.getBoundingClientRect().bottom<bar.offsetHeight);
}

/* ---------- Quiz a schermo intero ---------- */
const STEP_PHOTO={who:"hero-portrait",kids:"cat-nature",know:"colosseo",time:"castel",interests:"cat-art",mood:"trevi",pace:"aranci",walking:"appia",budget:"campo"};
/* primo passo da mostrare aprendo il quiz: il primo senza risposta; con tutte le risposte già date
   (nuovo viaggio dopo uno appena creato) si riparte dall'inizio, con le scelte precedenti già segnate */
function firstOpenStep(){const v=visible();return v.find(i=>stepError(i))??v[0];}
function openQuizAt(step){
  const cur=histState();
  pushState("crea",{qs:step,q0:cur?cur.d+1:1});
  render("crea",histState());
}
function openQuiz(st,initial){
  const qz=$("#crea");
  if(!screen)showScreen("scopri",{focus:false});   /* sotto il quiz resta una schermata (arrivo diretto su #crea) */
  if(qz.hidden){
    qz.hidden=false;document.documentElement.classList.add("quiz-open");
    $("#app").inert=true;
    if(!reduceMotion()&&!initial){qz.classList.remove("qz-in");void qz.offsetWidth;qz.classList.add("qz-in");}
    if(!window.L)(window.requestIdleCallback||(f=>setTimeout(f,1200)))(()=>loadLeaflet(),{timeout:4000});
  }
  const v=visible();let step=st&&Number.isInteger(st.qs)?st.qs:firstOpenStep();
  if(!v.includes(step))step=v.filter(i=>i<=step).pop()??v[0];
  setStep(step,true);
}
function closeQuizUI(){
  const qz=$("#crea");if(qz.hidden)return;
  qz.hidden=true;document.documentElement.classList.remove("quiz-open");
  $("#app").inert=false;
}
/* Chiudi (X o Esc): si torna alla schermata da cui si è aperto il quiz, saltando le domande già viste. */
function closeQuiz(){
  const st=histState();
  if(st&&st.r==="crea"&&st.q0>0)history.go(-(st.d-st.q0+1));
  else navigate(screen&&screen!=="crea"?screen:"scopri",{replace:true});
}
/* Dal quiz a un'altra schermata: le voci del quiz escono dalla cronologia, così Indietro dall'itinerario porta
   alla schermata da cui era partito il quiz e non all'ultima domanda. */
function leaveQuizTo(route,done){
  const st=histState();
  const finish=()=>{pushState(route);render(route,histState());if(done)done();};
  if(st&&st.r==="crea"&&st.q0>0){pendingNav=finish;history.go(-(st.d-st.q0+1));}
  else{pushState(route,null,true);render(route,histState());if(done)done();}
}
function quizPhoto(){
  const box=$("#qzPhoto");if(!box||!stepEls.length)return;
  const st=STEPS[state.step],k=st.keys[0],q=Q[k],v=state.answers[k];
  let key=STEP_PHOTO[st.id];
  /* foto della risposta scelta (per le scelte multiple, l'ultima) */
  const sel=Array.isArray(v)?v[v.length-1]:v,o=sel&&q.opts.find(x=>x[0]===sel);
  if(o&&o[5]&&PHOTOS[o[5]])key=o[5];
  const ph=PHOTOS[key];
  if(!ph||box.dataset.photo===key)return;
  if(!window.matchMedia("(min-width:1024px)").matches)return;   /* la foto laterale c'è solo su computer */
  box.dataset.photo=key;
  box.style.backgroundColor=ph.color;
  const img=photoImg(ph,"",Math.round(window.innerWidth*0.42));
  img.classList.add("qz-img");
  const old=$$(".qz-img",box);
  box.insertBefore(img,$(".qz-side-in",box));
  const drop=()=>setTimeout(()=>old.forEach(x=>x.remove()),reduceMotion()?0:800);
  img.addEventListener("load",drop,{once:true});img.addEventListener("error",drop,{once:true});
}

/* ---------- Riprendi il viaggio e sessione ---------- */
const LAST_KEY="vivi-roma:ultimo",SESSION_KEY="vivi-roma:corrente";
function getLast(){try{return localStorage.getItem(LAST_KEY);}catch(e){return null;}}
function setLast(id){try{if(id)localStorage.setItem(LAST_KEY,id);else localStorage.removeItem(LAST_KEY);}catch(e){}}
/* L'itinerario aperto resta nella sessione della scheda: se il telefono ricarica la pagina, si riprende da lì. */
function saveSession(){
  if(!state.plan)return;
  try{const tr=tripFromPlan(state.answers,state.plan,undefined,{orig:state.orig});sessionStorage.setItem(SESSION_KEY,JSON.stringify({answers:tr.answers,days:tr.days,extra:tr.extra||null,start:tr.start||null,orig:tr.orig||null,savedId:state.savedId||null,cur:state.cur||null,visited:state.visited||null}));}catch(e){}
  saveProgress();
}
function readSession(){try{const x=JSON.parse(sessionStorage.getItem(SESSION_KEY)||"null");return x&&x.answers&&Array.isArray(x.days)?x:null;}catch(e){return null;}}
function restoreSession(){
  const x=readSession();if(!x)return false;
  try{
    loadAnswers({interests:[],mood:[],...x.answers});
    const plan=restorePlan(state.answers,x.days,x.extra||null);plan.start=cleanStart(x.start);
    if(!plan.days.length)return false;
    const saved=x.savedId&&getStore().get(x.savedId)?x.savedId:null;
    showPlan(plan,{savedId:saved,source:"session",orig:Array.isArray(x.orig)?x.orig:null,cur:Array.isArray(x.cur)?x.cur:null,visited:Array.isArray(x.visited)?x.visited:null});
    return true;
  }catch(e){return false;}
}
function resumeTarget(){
  if(state.plan)return {kind:"current",answers:state.answers,plan:state.plan};
  const x=readSession();
  if(x){try{const a={interests:[],mood:[],...x.answers};const plan=restorePlan(a,x.days,x.extra||null);if(plan.days.length)return {kind:"current",answers:a,plan};}catch(e){}}
  const r=getStore().list();if(!r.trips.length)return null;
  const last=getLast(),trip=r.trips.find(x=>x.id===last);
  return trip?{kind:"last",trip}:{kind:"recent",trip:r.trips[0]};
}
function renderResume(){
  const card=$("#resumeCard");if(!card)return;
  const tg=resumeTarget();
  if(!tg){card.hidden=true;return;}
  const a=tg.trip?tg.trip.answers:tg.answers,plan=tg.trip?tripPlan(tg.trip):tg.plan;
  const stops=plan.days.reduce((n,d)=>n+d.stops.length,0),title=t("res.cover.title."+a.company);
  $("#resumeKicker").textContent=t(tg.kind==="current"?"home.resume.current":tg.kind==="last"?"home.resume.last":"home.resume.recent");
  $("#resumeTitle").textContent=title;
  $("#resumeMeta").textContent=t("home.resume.meta",{dur:durationLabel(a),stops});
  const cover=$("#resumeCover"),p=coverPlace(plan),key=p?p.id:"";
  if(cover.dataset.place!==key){cover.replaceChildren();cover.dataset.place=key;if(p){const ph=PHOTOS[p.id];placePhoto(cover,ph,"",96);}}
  card.dataset.kind=tg.kind;card.dataset.trip=tg.trip?tg.trip.id:"";
  card.hidden=false;
}
/* «Riprendi il viaggio»: si torna in VIVI Live (fase 2) */
function onResume(){
  const card=$("#resumeCard");
  if(card.dataset.trip){openTrip(card.dataset.trip,{live:true});return;}
  if(state.plan||restoreSession())navigate("live");else renderResume();
}

/* ---------- Esempio, scelte rapide, impostazioni ---------- */
function openSample(){
  loadAnswers(SAMPLE);
  if(!samplePlan)samplePlan=buildItinerary(engineAnswers(SAMPLE));
  showPlan(restorePlan(state.answers,tripFromPlan(state.answers,samplePlan).days),{savedId:null,source:"sample",status:[["status.sample"]]});
  openItinerary();
}
/* Durata dalla Home: stessa logica del quiz (mezza giornata, un giorno, più giorni con 2–7 giorni).
   Le risposte sono quelle del quiz (state.answers): la scelta resta modificabile da entrambe le parti e,
   se è completa, il quiz salta la domanda sulla durata (state.quickDuration). */
function setHomeDuration(duration,days){
  state.answers.duration=duration;
  state.answers.days=duration==="multi"?(days||state.answers.days||null):null;
  state.quickDuration=duration!=="multi"||!!state.answers.days;
  syncOptions();renderBar();
}
function initQuick(){
  $$(".dur-opt").forEach(b=>b.addEventListener("click",()=>{
    setHomeDuration(b.dataset.duration);
    if(b.dataset.duration==="multi"&&!state.answers.days){const d=$("#durDays");if(d)requestAnimationFrame(()=>d.querySelector(".dur-day").focus({preventScroll:true}));}
  }));
  $$(".dur-day").forEach(b=>b.addEventListener("click",()=>setHomeDuration("multi",b.dataset.days)));
  $("#qzDur").addEventListener("click",()=>{
    const ti=STEPS.findIndex(s=>s.id==="time"),st=histState();
    pushState("crea",{qs:ti,q0:st&&st.r==="crea"?st.q0:0});setStep(ti,true);
  });
}
/* riflette la durata scelta (dalla Home o dal quiz) nei controlli della Home e nel promemoria del quiz */
function syncDur(){
  const a=state.answers,box=$("#homeDur");if(!box)return;
  $$(".dur-opt",box).forEach(b=>{const on=a.duration===b.dataset.duration;b.setAttribute("aria-pressed",String(on));if(b.dataset.duration==="multi")b.setAttribute("aria-expanded",String(on));});
  $$(".dur-day",box).forEach(b=>b.setAttribute("aria-pressed",String(a.duration==="multi"&&a.days===b.dataset.days)));
  const dd=$("#durDays");dd.hidden=a.duration!=="multi";
  syncDurPill();
}
function syncDurPill(){
  const p=$("#qzDur");if(!p)return;
  const a=state.answers,ti=STEPS.findIndex(s=>s.id==="time");
  const show=!!state.quickDuration&&!stepError(ti)&&state.step!==ti;
  p.hidden=!show;if(!show)return;
  const label=durationLabel(a);
  $("#qzDurText").textContent=t("quiz.durFromHome",{label});
  p.setAttribute("aria-label",t("quiz.durAria",{label}));
}
async function setLangTo(l){if(l!==getLang())await toggleLang();}
/* «Pronto» solo quando la verifica della Cache Storage è andata a buon fine (vedi offlineCheck). */
function offlineInfo(){
  if(!("serviceWorker" in navigator)||!("caches" in window))return "none";
  return offlineState&&offlineState.shell?"ready":"pending";
}
/* Voce delle audioguide: per ogni lingua, la voce registrata (Sara in italiano, Emma in inglese; predefinita) o la
   voce del dispositivo, solo se il browser ne ha una per quella lingua. Stessa preferenza del lettore (vivi-roma:ascolto:v1),
   salvata subito sul dispositivo. */
const LISTEN_KEY="vivi-roma:ascolto:v1",REC_VOICES={it:"Sara",en:"Emma"};
function listenPrefs(){try{return JSON.parse(localStorage.getItem(LISTEN_KEY)||"null")||{};}catch(e){return {};}}
function deviceVoiceFor(lang){
  try{return "speechSynthesis" in window&&speechSynthesis.getVoices().some(v=>(v.lang||"").toLowerCase().replace("_","-").startsWith(lang));}catch(e){return false;}
}
function syncVoiceSettings(){
  const p=listenPrefs(),eng=p.engine||{};
  for(const sel of document.querySelectorAll(".set-voice select")){
    /* predefinita: voce del dispositivo se presente (come nel lettore), altrimenti quella registrata */
    const lang=sel.dataset.vlang,dev=deviceVoiceFor(lang),val=dev&&(eng[lang]||"tts")==="tts"?"tts":"rec";
    const opts=(dev?[["tts",t("settings.voiceDevice")]]:[]).concat([["rec",t("settings.voiceRec",{name:REC_VOICES[lang]})]]);
    sel.replaceChildren(...opts.map(([v,txt])=>{const o=document.createElement("option");o.value=v;o.textContent=txt;o.selected=v===val;return o;}));
    sel.disabled=opts.length<2;
  }
}
function setVoicePref(lang,val){
  const p=listenPrefs();p.engine=p.engine||{};p.engine[lang]=val;
  try{localStorage.setItem(LISTEN_KEY,JSON.stringify(p));}catch(e){}
  const s=$("#setVoiceSaved");if(s)s.textContent=t("settings.voiceSaved");
  window.dispatchEvent(new CustomEvent("vivi:voice-pref",{detail:{lang,engine:val}}));
}
document.querySelectorAll(".set-voice select").forEach(sel=>sel.addEventListener("change",()=>setVoicePref(sel.dataset.vlang,sel.value)));
try{if("speechSynthesis" in window&&speechSynthesis.addEventListener)speechSynthesis.addEventListener("voiceschanged",()=>syncVoiceSettings());}catch(e){}
function syncSettings(){
  const l=getLang();
  syncVoiceSettings();
  $("#setLangIt").setAttribute("aria-pressed",String(l==="it"));
  $("#setLangEn").setAttribute("aria-pressed",String(l==="en"));
  const nl=$("#navLang");if(nl)nl.value=l;
  const o=offlineInfo();
  $("#offlineState").textContent=t("settings.offline."+o);$("#offlineState").dataset.state=o;
  $("#offlineText").textContent=t("settings.offline."+o+"Text");
  $("#privacyMetrics").textContent=t(metricsActive?"settings.privacy.metricsOn":"settings.privacy.metricsOff");
  syncVersion();
}
/* Versione: quella dell'app (APP_VERSION) e l'impronta dei file installati, chiesta al service worker. */
const APP_VERSION="0.1.0";
let buildId=null;
function syncVersion(){
  const v=$("#appVersion");if(!v)return;
  v.textContent=t("settings.versionValue",{id:APP_VERSION})+(buildId?" · "+t("settings.build",{id:buildId.slice(0,7)}):"");
}
function askBuild(){
  const c=navigator.serviceWorker&&navigator.serviceWorker.controller;if(!c||typeof MessageChannel!=="function")return;
  const ch=new MessageChannel();
  ch.port1.onmessage=e=>{if(e.data&&typeof e.data.version==="string"){buildId=e.data.version;syncVersion();}};
  try{c.postMessage({type:"vivi:version"},[ch.port2]);}catch(e){}
}
/* Dati salvati su questo dispositivo: viaggi, ultimo viaggio aperto, lingua, viaggio in corso, copie offline di foto e mappa. */
async function syncData(){
  const n=getStore().list().trips.length;
  $("#dataTrips").textContent=n?t("trips.count",{n}):t("settings.data.noTrips");
  $("#delTrips").disabled=!n;
  let photos=0;
  try{if("caches" in window&&await caches.has(IMG_CACHE))photos=(await (await caches.open(IMG_CACHE)).keys()).length;}catch(e){}
  $("#dataPhotos").textContent=photos?t("settings.data.photos",{n:photos}):t("settings.data.noPhotos");
}
async function deleteAllTrips(){
  const n=getStore().list().trips.length;if(!n)return;
  if(!await confirmDialog(t("settings.data.delTripsConfirm",{n}),{title:"settings.data.delTripsTitle",ok:"settings.data.delTripsOk"}))return;
  let ok=true;
  try{localStorage.removeItem("vivi-roma:viaggi:v1");Object.keys(localStorage).filter(k=>k.startsWith(PROGRESS_KEY)).forEach(k=>localStorage.removeItem(k));}catch(e){ok=false;}
  setLast(null);
  if(state.savedId){state.savedId=null;syncSaveBtn();setTripStatus(null);saveSession();}
  renderTrips();syncData();
  toast(t(ok?"settings.data.tripsDeleted":"toast.deleteFailed"));
  $("#settingsTitle").focus();
}
async function deleteAllData(){
  if(!await confirmDialog(t("settings.data.delAllConfirm"),{title:"settings.data.delAllTitle",ok:"settings.data.delAllOk"}))return;
  try{Object.keys(localStorage).filter(k=>k.startsWith("vivi-roma:")).forEach(k=>localStorage.removeItem(k));}catch(e){}
  try{Object.keys(sessionStorage).filter(k=>k.startsWith("vivi-roma:")).forEach(k=>sessionStorage.removeItem(k));}catch(e){}
  try{if("caches" in window)for(const k of await caches.keys())if(k===IMG_CACHE||k.startsWith("vivi-roma-tiles-")||k.startsWith("vivi-roma-offline-")||k.startsWith("vivi-roma-audio-")||k.startsWith("vivi-roma-voice-"))await caches.delete(k);}catch(e){}
  /* si riparte da zero, senza ricaricare dalla rete: la guida resta utilizzabile anche offline */
  try{sessionStorage.setItem("vivi-roma:cancellato","1");}catch(e){}
  history.replaceState(null,"",location.pathname+location.search+"#impostazioni");
  location.reload();
}
/* ---------- Menu (☰): pannello a scomparsa su smartphone e tablet; su computer la stessa navigazione è la barra laterale ---------- */
const desktopNav=()=>window.matchMedia("(min-width:1024px)").matches;
let menuOpener=null;
function menuOpen(){return document.documentElement.classList.contains("menu-open");}
function syncMenuButtons(on){$$("[data-menu]").forEach(b=>b.setAttribute("aria-expanded",String(on)));}
function openMenu(btn){
  if(desktopNav()||menuOpen())return;
  menuOpener=btn||document.activeElement;
  const sc=$("#navScrim");sc.hidden=false;void sc.offsetWidth;
  document.documentElement.classList.add("menu-open");syncMenuButtons(true);
  requestAnimationFrame(()=>{const c=$("#navClose");if(c)c.focus({preventScroll:true});});
}
function closeMenu({restore=false}={}){
  if(!menuOpen())return;
  document.documentElement.classList.remove("menu-open");syncMenuButtons(false);
  setTimeout(()=>{if(!menuOpen())$("#navScrim").hidden=true;},reduceMotion()?0:320);
  if(restore&&menuOpener&&menuOpener.isConnected&&menuOpener.offsetParent)menuOpener.focus({preventScroll:true});
  menuOpener=null;
}
function initMenu(){
  $$("[data-menu]").forEach(b=>b.addEventListener("click",()=>menuOpen()?closeMenu({restore:true}):openMenu(b)));
  $("#navClose").addEventListener("click",()=>closeMenu({restore:true}));
  $("#navScrim").addEventListener("click",()=>closeMenu({restore:true}));
  $("#appNav").addEventListener("click",e=>{if(e.target.closest("a"))closeMenu();});
  document.addEventListener("keydown",e=>{
    if(!menuOpen())return;
    if(e.key==="Escape"){e.preventDefault();closeMenu({restore:true});return;}
    if(e.key!=="Tab")return;
    const f=$$("#appNav a,#appNav button,#appNav select").filter(x=>x.offsetParent);if(!f.length)return;
    const first=f[0],last=f[f.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  });
  window.matchMedia("(min-width:1024px)").addEventListener("change",()=>closeMenu());
  $$("[data-back]").forEach(b=>b.addEventListener("click",appBack));
}
/* ---------- Home: barra che diventa piena scorrendo, parallasse della copertina e della fascia finale ---------- */
function initHomeMotion(){
  const hero=$("#home"),img=$("#heroMedia img"),bar=$(".home-bar"),inner=$(".hero-inner"),band=$(".home-band"),bandImg=$(".hb-photo");
  $("#heroExplore").addEventListener("click",()=>navigate("luoghi"));
  let ticking=false;
  const frame=()=>{
    ticking=false;
    if(screen!=="scopri")return;
    const y=window.scrollY,h=hero.offsetHeight;
    if(bar)bar.classList.toggle("solid",y>h-(bar.offsetHeight||64)-8);
    if(reduceMotion())return;
    if(y<h){
      img.style.transform="translate3d(0,"+(y*0.28).toFixed(1)+"px,0) scale("+(1.06+y/h*0.04).toFixed(4)+")";
      inner.style.opacity=String(Math.max(0,1-y/(h*0.5)).toFixed(3));
      inner.style.transform="translate3d(0,"+(y*0.14).toFixed(1)+"px,0)";
    }
    if(band&&bandImg){
      const r=band.getBoundingClientRect(),vh=window.innerHeight;
      if(r.bottom>0&&r.top<vh){const k=(r.top+r.height/2-vh/2)/vh;bandImg.style.transform="translate3d(0,"+(k*-40).toFixed(1)+"px,0) scale(1.12)";}
    }
  };
  const ask=()=>{if(!ticking){ticking=true;requestAnimationFrame(frame);}};
  window.addEventListener("scroll",ask,{passive:true});
  window.addEventListener("resize",ask,{passive:true});
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change",()=>{
    if(reduceMotion()){img.style.transform="";inner.style.opacity="";inner.style.transform="";if(bandImg)bandImg.style.transform="";}
    ask();
  });
  ask();
}
let metricsActive=false;
function initApp(){
  history.scrollRestoration="manual";
  /* link interni (#crea, #viaggi…): navigazione tra schermate invece del salto nella pagina */
  document.addEventListener("click",e=>{
    const a=e.target.closest&&e.target.closest('a[href^="#"]');
    if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.classList.contains("skip"))return;
    const r=routeOf(a.getAttribute("href"));if(r==="link")return;
    e.preventDefault();navigate(r);
  });
  window.addEventListener("popstate",()=>{
    if(pendingNav){const f=pendingNav;pendingNav=null;f();return;}
    let st=histState();
    if(!st){   /* indirizzo scritto o link esterno con #…: diventa una voce dell'app, con una schermata precedente a cui tornare */
      const r=routeOf(location.hash);if(r==="link"){location.reload();return;}
      st={vivi:1,r,d:1,...(r==="crea"?{q0:1,qs:firstOpenStep()}:{})};
      history.replaceState(st,"",location.href);
    }
    render(st.r,st);
  });
  $("#qzClose").addEventListener("click",closeQuiz);
  $("#qzBack").addEventListener("click",goBack);
  $("#crea").addEventListener("keydown",e=>{if(e.key==="Escape"&&$("#genScreen").hidden){e.preventDefault();closeQuiz();}});
  $("#resBack").addEventListener("click",appBack);
  $("#curOpen").addEventListener("click",()=>openStop(state.active,state.cur[state.active]));
  $("#curNext").addEventListener("click",goNextStop);
  $("#curMap").addEventListener("click",openMapView);
  $("#resMapBtn").addEventListener("click",openMapView);
  $("#heroMap").addEventListener("click",openMapView);
  $("#tmapOpen").addEventListener("click",openMapView);
  initExplore();
  initHomeXp();
  $("#startTrip").addEventListener("click",startTrip);
  $("#voiceLib").addEventListener("click",()=>{unlockSpeech();loadVoice().then(m=>{if(m)m.openLibrary();else toast(t("voice.loadErrShort"));});});
  /* «Elenco»: dalla mappa all'itinerario (indietro se si è arrivati dall'itinerario; altrimenti nuova voce,
     anche se la schermata mostrata è già quella dell'itinerario) */
  $("#mapList").addEventListener("click",()=>{const st=histState();if(st&&st.from==="itinerario")history.back();else{pushState("itinerario",null);render("itinerario",histState());}});
  initSheet();initMapSheet();initMenu();initHomeMotion();initTripMotion();
  $("#heroSample").addEventListener("click",openSample);
  $("#resumeCard").addEventListener("click",onResume);
  $("#setLangIt").addEventListener("click",()=>setLangTo("it"));
  $("#setLangEn").addEventListener("click",()=>setLangTo("en"));
  $$("[data-contact=report]").forEach(a=>armMail(a,()=>({subject:t("contact.reportSubject"),body:t("contact.reportBody")})));
  $("#year").textContent=new Date().getFullYear();
  window.addEventListener("scroll",()=>{if(screen==="itinerario")syncResBar();},{passive:true});
  if("serviceWorker" in navigator)navigator.serviceWorker.addEventListener("controllerchange",()=>{askBuild();refreshOffline();keepHomeImages();});
  afterLoad(keepHomeImages);
  askBuild();whenIdle(refreshOffline);
  $("#delTrips").addEventListener("click",deleteAllTrips);
  $("#delAll").addEventListener("click",deleteAllData);
  try{if(sessionStorage.getItem("vivi-roma:cancellato")){sessionStorage.removeItem("vivi-roma:cancellato");setTimeout(()=>toast(t("settings.data.allDeleted")),300);}}catch(e){}
  whenIdle(()=>import("./metrics-config.js").then(({METRICS_CONFIG:c})=>{metricsActive=!!(c&&(c.events||c.webAnalyticsToken)&&(c.hosts||[]).includes(location.hostname));syncSettings();},()=>{}));
  initQuick();syncSettings();
}
function startRoute(){
  const r=routeOf(location.hash);
  const st={vivi:1,r:r==="link"?"scopri":r,d:0};
  if(st.r==="crea"){st.q0=0;st.qs=firstOpenStep();}
  history.replaceState(st,"",st.r==="crea"||st.r!=="scopri"?location.href:urlFor("scopri"));
  render(st.r,st,{initial:true});
}

async function init(){
  /* lingua iniziale: scelta salvata → lingua del dispositivo → italiano (la scelta automatica non viene salvata) */
  let l=detectLang(storageOrNull(),navigator.languages||[navigator.language]);
  if(!await loadLang(l))l="it";
  setLang(l,null);
  $("#year").textContent=new Date().getFullYear();
  buildQuiz();syncOptions();setStep(0,false);
  $("#nextBtn").addEventListener("click",goNext);
  $("#prevBtn").addEventListener("click",goBack);
  $("#quizForm").addEventListener("submit",e=>{
    e.preventDefault();
    if(state.step!==visible()[visible().length-1])goNext();else submitQuiz();
  });
  $("#editBtn").addEventListener("click",()=>openQuizAt(visible()[0]));
  $("#printBtn").addEventListener("click",()=>{track("print");window.print();});
  $("#tripsMore").addEventListener("click",()=>{const k=tripsShown;tripsShown=Infinity;renderTrips();const c=$$("#tripList .tc-open")[k];if(c)c.focus();});
  $("#saveBtn").addEventListener("click",saveCurrent);
  $("#shareBtn").addEventListener("click",shareCurrent);
  $("#copyBtn").addEventListener("click",()=>copyText($("#shareText").value));
  /* In stampa servono tutte le informazioni: si aprono le parti a scomparsa. */
  /* in stampa (PDF) si aprono le sezioni richiudibili, compreso «Da sapere»; dopo, «Da sapere» torna com'era */
  let notesWasOpen=null;
  window.addEventListener("beforeprint",()=>{$$("details.more").forEach(d=>{d.open=true;});const n=$("details.res-notes");if(n){notesWasOpen=n.open;n.open=true;}});
  window.addEventListener("afterprint",()=>{const n=$("details.res-notes");if(n&&notesWasOpen===false)n.open=false;notesWasOpen=null;});
  $("#langToggle").addEventListener("click",toggleLang);
  $("#navLang").addEventListener("change",e=>{const v=e.target.value;setLangTo(v).then(()=>{e.target.value=getLang();});});
  $$("[data-contact]").forEach(a=>armMail(a,()=>({subject:t("contact.subject")})));
  initCategories();initRail();initHero();initReveal();initApp();
  if(getLang()!=="it")applyLang();else{$("#langToggle").setAttribute("lang","en");renderTrips();}
  document.documentElement.classList.remove("i18n-wait");   /* testi pronti: la pagina diventa visibile */
  if(/[?&]vivitest\b/.test(location.search))window.__vivi=state;   /* solo per i test automatici */
  if(/[?&]photocheck/.test(location.search))runPhotoAudit();
  if(!openFromLink())startRoute();
}
init();
registerSW();
/* Cloudflare Web Analytics: solo se configurato (js/metrics-config.js), a pagina caricata e con il browser libero. */
function whenIdle(f){(window.requestIdleCallback||(g=>setTimeout(g,1500)))(f,{timeout:5000});}
const startMetrics=()=>whenIdle(()=>{loadContact();loadMetrics().then(m=>{if(m)m.startWebAnalytics();});});
if(document.readyState==="complete")startMetrics();else window.addEventListener("load",startMetrics,{once:true});
