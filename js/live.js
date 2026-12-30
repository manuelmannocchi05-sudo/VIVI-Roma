/* VIVI Roma 2.0 — VIVI Live (fase 2): il compagno di viaggio durante la visita.
   Logica pura, senza DOM e senza servizi esterni: saluti, riepiloghi e proposte per le azioni rapide
   («Ho fame», «Sono stanco», «Sta piovendo»…). È un sistema a regole che usa solo il catalogo, le risposte
   al quiz, le tappe visitate, il tempo stimato e, se l'utente l'ha concessa, la posizione.
   Non è un chatbot generativo e non conosce dati in tempo reale: niente meteo né
   traffico. Le distanze sono in linea d'aria; tempi di visita e arrivi sono stime della guida (js/timing.js).
   Ogni proposta contiene il nuovo modello del viaggio: si applica solo se l'utente la accetta. */
import {RULES,closedOn,localDate,dateOf} from "./calendar.js";
import {timesFrom,dayTimes,entry,legMins} from "./timing.js";
import {PLACES,EXCLUSIVE,km,timeRange,config,scorePlace,spendOf,budgetQuota,units} from "./planner.js";
import {cloneModel,addStop,removeStop,replaceStop,moveToDay,addBreak,setMins,recalcRest,stopMins,dayStats,midMins,placeOf,
  MAX_STOPS} from "./editor.js";

export const ACTIONS=["hungry","tired","short","rain","pause","near","different","sunset","skip","change"];
const byId=new Map(PLACES.map(p=>[p.id,p]));

/* ---------- Varietà dei messaggi: una variante scelta in modo stabile per contesto (niente ripetizioni a ogni tocco) ---------- */
export const VARIANTS={greet:3,intro:3,mid:3,last:2,dayDone:3,tripDone:2,hungry:3,tired:3,short:2,rain:3,pause:3,near:3,different:3,sunset:3,skip:2,change:2};
function hash(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
export const variant=(group,seed)=>hash(group+"|"+seed)%(VARIANTS[group]||1);

/* ---------- Momento della giornata (ora del dispositivo) ---------- */
export function dayPart(now=new Date()){
  const h=now.getHours();
  return h>=5&&h<12?"morning":h>=12&&h<18?"afternoon":h>=18&&h<23?"evening":"night";
}

/* ---------- Stato del viaggio: avanzamento, tappe rimaste, stime ---------- */
export const isDone=(visited,di,i)=>!!(visited&&visited[di]&&visited[di][i]);
export function dayProgress(model,di,visited){
  const ids=model.days[di]||[];
  const done=ids.filter((_,i)=>isDone(visited,di,i)).length;
  return {done,total:ids.length,complete:ids.length>0&&done===ids.length};
}
export function tripProgress(model,visited){
  let done=0,total=0;
  model.days.forEach((g,di)=>{total+=g.length;done+=g.filter((_,i)=>isDone(visited,di,i)).length;});
  return {done,total,complete:total>0&&done===total};
}
/* Tempo indicativo delle attività rimaste oggi: visite non ancora fatte (durate della guida o scelte) e pause che restano. */
export function remainingMins(model,di,visited,cur=0){
  const ids=model.days[di]||[];
  const visits=ids.reduce((s,id,i)=>s+(isDone(visited,di,i)?0:stopMins(model,id)),0);
  const pauses=(model.brk[di]||[]).filter(b=>b.at>cur).reduce((s,b)=>s+b.mins,0);
  return {visits,pauses,total:visits+pauses};
}
/* Orari delle tappe rimaste. Oggi, tra le 7 e le 21: da adesso, a partire dalla tappa corrente (live:true). Altrimenti il programma
   previsto. → {live,at:{indice:minuti},issue:{indice:{k,at}},rescue:{i,at,ok}|null}
   rescue: la prima tappa che si perderebbe; ok = andandoci subito si entra ancora. */
export function liveTimes(model,di,visited,cur,a,{now=new Date(),start=null}={}){
  const ids=model.days[di]||[],leg=config(a).walk.leg,today=localDate(now),date=start?dateOf(start,di):null,min=now.getHours()*60+now.getMinutes();
  const live=(!date||date===today)&&min>=420&&min<=1260;
  const idx=ids.map((_,i)=>i).filter(i=>!isDone(visited,di,i)&&(!live||i>=cur));
  const mk=list=>list.map((i,k)=>{const p=byId.get(ids[i]),d=k?km(byId.get(ids[list[k-1]]),p):null;return {id:ids[i],mins:stopMins(model,ids[i]),legKm:d,transit:d!=null&&d>leg,slot:p.slot};});
  const out={live,at:{},issue:{},rescue:null};if(!idx.length)return out;
  const brk=(model.brk[di]||[]),when=live?today:date;
  let list=idx,T;
  if(live)T=timesFrom(mk(idx),Math.round(min/5)*5,{date:when,breaks:brk.filter(b=>b.at>idx[0]).map(b=>({at:idx.filter(i=>i<b.at).length,mins:b.mins}))});
  else{list=ids.map((_,i)=>i);T=dayTimes(mk(list),{begin:model.beg&&model.beg[di],breaks:brk,date:when});}
  T.stops.forEach((s,k)=>{out.at[list[k]]=s.at;if(s.issue)out.issue[list[k]]=s.issue;});
  if(live){
    const i=list.slice(1).find(j=>out.issue[j]&&out.issue[j].k==="late"&&closedOn(ids[j],today)!=="full");
    if(i!=null){const from=byId.get(ids[list[0]]),to=byId.get(ids[i]),d=km(from,to),arr=min+legMins(d,d>leg),e=entry(ids[i],arr,today);out.rescue={i,at:out.issue[i].at,ok:!(e&&e.k)};}
  }
  return out;
}
/* Prossima tappa non ancora visitata dopo quella corrente */
export function nextIndex(model,di,visited,cur){
  const ids=model.days[di]||[];
  for(let k=cur+1;k<ids.length;k++)if(!isDone(visited,di,k))return k;
  return -1;
}
/* Distanza indicativa in linea d'aria: dalla posizione (se c'è) o dalla tappa corrente alla destinazione */
export function distanceTo(model,di,i,{here=null,from=null}={}){
  const p=placeOf(model.days[di][i]);if(!p)return null;
  if(here)return {km:km(here,p),from:"here"};
  if(from!=null&&from!==i){const q=placeOf(model.days[di][from]);if(q)return {km:km(q,p),from:"stop"};}
  return null;
}

/* ---------- Riepilogo di inizio giornata ---------- */
export function dayIntro(model,di,visited,now=new Date()){
  const ids=model.days[di]||[],ps=ids.map(id=>byId.get(id)).filter(Boolean);
  const areas=[...new Set(ps.map(p=>p.area))].slice(0,2);
  const first=ps.find((p,i)=>!isDone(visited,di,i))||ps[0];
  const r=remainingMins(model,di,visited,-1);
  return {part:dayPart(now),areas,first,stops:ps.length,mins:r.total,v:variant("intro",di+"|"+ids.join())};
}
/* ---------- Riepilogo di fine giornata e di fine viaggio: solo ciò che l'utente ha segnato come visitato ---------- */
export function daySummary(model,di,visited){
  const ids=model.days[di]||[];
  const seen=ids.filter((_,i)=>isDone(visited,di,i)).map(id=>byId.get(id));
  const missed=ids.filter((_,i)=>!isDone(visited,di,i)).map(id=>byId.get(id));
  const trip=tripProgress(model,visited);
  const toDiscover=[];model.days.forEach((g,dj)=>g.forEach((id,i)=>{if(dj!==di&&!isDone(visited,dj,i))toDiscover.push(byId.get(id));}));
  const next=model.days[di+1]?{di:di+1,stops:model.days[di+1].map(id=>byId.get(id))}:null;
  return {seen,missed,trip,toDiscover:missed.concat(toDiscover),next,v:variant("dayDone",di+"|"+seen.length)};
}
export function tripSummary(model,visited){
  const seen=[];model.days.forEach((g,di)=>g.forEach((id,i)=>{if(isDone(visited,di,i))seen.push({p:byId.get(id),di});}));
  const daysWith=new Set(seen.map(x=>x.di)).size;
  const cats={};seen.forEach(({p})=>p.cats.forEach(c=>{cats[c]=(cats[c]||0)+1;}));
  const topCats=Object.entries(cats).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0]);
  return {seen,days:daysWith,total:tripProgress(model,visited).total,topCats,v:variant("tripDone",seen.length)};
}

/* ---------- Dati verificati: giorni di chiusura indicati dalla fonte ufficiale ----------
   Se il testo verificato della chiusura cita il giorno della settimana di oggi, lo segnaliamo come avviso
   («verifica prima di andare»): il testo può avere eccezioni (es. «tranne l'ultima del mese»). */
const WEEKDAYS=["domenica","lunedì","martedì","mercoledì","giovedì","venerdì","sabato"];
export function closedHint(p,now=new Date()){
  if(p&&RULES[p.id])return closedOn(p.id,localDate(now))==="full";   /* regole precise: domeniche speciali, festività, aperture straordinarie */
  if(!p||!p.closed||!p.checked)return false;
  const d=WEEKDAYS[now.getDay()],txt=String(p.closed).toLowerCase();
  return txt.includes(d)||txt.includes(d.replace("ì","i"));
}
export const verified=p=>!!(p&&p.source&&p.checked);

/* ---------- Candidati dal catalogo ---------- */
const blocked=(p,ids)=>EXCLUSIVE.some(pair=>pair.includes(p.id)&&ids.some(id=>id!==p.id&&pair.includes(id)));
export function candidates(ctx,{filter=()=>true,ref,limit=6,sort="rank",maxKm=null,except=null}={}){
  const {model,answers:a,visitedIds=[],now}=ctx,ids=model.days.flat(),cfg=config(a);
  const keep=except?ids.filter(id=>id!==except):ids;
  const quota=budgetQuota(a,cfg.days).max,spendNow=spendOf(keep.map(id=>({p:byId.get(id)})));
  const out=PLACES.filter(p=>!ids.includes(p.id)&&!visitedIds.includes(p.id)&&!blocked(p,keep)&&filter(p)).map(p=>{
    const dist=ref?km(ref,p):null;
    const over=units(p)>0&&spendOf(keep.map(id=>({p:byId.get(id)})).concat({p}))>quota+1e-9&&spendNow<=quota+1e-9;
    const shut=closedHint(p,now);
    const rank=scorePlace(p,a)-(dist||0)*2.2+(verified(p)?1:0)-(shut?8:0);
    return {p,dist,over,shut,rank,mins:midMins(p),matches:a.interests.filter(t=>p.cats.includes(t))};
  }).filter(x=>!x.over&&(maxKm==null||x.dist==null||x.dist<=maxKm));
  out.sort(sort==="dist"?(x,y)=>(x.dist??0)-(y.dist??0)||y.rank-x.rank:(x,y)=>y.rank-x.rank||(x.dist??0)-(y.dist??0));
  return out.slice(0,limit);
}

/* ---------- Conseguenze sul programma di oggi (stime) ---------- */
export function effectOf(ctx,next,{di=ctx.di}={}){
  const {model,visited,cur}=ctx;
  const a=remainingMins(model,di,visited,cur),bVis=remainingStops(model,di,visited);
  const remap=remapVisited(model,next,visited);
  const b=remainingMins(next,di,remap,cur),aVis=remainingStops(next,di,remap);
  const moved=[];next.days.forEach((g,dj)=>g.forEach(id=>{const was=model.days.findIndex(h=>h.includes(id));if(was>=0&&was!==dj)moved.push({id,from:was,to:dj});}));
  const added=next.days.flat().filter(id=>!model.days.flat().includes(id));
  const removed=model.days.flat().filter(id=>!next.days.flat().includes(id));
  const limit=dayStats(next,di,ctx.answers).limit;
  return {stops:[bVis,aVis],mins:[a.total,b.total],moved,added,removed,limit};
}
const remainingStops=(model,di,visited)=>(model.days[di]||[]).filter((_,i)=>!isDone(visited,di,i)).length;
/* le tappe visitate seguono il luogo, non la posizione nell'elenco */
export function remapVisited(oldM,newM,visited){
  const vis=new Set();oldM.days.forEach((g,di)=>g.forEach((id,i)=>{if(isDone(visited,di,i))vis.add(id);}));
  return newM.days.map(g=>g.map(id=>vis.has(id)));
}

/* ---------- Le azioni rapide ----------
   Ogni azione restituisce {action, lead:{key,params}, note?:{key,params}, ask?:{…}, options:[…]}.
   Un'opzione: {key, params, places?:[candidato], model?:nuovo modello, effect?, edit?:true}.
   Un'opzione senza model è solo informativa (es. «sei già al coperto»). */
const pickBreakKind=now=>{const h=now.getHours();return h>=11&&h<15?"lunch":h>=18&&h<23?"dinner":"rest";};
const afterCur=ctx=>Math.min(ctx.model.days[ctx.di].length,ctx.cur+1);
const refOf=ctx=>ctx.here||(()=>{const p=placeOf(ctx.model.days[ctx.di][ctx.cur]);return p?{lat:p.lat,lng:p.lng}:null;})();
const refKind=ctx=>ctx.here?"here":"stop";
const placeOpt=(ctx,x,key,model,extra={})=>({key,params:{name:x.p.name},places:[x],model,effect:model?effectOf(ctx,model):null,...extra});
const seedOf=(ctx,a)=>a+"|"+ctx.di+"|"+ctx.cur+"|"+ctx.visitedIds.length+"|"+dayPart(ctx.now);

function insertNext(ctx,x,key){
  const r=addStop(ctx.model,ctx.di,x.p.id,afterCur(ctx));
  return r.ok?placeOpt(ctx,x,key,r.model):null;
}
function breakOpt(ctx,kind,mins,key){
  const r=addBreak(ctx.model,ctx.di,kind,afterCur(ctx),mins);
  return r.ok?{key,params:{mins},breakKind:kind,model:r.model,effect:effectOf(ctx,r.model)}:null;
}
/* tappe non visitate di oggi dopo la corrente (la corrente esclusa) */
const upcoming=ctx=>ctx.model.days[ctx.di].map((id,i)=>({id,i,p:placeOf(id)})).filter(x=>x.i>ctx.cur&&!isDone(ctx.visited,ctx.di,x.i));
const unvisitedToday=ctx=>ctx.model.days[ctx.di].map((id,i)=>({id,i,p:placeOf(id)})).filter(x=>!isDone(ctx.visited,ctx.di,x.i));
function bestOtherDay(model,id,di,a){
  let to=-1,spare=-Infinity;
  model.days.forEach((g,dj)=>{if(dj===di||g.length>=MAX_STOPS)return;const s=dayStats(model,dj,a),free=s.limit-s.visit-stopMins(model,id);if(free>spare){spare=free;to=dj;}});
  return to>=0&&spare>=0?to:-1;
}

export function propose(action,ctx){
  const c={...ctx,visitedIds:ctx.visitedIds||[],now:ctx.now||new Date()};
  const seed=seedOf(c,action),v=variant(action,seed),ref=refOf(c),opts=[];
  const out=(extra={})=>({action,lead:{key:"live.a."+action+".lead"+v,params:extra.leadParams||{}},refKind:refKind(c),options:opts.filter(Boolean),...extra});

  if(action==="hungry"){
    const kind=pickBreakKind(c.now);
    opts.push(breakOpt(c,kind,kind==="dinner"?90:kind==="lunch"?60:20,"live.o.break."+kind));
    /* solo luoghi gastronomici del catalogo con orari verificati */
    const food=candidates(c,{filter:p=>p.cats.includes("food")&&verified(p)&&p.cover!=="out",ref,sort:"dist",limit:3});
    food.forEach(x=>opts.push(insertNext(c,x,"live.o.food")));
    return out({note:food.length?null:{key:"live.n.noFood"}});
  }
  if(action==="tired"){
    opts.push(breakOpt(c,"rest",30,"live.o.rest"));
    const up=upcoming(c);
    if(up.length){
      const least=up.slice().sort((x,y)=>scorePlace(x.p,c.answers)-scorePlace(y.p,c.answers))[0];
      const to=bestOtherDay(c.model,least.id,c.di,c.answers);
      if(to>=0){const r=moveToDay(c.model,c.di,least.i,to);if(r.ok)opts.push({key:"live.o.lighterMove",params:{name:least.p.name,n:to+1},places:[{p:least.p}],model:r.model,effect:effectOf(c,r.model)});}
      else{const r=removeStop(c.model,c.di,least.i);if(r.ok)opts.push({key:"live.o.lighterRemove",params:{name:least.p.name},places:[{p:least.p}],model:r.model,effect:effectOf(c,r.model)});}
      let n=cloneModel(c.model),ch=false;
      unvisitedToday(c).forEach(x=>{const lo=timeRange(x.p)[0];if(stopMins(n,x.id)>lo){n=setMins(n,x.id,lo).model;ch=true;}});
      if(ch)opts.push({key:"live.o.shorten",params:{},model:n,effect:effectOf(c,n)});
    }
    const calm=candidates(c,{filter:p=>(p.cats.includes("peaceful")||p.cats.includes("nature"))&&p.fee!=="paid",ref,sort:"dist",limit:1,maxKm:1.5});
    calm.forEach(x=>opts.push(insertNext(c,x,"live.o.calm")));
    return out();
  }
  if(action==="short"){
    const avail=ctx.minutes;
    if(!avail)return out({ask:{key:"live.ask.time",choices:[60,120,180,240]}});
    const today=unvisitedToday(c);
    const need=today.reduce((s,x)=>s+stopMins(c.model,x.id),0);
    if(need<=avail){opts.push({key:"live.o.fits",params:{h:avail/60,need}});return out({leadParams:{h:avail/60}});}
    /* tieni le tappe più importanti per te che stanno nel tempo, nell'ordine attuale; la corrente resta se non è visitata */
    const order=today.slice().sort((x,y)=>(y.i===c.cur)-(x.i===c.cur)||(y.p.must?1:0)-(x.p.must?1:0)||scorePlace(y.p,c.answers)-scorePlace(x.p,c.answers));
    let used=0;const keep=new Set();
    order.forEach(x=>{const m=stopMins(c.model,x.id);if(used+m<=avail||keep.size===0&&x.i===c.cur){keep.add(x.id);used+=m;}});
    const drop=today.filter(x=>!keep.has(x.id));
    if(!drop.length){opts.push({key:"live.o.fits",params:{h:avail/60,need}});return out({leadParams:{h:avail/60}});}
    /* A: sposta le tappe escluse in altre giornate con tempo libero (se ci sono), le altre escono */
    let mv=c.model,movedAll=true;
    drop.slice().reverse().forEach(x=>{const i=mv.days[c.di].indexOf(x.id),to=bestOtherDay(mv,x.id,c.di,c.answers);
      const r=to>=0?moveToDay(mv,c.di,i,to):removeStop(mv,c.di,i);if(r.ok)mv=r.model;if(to<0)movedAll=false;});
    opts.push({key:movedAll?"live.o.shortMove":"live.o.shortMix",params:{h:avail/60,n:drop.length},places:today.filter(x=>keep.has(x.id)).map(x=>({p:x.p})),model:mv,effect:effectOf(c,mv)});
    /* B: solo togliere */
    let rm=c.model;drop.slice().reverse().forEach(x=>{const r=removeStop(rm,c.di,rm.days[c.di].indexOf(x.id));if(r.ok)rm=r.model;});
    if(!movedAll||drop.some(x=>bestOtherDay(c.model,x.id,c.di,c.answers)>=0))opts.push({key:"live.o.shortRemove",params:{h:avail/60,n:drop.length},places:today.filter(x=>keep.has(x.id)).map(x=>({p:x.p})),model:rm,effect:effectOf(c,rm)});
    return out({leadParams:{h:avail/60}});
  }
  if(action==="rain"){
    const outdoor=unvisitedToday(c).filter(x=>x.p.cover==="out"&&x.i>=c.cur);
    if(!outdoor.length){opts.push({key:"live.o.alreadyIn",params:{}});return out();}
    const target=outdoor[0];
    const tref={lat:target.p.lat,lng:target.p.lng};
    /* con la pioggia conta restare vicini: i luoghi al coperto più vicini alla tappa da sostituire, entro 2,5 km */
    let indoor=candidates(c,{filter:p=>p.cover==="in",ref:tref,limit:3,sort:"dist",maxKm:2.5,except:target.id});
    if(!indoor.length)indoor=candidates(c,{filter:p=>p.cover==="in"||p.cover==="part",ref:tref,limit:3,sort:"dist",except:target.id});
    indoor.forEach(x=>{const r=replaceStop(c.model,c.di,target.i,x.p.id);if(r.ok)opts.push(placeOpt(c,x,"live.o.rainSwap",r.model,{params:{name:x.p.name,old:target.p.name}}));});
    /* sposta le tappe all'aperto in un'altra giornata, se c'è posto */
    let mv=c.model,moved=0;
    outdoor.slice().reverse().forEach(x=>{if(mv.days[c.di].length<=1)return;const i=mv.days[c.di].indexOf(x.id),to=bestOtherDay(mv,x.id,c.di,c.answers);if(to>=0){const r=moveToDay(mv,c.di,i,to);if(r.ok){mv=r.model;moved++;}}});
    if(moved)opts.push({key:"live.o.rainMove",params:{n:moved},places:outdoor.map(x=>({p:x.p})),model:mv,effect:effectOf(c,mv)});
    return out({leadParams:{n:outdoor.length,name:target.p.name},note:indoor.length?null:{key:"live.n.noIndoor"}});
  }
  if(action==="pause"){
    [20,45].forEach(m=>opts.push(breakOpt(c,"rest",m,"live.o.pause")));
    candidates(c,{filter:p=>(p.cats.includes("peaceful")||p.cats.includes("nature"))&&p.fee!=="paid",ref,sort:"dist",limit:2,maxKm:1.5})
      .forEach(x=>opts.push(insertNext(c,x,"live.o.calm")));
    return out();
  }
  if(action==="near"){
    if(!ctx.here&&!ctx.allowStopRef)return out({ask:{key:"live.ask.where"}});
    candidates(c,{ref,sort:"dist",limit:6,maxKm:2.5}).forEach(x=>opts.push(insertNext(c,x,"live.o.near")));
    return out({note:opts.filter(Boolean).length?null:{key:"live.n.noNear"}});
  }
  if(action==="different"){
    const mine=new Set(c.answers.interests);
    candidates(c,{filter:p=>!p.cats.some(x=>mine.has(x)),ref,limit:4,maxKm:3}).forEach(x=>opts.push(insertNext(c,x,"live.o.different")));
    return out({note:opts.filter(Boolean).length?null:{key:"live.n.noDifferent"}});
  }
  if(action==="sunset"){
    const today=unvisitedToday(c).filter(x=>/tramonto/i.test(x.p.when));
    if(today.length)opts.push({key:"live.o.sunsetHave",params:{name:today[0].p.name},places:[{p:today[0].p}]});
    const last=c.model.days[c.di].at(-1),lref=placeOf(last)||ref;
    candidates(c,{filter:p=>/tramonto/i.test(p.when),ref:lref?{lat:lref.lat,lng:lref.lng}:ref,sort:"dist",limit:3}).forEach(x=>{
      const r=addStop(c.model,c.di,x.p.id,null);
      if(r.ok)opts.push(placeOpt(c,x,"live.o.sunset",r.model));
    });
    return out({note:{key:"live.n.sunset"}});
  }
  if(action==="skip"){
    const i=c.cur,x={id:c.model.days[c.di][i],i,p:placeOf(c.model.days[c.di][i])};
    if(!x.p||isDone(c.visited,c.di,i))return out({note:{key:"live.n.skipDone"}});
    const to=bestOtherDay(c.model,x.id,c.di,c.answers);
    if(to>=0&&c.model.days[c.di].length>1){const r=moveToDay(c.model,c.di,i,to);if(r.ok)opts.push({key:"live.o.skipMove",params:{name:x.p.name,n:to+1},places:[{p:x.p}],model:r.model,effect:effectOf(c,r.model)});}
    candidates(c,{ref:{lat:x.p.lat,lng:x.p.lng},limit:2,maxKm:2,except:x.id}).forEach(y=>{const r=replaceStop(c.model,c.di,i,y.p.id);if(r.ok)opts.push(placeOpt(c,y,"live.o.skipSwap",r.model,{params:{name:y.p.name,old:x.p.name}}));});
    if(c.model.days[c.di].length>1){const r=removeStop(c.model,c.di,i);if(r.ok)opts.push({key:"live.o.skipRemove",params:{name:x.p.name},places:[{p:x.p}],model:r.model,effect:effectOf(c,r.model)});}
    return out({leadParams:{name:x.p.name}});
  }
  if(action==="change"){
    const r=recalcRest(c.model,c.di,c.cur,c.answers);
    if(r.changed)opts.push({key:"live.o.reorder",params:{},model:r.model,effect:effectOf(c,r.model)});
    opts.push({key:"live.o.edit",params:{},edit:true});
    if(ctx.hasOrig)opts.push({key:"live.o.original",params:{},original:true});
    return out();
  }
  return out();
}
