/* File calendario: formato, caratteri speciali, righe corte, giorni interi. */
import {test} from "node:test";
import assert from "node:assert/strict";
import {tripIcs} from "../js/ics.js";
const ev=[{date:"2026-12-31",next:"2027-01-01",title:"VIVI Roma · Giorno 1",text:"1. Pantheon\n2. Città; caffè, "+"è".repeat(120),url:"https://x.org/#itinerario=1.abc"}];
test("calendario: evento di un giorno intero, testo protetto, righe entro 75 byte",()=>{
  const s=tripIcs(ev,{id:"t1",now:new Date("2026-12-29T12:00:00Z")});
  assert.ok(s.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")&&s.endsWith("END:VCALENDAR\r\n"));
  assert.match(s,/DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101/);
  assert.match(s,/DTSTAMP:20261229T120000Z/);assert.match(s,/UID:t1-1@vivi-roma/);
  for(const l of s.split("\r\n"))assert.ok(Buffer.byteLength(l)<=75,l);
  const un=s.replace(/\r\n /g,"");
  assert.ok(un.includes("DESCRIPTION:1. Pantheon\\n2. Città\\; caffè\\, "+"è".repeat(120)));
  assert.doesNotMatch(s.replace(/\r\n/g,""),/[\r\n]/);
});
