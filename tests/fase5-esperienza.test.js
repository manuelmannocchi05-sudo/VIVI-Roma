/* Fase 5 (esperienza di viaggio): programma della giornata, gerarchia delle tappe, orientamento nella scheda, posizione su Google Maps. */
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const R=f=>fs.readFileSync(path.join(ROOT,f),"utf8");
const css=R("css/style.css"),js=R("js/main.js"),it=R("js/i18n/it.js"),en=R("js/i18n/en.js");

test("giornata: programma con le tappe in ordine, durata del catalogo e distanza in linea d'aria del motore",()=>{
  assert.match(js,/function dayProgram\(day,di\)\{/);
  assert.match(js,/head,dayProgram\(day,di\),list,dayEnd\(di,total\)/);
  assert.match(js,/onclick:\(\)=>jumpToStop\(di,i\)/);
  assert.match(js,/if\(i>0&&p\.legKm!=null\)items\.push/);   /* solo distanze calcolate, nessun tempo di percorrenza */
  assert.match(js,/style:"--dc:"\+DAY_COLORS\[di%DAY_COLORS\.length\]/);
  for(const k of ["prog.title","prog.aria","prog.visit","prog.transit"]){assert.ok(it.includes('"'+k+'"'),k);assert.ok(en.includes('"'+k+'"'),k);}
});
test("tappe: i classici con la foto grande, le altre compatte",()=>{
  assert.match(js,/const minor=i>0&&!p\.must&&!p\.cats\.includes\("iconic"\);/);
  assert.match(css,/\.results \.stop\.st-minor \.photo,/);
});
test("scheda: barra di orientamento, ritorno alla giornata, posizione su Google Maps con le coordinate del catalogo",()=>{
  assert.match(js,/const stepper=ctx\?el\("div",\{class:"sh-step"\}/);
  assert.match(js,/function backToDay\(di,i\)\{/);
  assert.match(js,/const gmapsUrl=p=>"https:\/\/www\.google\.com\/maps\/search\/\?api=1&query="\+p\.lat\+","\+p\.lng/);
  assert.match(js,/class:"sh-links"\},\s*placeWhere\(p\),/);   /* Google Maps è il primo dei link utili */
  assert.match(css,/\.sh-step\{position:sticky;top:0;/);
  /* la linea della mappa resta dichiarata in linea d'aria */
  assert.match(it,/"map\.capShort":"Linea tratteggiata: in linea d'aria"/);
});
