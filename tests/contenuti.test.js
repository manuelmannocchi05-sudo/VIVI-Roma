/* Contenuti dei luoghi: racconti in italiano e inglese, fonti, coerenza di anni e numeri tra le lingue. */
import {test} from "node:test";
import assert from "node:assert/strict";
import {PLACES} from "../js/data/places.js";
import {STORIES as IT,SOURCES,UNVERIFIED} from "../js/data/stories-it.js";
import {STORIES as EN} from "../js/data/stories-en.js";
const ids=new Set(PLACES.map(p=>p.id));
const nums=s=>[...s.matchAll(/\b(\d{2,4})\b/g)].map(m=>m[1]).sort();
test("racconti: solo luoghi esistenti, stesse parti in italiano e inglese, lunghezza da smartphone",()=>{
  for(const id of Object.keys(IT)){
    assert.ok(ids.has(id),id);
    assert.ok(EN[id],"manca l'inglese: "+id);
    assert.equal(IT[id].length,EN[id].length,id);
    const words=IT[id].join(" ").split(/\s+/).length;
    assert.ok(words>=40&&words<=190,id+": "+words+" parole");
    IT[id].forEach((p,k)=>assert.deepEqual(nums(EN[id][k]),nums(p),id+" §"+(k+1)+": numeri o anni diversi tra le lingue"));
  }
  for(const id of Object.keys(EN))assert.ok(IT[id],id);
});
test("ogni racconto ha almeno una fonte",()=>{
  for(const id of Object.keys(IT)){assert.ok(Array.isArray(SOURCES[id])&&SOURCES[id].length>0,id);for(const u of SOURCES[id])assert.match(u,/^https:\/\//);}
  for(const id of Object.keys(UNVERIFIED))assert.ok(ids.has(id),id);
});
test("date di verifica: formato valido e non nel futuro",()=>{
  const today=new Date().toISOString().slice(0,10);
  for(const p of PLACES)if(p.checked){assert.match(p.checked,/^\d{4}-\d{2}-\d{2}$/,p.id);assert.ok(p.checked<=today,p.id);assert.ok(p.source,p.id+": data senza fonte");}
});
