/* VIVI Roma 2.0 — VIVI Live (fase 2): la schermata del viaggio in corso.
   Si scarica solo quando l'utente preme «Inizia il viaggio» o «Riprendi il viaggio» (indirizzo #live).
   Le regole sono in live.js; qui c'è la schermata: foto immersiva della tappa, saluto, avanzamento,
   indicazioni, storia, «Visitata», prossima destinazione, «Di cosa hai bisogno?» con le proposte,
   il programma di oggi e i riepiloghi di fine giornata e di fine viaggio.
   Una tappa diventa visitata solo quando l'utente lo dice: la posizione non segna nulla da sola.
   La posizione si chiede solo quando l'utente la vuole (una lettura, nessun tracciamento) e resta in memoria. */
import {entry} from "./timing.js";
import {localDate} from "./calendar.js";
import {t,num1,numHalf,placeText,areaText,placeGloss,getLang,paceLabel,addTexts} from "./i18n.js";
import {IT as TXT_IT,EN as TXT_EN} from "./i18n/companion.js";
addTexts(TXT_IT,TXT_EN);   /* testi della modifica e di VIVI Live, scaricati con questo modulo */
import {makeModel,extraOf,placeOf} from "./editor.js";
import {ACTIONS,propose,dayPart,dayProgress,tripProgress,remainingMins,nextIndex,distanceTo,dayIntro,daySummary,tripSummary,
  liveTimes,variant,closedHint,verified,isDone} from "./live.js";

let C=null,root=null,open_=false,returnFocus=null,pos=null,introSeen=new Set(),summary=null,prop=null,lastKey="";
/* VIVI Voice: all'arrivo a una nuova tappa VIVI propone l'audioguida (mai in automatico) */
let arrival=null,hooks=null;const arrivalOff=new Set();
const POS_TTL=10*60*1000;   /* la posizione letta vale 10 minuti, poi si richiede */
const S=()=>C.state;
const plan=()=>S().plan;
const model=()=>makeModel(plan().days.map(d=>d.stops.map(s=>s.id)),plan().extra);
const here=()=>C.here()||(pos&&Date.now()-pos.at<POS_TTL?pos:null);
const ICON_ACT={hungry:"utensils",tired:"moon",short:"clock",rain:"umbrella",pause:"coffee",near:"locate",different:"sparkle",sunset:"sunset",skip:"skip",change:"refresh"};
/* icone di VIVI Live (stesso tratto delle icone dell'app) */
const LIVE_ICONS={
  umbrella:'<path d="M3 12a9 9 0 0 1 18 0Z"/><path d="M12 12v6.5a2.5 2.5 0 0 1-5 0"/><path d="M12 3v0"/>',
  locate:'<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/><circle cx="12" cy="12" r="7"/>',
  sunset:'<path d="M4 17h16M7 20.5h10"/><path d="M7.5 17a4.5 4.5 0 0 1 9 0"/><path d="M12 4v4M5.2 8.7l1.6 1.6M18.8 8.7l-1.6 1.6M2.5 13.5h2M19.5 13.5h2"/>',
  skip:'<path d="M5 5.5 14 12l-9 6.5Z"/><path d="M18.5 5.5v13"/>',
  flag:'<path d="M5 21V4M5 4h11.5l-2 4 2 4H5"/>',
  map:'<path d="m9 4.5-5 2v13l5-2 6 2 5-2v-13l-5 2Z"/><path d="M9 4.5v13M15 6.5v13"/>',
  list:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/>'
};
function ic(name){
  if(!LIVE_ICONS[name])return C.icon(name);
  const s=C.el("span",{class:"ico","aria-hidden":"true"});
  s.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" focusable="false">'+LIVE_ICONS[name]+'</svg>';
  return s;
}
const hrs=m=>numHalf(m);
const kmT=k=>k<1?t("live.m",{m:Math.round(k*1000/50)*50}):t("live.km",{km:num1(k)});
const photoBox=(p,w,cls="")=>{const b=C.el("span",{class:"lv-ph "+cls,"aria-hidden":"true"});const ph=p&&C.PHOTOS[p.id];if(ph)C.placePhoto(b,ph,"",w);else b.append(C.icon("pin"));return b;};

/* ---------- Apertura e chiusura ---------- */
export function init(ctx){
  C=ctx;
  root=C.el("div",{id:"live",class:"live",role:"dialog","aria-modal":"true","aria-labelledby":"liveTitle",hidden:true});
  root.addEventListener("keydown",e=>{
    if(e.key!=="Escape")return;
    if(prop){e.preventDefault();closeProp();}
    else if(summary){e.preventDefault();closeSummary();}
  });
  document.body.append(root);
  import("./data/audio-meta.js").then(m=>{hooks=m.META;if(open_)render({});}).catch(()=>{});
  /* la scheda del luogo si apre sopra Live: mentre è aperta Live non riceve il focus */
  new MutationObserver(()=>{if(open_){root.inert=document.documentElement.classList.contains("sheet-open");const app=C.$("#app");if(app)app.inert=true;}})
    .observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
}
export const isOpen=()=>open_;
export function open(){
  if(!plan())return;
  if(!open_){
    returnFocus=document.activeElement;
    open_=true;root.hidden=false;document.documentElement.classList.add("live-open");
    const app=C.$("#app");if(app)app.inert=true;
    if(!C.reduceMotion()){root.classList.remove("lv-in");void root.offsetWidth;root.classList.add("lv-in");}
    C.track("live_open");
  }
  render({focus:true});
}
export function close(){
  if(!open_)return;
  open_=false;root.hidden=true;root.inert=false;prop=null;summary=null;
  document.documentElement.classList.remove("live-open");
  const app=C.$("#app");if(app&&!document.documentElement.classList.contains("sheet-open"))app.inert=false;
  root.replaceChildren();
}
export function refresh(){if(open_)render({});}

/* ---------- Stato corrente ---------- */
function snapshot(){
  const st=S(),di=st.active,m=model(),visited=st.visited||m.days.map(g=>g.map(()=>false));
  const cur=Math.min(st.cur?st.cur[di]||0:0,m.days[di].length-1);
  const visitedIds=[];m.days.forEach((g,dj)=>g.forEach((id,i)=>{if(isDone(visited,dj,i))visitedIds.push(id);}));
  const T=liveTimes(m,di,visited,cur,st.answers,{start:st.plan&&st.plan.start});
  return {T,st,di,m,visited,cur,visitedIds,days:m.days.length,p:placeOf(m.days[di][cur])};
}

/* ---------- Disegno della schermata ---------- */
function render({focus=false}={}){
  const x=snapshot(),{el}=C;
  const dp=dayProgress(x.m,x.di,x.visited),tp=tripProgress(x.m,x.visited);
  const key=x.di+"|"+x.cur;
  const changed=lastKey&&lastKey!==key;lastKey=key;
  if(changed&&!isDone(x.visited,x.di,x.cur))arrival=x.p.id;
  const sc=root.querySelector(".lv-scroll"),y=sc?sc.scrollTop:0;
  root.replaceChildren(
    el("div",{class:"lv-scroll"},
      hero(x,dp),
      el("div",{class:"lv-body"},
        intro(x,dp),
        arrivalCard(x),
        primary(x),
        rescueCard(x),
        nextCard(x),
        needs(x),
        dayList(x,dp,tp))),
    prop?propSheet(x):null,
    summary?summaryView(x):null);
  const nsc=root.querySelector(".lv-scroll");if(nsc&&!changed)nsc.scrollTop=y;
  if(changed&&!C.reduceMotion()){const h=root.querySelector(".lv-hero");if(h)h.classList.add("lv-swap");}
  if(focus){const h=root.querySelector("#liveTitle");if(h)h.focus({preventScroll:true});}
  if(!summary&&dp.complete&&!introSeen.has("done-"+x.di)){introSeen.add("done-"+x.di);openSummary(x.di);}
}
function hero(x,dp){
  const {el,icon}=C,p=x.p,part=dayPart(new Date());
  const last=nextIndex(x.m,x.di,x.visited,x.cur)<0&&!isDone(x.visited,x.di,x.cur);
  const v=variant(last?"last":"greet",x.di+"|"+x.cur+"|"+part);
  const greet=last?t("live.last"+v):t("live.hi."+part+v,{n:x.di+1});
  const segs=x.m.days[x.di].map((id,i)=>el("span",{class:"lv-seg"+(isDone(x.visited,x.di,i)?" done":"")+(i===x.cur?" cur":"")}));
  const ph=photoBox(p,1280,"lv-hero-ph");
  return el("header",{class:"lv-hero"},
    ph,
    el("div",{class:"lv-top"},
      el("button",{type:"button",class:"lv-round","aria-label":t("live.toItinerary"),onclick:()=>C.navigate("itinerario")},ic("list")),
      el("p",{class:"lv-daychip"},el("span",{text:t("live.dayOf",{n:x.di+1,total:x.days})})),
      el("button",{type:"button",class:"lv-round","aria-label":t("live.toMap"),onclick:()=>C.navigate("mappa")},ic("map"))),
    el("div",{class:"lv-hero-txt"},
      el("p",{class:"lv-greet",text:greet}),
      el("p",{class:"lv-kicker",text:t("live.stopOf",{n:x.cur+1,total:x.m.days[x.di].length})+" · "+areaText(p.area)}),
      el("h2",{id:"liveTitle",tabindex:"-1",lang:"it",text:p.name}),
      placeGloss(p)?el("p",{class:"lv-gloss",text:placeGloss(p)}):null,
      el("div",{class:"lv-prog",role:"progressbar","aria-valuemin":"0","aria-valuemax":String(dp.total),"aria-valuenow":String(dp.done),"aria-label":t("live.progAria",{done:dp.done,total:dp.total})},segs),
      el("p",{class:"lv-prog-t",text:t("live.prog",{done:dp.done,total:dp.total})})));
}
function intro(x,dp){
  if(dp.done||x.cur>0||introSeen.has("intro-"+x.di))return null;
  const {el}=C,d=dayIntro(x.m,x.di,x.visited,new Date());
  return el("section",{class:"lv-intro","aria-label":t("live.introAria")},
    el("span",{class:"lv-avatar","aria-hidden":"true",text:"V"}),
    el("div",null,
      el("p",{class:"lv-intro-t",text:t("live.intro."+d.part+d.v,{areas:d.areas.map(areaText).join(t("live.and")),first:d.first.name,n:x.di+1})}),
      el("p",{class:"lv-intro-m",text:t("live.introMeta",{n:d.stops,h:hrs(d.mins)})}),
      el("button",{type:"button",class:"btn btn-red btn-sm",onclick:()=>{introSeen.add("intro-"+x.di);render({});}},t("live.go"))));
}
function arrivalCard(x){
  const {el}=C,p=x.p;
  if(arrival!==p.id||arrivalOff.has(p.id))return null;
  const hk=hooks&&hooks[p.id]?hooks[p.id][getLang()].hook:null;
  const off=()=>{arrivalOff.add(p.id);render({});};
  return el("section",{class:"lv-arrive","aria-label":t("live.arriveListen")},
    el("span",{class:"lv-avatar","aria-hidden":"true",text:"V"}),
    el("div",null,
      el("p",{class:"lv-intro-t",text:t("live.arrive",{name:p.name})+(hk?" "+hk.replace(/^[^.!?]*[.!]\s*/,""):"")}),
      el("div",{class:"lv-arrive-b"},
        el("button",{type:"button",class:"btn btn-red btn-sm",onclick:()=>{arrivalOff.add(p.id);C.listen(p.id,"full");render({});}},C.icon("headphones"),t("live.arriveListen")),
        el("button",{type:"button",class:"btn-link",onclick:off},t("live.arriveLater")))));
}
function primary(x){
  const {el}=C,p=x.p,done=isDone(x.visited,x.di,x.cur);
  return el("div",{class:"lv-primary"},
    el("a",{class:"lv-act",href:C.dirUrl(p),target:"_blank",rel:"noopener","aria-label":t("live.dirAria",{name:p.name})},ic("walk"),el("span",{text:t("live.dir")})),
    el("button",{type:"button",class:"lv-act lv-listen",onclick:()=>C.listen(p.id,"full"),"aria-label":t("live.listenAria",{name:p.name})},C.icon("headphones"),el("span",{text:t("live.listen")})),
    el("button",{type:"button",class:"lv-act",onclick:()=>C.openStop(x.di,x.cur),"aria-label":t("live.storyAria",{name:p.name})},ic("book"),el("span",{text:t("live.story")})),
    el("button",{type:"button",class:"lv-act lv-visit"+(done?" on":""),"aria-pressed":String(done),onclick:()=>markVisited(x)},C.icon("check"),el("span",{text:t(done?"live.visited":"live.visit")})));
}
function markVisited(x){
  const done=isDone(x.visited,x.di,x.cur);
  if(done){C.setVisited(x.di,x.cur,false,{advance:false});C.toast(t("live.unmarked",{name:x.p.name}));return;}
  C.setVisited(x.di,x.cur,true);
  C.track("live_visit");
  const after=snapshot();
  const msg=dayProgress(after.m,after.di,after.visited).complete?t("live.dayComplete"):t("live.marked",{name:x.p.name});
  C.toast(msg);
}
const hm=m=>Math.floor(m/60)%24+":"+String(m%60).padStart(2,"0");
/* Una tappa di oggi che si perderebbe: finché si è in tempo si propone di andarci subito */
function rescueCard(x){
  const r=x.T.rescue;if(!r)return null;
  const {el}=C,q=placeOf(x.m.days[x.di][r.i]);
  return el("section",{class:"lv-rescue"},C.icon("clock"),
    el("div",null,
      el("p",{class:"lv-rescue-t",text:t(r.ok?"live.rescue":"live.rescueNo",{name:q.name,time:hm(r.at)})}),
      r.ok?el("button",{type:"button",class:"btn btn-red btn-sm",onclick:()=>C.setCurrent(x.di,r.i)},t("live.rescueGo")):null));
}
function nextCard(x){
  const {el}=C,ni=nextIndex(x.m,x.di,x.visited,x.cur);
  const r=remainingMins(x.m,x.di,x.visited,x.cur);
  const rem=r.total?el("p",{class:"lv-rem"},C.icon("clock"),t("live.remaining",{h:hrs(r.total)})):null;
  if(ni<0){
    const nd=x.m.days[x.di+1];
    return el("section",{class:"lv-next is-end"},
      el("p",{class:"lv-label",text:t(nd?"live.lastToday":"live.lastTrip")}),
      nd?el("button",{type:"button",class:"lv-next-btn",onclick:()=>openSummary(x.di)},photoBox(placeOf(nd[0]),240),
        el("span",{class:"lv-next-txt"},el("strong",{text:t("live.tomorrow",{n:x.di+2})}),el("span",{text:t("live.endDay")})),C.icon("chevR")):
        el("button",{type:"button",class:"btn btn-line btn-sm",onclick:()=>openSummary(x.di)},ic("flag"),t("live.endTrip")),rem);
  }
  const q=placeOf(x.m.days[x.di][ni]),h=here();
  const d=distanceTo(x.m,x.di,ni,{here:h,from:x.cur});
  return el("section",{class:"lv-next"},
    el("p",{class:"lv-label",text:t("live.next")}),
    el("button",{type:"button",class:"lv-next-btn",onclick:()=>{C.setCurrent(x.di,ni);}},
      photoBox(q,240),
      el("span",{class:"lv-next-txt"},
        el("strong",{lang:"it",text:q.name}),
        el("span",{text:[areaText(q.area),d?t(d.from==="here"?"live.distYou":"live.distStop",{d:kmT(d.km)}):null].filter(Boolean).join(" · ")}),
        x.T.at[ni]!=null?el("b",{class:"lv-at",text:t(x.T.live?"live.atFrom":"live.atPlan",{time:hm(x.T.at[ni])})}):null),
      C.icon("chevR")),
    rem,
    el("p",{class:"lv-fine",text:t("live.estimates")}));
}
function needs(x){
  const {el}=C;
  return el("section",{class:"lv-needs","aria-labelledby":"lvNeedsT"},
    el("h3",{id:"lvNeedsT",text:t("live.needs")}),
    el("p",{class:"lv-needs-sub",text:t("live.needsSub")}),
    el("div",{class:"lv-grid"},ACTIONS.map(a=>el("button",{type:"button",class:"lv-tile lv-t-"+a,onclick:()=>runAction(a)},
      el("span",{class:"lv-tile-ic"},ic(ICON_ACT[a])),el("span",{class:"lv-tile-t",text:t("live.act."+a)})))));
}
function dayList(x,dp,tp){
  const {el}=C;
  return el("section",{class:"lv-day","aria-labelledby":"lvDayT"},
    el("div",{class:"lv-day-head"},
      el("h3",{id:"lvDayT",text:t("live.list")}),
      el("p",{text:t("live.tripProg",{done:tp.done,total:tp.total})})),
    el("ol",{class:"lv-list"},x.m.days[x.di].map((id,i)=>{
      const p=placeOf(id),done=isDone(x.visited,x.di,i),cur=i===x.cur;
      return el("li",{class:(done?"done ":"")+(cur?"cur":"")},
        el("button",{type:"button",class:"lv-li",onclick:()=>C.setCurrent(x.di,i),"aria-current":cur?"step":null},
          el("span",{class:"lv-dot","aria-hidden":"true"},done?C.icon("check"):String(i+1)),
          photoBox(p,112,"sm"),
          el("span",{class:"lv-li-t"},el("strong",{lang:"it",text:p.name}),el("span",{text:p.customMins?t("live.minsCustom",{min:p.customMins}):p.time}),
            x.T.issue[i]&&!done?el("span",{class:"lv-li-late",text:t(x.T.issue[i].k==="early"?"time.early":"time.late",{time:hm(x.T.issue[i].at)})}):null,
            done?el("span",{class:"sr-only",text:t("live.visited")}):null),
          !done&&x.T.at[i]!=null&&!(x.T.live&&cur)?el("b",{class:"lv-li-at"},el("span",{class:"sr-only",text:t("time.arrive")+" "}),hm(x.T.at[i])):null));
    })),
    el("div",{class:"lv-day-foot"},
      el("button",{type:"button",class:"btn-link",onclick:()=>C.navigate("itinerario")},ic("list"),t("live.fullItinerary")),
      el("button",{type:"button",class:"btn-link",onclick:()=>openSummary(x.di)},ic("flag"),t(x.di<x.days-1?"live.endDay":"live.endTrip"))));
}

/* ---------- «Di cosa hai bisogno?»: proposte ---------- */
function ctxFor(extra={}){
  const x=snapshot();
  return {model:x.m,answers:S().answers,di:x.di,cur:x.cur,visited:x.visited,visitedIds:x.visitedIds,now:new Date(),here:here(),hasOrig:!!S().orig,...extra};
}
function runAction(a,extra={}){
  const r=propose(a,ctxFor(extra));
  prop={a,r,k:0,extra};
  C.track("live_action",{action:a});
  render({});
  const f=root.querySelector(".lv-sheet .lv-focus, .lv-sheet button");if(f)f.focus({preventScroll:true});
}
function closeProp(){
  const a=prop&&prop.a;prop=null;render({});
  const b=a&&root.querySelector(".lv-t-"+a);if(b)b.focus({preventScroll:true});
}
function askLocation(){
  if(!navigator.geolocation){C.toast(t("live.noGeo"));runAction("near",{allowStopRef:true});return;}
  C.toast(t("live.locating"));
  navigator.geolocation.getCurrentPosition(g=>{
    pos={lat:g.coords.latitude,lng:g.coords.longitude,at:Date.now()};
    /* fuori Roma la posizione non aiuta: si usa la tappa corrente */
    if(Math.abs(pos.lat-41.9)>0.35||Math.abs(pos.lng-12.5)>0.45){pos=null;C.toast(t("live.farAway"));runAction("near",{allowStopRef:true});return;}
    runAction("near");
  },()=>{C.toast(t("live.geoDenied"));runAction("near",{allowStopRef:true});},{enableHighAccuracy:false,timeout:12000,maximumAge:120000});
}
function effectLines(e){
  const {el}=C;if(!e)return null;
  const rows=[el("li",null,t("live.eff.stops",{a:e.stops[0],b:e.stops[1]})),el("li",null,t("live.eff.time",{a:hrs(e.mins[0]),b:hrs(e.mins[1])}))];
  e.moved.forEach(m=>rows.push(el("li",null,t("live.eff.moved",{name:placeOf(m.id).name,n:m.to+1}))));
  e.removed.forEach(id=>{if(!e.moved.some(m=>m.id===id))rows.push(el("li",null,t("live.eff.removed",{name:placeOf(id).name})));});
  if(e.mins[1]>e.limit)rows.push(el("li",{class:"warn"},t("live.eff.full")));
  return el("div",{class:"lv-eff"},el("p",{class:"lv-label",text:t("live.eff.title")}),el("ul",null,rows));
}
function placeFacts(c,refKind){
  const {el}=C,p=c.p,bits=[];
  if(c.dist!=null)bits.push(el("span",null,ic("walk"),t(refKind==="here"?"live.distYou":"live.distStop",{d:kmT(c.dist)})));
  bits.push(el("span",null,C.icon("clock"),p.time));
  bits.push(el("span",null,C.icon("coin"),t("fee."+p.fee)));
  const why=[];
  if(c.matches&&c.matches.length)why.push(t("live.why.match",{what:c.matches.slice(0,2).map(C.interestLabel).join(t("live.and"))}));
  if(prop&&prop.a==="rain"&&p.cover)why.push(t("live.cover."+p.cover));
  if(prop&&prop.a==="different")why.push(t("live.why.different"));
  if(prop&&prop.a==="sunset")why.push(t("live.why.sunset",{when:placeText(p.when)}));
  const nw=new Date(),en=c.shut?null:entry(p.id,nw.getHours()*60+nw.getMinutes(),localDate(nw));
  return [
    el("div",{class:"lv-facts"},bits),
    why.length?el("p",{class:"lv-why",text:why.join(" · ")}):null,
    el("p",{class:"lv-check"+(verified(p)?" ok":"")},verified(p)?t("live.verified",{date:p.checked.split("-").reverse().join("/")}):t(p.public?"live.public":"live.unverified"),
      p.hours&&verified(p)?" · "+placeText(p.hours):""),
    c.shut?el("p",{class:"lv-shut",text:t("live.closedToday",{days:placeText(p.closed)})}):en&&en.k?el("p",{class:"lv-shut",text:t(en.k==="early"?"time.shutNow":"time.lateNow",{time:hm(en.at)})}):null];
}
function propSheet(x){
  const {el}=C,{a,r}=prop,opts=r.options,k=Math.min(prop.k,Math.max(0,opts.length-1)),o=opts[k];
  const lead=t(r.lead.key,r.lead.params);
  const head=el("div",{class:"lv-bubble"},el("span",{class:"lv-avatar","aria-hidden":"true",text:"V"}),el("p",{text:lead}));
  let body;
  if(r.ask&&r.ask.key==="live.ask.time"){
    body=[el("p",{class:"lv-q",text:t("live.ask.time")}),
      el("div",{class:"lv-chips"},r.ask.choices.map(m=>el("button",{type:"button",class:"lv-chip lv-focus",onclick:()=>runAction("short",{minutes:m})},t("live.hoursChoice",{h:m/60}))))];
  }else if(r.ask&&r.ask.key==="live.ask.where"){
    body=[el("p",{class:"lv-q",text:t("live.ask.where")}),
      el("div",{class:"lv-chips col"},
        el("button",{type:"button",class:"btn btn-red lv-focus",onclick:askLocation},ic("locate"),t("live.useLocation")),
        el("button",{type:"button",class:"btn btn-line",onclick:()=>runAction("near",{allowStopRef:true})},C.icon("pin"),t("live.useStop",{name:x.p.name}))),
      el("p",{class:"lv-fine",text:t("live.locFine")})];
  }else if(!o){
    body=[el("p",{class:"lv-empty",text:r.note?t(r.note.key):t("live.nothing")})];
  }else{
    const ps=o.places||[];
    body=[
      ps.length?el("div",{class:"lv-opt-media"+(ps.length>1?" multi":"")},ps.slice(0,3).map(c=>photoBox(c.p,ps.length>1?320:720))):el("div",{class:"lv-opt-icon"},ic(o.breakKind?({lunch:"utensils",dinner:"moon",rest:"coffee"})[o.breakKind]:ICON_ACT[a])),
      el("div",{class:"lv-opt"},
        el("h4",{class:"lv-opt-t",text:t(o.key,{...o.params,h:o.params.h})}),
        ps.length===1?placeFacts(ps[0],r.refKind):ps.length>1?el("p",{class:"lv-why",lang:"it",text:ps.map(c=>c.p.name).join(" · ")}):null,
        effectLines(o.effect)),
      r.note?el("p",{class:"lv-fine",text:t(r.note.key)}):null];
  }
  const accept=o&&(o.model||o.edit||o.original);
  const nav=opts.length>1?el("div",{class:"lv-pager"},
    el("button",{type:"button",class:"btn btn-line btn-sm",onclick:()=>{prop.k=(k+1)%opts.length;render({});const b=root.querySelector(".lv-sheet .lv-accept");if(b)b.focus({preventScroll:true});}},C.icon("refresh"),t("live.other")),
    el("span",{class:"lv-count","aria-live":"polite",text:t("live.optOf",{n:k+1,total:opts.length})})):null;
  return el("div",{class:"lv-sheet-wrap"},
    el("div",{class:"lv-scrim",onclick:closeProp}),
    el("section",{class:"lv-sheet",role:"dialog","aria-modal":"true","aria-label":t("live.act."+a)},
      el("div",{class:"lv-sheet-head"},
        el("p",{class:"lv-sheet-k"},ic(ICON_ACT[a]),el("span",{text:t("live.act."+a)})),
        el("button",{type:"button",class:"lv-x","aria-label":t("live.close"),onclick:closeProp},"×")),
      el("div",{class:"lv-sheet-body"},head,body,nav),
      el("div",{class:"lv-sheet-foot"},
        o&&!r.ask?el("button",{type:"button",class:"btn "+(accept?"btn-red":"btn-line")+" lv-accept lv-focus",onclick:()=>acceptOpt(o)},accept?t(o.edit?"live.openEdit":o.original?"live.restore":"live.accept"):t("live.ok")):null,
        el("button",{type:"button",class:"btn-link",onclick:()=>{C.toast(t("live.declined"));closeProp();}},t("live.no")))));
}
async function acceptOpt(o){
  const x=snapshot();
  if(o.edit){prop=null;C.editDay(x.di);return;}
  if(o.original){
    if(!await C.confirmDialog(t("edit.origText"),{title:"edit.origTitle",ok:"edit.origOk"}))return;
    const m=makeModel(S().orig,null);prop=null;C.applyEdit(m.days,null,{status:"status.original"});C.toast(t("edit.origDone"));return;
  }
  if(!o.model){closeProp();return;}
  prop=null;
  C.applyEdit(o.model.days,extraOf(o.model),{status:"status.edited"});
  C.track("live_accept");
  C.toast(t("live.applied"));
}

/* ---------- Fine giornata e fine viaggio ---------- */
function openSummary(di){summary={di};render({});const h=root.querySelector(".lv-sum h2");if(h)h.focus({preventScroll:true});}
function closeSummary(){summary=null;render({});}
function collage(list,w){
  const {el}=C;
  return el("div",{class:"lv-collage n"+Math.min(list.length,6)},list.slice(0,6).map((p,i)=>el("figure",{style:"--i:"+i},photoBox(p,w),el("figcaption",{lang:"it",text:p.name}))));
}
function summaryView(x){
  const {el}=C,di=summary.di,last=di>=x.days-1;
  const s=daySummary(x.m,di,x.visited),tp=s.trip;
  const pct=tp.total?Math.round(tp.done/tp.total*100):0;
  const ring=el("div",{class:"lv-ring",style:"--p:"+pct,role:"img","aria-label":t("live.tripProg",{done:tp.done,total:tp.total})},el("strong",{text:pct+"%"}),el("span",{text:t("live.ofTrip")}));
  if(last){
    const ts=tripSummary(x.m,x.visited);
    return el("section",{class:"lv-sum is-trip",role:"dialog","aria-modal":"true","aria-labelledby":"lvSumT"},
      el("div",{class:"lv-sum-in"},
        el("p",{class:"lv-kicker",text:t("live.tripKicker")}),
        el("h2",{id:"lvSumT",tabindex:"-1",text:ts.seen.length?t("live.trip.title"+ts.v):t("live.trip.empty")}),
        ts.seen.length?collage(ts.seen.map(z=>z.p),480):null,
        el("p",{class:"lv-sum-big",text:ts.seen.length?t("live.trip.count",{n:ts.seen.length,days:ts.days}):t("live.trip.none")}),
        ts.topCats.length?el("p",{class:"lv-why",text:t("live.trip.cats",{what:ts.topCats.map(C.interestLabel).join(t("live.and"))})}):null,
        ring,
        s.toDiscover.length?el("div",{class:"lv-disc"},el("p",{class:"lv-label",text:t("live.toDiscover")}),el("ul",null,s.toDiscover.slice(0,6).map(p=>el("li",{lang:"it",text:p.name})))):null,
        el("p",{class:"lv-fine",text:t("live.sumFine")}),
        el("div",{class:"lv-sum-actions"},
          el("button",{type:"button",class:"btn btn-red",onclick:()=>C.shareCurrent()},C.icon("share"),t("live.share")),
          el("button",{type:"button",class:"btn btn-line",onclick:closeSummary},t("live.backToDay")))));
  }
  const nd=s.next;
  return el("section",{class:"lv-sum",role:"dialog","aria-modal":"true","aria-labelledby":"lvSumT"},
    el("div",{class:"lv-sum-in"},
      el("p",{class:"lv-kicker",text:t("live.dayKicker",{n:di+1})}),
      el("h2",{id:"lvSumT",tabindex:"-1",text:s.seen.length?t("live.day.title"+s.v):t("live.day.empty")}),
      s.seen.length?collage(s.seen,480):null,
      el("p",{class:"lv-sum-big",text:t("live.day.count",{n:s.seen.length,total:s.seen.length+s.missed.length})}),
      ring,
      s.toDiscover.length?el("div",{class:"lv-disc"},el("p",{class:"lv-label",text:t("live.toDiscover")}),el("ul",null,s.toDiscover.slice(0,6).map(p=>el("li",{lang:"it",text:p.name})))):null,
      nd?el("div",{class:"lv-tomorrow"},
        photoBox(nd.stops[0],720),
        el("div",{class:"lv-tm-txt"},
          el("p",{class:"lv-label",text:t("live.nextDay",{n:nd.di+1})}),
          el("strong",{text:C.dayTitle(plan().days[nd.di])}),
          el("span",{text:t("live.nextDayMeta",{n:nd.stops.length,first:nd.stops[0].name})}))):null,
      el("p",{class:"lv-fine",text:t("live.sumFine")}),
      el("div",{class:"lv-sum-actions"},
        nd?el("button",{type:"button",class:"btn btn-red",onclick:()=>{const k=nd.di;summary=null;C.showDay(k);const v=S().visited&&S().visited[k];const f=v?Math.max(0,v.findIndex(z=>!z)):0;C.setCurrent(k,f);render({focus:true});}},t("live.startDay",{n:nd.di+1}),C.icon("chevR")):null,
        el("button",{type:"button",class:"btn btn-line",onclick:closeSummary},t("live.backToDay")))));
}
export const _test={snapshot:()=>snapshot(),get prop(){return prop;}};
