/* Pre-lancio: sicurezza (intestazioni, CSP), PWA, caricamento dell'inglese. */
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {inlineScriptHashes,cspValue,stampHeaders,HTML_PAGES} from "../tools/stamp.mjs";
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const R=f=>fs.readFileSync(path.join(ROOT,f),"utf8");

test("_headers: intestazioni di sicurezza presenti",()=>{
  const h=R("_headers");
  for(const k of ["X-Content-Type-Options: nosniff","Referrer-Policy: strict-origin-when-cross-origin","Strict-Transport-Security: max-age=","X-Frame-Options: DENY","Cross-Origin-Opener-Policy: same-origin","Permissions-Policy: geolocation=(self)","Content-Security-Policy: default-src 'self'"])assert.ok(h.includes(k),k);
  assert.match(h,/frame-ancestors 'none'/);assert.match(h,/object-src 'none'/);
  assert.doesNotMatch(h,/'unsafe-eval'/);
  assert.doesNotMatch(h.match(/script-src[^;]*/)[0],/'unsafe-inline'/);
});
test("CSP aggiornata: ogni script in linea delle pagine ha la sua impronta",()=>{
  const htmls=HTML_PAGES.map(R),h=R("_headers");
  const hashes=inlineScriptHashes(htmls);
  assert.ok(hashes.length>=3);
  for(const x of hashes)assert.ok(h.includes(x),"manca "+x+": eseguire node tools/stamp.mjs");
  assert.equal(stampHeaders(h,htmls),h);
});
test("nessun gestore di eventi in linea nelle pagine (la CSP li bloccherebbe)",()=>{
  for(const f of HTML_PAGES)assert.doesNotMatch(R(f),/\son[a-z]+="/i,f);
});
test("manifest: installabile, senza blocco dell'orientamento",()=>{
  const m=JSON.parse(R("manifest.webmanifest"));
  assert.equal(m.display,"standalone");assert.ok(m.start_url&&m.scope&&m.id);
  assert.ok(m.icons.some(i=>i.sizes==="192x192")&&m.icons.some(i=>i.sizes==="512x512")&&m.icons.some(i=>i.purpose==="maskable"));
  for(const i of m.icons)assert.ok(fs.existsSync(path.join(ROOT,i.src)),i.src);
  assert.equal(m.orientation,undefined);
});
test("inglese: scaricato in parallelo solo per chi usa l'inglese, e salvato per l'uso offline",()=>{
  const html=R("index.html"),sw=R("sw.js");
  const m=html.match(/<!-- enpreload:start -->\s*<script>if\(document\.documentElement\.lang==="en"\)(\[[^\]]+\])/);
  assert.ok(m);
  for(const u of JSON.parse(m[1])){assert.ok(html.includes('"'+u.split("?")[0]+'":"'+u+'"'),"versione allineata alla import map: "+u);assert.ok(sw.includes(u),"nel service worker: "+u);}
});
test("tutte le pagine hanno l'icona (niente /favicon.ico mancante)",()=>{
  for(const f of HTML_PAGES)assert.match(R(f),/<link rel="icon"/,f);
});
