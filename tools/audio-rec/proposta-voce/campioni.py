"""Campioni comparabili: stessi testi, varianti A/B/C/D. Stessa catena audio di tools/audio-rec/gen.py
(trim, pause, RMS -20 dBFS, limitatore, 24 kHz) — cambiano solo testo letto, raggruppamento e pause."""
import json, os, re, sys, wave, subprocess
import numpy as np, espeakng_loader
os.environ.setdefault("PHONEMIZER_ESPEAK_LIBRARY", espeakng_loader.get_library_path())
os.environ.setdefault("ESPEAK_DATA_PATH", espeakng_loader.get_data_path())
import torch; torch.set_num_threads(2)
from kokoro import KPipeline
CFG = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "config.json")))
SR = 24000; VOICES = CFG["voices"]
pipes = {}
def tts(lang, text, speed):
    code = "i" if lang == "it" else VOICES[lang][0]
    if code not in pipes: pipes[code] = KPipeline(lang_code=code)
    return np.concatenate([np.asarray(r.audio) for r in pipes[code](text, voice=VOICES[lang], speed=speed)]).astype(np.float32)
FINE = {".": .45, "?": .55, "!": .5, "…": .6, ":": .3}
def silenzio(a, pos, fr=240, thr=.006):
    """quanti campioni di silenzio (RMS su 10 ms sotto soglia) ci sono attorno a pos"""
    r = lambda i: np.sqrt(np.mean(a[max(0, i):i + fr] ** 2)) if i < len(a) else 0
    n = 0; i = pos - fr
    while i >= 0 and r(i) < thr: n += fr; i -= fr
    i = pos
    while i < len(a) and r(i) < thr: n += fr; i += fr
    return n
def tts_pause(lang, text, speed):
    """C/D: legge un gruppo di frasi in una sola chiamata (prosodia del periodo) e, con le durate dei fonemi
    che Kokoro restituisce (pred_dur), allunga solo le pause di fine frase troppo corte. Restituisce anche
    l'inizio di ogni frase (serve al lettore per evidenziare il testo)."""
    code = "i" if lang == "it" else VOICES[lang][0]
    if code not in pipes: pipes[code] = KPipeline(lang_code=code)
    P = pipes[code]; vocab = P.model.vocab; out = []; starts = [0]
    for r in P(text, voice=VOICES[lang], speed=speed):
        a = np.asarray(r.audio).astype(np.float32); d = r.pred_dur.numpy()
        ph = [c for c in r.phonemes if c in vocab]; k = len(a) / d.sum()
        cum = np.cumsum(d); seg = []; last = 0
        for i, c in enumerate(ph):
            if c in FINE and i + 2 < len(d) and i < len(ph) - 1:
                end = int(cum[i + 1] * k)                 # fine del segno di punteggiatura (indice +1 per il token iniziale)
                w = a[last:end]; seg.append(w); last = end
                have = silenzio(a, end)                   # silenzio già presente attorno al punto
                extra = int(FINE[c] * SR) - have
                if extra > 0: seg.append(np.zeros(extra, np.float32))
                if c in ".?!…": starts.append(sum(map(len, out)) + sum(map(len, seg)))
        seg.append(a[last:]); out.append(np.concatenate(seg))
    return np.concatenate(out), starts
def trim(x, thr=0.004):
    i = np.where(np.abs(x) > thr)[0]
    return x if not len(i) else x[max(0, i[0] - int(.02 * SR)): i[-1] + int(.06 * SR)]
def limit(y, c):
    k = .8 * c; a = np.abs(y); o = a > k; y = y.copy(); y[o] = np.sign(y[o]) * (k + (c - k) * np.tanh((a[o] - k) / (c - k))); return y

def pausa(prev):
    """C/D: pausa dopo un gruppo, in base a come finisce (domanda, esclamazione, due punti, frase normale)"""
    e = prev.rstrip()[-1:]
    return {"?": .55, "!": .5, ":": .4, "…": .6}.get(e, .5)

def gruppi(frasi, maxc=230):
    """C/D: unisce frasi brevi (fino a ~230 caratteri) così Kokoro legge con la prosodia del periodo, non frase per frase"""
    g = []
    for f in frasi:
        if g and len(g[-1]) + len(f) + 1 <= maxc and not g[-1].rstrip().endswith("?"): g[-1] += " " + f
        else: g.append(f)
    return g

VAR = {"A-attuale": ("say", False, 1.0), "B-pronuncia": ("pron", False, 1.0),
       "C-naturale": ("pron", True, 1.0), "D-naturale-vivace": ("pron", True, 1.06)}
only = sys.argv[1:]  # es. it1-emozione
os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs("out", exist_ok=True)
for t in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "campioni.json"))):
    if only and t["id"] not in only: continue
    for vn, (key, grp, sp) in VAR.items():
        frasi = [f[key] for f in t["frasi"]]
        parti = gruppi(frasi) if grp else frasi
        buf = [np.zeros(int(CFG["lead"] * SR), np.float32)]
        for i, p in enumerate(parti):
            if i: buf.append(np.zeros(int((pausa(parti[i-1]) if grp else CFG["pause_sentence"]) * SR), np.float32))
            buf.append(trim(tts_pause(t["lang"], p, sp)[0] if grp else tts(t["lang"], p, sp)))
        buf.append(np.zeros(int(CFG["tail"] * SR), np.float32))
        y = np.concatenate(buf); v = y[np.abs(y) > .01]
        y = limit(y * (10 ** (CFG["target_rms_dbfs"] / 20) / float(np.sqrt(np.mean(v ** 2)))), 10 ** (CFG["peak_dbfs"] / 20))
        base = f"out/{t['id']}_{vn}"
        with wave.open(base + ".wav", "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(np.clip(y * 32767, -32767, 32767).astype(np.int16).tobytes())
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", base + ".wav", "-b:a", "64k", base + ".mp3"], check=True)
        os.remove(base + ".wav")
        print(t["id"], vn, f"{len(y)/SR:.1f}s", len(parti), "chiamate", flush=True)
