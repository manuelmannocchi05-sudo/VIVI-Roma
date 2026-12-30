/* VIVI Roma — itinerario dinamico (fase 1 di VIVI Roma 2.0).
   Logica pura, senza DOM: modifiche dell'itinerario dopo la generazione, alternative, avvisi e ricalcolo.
   Il motore (planner.js) non cambia: qui si lavora solo sull'elenco delle tappe per giornata, e l'itinerario
   mostrato viene sempre ricostruito con restoreItinerary dai dati del catalogo.

   Modello di lavoro (lo stesso che si salva nel viaggio):
     days: [["colosseo","fori"],["pantheon",…]]   tappe per giornata, nell'ordine di visita
     brk:  [[{at:2,kind:"lunch",mins:60}],[]]       pause per giornata; at = numero di tappe prima della pausa
     mins: {"colosseo":90}                           durata di visita scelta dall'utente, in minuti
   Le risposte del quiz non vengono mai modificate: le preferenze del turista restano quelle che ha dato.
   Distanze in linea d'aria, come nel resto della guida: nessun tempo di percorrenza, orario o percorso inventato. */
import {PLACES,EXCLUSIVE,km,timeRange,config,scorePlace,spendOf,budgetQuota,units} from "./planner.js";

export const MAX_STOPS=8;            /* tappe al massimo per giornata (stesso limite dei viaggi salvati) */
export const MAX_BREAKS=4;           /* pause al massimo per giornata */
export const MINS_STEP=15;
export const MINS_MIN=15,MINS_MAX=360;
export const BREAK_KINDS=["lunch","dinner","rest"];
export const BREAK_MINS={lunch:60,dinner:90,rest:30};
export const BREAK_RANGE=[15,180];
const SLOT_AM=4,SLOT_MORNING=0.6,SLOT_LATE=1.2;   /* stessi pesi del motore per il momento della giornata */

const byId=new Map(PLACES.map(p=>[p.id,p]));
export const placeOf=id=>byId.get(id)||null;
const clampMins=(m,lo,hi)=>Math.max(lo,Math.min(hi,Math.round(m/MINS_STEP)*MINS_STEP));

/* ---------- Modello ---------- */
export function makeModel(days,extra){
  const d=days.map(g=>g.slice());
  const brk=d.map((g,i)=>((extra&&extra.brk&&extra.brk[i])||[]).map(b=>({...b})));
  /* ora di partenza scelta per giornata: attraversa le modifiche senza cambiare (js/timing.js) */
  const beg=extra&&extra.beg&&extra.beg.some(b=>b!=null)?extra.beg.slice():null;
  return {days:d,brk,mins:{...((extra&&extra.mins)||{})},...(beg?{beg}:{})};
}
export const cloneModel=m=>makeModel(m.days,m);
/* Dati da salvare accanto alle tappe: solo se ci sono pause o durate scelte. */
export function extraOf(m){
  const brk=m.brk.map(g=>g.map(b=>({at:b.at,kind:b.kind,mins:b.mins})));
  const mins={};Object.keys(m.mins).sort().forEach(id=>{if(m.days.some(g=>g.includes(id)))mins[id]=m.mins[id];});
  const has=brk.some(g=>g.length)||Object.keys(mins).length||m.beg;
  return has?{brk,mins,...(m.beg?{beg:m.beg.slice()}:{})}:null;
}
export const sameModel=(x,y)=>JSON.stringify([x.days,x.brk,x.mins])===JSON.stringify([y.days,y.brk,y.mins]);
const allIds=m=>m.days.flat();

/* ---------- Durate e misure della giornata ---------- */
export const midMins=p=>{const r=timeRange(p);return Math.round((r[0]+r[1])/2);};
export const stopMins=(m,id)=>m.mins[id]||midMins(placeOf(id));
export function dayStats(m,di,a){
  const cfg=config(a),ids=m.days[di],ps=ids.map(placeOf);
  let visit=0,walk=0,maxLeg=0;
  ids.forEach((id,i)=>{visit+=stopMins(m,id);if(i){const d=km(ps[i-1],ps[i]);walk+=d;maxLeg=Math.max(maxLeg,d);}});
  const pause=m.brk[di].reduce((s,b)=>s+b.mins,0);
  return {stops:ids.length,visit,pause,total:visit+pause,walk,maxLeg,limit:cfg.budget,walkLimit:cfg.walk.day,legLimit:cfg.walk.leg};
}
/* Giornata troppo impegnativa: tempo di visita oltre il ritmo scelto o camminata oltre il limite scelto nel quiz. */
export function dayWarnings(m,di,a){
  const s=dayStats(m,di,a),w=[];
  if(s.visit>s.limit)w.push({k:"time",over:s.visit-s.limit,visit:s.visit,limit:s.limit});
  if(s.stops>1&&s.walk>s.walkLimit+1e-9)w.push({k:"walk",km:s.walk,limit:s.walkLimit});
  return w;
}

/* ---------- Operazioni: ognuna restituisce {ok:true,model} oppure {ok:false,error} ---------- */
const fail=error=>({ok:false,error});
const done=model=>({ok:true,model});
export function addStop(m,di,id,at){
  if(!placeOf(id))return fail("missing");
  if(allIds(m).includes(id))return fail("dup");
  if(m.days[di].length>=MAX_STOPS)return fail("full");
  const n=cloneModel(m),g=n.days[di],pos=at==null?g.length:Math.max(0,Math.min(g.length,at));
  g.splice(pos,0,id);
  /* la nuova tappa entra prima di una pausa che sta nello stesso punto (es. prima della cena in fondo alla giornata) */
  n.brk[di].forEach(b=>{if(b.at>=pos&&pos>0)b.at++;else if(b.at>pos)b.at++;});
  return done(n);
}
export function removeStop(m,di,i){
  if(m.days[di].length<=1)return fail("last");
  const n=cloneModel(m),id=n.days[di][i];
  n.days[di].splice(i,1);
  n.brk[di].forEach(b=>{if(b.at>i)b.at--;});
  delete n.mins[id];
  return done(n);
}
export function replaceStop(m,di,i,id){
  if(!placeOf(id))return fail("missing");
  const old=m.days[di][i];
  if(id!==old&&allIds(m).includes(id))return fail("dup");
  const n=cloneModel(m);n.days[di][i]=id;delete n.mins[old];
  return done(n);
}
/* Ordine di visita nella stessa giornata: le pause restano al loro posto (dopo la stessa tappa numero). */
export function moveStop(m,di,from,to){
  const g=m.days[di];
  if(to<0||to>=g.length||from===to)return fail("edge");
  const n=cloneModel(m),x=n.days[di].splice(from,1)[0];n.days[di].splice(to,0,x);
  return done(n);
}
/* In un'altra giornata la tappa entra nel punto che allunga meno il percorso. */
export function bestInsert(ids,id){
  const p=placeOf(id);if(!ids.length)return 0;
  let best=ids.length,bc=Infinity;
  for(let k=0;k<=ids.length;k++){
    const prev=k?placeOf(ids[k-1]):null,next=k<ids.length?placeOf(ids[k]):null;
    const c=(prev?km(prev,p):0)+(next?km(p,next):0)-(prev&&next?km(prev,next):0);
    if(c<bc-1e-9){bc=c;best=k;}
  }
  return best;
}
export function moveToDay(m,di,i,dj){
  if(di===dj||!m.days[dj])return fail("edge");
  if(m.days[di].length<=1)return fail("last");
  if(m.days[dj].length>=MAX_STOPS)return fail("full");
  const id=m.days[di][i],r=removeStop(m,di,i);
  const mins=m.mins[id];
  const a=addStop(r.model,dj,id,bestInsert(r.model.days[dj],id));
  if(a.ok&&mins)a.model.mins[id]=mins;
  return a;
}
export function setMins(m,id,mins){
  const n=cloneModel(m),p=placeOf(id);
  if(!p)return fail("missing");
  if(mins==null||clampMins(mins,MINS_MIN,MINS_MAX)===midMins(p))delete n.mins[id];
  else n.mins[id]=clampMins(mins,MINS_MIN,MINS_MAX);
  return done(n);
}
/* Posizione proposta per una nuova pausa: pranzo a metà giornata, cena alla fine, riposo dopo la tappa corrente. */
export function defaultBreakAt(m,di,kind,cur=0){
  const n=m.days[di].length;
  if(kind==="dinner")return n;
  if(kind==="rest")return Math.min(n,Math.max(1,cur+1));
  return n<2?n:Math.ceil(n/2);
}
export function addBreak(m,di,kind,at,mins){
  if(!BREAK_KINDS.includes(kind))return fail("kind");
  if(m.brk[di].length>=MAX_BREAKS)return fail("breaks");
  const n=cloneModel(m),pos=Math.max(0,Math.min(n.days[di].length,at==null?defaultBreakAt(m,di,kind):at));
  n.brk[di].push({at:pos,kind,mins:mins==null?BREAK_MINS[kind]:clampMins(mins,BREAK_RANGE[0],BREAK_RANGE[1])});
  n.brk[di].sort((x,y)=>x.at-y.at);
  return done(n);
}
export function removeBreak(m,di,k){
  if(!m.brk[di][k])return fail("edge");
  const n=cloneModel(m);n.brk[di].splice(k,1);return done(n);
}
export function setBreak(m,di,k,{at,mins}={}){
  if(!m.brk[di][k])return fail("edge");
  const n=cloneModel(m),b=n.brk[di][k];
  if(at!=null){if(at<0||at>n.days[di].length)return fail("edge");b.at=at;}
  if(mins!=null)b.mins=clampMins(mins,BREAK_RANGE[0],BREAK_RANGE[1]);
  n.brk[di].sort((x,y)=>x.at-y.at);
  return done(n);
}

/* ---------- Ricalcolo del resto della giornata ----------
   Le tappe fino a «from» (compresa) restano dove sono: di solito sono quelle già visitate o quella in corso.
   Le successive vengono riordinate per il percorso più corto partendo da lì, tenendo conto del momento ideale
   (mercati e luoghi del mattino prima, panorami e luoghi serali verso la fine). Le pause restano dopo lo stesso numero di tappe. */
function slotOf(p,a){
  if(p.slot==="am")return "am";
  if(p.slot==="morning")return "morning";
  if(p.slot==="evening"||p.slot==="late")return "late";
  if(a.interests.includes("night")&&p.cats.includes("night"))return "late";
  return null;
}
function restCost(start,list,a,offset){
  let c=0,prev=start,lastLate=-1;
  list.forEach((p,i)=>{
    if(prev)c+=km(prev,p);prev=p;
    const s=slotOf(p,a),pos=offset+i;
    if(s==="am")c+=pos*SLOT_AM;else if(s==="morning")c+=pos*SLOT_MORNING;else if(s==="late")lastLate=i;
  });
  if(lastLate>=0)c+=(list.length-1-lastLate)*SLOT_LATE;
  return c;
}
export function recalcRest(m,di,from,a){
  const g=m.days[di],head=g.slice(0,from+1),tail=g.slice(from+1);
  if(tail.length<2)return {ok:true,model:m,changed:false};
  const start=head.length?placeOf(head[head.length-1]):null,ps=tail.map(placeOf);
  let best=ps,bc=restCost(start,ps,a,head.length);
  if(ps.length<=7){
    (function perm(arr,rest){
      if(!rest.length){const c=restCost(start,arr,a,head.length);if(c<bc-1e-9){bc=c;best=arr.slice();}return;}
      for(let i=0;i<rest.length;i++){arr.push(rest[i]);perm(arr,rest.slice(0,i).concat(rest.slice(i+1)));arr.pop();}
    })([],ps);
  }else{
    const rest=ps.slice(),out=[];let prev=start;
    while(rest.length){let bi=0,bd=Infinity;rest.forEach((p,i)=>{const d=prev?km(prev,p):0;if(d<bd){bd=d;bi=i;}});prev=rest[bi];out.push(rest.splice(bi,1)[0]);}
    if(restCost(start,out,a,head.length)<bc)best=out;
  }
  const order=head.concat(best.map(p=>p.id));
  const changed=order.join()!==g.join();
  const n=cloneModel(m);n.days[di]=order;
  return {ok:true,model:changed?n:m,changed};
}

/* ---------- Alternative pertinenti ----------
   Per sostituire una tappa (replace = indice) o aggiungerne una (at = posizione). Considerano:
   vicinanza (alle tappe accanto, oppure alla tua posizione se l'hai attivata sulla mappa), interessi e atmosfere del quiz,
   tempo ancora disponibile nella giornata, budget scelto, tappe già nel viaggio o già visitate, e se orari e prezzi
   sono stati verificati su una fonte ufficiale. Nessun dato nuovo: solo il catalogo. */
const blockedBy=(p,ids)=>EXCLUSIVE.some(pair=>pair.includes(p.id)&&ids.some(id=>id!==p.id&&pair.includes(id)));
export function refPoint(m,di,{replace=null,at=null,here=null}={}){
  if(here)return {lat:here.lat,lng:here.lng,kind:"here"};
  const g=m.days[di].map(placeOf);
  if(replace!=null)return {lat:g[replace].lat,lng:g[replace].lng,kind:"stop"};
  const near=at==null?g:[g[at-1],g[at]].filter(Boolean);
  const pts=near.length?near:g;
  return {lat:pts.reduce((s,p)=>s+p.lat,0)/pts.length,lng:pts.reduce((s,p)=>s+p.lng,0)/pts.length,kind:at==null?"day":"near"};
}
export function alternatives(m,di,a,{replace=null,at=null,visited=[],here=null,limit=6}={}){
  const cfg=config(a),ids=allIds(m),old=replace!=null?placeOf(m.days[di][replace]):null;
  const others=ids.filter(id=>!old||id!==old.id);
  const ref=refPoint(m,di,{replace,at,here});
  const st=dayStats(m,di,a),spare=st.limit-st.visit+(old?stopMins(m,old.id):0);
  const quota=budgetQuota(a,cfg.days).max;
  const spendNow=spendOf(others.map(id=>({p:placeOf(id)})));
  const maxDist=Math.max(cfg.walk.zone*1.6,1.5);
  const all=PLACES.filter(p=>!ids.includes(p.id)&&!visited.includes(p.id)&&!blockedBy(p,others)).map(p=>{
    const dist=km(ref,p);
    const matches=a.interests.filter(t=>p.cats.includes(t));
    const sim=old?p.cats.filter(c=>old.cats.includes(c)).length:0;
    const fits=midMins(p)<=spare;
    const overBudget=units(p)>0&&spendOf(others.map(id=>({p:placeOf(id)})).concat({p}))>quota+1e-9&&spendNow<=quota+1e-9;
    const verified=!!(p.source&&p.checked);
    const rank=scorePlace(p,a)+sim*2+(fits?2:-6)-dist*2.5+(verified?1:0)-(overBudget?20:0);
    return {p,dist,matches,fits,overBudget,verified,rank};
  }).filter(x=>!x.overBudget);
  all.sort((x,y)=>y.rank-x.rank||x.dist-y.dist);
  const near=all.filter(x=>x.dist<=maxDist);
  const list=(near.length>=3?near:all).slice(0,limit);
  return {ref,list,widened:near.length<3,spare};
}

/* ---------- Soluzioni per una giornata troppo impegnativa ----------
   Proposte da mostrare all'utente, mai applicate da sole:
   1. spostare la tappa meno legata ai tuoi interessi in un'altra giornata che ha tempo libero;
   2. accorciare le visite alla durata minima indicata, se basta;
   3. togliere quella tappa. Le tappe già visitate e quella in corso non vengono toccate. */
export function fixes(m,di,a,{keep=[]}={}){
  const w=dayWarnings(m,di,a);if(!w.length)return [];
  const out=[],ids=m.days[di];
  const movable=ids.map((id,i)=>({id,i,p:placeOf(id)})).filter(x=>!keep.includes(x.i));
  if(movable.length&&ids.length>1){
    const walkW=w.some(x=>x.k==="walk")&&!w.some(x=>x.k==="time");
    const cx=ids.reduce((s,id)=>s+placeOf(id).lat,0)/ids.length,cy=ids.reduce((s,id)=>s+placeOf(id).lng,0)/ids.length;
    movable.sort((x,y)=>walkW?km({lat:cx,lng:cy},y.p)-km({lat:cx,lng:cy},x.p):scorePlace(x.p,a)-scorePlace(y.p,a));
    const pick=movable[0];
    let to=-1,toSpare=-Infinity;
    m.days.forEach((g,dj)=>{
      if(dj===di||g.length>=MAX_STOPS)return;
      const s=dayStats(m,dj,a),free=s.limit-s.visit-stopMins(m,pick.id);
      if(free>=0&&free>toSpare){toSpare=free;to=dj;}
    });
    if(to>=0){const r=moveToDay(m,di,pick.i,to);if(r.ok)out.push({k:"move",id:pick.id,to,model:r.model});}
    if(w.some(x=>x.k==="time")){
      const n=cloneModel(m);let changed=false;
      ids.forEach((id,i)=>{if(keep.includes(i))return;const lo=timeRange(placeOf(id))[0];if(stopMins(n,id)>lo){n.mins[id]=lo;changed=true;}});
      if(changed&&!dayWarnings(n,di,a).some(x=>x.k==="time"))out.push({k:"shorten",model:n});
    }
    const r=removeStop(m,di,pick.i);if(r.ok)out.push({k:"remove",id:pick.id,model:r.model});
  }
  return out;
}

/* ---------- Ricerca nel catalogo per nome o zona (per aggiungere una tappa precisa) ---------- */
const norm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
export function searchPlaces(q,{exclude=[],limit=8}={}){
  const k=norm(q).trim();if(k.length<2)return [];
  return PLACES.filter(p=>!exclude.includes(p.id)&&(norm(p.name).includes(k)||norm(p.area).includes(k)))
    .sort((x,y)=>Number(norm(y.name).startsWith(k))-Number(norm(x.name).startsWith(k))||x.name.localeCompare(y.name,"it")).slice(0,limit);
}
