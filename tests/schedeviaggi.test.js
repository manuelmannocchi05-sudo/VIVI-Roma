/* Fasi 5 e 6: scheda del luogo come guida e raccolta dei viaggi. */
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createStore,cleanName,NAME_MAX,STORE_KEY} from "../js/trips.js";
import {PLACES} from "../js/data/places.js";
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const R=f=>fs.readFileSync(path.join(ROOT,f),"utf8");
const css=R("css/style.css"),js=R("js/main.js"),html=R("index.html"),it=R("js/i18n/it.js"),en=R("js/i18n/en.js");

test("scheda: foto con nome, azioni, dati essenziali, racconto, informazioni, approfondimenti, tappa successiva",()=>{
  for(const c of ["sh-hero","sh-actions","sh-facts","sh-story","sh-tips","sh-practical","sh-links","sh-foot"])assert.ok(js.includes(c),c);
  assert.match(js,/id:"sheetNext"/);
  assert.match(js,/function sheetVisitBtn/);
  assert.match(css,/\.sh-next\{/);
  assert.match(css,/=+\s*\n\s*22 · SCHEDA DEL LUOGO/);
});
test("scheda: niente dati inventati (si mostra solo ciò che è nel catalogo)",()=>{
  assert.match(js,/tile\("sun",t\("fact.when"\),placeText\(p\.when\)\)/);
  assert.match(js,/p\.booking\?tile/);
  assert.match(js,/\(p\.chicca\|\|p\.consiglio\)\?/);
  assert.match(js,/p\.wiki\?el\("li"/);
});
test("sito ufficiale: solo domini dei luoghi, presenti tra le fonti verificate",()=>{
  const m=js.match(/OFFICIAL_HOSTS=\[([^\]]+)\]/);assert.ok(m);
  const hosts=JSON.parse("["+m[1]+"]");
  const srcHosts=new Set(PLACES.flatMap(p=>[p.source,p.site].filter(Boolean)).map(u=>new URL(u).hostname.replace(/^www\./,"")));
  for(const p of PLACES)if(p.site)assert.ok(hosts.includes(new URL(p.site).hostname.replace(/^www\./,"")),p.id+": sito non tra i domini ufficiali");
  for(const h of hosts)assert.ok(srcHosts.has(h),h+" non è una fonte del catalogo");
  for(const h of ["turismoroma.it","cultura.gov.it","wikipedia.org"])assert.ok(!hosts.includes(h));
});
test("testi nuovi in italiano e in inglese",()=>{
  for(const k of ["sheet.story","sheet.why","sheet.more","sheet.site","sheet.siteAria","sheet.upNext","sheet.public","sheet.tickets","fact.time","fact.when","fact.entry","fact.booking","fact.book.required","fact.book.recommended","fact.book.no",
    "trips.resume","trips.rename","trips.renameAria","trips.started","trips.notStarted","trips.progressAria","dlg.rename.title","dlg.rename.hint","dlg.save","toast.renamed","trips.emptyKicker"]){
    assert.ok(it.includes('"'+k+'"'),"it: "+k);assert.ok(en.includes('"'+k+'"'),"en: "+k);
  }
});
test("raccolta: copertina, avanzamento, riprendi, condividi, rinomina, elimina; stato vuoto con foto",()=>{
  for(const c of ["tc-prog","tc-go","tc-share","tc-rename","tc-del","is-feature"])assert.match(js,new RegExp(c));
  assert.match(html,/id="renameDlg"/);assert.match(html,/id="renameInput"[^>]*maxlength="60"/);
  assert.match(html,/id="tripsEmptyMedia"/);
  assert.match(css,/@media \(prefers-reduced-motion:reduce\)\{\s*\.trip-card/);
});
test("titolo personalizzato: pulito, limitato, conservato e annullabile",()=>{
  assert.equal(cleanName("  Roma\n con   Anna "),"Roma con Anna");
  assert.equal(cleanName("x".repeat(200)).length,NAME_MAX);
  assert.equal(cleanName(42),"");
  const mem={},st={getItem:k=>mem[k]??null,setItem:(k,v)=>{mem[k]=v;}};
  const S=createStore(st);
  const trip={v:1,id:"tabc",savedAt:"2026-12-03T10:00:00Z",title:"x",answers:{company:"couple",familiarity:"first",duration:"one",interests:["history"],mood:["iconic"],pace:"balanced",walking:"medium",budget:"mid"},days:[["colosseo","fori"]]};
  assert.ok(S.save(trip).ok);
  assert.equal(S.rename("tabc","  Anniversario  ").trip.name,"Anniversario");
  assert.equal(S.get("tabc").name,"Anniversario");
  assert.ok(JSON.parse(mem[STORE_KEY]).trips[0].name==="Anniversario");
  S.rename("tabc","   ");assert.equal(S.get("tabc").name,undefined);
  assert.equal(S.rename("nessuno","a").error,"missing");
});
