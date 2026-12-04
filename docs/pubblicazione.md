# VIVI Roma — Procedura di pubblicazione

Aggiornato il 4 dicembre 2026.

**Decisioni del titolare (4/12/2026):** lancio a costo zero su `https://vivi-roma.pages.dev` (piano gratuito Cloudflare), produzione dal ramo `design-vivi-petrolio`, nessun dominio acquistato, nessuna pubblicazione sugli store, Analytics spenti, privacy e termini in bozza fino alla revisione. Il dominio personalizzato è rimandato: le sezioni 2 e 3 valgono per quel momento, insieme a `docs/migrazione-seo.md`. Per il lancio sul dominio gratuito basta impostare `indexable: true`, perché `siteUrl` è già `https://vivi-roma.pages.dev`. Ogni passaggio qui sotto modifica la produzione o la configurazione di Cloudflare: **va eseguito solo con l'autorizzazione del titolare**.

## 1. Quale ramo va in produzione oggi (verificato il 4/12/2026)

- `https://vivi-roma.pages.dev` (produzione Cloudflare Pages) serve il ramo **`restyling-premium`** (commit `f9fc776`, `style.css?v=4c946d352f`). È la sola risposta senza l'intestazione `X-Robots-Tag: noindex` che Cloudflare aggiunge alle anteprime.
- `design-vivi-petrolio` è un ramo di **anteprima**: `https://design-vivi-petrolio.vivi-roma.pages.dev`.
- `main` non è pubblicato da Cloudflare.

Decisione del titolare: `design-vivi-petrolio` diventa il ramo di produzione **senza merge**, cambiando l'impostazione in Cloudflare. `restyling-premium` resta intatto come riserva.

## 1-bis. Procedura definitiva: `design-vivi-petrolio` in produzione

Da eseguire solo il giorno del lancio, dopo il via del titolare. Il clic in Cloudflare lo fa il titolare; nessun token va condiviso in chat.

**Prima (Claude, sul ramo):** test completi verdi sull'anteprima; `seo.config.json` con `siteUrl` = `https://vivi-roma.pages.dev` e `indexable` = `false`; annotare l'ID dell'ultimo deploy di produzione di `restyling-premium` (Cloudflare → `vivi-roma` → Deployments), che serve per il ritorno indietro.

**Il cambio (titolare, circa 2 minuti):**

1. Cloudflare → **Workers & Pages** → progetto **`vivi-roma`**.
2. **Settings** → **Builds** → **Branch control** → **Edit** (nelle versioni meno recenti del pannello: Settings → Builds & deployments → Configure Production deployments).
3. **Production branch**: scegliere `design-vivi-petrolio` dal menu.
4. Lasciare attiva la casella **Enable automatic production branch deployments**.
5. **Preview branch**: lasciare l'impostazione attuale (di solito «All non-Production branches»), così gli altri rami restano anteprime.
6. **Save**.

**Subito dopo (Claude):**

7. Il cambio non pubblica da solo: Claude fa un commit di sola documentazione su `design-vivi-petrolio` (per esempio la data di entrata in vigore di privacy e termini). Cloudflare lo costruisce come **Production**.
8. Verifiche:
   - il controllo di Cloudflare sul commit risulta riuscito;
   - `https://vivi-roma.pages.dev/` serve lo stesso `style.css?v=…` del ramo;
   - la pagina contiene ancora `noindex` e `robots.txt` è `Disallow: /`, perché l'indicizzazione si accende in un passaggio separato;
   - prova rapida del telefono (sezione 5) sull'indirizzo pubblico.

**Se qualcosa non va:** Deployments → ultimo deploy di `restyling-premium` → «…» → **Rollback to this deployment**, poi rimettere `restyling-premium` come Production branch (sezione 4).

**Dopo il lancio:** chi aveva installato la vecchia versione riceve la nuova alla visita successiva, perché il service worker si aggiorna da solo. I viaggi salvati nella vecchia versione restano solo se il formato è compatibile: va controllato su un telefono che aveva la versione precedente.

## 2. Collegare un dominio personalizzato (rimandato)

Prerequisito: il dominio è già acquistato dal titolare. **Il dominio va aggiunto prima in Cloudflare e solo dopo nel DNS**, altrimenti il sito risponde con l'errore 522.

1. Cloudflare → Workers & Pages → `vivi-roma` → **Custom domains** → **Set up a custom domain**.
2. Inserisci l'indirizzo principale, per esempio `www.dominio.it`, e conferma.
3. DNS:
   - **dominio gestito da Cloudflare** (nameserver Cloudflare): il record si crea da solo;
   - **dominio presso un altro registrar**: crea un record `CNAME` `www` → `vivi-roma.pages.dev`. Il dominio senza `www` (`dominio.it`) può essere collegato solo spostando i nameserver su Cloudflare.
4. Attendi lo stato **Active**: il certificato HTTPS è emesso in automatico, di solito in pochi minuti, a volte fino a 24 ore.
5. Se usi entrambe le forme, aggiungi anche `dominio.it` come secondo dominio personalizzato e crea un reindirizzamento 301 verso `www` (Cloudflare → Rules → Redirect Rules).
6. Controlli: `https://www.dominio.it` si apre con il lucchetto; `http://` porta a `https://`.

## 3. SEO e indicizzazione

1. In `tools/seo.config.json` imposta:
   ```json
   { "siteUrl": "https://www.dominio.it", "indexable": true }
   ```
   (indirizzo in https, senza barra finale).
2. `node tools/stamp.mjs`, `node --test tests/*.test.js`, commit e push sul ramo di produzione.
3. Dopo il deploy, verifica:
   - `https://www.dominio.it/robots.txt` contiene `Allow: /` e la riga `Sitemap:`;
   - `https://www.dominio.it/sitemap.xml` elenca le pagine in italiano e in inglese;
   - il codice sorgente della home non contiene più `noindex` e contiene `<link rel="canonical">`.
4. **Google Search Console**: aggiungi una proprietà «Dominio» e verificala con il record TXT nel DNS (con il DNS su Cloudflare la verifica può essere automatica). Poi Sitemap → invia `sitemap.xml`. Richiedi l'indicizzazione della home con «Controllo URL».
5. **Bing Webmaster Tools**: importa la proprietà da Search Console.
6. L'indirizzo `vivi-roma.pages.dev` resta raggiungibile: il `canonical` indica ai motori il dominio definitivo.

Prima del lancio `indexable` deve restare `false`: anteprime e produzione attuale non vanno indicizzate con contenuti provvisori.

## 4. Ritorno alla versione precedente (rollback)

1. **Immediato (consigliato)**: Cloudflare → `vivi-roma` → Deployments → scegli l'ultimo deploy di produzione funzionante → menu «…» → **Rollback to this deployment**. Nessuna nuova build: effetto in pochi secondi.
2. **Se avevi cambiato il ramo di produzione** (strada A): rimetti `restyling-premium` come Production branch e lancia un nuovo deploy («Retry deployment» sull'ultimo deploy di quel ramo).
3. **Correzione nel codice**: `git revert <commit>` sul ramo di produzione e push. Mai `git push --force`.
4. **Utenti già passati alla nuova versione**: al rollback il `sw.js` cambia e il telefono scarica la versione precedente alla visita successiva. I viaggi salvati e la lingua restano (stanno in `localStorage`). Solo se il service worker stesso fosse difettoso, usa l'interruttore di emergenza descritto in `docs/cloudflare-pages.md`.
5. **Se il problema riguarda l'indicizzazione**: rimetti `indexable: false` e, per togliere in fretta pagine già indicizzate, usa Search Console → Rimozioni.

## 5. Prova sul telefono — checklist per iPhone e Android

Quando: una volta sull'anteprima `https://design-vivi-petrolio.vivi-roma.pages.dev/` prima del cambio di produzione, e una volta su `https://vivi-roma.pages.dev/` subito dopo. Circa 20 minuti per telefono.

Come: iPhone con **Safari**, Android con **Chrome**, rete mobile (non solo Wi-Fi). Segna ✅ o ❌. Per ogni ❌ manda uno screenshot con modello del telefono, versione del sistema e numero del punto.

**Apertura e quiz**
1. [ ] La pagina si apre in pochi secondi, la copertina è completa e non ci sono scritte tagliate.
2. [ ] Fai il quiz (per esempio coppia, 2 giorni): l'itinerario compare con giornate, tappe e orari.
3. [ ] Rifai il quiz con risposte diverse: l'itinerario cambia.

**Schede, mappa, collegamenti**
4. [ ] Apri tre schede luogo: foto (o segnaposto per Mercato Trionfale, Pigneto, San Lorenzo), racconto, orari e fonte.
5. [ ] In un luogo con avviso «non verificato» (per esempio Galleria Doria Pamphilj) l'avviso è visibile.
6. [ ] «Indicazioni» apre Google Maps sul luogo giusto; un link «Fonte» apre il sito ufficiale.
7. [ ] La mappa si sposta con un dito e si ingrandisce con due; le tappe sono numerate.
8. [ ] «La mia posizione»: il telefono chiede il permesso; se accetti compare il punto, se rifiuti l'app continua a funzionare.

**Lingua, salvataggio, condivisione**
9. [ ] Passa all'inglese e torna all'italiano: cambiano tutti i testi, anche nelle schede.
10. [ ] Salva il viaggio, chiudi del tutto il browser, riaprilo: il viaggio c'è ancora.
11. [ ] «Condividi il viaggio» e invia il link a un altro telefono: si apre lo stesso itinerario.
12. [ ] «Segnala un errore» apre l'app di posta con l'indirizzo e l'oggetto già compilati (non serve inviare).

**App installata e offline**
13. [ ] Installa l'app: iPhone → Condividi → «Aggiungi alla schermata Home»; Android → menu ⋮ → «Installa app» o «Aggiungi a schermata Home». L'icona VIVI Roma compare e l'app si apre a schermo intero.
14. [ ] Apri dall'icona il viaggio salvato, poi attiva la modalità aereo e chiudi e riapri l'app: il viaggio e le schede già viste si aprono, e la mappa mostra le zone già viste o un avviso chiaro.
15. [ ] Disattiva la modalità aereo: l'app torna a funzionare normalmente.

**Pagine legali e pulizia**
16. [ ] Dal piè di pagina apri «Privacy», «Termini d'uso» e «Crediti»: privacy e termini mostrano il riquadro «Bozza».
17. [ ] Impostazioni › «Cancella tutti i dati»: i viaggi salvati spariscono.

**Solo dopo il cambio di produzione, su un telefono che aveva aperto la vecchia versione**
18. [ ] Apri `https://vivi-roma.pages.dev/`, poi chiudi e riapri: compare la nuova grafica (al massimo dopo due aperture). Se c'erano viaggi salvati con la vecchia versione, annota se sono ancora visibili.

La guida dettagliata resta in `docs/checklist-dispositivi.md`.
