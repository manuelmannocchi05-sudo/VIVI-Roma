/* Quiz in blu petrolio (fase 2): stesse domande e risposte, ogni risposta con la sua foto, passaggio diretto all'itinerario. */
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const R=f=>fs.readFileSync(path.join(ROOT,f),"utf8");
const css=R("css/style.css"),js=R("js/main.js"),html=R("index.html");

test("domande, risposte, scelte multiple e condizioni invariate",async()=>{
  const {STEPS,QUIZ,activeSteps}=await import("../js/quiz-data.js");
  assert.deepEqual(STEPS.map(s=>s.id),["who","kids","know","time","interests","mood","pace","walking","budget"]);
  const vals=Object.fromEntries(QUIZ.map(q=>[q.key,q.opts.map(o=>o[0])]));
  assert.deepEqual(vals,{company:["solo","couple","friends","family"],kids:["yes","no"],familiarity:["first","often"],duration:["half","one","multi"],
    interests:["history","art","religious","hidden","romantic","nature","food","night"],mood:["iconic","local","peaceful","lively"],
    pace:["slow","balanced","full"],walking:["low","medium","high"],budget:["low","mid","high"]});
  assert.deepEqual(QUIZ.filter(q=>q.multi).map(q=>q.key),["interests","mood"]);
  assert.deepEqual(QUIZ.find(q=>q.key==="duration").followUp.opts.map(o=>o[0]),["2","3","4","5","6","7"]);
  /* «In famiglia» aggiunge la domanda sui bambini */
  assert.equal(activeSteps({company:"couple"}).length,8);
  assert.equal(activeSteps({company:"family"}).length,9);
});
test("sistema ibrido: foto solo per interessi e atmosfere, icone e indicatori per il resto",async()=>{
  const {QUIZ}=await import("../js/quiz-data.js"),{PHOTOS}=await import("../js/data/photos.js");
  for(const q of QUIZ)for(const o of q.opts){
    if(q.key==="interests"||q.key==="mood"){
      assert.ok(o[5]&&PHOTOS[o[5]],q.key+"/"+o[0]+": foto mancante");
      const ph=PHOTOS[o[5]];assert.ok(fs.existsSync(path.join(ROOT,ph.base+"-"+ph.w[0]+".webp")),o[5]);
    }else assert.equal(o[5],undefined,q.key+"/"+o[0]+": nessuna foto");
  }
  const kinds=js.slice(js.indexOf("const OPT_KIND="),js.indexOf("\n",js.indexOf("const OPT_KIND=")));
  assert.match(kinds,/company:"ico",kids:"ico",familiarity:"text",duration:"cal",days:"day",pace:"meter",walking:"walk",budget:"spend"/);
  /* icone professionali della stessa famiglia: nessuna emoji nei dati del quiz */
  assert.doesNotMatch(R("js/quiz-data.js"),/\p{Extended_Pictographic}/u);
  for(const k of ["solo","couple","friends","family","stroller","adults","classic"])assert.match(js,new RegExp("\\b"+k+":'<"),k);
});
test("avanzamento «2 di 8», Avanti e Indietro in basso, nessun riepilogo finale",async()=>{
  const it=(await import("../js/i18n/it.js")).default,en=(await import("../js/i18n/en.js")).default;
  assert.equal(it["quiz.frac"]({n:2,total:8}),"2 di 8");assert.equal(en["quiz.frac"]({n:2,total:8}),"2 of 8");
  assert.equal(it["quiz.next"],"Avanti");assert.equal(en["quiz.next"],"Next");
  assert.match(html,/id="qzFrac"/);assert.match(html,/id="qzName"/);
  const actions=html.slice(html.indexOf('class="quiz-actions"'),html.indexOf("</form>",html.indexOf('class="quiz-actions"')));
  for(const id of ["prevBtn","nextBtn","createBtn"])assert.match(actions,new RegExp('id="'+id+'"'));
  /* «Crea il mio itinerario» porta direttamente all'itinerario: la schermata di creazione aspetta al massimo la foto di copertina (1,2 s) */
  const gen=js.slice(js.indexOf("function generateItinerary("),js.indexOf("function showPlan("));
  assert.match(gen,/setTimeout\(r,1200\)/);
  assert.match(gen,/leaveQuizTo\("itinerario"/);
});
test("selezione: anello, spunta e foto; movimento ridotto senza animazioni",()=>{
  assert.match(css,/\.opt-photo\[aria-pressed="true"\]\{[^}]*box-shadow:0 0 0 3px var\(--bg\),0 0 0 5\.5px var\(--petrol\)/);
  assert.match(css,/@keyframes checkPop/);
  assert.match(js,/function syncReady\(\)/);
  const rm=css.split("@media (prefers-reduced-motion:reduce)").slice(1).map(x=>x.slice(0,x.indexOf("\n}"))).join("\n");
  for(const s of [".step.enter",".option.tap",".qz-side .qz-img.in","#nextBtn.wake"])assert.ok(rm.includes(s),s);
});
