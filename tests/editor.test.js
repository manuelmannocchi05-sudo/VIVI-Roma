/* VIVI Roma 2.0 — itinerario dinamico: logica pura (editor.js) e salvataggio delle modifiche (trips.js). */
import {test} from "node:test";
import assert from "node:assert/strict";
import {buildItinerary,restoreItinerary,config,PLACES,timeRange} from "../js/planner.js";
import {makeModel,extraOf,addStop,removeStop,replaceStop,moveStop,moveToDay,setMins,addBreak,removeBreak,setBreak,
  recalcRest,alternatives,fixes,dayStats,dayWarnings,searchPlaces,bestInsert,midMins,MAX_STOPS} from "../js/editor.js";
import {createStore,tripFromPlan,encodeShare,decodeShare,cleanExtra,applyExtra,tripSignature} from "../js/trips.js";

const A={company:"couple",familiarity:"first",duration:"multi",days:"3",interests:["history","art"],mood:["iconic"],pace:"balanced",budget:"mid",walking:"medium",kids:null};
const plan=buildItinerary(A);
const ids=plan.days.map(d=>d.stops.map(s=>s.id));
const M=()=>makeModel(ids,null);
const memStore=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v))};};

test("itinerario di partenza: 3 giornate con più tappe",()=>{
  assert.equal(ids.length,3);
  assert.ok(ids.every(g=>g.length>=2));
});
test("le operazioni non modificano il modello di partenza (annulla sicuro)",()=>{
  const m=M(),snap=JSON.stringify(m);
  moveStop(m,0,0,1);removeStop(m,0,0);setMins(m,ids[0][0],120);addBreak(m,0,"lunch");
  assert.equal(JSON.stringify(m),snap);
});
test("aggiungere: niente doppioni, al massimo 8 tappe, luogo del catalogo",()=>{
  const m=M(),free=PLACES.find(p=>!ids.flat().includes(p.id)).id;
  const r=addStop(m,0,free);assert.ok(r.ok);assert.equal(r.model.days[0].at(-1),free);
  assert.equal(addStop(m,0,ids[1][0]).error,"dup");
  assert.equal(addStop(m,0,"inesistente").error,"missing");
  let x=m;for(const p of PLACES){if(x.days[0].length>=MAX_STOPS)break;const q=addStop(x,0,p.id);if(q.ok)x=q.model;}
  assert.equal(x.days[0].length,MAX_STOPS);
  assert.equal(addStop(x,0,PLACES.find(p=>!x.days.flat().includes(p.id)).id).error,"full");
});
test("eliminare: mai l'unica tappa di una giornata; pause e durate seguono",()=>{
  let m=M();m=setMins(m,ids[0][1],120).model;m=addBreak(m,0,"rest",2).model;
  const r=removeStop(m,0,0);assert.ok(r.ok);
  assert.deepEqual(r.model.days[0],ids[0].slice(1));
  assert.equal(r.model.brk[0][0].at,1);
  const one=makeModel([["colosseo"],["pantheon","navona"]],null);
  assert.equal(removeStop(one,0,0).error,"last");
});
test("sostituire e riordinare",()=>{
  const m=M(),free=PLACES.find(p=>!ids.flat().includes(p.id)).id;
  const r=replaceStop(m,0,0,free);assert.ok(r.ok);assert.equal(r.model.days[0][0],free);
  const o=moveStop(m,0,0,1);assert.ok(o.ok);assert.deepEqual(o.model.days[0].slice(0,2),[ids[0][1],ids[0][0]]);
  assert.equal(moveStop(m,0,0,-1).error,"edge");
});
test("spostare in un'altra giornata: nel punto che allunga meno il percorso, con la durata scelta",()=>{
  let m=setMins(M(),ids[0][0],150).model;
  const r=moveToDay(m,0,0,1);assert.ok(r.ok);
  assert.ok(r.model.days[1].includes(ids[0][0]));assert.ok(!r.model.days[0].includes(ids[0][0]));
  assert.equal(r.model.mins[ids[0][0]],150);
  assert.equal(r.model.days[1].indexOf(ids[0][0]),bestInsert(m.days[1],ids[0][0]));
});
test("durata: passi di 15 minuti tra 15 e 360; la durata consigliata non viene salvata",()=>{
  const id=ids[0][0];
  assert.equal(setMins(M(),id,100).model.mins[id],105);
  assert.equal(setMins(M(),id,1000).model.mins[id],360);
  assert.equal(setMins(M(),id,midMins(PLACES.find(p=>p.id===id))).model.mins[id],undefined);
});
test("pause: tipo, posizione, durata, al massimo 4 per giornata",()=>{
  let m=M();
  const r=addBreak(m,0,"lunch");assert.ok(r.ok);assert.equal(r.model.brk[0][0].mins,60);assert.equal(r.model.brk[0][0].at,Math.ceil(ids[0].length/2));
  assert.equal(addBreak(m,0,"dinner").model.brk[0][0].at,ids[0].length);
  assert.equal(addBreak(m,0,"party").error,"kind");
  m=r.model;assert.equal(setBreak(m,0,0,{mins:500}).model.brk[0][0].mins,180);
  assert.equal(setBreak(m,0,0,{at:99}).error,"edge");
  for(let k=0;k<3;k++)m=addBreak(m,0,"rest").model;
  assert.equal(addBreak(m,0,"rest").error,"breaks");
  assert.equal(removeBreak(m,0,0).model.brk[0].length,3);
  /* una nuova tappa in fondo entra prima della cena */
  let d=addBreak(M(),0,"dinner").model;const free=PLACES.find(p=>!ids.flat().includes(p.id)).id;
  d=addStop(d,0,free).model;assert.equal(d.brk[0][0].at,d.days[0].length);
});
test("tempo della giornata e avvisi: oltre il ritmo scelto compare l'avviso, con proposte",()=>{
  const m=M(),s=dayStats(m,0,A);
  assert.equal(s.limit,config(A).budget);
  assert.deepEqual(dayWarnings(m,0,A),[]);
  let x=m;ids[0].forEach(id=>{x=setMins(x,id,180).model;});
  const w=dayWarnings(x,0,A);assert.equal(w[0].k,"time");
  const f=fixes(x,0,A);assert.ok(f.length>=1);
  f.forEach(p=>assert.ok(dayWarnings(p.model,0,A).length<=w.length));
  assert.ok(f.some(p=>p.k==="remove"));
  /* le tappe visitate non vengono toccate */
  const keep=ids[0].map((_,i)=>i);
  assert.deepEqual(fixes(x,0,A,{keep}),[]);
});
test("ricalcolo: le prime tappe restano, il resto non allunga il percorso",()=>{
  const m=makeModel([["vaticani","colosseo","pantheon","sanpietro","trevi"],["navona"]],null);
  const r=recalcRest(m,0,0,A);
  assert.equal(r.model.days[0][0],"vaticani");
  assert.deepEqual([...r.model.days[0]].sort(),[...m.days[0]].sort());
  assert.ok(dayStats(r.model,0,A).walk<=dayStats(m,0,A).walk+1e-9);
  assert.equal(recalcRest(m,0,4,A).changed,false);
});
test("alternative: vicine, nuove, nel budget, mai luoghi già nel viaggio o già visitati",()=>{
  const m=M(),vis=[PLACES.find(p=>!ids.flat().includes(p.id)).id];
  const r=alternatives(m,0,A,{replace:0,visited:vis});
  assert.ok(r.list.length>0&&r.list.length<=6);
  r.list.forEach(x=>{assert.ok(!ids.flat().includes(x.p.id));assert.ok(!vis.includes(x.p.id));assert.ok(!x.overBudget);});
  const low={...A,budget:"low"};
  alternatives(m,0,low,{at:null}).list.forEach(x=>assert.ok(!x.overBudget));
  const here=alternatives(m,0,A,{here:{lat:41.8902,lng:12.4922}});
  assert.equal(here.ref.kind,"here");
});
test("ricerca nel catalogo per nome o zona, senza accenti",()=>{
  assert.ok(searchPlaces("trastevere").length>0);
  assert.ok(searchPlaces("coppede").some(p=>p.id==="coppede"));
  assert.deepEqual(searchPlaces("x"),[]);
  assert.ok(!searchPlaces("colosseo",{exclude:["colosseo"]}).some(p=>p.id==="colosseo"));
});
test("modifiche nel viaggio: pulizia dei dati, applicazione all'itinerario, firma",()=>{
  let m=setMins(M(),ids[0][0],120).model;m=addBreak(m,0,"lunch").model;
  const ex=extraOf(m);assert.ok(ex);
  assert.deepEqual(cleanExtra(ex,m.days),ex);
  assert.equal(cleanExtra({brk:[[{at:1,kind:"party",mins:30}]],mins:{"<x>":10}},m.days),null);
  const p=applyExtra(restoreItinerary(A,m.days),ex);
  assert.equal(p.days[0].stops[0].customMins,120);
  assert.equal(p.days[0].breaks.length,1);assert.equal(p.days[0].breakMins,60);
  const r=timeRange(p.days[0].stops[1]);assert.ok(p.days[0].minMins>=120+r[0]);
  const t1=tripFromPlan(A,p),t0=tripFromPlan(A,restoreItinerary(A,m.days));
  assert.notEqual(tripSignature(t1),tripSignature(t0));
  assert.equal(extraOf(M()),null);
});
test("salvataggio: update conserva l'itinerario originale e lo toglie se si torna indietro",()=>{
  const st=createStore(memStore());
  const r=st.save(tripFromPlan(A,restoreItinerary(A,ids)));assert.ok(r.ok);
  const m=moveStop(M(),0,0,1).model;
  const u=st.update(r.trip.id,{days:m.days,extra:{brk:[[{at:1,kind:"rest",mins:30}],[],[]],mins:{}}});
  assert.ok(u.ok);
  const g=st.get(r.trip.id);
  assert.deepEqual(g.days,m.days);assert.deepEqual(g.orig,ids);assert.equal(g.extra.brk[0][0].kind,"rest");assert.ok(g.editedAt);
  st.update(r.trip.id,{days:ids,extra:null});
  const h=st.get(r.trip.id);assert.equal(h.orig,undefined);assert.equal(h.extra,undefined);
  assert.equal(st.update("nessuno",{days:ids}).error,"missing");
});
test("condivisione: pause e durate viaggiano nel link; i link precedenti restano validi",()=>{
  let m=setMins(M(),ids[0][0],120).model;m=addBreak(m,1,"dinner").model;
  const ex=extraOf(m);
  const d=decodeShare(encodeShare(A,m.days,ex));
  assert.deepEqual(d.days,m.days);assert.deepEqual(d.extra,ex);
  const old=decodeShare(encodeShare(A,ids));
  assert.deepEqual(old.days,ids);assert.equal(old.extra,undefined);
});
