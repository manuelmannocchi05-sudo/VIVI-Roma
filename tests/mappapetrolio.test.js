/* Mappa interattiva (fase 4): pannello, stati delle tappe, posizione con consenso, linea in linea d'aria. */
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const R=f=>fs.readFileSync(path.join(ROOT,f),"utf8");
const css=R("css/style.css"),js=R("js/main.js"),html=R("index.html");

test("struttura: pannello, maniglia, posizione, intero itinerario; niente più carosello",()=>{
  for(const id of ["mapSheet","msHandle","msCard","msList","mapLocate","mapFit","mapDays","mapList"])assert.match(html,new RegExp('id="'+id+'"'));
  assert.doesNotMatch(html,/id="mapCarousel"/);
  assert.doesNotMatch(js,/renderCarousel|initCarousel/);
});
test("stati delle tappe: visitata, corrente, selezionata; avanzamento conservato",()=>{
  for(const f of ["function setVisited(","function syncVisitState(","function saveProgress(","function readProgress(","const PROGRESS_KEY=\"vivi-roma:progress:\""])assert.ok(js.includes(f),f);
  for(const s of [".vm.is-visited .vm-n",".vm.is-current .vm-n",".vm.is-active .vm-n",".map-mode .vm.is-active .vm-lbl"])assert.ok(css.includes(s),s);
  /* «Cancella tutti i dati» rimuove anche l'avanzamento (chiavi vivi-roma:) */
  assert.match(js,/Object\.keys\(localStorage\)\.filter\(k=>k\.startsWith\("vivi-roma:"\)\)/);
});
test("posizione: solo dopo il consenso del browser, mai salvata né inviata",()=>{
  const f=js.slice(js.indexOf("function toggleLocate("),js.indexOf("function stopLocate("));
  assert.match(f,/navigator\.geolocation\.watchPosition\(/);
  assert.doesNotMatch(f,/fetch\(|localStorage|sessionStorage|track\(/);
});
test("percorso dichiarato in linea d'aria e testi in due lingue",async()=>{
  const it=(await import("../js/i18n/it.js")).default,en=(await import("../js/i18n/en.js")).default;
  assert.match(it["map.capShort"],/in linea d'aria/);assert.match(en["map.capShort"],/as the crow flies/);
  for(const k of ["map.all","map.locate","map.locDenied","map.locNone","map.locFar","map.sheetAria","map.expand","map.collapse","map.dayStops","map.stops","map.fullCard","map.prevShort","map.nextShort","visit.done","visit.count"])assert.ok(it[k]&&en[k],k);
});
test("movimento ridotto",()=>{
  const rm=css.split("@media (prefers-reduced-motion:reduce)").slice(1).map(x=>x.slice(0,x.indexOf("\n}"))).join("\n");
  for(const s of [".vm.is-current .vm-pin::before",".map-mode .msheet.ms-in",".ms-card.swap-r"])assert.ok(rm.includes(s),s);
});

test("pannello: stato accanto al numero della tappa, nome su due righe, sfumatura sulle giornate", () => {
  const js = fs.readFileSync(new URL("../js/main.js", import.meta.url), "utf8");
  const css = fs.readFileSync(new URL("../css/style.css", import.meta.url), "utf8");
  assert.match(js, /class:"ms-top"/);
  assert.match(css, /\.ms-title h3\{[^}]*-webkit-line-clamp:2/);
  assert.match(js, /function syncDaysFade/);
  assert.match(css, /\.map-days\.more-r\{/);
});

test("libreria della mappa: limite delle etichette alzato e documentato", () => {
  const lib = fs.readFileSync(new URL("../js/vendor/protomaps-leaflet/protomaps-leaflet.js", import.meta.url), "utf8");
  assert.ok(!lib.includes("this.labelRules,16,this.onTilesInvalidated"));
  assert.equal(lib.split("this.labelRules,64,this.onTilesInvalidated").length - 1, 2);
  assert.match(fs.readFileSync(new URL("../js/vendor/protomaps-leaflet/NOTICE.md", import.meta.url), "utf8"), /da 16 a 64/);
});
