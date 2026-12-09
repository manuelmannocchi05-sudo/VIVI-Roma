/* VIVI Roma 2.0 — interfaccia dell'itinerario dinamico (fase 1).
   Si scarica solo quando l'utente preme «Modifica» su una giornata. La logica è in editor.js (pura, testata);
   qui ci sono i comandi sulle tappe, le finestre di scelta, «Annulla» e le animazioni.
   Ogni modifica è un'azione esplicita dell'utente: il viaggio viene ricostruito dal catalogo e salvato da solo.
   Le proposte per alleggerire una giornata si applicano solo dopo conferma. */
import {t,num1,numHalf,placeText,areaText,paceLabel,placeGloss,getLang,addTexts} from "./i18n.js";
import {IT as TXT_IT,EN as TXT_EN} from "./i18n/companion.js";
addTexts(TXT_IT,TXT_EN);   /* testi della modifica e di VIVI Live, scaricati con questo modulo */
import {timeRange} from "./planner.js";
import {makeModel,cloneModel,extraOf,sameModel,placeOf,stopMins,midMins,dayStats,dayWarnings,addStop,removeStop,replaceStop,moveStop,
  moveToDay,setMins,addBreak,removeBreak,setBreak,defaultBreakAt,recalcRest,alternatives,fixes,searchPlaces,
  MAX_STOPS,MAX_BREAKS,MINS_STEP,MINS_MIN,MINS_MAX,BREAK_KINDS,BREAK_RANGE} from "./editor.js";

let C=null,model=null,history=[],dlg=null,live=null;
const HISTORY_MAX=40;
const S=()=>C.state;
const plan=()=>C.state.plan;
const fmtDate=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d||"");if(!m)return "";
  return getLang()==="en"?new Date(Date.UTC(+m[1],+m[2]-1,+m[3])).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}):m[3]+"/"+m[2]+"/"+m[1];};
const hours=m=>numHalf(m);
const minsText=m=>m<60||m%60?t("edit.minsShort",{min:m}):t("edit.hoursShort",{h:m/60});
const modelFromPlan=()=>makeModel(plan().days.map(d=>d.stops.map(s=>s.id)),plan().extra);
const visitedIds=()=>{const out=[];plan().days.forEach((d,di)=>d.stops.forEach((s,i)=>{if(C.isVisited(di,i))out.push(s.id);}));return out;};
const keepIdx=di=>plan().days[di].stops.map((s,i)=>i).filter(i=>C.isVisited(di,i));
function say(text){if(live){live.textContent="";setTimeout(()=>{live.textContent=text;},30);}}

export function init(ctx){
  C=ctx;
  live=C.el("p",{class:"sr-only",role:"status","aria-live":"polite"});document.body.append(live);
  dlg=C.el("dialog",{class:"dlg dlg-edit","aria-labelledby":"editDlgTitle"});
  dlg.addEventListener("click",e=>{if(e.target===dlg)dlg.close();});   /* tocco fuori dalla finestra: chiude */
  document.body.append(dlg);
}

/* ---------- Entrata e uscita dalla modifica ---------- */
export function toggle(di){
  const st=S();
  if(st.editing){finish();return;}
  st.editing=true;model=modelFromPlan();history=[];
  C.track("edit_start");
  C.rerender();
  const day=C.$("#day-"+di);if(day)day.scrollIntoView({behavior:C.reduceMotion()?"auto":"smooth",block:"start"});
  say(t("edit.started"));
}
function finish(){
  S().editing=false;history=[];
  C.rerender();
  C.toast(t(S().savedId?"edit.finishedSaved":"edit.finished"));
}

/* ---------- Applicare una modifica (con animazione delle schede che cambiano posto) ---------- */
function rects(){const m=new Map();C.$$("#days .stop[data-pid]").forEach(c=>{if(!c.closest(".day[hidden]"))m.set(c.dataset.pid,c.getBoundingClientRect());});return m;}
function animate(before,flash){
  if(C.reduceMotion())return;
  C.$$("#days .stop[data-pid]").forEach(c=>{
    if(c.closest(".day[hidden]"))return;
    const b=before.get(c.dataset.pid),a=c.getBoundingClientRect();
    if(b&&(Math.abs(b.top-a.top)>2||Math.abs(b.left-a.left)>2)&&c.animate)
      c.animate([{transform:`translate(${b.left-a.left}px,${b.top-a.top}px)`},{transform:"none"}],{duration:380,easing:"cubic-bezier(.22,.8,.24,1)"});
    else if(!b&&c.animate)c.animate([{opacity:0,transform:"scale(.97)"},{opacity:1,transform:"none"}],{duration:320,easing:"ease-out"});
    if(flash&&flash.includes(c.dataset.pid))c.classList.add("just-edited");
  });
}
function commit(next,{msg=null,di=null,flash=null,status}={}){
  if(sameModel(next,model)){if(msg)C.toast(msg);return;}
  const warnBefore=di!=null?dayWarnings(model,di,S().answers).length:0;
  const before=rects();
  history.push(model);if(history.length>HISTORY_MAX)history.shift();
  model=next;
  C.applyEdit(model.days,extraOf(model),status?{status}:undefined);
  requestAnimationFrame(()=>animate(before,flash));
  const warnAfter=di!=null?dayWarnings(model,di,S().answers).length:0;
  if(warnAfter&&!warnBefore){C.toast(t("edit.heavyToast"));say((msg?msg+" ":"")+t("edit.heavyToast"));}
  else if(msg){C.toast(msg);say(msg);}
}
const run=(r,opts)=>{if(!r.ok){C.toast(t("edit.err."+r.error,{max:MAX_STOPS,breaks:MAX_BREAKS}));return false;}commit(r.model,opts);return true;};
function undo(){
  if(!history.length)return;
  const before=rects();
  model=history.pop();
  C.applyEdit(model.days,extraOf(model),{status:"status.undone"});
  requestAnimationFrame(()=>animate(before));
  C.toast(t("edit.undone"));say(t("edit.undone"));
}
async function restoreOriginal(){
  const o=S().orig;if(!o)return;
  if(!await C.confirmDialog(t("edit.origText"),{title:"edit.origTitle",ok:"edit.origOk"}))return;
  commit(makeModel(o,null),{msg:t("edit.origDone"),status:"status.original"});
}

/* ---------- Finestra di scelta (dal basso su telefono, al centro su computer) ---------- */
function openDlg(title,body,{sub=null}={}){
  const {el,icon}=C;
  dlg.replaceChildren(
    el("div",{class:"ed-head"},
      el("div",null,el("h3",{id:"editDlgTitle",text:title}),sub?el("p",{class:"ed-sub",text:sub}):null),
      el("button",{type:"button",class:"ed-close","aria-label":t("edit.close"),onclick:()=>dlg.close()},"×")),
    el("div",{class:"ed-body"},body));
  if(!dlg.open){if(typeof dlg.showModal==="function")dlg.showModal();else dlg.setAttribute("open","");}
  const f=dlg.querySelector(".ed-body button, .ed-body input");if(f)f.focus();
}
const closeDlg=()=>{if(dlg.open)dlg.close();};

/* ---------- Alternative: sostituire o aggiungere una tappa ---------- */
function altCard(x,ref,onPick){
  const {el,icon}=C,p=x.p,r=timeRange(p);
  const ph=C.PHOTOS[p.id],th=el("span",{class:"alt-ph","aria-hidden":"true"},ph?null:icon("pin"));
  if(ph)C.lazyLoad(th,()=>C.placePhoto(th,ph,"",112));
  const chips=[];
  if(x.matches&&x.matches.length)x.matches.slice(0,2).forEach(m=>chips.push(el("span",{class:"chip",text:C.interestLabel(m)})));
  else chips.push(el("span",{class:"chip chip-off",text:t("edit.alt.outside")}));
  const gloss=placeGloss(p);
  return el("li",{class:"alt"},
    el("button",{type:"button",class:"alt-pick",onclick:()=>onPick(p.id)},
      th,
      el("span",{class:"alt-txt"},
        el("strong",{lang:"it",text:p.name}),
        gloss?el("span",{class:"alt-gloss",text:gloss}):null,
        el("span",{class:"alt-meta",text:[areaText(p.area),x.dist!=null?t(ref&&ref.kind==="here"?"edit.alt.fromYou":"edit.alt.dist",{km:num1(x.dist)}):null].filter(Boolean).join(" · ")}),
        el("span",{class:"alt-facts"},
          el("span",null,icon("clock"),t("edit.alt.visit",{min:r[0],max:r[1]})),
          el("span",null,icon("coin"),t("fee."+p.fee)),
          x.fits===false?el("span",{class:"alt-warn"},t("edit.alt.tight")):null),
        el("span",{class:"alt-check"+(x.verified?" ok":"")},x.verified?t("edit.alt.verified",{date:fmtDate(p.checked)}):t(p.public?"edit.alt.public":"edit.alt.unverified"),
          p.closed?" · "+t("edit.alt.closed",{days:placeText(p.closed)}):""),
        chips.length?el("span",{class:"chips"},chips):null),
      el("span",{class:"alt-go","aria-hidden":"true"},icon("plus"))));
}
function placeChooser(di,{replace=null,at=null}){
  const {el,icon}=C,st=S(),a=st.answers;
  const here=C.here();
  const res=alternatives(model,di,a,{replace,at,visited:visitedIds(),here});
  const pick=id=>{
    closeDlg();
    const r=replace!=null?replaceStop(model,di,replace,id):addStop(model,di,id,at);
    const name=placeOf(id).name;
    run(r,{msg:t(replace!=null?"edit.replaced":"edit.added",{name}),di,flash:[id]});
  };
  const list=el("ul",{class:"alt-list"},res.list.map(x=>altCard(x,res.ref,pick)));
  const results=el("ul",{class:"alt-list alt-found",hidden:true});
  const exclude=model.days.flat();
  const input=el("input",{type:"search",class:"ed-search",placeholder:t("edit.searchPh"),"aria-label":t("edit.searchAria"),autocomplete:"off",
    oninput:()=>{
      const found=searchPlaces(input.value,{exclude});
      results.hidden=input.value.trim().length<2;list.hidden=!results.hidden;
      results.replaceChildren(...(found.length?found.map(p=>altCard({p,dist:null,matches:a.interests.filter(i=>p.cats.includes(i)),fits:true,verified:!!(p.source&&p.checked)},null,pick))
        :[el("li",{class:"alt-none",text:t("edit.searchNone")})]));
    }});
  const old=replace!=null?placeOf(model.days[di][replace]):null;
  const note=res.ref.kind==="here"?t("edit.alt.nearYou"):res.widened?t("edit.alt.widened"):old?t("edit.alt.nearStop",{name:old.name}):t("edit.alt.nearDay");
  openDlg(old?t("edit.replaceTitle",{name:old.name}):t("edit.addTitle",{n:di+1}),
    [el("p",{class:"ed-note"},icon("pin"),note),
     res.list.length?list:el("p",{class:"ed-empty",text:t("edit.alt.none")}),
     el("label",{class:"ed-label",text:t("edit.searchLabel")}),input,results,
     el("p",{class:"ed-fine",text:t("edit.alt.fine",{pace:paceLabel(a.pace)})})],
    {sub:t("edit.alt.sub")});
}

/* ---------- Durata di una visita ---------- */
function durationDlg(di,i){
  const {el,icon}=C,id=model.days[di][i],p=placeOf(id),r=timeRange(p);
  let v=stopMins(model,id);
  const out=el("output",{class:"ed-val","aria-live":"polite"});
  const sync=()=>{out.textContent=minsText(v);minus.disabled=v<=MINS_MIN;plus.disabled=v>=MINS_MAX;};
  const minus=el("button",{type:"button",class:"ed-step","aria-label":t("edit.less"),onclick:()=>{v=Math.max(MINS_MIN,v-MINS_STEP);sync();}},"−");
  const plus=el("button",{type:"button",class:"ed-step","aria-label":t("edit.more"),onclick:()=>{v=Math.min(MINS_MAX,v+MINS_STEP);sync();}},"+");
  sync();
  openDlg(t("edit.durTitle"),[
    el("p",{class:"ed-note"},icon("clock"),t("edit.durHint",{name:p.name,min:r[0],max:r[1]})),
    el("div",{class:"ed-stepper"},minus,out,plus),
    el("div",{class:"ed-actions"},
      el("button",{type:"button",class:"btn btn-line",onclick:()=>{closeDlg();run(setMins(model,id,null),{msg:t("edit.durReset",{name:p.name}),di,flash:[id]});}},t("edit.durDefault",{min:midMins(p)})),
      el("button",{type:"button",class:"btn btn-red",onclick:()=>{closeDlg();run(setMins(model,id,v),{msg:t("edit.durSet",{name:p.name,min:v}),di,flash:[id]});}},t("edit.apply")))]);
}

/* ---------- Spostare in un'altra giornata ---------- */
function moveDlg(di,i){
  const {el}=C,id=model.days[di][i],p=placeOf(id);
  const btns=model.days.map((g,dj)=>dj===di?null:el("button",{type:"button",class:"ed-day",disabled:g.length>=MAX_STOPS,
    onclick:()=>{closeDlg();run(moveToDay(model,di,i,dj),{msg:t("edit.moved",{name:p.name,n:dj+1}),di:dj,flash:[id]});}},
    el("strong",{text:t("res.day",{n:dj+1})}),el("span",{text:C.dayTitle(plan().days[dj])+" · "+t("res.stops",{n:g.length})+(g.length>=MAX_STOPS?" · "+t("edit.dayFull"):"")}))).filter(Boolean);
  openDlg(t("edit.moveTitle",{name:p.name}),[el("p",{class:"ed-note",text:t("edit.moveHint")}),el("div",{class:"ed-days"},btns)]);
}

/* ---------- Pause ---------- */
function breakDlg(di){
  const {el,icon}=C,g=model.days[di];
  if(model.brk[di].length>=MAX_BREAKS){C.toast(t("edit.err.breaks",{breaks:MAX_BREAKS}));return;}
  let kind="lunch",mins=60;
  const cur=(S().cur&&S().cur[di])||0;
  const posSel=el("select",{class:"ed-select","aria-label":t("edit.brkWhere")},
    g.map((id,k)=>el("option",{value:String(k+1),text:t("edit.brkAfter",{n:k+1,name:placeOf(id).name})})).concat(el("option",{value:"0",text:t("edit.brkBefore")})));
  const out=el("output",{class:"ed-val"});
  const syncM=()=>{out.textContent=minsText(mins);};
  const kinds=el("div",{class:"ed-kinds",role:"radiogroup","aria-label":t("edit.brkKind")},BREAK_KINDS.map(k=>el("button",{type:"button",role:"radio","aria-checked":String(k===kind),class:"ed-kind",
    onclick:e=>{kind=k;mins={lunch:60,dinner:90,rest:30}[k];posSel.value=String(defaultBreakAt(model,di,k,cur));syncM();
      kinds.querySelectorAll(".ed-kind").forEach(b=>b.setAttribute("aria-checked",String(b===e.currentTarget)));}},
    icon({lunch:"utensils",dinner:"moon",rest:"coffee"}[k]),t("brk."+k))));
  posSel.value=String(defaultBreakAt(model,di,"lunch",cur));syncM();
  openDlg(t("edit.brkTitle"),[
    kinds,
    el("label",{class:"ed-label",text:t("edit.brkWhere")}),posSel,
    el("label",{class:"ed-label",text:t("edit.brkLen")}),
    el("div",{class:"ed-stepper"},
      el("button",{type:"button",class:"ed-step","aria-label":t("edit.less"),onclick:()=>{mins=Math.max(BREAK_RANGE[0],mins-MINS_STEP);syncM();}},"−"),out,
      el("button",{type:"button",class:"ed-step","aria-label":t("edit.more"),onclick:()=>{mins=Math.min(BREAK_RANGE[1],mins+MINS_STEP);syncM();}},"+")),
    el("p",{class:"ed-fine",text:t("edit.brkFine")}),
    el("div",{class:"ed-actions"},el("button",{type:"button",class:"btn btn-red",onclick:()=>{
      closeDlg();run(addBreak(model,di,kind,+posSel.value,mins),{msg:t("edit.brkAdded",{kind:t("brk."+kind)}),di});
    }},t("edit.brkAdd")))]);
}

/* ---------- Ricalcolo del resto della giornata (proposta, poi conferma) ---------- */
function recalcDlg(di){
  const {el}=C,st=S(),vis=keepIdx(di);
  const from=Math.max((st.cur&&st.cur[di])||0,vis.length?Math.max(...vis):0);
  const r=recalcRest(model,di,from,st.answers);
  if(!r.changed){C.toast(t(model.days[di].length-from-1<2?"edit.recalcNothing":"edit.recalcSame"));return;}
  const names=r.model.days[di].map((id,k)=>el("li",{class:k<=from?"fixed":"",lang:"it",text:placeOf(id).name}));
  const a=dayStats(model,di,st.answers),b=dayStats(r.model,di,st.answers);
  openDlg(t("edit.recalcTitle"),[
    el("p",{class:"ed-note",text:t("edit.recalcHint",{n:from+1})}),
    el("ol",{class:"ed-order"},names),
    el("p",{class:"ed-fine",text:t("edit.recalcKm",{from:num1(a.walk),to:num1(b.walk)})}),
    el("div",{class:"ed-actions"},
      el("button",{type:"button",class:"btn btn-line",onclick:closeDlg},t("dlg.cancel")),
      el("button",{type:"button",class:"btn btn-red",onclick:()=>{closeDlg();commit(r.model,{msg:t("edit.recalcDone"),di,flash:r.model.days[di].slice(from+1)});}},t("edit.recalcOk")))],
    {sub:t("edit.recalcSub")});
}

/* ---------- Giornata troppo impegnativa: avviso e proposte ---------- */
async function applyFix(di,f){
  const p=f.id?placeOf(f.id):null;
  const text=f.k==="move"?t("edit.fix.moveText",{name:p.name,n:f.to+1}):f.k==="remove"?t("edit.fix.removeText",{name:p.name}):t("edit.fix.shortenText");
  if(!await C.confirmDialog(text,{title:"edit.fix.title",ok:"edit.fix.ok"}))return;
  commit(f.model,{msg:t("edit.fix.done"),di:f.k==="move"?f.to:di,flash:f.id?[f.id]:null});
}
function warnBox(di){
  const {el,icon}=C,a=S().answers,w=dayWarnings(model,di,a);
  if(!w.length)return null;
  const msgs=w.map(x=>x.k==="time"?t("edit.warn.time",{visit:hours(x.visit),limit:hours(x.limit),pace:paceLabel(a.pace)}):t("edit.warn.walk",{km:num1(x.km),limit:num1(x.limit)}));
  const fx=fixes(model,di,a,{keep:keepIdx(di)});
  return el("div",{class:"ed-warn",role:"note"},
    el("p",{class:"ed-warn-t"},icon("bolt"),el("strong",{text:t("edit.warn.title")})),
    msgs.map(m=>el("p",{text:m})),
    fx.length?el("div",{class:"ed-fixes"},el("p",{class:"ed-fine",text:t("edit.fix.lead")}),
      fx.map(f=>el("button",{type:"button",class:"btn btn-line btn-sm",onclick:()=>applyFix(di,f)},
        f.k==="move"?t("edit.fix.move",{name:placeOf(f.id).name,n:f.to+1}):f.k==="remove"?t("edit.fix.remove",{name:placeOf(f.id).name}):t("edit.fix.shorten")))):null);
}

/* ---------- Comandi sulle tappe e sulle pause, pannello della giornata ---------- */
function stopTools(di,i,n){
  const {el,icon}=C,id=model.days[di][i],name=placeOf(id).name;
  const b=(ic,label,aria,fn,dis=false,cls="")=>el("button",{type:"button",class:"et-btn "+cls,"aria-label":aria,title:aria,disabled:dis,onclick:e=>{e.stopPropagation();fn();}},icon(ic),label?el("span",{text:label}):null);
  return el("div",{class:"edit-tools",role:"group","aria-label":t("edit.toolsAria",{name})},
    b("up","",t("edit.upAria",{name}),()=>run(moveStop(model,di,i,i-1),{di,flash:[id],msg:t("edit.movedUp",{name})}),i===0),
    b("down","",t("edit.downAria",{name}),()=>run(moveStop(model,di,i,i+1),{di,flash:[id],msg:t("edit.movedDown",{name})}),i===n-1),
    b("clock",t("edit.dur"),t("edit.durAria",{name}),()=>durationDlg(di,i)),
    b("swap",t("edit.replace"),t("edit.replaceAria",{name}),()=>placeChooser(di,{replace:i})),
    model.days.length>1?b("calendar",t("edit.move"),t("edit.moveAria",{name}),()=>moveDlg(di,i),n<=1):null,
    b("trash","",t("edit.removeAria",{name}),()=>run(removeStop(model,di,i),{msg:t("edit.removed",{name}),di}),n<=1,"et-del"));
}
function breakTools(di,k){
  const {el,icon}=C,br=model.brk[di][k],n=model.days[di].length,kind=t("brk."+br.kind);
  const b=(ic,label,aria,fn,dis=false,cls="")=>el("button",{type:"button",class:"et-btn "+cls,"aria-label":aria,title:aria,disabled:dis,onclick:fn},ic?icon(ic):null,label?el("span",{text:label}):null);
  return el("div",{class:"edit-tools et-brk",role:"group","aria-label":t("edit.brkToolsAria",{kind})},
    b("up","",t("edit.brkUp",{kind}),()=>run(setBreak(model,di,k,{at:br.at-1}),{di}),br.at===0),
    b("down","",t("edit.brkDown",{kind}),()=>run(setBreak(model,di,k,{at:br.at+1}),{di}),br.at>=n),
    el("span",{class:"et-sep"}),
    b("","−",t("edit.brkShorter",{kind}),()=>run(setBreak(model,di,k,{mins:br.mins-MINS_STEP}),{di}),br.mins<=BREAK_RANGE[0]),
    b("","+",t("edit.brkLonger",{kind}),()=>run(setBreak(model,di,k,{mins:br.mins+MINS_STEP}),{di}),br.mins>=BREAK_RANGE[1]),
    b("trash","",t("edit.brkRemove",{kind}),()=>run(removeBreak(model,di,k),{msg:t("edit.brkRemoved",{kind}),di}),false,"et-del"));
}
function dayPanel(di){
  const {el,icon}=C,a=S().answers,s=dayStats(model,di,a);
  const facts=el("ul",{class:"ed-facts"},
    el("li",null,icon("pin"),t("res.stops",{n:s.stops})),
    el("li",null,icon("clock"),t("edit.factVisit",{h:hours(s.visit),limit:hours(s.limit)})),
    s.pause?el("li",null,icon("coffee"),t("res.pauses",{min:hours(s.pause)})):null,
    s.stops>1?el("li",null,icon("route"),t("edit.factWalk",{km:num1(s.walk),limit:num1(s.walkLimit)})):null);
  const meter=el("div",{class:"ed-meter"+(s.visit>s.limit?" over":""),role:"img","aria-label":t("edit.meterAria",{h:hours(s.visit),limit:hours(s.limit)})},
    el("span",{style:"--w:"+Math.min(100,Math.round(s.visit/s.limit*100))+"%"}));
  return el("section",{class:"edit-panel","aria-label":t("edit.panelAria",{n:di+1})},
    el("p",{class:"ed-kicker",text:t("edit.kicker")}),
    facts,meter,
    warnBox(di),
    el("div",{class:"ed-main"},
      el("button",{type:"button",class:"btn btn-red btn-sm",disabled:s.stops>=MAX_STOPS,onclick:()=>placeChooser(di,{at:null})},icon("plus"),t("edit.add")),
      el("button",{type:"button",class:"btn btn-line btn-sm",onclick:()=>breakDlg(di)},icon("coffee"),t("edit.addBreak")),
      s.stops>2?el("button",{type:"button",class:"btn btn-line btn-sm",onclick:()=>recalcDlg(di)},icon("refresh"),t("edit.recalc")):null),
    el("div",{class:"ed-sub-actions"},
      el("button",{type:"button",class:"btn-link",disabled:!history.length,onclick:undo},icon("undo"),t("edit.undo")),
      S().orig?el("button",{type:"button",class:"btn-link",onclick:restoreOriginal},icon("refresh"),t("edit.original")):null,
      el("button",{type:"button",class:"btn-link ed-done",onclick:finish},icon("check"),t("edit.done"))),
    el("p",{class:"ed-fine",text:t(S().savedId?"edit.autoSaved":"edit.autoSave")}));
}
/* Dopo ogni nuova visualizzazione dell'itinerario: comandi su ogni tappa e pausa, pannello sotto ogni giornata. */
export function decorate(){
  if(!S().editing)return;
  if(!model||!sameModel(model,modelFromPlan()))model=modelFromPlan();   /* es. cambio di lingua o itinerario riaperto */
  C.$$("#days .day").forEach(sec=>{
    const di=+sec.id.slice(4),n=model.days[di]?model.days[di].length:0;
    sec.querySelectorAll(".stop[data-pid]").forEach(card=>{const i=+card.dataset.i;card.querySelector(".stop-body").append(stopTools(di,i,n));});
    sec.querySelectorAll(".break-user[data-k]").forEach(bx=>bx.append(breakTools(di,+bx.dataset.k)));
    const list=sec.querySelector("ol.stops");if(list)list.after(dayPanel(di));
  });
}
export const _test={get model(){return model;},get history(){return history;}};
