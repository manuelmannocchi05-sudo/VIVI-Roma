/* Itinerario in blu petrolio (fase 3): copertina, dati dal motore, percorso in linea d'aria dichiarato, funzioni invariate. */
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const R=f=>fs.readFileSync(path.join(ROOT,f),"utf8");
const css=R("css/style.css"),js=R("js/main.js"),html=R("index.html");

test("copertina: titolo, dati essenziali, «Inizia il viaggio» e mappa",()=>{
  for(const id of ["tripHero","resCoverMedia","resMosaic","resultTitle","tripFacts","startTrip","heroMap"])assert.match(html,new RegExp('id="'+id+'"'));
  /* le azioni esistenti restano, con gli stessi id */
  for(const id of ["saveBtn","shareBtn","resMapBtn","printBtn","editBtn","dayTabs","days","mapCol","curBar"])assert.match(html,new RegExp('id="'+id+'"'));
  assert.match(js,/function startTrip\(\)\{[\s\S]*setCurrent\(di,i\);\s*navigate\("live"\);/);
});
test("dati del viaggio solo dal motore: niente costi o tempi inventati",()=>{
  const r=js.slice(js.indexOf("function renderResults("),js.indexOf("function routeSketch("));
  assert.match(r,/fact\("walk",t\("res\.fact\.km",\{km:num1\(walk\)\}\)\)/);
  assert.match(r,/s\.fee==="free"/);
  assert.doesNotMatch(r,/€|euro/i);
});
test("percorso: in linea d'aria e dichiarato come tale, nella giornata e sulla mappa",async()=>{
  const it=(await import("../js/i18n/it.js")).default,en=(await import("../js/i18n/en.js")).default;
  assert.match(it["map.cap"],/in linea d'aria/);assert.match(en["map.cap"],/as the crow flies/);
  assert.match(it["res.routeNote"],/in linea d'aria/);assert.match(it["res.fact.km"]({km:"4,9"}),/in linea d'aria/);
  assert.match(js,/L\.polyline\(day\.stops\.map\(p=>\[p\.lat,p\.lng\]\),\{className:"vm-route"/);
  for(const k of ["res.start","res.resumeTrip","res.map","res.factsAria","res.fact.km","res.fact.free","res.routeTitle","res.routeOpen","res.routeNote","res.nextDayKicker","res.endKicker","res.endTitle","res.printShort"])assert.ok(it[k]&&en[k],k);
});
test("movimento ridotto e stampa",()=>{
  const rm=css.split("@media (prefers-reduced-motion:reduce)").slice(1).map(x=>x.slice(0,x.indexOf("\n}"))).join("\n");
  for(const s of [".th-media img.in",".results .day.enter",".vm.vm-drop .vm-n",".rv{opacity:1"])assert.ok(rm.includes(s),s);
  const f=js.slice(js.indexOf("function initTripMotion("),js.indexOf("function startTrip("));
  assert.match(f,/if\(reduceMotion\(\)\)return;/);
  const pr=css.split("@media print").slice(1).join("\n");
  assert.match(pr,/\.rv\{opacity:1!important/);
  assert.match(pr,/\.th-cta,\.trip-tools/);
});
