# VIVI Roma — Strategia SEO: dal dominio gratuito a un dominio personalizzato

Decisione del titolare (4/12/2026): la prima versione esce su **https://vivi-roma.pages.dev**, piano gratuito, senza dominio acquistato. Questo documento serve a passare un giorno a un dominio proprio senza perdere il posizionamento. Nessun passaggio qui sotto va eseguito senza l'autorizzazione del titolare.

## 1. Cosa è già predisposto

- `tools/seo.config.json`: `siteUrl` = `https://vivi-roma.pages.dev`, `indexable` = `false`.
- Ogni pagina ha già il `canonical` assoluto verso `vivi-roma.pages.dev`, gli `hreflang` it/en/x-default, `og:url` e i dati strutturati con indirizzi assoluti. La `sitemap.xml` (160 indirizzi) è già generata.
- Finché `indexable` è `false`: `noindex` su ogni pagina e `robots.txt` con `Disallow: /`. Le anteprime dei rami hanno in più l'intestazione `X-Robots-Tag: noindex` che Cloudflare aggiunge da sé, e il loro `canonical` punta all'indirizzo pubblico: non fanno concorrenza alla produzione.

## 2. Regole che proteggono il posizionamento fin da oggi

1. **I percorsi non cambiano mai**: `/luoghi/<id>/`, `/en/places/<id>/`, `/luoghi/`, `/en/places/`, `/crediti.html`, `/privacy.html`, `/termini.html`. Al cambio di dominio cambia solo la parte `https://…`, così ogni pagina ha un corrispondente esatto.
2. Gli identificativi dei luoghi (`colosseo`, `trionfale`…) non vanno rinominati. Se un luogo viene tolto, la sua pagina va reindirizzata a quella più vicina, non lasciata in 404.
3. Nei profili social, nei biglietti e nei QR stampati si usa l'indirizzo pubblico, non quelli delle anteprime.
4. Un solo cambiamento alla volta: il cambio di dominio non va fatto insieme a un restyling o a una modifica dei percorsi.

## 3. All'accensione dell'indicizzazione su vivi-roma.pages.dev

1. `indexable: true` in `tools/seo.config.json`, `node tools/stamp.mjs`, test, commit sul ramo di produzione.
2. Verifica: `robots.txt` con `Allow: /` e riga `Sitemap:`, nessun `noindex` nella home.
3. **Google Search Console**: con un dominio `pages.dev` non si può usare la verifica via DNS. Si crea una proprietà «Prefisso URL» `https://vivi-roma.pages.dev/` e la si verifica con il **tag HTML**: il titolare mi manda il codice di verifica (non è segreto, finisce nella pagina pubblica) e lo inserisco io nella home. Poi Sitemap → `sitemap.xml`.
4. **Bing Webmaster Tools**: importazione da Search Console.
5. Questa proprietà va conservata anche dopo il cambio di dominio: serve per lo strumento di cambio indirizzo.

## 4. Il giorno del passaggio al dominio personalizzato

Prima: dominio acquistato dal titolare, Search Console del vecchio indirizzo verificata da qualche settimana, sito stabile.

1. **Collegare il dominio** in Cloudflare → `vivi-roma` → Custom domains e attendere lo stato «Active» (procedura in `docs/pubblicazione.md`, sezione 2). Per qualche ora il sito risponde su entrambi gli indirizzi: è normale.
2. **Spostare i riferimenti**: `siteUrl` = nuovo dominio (con `https://`, senza barra finale), `indexable` resta `true`; `node tools/stamp.mjs`, test, deploy. Da qui `canonical`, `hreflang`, `og:url`, dati strutturati e sitemap indicano il nuovo dominio.
3. **Reindirizzamento 301 permanente** da `vivi-roma.pages.dev` al nuovo dominio, con Cloudflare **Bulk Redirects** (gratuito):
   - lista di reindirizzamento con origine `vivi-roma.pages.dev` e destinazione `https://www.nuovodominio.it` (destinazione con `https://`);
   - stato **301**; attivare **Preserve query string**, **Subpath matching** e **Preserve path suffix**, così `/luoghi/colosseo/` porta a `/luoghi/colosseo/` sul nuovo dominio;
   - **non** attivare «Include subdomains»: altrimenti anche le anteprime dei rami (`<ramo>.vivi-roma.pages.dev`) verrebbero reindirizzate e non si potrebbero più provare le modifiche;
   - poi Bulk Redirects → Create Bulk Redirects → scegliere la lista → Save and Deploy.
4. **Controllo a campione** (dal computer, con `curl -I`):
   - `https://vivi-roma.pages.dev/` → `301` con `location: https://www.nuovodominio.it/`;
   - `https://vivi-roma.pages.dev/en/places/colosseo/` → `301` verso lo stesso percorso sul nuovo dominio, in un solo salto;
   - il nuovo dominio risponde `200` e non contiene `noindex`.
5. **Search Console**:
   - verificare il nuovo dominio come proprietà «Dominio» (record TXT nel DNS);
   - nella proprietà del vecchio indirizzo: Impostazioni → **Cambio di indirizzo** → scegliere la nuova proprietà;
   - inviare la sitemap del nuovo dominio;
   - non fare altri spostamenti a catena nei mesi successivi.
6. **Bing**: strumento «Site Move» in Bing Webmaster Tools.
7. **Tenere il reindirizzamento per sempre** (Google indica come minimo 180 giorni e consiglia almeno un anno): costa zero e salva i link esterni già pubblicati.
8. Aggiornare i link nei profili social, nelle schede Google e ovunque sia citato il vecchio indirizzo.

## 5. Effetti sugli utenti dell'app installata

- **Navigazione**: il service worker chiede sempre prima la pagina alla rete. Con il 301 attivo, chi apre il vecchio indirizzo viene portato al nuovo dominio; senza rete vede ancora la copia salvata sul vecchio indirizzo.
- **Viaggi salvati**: restano legati all'indirizzo su cui sono stati salvati. Il browser non li sposta da `vivi-roma.pages.dev` al nuovo dominio, quindi sul nuovo indirizzo l'utente non li ritrova.
  - Prima del passaggio si avvisano gli utenti di usare «Condividi il viaggio», che porta l'itinerario in un link apribile sul nuovo dominio.
  - Un trasferimento automatico sarebbe una funzione nuova: non è prevista ora e andrebbe decisa a parte.
- **Icona sulla schermata Home**: punta al vecchio indirizzo. Funziona grazie al reindirizzamento, ma conviene invitare a reinstallare l'app dal nuovo dominio.

## 6. Ritorno indietro

Se il nuovo dominio dà problemi nei primi giorni: disattivare la regola di Bulk Redirects, rimettere `siteUrl` = `https://vivi-roma.pages.dev` e ripubblicare. Nella proprietà del vecchio indirizzo di Search Console si può annullare il cambio di indirizzo. Il sito torna sul vecchio indirizzo senza perdere le pagine.
