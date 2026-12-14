/* Fase 4 (restyling premium): mappa del viaggio nel riepilogo, sezione Esplora con i 77 luoghi, nuova Home. */
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {PLACES} from "../js/planner.js";
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const R=f=>fs.readFileSync(path.join(ROOT,f),"utf8");
const html=R("index.html"),css=R("css/style.css"),js=R("js/main.js");

test("riepilogo: mappa vera (Leaflet) nel riepilogo, creata solo con un riquadro dalle misure reali",()=>{
  assert.match(html,/<section class="trip-map" id="tripMap"/);
  assert.match(html,/<div class="tm-canvas" id="tmapCanvas" role="region"/);
  /* la mappa nasce quando il riquadro ha misure (ResizeObserver) e si inquadra di nuovo a ogni cambio di misura */
  assert.match(js,/TM\.ro=new ResizeObserver\(/);
  assert.match(js,/if\(!TM\.map\)createTripMap\(\);else\{TM\.map\.invalidateSize\(\{pan:false\}\);fitTripMap\(\);\}/);
  assert.match(js,/TM\.map\.fitBounds\(TM\.pts,\{padding:\[40,40\],maxZoom:16,animate:false\}\)/);
  /* stessi tasselli della mappa grande (vettoriali ospitati con il sito, ripiego OSM) e aggiunti subito */
  assert.match(js,/TM\.tiles=vector\s*\?protomapsL\.leafletLayer\(/);
  assert.match(js,/TM\.tiles\.addTo\(TM\.map\);/);
  /* linea in linea d'aria dichiarata, numeri nell'ordine di visita, tocco su un numero → scheda */
  assert.match(js,/className:"tm-route"/);
  assert.match(js,/m\.on\("click",ev=>\{L\.DomEvent\.stopPropagation\(ev\);openStop\(di,i\);\}\);/);
  assert.match(js,/mountMap\(\)\{\n  return loadLeaflet\(\)\.then\(\(\)=>\{\n    if\(!state\.plan\)return;\n    initMap\(\);buildMapLayers\(\);updateMap\(\);\n    mountTripMap\(\);/);
  /* lo schema senza cartografia resta solo nella stampa */
  assert.match(css,/\.route-card\{display:none\}/);
  assert.match(css,/@media print\{\.trip-map\{display:none!important\}\.route-card\{display:grid!important\}\}/);
  /* su computer la mappa è già nella colonna accanto all'elenco */
  assert.match(css,/@media \(min-width:1024px\)\{\.trip-map\{display:none\}\}/);
});

test("Esplora: schermata propria con temi, ricerca e filtro; nessuno dei 77 luoghi escluso",()=>{
  assert.equal(PLACES.length,77);
  assert.match(html,/<section class="screen explore" id="luoghi" data-screen="luoghi"/);
  for(const id of ["exThemes","exSearch","exFree","exGrid","exCount","exEmpty"])assert.match(html,new RegExp('id="'+id+'"'),id);
  assert.match(js,/const SCREENS=\["scopri","luoghi",/);
  /* senza filtri l'elenco è il catalogo intero */
  assert.match(js,/return PLACES\.filter\(p=>\(ex\.theme==="all"\|\|p\.cats\.includes\(ex\.theme\)\)&&\(!ex\.free\|\|p\.fee==="free"\)&&/);
  /* ogni luogo apre la sua scheda: stessa scheda delle tappe, senza contesto dell'itinerario */
  assert.match(js,/function sheetContent\(di,i\)\{return placeSheet\(state\.plan\.days\[di\]\.stops\[i\],\{di,i\}\);\}/);
  assert.match(js,/function openPlace\(id,\{fromPop=false\}=\{\}\)\{/);
  assert.match(js,/else if\(st&&typeof st\.place==="string"\)openPlace\(st\.place,\{fromPop:true\}\);/);
  assert.match(html,/<a class="an-item an-explore" href="#luoghi" data-route="luoghi">/);
});

test("Home: esperienze VIVI Dynamic, VIVI Live e audioguide; luoghi da scoprire; audioguide da un solo pulsante",()=>{
  assert.match(html,/<section class="xp" aria-labelledby="xpTitle">/);
  for(const c of ["xp-dyn","xp-live","xp-voice"])assert.match(html,new RegExp('class="xp-card '+c+' reveal"'),c);
  assert.equal((html.match(/id="voiceLib"/g)||[]).length,1);
  assert.match(html,/<ul class="hp-rail" id="hpRail"/);
  assert.match(html,/<a class="hp-all" href="#luoghi" data-route="luoghi">/);
  for(const id of ["pantheon","coppede","malta","trastevere"])assert.ok(PLACES.some(p=>p.id===id),id);
});
