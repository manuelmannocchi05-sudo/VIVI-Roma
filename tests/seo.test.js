/* SEO: pagine dei luoghi, robots.txt, sitemap.xml, metadati. Generazione in una cartella temporanea. */
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {buildSeo,readConfig} from "../tools/seo-pages.mjs";
import {PLACES} from "../js/data/places.js";
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const tmp=()=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),"seo-"));fs.copyFileSync(path.join(ROOT,"index.html"),path.join(d,"index.html"));return d;};
const R=(d,f)=>fs.readFileSync(path.join(d,f),"utf8");

test("configurazione nel repository: indirizzo pubblico deciso dal titolare, indicizzazione spenta fino al lancio",()=>{
  const c=readConfig();assert.equal(c.indexable,false);assert.equal(c.siteUrl,"https://vivi-roma.pages.dev");
});
test("dominio gratuito con indicizzazione spenta: canonical assoluti ma noindex e robots.txt che blocca",async()=>{
  const d=tmp();await buildSeo(d,{siteUrl:"https://vivi-roma.pages.dev",indexable:false});
  assert.equal(R(d,"robots.txt"),"User-agent: *\nDisallow: /\n");
  assert.match(R(d,"luoghi/colosseo/index.html"),/<meta name="robots" content="noindex">/);
  assert.match(R(d,"luoghi/colosseo/index.html"),/<link rel="canonical" href="https:\/\/vivi-roma\.pages\.dev\/luoghi\/colosseo\/">/);
});
test("prima del lancio: noindex ovunque, robots.txt blocca, nessuna sitemap",async()=>{
  const d=tmp();const n=await buildSeo(d,{siteUrl:"",indexable:false});
  assert.equal(n,PLACES.length*2+2);
  assert.equal(R(d,"robots.txt"),"User-agent: *\nDisallow: /\n");
  assert.ok(!fs.existsSync(path.join(d,"sitemap.xml")));
  assert.match(R(d,"index.html"),/<meta name="robots" content="noindex">/);
  for(const p of PLACES){
    for(const f of ["luoghi/"+p.id+"/index.html","en/places/"+p.id+"/index.html"]){
      const h=R(d,f);
      assert.match(h,/<meta name="robots" content="noindex">/,f);
      assert.doesNotMatch(h,/rel="canonical"/,f);
    }
  }
});
test("al lancio (con dominio): canonical, hreflang, sitemap con tutte le pagine, robots con sitemap",async()=>{
  const d=tmp(),site="https://www.esempio-vivi.it";await buildSeo(d,{siteUrl:site,indexable:true});
  assert.match(R(d,"robots.txt"),/Allow: \/\n\nSitemap: https:\/\/www\.esempio-vivi\.it\/sitemap\.xml/);
  const sm=R(d,"sitemap.xml");
  assert.equal((sm.match(/<url>/g)||[]).length,PLACES.length*2+6);
  const h=R(d,"luoghi/colosseo/index.html");
  assert.match(h,new RegExp('<link rel="canonical" href="'+site+'/luoghi/colosseo/">'));
  assert.match(h,new RegExp('hreflang="en" href="'+site+'/en/places/colosseo/"'));
  assert.doesNotMatch(h,/name="robots"/);
  const home=R(d,"index.html");
  assert.match(home,/rel="canonical" href="https:\/\/www\.esempio-vivi\.it\/"/);
  assert.match(home,/og:image" content="https:\/\/www\.esempio-vivi\.it\/img\/og\/vivi-roma-1200x630\.jpg"/);
  await assert.rejects(buildSeo(tmp(),{siteUrl:"http://non-sicuro.it",indexable:true}));
});
test("pagine dei luoghi: titolo, descrizione, dati strutturati validi, foto con crediti, nessuno script eseguibile",async()=>{
  const d=tmp();await buildSeo(d,{siteUrl:"",indexable:false});
  for(const p of PLACES)for(const [f,lang] of [["luoghi/"+p.id+"/index.html","it"],["en/places/"+p.id+"/index.html","en"]]){
    const h=R(d,f);
    assert.match(h,new RegExp('<html lang="'+lang+'">'));
    const title=h.match(/<title>([^<]+)<\/title>/)[1];assert.ok(title.length<=90,title);
    const desc=h.match(/<meta name="description" content="([^"]+)"/)[1];assert.ok(desc.length>=40&&desc.length<=160,f+": "+desc.length);
    const scripts=[...h.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
    assert.ok(scripts.every(s=>/type="application\/ld\+json"/.test(s[1])),f);
    const ld=JSON.parse(scripts[0][2]);assert.equal((Array.isArray(ld)?ld[0]:ld)["@type"],"TouristAttraction");
    assert.match(h,/<h1 lang="it">/);
    if(h.includes("<figcaption>"))assert.match(h,/Wikimedia Commons/);
    for(const m of h.matchAll(/(?:href|src)="(\/[^"#?]*)/g)){const u=m[1];if(u==="/")continue;
      const local=u.endsWith("/")?u+"index.html":u;const ok=fs.existsSync(path.join(d,local))||fs.existsSync(path.join(ROOT,local));
      if(!/^\/(privacy|termini)\.html$/.test(u))assert.ok(ok,f+": link interno mancante "+u);}
  }
});
test("la pubblicazione genera le pagine (cf-dist usa seo-pages)",()=>{
  assert.match(fs.readFileSync(path.join(ROOT,"tools/cf-dist.mjs"),"utf8"),/buildSeo\(OUT,cfg\)/);
});
