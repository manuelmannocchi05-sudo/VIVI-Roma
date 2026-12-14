/* Fase 6: stato offline reale nei viaggi salvati, pannello «pronto per il viaggio», mappa del riepilogo senza rete. */
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const R=f=>fs.readFileSync(path.join(ROOT,f),"utf8");
const js=R("js/main.js"),off=R("js/offline.js"),offui=R("js/offline-ui.js"),it=R("js/i18n/it.js"),en=R("js/i18n/en.js");

test("viaggi salvati: «Offline» solo per i viaggi scaricati e verificati, con la cache ancora presente",()=>{
  assert.match(js,/reg=JSON\.parse\(localStorage\.getItem\("vivi-roma:offline:v1"\)\|\|"\{\}"\)/);
  assert.match(js,/const ready=!!\(rec&&rec\.ok&&await has\(id\)\);/);
  assert.match(js,/caches\.has\("vivi-roma-offline-trip-"\+id\)/);
  assert.match(off,/export const STORE_KEY="vivi-roma:offline:v1";/);
  assert.match(off,/export const TRIP_PREFIX="vivi-roma-offline-trip-";/);
  for(const k of ["trips.now","trips.offReady","trips.offPartial","trips.offNone","trips.daysAria"]){assert.ok(it.includes('"'+k+'"'),k);assert.ok(en.includes('"'+k+'"'),k);}
});
test("mappa del riepilogo senza rete: solo l'area scaricata (stesso margine del download), tasselli dopo l'inquadratura",()=>{
  assert.match(off,/const TILE_PAD=0\.015;/);
  assert.match(js,/const st=state\.plan\.days\.flatMap\(d=>d\.stops\),P=0\.015,/);
  assert.match(js,/if\(navigator\.onLine\|\|!state\.savedId\|\|!state\.plan\)return null;/);
  assert.match(js,/window\.addEventListener\("online",\(\)=>\{if\(TM\.map&&TM\.area\)tripTiles\(null\);\}\);/);
  /* i tasselli si chiedono dopo fitTripMap, non per la vista iniziale */
  assert.match(js,/fitTripMap\(\);\n  \/\* tasselli dopo l'inquadratura/);
});
test("pannello offline: cosa c'è sul dispositivo e audioguide già ascoltate, senza download automatici dell'audio",()=>{
  assert.match(offui,/async function audioStatus\(plan\)\{/);
  assert.match(offui,/caches\.has\("vivi-roma-audio-v1"\)/);
  assert.doesNotMatch(offui,/\/audio\/[a-z]+\/.*fetch\(/);
  for(const k of ["off.itStops","off.itPhotos","off.itMap","off.audio","off.itNet"]){assert.ok(it.includes('"'+k+'"'),k);assert.ok(en.includes('"'+k+'"'),k);}
});
