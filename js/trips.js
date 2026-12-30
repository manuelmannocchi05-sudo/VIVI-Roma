/* VIVI Roma — "I miei viaggi" (salvataggio locale) e condivisione.
   Niente account e niente server: gli itinerari restano nel browser di questo dispositivo (localStorage).
   Si salvano le risposte del quiz e l'elenco delle tappe per giornata; schede, prezzi e orari
   vengono ricostruiti dal catalogo attuale quando l'itinerario viene riaperto. */
import {cleanStart,dateOf} from "./calendar.js";
import {QUIZ,WALK_OPTS} from "./quiz-data.js";
import {t,durationLabel,locale} from "./i18n.js";
import {timeRange} from "./planner.js";
import {cleanBegin} from "./timing.js";

export const STORE_KEY="vivi-roma:viaggi:v1";
export const MAX_TRIPS=30;
const SCHEMA=1;

/* ---------- Validazione delle risposte (dati salvati o ricevuti da un link: mai fidarsi) ---------- */
const OPTS={};QUIZ.forEach(q=>{OPTS[q.key]=q.opts.concat(q.legacy||[]).map(o=>o[0]);if(q.followUp)OPTS[q.followUp.key]=q.followUp.opts.map(o=>o[0]);});
OPTS.walking=WALK_OPTS.map(w=>w[0]);
/* Elenco di valori validi, senza doppioni. Le atmosfere seguono l'ordine del quiz (così lo stesso viaggio ha sempre la stessa firma). */
const list=(v,key)=>[...new Set((Array.isArray(v)?v:v?[v]:[]).map(String))].filter(x=>OPTS[key].includes(x));
export function cleanAnswers(x){
  if(!x||typeof x!=="object")return null;
  const one=k=>OPTS[k].includes(String(x[k]))?String(x[k]):null;
  const moods=list(x.mood,"mood");
  const a={company:one("company"),familiarity:one("familiarity"),duration:one("duration"),days:null,
    interests:list(x.interests,"interests"),
    mood:OPTS.mood.filter(m=>moods.includes(m)),pace:one("pace"),budget:one("budget"),walking:one("walking")||"medium"};
  if(a.duration==="multi")a.days=one("days");
  /* bambini piccoli: domanda nata nel blocco B, solo per «In famiglia»; nei dati precedenti manca (null) */
  a.kids=a.company==="family"?one("kids"):null;
  if(!a.company||!a.familiarity||!a.duration||(a.duration==="multi"&&!a.days)||!a.interests.length||!a.mood.length||!a.pace||!a.budget)return null;
  return a;
}
const ID=/^[a-z0-9-]{1,40}$/;
function cleanDays(d){
  if(!Array.isArray(d)||!d.length||d.length>7)return null;
  const days=d.map(g=>Array.isArray(g)?g.map(String).filter(id=>ID.test(id)).slice(0,8):[]).filter(g=>g.length);
  return days.length?days:null;
}

/* ---------- Modifiche dell'utente (VIVI Roma 2.0): pause e durate di visita scelte ----------
   extra = {brk:[[{at,kind,mins}],…] per giornata, mins:{id:minuti}, beg:[ora di partenza per giornata, in minuti, o null]}. Facoltativo: i viaggi senza modifiche restano come prima,
   e le versioni precedenti dell'app, che non lo conoscono, aprono comunque le stesse tappe. */
const BRK_KINDS=["lunch","dinner","rest"];
const int=(x,lo,hi)=>{const n=Math.round(Number(x));return Number.isFinite(n)&&n>=lo&&n<=hi?n:null;};
export function cleanExtra(x,days){
  if(!x||typeof x!=="object"||!Array.isArray(days))return null;
  const brk=days.map((g,i)=>(Array.isArray(x.brk)&&Array.isArray(x.brk[i])?x.brk[i]:[]).map(b=>{
    if(!b||!BRK_KINDS.includes(b.kind))return null;
    const at=int(b.at,0,g.length),mins=int(b.mins,15,180);
    return at===null||mins===null?null:{at,kind:b.kind,mins};
  }).filter(Boolean).slice(0,4).sort((p,q)=>p.at-q.at));
  const ids=new Set(days.flat()),mins={};
  if(x.mins&&typeof x.mins==="object")Object.keys(x.mins).sort().forEach(id=>{if(ID.test(id)&&ids.has(id)){const m=int(x.mins[id],15,360);if(m!==null)mins[id]=m;}});
  const beg=days.map((_,i)=>Array.isArray(x.beg)&&x.beg[i]!=null?cleanBegin(x.beg[i]):null),hasBeg=beg.some(b=>b!==null);
  return brk.some(g=>g.length)||Object.keys(mins).length||hasBeg?{brk,mins,...(hasBeg?{beg}:{})}:null;
}
/* Applica pause e durate all'itinerario ricostruito dal motore: tempi della giornata e pause da mostrare. */
export function applyExtra(plan,extra){
  plan.days.forEach((d,i)=>{
    const ids=d.stops.map(s=>s.id);
    d.breaks=extra&&extra.brk&&extra.brk[i]?extra.brk[i].filter(b=>b.at<=ids.length).map(b=>({...b})):[];
    d.begin=extra&&extra.beg?extra.beg[i]??null:null;
    d.breakMins=d.breaks.reduce((s,b)=>s+b.mins,0);
    let lo=0,hi=0;
    d.stops.forEach(s=>{
      const m=extra&&extra.mins?extra.mins[s.id]:null;
      s.customMins=m||null;
      const r=m?[m,m]:timeRange(s);lo+=r[0];hi+=r[1];
    });
    d.minMins=lo;d.maxMins=hi;
  });
  plan.extra=extra||null;
  return plan;
}

/* ---------- Titolo e riepilogo ---------- */
/* Titolo nella lingua attiva, ricavato dalle risposte (così cambia lingua insieme all'interfaccia). */
export function tripTitle(a){
  return t("trips.who."+a.company)+" · "+durationLabel(a);
}
export function tripFromPlan(a,plan,now=new Date(),{orig=null}={}){
  const days=plan.days.map(d=>d.stops.map(s=>s.id));
  const extra=cleanExtra(plan.extra,days),o=orig?cleanDays(orig):null,start=cleanStart(plan.start);
  return {v:SCHEMA,id:"t"+now.getTime().toString(36)+Math.random().toString(36).slice(2,6),savedAt:now.toISOString(),
    title:tripTitle(a),answers:cleanAnswers(a)||{...a,interests:[...a.interests],mood:[].concat(a.mood||[])},days,
    ...(start?{start}:{}),...(extra?{extra}:{}),...(o&&JSON.stringify(o)!==JSON.stringify(days)?{orig:o}:{})};
}
/* Titolo scelto dall'utente: testo semplice, una riga, al massimo NAME_MAX caratteri. Vuoto = titolo automatico. */
export const NAME_MAX=60;
export function cleanName(x){return typeof x==="string"?x.replace(/[\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim().slice(0,NAME_MAX):"";}
/* Stessa combinazione di risposte e tappe = stesso viaggio (per non salvarlo due volte). */
export function tripSignature(t){return JSON.stringify(t.extra?[t.answers,t.days,t.extra]:[t.answers,t.days]);}

/* ---------- Archivio locale ---------- */
/* storage: localStorage o un oggetto compatibile (getItem/setItem). Ogni operazione restituisce {ok,error}. */
export function createStore(storage){
  const read=()=>{
    let raw;
    try{raw=storage.getItem(STORE_KEY);}catch(e){return {ok:false,error:"unavailable",trips:[]};}
    if(!raw)return {ok:true,trips:[]};
    try{
      const data=JSON.parse(raw);
      const trips=(Array.isArray(data.trips)?data.trips:[]).map(t=>{
        const answers=cleanAnswers(t&&t.answers),days=cleanDays(t&&t.days);
        if(!answers||!days||typeof t.id!=="string")return null;
        const name=cleanName(t.name),start=cleanStart(t.start),extra=cleanExtra(t.extra,days),orig=cleanDays(t.orig);
        return {v:SCHEMA,id:t.id.slice(0,40),savedAt:String(t.savedAt||""),title:String(t.title||tripTitle(answers)).slice(0,80),...(name?{name}:{}),answers,days,
          ...(start?{start}:{}),...(extra?{extra}:{}),...(orig?{orig}:{}),...(t.editedAt?{editedAt:String(t.editedAt).slice(0,40)}:{})};
      }).filter(Boolean);
      return {ok:true,trips};
    }catch(e){
      /* archivio illeggibile: lo conserviamo a parte invece di cancellarlo */
      try{storage.setItem(STORE_KEY+":illeggibile",raw);}catch(_){}
      return {ok:false,error:"corrupt",trips:[]};
    }
  };
  const write=trips=>{
    try{storage.setItem(STORE_KEY,JSON.stringify({v:SCHEMA,trips}));return {ok:true};}
    catch(e){
      const quota=e&&(e.name==="QuotaExceededError"||e.code===22||e.code===1014);
      return {ok:false,error:quota?"quota":"unavailable"};
    }
  };
  return {
    list(){const r=read();r.trips.sort((x,y)=>y.savedAt.localeCompare(x.savedAt));return r;},
    get(id){return read().trips.find(t=>t.id===id)||null;},
    find(trip){const s=tripSignature(trip);return read().trips.find(t=>tripSignature(t)===s)||null;},
    save(trip){
      const r=read();
      if(!r.ok&&r.error==="unavailable")return {ok:false,error:"unavailable"};
      const same=r.trips.find(t=>tripSignature(t)===tripSignature(trip));
      if(same)return {ok:true,trip:same,existing:true};
      if(r.trips.length>=MAX_TRIPS)return {ok:false,error:"full"};
      const w=write(r.trips.concat(trip));
      return w.ok?{ok:true,trip}:w;
    },
    rename(id,name){
      const r=read();
      if(!r.ok)return {ok:false,error:r.error};
      const trip=r.trips.find(t=>t.id===id);
      if(!trip)return {ok:false,error:"missing"};
      const n=cleanName(name);
      if(n)trip.name=n;else delete trip.name;
      const w=write(r.trips);
      return w.ok?{ok:true,trip}:w;
    },
    /* Data di partenza scelta dall'utente (facoltativa): non cambia le tappe né la firma del viaggio. */
    setStart(id,start){
      const r=read();
      if(!r.ok)return {ok:false,error:r.error};
      const trip=r.trips.find(t=>t.id===id);
      if(!trip)return {ok:false,error:"missing"};
      const s=cleanStart(start);if(s)trip.start=s;else delete trip.start;
      const w=write(r.trips);
      return w.ok?{ok:true,trip}:w;
    },
    /* Viaggio modificato (itinerario dinamico): stesse risposte, nuove tappe, pause e durate. Il primo itinerario resta in orig. */
    update(id,{days,extra=null,orig=null},now=new Date()){
      const r=read();
      if(!r.ok)return {ok:false,error:r.error};
      const trip=r.trips.find(t=>t.id===id);
      if(!trip)return {ok:false,error:"missing"};
      const d=cleanDays(days);if(!d)return {ok:false,error:"invalid"};
      if(!trip.orig&&JSON.stringify(trip.days)!==JSON.stringify(d))trip.orig=orig&&cleanDays(orig)||trip.days;
      trip.days=d;
      const x=cleanExtra(extra,d);if(x)trip.extra=x;else delete trip.extra;
      if(trip.orig&&JSON.stringify(trip.orig)===JSON.stringify(d))delete trip.orig;
      trip.editedAt=now.toISOString();
      const w=write(r.trips);
      return w.ok?{ok:true,trip}:w;
    },
    remove(id){
      const r=read();
      if(!r.ok)return {ok:false,error:r.error};
      const left=r.trips.filter(t=>t.id!==id);
      if(left.length===r.trips.length)return {ok:true,removed:false};
      const w=write(left);
      return w.ok?{ok:true,removed:true}:w;
    }
  };
}
/* Codici d'errore: il messaggio è nelle chiavi "err.*" dell'interfaccia. */
export const STORE_ERROR_CODES=["unavailable","quota","full","corrupt"];

/* ---------- Condivisione: link con l'itinerario nell'indirizzo (dopo #), nessun server ---------- */
const b64=s=>btoa(unescape(encodeURIComponent(s))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unb64=s=>decodeURIComponent(escape(atob(s.replace(/-/g,"+").replace(/_/g,"/"))));
const SHORT=["company","familiarity","duration","days","interests","mood","pace","budget","walking","kids"];   /* "kids" in coda: i link precedenti restano validi */
/* Pause e durate scelte viaggiano in un terzo elemento: i link precedenti restano validi e le versioni precedenti lo ignorano. */
export function encodeShare(a,days,extra=null,start=null){
  const x=cleanExtra(extra,days),s=cleanStart(start);
  const base=[SHORT.map(k=>k==="interests"||k==="mood"?[].concat(a[k]||[]).join(","):a[k]||""),days.map(d=>d.join(","))];
  if(x)base.push([x.brk.map(g=>g.map(b=>b.at+":"+b.kind+":"+b.mins).join(",")),Object.entries(x.mins).map(([id,m])=>id+":"+m).join(","),...(x.beg?[x.beg.map(b=>b??"").join(",")]:[])]);
  if(s){if(!x)base.push(0);base.push(s);}   /* quarto elemento: data di partenza */
  return "1."+b64(JSON.stringify(base));
}
export function decodeShare(str){
  try{
    const m=/^1\.([A-Za-z0-9_-]{4,4000})$/.exec(str||"");
    if(!m)return null;
    const [vals,days,ex,st]=JSON.parse(unb64(m[1]));
    const raw={};SHORT.forEach((k,i)=>{raw[k]=k==="interests"||k==="mood"?String(vals[i]||"").split(",").filter(Boolean):vals[i];});
    const answers=cleanAnswers(raw);
    const d=cleanDays((days||[]).map(x=>String(x).split(",").filter(Boolean)));
    if(!answers||!d)return null;
    let extra=null;
    if(Array.isArray(ex)&&(ex.length===2||ex.length===3)){
      const brk=(Array.isArray(ex[0])?ex[0]:[]).map(g=>String(g||"").split(",").filter(Boolean).map(s=>{const [at,kind,mins]=s.split(":");return {at:+at,kind,mins:+mins};}));
      const mins={};String(ex[1]||"").split(",").filter(Boolean).forEach(s=>{const [id,v]=s.split(":");mins[id]=+v;});
      extra=cleanExtra({brk,mins,beg:String(ex[2]||"").split(",").map(v=>v===""?null:+v)},d);
    }
    const start=cleanStart(st);
    return {answers,days:d,...(extra?{extra}:{}),...(start?{start}:{})};
  }catch(e){return null;}
}
export function shareUrl(base,a,plan){
  return base.split("#")[0]+"#itinerario="+encodeShare(a,plan.days.map(d=>d.stops.map(s=>s.id)),plan.extra||null,plan.start||null);
}
/* Riepilogo in testo semplice: nomi delle tappe per giornata, nessuna distanza o durata inventata. */
/* Riepilogo in testo semplice nella lingua attiva. I nomi dei luoghi restano in italiano. */
export function shareText(a,plan,url){
  const lines=[t("share.title",{title:tripTitle(a)})];
  plan.days.forEach((d,i)=>{
    lines.push("");
    const date=plan.start?new Date(dateOf(plan.start,i)+"T00:00:00Z").toLocaleDateString(locale(),{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"}):"";
    lines.push((plan.days.length===1?t("share.single"):t("res.day",{n:i+1}))+(date?" · "+date:""));
    d.stops.forEach((s,k)=>lines.push((k+1)+". "+s.name));
  });
  lines.push("",t("share.check"));
  if(url)lines.push(t("share.open",{url}));
  return lines.join("\n");
}
