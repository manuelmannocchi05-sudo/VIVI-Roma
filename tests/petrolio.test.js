/* Blu petrolio (fase 1): sistema grafico, Home immersiva e navigazione generale. */
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const R=f=>fs.readFileSync(path.join(ROOT,f),"utf8");
const html=R("index.html"),css=R("css/style.css"),js=R("js/main.js");

test("palette: petrolio, petrolio scuro, avorio e testi; i vecchi nomi puntano ai nuovi colori",()=>{
  for(const t of ["--petrol:#005064","--petrol-d:#003440","--bg:#F8F5F0","--ink:#171717","--red:var(--petrol)"])assert.ok(css.includes(t),t);
  assert.doesNotMatch(css,/#C8102E|rgba\(200,16,46/i);
  assert.match(html,/<meta name="theme-color" content="#003440">/);
  assert.match(html,/fill='%23005064'/);
});
test("navigazione: menu ☰ su smartphone e tablet, nessuna barra inferiore, barra laterale su computer",()=>{
  assert.match(css,/:root\{--tab-h:0px;/);
  assert.match(html,/<div class="nav-scrim" id="navScrim" hidden><\/div>/);
  assert.match(html,/id="navClose"/);
  /* ogni schermata principale ha il pulsante menu collegato alla navigazione */
  const menus=html.match(/class="ab-btn menu-btn" type="button" data-menu aria-controls="appNav" aria-expanded="false"/g)||[];
  assert.equal(menus.length,6);   /* Home, Esplora, I miei viaggi, Mappa, Impostazioni, Itinerario */
  assert.equal((html.match(/class="ab-btn pb-back" type="button" data-back/g)||[]).length,4);
  for(const f of ["function openMenu(","function closeMenu(","function initMenu(","e.key===\"Escape\"","e.key!==\"Tab\""])assert.ok(js.includes(f),f);
  assert.match(js,/function render\(route,st,\{initial=false\}=\{\}\)\{\n  closeMenu\(\);/);
});
test("Home: accessi rapidi reali (luoghi, viaggi salvati, esempio) e fascia con i punti di forza",()=>{
  const tiles=html.slice(html.indexOf('class="hero-tiles"'),html.indexOf("</div>",html.indexOf('class="hero-tiles"')));
  assert.match(tiles,/id="heroExplore"/);assert.match(js,/\$\("#heroExplore"\)\.addEventListener\("click",\(\)=>navigate\("luoghi"\)\)/);
  assert.match(tiles,/href="#viaggi" data-route="viaggi"/);
  assert.match(tiles,/id="heroSample"/);
  assert.match(js,/\$\("#heroSample"\)\.addEventListener\("click",openSample\)/);
  assert.match(js,/\$\("#heroExplore"\)\.addEventListener\("click"/);
  /* la fascia elenca funzioni: non sono pulsanti */
  const band=html.slice(html.indexOf('class="home-band'),html.indexOf("</section>",html.indexOf('class="home-band')));
  assert.doesNotMatch(band,/<button|<a /);
  assert.ok(fs.existsSync(path.join(ROOT,"img/places/aranci-1280.webp")));
});
test("movimento: parallasse e disegni solo senza preferenza di movimento ridotto",()=>{
  const f=js.slice(js.indexOf("function initHomeMotion("),js.indexOf("let metricsActive"));
  assert.match(f,/if\(reduceMotion\(\)\)return;/);
  assert.match(f,/prefers-reduced-motion: reduce/);
  const rm=css.split("@media (prefers-reduced-motion:reduce)").slice(1).map(x=>x.slice(0,x.indexOf("\n}"))).join("\n");
  for(const s of [".hero-media img",".hero .swash path",".hb-photo"])assert.ok(rm.includes(s),s);
});
test("testi nuovi in italiano e in inglese",async()=>{
  const it=(await import("../js/i18n/it.js")).default,en=(await import("../js/i18n/en.js")).default;
  for(const k of ["nav.menu","nav.close","home.tiles.aria","home.tile.explore","home.tile.trips","home.tile.inspire","home.tile.inspireAria","home.band.tag","home.feat.custom","home.feat.map","home.feat.saved","home.feat.offline"])assert.ok(it[k]&&en[k],k);
});
test("icone dell'app in blu petrolio",()=>{
  const png=fs.readFileSync(path.join(ROOT,"img/icons/icon-192.png"));
  assert.ok(png.length>500);
  assert.match(R("icon.svg"),/fill="#005064"/);
});
