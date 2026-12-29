/* VIVI Roma — calendario delle chiusure (29 dicembre 2026). Logica pura, senza DOM.
   Le regole ripetono in forma leggibile dal programma i giorni di chiusura del catalogo (js/data/places.js), verificati sulle
   fonti ufficiali indicate lì: ogni modifica a «closed» va riportata anche qui (tests/calendar.test.js controlla la coerenza).
   Date come testo "AAAA-MM-GG", calcolate in UTC: nessun effetto di fuso orario o ora legale.
   w: giorni della settimana (0 = domenica) · d: date fisse "MM-GG" · x: date precise · o: aperture straordinarie
   easter: chiuso a Pasqua · keep: "last" / 2 = la domenica del mese in cui resta aperto · part: chiude solo una parte (il resto si visita) */
export const RULES={
  colosseo:{d:["12-25"]},foropalatino:{d:["12-25"]},
  pantheon:{d:["01-01","12-25"]},castel:{w:[1],d:["01-01","12-25"]},
  caracalla:{w:[1]},massimo:{w:[1]},
  capitolini:{d:["05-01","12-25"]},traiano:{d:["05-01","12-25"]},arapacis:{d:["05-01","12-25"]},
  montemartini:{w:[1],d:["05-01","12-25"]},argentina:{w:[1],d:["05-01","12-25"]},
  portasebastiano:{w:[1],d:["01-01","05-01","12-25"]},
  galleriaborghese:{w:[1],d:["12-25"]},barberini:{w:[1],d:["12-25"]},
  explora:{w:[1],d:["01-01","12-25"],o:["2026-12-28","2027-01-04"]},
  doria:{w:[3],d:["01-01","12-25"],easter:true,o:["2026-12-30"]},
  callisto:{w:[3],d:["01-01","12-25"],easter:true},
  farnesina:{w:[0],keep:2,d:["01-01","12-25","12-26"]},
  vaticani:{w:[0],keep:"last",easter:true,d:["01-01","01-06","05-01","06-29","11-01","12-08","12-25"],
    x:["2026-12-26","2027-02-11","2027-03-19","2027-03-29","2027-08-14","2027-08-16"]},
  mercato:{w:[0]},trionfale:{w:[0]},esquilino:{w:[0]},
  bocca:{d:["01-01"]},vittoriano:{d:["12-25"]},bioparco:{d:["12-25"]},orto:{d:["12-25","12-26"]},
  cappuccini:{d:["01-01","12-25"],easter:true},
  ghetto:{w:[6],part:true},laterano:{w:[0],part:true},appia:{w:[1],d:["12-25"],part:true},torlonia:{w:[1],d:["05-01","12-25"],part:true}
};
const RE=/^(20\d{2})-(\d{2})-(\d{2})$/;
const utc=s=>{const m=RE.exec(s||"");if(!m)return null;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));return d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3]?d:null;};
const iso=d=>d.toISOString().slice(0,10);
export const cleanStart=s=>typeof s==="string"&&utc(s)?s:null;
export const dateOf=(start,di)=>{const d=utc(start);if(!d)return null;d.setUTCDate(d.getUTCDate()+di);return iso(d);};
/* data di oggi sul dispositivo */
export const localDate=(now=new Date())=>now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
/* Pasqua (algoritmo gregoriano anonimo) */
export function easter(y){
  const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,
    i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;
  return y+"-"+String(Math.floor(n/31)).padStart(2,"0")+"-"+String(n%31+1).padStart(2,"0");
}
/* null = nessuna chiusura nota · "full" = chiuso · "part" = chiusa solo una parte */
export function closedOn(id,date){
  const r=RULES[id],d=utc(date);if(!r||!d)return null;
  if(r.o&&r.o.includes(date))return null;
  const kind=r.part?"part":"full";
  if((r.d&&r.d.includes(date.slice(5)))||(r.x&&r.x.includes(date))||(r.easter&&easter(d.getUTCFullYear())===date))return kind;
  if(r.w&&r.w.includes(d.getUTCDay())){
    const n=d.getUTCDate();
    if(r.keep==="last"&&new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),n+7)).getUTCMonth()!==d.getUTCMonth())return null;
    if(typeof r.keep==="number"&&Math.ceil(n/7)===r.keep)return null;
    return kind;
  }
  return null;
}
/* Tappe chiuse nelle date del viaggio. days: elenco di id per giornata. */
export function conflicts(days,start){
  const out=[];
  days.forEach((g,di)=>{const date=dateOf(start,di);if(date)g.forEach((id,i)=>{const k=closedOn(id,date);if(k)out.push({di,i,id,date,kind:k});});});
  return out;
}
/* Ordine delle giornate con meno chiusure (le tappe di ogni giornata restano insieme, perché sono vicine tra loro).
   A parità di chiusure vince l'ordine più simile a quello attuale. null = quello attuale è già il migliore. */
export function betterOrder(days,start){
  const n=days.length;if(n<2||!cleanStart(start))return null;
  const cost=days.map(g=>days.map((_,slot)=>{const date=dateOf(start,slot);return g.reduce((s,id)=>{const k=closedOn(id,date);return s+(k==="full"?100:k==="part"?10:0);},0);}));
  const base=cost.reduce((s,c,i)=>s+c[i],0);if(!base)return null;
  let best=null,bestC=base,bestM=0;
  const used=Array(n).fill(false),cur=[];
  (function go(slot,c,moved){
    if(c>bestC||(c===bestC&&(!best||moved>=bestM)))return;
    if(slot===n){best=cur.slice();bestC=c;bestM=moved;return;}
    for(let k=0;k<n;k++)if(!used[k]){used[k]=true;cur.push(k);go(slot+1,c+cost[k][slot],moved+Math.abs(k-slot));cur.pop();used[k]=false;}
  })(0,0,0);
  return best?{order:best,before:base,after:bestC}:null;
}
