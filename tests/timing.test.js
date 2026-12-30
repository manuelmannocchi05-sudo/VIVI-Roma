/* Programma con gli orari: orari del catalogo, arrivi stimati, rimedi, ora di partenza salvata e condivisa. */
import test from "node:test";
import assert from "node:assert/strict";
import {PLACES} from "../js/data/places.js";
import {HOURS,windowsOn,entry,dayTimes,fixDay,isDst,sunset,legMins,cleanBegin,BEGIN,MAX_WAIT} from "../js/timing.js";
import {cleanExtra,encodeShare,decodeShare} from "../js/trips.js";
import {makeModel,extraOf,removeStop} from "../js/editor.js";

const S=(id,mins=60,legKm=0.5,x={})=>({id,mins,legKm,transit:false,...x});
test("ogni orario strutturato compare nel testo verificato del catalogo",()=>{
  for(const [id,rules] of Object.entries(HOURS)){
    const p=PLACES.find(q=>q.id===id);assert.ok(p,id);
    for(const r of rules)for(const h of [r[1],r[2]]){
      const txt=h.replace(":",".");
      assert.match(p.hours,new RegExp("(^|[^\\d.])"+txt.replace(".","\\.")+"(?![\\d]|\\.\\d)"),id+" "+h);
    }
  }
});
test("le fasce sono coerenti in ogni giorno del 2027",()=>{
  for(const id of Object.keys(HOURS))for(let i=0;i<365;i++){
    const d=new Date(Date.UTC(2027,0,1+i)).toISOString().slice(0,10),w=windowsOn(id,d);
    assert.ok(w&&w.length,id+" "+d);
    w.forEach((x,k)=>{assert.ok(x.open<=x.last&&x.last<=x.close,id+" "+d);if(k)assert.ok(x.open>=w[k-1].close,id+" "+d);});
  }
});
test("ingresso: stagione, giorno della settimana, pausa di mezzogiorno, attesa breve",()=>{
  assert.deepEqual(entry("colosseo",15*60+45,"2027-01-12"),{k:"late",at:930});
  assert.equal(entry("colosseo",15*60+45,"2027-06-15"),null);
  assert.deepEqual(entry("sanclemente",12*60+40,"2027-01-12"),{k:"early",at:840});
  assert.deepEqual(entry("sanclemente",10*60,"2027-01-10"),{k:"early",at:720});
  assert.deepEqual(entry("capitolini",9*60,"2027-01-12"),{wait:30});assert.ok(MAX_WAIT>=30);
  assert.equal(entry("trionfale",15*60,"2027-01-12"),null);assert.equal(entry("trionfale",15*60,"2027-01-13").k,"late");
  assert.equal(entry("navona",3*60,"2027-01-12"),null);
});
test("ora legale e tramonto a Roma",()=>{
  assert.equal(isDst("2027-03-27"),false);assert.equal(isDst("2027-03-28"),true);assert.equal(isDst("2027-10-30"),true);assert.equal(isDst("2027-10-31"),false);
  for(const [d,m] of [["2026-12-21",16*60+42],["2027-06-21",20*60+49]])assert.ok(Math.abs(sunset(d)-m)<=2,d);
  assert.equal(sunset("x"),null);
});
test("arrivi: visita, spostamento, pausa suggerita e pause scelte",()=>{
  const st=[S("navona",90),S("spagna",60),S("popolo",45)],r=dayTimes(st);
  assert.equal(r.begin,BEGIN);assert.deepEqual(r.stops.map(x=>x.at),[570,670,800]);   /* 9:30 · 11:10 · pranzo 12:10 · 13:20 */
  assert.deepEqual([r.pause.i,r.pause.at],[1,730]);
  assert.equal(dayTimes(st,{begin:900}).pause,null);                                   /* dalle 15 alle 18:35: nessun pasto in mezzo */
  assert.equal(dayTimes(st,{breaks:[{at:0,mins:30}]}).pause,null);
  assert.equal(dayTimes(st,{breaks:[{at:3,mins:90}]}).stops[2].at,740);
  assert.equal(dayTimes([S("trilussa",30,null,{slot:"evening"})]).begin,1020);
  assert.ok(legMins(3,true)<legMins(3,false));
});
test("rimedio: prima l'ora di partenza o l'ordine, solo se migliora",()=>{
  const st=[S("navona",120),S("portasebastiano",50,1.5)],o={date:"2027-01-12"},leg=()=>({legKm:.5,transit:false});
  assert.equal(fixDay([S("navona"),S("spagna")],o,leg),null);
  const bad={...o,begin:840};assert.equal(dayTimes(st,bad).issues,1);
  const f=fixDay(st,bad,leg);assert.ok(f&&f.issues===0);assert.deepEqual([...f.ids].sort(),["navona","portasebastiano"]);
});
test("ora di partenza: valida, conservata dalle modifiche e nel link; i link precedenti restano uguali",()=>{
  assert.equal(cleanBegin(600),600);assert.equal(cleanBegin(605),null);assert.equal(cleanBegin("ciao"),null);assert.equal(cleanBegin(60),null);
  const days=[["navona","spagna"],["popolo"]],x=cleanExtra({brk:[],mins:{},beg:[600,99]},days);
  assert.deepEqual(x.beg,[600,null]);assert.equal(cleanExtra({brk:[],mins:{},beg:[null,null]},days),null);
  assert.deepEqual(extraOf(removeStop(makeModel(days,x),0,0).model).beg,[600,null]);
  const a={company:"couple",familiarity:"first",duration:"multi",days:"2",interests:["history"],mood:["iconic"],pace:"balanced",budget:"mid",walking:"medium"};
  assert.deepEqual(decodeShare(encodeShare(a,days,x,"2027-01-12")).extra.beg,[600,null]);
  assert.equal("beg" in cleanExtra({mins:{navona:60}},days),false);
});
test("VIVI Live: arrivi da adesso, tappa da salvare, programma previsto negli altri giorni",async()=>{
  const {liveTimes}=await import("../js/live.js");
  const a={company:"couple",familiarity:"first",duration:"one",days:null,interests:["history"],mood:["iconic"],pace:"balanced",budget:"mid",walking:"medium"};
  const m=makeModel([["navona","pantheon","argentina"]],null),v=[[false,false,false]];
  const at=(h,mi)=>new Date(2027,0,12,h,mi);
  const r=liveTimes(m,0,v,0,a,{now:at(14,30),start:"2027-01-12"});
  assert.equal(r.live,true);assert.equal(r.at[0],870);assert.ok(r.at[1]>900&&r.at[2]>r.at[1]);
  assert.equal(r.issue[2].k,"late");assert.deepEqual(r.rescue,{i:2,at:945,ok:true});
  assert.equal(liveTimes(m,0,v,0,a,{now:at(15,40),start:"2027-01-12"}).rescue.ok,false);
  const p=liveTimes(m,0,v,0,a,{now:at(14,30),start:"2027-01-20"});
  assert.equal(p.live,false);assert.equal(p.at[0],570);assert.equal(p.rescue,null);
  assert.equal(liveTimes(m,0,[[true,true,true]],2,a,{now:at(14,30)}).at[0],undefined);
});
