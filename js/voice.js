/* VIVI Roma 2.0 — VIVI Voice (fase 3): motore di lettura delle audioguide con la sintesi vocale del dispositivo
   (Web Speech API, speechSynthesis). Nessun servizio esterno a pagamento, nessun audio registrato.

   Scelte dettate da come funziona davvero la sintesi vocale nei browser:
   - il testo si legge una frase alla volta: le frasi lunghe in un'unica lettura si interrompono su alcuni browser
     (Chrome con le voci online) e una frase è l'unità di avanzamento che possiamo misurare davvero;
   - «Pausa» ferma la lettura e ricorda la frase: «Riprendi» riparte dall'inizio di quella frase.
     speechSynthesis.pause() non è affidabile (su Android equivale ad annullare), quindi non lo usiamo;
   - la sintesi non dà una durata né una posizione al secondo: l'avanzamento è per capitoli e frasi,
     la durata è una stima dal numero di parole;
   - le voci «locali» (localService) funzionano senza rete; le altre usano un servizio online del browser:
     l'interfaccia lo dice prima di usarle;
   - se la pagina va in secondo piano o lo schermo si blocca, molti dispositivi fermano la lettura: il controllo
     periodico se ne accorge e la segna come interrotta, pronta a riprendere. */

export const WPM=150;                 /* parole al minuto a velocità 1 (stima prudente per italiano e inglese) */
export const RATES=[0.8,1,1.2,1.5];
const ABBR=/\b(?:d\.C|a\.C|S|Ss|St|Mr|Mrs|Dr|ca|c|ecc|etc|vs|p|pp|n)\.$/i;

export const supported=()=>typeof window!=="undefined"&&"speechSynthesis" in window&&typeof window.SpeechSynthesisUtterance!=="undefined";
export const words=s=>String(s||"").trim().split(/\s+/).filter(Boolean).length;
export const estimateMin=(n,rate=1)=>n/(WPM*rate);

/* Frasi: si divide dopo . ! ? … seguiti da spazio e da una maiuscola (o virgolette), senza spezzare abbreviazioni come «d.C.» */
export function sentences(text){
  const parts=String(text||"").replace(/\s+/g," ").trim().split(/(?<=[.!?…])\s+(?=[«"“'(A-ZÀ-ÖØ-Ý0-9])/);
  const out=[];
  for(const p of parts){
    if(out.length&&ABBR.test(out[out.length-1]))out[out.length-1]+=" "+p;
    else out.push(p);
  }
  return out.filter(Boolean);
}
/* Traccia di ascolto: capitoli con le loro frasi, e l'elenco piatto delle frasi con il capitolo di appartenenza */
export function buildTrack(chapters){
  const ch=chapters.map(([k,text],ci)=>({k,ci,sentences:sentences(text)}));
  const flat=[];ch.forEach(c=>{c.start=flat.length;c.sentences.forEach(s=>flat.push({c:c.ci,text:s}));c.end=flat.length;});
  const n=words(chapters.map(c=>c[1]).join(" "));
  return {chapters:ch,flat,words:n};
}
export const chapterOf=(track,i)=>track.flat[Math.max(0,Math.min(i,track.flat.length-1))].c;

/* Voci disponibili per una lingua: prima quelle del dispositivo (funzionano offline), poi le online */
export function voicesFor(list,lang){
  const pre=lang==="en"?"en":"it";
  return (list||[]).filter(v=>String(v.lang||"").toLowerCase().replace("_","-").startsWith(pre))
    .map(v=>({id:v.voiceURI||v.name,name:v.name,lang:v.lang,local:v.localService!==false,raw:v}))
    .sort((a,b)=>Number(b.local)-Number(a.local)||Number(/^(it-IT|en-GB|en-US)$/i.test(b.lang))-Number(/^(it-IT|en-GB|en-US)$/i.test(a.lang))||a.name.localeCompare(b.name));
}
export function loadVoices(synth=typeof window!=="undefined"?window.speechSynthesis:null,timeout=1500){
  return new Promise(res=>{
    if(!synth){res([]);return;}
    const now=synth.getVoices();if(now&&now.length){res(now);return;}
    let done=false;const fin=()=>{if(done)return;done=true;res(synth.getVoices()||[]);};
    try{synth.addEventListener("voiceschanged",fin,{once:true});}catch(e){synth.onvoiceschanged=fin;}
    setTimeout(fin,timeout);
  });
}

/* ---------- Il lettore ---------- */
export function createPlayer({synth=typeof window!=="undefined"?window.speechSynthesis:null,Utterance=typeof window!=="undefined"?window.SpeechSynthesisUtterance:null,onChange=()=>{},tick=1200}={}){
  let track=null,idx=0,playing=false,rate=1,voice=null,lang="it-IT",token=0,lastStart=0,timer=null,status="idle",ended=false;
  const emit=()=>onChange(api.state());
  function stopTimer(){if(timer){clearInterval(timer);timer=null;}}
  function watch(){
    stopTimer();
    /* la lettura si è fermata da sola (schermo bloccato, app in secondo piano, chiamata, altra app audio) */
    timer=setInterval(()=>{
      if(!playing)return stopTimer();
      if(synth&&!synth.speaking&&!synth.pending&&Date.now()-lastStart>tick*1.5){playing=false;status="interrupted";stopTimer();emit();}
    },tick);
  }
  function speakAt(i){
    if(!synth||!Utterance||!track)return;
    const my=++token;
    idx=i;ended=false;
    const s=track.flat[i];
    if(!s){playing=false;status="done";ended=true;stopTimer();emit();return;}
    const u=new Utterance(s.text);
    u.lang=lang;u.rate=rate;if(voice&&voice.raw)u.voice=voice.raw;
    u.onstart=()=>{if(my!==token)return;lastStart=Date.now();status="speaking";emit();};
    u.onend=()=>{if(my!==token||!playing)return;speakAt(idx+1);};
    u.onerror=e=>{if(my!==token)return;const err=e&&e.error;if(err==="interrupted"||err==="canceled")return;playing=false;status="error:"+(err||"unknown");stopTimer();emit();};
    lastStart=Date.now();
    synth.speak(u);
    emit();
  }
  function restart(i){
    token++;
    if(synth){try{synth.cancel();}catch(e){}}
    setTimeout(()=>{if(playing)speakAt(i);},60);   /* alcuni browser perdono la lettura chiesta subito dopo cancel() */
  }
  const api={
    load(t,{at=0,lang:l="it-IT"}={}){api.stop();track=t;lang=l;idx=Math.max(0,Math.min(at,t.flat.length-1));status="ready";ended=false;emit();},
    play(){if(!track)return;if(ended)idx=0;playing=true;status="starting";watch();restart(idx);},
    pause(){if(!playing)return;playing=false;token++;stopTimer();if(synth){try{synth.cancel();}catch(e){}}status="paused";emit();},
    toggle(){playing?api.pause():api.play();},
    stop(){playing=false;token++;stopTimer();if(synth){try{synth.cancel();}catch(e){}}status=track?"paused":"idle";},
    seek(i){if(!track)return;idx=Math.max(0,Math.min(i,track.flat.length-1));ended=false;if(playing)restart(idx);else{status="paused";emit();}},
    chapter(delta){
      if(!track)return;
      const c=chapterOf(track,idx),cur=track.chapters[c];
      /* «indietro» a metà capitolo torna all'inizio del capitolo, come nei lettori musicali */
      const target=delta<0&&idx>cur.start+1?c:Math.max(0,Math.min(track.chapters.length-1,c+delta));
      api.seek(track.chapters[target].start);
    },
    setRate(r){rate=r;if(playing)restart(idx);else emit();},
    setVoice(v){voice=v;if(playing)restart(idx);else emit();},
    state(){return {idx,playing,rate,voice:voice?voice.id:null,status,ended,total:track?track.flat.length:0,chapter:track&&track.flat.length?chapterOf(track,idx):0};},
    get track(){return track;}
  };
  return api;
}
