/* VIVI Roma 2.0 — VIVI Voice (fase 3): motore di lettura e completezza delle audioguide. */
import {test} from "node:test";
import assert from "node:assert/strict";
import {sentences,buildTrack,chapterOf,voicesFor,loadVoices,createPlayer,words,estimateMin,RATES,speechText,quality,PAUSE_SENTENCE,PAUSE_CHAPTER,NARRATIVE_RATE} from "../js/voice.js";
import {PLACES} from "../js/planner.js";
import {GUIDES as IT} from "../js/data/audio-it.js";
import {GUIDES as EN} from "../js/data/audio-en.js";
import {META} from "../js/data/audio-meta.js";
import VIT from "../js/i18n/it.js";
import VEN from "../js/i18n/en.js";
import {IT as VUIT,EN as VUEN} from "../js/i18n/voice.js";
import {IT as CIT,EN as CEN} from "../js/i18n/companion.js";
import fs from "node:fs";

const KEYS=["intro","history","details","look","tips","end"];
const W=ms=>new Promise(r=>setTimeout(r,ms));

test("frasi: divide dopo il punto senza spezzare abbreviazioni e numeri",()=>{
  assert.deepEqual(sentences("Fu costruito nel 312 a.C. da Appio Claudio. Poi fu prolungata."),["Fu costruito nel 312 a.C. da Appio Claudio.","Poi fu prolungata."]);
  assert.deepEqual(sentences("Ciao! Come stai? «Bene», disse."),["Ciao!","Come stai?","«Bene», disse."]);
  assert.deepEqual(sentences("  "),[]);
  assert.equal(sentences("Una sola frase senza punto").length,1);
});

test("traccia: capitoli, frasi e capitolo di appartenenza",()=>{
  const t=buildTrack([["intro","Uno. Due."],["end","Tre."]]);
  assert.equal(t.flat.length,3);
  assert.equal(t.chapters[0].start,0);assert.equal(t.chapters[0].end,2);
  assert.equal(t.chapters[1].start,2);
  assert.equal(chapterOf(t,2),1);assert.equal(chapterOf(t,99),1);assert.equal(chapterOf(t,-3),0);
  assert.equal(t.words,3);
  assert.equal(words("a b  c"),3);
  assert.ok(Math.abs(estimateMin(300,1)-2)<1e-9);
  assert.ok(estimateMin(300,1,20,5)>2,"le pause allungano la stima");
  assert.ok(estimateMin(300,1.5)<estimateMin(300,1));
});

test("voci: solo la lingua chiesta, prima quelle del dispositivo",()=>{
  const list=[{name:"Google italiano",lang:"it-IT",localService:false,voiceURI:"g-it"},{name:"Alice",lang:"it-IT",localService:true,voiceURI:"alice"},
    {name:"Daniel",lang:"en-GB",localService:true,voiceURI:"daniel"},{name:"Thomas",lang:"fr-FR",localService:true,voiceURI:"thomas"},{name:"Luca",lang:"it_IT",localService:true,voiceURI:"luca"}];
  const it=voicesFor(list,"it");
  assert.deepEqual(it.map(v=>v.id),["luca","alice","g-it"]);   /* a parità di qualità, prima la voce maschile */
  assert.equal(it[2].local,false);
  assert.deepEqual(voicesFor(list,"en").map(v=>v.id),["daniel"]);
  assert.deepEqual(voicesFor(null,"it"),[]);
});

test("voci: caricamento con attesa e senza sintesi",async()=>{
  assert.deepEqual(await loadVoices(null),[]);
  let cb=null;const s={getVoices:()=>cb?[{name:"x"}]:[],addEventListener:(e,f)=>{cb=f;}};
  const p=loadVoices(s,500);cb();assert.equal((await p).length,1);
  const empty={getVoices:()=>[],addEventListener(){}};
  assert.deepEqual(await loadVoices(empty,30),[]);
});

/* Sintesi finta: legge «istantaneamente» ogni frase dopo pochi millisecondi */
function fakeSynth({auto=true}={}){
  const s={spoken:[],speaking:false,pending:false,cancels:0,cur:null,
    speak(u){s.spoken.push(u.text);s.cur=u;s.speaking=true;setTimeout(()=>{if(s.cur!==u)return;u.onstart&&u.onstart();if(auto)setTimeout(()=>{if(s.cur!==u)return;s.speaking=false;s.cur=null;u.onend&&u.onend();},5);},2);},
    cancel(){s.cancels++;const u=s.cur;s.cur=null;s.speaking=false;if(u&&u.onerror)u.onerror({error:"canceled"});},
    getVoices:()=>[]};
  return s;
}
function Utt(text){this.text=text;}

test("lettore: niente parte da solo, poi legge fino in fondo",async()=>{
  const synth=fakeSynth();const states=[];
  const p=createPlayer({synth,Utterance:Utt,onChange:s=>states.push(s),tick:1000});
  p.load(buildTrack([["intro","Uno. Due."],["end","Tre."]]),{lang:"it-IT"});
  await W(30);
  assert.equal(synth.spoken.length,0,"nessuna lettura senza un comando");
  const t0=Date.now();
  p.play();await W(2*PAUSE_SENTENCE+PAUSE_CHAPTER+700);
  assert.deepEqual(synth.spoken,["Uno.","Due.","Tre."]);
  assert.ok(Date.now()-t0>=PAUSE_SENTENCE+PAUSE_CHAPTER,"pause tra frasi e tra capitoli");
  const last=p.state();assert.equal(last.ended,true);assert.equal(last.playing,false);assert.equal(last.status,"done");
  p.play();await W(150);assert.equal(synth.spoken[3],"Uno.","dopo la fine ricomincia dall'inizio");
  p.stop();
});

test("lettore: pausa, ripresa dalla stessa frase, capitoli e velocità",async t0=>{
  const synth=fakeSynth({auto:false});
  const p=createPlayer({synth,Utterance:Utt,tick:1000});
  t0.after(()=>p.stop());
  const t=buildTrack([["intro","A1. A2. A3."],["history","B1. B2."],["end","C1."]]);
  p.load(t,{at:1});
  assert.equal(p.state().idx,1);
  p.play();await W(100);
  assert.equal(synth.spoken.at(-1),"A2.");
  p.pause();assert.equal(p.state().status,"paused");assert.equal(p.state().playing,false);
  p.play();await W(100);assert.equal(synth.spoken.at(-1),"A2.","riprende dall'inizio della frase interrotta");
  p.chapter(1);await W(100);assert.equal(synth.spoken.at(-1),"B1.");assert.equal(p.state().chapter,1);
  p.seek(t.chapters[1].start+1);await W(100);assert.equal(synth.spoken.at(-1),"B2.");
  p.chapter(-1);await W(100);assert.equal(synth.spoken.at(-1),"B1.","indietro a metà capitolo: inizio del capitolo");
  p.chapter(-1);await W(100);assert.equal(synth.spoken.at(-1),"A1.","indietro all'inizio: capitolo precedente");
  p.setRate(1.5);await W(100);assert.equal(p.state().rate,1.5);assert.equal(synth.spoken.at(-1),"A1.");
  assert.ok(RATES.includes(1.5));
  p.stop();
});

test("lettore: interruzione dall'esterno (schermo bloccato) segnata come interrotta",async()=>{
  const synth=fakeSynth({auto:false});
  const p=createPlayer({synth,Utterance:Utt,tick:40});
  p.load(buildTrack([["intro","Uno. Due."]]));
  p.play();await W(100);
  synth.cur=null;synth.speaking=false;   /* il sistema ha fermato la sintesi senza avvisare */
  await W(200);
  assert.equal(p.state().status,"interrupted");assert.equal(p.state().playing,false);
  p.stop();
});

test("lettore: errore della sintesi segnalato, senza sintesi non succede nulla",async()=>{
  const synth={spoken:[],speaking:false,pending:false,speak(u){setTimeout(()=>u.onerror({error:"synthesis-failed"}),2);},cancel(){}};
  const p=createPlayer({synth,Utterance:Utt,tick:1000});
  p.load(buildTrack([["intro","Uno."]]));p.play();await W(100);
  assert.equal(p.state().status,"error:synthesis-failed");
  const q=createPlayer({synth:null,Utterance:null});
  q.load(buildTrack([["intro","Uno."]]));q.play();await W(80);
  assert.equal(q.state().total,1);
  q.stop();
});

test("audioguide: tutti i 77 luoghi, in italiano e in inglese, complete",()=>{
  assert.equal(PLACES.length,77);
  for(const p of PLACES){
    for(const [L,G] of [["it",IT],["en",EN]]){
      const g=G[p.id];
      assert.ok(g,p.id+"/"+L+" manca");
      assert.ok(g.hook&&g.hook.trim().endsWith("?"),p.id+"/"+L+": la proposta finisce con una domanda");
      const q=words(g.quick);assert.ok(q>=65&&q<=170,p.id+"/"+L+": ascolto rapido "+q+" parole");
      assert.deepEqual(g.full.map(c=>c[0]),KEYS,p.id+"/"+L+": capitoli");
      const f=words(g.full.map(c=>c[1]).join(" "));assert.ok(f>=290&&f<=780,p.id+"/"+L+": audioguida "+f+" parole");
      if(g.cur!==null){const c=words(g.cur);assert.ok(c>=45&&c<=190,p.id+"/"+L+": curiosità "+c+" parole");}
      for(const [,txt] of g.full)assert.ok(txt.trim().length>40,p.id+"/"+L+": capitolo vuoto");
    }
    assert.equal(IT[p.id].cur===null,EN[p.id].cur===null,p.id+": curiosità in entrambe le lingue o in nessuna");
    const m=META[p.id];
    assert.ok(m&&m.src.length>=1&&m.src.every(u=>/^https:\/\//.test(u)),p.id+": fonti");
    for(const L of ["it","en"]){
      assert.ok(m[L].min.full>=1.5&&m[L].min.full<=6,p.id+"/"+L+": durata stimata "+m[L].min.full);
      assert.ok(m[L].min.quick<=1.2,p.id+"/"+L+": ascolto rapido sotto il minuto circa");
    }
  }
});

test("audioguide: durata proporzionata all'importanza, nessun testo ripetuto",()=>{
  const full=id=>words(IT[id].full.map(c=>c[1]).join(" "));
  assert.ok(full("colosseo")>full("explora"),"i luoghi principali hanno guide più lunghe");
  assert.ok(full("foropalatino")>full("trionfale"));
  const seen=new Map();
  for(const L of [IT,EN])for(const [id,g] of Object.entries(L))for(const [k,txt] of g.full)for(const s of sentences(txt)){
    if(k==="tips"||words(s)<12)continue;   /* i consigli pratici possono ripetere formule simili */
    assert.ok(!seen.has(s)||seen.get(s)===id,"frase ripetuta in due guide: «"+s+"» ("+seen.get(s)+", "+id+")");
    seen.set(s,id);
  }
});

test("audioguide: niente indirizzi email, niente riferimenti a Studio Web",()=>{
  for(const f of ["js/data/audio-it.js","js/data/audio-en.js","js/data/audio-meta.js","js/voice-ui.js","js/i18n/voice.js"]){
    const s=fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
    assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(s.replace(/https?:\/\/\S+/g,"")),f+": indirizzo email");
    assert.ok(!/studio\s?web/i.test(s),f+": Studio Web");
  }
});

test("testi del lettore: stesse chiavi in italiano e in inglese, segnaposto coerenti",()=>{
  assert.deepEqual(Object.keys(VUIT).sort(),Object.keys(VUEN).sort());
  for(const k of Object.keys(VUIT)){
    const ph=s=>(String(s).match(/\{\w+\}/g)||[]).sort().join();
    assert.equal(ph(VUIT[k]),ph(VUEN[k]),"segnaposto di "+k);
  }
  for(const k of ["voice.listen","voice.listenAria","voice.mode.quick","voice.mode.full","voice.mode.cur","voice.libCta","voice.sheetTitle"]){
    assert.ok(VIT[k]&&VEN[k],k+" nei dizionari di base");
  }
  for(const k of ["live.listen","live.arrive","live.arriveListen","live.arriveLater"])assert.ok(CIT[k]&&CEN[k],k);
});

test("caricamento: i moduli delle audioguide non sono nella pagina iniziale",()=>{
  const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
  assert.ok(!/modulepreload[^>]+(voice|audio-)/.test(html),"nessun precaricamento dei moduli audio");
  const main=fs.readFileSync(new URL("../js/main.js",import.meta.url),"utf8");
  assert.ok(!/^import[^;]+(voice|audio-)/m.test(main),"main.js li importa solo quando servono");
  assert.ok(/import\(["']\.\/voice-ui\.js["']\)/.test(main));
});

test("pronuncia: numeri romani, abbreviazioni e nomi stranieri diventano parole",()=>{
  assert.equal(speechText("Nel XII secolo papa Sisto IV, nel 312 a.C. e nel 70 d.C."),"Nel dodicesimo secolo papa Sisto quarto, nel 312 avanti Cristo e nel 70 dopo Cristo");
  assert.equal(speechText("tra il III e il II secolo avanti Cristo"),"tra il terzo e il secondo secolo avanti Cristo");
  assert.equal(speechText("Vittorio Emanuele II e il Rione I"),"Vittorio Emanuele secondo e il Rione primo");
  assert.equal(speechText("«Ama Dio» disse"),"Ama Dio disse");
  assert.match(speechText("il ritratto di Velázquez"),/Velàsquez/);
  assert.equal(speechText("Pope Julius II and Sixtus IV",'en'),"Pope Julius the Second and Sixtus the Fourth");
  assert.equal(speechText("I saw it",'en'),"I saw it","«I» inglese non è un numero");
  assert.equal(speechText("In AD 123 the emperor",'en'),"In AD 123 the emperor");
  /* nessuna sigla o numero romano non convertito nei testi letti delle audioguide */
  for(const [L,G] of [["it",IT],["en",EN]])for(const [id,g] of Object.entries(G)){
    const all=[g.quick,g.cur||"",...g.full.map(c=>c[1])].map(x=>speechText(x,L)).join(" ");
    assert.ok(!/\b(?:a\.C\.|d\.C\.)/.test(all),id+"/"+L+": sigla");
    assert.ok(!/\b(?:II|III|IV|VI|VII|VIII|IX|XI|XII|XIII|XIV|XV|XVI|XVII|XVIII|XIX|XX)\b/.test(all),id+"/"+L+": numero romano rimasto: "+(all.match(/.{0,30}\b(?:II|III|IV|VI|VII|VIII|IX|XI|XII|XIII|XIV|XV|XVI|XVII|XVIII|XIX|XX)\b.{0,20}/)||[""])[0]);
  }
});

test("voci: le più naturali prima, a parità di funzionamento offline",()=>{
  assert.equal(quality("Alice (Enhanced)"),2);assert.equal(quality("Microsoft Elsa Online (Natural)"),2);
  assert.equal(quality("eSpeak Italian"),0);assert.equal(quality("Google italiano"),1);
  const v=voicesFor([{name:"eSpeak it",lang:"it-IT",localService:true},{name:"Federica (Premium)",lang:"it-IT",localService:true},{name:"Microsoft Elsa Online (Natural)",lang:"it-IT",localService:false}],"it");
  assert.deepEqual(v.map(x=>x.name),["Federica (Premium)","eSpeak it","Microsoft Elsa Online (Natural)"]);
});

test("lettore: ritmo da racconto e velocità applicata alla voce",async()=>{
  const synth=fakeSynth({auto:false});const seen=[];
  function U2(t){this.text=t;seen.push(this);}
  const p=createPlayer({synth,Utterance:U2,tick:1000});
  p.load(buildTrack([["intro","Sisto IV."]]),{lang:"it-IT"});p.setRate(1.2);p.play();await W(120);
  assert.equal(seen.at(-1).text,"Sisto quarto.","la voce legge il testo per la pronuncia");
  assert.ok(Math.abs(seen.at(-1).rate-1.2*NARRATIVE_RATE)<1e-9);
  p.stop();
});

test("voci: a parità di qualità la voce maschile, ma la qualità viene prima",async()=>{
  const {male}=await import("../js/voice.js");
  assert.equal(male("Luca (Enhanced)"),1);assert.equal(male("Daniel"),1);assert.equal(male("Alice"),0);
  const list=[{name:"Alice (Premium)",lang:"it-IT",localService:true,voiceURI:"a"},{name:"Luca",lang:"it-IT",localService:true,voiceURI:"l"},{name:"Luca (Enhanced)",lang:"it-IT",localService:true,voiceURI:"le"}];
  assert.deepEqual(voicesFor(list,"it").map(v=>v.id),["le","a","l"]);
});
