"""Controllo oggettivo di intelligibilità: trascrive l'audio generato con Whisper (faster-whisper, locale)
e misura l'errore sulle parole (WER) rispetto al testo letto, più la quota di nomi propri riconosciuti.
Non misura la naturalezza della voce: serve solo a scoprire parole e nomi pronunciati male.
Uso: python3 asr_check.py frasi.json DIR1 [DIR2 ...]"""
import json, sys, re, os, unicodedata
from faster_whisper import WhisperModel
import jiwer, wave
import numpy as np
def load16k(f):
    with wave.open(f) as w: sr=w.getframerate(); x=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32)/32768
    n=int(len(x)*16000/sr); return np.interp(np.linspace(0,len(x)-1,n),np.arange(len(x)),x).astype(np.float32)

src = {(x["id"], x["lang"], x["mode"]): x for x in json.load(open(sys.argv[1]))}
model = WhisperModel(os.environ.get("ASR_MODEL", "small"), device="cpu", compute_type="int8")

def norm(s):
    s = unicodedata.normalize("NFKC", s.lower()).replace("’", "'")
    s = re.sub(r"[^\w\s']", " ", s)
    return re.sub(r"\s+", " ", s).strip()

def names(s):
    toks = re.findall(r"\b[A-ZÀ-Ý][\wà-ÿ']+", s)
    first = set(m.group(1) for m in re.finditer(r"(?:^|[.!?]\s+)([A-ZÀ-Ý][\wà-ÿ']+)", s))
    return [t for t in toks if t not in first]

for d in sys.argv[2:]:
    for lang in ("it", "en"):
        p = os.path.join(d, lang)
        if not os.path.isdir(p): continue
        for f in sorted(os.listdir(p)):
            if not f.endswith(".wav"): continue
            meta = json.load(open(os.path.join(p, f[:-4] + ".json")))
            item = src[(meta["id"], lang, meta["mode"])]
            ref = " ".join(x["say"] for x in item["flat"])
            segs, _ = model.transcribe(load16k(os.path.join(p, f)), language=lang, beam_size=5, vad_filter=False)
            hyp = " ".join(s.text for s in segs)
            w = jiwer.wer(norm(ref), norm(hyp))
            nm = names(" ".join(x["text"] for x in item["flat"]))
            hn = norm(hyp)
            ok = [n for n in nm if norm(n) in hn]
            miss = sorted(set(n for n in nm if norm(n) not in hn))
            print(json.dumps({"dir": d, "voice": meta["voice"], "file": f, "wer": round(w, 3),
                              "names": f"{len(ok)}/{len(nm)}", "missed": miss[:12]}, ensure_ascii=False), flush=True)
