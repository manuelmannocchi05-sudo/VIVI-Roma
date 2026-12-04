# protomaps-leaflet 5.1.0

File: `protomaps-leaflet.js`, copia (con una modifica locale, descritta in fondo) di `dist/protomaps-leaflet.js` del pacchetto npm `protomaps-leaflet@5.1.0`.
Licenza: BSD 3-Clause, Protomaps LLC (vedi `LICENSE`).

Il file include, già raccolte dall'autore, queste librerie con le rispettive licenze (dichiarate su npm):

| Libreria | Licenza |
|---|---|
| @protomaps/basemaps | BSD-3-Clause |
| pmtiles | BSD-3-Clause |
| @mapbox/vector-tile | BSD-3-Clause |
| pbf | BSD-3-Clause |
| @mapbox/point-geometry | ISC |
| quickselect | ISC |
| potpack | ISC |
| color2k | MIT |
| rbush | MIT |

Tutte permettono la ridistribuzione, anche commerciale, a condizione di mantenere gli avvisi di copyright.
I testi completi delle licenze delle librerie incluse sono in `THIRD-PARTY-LICENSES.txt`.

## Modifica locale

Nel file `protomaps-leaflet.js` il limite dei tasselli con etichette tenuti in memoria (`maxLabeledTiles`) è portato da 16 a 64.
Con 16, dopo un cambio di giornata su schermi grandi (tablet), il ricalcolo delle etichette poteva rincorrersi tra i tasselli e tenere occupata la pagina.
