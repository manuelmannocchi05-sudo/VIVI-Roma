/* VIVI Roma — file calendario (.ics, RFC 5545) del viaggio. Logica pura: un evento di un giorno intero per giornata,
   con le tappe in ordine. Nessun orario di arrivo inventato. Scaricato solo quando serve. */
const enc=new TextEncoder();
const esc=s=>String(s).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n");
/* righe di 75 byte al massimo, senza spezzare un carattere */
function fold(line){
  const out=[];let cur="",n=0,max=75;
  for(const ch of line){const b=enc.encode(ch).length;if(n+b>max){out.push(cur);cur="";n=0;max=74;}cur+=ch;n+=b;}
  out.push(cur);return out.join("\r\n ");
}
const compact=d=>d.replace(/-/g,"");
/* events: [{date,next,title,text,url}] · uid stabile: reimportando lo stesso viaggio l'evento si aggiorna invece di duplicarsi */
export function tripIcs(events,{id="viaggio",now=new Date()}={}){
  const stamp=now.toISOString().replace(/[-:]/g,"").replace(/\.\d+/,"");
  const l=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//VIVI Roma//Itinerario//IT","CALSCALE:GREGORIAN","METHOD:PUBLISH"];
  events.forEach((e,i)=>l.push("BEGIN:VEVENT","UID:"+id+"-"+(i+1)+"@vivi-roma","DTSTAMP:"+stamp,"DTSTART;VALUE=DATE:"+compact(e.date),"DTEND;VALUE=DATE:"+compact(e.next),
    "SUMMARY:"+esc(e.title),"DESCRIPTION:"+esc(e.text),"LOCATION:Roma","TRANSP:TRANSPARENT",...(e.url?["URL:"+e.url]:[]),"END:VEVENT"));
  l.push("END:VCALENDAR");
  return l.map(fold).join("\r\n")+"\r\n";
}
