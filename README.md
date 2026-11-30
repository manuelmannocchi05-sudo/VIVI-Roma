# VIVI Roma — prototipi «Cinematic»

Ramo **indipendente** dall'applicazione: contiene solo tre prototipi interattivi della schermata dell'itinerario,
da provare prima di scegliere il concept da integrare. Non ha storia in comune con `main`, `restyling-premium`
o `design-vivi-app` e non va unito a nessun ramo.

- `site/index.html` — pagina iniziale per scegliere il concept
- `site/concept-a.html` — Concept A · Il Film
- `site/concept-b.html` — Concept B · La città viva
- `site/concept-c.html` — Concept C · Le Storie

Dati: un itinerario reale generato dal motore di VIVI Roma (coppia, 3 giorni, 12 tappe), foto dell'app con licenze
verificate e crediti visibili, mappa © OpenStreetMap (stile Protomaps). Le linee tra le tappe sono tratti in linea
d'aria, non percorsi a piedi.

Nessun service worker (i prototipi rimuovono quelli eventualmente registrati sul loro indirizzo), nessuna misurazione,
pagine escluse dai motori di ricerca (`noindex`, `robots.txt`).

Build su Cloudflare Pages: stesso comando del progetto, `node tools/cf-dist.mjs`, cartella `dist`.
Prova in locale: `node tools/cf-dist.mjs && python3 -m http.server -d dist 8000`.
