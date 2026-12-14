# VIVI Roma — Fase 4: restyling premium e mappa degli itinerari

Ramo `vivi-travel-companion`. Punto di ripristino: ramo `ripristino-fase4-pre-restyling` (commit `1c584a2`).

## Mappa nel riepilogo dell'itinerario

**Causa reale.** Nel riepilogo non c'era una mappa che si caricava male: c'era uno schema SVG («Il percorso del
giorno», funzione `routeSketch`) che disegna solo cerchi numerati su fondo chiaro, senza cartografia. La mappa vera
(Leaflet con i tasselli vettoriali Protomaps ospitati in `tiles/`) esisteva solo nella schermata «Mappa», aperta con un
tocco. Quella schermata si disegnava correttamente (verificato in Chrome e WebKit).

**Correzione.** Il riepilogo (smartphone e tablet) ha ora una mappa vera, «La mappa del viaggio», subito sotto le azioni:

- stessi tasselli della mappa grande (vettoriali ospitati con il sito; ripiego sui tasselli OSM), costo 0 €;
- la mappa nasce solo quando il riquadro ha misure reali (`ResizeObserver`): il riepilogo viene preparato quando è
  ancora nascosto, e una mappa creata su un riquadro di 0 px è la causa tipica dello sfondo bianco con i soli marcatori.
  A ogni cambio di misura: `invalidateSize` e nuova inquadratura;
- tasselli aggiunti subito (non al passaggio sullo schermo), `fitBounds` su tutte le tappe con margini;
- numeri nell'ordine di visita, linea tratteggiata in linea d'aria (dichiarata come tale: non ci sono dati di percorso
  stradale, quindi nessun percorso inventato);
- giornate e «Tutto il viaggio»; tocco su un numero → scheda della tappa; tocco sulla mappa o «Schermo intero» → mappa
  a tutto schermo con il pannello delle tappe;
- con il dito la pagina continua a scorrere (niente trascinamento della mappa piccola).

Su computer la mappa è già nella colonna accanto all'elenco: lì il riquadro non compare. Lo schema SVG resta solo nella
stampa (i tasselli non si stampano bene).

## Esplora

Nuova schermata `#luoghi` (voce «Esplora» nel menu, tessera «Esplora i luoghi» della Home; il vecchio indirizzo
`#esplora` porta qui). Tutti i 77 luoghi del catalogo, con temi fotografici (anche filtro), ricerca per nome o zona,
filtro «Ingresso libero», card editoriali (il primo luogo in evidenza). Ogni card apre la scheda completa del luogo:
è la stessa scheda delle tappe (`placeSheet`), senza i comandi che hanno senso solo dentro un itinerario.

## Home

Occhiello sopra il titolo, sezione «L'esperienza VIVI» (VIVI Dynamic, VIVI Live, audioguide: il pulsante delle
audioguide `#voiceLib` è ora la CTA della card dedicata, non duplicato), sezione «Luoghi da scoprire» con collegamento a
Esplora. Categorie, quiz rapido, mappa e fascia finale restano invariati.

## Non modificato

Schede e contenuti dei 77 luoghi, 462 MP3, VIVI Voice e voci Sara/Emma, VIVI Live, VIVI Dynamic, `planner.js`,
sistema offline, viaggi salvati, quiz.
