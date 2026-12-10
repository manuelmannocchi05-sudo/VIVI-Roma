"""Genera l'audio registrato delle audioguide, frase per frase, con tempi di inizio di ogni frase.
Uso: python3 gen.py frasi.json OUTDIR [--only id:lang:mode,...]   (voce, pause e volume da config.json)
     python3 gen.py frasi.json OUTDIR --engine piper --voice it=...,en=...   (solo per confronti)
Per ogni guida scrive OUTDIR/<lang>/<id>-<mode>.wav e OUTDIR/<lang>/<id>-<mode>.json (tempi in secondi, hash del testo).
Gli strumenti di generazione (Kokoro Apache-2.0, Piper GPL-3, espeak-ng GPL-3) servono solo qui, non nell'app."""
import json, os, sys, argparse, time, wave
import numpy as np

CFG = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "config.json")))
SR_OUT = CFG["sample_rate"]
PAUSE_SENT, PAUSE_CHAP, LEAD, TAIL = CFG["pause_sentence"], CFG["pause_chapter"], CFG["lead"], CFG["tail"]

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("out")
ap.add_argument("--engine", default=CFG["engine"]); ap.add_argument("--voice", default=",".join(f"{k}={v}" for k, v in CFG["voices"].items()))
ap.add_argument("--only", default=""); ap.add_argument("--speed", type=float, default=CFG["speed"])
ap.add_argument("--piper-dir", default="/tmp/tts")
a = ap.parse_args()
voices = dict(x.split("=") for x in a.voice.split(","))
only = set(filter(None, a.only.split(",")))
items = [x for x in json.load(open(a.src)) if (not only or f"{x['id']}:{x['lang']}:{x['mode']}" in only) and x["lang"] in voices]

def resample(x, sr):
    if sr == SR_OUT: return x
    n = int(round(len(x) * SR_OUT / sr))
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)

def limit(y, ceil):
    """limitatore morbido: i rari picchi oltre l'80% del massimo vengono arrotondati sotto «ceil», il resto non cambia"""
    k = 0.8 * ceil; a = np.abs(y); over = a > k
    y = y.copy(); y[over] = np.sign(y[over]) * (k + (ceil - k) * np.tanh((a[over] - k) / (ceil - k)))
    return y

def trim(x, thr=0.004):
    """toglie il silenzio iniziale/finale della frase, così le pause sono quelle decise qui"""
    idx = np.where(np.abs(x) > thr)[0]
    if not len(idx): return x
    a0 = max(0, idx[0] - int(0.02 * SR_OUT)); a1 = min(len(x), idx[-1] + int(0.06 * SR_OUT))
    return x[a0:a1]

if a.engine == "kokoro":
    import espeakng_loader
    os.environ.setdefault("PHONEMIZER_ESPEAK_LIBRARY", espeakng_loader.get_library_path())
    os.environ.setdefault("ESPEAK_DATA_PATH", espeakng_loader.get_data_path())
    import torch; torch.set_num_threads(os.cpu_count() or 2)
    from kokoro import KPipeline
    pipes = {}
    def say(lang, text):
        v = voices[lang]
        code = "i" if lang == "it" else v[0]
        if code not in pipes: pipes[code] = KPipeline(lang_code=code)
        parts = [r.audio.numpy() if hasattr(r.audio, "numpy") else np.asarray(r.audio) for r in pipes[code](text, voice=v, speed=a.speed)]
        return np.concatenate(parts).astype(np.float32), 24000
else:
    from piper import PiperVoice
    from piper.config import SynthesisConfig
    pv = {}
    def say(lang, text):
        v = voices[lang]
        if v not in pv: pv[v] = PiperVoice.load(os.path.join(a.piper_dir, v + ".onnx"))
        cfg = SynthesisConfig(length_scale=1.0 / a.speed)
        chunks = list(pv[v].synthesize(text, syn_config=cfg))
        x = np.concatenate([np.frombuffer(c.audio_int16_bytes, dtype=np.int16) for c in chunks]).astype(np.float32) / 32768
        return x, chunks[0].sample_rate

t0 = time.time(); tot = 0
for it in items:
    d = os.path.join(a.out, it["lang"]); os.makedirs(d, exist_ok=True)
    base = os.path.join(d, f"{it['id']}-{it['mode']}")
    if os.path.exists(base + ".json") and json.load(open(base + ".json")).get("hash") == it["hash"]:
        continue
    buf = [np.zeros(int(LEAD * SR_OUT), np.float32)]; pos = LEAD; starts = []; secs = []; prev = None
    for f in it["flat"]:
        if prev is not None:
            g = PAUSE_CHAP if f["c"] != prev else PAUSE_SENT
            buf.append(np.zeros(int(g * SR_OUT), np.float32)); pos += g
        for attempt in range(3):
            try:
                x, sr = say(it["lang"], f["say"]); x = trim(resample(x, sr)); break
            except Exception as e:
                print("riprovo:", it["id"], e, flush=True)
                if attempt == 2: raise
        starts.append(round(pos, 2)); secs.append(round(len(x) / SR_OUT, 2)); buf.append(x); pos += len(x) / SR_OUT; prev = f["c"]
    buf.append(np.zeros(int(TAIL * SR_OUT), np.float32))
    y = np.concatenate(buf)
    # volume uniforme: RMS delle parti parlate a target_rms_dbfs, senza superare peak_dbfs
    voiced = y[np.abs(y) > 0.01]
    rms = float(np.sqrt(np.mean(voiced ** 2))) if len(voiced) else 1e-3
    peak = float(np.max(np.abs(y))) or 1
    g = 10 ** (CFG["target_rms_dbfs"] / 20) / rms
    y = limit(y * g, 10 ** (CFG["peak_dbfs"] / 20))
    y = np.clip(y * 32767, -32767, 32767).astype(np.int16)
    with wave.open(base + ".wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR_OUT); w.writeframes(y.tobytes())
    dur = len(y) / SR_OUT; tot += dur
    json.dump({"id": it["id"], "lang": it["lang"], "mode": it["mode"], "hash": it["hash"], "engine": a.engine,
               "voice": voices[it["lang"]], "d": round(dur, 2), "t": starts, "s": secs,
               "chars": [len(f["say"]) for f in it["flat"]], "gain_db": round(20 * np.log10(g), 2)}, open(base + ".json", "w"))
    print(f"{it['lang']} {it['id']} {it['mode']}: {dur:.1f}s ({time.time()-t0:.0f}s)", flush=True)
print(f"FINE audio {tot/60:.1f} min in {(time.time()-t0)/60:.1f} min", flush=True)
