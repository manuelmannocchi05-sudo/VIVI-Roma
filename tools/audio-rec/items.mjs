/* Frasi da registrare per una guida: stesso taglio in frasi del lettore (buildTrack), testo «da leggere» (speechText rec)
   e impronta (hash) del testo letto, che finisce nel nome del file audio. */
import {GUIDES as IT} from "../../js/data/audio-it.js";
import {GUIDES as EN} from "../../js/data/audio-en.js";
import {buildTrack,speechText} from "../../js/voice.js";
import {createHash} from "node:crypto";
export const MODES=["quick","full","cur"];
export function item(id,lang,mode){
  const g=(lang==="en"?EN:IT)[id];if(!g)throw new Error("manca "+id+" "+lang);
  const chapters=mode==="full"?g.full.map(([k,x])=>[k,x]):[[mode,mode==="quick"?g.quick:g.cur]];
  const tr=buildTrack(chapters);
  const flat=tr.flat.map(s=>({c:s.c,text:s.text,say:speechText(s.text,lang,{rec:true})}));
  const hash=createHash("sha1").update(JSON.stringify(flat.map(f=>[f.c,f.say]))).digest("hex").slice(0,8);
  return {id,lang,mode,hash,n:flat.length,flat};
}
