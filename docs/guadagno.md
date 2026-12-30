# VIVI Roma — come guadagna

Stato: **pronto ma spento** (`js/partners.js`, `id:""`). Finché l'identificativo è vuoto l'app non mostra alcun link commerciale.

## Modello scelto: visite guidate in affiliazione
- Dove compare: scheda «Da prenotare prima di partire» nell'itinerario e informazioni pratiche dei 14 luoghi in `js/partners.js`.
- Il sito ufficiale viene sempre prima. Il link del partner è dichiarato accanto al pulsante. L'itinerario non dipende dalle commissioni (un test lo controlla).
- Musei Vaticani esclusi: la scheda consiglia di comprare solo dal sito ufficiale. Decidere se proporre le sole visite guidate.

## Prima di accendere (in ordine)
1. Commercialista: inquadramento e partita IVA. L'attività di affiliazione continuativa è di norma considerata abituale, a prescindere dall'importo.
2. Consulente legale: uso commerciale delle foto di beni culturali (docs/legale-privacy.md, art. 107-108 del Codice) e testi di privacy e termini.
3. Iscrizione al programma partner con l'indirizzo pubblico definitivo.
4. Verificare che il formato del link in `partnerUrl()` coincida con quello generato dal portale del partner.
5. Aggiornare `privacy.html` e `termini.html` (oggi dicono: gratuita, senza pubblicità, non vende biglietti): il test `tests/partners.test.js` impedisce di accendere senza farlo.
6. Scrivere l'identificativo in `js/partners.js`, `node tools/stamp.mjs`, `npm test`, anteprima, produzione.
