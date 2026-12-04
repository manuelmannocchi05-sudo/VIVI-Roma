/* VIVI Roma — pagine dei luoghi per i motori di ricerca, robots.txt, sitemap.xml e metadati assoluti.
   Gira durante la pubblicazione (tools/cf-dist.mjs) e scrive solo dentro dist/: l'app non cambia.
   Le pagine sono statiche (nessuno script): nome, foto con crediti, racconto, curiosità, consiglio,
   informazioni pratiche con data di verifica e fonte, link utili e invito a creare l'itinerario.
   Indirizzi:  /luoghi/<id>/  (italiano)   /en/places/<id>/  (inglese)   /luoghi/  /en/places/  (elenchi)
   tools/seo.config.json decide:
   - siteUrl: indirizzo definitivo. Vuoto = niente canonical, hreflang, og:url, sitemap (servono indirizzi assoluti).
   - indexable: false = noindex su ogni pagina e robots.txt che blocca tutto (anteprime e prima del lancio). */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {PLACES} from "../js/data/places.js";
import {PHOTOS} from "../js/data/photos.js";
import {STORIES as ST_IT} from "../js/data/stories-it.js";
import {STORIES as ST_EN} from "../js/data/stories-en.js";
import {loadLang,setLang,t,placeText,placeGloss,areaText,answerLabel} from "../js/i18n.js";

const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
export const readConfig=()=>JSON.parse(fs.readFileSync(path.join(ROOT,"tools/seo.config.json"),"utf8"));
const esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const clip=(s,n)=>{s=String(s||"").replace(/\s+/g," ").trim();return s.length<=n?s:s.slice(0,s.lastIndexOf(" ",n-1)).replace(/[,;:.]$/,"")+"…";};
const OFFICIAL_HOSTS=["colosseo.it","museivaticani.va","arapacis.it","museicapitolini.org","mercatiditraiano.it","museivillatorlonia.it","centralemontemartini.org","villafarnesina.it"];
const officialSite=p=>{if(p.site)return p.site;try{const u=new URL(p.source),h=u.hostname.replace(/^www\./,"");return OFFICIAL_HOSTS.includes(h)?u.origin+"/":null;}catch(e){return null;}};
const CATS=["history","art","hidden","romantic","nature","food","religious","local","night","family"];
const catOf=p=>{const c=p.cats.find(x=>CATS.includes(x));return c?answerLabel("interests",c):p.cats.includes("iconic")?t("why.must"):"";};
const fmtDate=(d,lang)=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d||"");if(!m)return "";
  return lang==="en"?new Date(Date.UTC(+m[1],+m[2]-1,+m[3])).toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}):m[3]+"/"+m[2]+"/"+m[1];};
const PATHS={it:{list:"/luoghi/",place:id=>"/luoghi/"+id+"/"},en:{list:"/en/places/",place:id=>"/en/places/"+id+"/"}};
const L={
  it:{title:n=>n.length>34?n+" a Roma | VIVI Roma":n+" a Roma: storia, orari e consigli | VIVI Roma",listTitle:"I luoghi di VIVI Roma: monumenti, quartieri, musei e giardini",
      listDesc:"Tutti i luoghi degli itinerari di VIVI Roma, con storia, curiosità e informazioni pratiche verificate.",listH1:"I luoghi di Roma",
      listLead:"Monumenti, quartieri, musei, chiese e giardini che compongono gli itinerari di VIVI Roma.",
      home:"Home",places:"Luoghi",story:"La storia",gem:"La chicca di VIVI",tip:"Il consiglio di VIVI",practical:"Informazioni pratiche",
      visit:"Durata della visita",entry:"Ingresso",hours:"Orari",tickets:"Biglietti",booking:"Prenotazione",closed:"Chiusura",when:"Momento ideale",
      verified:(d,s)=>"Informazioni verificate il "+d+" sulla <a href=\""+s+"\" rel=\"noopener\">fonte ufficiale</a>. Possono cambiare: ricontrolla prima di andare.",
      notVerified:"Orari e prezzi non verificati da VIVI Roma: controlla le fonti ufficiali prima di andare.",
      publicSpace:"Spazio pubblico, sempre accessibile: non servono biglietti.",links:"Link utili",dir:"Indicazioni (Google Maps)",
      site:"Sito ufficiale",wiki:"Wikipedia",osm:"OpenStreetMap",cta:"Crea il tuo itinerario a Roma",ctaText:"Rispondi a poche domande: VIVI Roma ti propone un itinerario su misura, con mappa e schede dei luoghi.",
      photo:"Foto",credits:"Crediti e licenze",privacy:"Privacy",terms:"Termini d'uso",other:"English",otherLang:"en",about:"circa "},
  en:{title:n=>n.length>30?n+", Rome | VIVI Roma":n+", Rome: history, opening hours and tips | VIVI Roma",listTitle:"VIVI Roma places: monuments, neighbourhoods, museums and gardens",
      listDesc:"Every place in VIVI Roma itineraries, with history, curiosities and checked practical information.",listH1:"Places in Rome",
      listLead:"Monuments, neighbourhoods, museums, churches and gardens that make up VIVI Roma itineraries.",
      home:"Home",places:"Places",story:"The story",gem:"VIVI's hidden gem",tip:"VIVI's tip",practical:"Practical information",
      visit:"Visit length",entry:"Entry",hours:"Opening hours",tickets:"Tickets",booking:"Booking",closed:"Closed",when:"Best time",
      verified:(d,s)=>"Information checked on "+d+" against the <a href=\""+s+"\" rel=\"noopener\">official source</a>. It may change: check again before you go.",
      notVerified:"Opening hours and prices not checked by VIVI Roma: please check official sources before you go.",
      publicSpace:"Public space, always open: no ticket needed.",links:"Useful links",dir:"Directions (Google Maps)",
      site:"Official website",wiki:"Wikipedia (Italian)",osm:"OpenStreetMap",cta:"Create your Rome itinerary",ctaText:"Answer a few questions and VIVI Roma suggests a tailor-made itinerary, with a map and place guides.",
      photo:"Photo",credits:"Credits and licences",privacy:"Privacy",terms:"Terms of use",other:"Italiano",otherLang:"it",about:"about "}
};
const cssHref=()=>"/css/luogo.css?v="+crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT,"css/luogo.css"))).digest("hex").slice(0,10);
const ICON_LINK=()=>{const m=fs.readFileSync(path.join(ROOT,"index.html"),"utf8").match(/<link rel="icon"[^>]*>/);return m?m[0]:"";};
const imgTag=(ph,alt,sizes,eager)=>ph?'<img src="/'+ph.base+"-"+ph.w[0]+'.webp" srcset="'+ph.w.map(w=>"/"+ph.base+"-"+w+".webp "+w+"w").join(", ")+'" sizes="'+sizes+'" width="'+ph.w[ph.w.length-1]+'" height="'+Math.round(ph.w[ph.w.length-1]/ph.ratio)+'" alt="'+esc(alt)+'"'+(eager?' fetchpriority="high"':' loading="lazy"')+' decoding="async">':"";
const credit=ph=>ph?'<a href="'+esc(ph.source)+'" rel="noopener">'+esc(ph.author)+"</a>, "+(ph.licenseUrl?'<a href="'+esc(ph.licenseUrl)+'" rel="noopener license">'+esc(ph.license)+"</a>":esc(ph.license))+", Wikimedia Commons":"";

function head({lang,title,desc,canonPath,altPath,image,cfg,jsonld}){
  const abs=p=>cfg.siteUrl?cfg.siteUrl.replace(/\/$/,"")+p:"";
  const other=L[lang].otherLang;
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${cfg.indexable?"":'<meta name="robots" content="noindex">\n'}${cfg.siteUrl?`<link rel="canonical" href="${abs(canonPath)}">
<link rel="alternate" hreflang="${lang}" href="${abs(canonPath)}">
<link rel="alternate" hreflang="${other}" href="${abs(altPath)}">
<link rel="alternate" hreflang="x-default" href="${abs(lang==="it"?canonPath:altPath)}">
<meta property="og:url" content="${abs(canonPath)}">
`:""}<meta name="theme-color" content="#003440">
<meta property="og:type" content="article">
<meta property="og:site_name" content="VIVI Roma">
<meta property="og:locale" content="${lang==="it"?"it_IT":"en_GB"}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
${image?`<meta property="og:image" content="${cfg.siteUrl?abs(image):image}">
<meta name="twitter:card" content="summary_large_image">
`:""}${ICON_LINK()}
<link rel="stylesheet" href="${cssHref()}">
${jsonld?`<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g,"\\u003c")}</script>
`:""}</head>`;
}
function foot(lang){const x=L[lang];
  return `<footer class="lg-foot"><p>© VIVI Roma · <a href="/crediti.html">${x.credits}</a> · <a href="/privacy.html${lang==="en"?"#en":""}">${x.privacy}</a> · <a href="/termini.html${lang==="en"?"#en":""}">${x.terms}</a></p></footer>`;}

function placePage(p,lang,cfg){
  const x=L[lang],ph=PHOTOS[p.id],st=(lang==="en"?ST_EN:ST_IT)[p.id]||[];
  const desc=placeText(p.desc),gloss=placeGloss(p),cat=catOf(p);
  const canon=PATHS[lang].place(p.id),alt=PATHS[x.otherLang].place(p.id);
  const abs=q=>cfg.siteUrl?cfg.siteUrl.replace(/\/$/,"")+q:q;
  const img=ph?"/"+ph.base+"-"+ph.w[Math.min(1,ph.w.length-1)]+".webp":"/img/og/vivi-roma-1200x630.jpg";
  const ld={"@context":"https://schema.org","@type":"TouristAttraction",name:p.name,description:desc,inLanguage:lang,
    geo:{"@type":"GeoCoordinates",latitude:p.lat,longitude:p.lng},address:{"@type":"PostalAddress",addressLocality:"Roma",addressRegion:"RM",addressCountry:"IT"},
    isAccessibleForFree:p.fee==="free",...(p.public?{publicAccess:true}:{}),...(cfg.siteUrl?{url:abs(canon),image:abs(img)}:{})};
  const crumbs=cfg.siteUrl?{"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:[
    {"@type":"ListItem",position:1,name:x.home,item:abs("/")},{"@type":"ListItem",position:2,name:x.places,item:abs(PATHS[lang].list)},{"@type":"ListItem",position:3,name:p.name,item:abs(canon)}]}:null;
  const row=(k,v)=>v?`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`:"";
  const bk=p.booking?t("fact.book."+p.booking):"";
  const verify=p.source&&p.checked?x.verified(fmtDate(p.checked,lang),esc(p.source)):p.public?esc(x.publicSpace):esc(x.notVerified);
  const site=officialSite(p);
  const links=[`<li><a href="https://www.google.com/maps/dir/?api=1&amp;destination=${p.lat},${p.lng}&amp;hl=${lang}" rel="noopener">${x.dir}</a></li>`,
    site?`<li><a href="${esc(site)}" rel="noopener">${x.site}</a></li>`:"",
    p.wiki?`<li><a href="https://it.wikipedia.org/wiki/${encodeURIComponent(p.wiki)}" hreflang="it" rel="noopener">${x.wiki}</a></li>`:"",
    `<li><a href="https://www.openstreetmap.org/?mlat=${p.lat}&amp;mlon=${p.lng}#map=17/${p.lat}/${p.lng}" rel="noopener">${x.osm}</a></li>`].join("");
  return head({lang,title:x.title(p.name),desc:clip(desc+(st[0]?" "+st[0]:""),155),canonPath:canon,altPath:alt,image:img,cfg,jsonld:crumbs?[ld,crumbs]:ld})+`
<body>
<header class="lg-top"><a class="lg-brand" href="/${lang==="en"?"?lang=en":""}">VIVI <i>Roma</i></a><a class="lg-lang" href="${alt}" hreflang="${x.otherLang}" lang="${x.otherLang}">${x.other}</a></header>
<main class="lg-main">
<nav class="lg-crumbs" aria-label="breadcrumb"><a href="/${lang==="en"?"?lang=en":""}">${x.home}</a> › <a href="${PATHS[lang].list}">${x.places}</a> › <span aria-current="page">${esc(p.name)}</span></nav>
<article>
<figure class="lg-hero">${imgTag(ph,p.name+(lang==="en"?", Rome":", Roma"),"(min-width: 760px) 720px, 100vw",true)}${ph?`<figcaption>${x.photo}: ${credit(ph)}</figcaption>`:""}</figure>
<p class="lg-kicker">${esc(areaText(p.area))}${cat?" · "+esc(cat):""}</p>
<h1 lang="it">${esc(p.name)}</h1>
${gloss?`<p class="lg-gloss">${esc(gloss)}</p>`:""}
<p class="lg-lead">${esc(desc)}</p>
${st.length?`<section><h2>${x.story}</h2>${st.map(s=>`<p>${esc(s)}</p>`).join("")}</section>`:""}
${p.chicca?`<section class="lg-box lg-gem"><h2>${x.gem}</h2><p>${esc(placeText(p.chicca))}</p></section>`:""}
${p.consiglio?`<section class="lg-box"><h2>${x.tip}</h2><p>${esc(placeText(p.consiglio))}</p></section>`:""}
<section><h2>${x.practical}</h2><dl class="lg-dl">
${row(x.visit,x.about+p.time)}${row(x.entry,t("fee."+p.fee))}${row(x.hours,placeText(p.hours||p.hoursNote))}${row(x.closed,placeText(p.closed))}${row(x.tickets,placeText(p.cost))}${row(x.booking,placeText(p.bookingNote)||bk)}${row(x.when,placeText(p.when))}
</dl><p class="lg-note">${verify}</p></section>
<section><h2>${x.links}</h2><ul class="lg-links">${links}</ul></section>
</article>
<aside class="lg-cta"><h2>${x.cta}</h2><p>${x.ctaText}</p><a class="lg-btn" href="/${lang==="en"?"?lang=en":""}#crea">${x.cta}</a></aside>
</main>
${foot(lang)}
</body>
</html>
`;
}
function listPage(lang,cfg){
  const x=L[lang],canon=PATHS[lang].list,alt=PATHS[x.otherLang].list;
  const groups={};for(const p of PLACES)(groups[areaText(p.area)]=groups[areaText(p.area)]||[]).push(p);
  const ld={"@context":"https://schema.org","@type":"ItemList",name:x.listH1,itemListElement:PLACES.map((p,i)=>({"@type":"ListItem",position:i+1,name:p.name,...(cfg.siteUrl?{url:cfg.siteUrl.replace(/\/$/,"")+PATHS[lang].place(p.id)}:{})}))};
  return head({lang,title:x.listTitle,desc:x.listDesc,canonPath:canon,altPath:alt,image:"/img/og/vivi-roma-1200x630.jpg",cfg,jsonld:ld})+`
<body>
<header class="lg-top"><a class="lg-brand" href="/${lang==="en"?"?lang=en":""}">VIVI <i>Roma</i></a><a class="lg-lang" href="${alt}" hreflang="${x.otherLang}" lang="${x.otherLang}">${x.other}</a></header>
<main class="lg-main lg-wide">
<h1>${x.listH1}</h1><p class="lg-lead">${x.listLead}</p>
${Object.keys(groups).sort((a,b)=>a.localeCompare(b,lang)).map(g=>`<section><h2>${esc(g)}</h2><ul class="lg-grid">${groups[g].map(p=>`<li><a href="${PATHS[lang].place(p.id)}">${imgTag(PHOTOS[p.id],"","(min-width: 760px) 240px, 45vw",false)}<span lang="it">${esc(p.name)}</span></a></li>`).join("")}</ul></section>`).join("\n")}
<aside class="lg-cta"><h2>${x.cta}</h2><p>${x.ctaText}</p><a class="lg-btn" href="/${lang==="en"?"?lang=en":""}#crea">${x.cta}</a></aside>
</main>
${foot(lang)}
</body>
</html>
`;
}
function sitemap(cfg){
  const b=cfg.siteUrl.replace(/\/$/,""),u=(loc,alts)=>`<url><loc>${b}${loc}</loc>${(alts||[]).map(([l,h])=>`<xhtml:link rel="alternate" hreflang="${l}" href="${b}${h}"/>`).join("")}</url>`;
  const rows=[u("/"),u("/crediti.html"),u("/privacy.html"),u("/termini.html"),
    u(PATHS.it.list,[["it",PATHS.it.list],["en",PATHS.en.list]]),u(PATHS.en.list,[["it",PATHS.it.list],["en",PATHS.en.list]])];
  for(const p of PLACES){const a=[["it",PATHS.it.place(p.id)],["en",PATHS.en.place(p.id)]];rows.push(u(PATHS.it.place(p.id),a),u(PATHS.en.place(p.id),a));}
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rows.join("\n")}\n</urlset>\n`;
}
/* Metadati assoluti per la home (canonical, og:url, og:image, dati strutturati) e noindex prima del lancio. */
export function homeMeta(html,cfg){
  let tags="";
  if(cfg.siteUrl){const b=cfg.siteUrl.replace(/\/$/,"");
    tags+=`<link rel="canonical" href="${b}/">\n<meta property="og:url" content="${b}/">\n<meta property="og:image" content="${b}/img/og/vivi-roma-1200x630.jpg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n`;
    tags+=`<script type="application/ld+json">${JSON.stringify({"@context":"https://schema.org","@type":"WebSite",name:"VIVI Roma",url:b+"/",inLanguage:["it","en"]})}</script>\n`;}
  if(!cfg.indexable)tags+='<meta name="robots" content="noindex">\n';
  return tags?html.replace("</head>",tags+"</head>"):html;
}
export async function buildSeo(outDir,cfg=readConfig()){
  if(cfg.siteUrl&&!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(cfg.siteUrl.replace(/\/$/,"")))throw new Error("seo.config.json: siteUrl non valido");
  await loadLang("en");
  const write=(rel,s)=>{const f=path.join(outDir,rel);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,s);};
  let n=0;
  for(const lang of ["it","en"]){
    setLang(lang);
    write(PATHS[lang].list+"index.html",listPage(lang,cfg));n++;
    for(const p of PLACES){write(PATHS[lang].place(p.id)+"index.html",placePage(p,lang,cfg));n++;}
  }
  setLang("it");
  write("robots.txt",cfg.indexable&&cfg.siteUrl?`User-agent: *\nAllow: /\n\nSitemap: ${cfg.siteUrl.replace(/\/$/,"")}/sitemap.xml\n`:"User-agent: *\nDisallow: /\n");
  if(cfg.siteUrl)write("sitemap.xml",sitemap(cfg));
  for(const f of ["index.html","crediti.html","privacy.html","termini.html"]){const p=path.join(outDir,f);if(fs.existsSync(p))fs.writeFileSync(p,homeMeta(fs.readFileSync(p,"utf8"),f==="index.html"?cfg:{...cfg,siteUrl:""}));}
  return n;
}
