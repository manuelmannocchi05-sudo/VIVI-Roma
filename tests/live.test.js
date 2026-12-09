/* VIVI Roma 2.0 — VIVI Live (fase 2): regole delle azioni rapide, riepiloghi, dati verificati. */
import {test} from "node:test";
import assert from "node:assert/strict";
import {buildItinerary,PLACES,config} from "../js/planner.js";
import {makeModel,dayStats,extraOf} from "../js/editor.js";
import {ACTIONS,VARIANTS,propose,variant,dayPart,dayProgress,tripProgress,remainingMins,nextIndex,distanceTo,dayIntro,daySummary,tripSummary,
  closedHint,verified,candidates,remapVisited} from "../js/live.js";
import {cleanExtra} from "../js/trips.js";
import IT0 from "../js/i18n/it.js";
import EN0 from "../js/i18n/en.js";
import {IT as CIT,EN as CEN} from "../js/i18n/companion.js";
const IT={...IT0,...CIT},EN={...EN0,...CEN};

const A={company:"couple",familiarity:"first",duration:"multi",days:"3",interests:["history","art"],mood:["iconic"],pace:"balanced",budget:"mid",walking:"medium",kids:null};
const plan=buildItinerary(A);
const M=makeModel(plan.days.map(d=>d.stops.map(s=>s.id)),null);
const V0=()=>M.days.map(g=>g.map(()=>false));
const ctx=(o={})=>({model:M,answers:A,di:0,cur:0,visited:V0(),visitedIds:[],now:new Date("2026-12-14T13:00:00"),...o});
const byId=id=>PLACES.find(p=>p.id===id);

test("catalogo: ogni luogo ha la classificazione al coperto / all'aperto",()=>{
  PLACES.forEach(p=>assert.ok(["in","part","out"].includes(p.cover),p.id));
  assert.equal(byId("pantheon").cover,"in");assert.equal(byId("trevi").cover,"out");
});
test("tutte le azioni rispondono senza errori, anche senza posizione e a fine giornata",()=>{
  const allDone=M.days.map(g=>g.map(()=>true));
  for(const a of ACTIONS){
    for(const c of [ctx(),ctx({cur:1}),ctx({visited:allDone,cur:M.days[0].length-1}),ctx({here:{lat:41.8986,lng:12.4769}})]){
      const r=propose(a,c);
      assert.equal(r.action,a);assert.ok(r.lead.key.startsWith("live.a."+a+".lead"));
      r.options.forEach(o=>{assert.ok(o.key.startsWith("live.o."));if(o.model)assert.ok(o.model.days.every(g=>g.length>0));});
    }
  }
});
test("nessuna proposta modifica il viaggio di partenza (si applica solo con conferma)",()=>{
  const snap=JSON.stringify(M);
  ACTIONS.forEach(a=>propose(a,ctx({minutes:60,allowStopRef:true})));
  assert.equal(JSON.stringify(M),snap);
});
test("ho fame: pausa (pranzo a mezzogiorno, cena la sera) e solo luoghi gastronomici verificati",()=>{
  const r=propose("hungry",ctx());
  assert.equal(r.options[0].key,"live.o.break.lunch");assert.equal(r.options[0].model.brk[0][0].kind,"lunch");
  r.options.filter(o=>o.places).forEach(o=>{const p=o.places[0].p;assert.ok(p.cats.includes("food")&&verified(p));});
  assert.equal(propose("hungry",ctx({now:new Date("2026-12-14T20:00:00")})).options[0].key,"live.o.break.dinner");
  assert.equal(propose("hungry",ctx({now:new Date("2026-12-14T16:30:00")})).options[0].key,"live.o.break.rest");
});
test("sono stanco: pausa, giornata più leggera, visite più brevi, posto tranquillo",()=>{
  const r=propose("tired",ctx());
  assert.equal(r.options[0].key,"live.o.rest");
  const light=r.options.find(o=>/lighter/.test(o.key));assert.ok(light);
  assert.ok(light.effect.stops[1]<light.effect.stops[0]);
  const sh=r.options.find(o=>o.key==="live.o.shorten");if(sh)assert.ok(sh.effect.mins[1]<sh.effect.mins[0]);
});
test("ho poco tempo: prima chiede quanto, poi propone una giornata più corta che sta nel tempo",()=>{
  assert.equal(propose("short",ctx()).ask.key,"live.ask.time");
  const r=propose("short",ctx({minutes:60}));
  const o=r.options[0];assert.ok(o.model);
  assert.ok(o.effect.mins[1]<o.effect.mins[0]);
  const big=propose("short",ctx({minutes:2000}));assert.equal(big.options[0].key,"live.o.fits");assert.equal(big.options[0].model,undefined);
});
test("sta piovendo: solo luoghi al coperto al posto di una tappa all'aperto, vicini",()=>{
  const r=propose("rain",ctx());
  const swaps=r.options.filter(o=>o.key==="live.o.rainSwap");
  assert.ok(swaps.length>0);
  swaps.forEach(o=>{assert.ok(["in","part"].includes(o.places[0].p.cover));});
  const indoor=makeModel([["pantheon","sanluigi"],["vaticani"],["capitolini"]],null);
  const r2=propose("rain",ctx({model:indoor,visited:indoor.days.map(g=>g.map(()=>false))}));
  assert.equal(r2.options[0].key,"live.o.alreadyIn");assert.equal(r2.options[0].model,undefined);
});
test("cosa c'è vicino: senza posizione chiede il permesso; con posizione o tappa ordina per distanza",()=>{
  assert.equal(propose("near",ctx()).ask.key,"live.ask.where");
  const r=propose("near",ctx({here:{lat:41.8986,lng:12.4769}}));
  assert.equal(r.refKind,"here");
  const d=r.options.map(o=>o.places[0].dist);assert.deepEqual(d,[...d].sort((x,y)=>x-y));
  d.forEach(x=>assert.ok(x<=2.5));
  assert.equal(propose("near",ctx({allowStopRef:true})).refKind,"stop");
});
test("qualcosa di diverso: luoghi fuori dagli interessi del quiz",()=>{
  propose("different",ctx()).options.forEach(o=>assert.ok(!o.places[0].p.cats.some(c=>A.interests.includes(c))));
});
test("tramonto: solo luoghi che la guida consiglia al tramonto, aggiunti in fondo alla giornata; nessun orario",()=>{
  const r=propose("sunset",ctx());
  assert.equal(r.note.key,"live.n.sunset");
  r.options.filter(o=>o.model).forEach(o=>{assert.match(o.places[0].p.when,/tramonto/i);assert.equal(o.model.days[0].at(-1),o.places[0].p.id);});
});
test("saltiamo questa tappa: spostare, sostituire o togliere; mai una tappa già visitata",()=>{
  const r=propose("skip",ctx());
  assert.ok(r.options.some(o=>o.key==="live.o.skipRemove"));
  r.options.forEach(o=>assert.ok(!o.model.days[0].includes(M.days[0][0])));   /* la tappa saltata esce dalla giornata di oggi */
  const v=V0();v[0][0]=true;
  assert.equal(propose("skip",ctx({visited:v})).note.key,"live.n.skipDone");
});
test("cambiamo programma: riordino, modifica libera e ritorno all'originale se esiste",()=>{
  const r=propose("change",ctx({hasOrig:true}));
  assert.ok(r.options.some(o=>o.edit));assert.ok(r.options.some(o=>o.original));
  assert.ok(!propose("change",ctx()).options.some(o=>o.original));
});
test("le tappe visitate non vengono mai toccate e restano visitate dopo una modifica",()=>{
  const v=V0();v[0][0]=true;
  for(const a of ["tired","short","rain","skip"]){
    propose(a,ctx({visited:v,cur:1,minutes:60})).options.filter(o=>o.model).forEach(o=>{
      assert.ok(o.model.days[0].includes(M.days[0][0]),a);
      const rv=remapVisited(M,o.model,v);assert.ok(rv[0][o.model.days[0].indexOf(M.days[0][0])]);
    });
  }
});
test("budget basso: nessuna proposta oltre il budget scelto",()=>{
  const low={...A,budget:"low"};
  ["near","different","sunset"].forEach(a=>propose(a,ctx({answers:low,allowStopRef:true})).options.forEach(o=>assert.ok(!o.places||!o.places[0].over)));
});
test("dati verificati: chiusura di oggi segnalata dal testo della fonte ufficiale",()=>{
  const p=byId("trionfale");   /* «Domenica.» */
  assert.equal(closedHint(p,new Date("2026-12-13T10:00:00")),true);   /* domenica */
  assert.equal(closedHint(p,new Date("2026-12-14T10:00:00")),false);
  assert.equal(closedHint({closed:"Lunedì",checked:null},new Date("2026-12-14T10:00:00")),false);   /* non verificato: nessuna conclusione */
});
test("avanzamento, tempo rimasto, prossima tappa e distanza in linea d'aria",()=>{
  const v=V0();v[0][0]=true;
  const dp=dayProgress(M,0,v);assert.equal(dp.done,1);assert.equal(dp.total,M.days[0].length);
  assert.equal(tripProgress(M,v).done,1);
  assert.ok(remainingMins(M,0,v,0).total<remainingMins(M,0,V0(),0).total);
  assert.equal(nextIndex(M,0,v,0),1);
  assert.equal(distanceTo(M,0,1,{from:0}).from,"stop");
  assert.equal(distanceTo(M,0,1,{here:{lat:41.9,lng:12.48}}).from,"here");
  assert.equal(distanceTo(M,0,1,{}),null);
});
test("riepiloghi: solo tappe segnate come visitate, nessuna statistica inventata",()=>{
  const v=V0();v[0][0]=true;v[0][1]=true;
  const s=daySummary(M,0,v);
  assert.equal(s.seen.length,2);assert.equal(s.missed.length,M.days[0].length-2);
  assert.equal(s.next.di,1);
  const tsum=tripSummary(M,v);assert.equal(tsum.seen.length,2);assert.equal(tsum.days,1);
  assert.deepEqual(Object.keys(tsum).sort(),["days","seen","topCats","total","v"]);
  assert.equal(daySummary(M,M.days.length-1,v).next,null);
});
test("saluti e varianti: momento della giornata e varianti stabili per lo stesso contesto",()=>{
  assert.equal(dayPart(new Date("2026-12-14T08:00:00")),"morning");
  assert.equal(dayPart(new Date("2026-12-14T15:00:00")),"afternoon");
  assert.equal(dayPart(new Date("2026-12-14T20:00:00")),"evening");
  assert.equal(dayPart(new Date("2026-12-14T02:00:00")),"night");
  assert.equal(variant("greet","x"),variant("greet","x"));
  const seen=new Set();for(let k=0;k<40;k++)seen.add(variant("greet","s"+k));assert.equal(seen.size,VARIANTS.greet);
  const d=dayIntro(M,0,V0(),new Date("2026-12-14T09:00:00"));assert.equal(d.first.id,M.days[0][0]);
});
test("testi: tutte le varianti e le opzioni esistono in italiano e in inglese",()=>{
  const keys=[];
  for(const part of ["morning","afternoon","evening","night"])for(let k=0;k<3;k++)keys.push("live.hi."+part+k,"live.intro."+part+k);
  for(const a of ACTIONS){keys.push("live.act."+a);for(let k=0;k<VARIANTS[a];k++)keys.push("live.a."+a+".lead"+k);}
  for(let k=0;k<VARIANTS.last;k++)keys.push("live.last"+k);
  for(let k=0;k<VARIANTS.dayDone;k++)keys.push("live.day.title"+k);
  for(let k=0;k<VARIANTS.tripDone;k++)keys.push("live.trip.title"+k);
  const fromProps=new Set();
  for(const a of ACTIONS)for(const c of [ctx(),ctx({minutes:60,allowStopRef:true,hasOrig:true}),ctx({here:{lat:41.9,lng:12.48}})]){
    const r=propose(a,c);r.options.forEach(o=>fromProps.add(o.key));if(r.note)fromProps.add(r.note.key);if(r.ask)fromProps.add(r.ask.key);
  }
  [...keys,...fromProps].forEach(k=>{assert.ok(k in IT,"IT "+k);assert.ok(k in EN,"EN "+k);});
});
test("le modifiche accettate in Live si salvano come quelle dell'itinerario dinamico",()=>{
  const o=propose("hungry",ctx()).options[0];
  const ex=extraOf(o.model);assert.deepEqual(cleanExtra(ex,o.model.days),ex);
});
