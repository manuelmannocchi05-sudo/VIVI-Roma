/* Esporta le frasi da registrare. Uso: node tools/audio-rec/export.mjs colosseo,pantheon > frasi.json */
import {item,MODES,PLACE_IDS} from "./items.mjs";
/* senza argomenti, o con «all»: tutti i luoghi. Ordine: prima gli ascolti rapidi, poi le curiosità, poi le guide complete */
const arg=process.argv[2]||"all";
const ids=arg==="all"?PLACE_IDS:arg.split(",").filter(Boolean);
const out=[];
for(const mode of ["quick","cur","full"])for(const id of ids)for(const lang of ["it","en"])out.push(item(id,lang,mode));
process.stdout.write(JSON.stringify(out));
