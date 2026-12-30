/* VIVI Roma — visite guidate dei partner (affiliazione). SPENTO.
   Finché «id» è vuoto nell'app non compare nulla: nessun link, nessuna dicitura. Prima di accenderlo: docs/guadagno.md.
   Regole: il sito ufficiale del luogo viene sempre prima; ogni link è dichiarato come affiliato accanto al link; nessuno script
   né immagine del partner nelle pagine (solo un link, aperto se l'utente lo tocca); l'itinerario non dipende dalle commissioni. */
export const PARTNER={name:"GetYourGuide",id:""};
/* luogo → ricerca sul sito del partner [it,en] */
const QUERY={
  colosseo:["Colosseo visita guidata","Colosseum guided tour"],foropalatino:["Foro Romano e Palatino visita guidata","Roman Forum Palatine guided tour"],
  sanpietro:["Basilica di San Pietro cupola visita guidata","St Peter's Basilica dome guided tour"],
  galleriaborghese:["Galleria Borghese visita guidata","Borghese Gallery guided tour"],pantheon:["Pantheon Roma visita guidata","Pantheon Rome guided tour"],
  castel:["Castel Sant'Angelo visita guidata","Castel Sant'Angelo guided tour"],callisto:["Catacombe Roma visita guidata","Rome catacombs guided tour"],
  appia:["Via Appia Antica bici","Appian Way bike tour"],caracalla:["Terme di Caracalla visita guidata","Baths of Caracalla guided tour"],
  capitolini:["Musei Capitolini visita guidata","Capitoline Museums guided tour"],ghetto:["Ghetto ebraico Roma visita guidata","Rome Jewish Ghetto guided tour"],
  trastevere:["Trastevere tour gastronomico","Trastevere food tour"],testaccio:["Testaccio tour gastronomico","Testaccio food tour"],
  cappuccini:["Cripta dei Cappuccini visita guidata","Capuchin Crypt guided tour"]
};
export const cleanId=x=>/^[A-Za-z0-9]{4,20}$/.test(String(x||""))?String(x):"";
export function partnerUrl(placeId,lang="it",cfg=PARTNER){
  const id=cleanId(cfg.id),q=QUERY[placeId];if(!id||!q)return null;
  const u=new URL("https://www.getyourguide.com/"+(lang==="it"?"it-it/":"")+"s/");
  u.searchParams.set("q",q[lang==="it"?0:1]);u.searchParams.set("partner_id",id);
  return u.href;
}
export const PARTNER_PLACES=Object.keys(QUERY);
