# VIVI Roma 2.0 — Fase 2: VIVI Live

Ramo `vivi-travel-companion`. Punto di ripristino della fase 1 approvata: ramo `ripristino-fase1-vivi-dynamic` (commit `86eca6c`). I tag non si possono inviare da questo ambiente, perciò il punto di ripristino è un ramo.

## Come si entra

- «Inizia il viaggio» (itinerario), «Riprendi il viaggio» (Home) e «Riprendi» sui viaggi già iniziati aprono VIVI Live all'indirizzo `#live`.
- È una schermata a tutto schermo sopra l'itinerario: indietro, ricaricamento e offline funzionano; la scheda del luogo («La storia») si apre sopra Live.

## Architettura

- `js/live.js` — regole pure, testate in `tests/live.test.js`: saluti per momento della giornata con varianti stabili, riepilogo d'inizio giornata, avanzamento, tempo rimasto (stima), prossima tappa, distanza in linea d'aria, le 10 azioni rapide, conseguenze di ogni proposta, riepiloghi di fine giornata e di fine viaggio, avviso di chiusura dal testo verificato.
- `js/live-ui.js` — la schermata: foto immersiva, «Indicazioni», «La storia», «Ho visitato», prossima destinazione, «Di cosa hai bisogno?», proposte (accetta / un'altra proposta / no, grazie), programma di oggi, riepiloghi.
- Riusa il motore e l'itinerario dinamico: ogni proposta è un nuovo modello costruito con le operazioni di `editor.js`; accettandola passa da `applyEdit` (ricostruzione dal catalogo, tappe visitate conservate, salvataggio automatico).
- I due moduli si scaricano solo al primo «Inizia il viaggio» e sono nella cache offline.

## Nuovo dato del catalogo: `cover`

`tools/content/luoghi/10-coperto.json` — `in` (al coperto, 30 luoghi), `part` (in parte al coperto, 6), `out` (all'aperto, 41). È una classificazione editoriale della guida in base al tipo di luogo (museo, chiesa, mercato coperto, piazza, parco): nell'app è indicata come «valutazione della guida», non come dato verificato, e non dice nulla sul meteo.

## Regole delle azioni

| Azione | Cosa propone |
|---|---|
| Ho fame | pausa (pranzo 11–15, cena 18–23, altrimenti spuntino) dopo la tappa attuale; solo luoghi gastronomici con orari verificati nel catalogo (oggi: Mercato Trionfale) |
| Sono stanco | pausa di 30 minuti; spostare in un altro giorno (o togliere) la tappa meno legata ai tuoi interessi; visite alla durata minima; un posto tranquillo gratuito entro 1,5 km |
| Ho poco tempo | chiede 1, 2, 3 o 4 ore; tiene le tappe più importanti per te che ci stanno, le altre vanno in altri giorni con tempo libero o escono |
| Sta piovendo | luoghi al coperto entro 2,5 km al posto della prossima tappa all'aperto; oppure spostare le tappe all'aperto in un altro giorno |
| Voglio fare una pausa | pausa di 20 o 45 minuti; un parco o giardino vicino |
| Cosa c'è vicino a me? | chiede se usare la posizione (una lettura) o la tappa attuale; luoghi entro 2,5 km per distanza |
| Qualcosa di diverso | luoghi vicini fuori dagli interessi del quiz |
| Tramonto | luoghi che la guida consiglia al tramonto, in fondo alla giornata; avviso che orario e meteo non sono noti |
| Saltiamo questa tappa | spostarla in un altro giorno, sostituirla con un luogo vicino, toglierla |
| Cambiamo programma | riordino del resto della giornata, modifica libera, ritorno all'itinerario originale |

Sempre: niente tappe già nel viaggio o già visitate, rispetto del budget, tappe visitate mai toccate, conseguenze mostrate (tappe e tempo rimasti, spostamenti, giornata impegnativa), nessuna modifica senza «Accetta».

## Cosa VIVI Live non fa (di proposito)

Nessun dato in tempo reale (meteo, tramonto, traffico, attese), nessun tempo a piedi, nessun percorso reale, nessun ristorante, nessuna IA esterna, nessun tracciamento della posizione, nessuna tappa segnata da sola, nessuna statistica di km, calorie o tempo effettivo.
