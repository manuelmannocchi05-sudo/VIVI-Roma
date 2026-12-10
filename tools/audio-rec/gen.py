"""Genera l'audio registrato delle audioguide, frase per frase, con tempi di inizio di ogni frase.
Uso: python3 gen.py frasi.json OUTDIR --engine kokoro|piper --voice it=if_sara,en=af_heart [--only id:lang:mode,...]
Per ogni guida scrive OUTDIR/<lang>/<id>-<mode>.wav e OUTDIR/<lang>/<id>-<mode>.json (tempi in secondi, hash del testo).
Gli strumenti di generazione (Kokoro Apache-2.0, Piper GPL-3, espeak-ng GPL-3) servono solo qui, non nell'app."""
import json, os, sys, argparse, time, wave
import numpy as np

SR_OUT = 24000
PAUSE_SENT, PAUSE_CHAP, LEAD, TAIL = 0.38, 1.05, 0.25, 0.7

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("out")
ap.add_argument("--engine", default="kokoro"); ap.add_argument("--voice", default="it=if_sara,en=af_heart")
ap.add_argument("--only", default=""); ap.add_argument("--speed", type=float, default=1.0)
ap.add_argument("--piper-dir", default="/tmp/tts")
a = ap.parse_args()
voices = dict(x.split("=") for x in a.voice.split(","))
only = set(filter(None, a.only.split(",")))
items = [x for x in json.load(open(a.src)) if (not only or f"{x['id']}:{x['lang']}:{x['mode']}" in only) and x["lang"] in voices]

def resample(x, sr):
    if sr == SR_OUT: return x
    n = int(round(len(x) * SR_OUT / sr))
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)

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
    buf = [np.zeros(int(LEAD * SR_OUT), np.float32)]; pos = LEAD; starts = []; prev = None
    for f in it["flat"]:
        if prev is not None:
            g = PAUSE_CHAP if f["c"] != prev else PAUSE_SENT
            buf.append(np.zeros(int(g * SR_OUT), np.float32)); pos += g
        x, sr = say(it["lang"], f["say"]); x = trim(resample(x, sr))
        starts.append(round(pos, 2)); buf.append(x); pos += len(x) / SR_OUT; prev = f["c"]
    buf.append(np.zeros(int(TAIL * SR_OUT), np.float32))
    y = np.concatenate(buf); peak = float(np.max(np.abs(y))) or 1
    y = (y / peak * 0.89 * 32767).astype(np.int16)        # normalizzazione di picco (~ -1 dBFS)
    with wave.open(base + ".wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR_OUT); w.writeframes(y.tobytes())
    dur = len(y) / SR_OUT; tot += dur
    json.dump({"id": it["id"], "lang": it["lang"], "mode": it["mode"], "hash": it["hash"], "engine": a.engine,
               "voice": voices[it["lang"]], "d": round(dur, 2), "t": starts}, open(base + ".json", "w"))
    print(f"{it['lang']} {it['id']} {it['mode']}: {dur:.1f}s ({time.time()-t0:.0f}s)", flush=True)
print(f"FINE audio {tot/60:.1f} min in {(time.time()-t0)/60:.1f} min", flush=True)
