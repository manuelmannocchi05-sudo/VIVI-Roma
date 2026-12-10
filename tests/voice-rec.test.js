/* VIVI Voice, audio registrato (pilota): lettore a tempo reale, elenco dei file, download del viaggio */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createRecPlayer,fmtTime} from "../js/voice-rec.js";
import {buildTrack} from "../js/voice.js";
import {buildList} from "../js/offline.js";
import {item} from "../tools/audio-rec/items.mjs";

/* <audio> finto: tempo che avanza a comando, eventi come nel browser */
class FakeAudio extends EventTarget{
  constructor(){super();this.paused=true;this.currentTime=0;this.duration=NaN;this.readyState=0;this.playbackRate=1;this.defaultPlaybackRate=1;this.preload="";this._src="";this.loads=0;}
  set src(v){this._src=v;this.setAttribute("src",v);}
  get src(){return this._src;}
  setAttribute(k,v){this["_a_"+k]=v;}getAttribute(k){return this["_a_"+k]??null;}removeAttribute(k){delete this["_a_"+k];this._src="";}
  load(){this.loads++;}
  play(){this.readyState=4;this.duration=this._dur||60;this.dispatchEvent(new Event("loadedmetadata"));this.paused=false;this.dispatchEvent(new Event("playing"));return Promise.resolve();}
  pause(){this.paused=true;this.dispatchEvent(new Event("pause"));}
  tick(t){this.currentTime=t;this.dispatchEvent(new Event("timeupdate"));}
  end(){this.paused=true;this.dispatchEvent(new Event("ended"));}
}
const track=buildTrack([["intro","Prima frase qui. Seconda frase qui."],["history","Terza frase qui. Quarta frase qui."]]);
const times=[0.25,3,6.5,9];
function mk(){let last=null;const p=createRecPlayer({Audio:FakeAudio,onChange:s=>{last=s;}});p.load(track,{src:"audio/it/x-full.aaaaaaaa.mp3",times,duration:12});return {p,get s(){return last;}};}

test("nessun download finché non si preme play", ()=>{
  const {p}=mk();
  assert.equal(p.audio.preload,"none");
  p.play();assert.equal(p.audio.preload,"auto");assert.equal(p.state().playing,true);
});
test("frase corrente dal tempo reale, barra in secondi", ()=>{
  const {p}=mk();p.play();
  p.audio.tick(4);assert.equal(p.state().idx,1);assert.equal(p.state().chapter,0);
  p.audio.tick(7);assert.equal(p.state().idx,2);assert.equal(p.state().chapter,1);
  assert.equal(p.state().duration,60);
});
test("avanti e indietro di 15 secondi, salto a una frase, ricerca al secondo", ()=>{
  const {p}=mk();p.play();p.audio.tick(20);
  p.skip(-15);assert.equal(p.audio.currentTime,5);
  p.skip(-15);assert.equal(p.audio.currentTime,0);
  p.seek(3);assert.equal(p.audio.currentTime,9);assert.equal(p.state().idx,3);
  p.seekTime(7.2);assert.equal(p.state().idx,2);
});
test("capitoli: indietro torna all'inizio del capitolo, poi al precedente", ()=>{
  const {p}=mk();p.play();p.audio.tick(10);
  p.chapter(-1);assert.equal(p.audio.currentTime,6.5);
  p.chapter(-1);assert.equal(p.audio.currentTime,0.25);
  p.chapter(1);assert.equal(p.audio.currentTime,6.5);
});
test("velocità applicata all'audio", ()=>{
  const {p}=mk();p.setRate(1.5);assert.equal(p.audio.playbackRate,1.5);assert.equal(p.state().rate,1.5);
});
test("punto di ascolto: riparte dal tempo salvato", ()=>{
  const p=createRecPlayer({Audio:FakeAudio});
  p.load(track,{src:"a.mp3",times,duration:12,at:2,time:7.9});
  assert.equal(p.state().time,7.9);assert.equal(p.state().idx,2);
  p.play();assert.equal(p.audio.currentTime,7.9);
});
test("fine e riascolto; file non raggiungibile segnalato", ()=>{
  const {p}=mk();p.play();p.audio.end();
  assert.equal(p.state().ended,true);assert.equal(p.state().playing,false);
  p.play();assert.equal(p.audio.currentTime,0);
  p.audio.dispatchEvent(new Event("error"));assert.equal(p.state().status,"error:net");   /* dati già caricati: nessuna riserva */
});
test("server senza richieste parziali: riserva blob, poi errore se anche quella fallisce", async ()=>{
  const p=createRecPlayer({Audio:FakeAudio});p.load(track,{src:"http://127.0.0.1:9/x.mp3",times,duration:12});
  p.audio.readyState=0;p.audio.dispatchEvent(new Event("error"));
  assert.equal(p.state().status,"buffering");
  await new Promise(r=>setTimeout(r,300));
  assert.equal(p.state().status,"error:net");
});
test("chiusura: il file viene lasciato (nessun download in corso)", ()=>{
  const {p}=mk();p.play();p.unload();assert.equal(p.audio.getAttribute("src"),null);assert.equal(p.audio.paused,true);
});
test("formato del tempo", ()=>{assert.equal(fmtTime(0),"0:00");assert.equal(fmtTime(65.9),"1:05");assert.equal(fmtTime(-3),"0:00");});

/* Elenco dell'audio registrato: ogni file esiste, corrisponde al testo attuale e ha i tempi di tutte le frasi */
test("audio registrato coerente con i testi attuali", async ()=>{
  const {REC}=await import("../js/data/audio-rec.js");
  let n=0;
  for(const [id,L] of Object.entries(REC.p))for(const [lang,M] of Object.entries(L))for(const [mode,r] of Object.entries(M)){
    const it=item(id,lang,mode);
    assert.ok(r.f.includes("."+it.hash+".mp3"),`${id} ${lang} ${mode}: audio non aggiornato al testo (python3 tools/audio-rec/run.py)`);
    assert.equal(fs.statSync(r.f).size,r.b,r.f);
    const j=JSON.parse(fs.readFileSync(r.f.replace(/\.mp3$/,".json"),"utf8"));
    assert.equal(fs.statSync(r.f.replace(/\.mp3$/,".json")).size,r.jb);
    assert.equal(j.t.length,it.n,`${id} ${lang} ${mode}: tempi delle frasi`);
    assert.ok(j.t.every((x,i)=>i===0||x>j.t[i-1]),"tempi crescenti");
    assert.ok(r.d>j.t[j.t.length-1]&&j.d===r.d,"durata");
    n++;
  }
  assert.ok(n>0);
  assert.deepEqual(Object.keys(REC.voices).sort(),["en","it"]);
});
test("interruzioni: pausa non chiesta (chiamata, altra app) distinta dalla pausa dell'utente", ()=>{
  const {p}=mk();p.play();p.audio.pause();assert.equal(p.state().status,"interrupted");
  p.play();p.pause();assert.equal(p.state().status,"paused");
});
test("Scarica viaggio: audio registrato solo per le tappe del viaggio e nella lingua scelta", ()=>{
  const man={core:[],audio:[],photos:{},tiles:{},rec:{it:{colosseo:[["./audio/it/colosseo-quick.11111111.mp3",100]],pantheon:[["./audio/it/pantheon-quick.22222222.mp3",50]]},en:{colosseo:[["./audio/en/colosseo-quick.33333333.mp3",90]]}}};
  const stops=[{id:"colosseo"},{id:"trevi"},{id:"colosseo"}];
  const it=buildList(man,stops,{},{langs:["it"]}).trip.filter(x=>x.kind==="rec");
  assert.deepEqual(it.map(x=>x.url),["./audio/it/colosseo-quick.11111111.mp3"]);
  const en=buildList(man,stops,{},{langs:["en"]}).trip.filter(x=>x.kind==="rec");
  assert.deepEqual(en.map(x=>x.url),["./audio/en/colosseo-quick.33333333.mp3"]);
  assert.equal(buildList({...man,rec:undefined},stops,{}).trip.length,0);
});
test("nessun audio registrato tra i file salvati all'avvio", ()=>{
  const sw=fs.readFileSync("sw.js","utf8");
  assert.ok(!/audio\/(it|en)\//.test(sw.match(/const PRECACHE=[\s\S]*?;/)[0]));
  assert.ok(!/audio-rec\.js/.test(sw.match(/const PRECACHE=[\s\S]*?;/)[0]));
});
test("voci ufficiali e formato: Sara (IT), Emma (EN), MP3 mono 64 kbps", async ()=>{
  const cfg=JSON.parse(fs.readFileSync("tools/audio-rec/config.json","utf8"));
  assert.deepEqual(cfg.voices,{it:"if_sara",en:"bf_emma"});assert.equal(cfg.kbps,64);
  const {REC}=await import("../js/data/audio-rec.js");
  assert.equal(REC.voices.it.id,"if_sara");assert.equal(REC.voices.en.id,"bf_emma");assert.equal(REC.kbps,64);
});
