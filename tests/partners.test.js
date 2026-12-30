/* Guadagno: link affiliati spenti finché manca l'identificativo, dichiarati quando accesi; scheda «Da prenotare». */
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PARTNER,PARTNER_PLACES,partnerUrl,cleanId} from "../js/partners.js";
import {PLACES} from "../js/data/places.js";
const read=f=>readFileSync(new URL("../"+f,import.meta.url),"utf8");
test("senza identificativo nessun link; con identificativo link corretto nella lingua giusta",()=>{
  assert.equal(partnerUrl("colosseo","it",{id:""}),null);assert.equal(partnerUrl("navona","it",{id:"ABC123"}),null);
  const u=new URL(partnerUrl("colosseo","en",{id:"ABC123"}));
  assert.equal(u.hostname,"www.getyourguide.com");assert.equal(u.searchParams.get("partner_id"),"ABC123");assert.match(u.searchParams.get("q"),/Colosseum/);
  assert.equal(cleanId("<b>"),"");
  for(const id of PARTNER_PLACES)assert.ok(PLACES.some(p=>p.id===id),id);
});
test("l'affiliazione si accende solo con testi legali coerenti",()=>{
  if(!cleanId(PARTNER.id))return;
  assert.match(read("privacy.html"),/GetYourGuide/);assert.match(read("termini.html"),/affiliat/i);
  assert.doesNotMatch(read("privacy.html"),/non mostra pubblicità/);
});
test("sito ufficiale prima del partner; link dichiarato come sponsorizzato; il motore non conosce le commissioni",()=>{
  const js=read("js/main.js"),f=js.slice(js.indexOf("function renderBookings"),js.indexOf("/* ---------- Orari indicativi"));
  assert.ok(f.indexOf('t("book.site")')<f.indexOf("partnerLink(p)"));
  assert.match(js,/rel:"sponsored noopener"/);assert.match(js,/t\("book\.aff"\)/);
  assert.doesNotMatch(read("js/planner.js"),/partner/i);
});
