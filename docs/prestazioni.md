# VIVI Roma · Fase di ottimizzazione: velocità, immagini, offline reale

Ramo `vivi-travel-companion`. Punto di ripristino prima delle modifiche: `ripristino-fase3-vivi-voice` (5e0ef9d).
Produzione e `design-vivi-petrolio` non toccate, nessun merge, Analytics spente.

## Cause trovate

1. **Apertura lenta con rete presente ma debole.** Il service worker chiedeva la pagina alla rete e usava la copia
   salvata solo dopo 4 secondi di attesa (`NAV_TIMEOUT=4000`). Con segnale debole ogni apertura aspettava la rete.
2. **Nessuna cache HTTP.** Tutti i file avevano `max-age=0, must-revalidate`: dove il service worker non c'è
   (primo accesso, Safari che ha liberato spazio) ogni apertura ricontrollava ~30 file con il server.
3. **Installazione «tutto o niente».** Il service worker scaricava ~1,5 MB in un colpo e, se un solo file falliva,
   buttava tutto e riprovava alla visita successiva: con rete instabile l'uso offline poteva non arrivare mai.
4. **Offline casuale.** Le foto si salvavano solo se viste (massimo 160, le più vecchie scartate) e i tasselli solo se
   la mappa era stata aperta in quella zona: un viaggio poteva risultare «pronto» ma senza foto o mappa.
5. **Immagini più pesanti del necessario all'avvio.** Su un telefono 3× la Home scaricava le versioni per 3× (mappa 1800 px,
   foto 1280 px) di riquadri ancora fuori schermo: 440 KB di immagini al primo accesso.
6. **Immagini che sparivano.** Al primo errore di rete l'immagine veniva rimossa senza riprovare.
7. **Font in concorrenza con CSS e JavaScript.** Tre font (112 KB) richiesti con priorità alta rubavano banda
   all'avvio su rete lenta.

## Correzioni

- Service worker: pagina sempre dalla copia salvata (apertura immediata), aggiornata insieme ai file con una nuova
  versione; installazione con 3 tentativi per file e ripresa da dove si era fermata; conservata la versione precedente
  (una pagina rimasta aperta trova ancora i suoi moduli); foto e tasselli cercati in tutte le cache; senza rete, una
  misura diversa della stessa foto già salvata. I testi delle audioguide non si scaricano più all'avvio.
- `_headers`: cache lunga per file con impronta `?v=` e librerie (`/js/*`, `/css/*`, immutabili), 30 giorni per font,
  foto e tasselli.
- Home: `sizes` che su schermi 3× scelgono la versione per 2× (come già facevano le foto delle tappe).
- Foto: un nuovo tentativo dopo un errore (subito o al ritorno della rete), poi il segnaposto.
- Font senza `preload`: testo subito con `font-display: swap`.
- **Scarica viaggio per l'uso offline** (pagina del viaggio): involucro dell'app, testi delle audioguide, foto delle tappe
  nella misura del dispositivo, tasselli della mappa intorno alle tappe (zoom 11–15, dati © OpenStreetMap ODbL ospitati
  con il sito). Mostra dimensione indicativa, avanzamento reale in byte e file, stato, spazio occupato, eliminazione e
  cosa non funziona offline. «Viaggio disponibile offline» compare solo dopo il controllo di ogni file, ripetuto a ogni
  apertura: file cancellati dal sistema, app aggiornata o viaggio modificato → «Completa il download». Gestiti spazio
  insufficiente (controllo prima e durante), connessione persa (ripresa da dove si era fermato), richiesta di
  archiviazione persistente. Le copie scaricate stanno in cache proprie che il service worker non svuota.

## Misure

Vedi il rapporto finale per le tabelle complete. Tutte le misure sono **simulate** (Chrome headless con CPU rallentata 4×,
schermo di telefono 390×844 a densità 3×): nessuna prova su iPhone o Android fisici, né su Safari.
