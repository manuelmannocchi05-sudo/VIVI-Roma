# VIVI Roma 2.0 · Fase 3 · VIVI Voice

Ramo: `vivi-travel-companion` · Punto di ripristino della fase 2 (VIVI Live): ramo `ripristino-fase2-vivi-live` (5b115c0).
Produzione (`restyling-premium`) e versione stabile (`design-vivi-petrolio`) non toccate. Nessun merge. Analytics spente.

## Cosa c'è

- **Audioguide narrative per tutti i 77 luoghi, in italiano e in inglese** (`tools/content/audio/01–19.json`, compilate da
  `tools/content/audio/build.mjs` in `js/data/audio-it.js`, `audio-en.js`, `audio-meta.js`).
  Ogni luogo ha:
  - una proposta («hook») che finisce con una domanda, usata da VIVI Live all'arrivo;
  - l'ascolto rapido (65–170 parole, circa 30–70 secondi);
  - l'audioguida completa in sei capitoli: introduzione, storia, curiosità e dettagli, cosa osservare, consigli, conclusione
    (290–780 parole, circa 2–5 minuti alla velocità 1×, più lunga per i luoghi principali);
  - la curiosità, quando c'è un dettaglio documentato (assente per Monti, Ostiense, Mercato Trionfale: non c'era materiale
    abbastanza solido da non ripetere la guida).
- **Fonti**: per ogni luogo, le fonti già verificate del catalogo, la voce Wikipedia e, dove trovate e controllate (risposta 200),
  pagine ufficiali (turismoroma.it, colosseo.it, mercatiditraiano.it, museivaticani.va, pantheonroma.com, britannica.com).
  Le leggende sono sempre presentate come tali («si racconta», «secondo la tradizione»); i fatti incerti sono stati tolti
  invece che attenuati (es. le maschere della Fontana degli Artisti, la Galleria degli Specchi su via del Corso, l'ufficio
  postale di Explora, il roseto dell'Orto Botanico).
- **Lettore** (`js/voice.js` motore puro, `js/voice-ui.js` interfaccia, `js/i18n/voice.js` testi): foto grande, titolo,
  tre modalità, riproduzione/pausa, ripresa dalla frase interrotta (anche dopo aver chiuso l'app), capitolo precedente e
  successivo, avanzamento a segmenti per capitolo con «Capitolo n di N · frase x di y», velocità 0,8–1–1,2–1,5×, scelta della
  voce fra quelle del dispositivo per la lingua, trascrizione completa con la frase in lettura evidenziata e salto con un
  tocco, durata stimata, «Come funziona» con le fonti. **Mini player** che resta mentre si usa il resto dell'app.
- **Ingressi**: Esplora (raccolta con ricerca), scheda del luogo (pulsante e sezione con le tre modalità), itinerario (su ogni
  tappa), mappa (scheda della tappa), VIVI Live («Ascolta la storia» nella tappa corrente e proposta all'arrivo, mai avviata
  da sola).

## Scelte tecniche, dettate da quello che la sintesi vocale permette davvero

- Web Speech API (`speechSynthesis`) con le voci del dispositivo: costo 0, nessun servizio esterno.
- Si legge **una frase alla volta**: è l'unica unità di avanzamento misurabile e evita i tagli delle letture lunghe.
  Non esiste quindi una barra a secondi: il lettore lo dichiara e mostra capitoli e frasi.
- **Pausa = interruzione ricordata**: `speechSynthesis.pause()` non è affidabile su Android; «Riprendi» riparte
  dall'inizio della frase.
- **Voci locali prima**: le voci con `localService` sono indicate «sul dispositivo». Se per la lingua ci sono solo voci
  online, il lettore lo spiega e non legge finché l'utente non le sceglie (consenso ricordato per lingua).
- **Interruzioni**: se il sistema ferma la sintesi (schermo bloccato, app in secondo piano, chiamata), un controllo
  periodico se ne accorge, segna «interrotta» e propone di riprendere. Non promettiamo l'ascolto a schermo bloccato.
- **Senza sintesi vocale** il lettore mostra un avviso e la trascrizione completa, senza pulsanti che non funzionerebbero.
- **iPhone**: il primo «Ascolta» pronuncia una frase vuota dentro il tocco, prima di scaricare i moduli, per sbloccare la sintesi.
- **Caricamento**: nessun modulo né testo audio nella pagina iniziale; tutto si scarica al primo «Ascolta». Il service worker
  li salva in background dopo l'installazione (circa 145 KB compressi) così le trascrizioni e le guide funzionano offline.

## Dati e privacy

Nuova chiave `vivi-roma:ascolto:v1` (velocità, voce, consenso alle voci online, posizione di ascolto delle ultime 40 guide),
cancellata da «Cancella tutti i dati». Bozza dell'informativa aggiornata (IT/EN): con le voci online il browser invia il testo
della guida al servizio vocale del suo produttore. Nessun tracciamento nuovo.

## Test

- Unitari: `tests/voice.test.js` (frasi, traccia, voci, lettore con sintesi simulata: niente autoplay, pausa e ripresa,
  capitoli, velocità, interruzione, errore; completezza dei 77 luoghi in due lingue; frasi narrative non ripetute tra guide;
  nessun indirizzo email; caricamento differito).
- Browser (Chrome/Playwright, **sintesi vocale simulata**): `voiceTest.mjs` in 5 configurazioni (telefono, computer,
  tablet EN con movimento ridotto, solo voci online, nessuna sintesi); `axeVoice.mjs` (WCAG 2.1 AA); tutte le suite di
  regressione delle fasi precedenti.
- **Nessuna prova su dispositivi fisici**: il comportamento reale delle voci su iPhone, Android, Edge e Safari va
  confermato a mano (vedi elenco nel rapporto).

## Completamento (10 dicembre 2026)

- Contenuti: 154 audioguide (77 luoghi × 2 lingue), tutte con ascolto rapido (78–150 parole, 36–54 s stimati),
  audioguida completa in 6 capitoli (stima 2,5–3,9 min a 1×, pause comprese) e curiosità documentata (77 × 2).
  Arricchite 76 guide con nuovi racconti; aggiunte le curiosità di Monti, Ostiense e Mercato Trionfale.
  Il controllo di build ora rifiuta guide sotto 340 parole, ascolti rapidi fuori 78–150 parole e curiosità mancanti.
- Voce: testo «da leggere» separato dalla trascrizione (`speechText`): numeri romani in ordinali (XII secolo →
  dodicesimo secolo, Sisto IV → Sisto quarto, Julius II → Julius the Second), a.C./d.C. per esteso, virgolette tolte,
  grafia fonetica per alcuni nomi stranieri. Pause di 0,32 s tra le frasi e 1,1 s tra i capitoli; ritmo 0,95 a «1×».
  Le voci «Premium/Enhanced/Natural» sono proposte per prime, a parità di funzionamento offline.
- Lettore: «Tieni lo schermo acceso durante l'ascolto» (Screen Wake Lock, solo dove supportato); senza rete una voce
  online viene sostituita da una del dispositivo, o il lettore lo spiega; messaggio dedicato se il testo non è stato
  scaricato.
- Alternative valutate: file audio pregenerati con Kokoro-82M (Apache 2.0) e Piper (voci con dataset CC0 / CC BY 4.0):
  campioni prodotti, nessun cambio di tecnologia senza approvazione.

## Progetto pilota: audio registrato ibrido (10 dicembre 2026)

- Cinque luoghi (Colosseo, Pantheon, Fontana di Trevi, Fori Imperiali, San Pietro), tre modalità, italiano e inglese:
  30 file MP3 in `audio/<lingua>/<luogo>-<modalità>.<impronta>.mp3`. Tutti gli altri luoghi restano con la sintesi vocale.
- Voci: Kokoro-82M (Apache 2.0), «if_sara» per l'italiano e «af_heart» per l'inglese. Generazione locale e gratuita:
  `node tools/audio-rec/export.mjs <luoghi> > frasi.json`, `python3 tools/audio-rec/gen.py frasi.json OUT`,
  `python3 tools/audio-rec/publish.py --it OUT --en OUT`, poi `node tools/stamp.mjs`.
- Ogni frase ha il suo istante d'inizio: trascrizione sincronizzata e posizione salvata (frase + secondi).
  L'impronta nel nome del file deriva dal testo letto: se il testo cambia, il test `voice-rec.test.js` fallisce finché
  l'audio non viene rigenerato.
- Lettore (`js/voice-rec.js`): `<audio>` con `preload="none"` (nessun download prima di «Ascolta»), barra in secondi,
  ±15 s, capitoli, velocità, Media Session (schermata di blocco, cuffie) dove supportata. La voce del dispositivo resta
  selezionabile e subentra in automatico se il file non è raggiungibile.
- Offline: «Scarica viaggio» aggiunge l'audio registrato delle tappe nella lingua dell'app (cache del viaggio).
  Il service worker non salva mai l'audio da solo e risponde alle richieste parziali (Range) con 206.

## Versione definitiva: catalogo audio completo (10 dicembre 2026)

- Voci ufficiali approvate: Kokoro «Sara» (italiano) e «Emma» (inglese), MP3 mono 64 kbps.
- 462 audioguide registrate (77 luoghi × 3 modalità × 2 lingue): 533 minuti, 256 MB (MP3 + tempi delle frasi).
  Tutti i file superano i controlli automatici (`tools/audio-rec/check.py`). Procedura: `docs/audio-registrato.md`.
- Lettore: audio registrato come modalità principale, velocità 0,75–2×, nessun avvio automatico, pause non chieste
  (chiamate, altre app) segnalate come interruzioni, voce del dispositivo come alternativa.
- Offline: scelta A–D in «Scarica viaggio» con il peso di ogni opzione, audioguide per giornata, singola audioguida dal
  lettore, eliminazione delle sole audioguide, controllo di integrità, cache unica condivisa.
- Service worker: streaming dell'audio con risposte 206 alle richieste parziali, anche se Cloudflare Pages risponde 200.

## Esperienza d'ascolto senza download (11 dicembre 2026)

- Tolti dall'interfaccia: scelta A–D in «Scarica viaggio», audioguide per giornata, «Scarica» nel lettore, etichetta
  «offline» nella raccolta, messaggi che invitavano a scaricare. Rimosso `js/audio-dl.js`; i file e l'elenco dei download
  precedenti vengono cancellati alla prima apertura del pannello offline.
- Impostazioni → «Voce delle audioguide»: per l'italiano Sara (registrata, predefinita) o voce del dispositivo; per
  l'inglese Emma o voce del dispositivo. La voce del dispositivo compare solo se il browser ne ha una per quella lingua.
  Stessa preferenza del lettore (`vivi-roma:ascolto:v1`).
- Cache automatica: ultime 20 audioguide ascoltate (MP3) e 120 file di tempi. Senza rete e senza copia: avviso, «Riprova»,
  voce del dispositivo e trascrizione.

## Verifica finale (11 dicembre 2026)

- Correzione: cambiando voce nel lettore durante l'ascolto dell'audio registrato, la voce del dispositivo continua dalla
  stessa frase invece di fermarsi.
- Correzione: i testi delle audioguide e l'elenco dell'audio (`js/data/audio-it.js`, `audio-en.js`, `audio-rec.js`) restano
  nella cache del service worker dopo la prima apertura (solo l'ultima versione): senza rete, dopo aver chiuso l'app,
  un'audioguida già ascoltata si apre e suona (prima dipendeva dalla cache HTTP del browser; su WebKit non si apriva).
- Prove su WebKit 26.6 (motore di Safari, build Linux di Playwright): riproduzione, ricerca, velocità, capitoli, Media
  Session, service worker con richieste parziali, server senza Range, modalità aereo simulata spegnendo il server.
