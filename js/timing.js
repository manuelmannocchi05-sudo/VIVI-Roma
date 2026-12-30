/* VIVI Roma — programma con gli orari (30 dicembre 2026). Logica pura, senza DOM.
   A che ora si arriva, indicativamente, a ogni tappa: ora di partenza scelta dall'utente + durata di visita del catalogo
   (o scelta dall'utente) + pause + spostamenti STIMATI dalla distanza in linea d'aria. È una stima e l'interfaccia lo dichiara.
   HOURS ripete in forma leggibile dal programma gli orari del catalogo (js/data/places.js), verificati sulle fonti indicate lì:
   ogni modifica a «hours» va riportata anche qui. Mancano di proposito gli spazi pubblici e i luoghi in cui l'orario riguarda
   solo una parte: nessun avviso è meglio di un avviso sbagliato.
   Regola = [quando, apertura, chiusura, ultimo ingresso]; vale la prima regola (o il primo gruppo) che corrisponde alla data.
   quando: {r:["MM-GG","MM-GG"]} periodo · {d:["MM-GG"]} date · {w:[0…6]} giorni (0 = domenica) · {dst:true|false} ora legale/solare · 0 sempre */
import {closedOn,cleanStart} from "./calendar.js";

const hm=s=>{const [h,m]=String(s).split(":");return +h*60+(+m||0);};
const R=(a,b)=>({r:[a,b]});
const ARCHEO=open=>[[R("01-01","02-15"),open,"16:30","15:30"],[R("02-16","03-15"),open,"17","16"],[R("03-16","03-27"),open,"17:30","16:30"],
  [R("03-28","08-31"),open,"19:15","18:15"],[R("09-01","09-30"),open,"19","18"],[R("10-01","10-23"),open,"18:30","17:30"],[R("10-24","12-31"),open,"16:30","15:30"]];
const CIVICI=[[{d:["12-24","12-31"]},"9:30","14","13"],[{d:["01-01"]},"11","20","19"],[0,"9:30","19:30","18:30"]];
export const HOURS={
  colosseo:ARCHEO("8:30"),foropalatino:ARCHEO("9"),
  caracalla:[[R("01-01","02-28"),"9","16:30","15:30"],[R("02-29","03-28"),"9","17:30","16:30"],[R("03-29","08-31"),"9","19:15","18:15"],
    [R("09-01","09-30"),"9","19","18"],[R("10-01","10-24"),"9","18:30","17:30"],[R("10-25","12-31"),"9","16:30","15:30"]],
  pantheon:[[0,"9","19","18:30"]],castel:[[0,"9","19:30","18:30"]],
  aranci:[[R("01-01","02-29"),"7","18"],[R("03-01","03-31"),"7","20"],[R("04-01","08-31"),"7","21"],[R("09-01","09-30"),"7","20"],[R("10-01","12-31"),"7","18"]],
  sanclemente:[[{w:[0]},"12","18","17:30"],[0,"9","12:30","12"],[0,"14","18","17:30"]],
  mercato:[[0,"7","15:30","15"]],trionfale:[[{w:[2,5]},"7","19","18:30"],[0,"7","14","13:30"]],esquilino:[[{w:[2,5,6]},"5","17","16:30"],[0,"5","15","14:30"]],
  bocca:[[0,"9:30","17:50","17:30"]],laterano:[[0,"7","18:30","18"]],sanpaolo:[[0,"7","18:30","18"]],
  capitolini:CIVICI,traiano:CIVICI,arapacis:CIVICI,
  montemartini:[[{d:["12-24","12-31"]},"9","14","13"],[{d:["01-01"]},"11","20","19"],[0,"9","19","18"]],
  argentina:[[{dst:true},"9:30","19","18:45"],[0,"9:30","16","15:45"]],
  massimo:[[0,"9","19","18"]],callisto:[[0,"9","12","12"],[0,"14","17","17"]],
  acattolico:[[{w:[0]},"9","13","12:30"],[0,"9","17","16:30"]],
  portasebastiano:[[{d:["12-24","12-31"]},"10","14","13"],[0,"10","16","15"]],
  vaticani:[[{w:[0]},"9","14","12:30"],[0,"8","20","18"]],
  galleriaborghese:[[0,"9","19","17:45"]],doria:[[{w:[1,2,4]},"9","19","18"],[0,"10","20","19"]],barberini:[[0,"10","19","18"]],
  sanluigi:[[{w:[0]},"12","12:45","12:30"],[{w:[0]},"14:30","18:30","18:15"],[0,"9:30","12:45","12:30"],[0,"14:30","18:30","18:15"]],
  smpopolo:[[{w:[0]},"16:30","18","17:45"],[0,"8:30","9:45","9:30"],[0,"10:30","12","11:45"],[0,"16","18","17:45"]],
  signazio:[[0,"9","23:30","23"]],farnesina:[[{w:[0]},"9","17","16:15"],[0,"9","14","13:15"]],
  vittoriano:[[{d:["01-01"]},"9:30","17:30","17"],[0,"9:30","19:30","18:45"]],
  orto:[[{d:["12-24","12-31"]},"9:30","13:30","12:30"],[{dst:true},"9:30","18:30","17:30"],[0,"9:30","16","15"]],
  bioparco:[[{dst:true},"9:30","18","17"],[0,"9:30","17","16"]],
  smmaggiore:[[0,"7","18:45","18:15"]],smtrastevere:[[0,"7:30","20:30","20"]],
  vincoli:[[R("04-01","09-30"),"8","12:30","12:10"],[R("04-01","09-30"),"15","19","18:40"],[0,"8","12:30","12:10"],[0,"15","18","17:40"]],
  prassede:[[0,"9","12:30","12:10"],[0,"15","18","17:40"]],scalasanta:[[0,"6","13:30","13"],[0,"15","18","17:30"]],
  cappuccini:[[{d:["12-24","12-31"]},"9:30","13:30","12:30"],[0,"9:30","13:30","12:30"],[0,"14:30","18:30","17:30"]]
};
const utc=s=>new Date(s+"T00:00:00Z");
const lastSun=(y,m)=>{const d=new Date(Date.UTC(y,m,31));return 31-d.getUTCDay();};
/* ora legale in Italia: dall'ultima domenica di marzo all'ultima di ottobre */
export function isDst(date){const y=+date.slice(0,4),md=date.slice(5);return md>="03-"+lastSun(y,2)&&md<"10-"+lastSun(y,9);}
const match=(q,date)=>!q||(q.r?date.slice(5)>=q.r[0]&&date.slice(5)<=q.r[1]:q.d?q.d.includes(date.slice(5)):q.w?q.w.includes(utc(date).getUTCDay()):isDst(date)===q.dst);
/* Fasce di apertura di un luogo in una data, in minuti dalla mezzanotte: [{open,close,last}]. null = nessun orario strutturato. */
export function windowsOn(id,date){
  const rules=HOURS[id];if(!rules||!cleanStart(date))return null;
  const first=rules.find(r=>match(r[0],date));if(!first)return null;
  const key=JSON.stringify(first[0]);
  return rules.filter(r=>JSON.stringify(r[0])===key).map(r=>({open:hm(r[1]),close:hm(r[2]),last:r[3]?hm(r[3]):hm(r[2])-30}));
}
/* Arrivo a un'ora: null = si entra (o non si sa) · {wait} attesa breve · {k:"early",at} apre più tardi · {k:"late",at} ultimo ingresso passato */
export const MAX_WAIT=40;
export function entry(id,min,date){
  const w=windowsOn(id,date);if(!w||closedOn(id,date)==="full")return null;
  if(w.some(x=>min>=x.open&&min<=x.last))return null;
  const next=w.find(x=>x.open>min);
  if(next)return next.open-min<=MAX_WAIT?{wait:next.open-min}:{k:"early",at:next.open};
  return {k:"late",at:w[w.length-1].last};
}
/* Senza data non si conosce la stagione: si segnala solo ciò che non va bene in nessun periodo dell'anno. */
const SAMPLE=[];for(let i=0;i<73;i++)SAMPLE.push(new Date(Date.UTC(2027,0,3+i*5)).toISOString().slice(0,10));
function entryAny(id,min,date){
  if(date)return entry(id,min,date);
  if(!HOURS[id])return null;
  let kept=null;
  for(const d of SAMPLE){
    if(closedOn(id,d)==="full")continue;
    const e=entry(id,min,d);if(!e)return null;
    if(!kept||(kept.k&&e.wait)||(kept.k==="late"&&e.k==="late"&&e.at>kept.at)||(e.k==="early"&&kept.k==="early"&&e.at<kept.at))kept=e;
  }
  return kept;
}

/* ---------- Spostamenti stimati ----------
   A piedi: linea d'aria × 1,3 a 4,2 km/h. Tratte lunghe: mezzi, 15 minuti tra attesa e cammino più il tragitto a 15 km/h. */
export const legMins=(km,transit)=>km==null?0:transit?Math.round(15+km*1.3/15*60):Math.round(km*1.3/4.2*60);
export const BEGIN=570,BEGIN_MIN=420,BEGIN_MAX=1200,LUNCH=60;
export const cleanBegin=x=>{const n=Number(x);return Number.isInteger(n)&&n>=BEGIN_MIN&&n<=BEGIN_MAX&&n%30===0?n:null;};
export const beginOf=(stops,chosen)=>cleanBegin(chosen)??(stops.length&&stops.every(s=>s.slot==="evening"||s.slot==="late")?1020:BEGIN);
/* Pausa suggerita (solo se l'utente non ha scelto le sue): tra due tappe, nel momento più vicino alle 13; per le giornate
   che partono dal pomeriggio, alle 20. Fuori da quelle fasce nessuna pausa: chi parte alle 9:30 non pranza alle 10:45. */
const MEALS=[[690,900,780],[1140,1260,1200]];   /* [dalle, alle, ideale] */
export function mealAfter(ends){
  for(const [lo,hi,ideal] of MEALS){
    let best=0,bd=Infinity;
    ends.slice(0,-1).forEach((e,i)=>{const d=Math.abs(e-ideal);if(e>=lo&&e<=hi&&d<bd){bd=d;best=i+1;}});
    if(best)return best;
  }
  return 0;
}

/* stops: [{id,mins,legKm,transit,slot}] nell'ordine di visita · breaks: [{at,mins}] scelte dall'utente.
   → {stops:[{at,end,issue}],pause:{i,at}|null,end,issues} in minuti dalla mezzanotte, arrotondati a 5 minuti. */
const r5=n=>Math.round(n/5)*5;
export function dayTimes(stops,{begin=null,breaks=[],date=null}={}){
  const start=beginOf(stops,begin);
  const free=walkThrough(stops,start,breaks,date,0);
  const after=breaks.length?0:mealAfter(free.stops.map(x=>x.end));
  return after?walkThrough(stops,start,breaks,date,after):free;
}
function walkThrough(stops,start,breaks,date,after){
  let now=start,pause=null;const out=[];
  stops.forEach((s,i)=>{
    if(i)now+=legMins(s.legKm,s.transit);
    breaks.forEach(b=>{if(b.at===i)now+=b.mins;});
    const e=entryAny(s.id,r5(now),date);
    if(e&&e.wait)now+=e.wait;
    const at=r5(now);now+=s.mins;
    out.push({at,end:r5(now),issue:e&&e.k?e:null});
    if(i+1===after){pause={i,at:r5(now),mins:LUNCH};now+=LUNCH;}
  });
  breaks.forEach(b=>{if(b.at>=stops.length)now+=b.mins;});
  return {begin:start,stops:out,pause,end:r5(now),issues:out.filter(x=>x.issue).length};
}

/* In viaggio: arrivi alle tappe rimaste partendo da adesso (now in minuti). La prima tappa è quella in cui ci si trova. */
export function timesFrom(stops,now,{breaks=[],date=null}={}){
  const free=walkThrough(stops,now,breaks,date,0),after=breaks.length?0:mealAfter(free.stops.map(x=>x.end));
  return after?walkThrough(stops,now,breaks,date,after):free;
}

/* Rimedio agli orari che non tornano: prima un'altra ora di partenza, poi un altro ordine delle tappe (la strada più breve tra quelle
   con meno problemi). leg(a,b) → {legKm,transit}. null = non si può migliorare. */
export function fixDay(stops,opts,leg){
  const base=dayTimes(stops,opts);if(!base.issues)return null;
  const begins=[base.begin,...[540,570,510,600,480,630,660].filter(b=>b!==base.begin)];
  const relink=o=>o.map((s,i)=>i?{...s,...leg(o[i-1],s)}:{...s,legKm:null,transit:false});
  const n=stops.length;let best=null;
  const consider=(o,begin,moved)=>{
    const r=dayTimes(o,{...opts,begin}),km=o.reduce((x,s)=>x+(s.legKm||0),0);
    const cost=r.issues*1000+km*3+(moved?4:0)+Math.abs(begin-base.begin)/30*1.5;
    if(r.issues<base.issues&&(!best||cost<best.cost-1e-9))best={cost,ids:o.map(s=>s.id),begin,issues:r.issues,moved};
  };
  begins.forEach(b=>consider(stops,b,false));
  if(n>1&&n<=6)(function perm(cur,rest){
    if(!rest.length){const o=relink(cur);if(o.some((s,i)=>s.id!==stops[i].id))begins.forEach(b=>consider(o,b,true));return;}
    rest.forEach((s,i)=>perm(cur.concat(s),rest.slice(0,i).concat(rest.slice(i+1))));
  })([],stops);
  return best;
}

/* ---------- Tramonto a Roma (calcolo astronomico, senza rete): minuti dalla mezzanotte, ora italiana ---------- */
export function sunset(date){
  if(!cleanStart(date))return null;
  const rad=Math.PI/180,lat=41.8986,lng=12.4769,day=Math.floor((utc(date)-Date.UTC(+date.slice(0,4),0,0))/864e5);
  const g=2*Math.PI/365*(day-1+.75);
  const eq=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g));
  const dec=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g);
  const ha=Math.acos(Math.cos(90.833*rad)/(Math.cos(lat*rad)*Math.cos(dec))-Math.tan(lat*rad)*Math.tan(dec))/rad;
  return Math.round(720-4*(lng-ha)-eq)+(isDst(date)?120:60);
}
