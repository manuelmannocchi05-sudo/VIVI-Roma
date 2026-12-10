/* Frasi da registrare per una guida: stesso taglio in frasi del lettore (buildTrack), testo «da leggere» (speechText rec)
   e impronta (hash) del testo letto, che finisce nel nome del file audio. */
import {GUIDES as IT} from "../../js/data/audio-it.js";
import {GUIDES as EN} from "../../js/data/audio-en.js";
export const PLACE_IDS=Object.keys(IT);
import {buildTrack,speechText} from "../../js/voice.js";
import {createHash} from "node:crypto";
import fs from "node:fs";
export const CONFIG=JSON.parse(fs.readFileSync(new URL("./config.json",import.meta.url),"utf8"));
/* parte dell'impronta che dipende dalle impostazioni: voce, velocità, pause, volume, versione */
const settingsKey=lang=>JSON.stringify([CONFIG.engine,CONFIG.voices[lang],CONFIG.speed,CONFIG.pause_sentence,CONFIG.pause_chapter,CONFIG.lead,CONFIG.tail,CONFIG.target_rms_dbfs,CONFIG.peak_dbfs,CONFIG.kbps,CONFIG.settings_version]);
export const MODES=["quick","full","cur"];
export function item(id,lang,mode){
  const g=(lang==="en"?EN:IT)[id];if(!g)throw new Error("manca "+id+" "+lang);
  const chapters=mode==="full"?g.full.map(([k,x])=>[k,x]):[[mode,mode==="quick"?g.quick:g.cur]];
  const tr=buildTrack(chapters);
  const flat=tr.flat.map(s=>({c:s.c,text:s.text,say:speechText(s.text,lang,{rec:true})}));
  const hash=createHash("sha1").update(settingsKey(lang)).update(JSON.stringify(flat.map(f=>[f.c,f.say]))).digest("hex").slice(0,8);
  return {id,lang,mode,hash,n:flat.length,flat};
}
