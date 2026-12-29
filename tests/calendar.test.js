/* Calendario delle chiusure: regole, coerenza con il catalogo, riordino delle giornate, data nel viaggio salvato e nel link. */
import {test} from "node:test";
import assert from "node:assert/strict";
import {RULES,closedOn,conflicts,betterOrder,easter,dateOf,cleanStart,localDate} from "../js/calendar.js";
import {PLACES} from "../js/data/places.js";
import {createStore,encodeShare,decodeShare} from "../js/trips.js";
const DAYS=["domenica","lunedì","martedì","mercoledì","giovedì","venerdì","sabato"];
test("coerenza: ogni giorno della settimana di chiusura del catalogo ha la sua regola, e viceversa",()=>{
  for(const p of PLACES){
    const r=RULES[p.id];
    if(!p.closed){assert.ok(!r||r.part,p.id+": regola senza testo di chiusura");continue;}
    assert.ok(r&&!r.part,p.id+": manca la regola");
    const txt=p.closed.toLowerCase();
    DAYS.forEach((d,i)=>assert.equal((r.w||[]).includes(i),txt.includes(d),p.id+": "+d));
    assert.equal((r.d||[]).includes("12-25"),/25 dicembre/.test(p.closed)||/25 e 26 dicembre/.test(p.closed)||(p.id==="vaticani"),p.id+": 25 dicembre");
    assert.equal(!!(r.d||[]).includes("01-01"),(/1° gennaio/.test(p.closed)&&!/aperto il 1° gennaio/.test(p.closed))||p.id==="vaticani",p.id+": 1° gennaio");
  }
  for(const id of Object.keys(RULES))assert.ok(PLACES.some(p=>p.id===id),id);
});
test("Pasqua e domeniche speciali",()=>{
  assert.equal(easter(2027),"2027-03-28");assert.equal(easter(2028),"2028-04-16");
  assert.equal(closedOn("vaticani","2027-01-31"),null,"ultima domenica del mese: aperti");
  assert.equal(closedOn("vaticani","2027-01-24"),"full");
  assert.equal(closedOn("vaticani","2027-03-28"),"full","ultima domenica ma Pasqua");
  assert.equal(closedOn("farnesina","2027-01-10"),null,"seconda domenica: aperta");
  assert.equal(closedOn("farnesina","2027-01-17"),"full");
  assert.equal(closedOn("doria","2026-12-30"),null,"apertura straordinaria");
  assert.equal(closedOn("doria","2027-01-06"),"full");
  assert.equal(closedOn("colosseo","2027-01-01"),null);
  assert.equal(closedOn("ghetto","2027-01-02"),"part");
  assert.equal(closedOn("navona","2027-01-01"),null);assert.equal(closedOn("castel","x"),null);
});
test("date: niente salti con l'ora legale, date impossibili rifiutate",()=>{
  assert.equal(dateOf("2027-03-27",2),"2027-03-29");assert.equal(dateOf("2026-12-31",1),"2027-01-01");
  assert.equal(cleanStart("2027-02-30"),null);assert.equal(cleanStart("ciao"),null);assert.equal(cleanStart(null),null);
  assert.equal(localDate(new Date(2027,0,5,23,59)),"2027-01-05");
});
test("riordino: meno chiusure, giornate intere, nessuna proposta se non migliora",()=>{
  const days=[["castel","navona"],["pantheon","trevi"],["vaticani"]];   /* da lunedì 4 gennaio 2027 (il 6 i Vaticani sono chiusi) */
  assert.equal(conflicts(days,"2027-01-04").length,2);
  const b=betterOrder(days,"2027-01-04");assert.ok(b);
  const re=b.order.map(k=>days[k]);
  assert.equal(conflicts(re,"2027-01-04").length,0);
  assert.deepEqual(re.flat().sort(),days.flat().sort());
  assert.equal(betterOrder(re,"2027-01-04"),null);
  assert.equal(betterOrder([["castel"],["caracalla"]],"2027-01-04")===null,true,"scambiarle non toglie la chiusura");
  assert.equal(betterOrder([["castel"]],"2027-01-04"),null);
});
test("data nel link e nel viaggio salvato; i link di prima restano validi",()=>{
  const A={company:"couple",familiarity:"first",duration:"multi",days:"2",interests:["history"],mood:["iconic"],pace:"balanced",walking:"medium",budget:"mid"},d=[["colosseo"],["castel"]];
  assert.equal(decodeShare(encodeShare(A,d,null,"2027-01-04")).start,"2027-01-04");
  assert.equal(decodeShare(encodeShare(A,d)).start,undefined);
  assert.equal(encodeShare(A,d,null,"2027-99-04"),encodeShare(A,d));
  const mem={},S=createStore({getItem:k=>mem[k]??null,setItem:(k,v)=>{mem[k]=v;}});
  assert.ok(S.save({v:1,id:"tx",savedAt:"2026-12-29T10:00:00Z",title:"x",answers:A,days:d,start:"2027-01-04"}).ok);
  assert.equal(S.get("tx").start,"2027-01-04");
  assert.ok(S.update("tx",{days:[["castel"],["colosseo"]]}).ok);assert.equal(S.get("tx").start,"2027-01-04","la modifica conserva la data");
  S.setStart("tx",null);assert.equal(S.get("tx").start,undefined);
});
