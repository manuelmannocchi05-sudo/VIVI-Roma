# VIVI Roma 2.0 — Fase 1: itinerario dinamico

Ramo `vivi-travel-companion`, creato da `design-vivi-petrolio` (che resta intatto). Il motore `planner.js` non cambia.

## Architettura

- `js/editor.js` — logica pura, testata in `tests/editor.test.js`: aggiungi, elimina, sostituisci, riordina, sposta in un'altra giornata, durata, pause, ricalcolo del resto della giornata, alternative, avvisi e proposte per una giornata impegnativa, ricerca nel catalogo.
- `js/edit-ui.js` — interfaccia: comandi su ogni tappa e pausa, pannello della giornata, finestre di scelta, «Annulla» (fino a 40 passi), «Torna all'itinerario originale», animazioni.
- I due moduli si scaricano solo al primo «Modifica»; sono comunque nella cache offline del service worker.
- `js/trips.js` — campi facoltativi del viaggio: `extra` (pause e durate), `orig` (itinerario proposto all'inizio), `editedAt`; metodo `update`; link di condivisione con un terzo elemento facoltativo. I viaggi e i link precedenti restano validi, e la versione stabile apre comunque le stesse tappe.
- `js/main.js` — `restorePlan` (motore + modifiche), `applyEdit` (ricostruisce, conserva tappe visitate e corrente, salva da solo), pause scelte nella sequenza, durate scelte sulle tappe, pulsante «Modifica».

## Regole

- Le risposte al quiz non cambiano mai: le alternative le rispettano (interessi, atmosfere, budget, ritmo) e segnalano ciò che ne esce.
- Alternative: solo dal catalogo; vicine alle tappe accanto o alla posizione se l'utente l'ha già attivata sulla mappa; escluse le tappe già nel viaggio, quelle visitate e quelle oltre il budget; indicato se orari e prezzi sono verificati.
- Giornata impegnativa: tempo di visita oltre il ritmo scelto o camminata oltre il limite scelto. Le proposte (sposta, accorcia, togli) si applicano solo dopo conferma e non toccano le tappe già visitate.
- Nessun orario, tempo di percorrenza, ristorante o meteo inventato. Distanze in linea d'aria.
- Salvataggio automatico alla prima modifica, solo su questo dispositivo.

## Verifiche (4/12/2026, in locale)

Test del codice 165/165; prova della modifica nel browser 78/78 (telefono, computer, inglese con movimento ridotto); suite precedenti tutte verdi; accessibilità 0 violazioni (app e modifica); modifica offline verificata; caricamento iniziale invariato (circa 1,7 s in locale).
