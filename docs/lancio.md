# VIVI Roma — passaggi per il lancio pubblico

Aggiornato il 4 dicembre 2026 (ramo `design-vivi-petrolio`). Il rapporto completo di idoneità al lancio è nel documento condiviso in chat.

## Interruttori da azionare solo con l'autorizzazione del titolare

1. **Dominio definitivo e indicizzazione** — `tools/seo.config.json`:
   - `siteUrl`: indirizzo definitivo in https (es. `https://www.esempio.it`), senza barra finale;
   - `indexable`: `true` solo al lancio.
   Finché `indexable` è `false`, la pubblicazione scrive `noindex` su tutte le pagine e un `robots.txt` che blocca i motori di ricerca. Con `siteUrl` impostato la build aggiunge canonical, hreflang, `og:url`, immagine di condivisione assoluta, dati strutturati e `sitemap.xml`.
2. **Analytics** — `js/metrics-config.js` (spento). Prima di accenderlo: aggiornare `privacy.html` e aggiungere `https://static.cloudflareinsights.com` a `script-src` e `https://cloudflareinsights.com` a `connect-src` in `tools/stamp.mjs` (funzione `cspValue`).
3. **Privacy e termini** — completare le parti tra parentesi quadre in `privacy.html` e `termini.html` (titolare, conservazione delle email, minori, foro competente) e farle rivedere da un professionista; poi togliere i riquadri «Bozza».

## Pubblicazione

- Procedura completa (ramo di produzione, dominio, SEO, rollback, prova sul telefono): `docs/pubblicazione.md`.

- `node tools/stamp.mjs` dopo ogni modifica (versioni dei file, service worker, impronte della Content-Security-Policy in `_headers`).
- Cloudflare Pages: comando di build `node tools/cf-dist.mjs`, cartella `dist` (genera anche le 156 pagine dei luoghi, `robots.txt` e `sitemap.xml`).

## Contenuti

- Racconti dei luoghi: `js/data/stories-it.js` e `stories-en.js`, scritti con `tools/content/apply.mjs` a partire dalle schede `tools/content/luoghi/*.json`.
- Orari e prezzi: campi di `js/data/places.js` con `source` e `checked`. Le informazioni non verificabili sono elencate in `UNVERIFIED` (`stories-it.js`).
- Ricontrollare orari e prezzi poco prima del lancio e poi almeno una volta al mese (cambi stagionali di orario, tariffe dal 1° gennaio).
