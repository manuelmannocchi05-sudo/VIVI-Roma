/* Esporta le frasi da registrare. Uso: node tools/audio-rec/export.mjs colosseo,pantheon > frasi.json */
import {item,MODES} from "./items.mjs";
const ids=(process.argv[2]||"").split(",").filter(Boolean);
const out=[];
for(const lang of ["it","en"])for(const id of ids)for(const mode of MODES)out.push(item(id,lang,mode));
process.stdout.write(JSON.stringify(out));
