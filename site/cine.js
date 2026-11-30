/* VIVI Roma Cinematic — strumenti comuni ai tre prototipi.
   Mappa: immagine reale di Roma (© OpenStreetMap, stile Protomaps come nell'app) con tappe alle coordinate esatte.
   Le linee tra le tappe sono tratti in linea d'aria: non rappresentano percorsi pedonali. */
(function(){
const LOGO='<svg viewBox="0 0 64 44" aria-hidden="true" focusable="false"><path fill-rule="evenodd" d="M2 40V17Q32 1 62 17V40ZM4 38.2V31.55A2.6 2.6 0 0 1 9.2 31.55V38.2ZM4 26.8V21.95A2.6 2.6 0 0 1 9.2 21.95V26.8ZM12.47 38.2V30.91A2.6 2.6 0 0 1 17.67 30.91V38.2ZM12.47 26.8V20.2A2.6 2.6 0 0 1 17.67 20.2V26.8ZM13.37 13.95H16.77V15.4H13.37ZM20.93 38.2V30.53A2.6 2.6 0 0 1 26.13 30.53V38.2ZM20.93 26.8V19.15A2.6 2.6 0 0 1 26.13 19.15V26.8ZM21.83 12.04H25.23V14.35H21.83ZM29.4 38.2V30.4A2.6 2.6 0 0 1 34.6 30.4V38.2ZM29.4 26.8V18.8A2.6 2.6 0 0 1 34.6 18.8V26.8ZM30.3 11.4H33.7V14H30.3ZM37.87 38.2V30.53A2.6 2.6 0 0 1 43.07 30.53V38.2ZM37.87 26.8V19.15A2.6 2.6 0 0 1 43.07 19.15V26.8ZM38.77 12.04H42.17V14.35H38.77ZM46.33 38.2V30.91A2.6 2.6 0 0 1 51.53 30.91V38.2ZM46.33 26.8V20.2A2.6 2.6 0 0 1 51.53 20.2V26.8ZM47.23 13.95H50.63V15.4H47.23ZM54.8 38.2V31.55A2.6 2.6 0 0 1 60 31.55V38.2ZM54.8 26.8V21.95A2.6 2.6 0 0 1 60 21.95V26.8ZM0 41.6h64v2.4H0Z"/></svg>';
const W=1800,H=1400;   /* unità della mappa (pixel CSS dell'immagine generata) */
/* movimento ridotto: preferenza del sistema, oppure la prova dal pannello del prototipo (solo in questa scheda) */
let forced=null;try{forced=sessionStorage.getItem("vivi-cine-rm");}catch(e){}
const RM=forced==="1"||(forced!=="0"&&matchMedia("(prefers-reduced-motion: reduce)").matches);
document.documentElement.classList.toggle("rm",RM);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const srcset=s=>`${s.img}-800.webp 800w, ${s.img}-1280.webp 1280w`;
const allStops=()=>TRIP.days.flatMap((d,di)=>d.stops.map((s,i)=>({...s,di,i})));
function toast(msg){
  let t=document.querySelector(".cine-toast");
  if(!t){t=document.createElement("div");t.className="cine-toast";t.setAttribute("role","status");document.body.append(t);}
  t.textContent=msg;t.classList.remove("on");void t.offsetWidth;t.classList.add("on");
  clearTimeout(toast.k);toast.k=setTimeout(()=>t.classList.remove("on"),2600);
}
/* conteggio animato (titoli di testa) */
function countUp(node,to,dur=900){
  if(RM){node.textContent=to;return;}
  const t0=performance.now();
  const f=now=>{const k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,3);node.textContent=Math.round(to*e);if(k<1)requestAnimationFrame(f);};
  requestAnimationFrame(f);
}
/* pannello del prototipo: ripeti l'apertura, prova il movimento ridotto, torna ai concept */
function protoPanel(name,{replay}={}){
  const p=document.createElement("div");p.className="cine-proto";
  p.innerHTML=(window.CINE_SOLO?"":`<a href="index.html" class="cp-back" aria-label="Torna ai tre concept">←</a>`)+`<span class="cp-name">${esc(name)}</span>`+
    (replay?`<button type="button" class="cp-btn" data-k="replay">Ripeti apertura</button>`:"")+
    `<button type="button" class="cp-btn" data-k="rm" aria-pressed="${RM}">Movimento ridotto</button>`;
  p.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
    if(b.dataset.k==="replay")replay();
    if(b.dataset.k==="rm"){try{sessionStorage.setItem("vivi-cine-rm",RM?"0":"1");}catch(x){}location.reload();}});
  document.body.append(p);
}
const CSS=`
.cine-toast{position:fixed;z-index:9999;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translate(-50%,20px);max-width:min(92vw,420px);padding:12px 18px;border-radius:14px;background:rgba(22,23,27,.94);color:#fff;font:600 14px/1.4 "DM Sans",system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s,transform .35s cubic-bezier(.2,.8,.2,1)}
.cine-toast.on{opacity:1;transform:translate(-50%,0)}
.cine-proto{position:fixed;z-index:9998;top:calc(10px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:6px;padding:5px;border-radius:99px;background:rgba(22,23,27,.72);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);color:#fff;font:600 12px/1 "DM Sans",system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25)}
.cine-proto .cp-back{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:rgba(255,255,255,.14);color:#fff;text-decoration:none;font-size:15px}
.cine-proto .cp-name{padding:0 6px;white-space:nowrap}
.cine-proto .cp-btn{min-height:30px;padding:0 10px;border:0;border-radius:99px;background:rgba(255,255,255,.14);color:#fff;font:inherit;cursor:pointer;white-space:nowrap}
.cine-proto .cp-btn[aria-pressed=true]{background:#C8102E}
@media (max-width:420px){.cine-proto .cp-name{display:none}}
/* mappa */
.vm{position:relative;overflow:hidden;background:#EEE7DA;touch-action:none;contain:strict}
.vm-stage{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;will-change:transform;transition:transform var(--vm-dur,1.1s) cubic-bezier(.65,0,.25,1)}
.vm-stage>img{position:absolute;inset:0;width:100%;height:100%;user-select:none;-webkit-user-drag:none;pointer-events:none}
.vm-svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.vm-route{fill:none;stroke:#C8102E;stroke-width:4;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:2 9;vector-effect:non-scaling-stroke}
.vm-route.done{stroke-dasharray:none;stroke-width:4.5}
.vm-mask{fill:none;stroke:#fff;stroke-width:40;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 1;transition:stroke-dashoffset var(--vm-draw,1.4s) cubic-bezier(.45,0,.2,1)}
.vm-pin{position:absolute;width:0;height:0;pointer-events:auto}
.vm-pin button{position:absolute;left:0;top:0;display:grid;place-items:center;width:34px;height:34px;margin:-17px 0 0 -17px;padding:0;border:2.5px solid #fff;border-radius:50%;background:#C8102E;color:#fff;font:800 14px/1 "DM Sans",system-ui,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.28);cursor:pointer;transform:scale(calc(var(--k,1)*0));transition:transform .45s cubic-bezier(.3,1.6,.5,1),background-color .25s,box-shadow .25s}
.vm-pin.in button{transform:scale(var(--k,1))}
.vm-pin.on button{transform:scale(calc(var(--k,1)*1.28));background:#16171B;box-shadow:0 0 0 6px rgba(200,16,46,.28),0 8px 18px rgba(0,0,0,.35)}
.vm-pin.on button::after{content:"";position:absolute;inset:-9px;border-radius:50%;border:2px solid rgba(200,16,46,.6);animation:vmPulse 1.8s ease-out infinite}
.vm-pin.visited button{background:#fff;color:#C8102E;border-color:#C8102E}
.vm-pin.visited button span{display:none}
.vm-pin.visited button::before{content:"";width:12px;height:7px;margin-top:-3px;border-left:3px solid #C8102E;border-bottom:3px solid #C8102E;transform:rotate(-45deg)}
.vm-pin.hid{display:none}
@keyframes vmPulse{from{transform:scale(.8);opacity:1}to{transform:scale(1.7);opacity:0}}
.vm-note{position:absolute;z-index:3;left:10px;bottom:10px;max-width:calc(100% - 20px);margin:0;padding:5px 10px;border-radius:10px;background:rgba(255,255,255,.9);color:#3B3E45;font:500 11px/1.35 "DM Sans",system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.1)}
.vm-note b{font-weight:700}
html.rm .vm-stage,html.rm .vm-mask,html.rm .vm-pin button{transition:none!important}
html.rm .vm-pin.on button::after{animation:none}
`;
const st=document.createElement("style");st.textContent=CSS;document.head.append(st);

/* Mappa con «telecamera»: fit() inquadra un insieme di tappe, route() disegna le linee del giorno fino a una tappa. */
function makeMap(host,{note=true,pan=false,onPin}={}){
  host.classList.add("vm");
  const stage=document.createElement("div");stage.className="vm-stage";
  stage.innerHTML=`<img src="img/map-1500.webp" srcset="img/map-1500.webp 1500w, img/map-2700.webp 2700w" sizes="(max-width:800px) 1500px, 2700px" alt="" decoding="async">`;
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg");svg.setAttribute("class","vm-svg");svg.setAttribute("viewBox",`0 0 ${W} ${H}`);
  const defs=document.createElementNS(ns,"defs");svg.append(defs);
  stage.append(svg);host.append(stage);
  if(note){const n=document.createElement("p");n.className="vm-note";n.innerHTML="<b>Linee in linea d'aria</b> tra le tappe, non percorsi a piedi · © OpenStreetMap";host.append(n);}
  const days=TRIP.days.map((d,di)=>{
    const pts=d.stops.map(s=>[s.xy[0]*W,s.xy[1]*H]);
    const dpath="M"+pts.map(p=>p.map(v=>v.toFixed(1)).join(" ")).join("L");
    const m=document.createElementNS(ns,"mask");m.id="vmm-"+Math.random().toString(36).slice(2)+di;m.setAttribute("maskUnits","userSpaceOnUse");
    m.setAttribute("x","0");m.setAttribute("y","0");m.setAttribute("width",W);m.setAttribute("height",H);
    const mp=document.createElementNS(ns,"path");mp.setAttribute("d",dpath);mp.setAttribute("class","vm-mask");mp.setAttribute("pathLength","1");mp.style.strokeDashoffset="1";
    m.append(mp);defs.append(m);
    const g=document.createElementNS(ns,"g");g.setAttribute("mask",`url(#${m.id})`);
    const rp=document.createElementNS(ns,"path");rp.setAttribute("d",dpath);rp.setAttribute("class","vm-route");
    const done=document.createElementNS(ns,"path");done.setAttribute("class","vm-route done");done.setAttribute("d","M0 0");
    g.append(rp,done);svg.append(g);
    /* frazione del tratto fino a ogni tappa */
    const seg=pts.slice(1).map((p,i)=>Math.hypot(p[0]-pts[i][0],p[1]-pts[i][1]));
    const tot=seg.reduce((a,b)=>a+b,0)||1;let acc=0;const at=[0,...seg.map(l=>(acc+=l)/tot)];
    const pins=d.stops.map((s,i)=>{const p=document.createElement("div");p.className="vm-pin";p.style.left=pts[i][0]+"px";p.style.top=pts[i][1]+"px";
      p.innerHTML=`<button type="button" aria-label="${esc((i+1)+". "+s.name)}"><span>${i+1}</span></button>`;
      p.firstChild.addEventListener("click",e=>{e.stopPropagation();onPin&&onPin(di,i);});
      stage.append(p);return p;});
    return {pts,mp,g,done,at,pins};
  });
  let cam={s:1,x:0,y:0};
  const apply=(dur)=>{stage.style.setProperty("--vm-dur",(RM?0:dur)+"s");stage.style.transform=`translate(${cam.x}px,${cam.y}px) scale(${cam.s})`;host.style.setProperty("--k",(1/cam.s).toFixed(4));stage.style.setProperty("--k",(1/cam.s).toFixed(4));};
  const clamp=()=>{const cw=host.clientWidth,ch=host.clientHeight;const min=Math.max(cw/W,ch/H);cam.s=Math.max(min,Math.min(cam.s,2.2));
    cam.x=Math.min(0,Math.max(cw-W*cam.s,cam.x));cam.y=Math.min(0,Math.max(ch-H*cam.s,cam.y));};
  /* inquadra i punti [x,y] in unità; inset = spazio occupato da pannelli sopra la mappa */
  function fit(pts,{pad=70,dur=1.1,inset={}}={}){
    const cw=host.clientWidth,ch=host.clientHeight;if(!cw||!ch)return;
    const L=inset.left||0,R=inset.right||0,T=inset.top||0,B=inset.bottom||0;
    const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
    const bx=Math.min(...xs),by=Math.min(...ys),bw=Math.max(...xs)-bx||1,bh=Math.max(...ys)-by||1;
    const aw=Math.max(80,cw-L-R-2*pad),ah=Math.max(80,ch-T-B-2*pad);
    cam.s=Math.min(aw/bw,ah/bh,1.6);
    cam.x=L+pad+(aw-bw*cam.s)/2-bx*cam.s;cam.y=T+pad+(ah-bh*cam.s)/2-by*cam.s;
    clamp();apply(dur);
  }
  function focus(di,i,{dur=.9,scale,inset={}}={}){
    const p=days[di].pts[i],cw=host.clientWidth,ch=host.clientHeight;
    if(scale)cam.s=scale;
    const L=inset.left||0,R=inset.right||0,T=inset.top||0,B=inset.bottom||0;
    cam.x=L+(cw-L-R)/2-p[0]*cam.s;cam.y=T+(ch-T-B)/2-p[1]*cam.s;clamp();apply(dur);
  }
  /* progress: 0..n-1 (indice della tappa raggiunta, anche frazionario); draw: durata del disegno */
  function route(di,progress,{draw=1.4}={}){
    const d=days[di],n=d.pts.length;
    const k=Math.max(0,Math.min(n-1,progress)),lo=Math.floor(k),f=k-lo;
    const frac=lo>=n-1?1:d.at[lo]+(d.at[lo+1]-d.at[lo])*f;
    d.mp.style.setProperty("--vm-draw",(RM?0:draw)+"s");svg.style.setProperty("--vm-draw",(RM?0:draw)+"s");
    d.mp.style.transition=`stroke-dashoffset ${RM?0:draw}s cubic-bezier(.45,0,.2,1)`;
    d.mp.style.strokeDashoffset=String(1-frac);
  }
  /* tratti già percorsi (tappe visitate in sequenza): linea piena */
  function visitedPath(di,upto){
    const d=days[di];if(upto<1){d.done.setAttribute("d","M0 0");return;}
    d.done.setAttribute("d","M"+d.pts.slice(0,upto+1).map(p=>p.join(" ")).join("L"));
  }
  function showDay(di,{pins=true,stagger=.12,delay=0}={}){
    days.forEach((d,k)=>{d.g.style.display=k===di||di==null?"":"none";d.pins.forEach((p,i)=>{p.classList.toggle("hid",!(k===di||di==null));});});
    if(pins)popPins(di,{stagger,delay});
  }
  function popPins(di,{stagger=.12,delay=0}={}){
    const list=di==null?days.flatMap(d=>d.pins):days[di].pins;
    list.forEach((p,i)=>{p.classList.remove("in");if(RM){p.classList.add("in");return;}setTimeout(()=>p.classList.add("in"),(delay+i*stagger)*1000);});
  }
  function setPin(di,i,cls,on){const p=days[di]&&days[di].pins[i];if(p)p.classList.toggle(cls,on);}
  function active(di,i){days.forEach((d,k)=>d.pins.forEach((p,j)=>p.classList.toggle("on",k===di&&j===i)));}
  function zoom(f){const cw=host.clientWidth/2,ch=host.clientHeight/2;const s0=cam.s;cam.s*=f;clamp();const r=cam.s/s0;cam.x=cw-(cw-cam.x)*r;cam.y=ch-(ch-cam.y)*r;clamp();apply(.45);}
  if(pan){
    let drag=null;
    host.addEventListener("pointerdown",e=>{if(e.target.closest("button"))return;drag={x:e.clientX,y:e.clientY,cx:cam.x,cy:cam.y};host.setPointerCapture(e.pointerId);});
    host.addEventListener("pointermove",e=>{if(!drag)return;cam.x=drag.cx+e.clientX-drag.x;cam.y=drag.cy+e.clientY-drag.y;clamp();apply(0);});
    host.addEventListener("pointerup",()=>{drag=null;});host.addEventListener("pointercancel",()=>{drag=null;});
    host.addEventListener("wheel",e=>{e.preventDefault();zoom(e.deltaY<0?1.15:1/1.15);},{passive:false});
  }
  return {host,stage,days,fit,focus,route,visitedPath,showDay,popPins,setPin,active,zoom,
    dayPts:di=>days[di].pts,allPts:()=>days.flatMap(d=>d.pts),get cam(){return cam;},refit:()=>{clamp();apply(0);}};
}
window.CINE={LOGO,RM,esc,srcset,allStops,toast,countUp,protoPanel,makeMap,W,H};
/* I prototipi non usano service worker: se sull'indirizzo ne resta registrato uno, viene rimosso. */
try{navigator.serviceWorker&&navigator.serviceWorker.getRegistrations().then(rs=>rs.forEach(r=>r.unregister())).catch(()=>{});}catch(e){}
})();
