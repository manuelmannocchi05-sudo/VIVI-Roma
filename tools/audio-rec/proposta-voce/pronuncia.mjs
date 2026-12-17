/* Uso: node testi.mjs && python3 campioni.py [id...]  → out/*.mp3 (non va in pubblicazione: solo prove) */
/* PROTOTIPO — livello di pronuncia per l'audio registrato (Kokoro).
   Agisce SOLO sul testo «da leggere» (say), dopo speechText(...,{rec:true}): il testo mostrato nell'app non cambia.
   Ogni regola è contestuale (confini di parola, maiuscole, contesto prima/dopo), così non tocca parole simili. */

/* ---------- ITALIANO (Sara, espeak-ng «it») ---------- */
/* Accenti: l'accento grafico forza la sillaba tonica in espeak. Solo parole che espeak sbaglia (verificato sui fonemi). */
const IT_WORDS = [
  // nomi e luoghi italiani con accento sbagliato
  ["Pamphilj", "Pàmfili"], ["Cosmedin", "Còsmedin"], ["Canova", "Canòva"], ["Alcide", "Alcìde"],
  ["Antinoo", "Antìnoo"], ["Aracoeli", "Aracèli"],
  // latino (pronuncia scolastica italiana)
  ["Aemilia", "Emìlia"], ["Aemilius", "Emìlius"], ["Tiberim", "Tìberim"], ["Cestia", "Cèstia"],
  ["Martyres", "Màrtires"], ["Augustae", "Augùste"], ["Caecilia", "Cecìlia"], ["Caecus", "Cècus"],
  // stranieri: lettura all'italiana di come si dicono davvero
  ["Shakespeare", "Scèspir"], ["Globe Theatre", "Glòub Tìater"], ["Étienne", "Etièn"],
  ["Versailles", "Versài"], ["Louvre", "Lùvr"], ["Holbein", "Òlbain"], ["Carreras", "Carrèras"],
  ["José", "Ghosé"], ["Gunter", "Gùnter"], ["Liberty", "Lìberti"],
  ["Gregory Peck", "Grègori Pèc"], ["Peck", "Pèc"],
];
const IT_LOWER = [["picnic", "pìcnic"], ["jazz", "gèz"], ["beat", "bìt"], ["Grand Tour", "Gran Tur"]];
/* sigle lette come parola, non lettera per lettera */
const IT_ACR = [["EUR", "Èur"]];

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const word = (w, f = "g") => new RegExp(`(?<![\\p{L}])${esc(w)}(?![\\p{L}])`, f + "u");

function it(s) {
  // intervalli di anni: «nel 1937–1938» → «tra il 1937 e il 1938»; altrove «dal … al …»
  s = s.replace(/\bnel (\d{3,4})\s*[–-]\s*(\d{2,4})\b/g, "tra il $1 e il $2")
       .replace(/\b(\d{3,4})\s*[–-]\s*(\d{3,4})\b/g, "dal $1 al $2");
  // «9 a.C. Nel …»: speechText toglie il punto dell'abbreviazione e la frase successiva si attacca senza pausa
  s = s.replace(/\b(avanti|dopo) Cristo (?=[A-ZÀ-Ý])/g, "$1 Cristo. ");
  for (const [a, b] of IT_ACR) s = s.replace(new RegExp(`\\b${a}\\b`, "g"), b);
  for (const [a, b] of IT_WORDS) s = s.replace(word(a), b);
  for (const [a, b] of IT_LOWER) s = s.replace(word(a, "gi"), m => m[0] === m[0].toUpperCase() ? b[0].toUpperCase() + b.slice(1) : b);
  return s;
}

/* ---------- INGLESE (Emma, misaki en-GB) ----------
   misaki accetta [parola](/fonemi/): la parola resta, cambia solo il suono. Fonemi nella notazione di misaki
   (A=ei, I=ai, Q=əu, ˈ accento). Nomi italiani letti all'inglese, ma con l'accento e le vocali giusti. */
const EN_PH = {
  "Trastevere": "tɹastˈAvəɹA", "Borghese": "bɔːɡˈAzA", "Ponte": "pˈɒntA", "Farnese": "fɑːnˈAzA",
  "Maggiore": "maʤˈɔːɹA", "Testaccio": "tɛstˈaʧQ", "Pincio": "pˈɪnʧQ", "Giuseppe": "ʤuːzˈɛpA",
  "Angelo": "ˈanʤəlQ", "Ostiense": "ɒstɪˈɛnsA", "Acqua": "ˈakwə", "Pigneto": "pɪnjˈAtQ",
  "Termini": "tˈɛːmɪni", "Maderno": "madˈɛːnQ", "Clemente": "klɛmˈɛntA", "Margutta": "mɑːɡˈuːtə",
  "Spagna": "spˈanjə", "Bramante": "bɹamˈantA", "Sapienza": "sapjˈɛntsə", "Felice": "fɛlˈiːʧA",
  "Nobile": "nˈQbɪlA", "Barcaccia": "bɑːkˈaʧə", "Farnesina": "fɑːnɛzˈiːnə", "Panisperna": "panɪspˈɛːnə",
  "Domenico": "dQmˈAnɪkQ", "Tridente": "tɹɪdˈɛntA", "Torre": "tˈɒɹA", "Agnese": "anjˈAzA",
  "Scipione": "ʃɪpjˈQnA", "Mattei": "matˈAi", "Stefano": "stˈɛfanQ", "Giacomo": "ʤˈakəmQ",
  "Lungaretta": "lʊŋɡəɹˈɛtə", "Prassede": "pɹasˈɛdA", "Trilussa": "tɹɪlˈuːsə", "Fontanone": "fɒntanˈQnA",
  "Trionfale": "tɹiːɒnfˈɑːlA", "Centrale": "ʧɛntɹˈɑːlA", "Monti": "mˈɒnti", "passeggiata": "pasɛʤˈɑːtə",
  "della": "dˈɛlə", "cacio e pepe": "kˈaʧQ A pˈApA", "pepe": "pˈApA",
};

const EN_RE = new RegExp(`(?<![\\p{L}])(?:${Object.keys(EN_PH).sort((a, b) => b.length - a.length).map(esc).join("|")})(?![\\p{L}])`, "gu");
function en(s) {
  // «AS Roma» resta sigla; date a.C./d.C. sono già «BC/AD» nei testi e misaki le legge correttamente
  // un solo passaggio: ogni parola viene marcata una volta sola (niente marcature annidate)
  return s.replace(EN_RE, m => `[${m}](/${EN_PH[m]}/)`);
}

export function pron(text, lang) { return lang === "it" ? it(text) : en(text); }
