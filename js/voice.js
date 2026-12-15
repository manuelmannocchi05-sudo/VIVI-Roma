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
/* Pause della narrazione: tra una frase e l'altra e, più lunga, tra un capitolo e l'altro (a velocità 1×).
   La sintesi vocale del browser non legge le pause SSML: le facciamo noi, aspettando prima della frase successiva. */
export const PAUSE_SENTENCE=320,PAUSE_CHAPTER=1100;
/* Ritmo da racconto: «1×» del lettore corrisponde a una lettura leggermente più lenta di quella predefinita del sistema */
export const NARRATIVE_RATE=0.95;
/* Durata stimata: parole + pause (stima, la velocità reale dipende dalla voce) */
export const estimateMin=(n,rate=1,sent=0,chap=0)=>(n/WPM+(sent*PAUSE_SENTENCE+chap*PAUSE_CHAPTER)/60000)/rate;

/* ---------- Pronuncia: testo da leggere (la trascrizione resta quella scritta) ---------- */
const ROMAN={I:1,II:2,III:3,IV:4,V:5,VI:6,VII:7,VIII:8,IX:9,X:10,XI:11,XII:12,XIII:13,XIV:14,XV:15,XVI:16,XVII:17,XVIII:18,XIX:19,XX:20,XXI:21,XXII:22,XXIII:23};
const ORD_IT=["","primo","secondo","terzo","quarto","quinto","sesto","settimo","ottavo","nono","decimo","undicesimo","dodicesimo","tredicesimo","quattordicesimo","quindicesimo","sedicesimo","diciassettesimo","diciottesimo","diciannovesimo","ventesimo","ventunesimo","ventiduesimo","ventitreesimo"];
const ORD_EN=["","First","Second","Third","Fourth","Fifth","Sixth","Seventh","Eighth","Ninth","Tenth","Eleventh","Twelfth","Thirteenth","Fourteenth","Fifteenth","Sixteenth","Seventeenth","Eighteenth","Nineteenth","Twentieth","Twenty-first","Twenty-second","Twenty-third"];
const RN="(XXIII|XXII|XXI|XX|XIX|XVIII|XVII|XVI|XV|XIV|XIII|XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)";
/* Nomi stranieri o latini che le voci tendono a sbagliare: grafia «fonetica» solo per la voce */
const SAY_IT=[[/\bVelázquez\b/g,"Velàsquez"],[/\bJohn Keats\b/g,"Gion Chits"],[/\bKeats\b/g,"Chits"],[/\bShelley\b/g,"Scelli"],[/\bPercy Bysshe\b/g,"Persi Bisc"],[/\bMullooly\b/g,"Mulùli"],[/\bHagenbeck\b/g,"Àghenbek"],[/\bGueffier\b/g,"Ghefié"],[/\bRichard Meier\b/g,"Rìciard Màier"],[/\bMark Twain\b/g,"Mark Tuein"],[/\bGregory Peck\b/g,"Grègori Pek"],[/\bAudrey Hepburn\b/g,"Òdri Èpburn"],[/\bGregory Corso\b/g,"Grègori Corso"],[/\bWilliam Wetmore Story\b/g,"Uìlliam Uètmor Stòri"],[/\bByron\b/g,"Bàiron"]];
const SAY_EN=[[/\bCaecus\b/g,"Seekus"],[/\bCaecilia\b/g,"Sesilia"],[/\bTrastevere\b/g,"Trass-TAY-veh-reh"],[/\bTestaccio\b/g,"Tess-TAH-cho"],[/\bGianicolo\b/g,"Jah-NEE-ko-lo"],[/\bPiazza\b/g,"Pee-AHT-sa"],[/\bVia\b/g,"Vee-a"]];
/* rec: testo per l'audio registrato (Kokoro/Piper): niente grafie con trattini e maiuscole, pensate per le voci del browser */
const SAY_EN_REC=SAY_EN.filter(([re])=>/Caec/.test(re.source));
export function speechText(text,lang="it",{rec=false}={}){
  let s=String(text||"");
  s=s.replace(/[«»“”"]/g,"").replace(/…/g,"...");
  if(lang==="en"){
    s=s.replace(new RegExp("\\b([A-Z][a-zà-ÿ]+) "+RN+"\\b(?![a-z])","g"),(m,name,r)=>ROMAN[r]?name+" the "+ORD_EN[ROMAN[r]]:m);
    s=s.replace(/\bSt /g,"Saint ");
    for(const [re,v] of rec?SAY_EN_REC:SAY_EN)s=s.replace(re,v);
  }else{
    s=s.replace(/\ba\.C\./g,"avanti Cristo").replace(/\bd\.C\./g,"dopo Cristo");
    /* «XII secolo», «III e il II secolo»: ordinale */
    s=s.replace(new RegExp("\\b"+RN+"(?= (?:secolo|secoli|e (?:il|al|nel|del|dal) "+RN+" secolo))","g"),r=>ORD_IT[ROMAN[r]]||r);
    /* papi, re e imperatori: «Sisto IV» → «Sisto quarto», «Rione I» → «Rione primo» */
    s=s.replace(new RegExp("\\b([A-Z][a-zà-ÿ]+) "+RN+"\\b(?![a-zà-ÿ'])","g"),(m,name,r)=>ROMAN[r]?name+" "+ORD_IT[ROMAN[r]]:m);
    for(const [re,v] of SAY_IT)s=s.replace(re,v);
  }
  return s;
}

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

/* Qualità presunta dal nome: le voci «Premium», «Enhanced», «Natural», «Neural» (Apple, Microsoft, Google) suonano molto
   più naturali; quelle «Compact» o eSpeak sono le più robotiche. È solo un ordine di preferenza: la scelta resta all'utente. */
export const quality=name=>/premium|enhanced|natural|neural|wavenet|siri/i.test(name||"")?2:/compact|espeak|e-speak/i.test(name||"")?0:1;
/* Voci disponibili per una lingua: prima quelle del dispositivo (funzionano offline), poi le online */
export function voicesFor(list,lang){
  const pre=lang==="en"?"en":"it";
  return (list||[]).filter(v=>String(v.lang||"").toLowerCase().replace("_","-").startsWith(pre))
    .map(v=>({id:v.voiceURI||v.name,name:v.name,lang:v.lang,local:v.localService!==false,raw:v}))
    .sort((a,b)=>Number(b.local)-Number(a.local)||quality(b.name)-quality(a.name)||male(b.name)-male(a.name)||Number(/^(it-IT|en-GB|en-US)$/i.test(b.lang))-Number(/^(it-IT|en-GB|en-US)$/i.test(a.lang))||a.name.localeCompare(b.name));
}
/* A parità di qualità, una voce maschile (scelta del progetto per le audioguide): nomi delle voci maschili più diffuse
   su iPhone, Android, Windows e macOS. Solo un ordine di preferenza: l'utente può sceglierne un'altra nel lettore. */
const MALE=/\b(luca|diego|giuseppe|cosimo|benigno|roberto|giorgio|andrea|marco|daniel|arthur|aaron|tom|fred|oliver|rishi|guy|ryan|eric|christopher|davis|andrew|brian|george|thomas|alex|male|uomo)\b/i;
export const male=name=>MALE.test(String(name||"").replace(/[()]/g," "))?1:0;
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
  let track=null,idx=0,playing=false,rate=1,voice=null,lang="it-IT",token=0,lastStart=0,timer=null,status="idle",ended=false,pauseT=null;
  const emit=()=>onChange(api.state());
  function stopTimer(){if(timer){clearInterval(timer);timer=null;}if(pauseT){clearTimeout(pauseT);pauseT=null;}}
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
    const u=new Utterance(speechText(s.text,lang.startsWith("en")?"en":"it"));
    u.lang=lang;u.rate=rate*NARRATIVE_RATE;if(voice&&voice.raw)u.voice=voice.raw;
    u.onstart=()=>{if(my!==token)return;lastStart=Date.now();status="speaking";emit();};
    u.onend=()=>{if(my!==token||!playing)return;
      const next=track.flat[idx+1];const gap=(next&&next.c!==s.c?PAUSE_CHAPTER:PAUSE_SENTENCE)/rate;
      lastStart=Date.now()+gap;   /* la pausa non è un'interruzione */
      pauseT=setTimeout(()=>{if(my===token&&playing)speakAt(idx+1);},gap);};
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
      const target=delta<0&&idx>cur.start?c:Math.max(0,Math.min(track.chapters.length-1,c+delta));
      api.seek(track.chapters[target].start);
    },
    setRate(r){rate=r;if(playing)restart(idx);else emit();},
    setVoice(v){voice=v;if(playing)restart(idx);else emit();},
    state(){return {idx,playing,rate,voice:voice?voice.id:null,status,ended,total:track?track.flat.length:0,chapter:track&&track.flat.length?chapterOf(track,idx):0};},
    get track(){return track;}
  };
  return api;
}
