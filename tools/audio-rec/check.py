"""Controlli automatici dell'audio pubblicato. Uso: python3 check.py frasi.json [WORKDIR] [--json report.json]
Per ogni guida dell'elenco (frasi.json, tutte le lingue e modalità):
- completezza: c'è il file MP3 con l'impronta del testo attuale, e i tempi di tutte le frasi;
- integrità: MP3 mono, bitrate di config.json, peso e durata uguali a quelli dell'elenco;
- durata: entro i limiti della modalità;
- volume: livello del parlato e picco uniformi, nessuna saturazione;
- silenzi: nessuna pausa interna più lunga di 1,6 s, inizio e fine brevi;
- corrispondenza testo-audio: numero di frasi, e (con WORKDIR) velocità di ogni frase plausibile:
  una frase troncata o ripetuta dalla sintesi ha una durata anomala rispetto al numero di caratteri.
Esce con codice 1 se qualcosa non va."""
import json, os, sys, subprocess, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
CFG = json.load(open(os.path.join(HERE, "config.json")))
DUR = {"quick": (25, 80), "cur": (10, 95), "full": (100, 330)}
SR = 16000

def load_rec():
    s = open(os.path.join(ROOT, "js", "data", "audio-rec.js")).read()
    return json.loads(s[s.index("export const REC=") + len("export const REC="):s.rindex(";")])

def probe(f):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,channels,bit_rate,sample_rate:format=duration",
                          "-of", "json", f], capture_output=True, text=True, check=True).stdout
    j = json.loads(out); st = j["streams"][0]
    return st["codec_name"], int(st["channels"]), int(st.get("bit_rate", 0)), int(st["sample_rate"]), float(j["format"]["duration"])

def pcm(f):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768

def analyse(x):
    fr = int(0.03 * SR); n = len(x) // fr; e = x[:n * fr].reshape(n, fr)
    db = 20 * np.log10(np.sqrt(np.mean(e ** 2, axis=1)) + 1e-9)
    silent = db < -45
    runs, cur = [], 0
    for s in silent:
        if s: cur += 1
        else:
            if cur: runs.append(cur)
            cur = 0
    lead = int(np.argmax(~silent)) * 0.03; tail = int(np.argmax(~silent[::-1])) * 0.03
    inner = max([r for r in runs[1:]] or [0]) * 0.03
    voiced = x[np.abs(x) > 0.01]
    rms = 20 * np.log10(np.sqrt(np.mean(voiced ** 2)) + 1e-9) if len(voiced) else -99
    return {"rms": round(float(rms), 1), "peak": round(float(20 * np.log10(np.max(np.abs(x)) + 1e-9)), 1),
            "clip": int(np.sum(np.abs(x) >= 0.999)), "lead": round(float(lead), 2), "tail": round(float(tail), 2), "maxgap": round(float(inner), 2)}

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    items = json.load(open(args[0])); work = args[1] if len(args) > 1 else None
    rep_path = sys.argv[sys.argv.index("--json") + 1] if "--json" in sys.argv else None
    rec = load_rec(); errs, rows = [], []
    for it in items:
        key = f"{it['id']}:{it['lang']}:{it['mode']}"
        r = rec["p"].get(it["id"], {}).get(it["lang"], {}).get(it["mode"])
        if not r: errs.append(f"{key}: manca l'audio"); continue
        f = os.path.join(ROOT, r["f"]); jf = f[:-4] + ".json"
        if f".{it['hash']}.mp3" not in r["f"]: errs.append(f"{key}: audio non aggiornato al testo"); continue
        if not os.path.exists(f) or os.path.getsize(f) != r["b"]: errs.append(f"{key}: file mancante o peso diverso"); continue
        t = json.load(open(jf))["t"]
        if len(t) != it["n"]: errs.append(f"{key}: {len(t)} tempi per {it['n']} frasi")
        codec, ch, br, sr, d = probe(f)
        if codec != "mp3" or ch != 1 or abs(br - CFG["kbps"] * 1000) > 2000: errs.append(f"{key}: formato {codec} {ch}ch {br}bps")
        if abs(d - r["d"]) > 0.3: errs.append(f"{key}: durata {d:.1f}s invece di {r['d']}")
        lo, hi = DUR[it["mode"]]
        if not lo <= d <= hi: errs.append(f"{key}: durata {d:.0f}s fuori da {lo}-{hi}s")
        a = analyse(pcm(f)); a.update(key=key, d=round(d, 1))
        if abs(a["rms"] - CFG["target_rms_dbfs"]) > 1.5: errs.append(f"{key}: volume {a['rms']} dBFS")
        if a["peak"] > -0.1 or a["clip"] > 5: errs.append(f"{key}: saturazione (picco {a['peak']} dBFS, {a['clip']} campioni)")
        if a["maxgap"] > 1.6: errs.append(f"{key}: silenzio interno di {a['maxgap']} s")
        if a["lead"] > 0.6 or a["tail"] > 1.2: errs.append(f"{key}: silenzio iniziale/finale {a['lead']}/{a['tail']} s")
        if work and os.path.exists(os.path.join(work, it["lang"], f"{it['id']}-{it['mode']}.json")):
            m = json.load(open(os.path.join(work, it["lang"], f"{it['id']}-{it['mode']}.json")))
            if m.get("hash") == it["hash"] and m.get("s"):
                rates = [s / max(1, c) for s, c in zip(m["s"], m["chars"])]
                for i, (s, c) in enumerate(zip(m["s"], m["chars"])):
                    q = s / max(1, c)
                    if c >= 25 and not 0.035 <= q <= 0.11: errs.append(f"{key}: frase {i+1} anomala ({s}s per {c} caratteri)")
                a["rate"] = round(float(np.median(rates)), 4)
        rows.append(a)
    tot_d = sum(x["d"] for x in rows)
    rms = [x["rms"] for x in rows]
    print(f"controllati {len(rows)} file su {len(items)}; durata {tot_d/60:.1f} min; volume {min(rms) if rms else 0}..{max(rms) if rms else 0} dBFS; errori {len(errs)}")
    for e in errs[:60]: print("ERR", e)
    if rep_path: json.dump({"rows": rows, "errors": errs}, open(rep_path, "w"), ensure_ascii=False)
    sys.exit(1 if errs else 0)

if __name__ == "__main__":
    main()
