/* VIVI Roma 2.0 — VIVI Voice, audio registrato (progetto pilota).
   Lettore basato su un normale elemento <audio>: posizione al secondo, avanzare e tornare indietro, velocità,
   riproduzione in secondo piano e controlli multimediali del telefono dove il sistema li offre.
   Stessa interfaccia del lettore a sintesi vocale (voice.js createPlayer), più: time, duration, seekTime(), skip().
   Ogni frase della trascrizione ha il suo istante d'inizio (t), così la frase in ascolto resta evidenziata.
   Il file audio si scarica solo quando l'utente preme «Ascolta» (preload="none" fino al primo play). */
import {chapterOf} from "./voice.js";

export function createRecPlayer({onChange=()=>{},Audio:A=typeof window!=="undefined"?window.Audio:null}={}){
  let track=null,times=[],idx=0,rate=1,status="idle",ended=false,src="",audio=null,pendingTime=null,lastEmit=0,dur=0;
  /* Riserva per i server che ignorano le richieste parziali (Safari non riproduce un file servito per intero) quando
     il service worker non controlla ancora la pagina: si scarica il file e lo si riproduce da un indirizzo blob:. */
  let blobUrl=null,blobTried=false,blobLoading=false,wantPlay=false,stallT=null,userPause=false;
  const fetchFn=typeof fetch!=="undefined"?fetch:null;
  async function tryBlob(){
    if(blobTried||!fetchFn||typeof URL==="undefined"||!URL.createObjectURL)return false;
    blobTried=true;blobLoading=true;if(!(audio&&!audio.paused)){status="buffering";emit();}
    const my=src;
    try{const r=await fetchFn(src);if(!r.ok)throw new Error("http");const b=await r.blob();
      if(my!==src)return false;
      if(blobUrl)URL.revokeObjectURL(blobUrl);blobUrl=URL.createObjectURL(b);
      const t=pendingTime??(audio.readyState>0?audio.currentTime:times[idx]||0);pendingTime=t;blobLoading=false;
      userPause=true;audio.src=blobUrl;if(wantPlay){const p=audio.play();if(p&&p.catch)p.catch(()=>{status="paused";emit();});}
      return true;}catch(e){blobLoading=false;if(my!==src)return false;
      if(audio&&audio.readyState>0){pendingTime=null;return false;}   /* si continua con il file servito per intero */
      status="error:net";emit();return false;}
  }
  const clearStall=()=>{if(stallT){clearTimeout(stallT);stallT=null;}};
  const emit=()=>{lastEmit=Date.now();onChange(api.state());};
  const idxAt=t=>{let lo=0,hi=times.length-1,r=0;while(lo<=hi){const m=(lo+hi)>>1;if(times[m]<=t+0.05){r=m;lo=m+1;}else hi=m-1;}return r;};
  function el(){
    if(audio)return audio;
    audio=new A();audio.preload="none";
    audio.addEventListener("timeupdate",()=>{const i=idxAt(audio.currentTime);
      if(i!==idx){idx=i;emit();}else if(Date.now()-lastEmit>900)emit();});
    audio.addEventListener("playing",()=>{userPause=false;status="speaking";emit();});
    audio.addEventListener("waiting",()=>{if(!audio.paused){status="buffering";emit();}});
    /* pausa non chiesta dall'utente: chiamata, altra app audio, cuffie scollegate, sistema operativo */
    audio.addEventListener("pause",()=>{if(!ended&&status!=="error:net"){status=userPause||blobLoading?"paused":"interrupted";emit();}});
    audio.addEventListener("ended",()=>{ended=true;status="done";idx=times.length-1;emit();});
    audio.addEventListener("loadedmetadata",()=>{clearStall();if(isFinite(audio.duration))dur=audio.duration;
      /* server senza richieste parziali e nessun service worker: il file non è «ricercabile», si passa alla copia blob */
      const sk=audio.seekable,last=sk&&sk.length?sk.end(sk.length-1):0;
      if(!blobUrl&&!blobTried&&sk&&isFinite(audio.duration)&&last<audio.duration-1)tryBlob();
      if(pendingTime!=null){try{audio.currentTime=pendingTime;}catch(e){}pendingTime=null;}emit();});
    audio.addEventListener("error",()=>{clearStall();if(!audio.getAttribute("src"))return;
      if(!blobTried&&audio.readyState===0&&(typeof navigator==="undefined"||navigator.onLine!==false)){tryBlob();return;}
      status="error:net";emit();});
    audio.addEventListener("ratechange",()=>emit());
    return audio;
  }
  const curTime=()=>blobLoading&&pendingTime!=null?pendingTime:audio&&audio.readyState>0?audio.currentTime:(pendingTime??times[idx]??0);
  function setTime(t){
    t=Math.max(0,Math.min(t,(dur||Infinity)-0.25));
    idx=idxAt(t);ended=false;
    if(blobLoading){pendingTime=t;emit();return;}
    if(audio&&audio.readyState>0){try{audio.currentTime=t;}catch(e){pendingTime=t;}}else pendingTime=t;
    emit();
  }
  const api={
    kind:"rec",
    load(t,{at=0,time=null,src:s,times:ts,duration=0}={}){
      api.stop();track=t;times=ts||[];src=s;dur=duration;ended=false;status="ready";blobTried=false;wantPlay=false;clearStall();
      if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null;}
      idx=Math.max(0,Math.min(at,times.length-1));pendingTime=time!=null?time:(times[idx]||0);
      const a=el();if(a.getAttribute("src")!==src){a.preload="none";a.src=src;}
      try{a.playbackRate=rate;a.defaultPlaybackRate=rate;}catch(e){}
      emit();
    },
    play(){if(!track)return;const a=el();if(ended){ended=false;setTime(0);}
      a.preload="auto";status="starting";wantPlay=true;userPause=false;emit();
      /* nessun dato dopo 12 s (server senza richieste parziali, Safari): si prova la riserva blob */
      if(a.readyState===0&&!blobTried){clearStall();stallT=setTimeout(()=>{if(a.readyState===0&&wantPlay)tryBlob();},12000);}
      try{a.playbackRate=rate;}catch(e){}
      const p=a.play();if(p&&p.catch)p.catch(e=>{if(e&&e.name==="AbortError")return;if(e&&e.name==="NotSupportedError"&&!blobTried){tryBlob();return;}status=e&&e.name==="NotAllowedError"?"paused":"error:net";emit();});},
    pause(){wantPlay=false;userPause=true;clearStall();if(audio&&!audio.paused)audio.pause();else{status="paused";emit();}},
    toggle(){api.state().playing?api.pause():api.play();},
    stop(){wantPlay=false;userPause=true;clearStall();if(audio){pendingTime=audio.readyState>0?audio.currentTime:pendingTime;if(!audio.paused)audio.pause();}status=track?"paused":"idle";},
    /* lascia andare il file (chiusura del lettore): niente download in corso */
    unload(){wantPlay=false;userPause=true;clearStall();if(audio){audio.pause();audio.removeAttribute("src");try{audio.load();}catch(e){}}
      if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null;}track=null;status="idle";},
    seek(i){if(!track)return;i=Math.max(0,Math.min(i,times.length-1));setTime(times[i]||0);idx=i;emit();},
    seekTime:setTime,
    skip(sec){setTime(curTime()+sec);},
    chapter(delta){
      if(!track)return;
      const c=chapterOf(track,idx),cur=track.chapters[c];
      /* «indietro» oltre 3 secondi dall'inizio del capitolo torna al suo inizio */
      const back=delta<0&&curTime()-(times[cur.start]||0)>3;
      const target=back?c:Math.max(0,Math.min(track.chapters.length-1,c+delta));
      api.seek(track.chapters[target].start);
    },
    setRate(r){rate=r;if(audio){try{audio.playbackRate=r;audio.defaultPlaybackRate=r;}catch(e){}}emit();},
    setVoice(){},
    state(){const playing=!!(audio&&!audio.paused&&!ended);
      return {idx,playing,rate,voice:"rec",status,ended,total:times.length,chapter:track&&track.flat.length?chapterOf(track,idx):0,
        time:curTime(),duration:dur||(audio&&isFinite(audio.duration)?audio.duration:0)};},
    get track(){return track;},
    get audio(){return audio;}
  };
  return api;
}

/* Controlli multimediali del telefono (schermata di blocco, cuffie, centro di controllo), dove il browser li offre */
export function mediaSession({title,artist,album,artwork,handlers}){
  const ms=typeof navigator!=="undefined"&&navigator.mediaSession;
  if(!ms)return {update(){},clear(){}};
  try{if(typeof MediaMetadata!=="undefined")ms.metadata=new MediaMetadata({title,artist,album,artwork});}catch(e){}
  for(const [k,f] of Object.entries(handlers)){try{ms.setActionHandler(k,f);}catch(e){}}
  return {
    update(s){try{ms.playbackState=s.playing?"playing":"paused";
      if(s.duration>0&&ms.setPositionState)ms.setPositionState({duration:s.duration,playbackRate:s.rate||1,position:Math.min(s.time,s.duration)});}catch(e){}},
    clear(){try{ms.metadata=null;ms.playbackState="none";}catch(e){}
      for(const k of Object.keys(handlers)){try{ms.setActionHandler(k,null);}catch(e){}}}
  };
}
export const fmtTime=s=>{s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");};
