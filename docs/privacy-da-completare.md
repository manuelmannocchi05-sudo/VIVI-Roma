# VIVI Roma — Informazioni da fornire per completare l'informativa, e punti legali aperti

Questo elenco serve a completare la bozza in `docs/legale-privacy.md`, sezione 5.
**Nessun dato del titolare è stato inventato.** Questo documento **non** attesta la conformità normativa: la versione finale va rivista da un professionista (avvocato o consulente privacy).

## A. Stato al 4/12/2026: dati ricevuti dal titolare

Inseriti nelle bozze `privacy.html` e `termini.html` (italiano e inglese), che restano marcate come bozza fino alla revisione:

- Nome: VIVI Roma, progetto indipendente. Titolare: Manuel Mannocchi, persona fisica.
- Indirizzo pubblico: `https://vivi-roma.pages.dev/`. Hosting gratuito Cloudflare Pages.
- Contatto generale e privacy: la casella di VIVI Roma su Gmail. Nelle pagine pubblicate è raggiungibile dalla sezione Contatti dei crediti; non compare in chiaro nei file (`docs/contatti.md`).
- Servizio gratuito, nessuna monetizzazione, nessun account, nessuna sincronizzazione su server, Analytics spenti.
- Segnalazioni lette e gestite solo dal titolare. Conservazione delle email: 6 mesi, proposta da confermare.
- Servizio non rivolto specificamente ai minori di 14 anni.
- Legge italiana; foro del consumatore salvo; foro per i non consumatori da valutare.
- Entrata in vigore: giorno effettivo della pubblicazione (campo da compilare quel giorno).
- Mappa: Protomaps ospitata con il sito. La riserva raster di OpenStreetMap per i browser senza `DecompressionStream` è bloccata dalla CSP (`img-src 'self'`), quindi non avviene alcuna richiesta a OpenStreetMap: su quei browser la mappa mostra un avviso.

**Non inseriti di proposito:** indirizzo di residenza, codice fiscale, partita IVA. Vedi sezione A-bis.

## A-bis. Dati amministrativi: cosa serve davvero (da confermare con il professionista)

- **GDPR, art. 13:** l'informativa deve indicare l'identità e i dati di contatto del titolare. Nome e cognome più un'email funzionante sono il contenuto essenziale. Che serva anche un recapito postale va valutato dal professionista; nella bozza c'è una nota tra parentesi.
- **D.Lgs. 70/2003, art. 7 (commercio elettronico):** chiede nome, indirizzo, email e partita IVA a chi presta un servizio della società dell'informazione nell'ambito di un'attività economica. Con servizio gratuito, nessuna monetizzazione e titolare persona fisica senza attività d'impresa collegata, probabilmente non si applica oggi. **Si applicherà con la monetizzazione**, e allora servirà anche la partita IVA.
- **Codice fiscale:** nessuna norma ne richiede la pubblicazione per un sito di questo tipo.
- **DPO:** non obbligatorio per trattamenti di queste dimensioni; da confermare.
- **Registro dei trattamenti (art. 30 GDPR):** di norma non obbligatorio sotto i 250 dipendenti per trattamenti occasionali; da confermare.

## B. Cosa il sito fa oggi (verificato nel codice, aggiornato il 20/11/2026)

- Nessun cookie, nessuna analisi del traffico attiva, nessuna pubblicità, nessun account.
- Misurazione anonima pronta ma spenta (ramo `startup-fase1`): si accende solo dopo la configurazione su Cloudflare e l'aggiornamento dell'informativa.
- `localStorage` del browser:
  - `vivi-roma:viaggi:v1`: viaggi salvati, solo su azione dell'utente;
  - `vivi-roma:lingua`: lingua scelta, solo quando l'utente la cambia.
- Service worker e Cache Storage: copia dei file del sito, delle foto viste e delle zone della mappa già guardate, per l'uso senza rete. Nessun dato personale.
- Richieste a terzi:
  - hosting, a ogni visita;
  - mappa: nessuna (tasselli ospitati con il sito); ai server OSM solo come riserva, nei browser che non supportano la mappa vettoriale;
  - link esterni (Google Maps, Wikipedia, OpenStreetMap, Wikimedia Commons, siti ufficiali), solo se l'utente li apre.
- Font, foto e librerie sono ospitati sul sito.

## C. Punti legali ancora da verificare con un professionista

| # | Tema | Perché | Priorità |
|---|---|---|---|
| 1 | Informativa privacy completa | Basi giuridiche, tempi di conservazione dei log dell'hosting, diritti, reclamo al Garante | Prima della beta pubblica |
| 2 | Ruolo dell'hosting (e della OSMF, solo se resta la riserva) | Titolari autonomi o responsabili del trattamento; trasferimenti verso USA e Regno Unito | Prima della beta pubblica |
| 3b | Misurazione anonima (Cloudflare Web Analytics + contatore eventi) | Confermare che rientri tra gli strumenti di analisi assimilabili a quelli tecnici, quindi senza consenso; ruolo di Cloudflare e trasferimenti | Prima di accendere la misurazione |
| 3c | Email ricevute (Gmail) | Base giuridica, conservazione, ruolo di Google come fornitore della casella e trasferimenti extra UE; testo «Contatti e segnalazioni» della bozza di informativa | Prima della beta pubblica |
| 3 | `localStorage` e service worker come strumenti tecnici | Confermare che basti l'informativa senza banner (linee guida del Garante del 10/06/2021 sui cookie e altri strumenti di tracciamento) | Prima della beta pubblica |
| 4 | Foto CC BY-SA ridimensionate o ritagliate | Adeguatezza dell'attribuzione e dell'indicazione della licenza per le opere adattate | Prima della beta pubblica |
| 5 | Immagini di beni culturali (artt. 107–108 del Codice dei beni culturali, D.M. 161/2023 e D.M. 108/2024) | Probabilmente libere senza scopo di lucro; con ricavi possono servire autorizzazioni e canoni | Prima di qualsiasi uso commerciale |
| 6 | Persone riconoscibili nelle foto | Diritto all'immagine per usi promozionali | Prima di usi promozionali |
| 7 | Responsabilità su prezzi, orari e indicazioni | Il sito invita già a verificare le fonti ufficiali: valutare un testo di esclusione di responsabilità | Prima della beta pubblica |
| 8 | Hosting in uso commerciale; attribuzione ODbL della mappa | GitHub Pages non è pensato per usi commerciali; la mappa ora è ospitata con il sito (dati ODbL, da confermare l'attribuzione per un uso commerciale) | Prima di qualsiasi uso commerciale |
| 9 | Marchio «VIVI Roma» | Verificare che il nome non sia già registrato o usato da altri nel turismo | Prima del lancio pubblico |
| 10 | Pubblicazione in app store | Termini Apple e Google, schede privacy, eventuale età minima | Prima dell'app |

## D. Cosa farò quando avrò le informazioni

Completerò la bozza dell'informativa con i dati che mi dai e la preparerò come pagina del sito, senza pubblicarla. Il testo resterà marcato «da revisionare» finché non confermi la revisione professionale.
