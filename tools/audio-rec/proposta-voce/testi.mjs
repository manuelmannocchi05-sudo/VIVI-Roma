/* Testi campione (identici in tutte le varianti) → campioni.json con, per ogni frase: testo mostrato, say attuale, say con pronuncia */
import {speechText, sentences} from "../../../js/voice.js";
import {pron} from "./pronuncia.mjs";
import fs from "fs";
const T = [
 {id: "it1-emozione", lang: "it", text: "Benvenuto a Roma. Fermati un momento, qui, sul Gianicolo, e guarda giù: cupole, campanili, tetti color ocra, e in fondo il Tevere, che scorre lento come fa da quasi tremila anni. Ogni pietra che vedi ha una storia. Alcune le conosci già; altre, oggi, te le racconto io. Pronto? Cominciamo."},
 {id: "it2-storia", lang: "it", text: "Nel 13 a.C. il Senato decise di onorare Augusto, tornato dalla Gallia e dalla Spagna. Nacque così l'Ara Pacis Augustae, l'altare della Pace, inaugurato nel 9 a.C. Nel XVI secolo i primi frammenti riaffiorarono sotto Palazzo Fiano, e alcuni finirono a Firenze. Solo nel 1937–1938 l'altare fu ricomposto, accanto al Mausoleo di Augusto. Sul fregio sfila la famiglia imperiale: Agrippa, Livia e, secondo molti studiosi, i giovani Tiberio e Druso."},
 {id: "it3-curiosita", lang: "it", text: "Sai qual è la scena più famosa di Vacanze romane? Siamo sotto il portico di Santa Maria in Cosmedin, davanti alla Bocca della Verità. Gregory Peck infila la mano, la ritira di colpo e finge di averla persa. Audrey Hepburn urla, e non per finta: quella mossa non era nel copione! La sua reazione, così spontanea, è rimasta nel film. E il mascherone? Con ogni probabilità era un semplice tombino dell'antica Roma."},
 {id: "en1-trastevere", lang: "en", text: "Welcome to Trastevere, just across the Tiber from the historic centre. Wander down Via della Lungaretta towards Piazza di Santa Maria, where the golden mosaics glow above the fountain. In 80 AD, while the Colosseum was being inaugurated, this was a busy riverside quarter of sailors and craftsmen. Today it's the place for a slow plate of cacio e pepe, before the evening passeggiata. Tomorrow, Villa Borghese and Testaccio are waiting."},
];
const out = T.map(t => ({...t, frasi: sentences(t.text).map(f => {
  const say = speechText(f, t.lang, {rec: true});
  return {text: f, say, pron: pron(say, t.lang)};
})}));
fs.writeFileSync(new URL("campioni.json", import.meta.url), JSON.stringify(out, null, 1));
for (const t of out) for (const f of t.frasi) if (f.say !== f.text || f.pron !== f.say) console.log(t.id, "|", f.text, "\n   say :", f.say, "\n   pron:", f.pron);
