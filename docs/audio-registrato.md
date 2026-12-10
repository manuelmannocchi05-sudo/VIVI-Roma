# VIVI Voice — audio registrato (procedura)

Le audioguide di VIVI Roma hanno due voci:

- **audio registrato** (principale): file MP3 generati in anticipo con Kokoro-82M, una voce per lingua;
- **voce del dispositivo** (alternativa gratuita): sintesi vocale del browser, usata se l'audio registrato manca
  o non è raggiungibile (per esempio offline senza download).

## Impostazioni uniche

`tools/audio-rec/config.json` fissa tutto ciò che rende uniforme la voce:

| Impostazione | Valore |
| --- | --- |
| Voce italiana | Kokoro `if_sara` («Sara») |
| Voce inglese | Kokoro `bf_emma` («Emma») |
| Formato | MP3 mono, 64 kbps, 24 kHz, bitrate costante |
| Velocità | 1,0 |
| Pause | 0,38 s tra le frasi, 1,05 s tra i capitoli, 0,25 s all'inizio, 0,7 s alla fine |
| Volume | parlato a −20 dBFS (RMS), picco massimo −1 dBFS |

Cambiare una di queste impostazioni cambia l'impronta di **tutti** i file: il catalogo va rigenerato.

## Aggiungere o aggiornare luoghi

1. Scrivere o correggere i testi in `tools/content/audio/*.json`, poi `node tools/content/audio/build.mjs`
   (testi dell'app e controlli di lunghezza).
2. Generare l'audio: `python3 tools/audio-rec/run.py` (tutti i luoghi) oppure `python3 tools/audio-rec/run.py id1,id2`.
   Il comando:
   - esporta le frasi esattamente come le taglia il lettore (`export.mjs`, `items.mjs`), con il testo «da leggere»
     (numeri romani, a.C./d.C., nomi difficili: `speechText` in `js/voice.js`);
   - calcola l'impronta di ogni guida (testo letto + impostazioni) e **genera solo ciò che manca o è cambiato**;
   - genera frase per frase (`gen.py`), con le pause fisse e il volume uniforme, e registra l'inizio di ogni frase;
   - comprime e pubblica (`publish.py`): `audio/<lingua>/<luogo>-<modalità>.<impronta>.mp3` e, accanto, il file
     `.json` con i tempi delle frasi; aggiorna `js/data/audio-rec.js`; cancella i file non più usati;
   - esegue `node tools/stamp.mjs` e i controlli (`check.py`).
3. `node --test tests/*.test.js`: il test `voice-rec.test.js` fallisce se un testo è cambiato e il suo audio no.

Requisiti (una tantum, gratuiti): Python 3, `pip install kokoro misaki espeakng-loader soundfile`, PyTorch per CPU,
ffmpeg. Il modello si scarica da Hugging Face al primo uso (con un account gratuito si evitano i limiti degli
scaricamenti anonimi). Nessun servizio a pagamento: tutto gira sul computer che genera.
Tempo misurato su 2 processori senza scheda grafica: 533 minuti di audio in 240 minuti di calcolo (circa 2,2 volte il tempo reale). Si può interrompere: la generazione riparte dalle guide mancanti.

## Controlli automatici (`check.py`)

Per ogni luogo × lingua × modalità: file presente e aggiornato al testo; MP3 mono a 64 kbps; peso e durata uguali
all'elenco; durata nei limiti della modalità; volume del parlato entro ±1,5 dB dal valore fissato; nessuna
saturazione; nessuna pausa interna oltre 1,6 s, inizio e fine brevi; numero dei tempi = numero di frasi; velocità di
ogni frase plausibile (una frase troncata o ripetuta dalla sintesi ha una durata anomala). Il risultato completo è in
`.audio-work/controlli.json`.

## Nell'app

- Nessun audio all'avvio. L'elenco (`audio-rec.js`, pochi KB) si scarica all'apertura del lettore; i tempi della
  guida e il file MP3 solo quando servono, l'MP3 solo dopo «play». Un'audioguida non parte mai da sola.
- Il service worker serve l'audio in streaming e risponde alle richieste parziali (Range) con 206, anche se
  Cloudflare Pages risponde 200; tiene gli ultimi 6 file ascoltati. Senza service worker il lettore usa una copia
  locale del file (blob) quando il server non permette la ricerca.
- Offline: «Scarica viaggio» con scelta A–D (senza audioguide, italiano, inglese, entrambe), audioguide per giornata,
  singola audioguida dal lettore. Un'unica cache (`vivi-roma-offline-audio-v1`); ogni file è controllato (peso e
  formato) e si cancella quando nessun viaggio o download lo usa più.
