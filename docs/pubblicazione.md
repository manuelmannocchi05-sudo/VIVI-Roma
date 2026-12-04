# VIVI Roma — Procedura di pubblicazione

Aggiornato il 4 dicembre 2026.

**Decisioni del titolare (4/12/2026):** lancio a costo zero su `https://vivi-roma.pages.dev` (piano gratuito Cloudflare), produzione dal ramo `design-vivi-petrolio`, nessun dominio acquistato, nessuna pubblicazione sugli store, Analytics spenti, privacy e termini in bozza fino alla revisione. Il dominio personalizzato è rimandato: le sezioni 2 e 3 valgono per quel momento, insieme a `docs/migrazione-seo.md`. Per il lancio sul dominio gratuito basta impostare `indexable: true`, perché `siteUrl` è già `https://vivi-roma.pages.dev`. Ogni passaggio qui sotto modifica la produzione o la configurazione di Cloudflare: **va eseguito solo con l'autorizzazione del titolare**.

## 1. Quale ramo va in produzione oggi (verificato il 4/12/2026)

- `https://vivi-roma.pages.dev` (produzione Cloudflare Pages) serve il ramo **`restyling-premium`** (commit `f9fc776`, `style.css?v=4c946d352f`, identico al file del ramo). È la sola risposta senza l'intestazione `X-Robots-Tag: noindex` che Cloudflare aggiunge alle anteprime.
- `design-vivi-petrolio` è un ramo di **anteprima**: `https://design-vivi-petrolio.vivi-roma.pages.dev`.
- `main` non è pubblicato da Cloudflare: alimenta solo il vecchio GitHub Pages (ultimo rilascio 29/10/2026).

Per pubblicare la versione `design-vivi-petrolio` ci sono due strade, entrambe da autorizzare:

| Strada | Come | Pro | Contro |
|---|---|---|---|
| A. Cambiare il ramo di produzione | Cloudflare → Workers & Pages → `vivi-roma` → Settings → Builds & deployments → Production branch → `design-vivi-petrolio` | Nessun merge; `restyling-premium` resta intatto come riserva | Il nome del ramo di produzione è poco parlante |
| B. Merge in `restyling-premium` | Pull request `design-vivi-petrolio` → `restyling-premium` | La configurazione di Cloudflare non cambia | Richiede un merge; `restyling-premium` perde la versione attuale (recuperabile da git) |

Consigliata la **A**: è reversibile con un clic e non tocca la storia dei rami.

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

## 5. Prova sul telefono — lista semplice

Da fare sull'indirizzo di anteprima prima del lancio e di nuovo sul dominio definitivo subito dopo. Circa 15 minuti per telefono. Segna ✅ o ❌; per ogni ❌ manda uno screenshot con modello di telefono e numero del punto.

**iPhone (Safari)** e **Android (Chrome)**:

1. [ ] La pagina si apre in meno di 3 secondi e la copertina è completa.
2. [ ] Fai il quiz (coppia, 2 giorni): l'itinerario compare con orari e luoghi.
3. [ ] Apri una scheda luogo: foto, racconto, orari, fonte e «Indicazioni» funzionano.
4. [ ] Apri la mappa: si sposta con un dito e si ingrandisce con due.
5. [ ] Cambia lingua in inglese e torna all'italiano: i testi cambiano tutti.
6. [ ] Salva il viaggio, chiudi il browser, riaprilo: il viaggio c'è ancora.
7. [ ] Installa l'app: iPhone → Condividi → «Aggiungi alla schermata Home»; Android → menu ⋮ → «Installa app». L'icona compare e l'app si apre a schermo intero.
8. [ ] Modalità aereo: riapri l'app installata, il viaggio salvato e le schede già viste si aprono.
9. [ ] Condividi il viaggio: il link inviato a un altro telefono apre lo stesso itinerario.
10. [ ] Apri «Privacy», «Termini» e «Crediti» dal piè di pagina.

La guida completa e dettagliata resta in `docs/checklist-dispositivi.md`.
