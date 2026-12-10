"""Comprime l'audio generato (gen.py) e aggiorna l'elenco usato dall'app (js/data/audio-rec.js).
Uso: python3 publish.py frasi.json WORKDIR
- Per ogni guida in frasi.json: se audio/<lingua>/<luogo>-<modalità>.<impronta>.mp3 esiste già ed è nell'elenco,
  resta com'è; altrimenti si comprime il WAV generato in WORKDIR.
- MP3 mono, bitrate costante da config.json: si legge ovunque (Safari, iPhone, Android) e la ricerca al secondo è precisa.
- I file non più elencati (testi cambiati, luoghi rimossi) vengono cancellati."""
import json, os, sys, glob, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
CFG = json.load(open(os.path.join(HERE, "config.json")))
REC_JS = os.path.join(ROOT, "js", "data", "audio-rec.js")

def load_rec():
    if not os.path.exists(REC_JS): return {"voices": {}, "p": {}}
    s = open(REC_JS).read(); return json.loads(s[s.index("export const REC=") + len("export const REC="):s.rindex(";")])

def main(src, work):
    items = json.load(open(src)); old = load_rec()
    rec = {"voices": {l: {"id": v, "name": CFG["names"][l], "engine": "Kokoro-82M", "license": "Apache 2.0"} for l, v in CFG["voices"].items()},
           "kbps": CFG["kbps"], "p": {}}
    keep = set(); missing = []
    for it in items:
        lang, pid, mode, h = it["lang"], it["id"], it["mode"], it["hash"]
        name = f"{pid}-{mode}.{h}.mp3"; rel = f"audio/{lang}/{name}"; dst = os.path.join(ROOT, rel)
        prev = old["p"].get(pid, {}).get(lang, {}).get(mode)
        if prev and prev["f"] == rel and os.path.exists(dst) and os.path.getsize(dst) == prev["b"] and os.path.exists(dst[:-4] + ".json"):
            entry = prev
        else:
            base = os.path.join(work, lang, f"{pid}-{mode}")
            if not os.path.exists(base + ".json") or json.load(open(base + ".json")).get("hash") != h:
                missing.append(f"{pid}:{lang}:{mode}"); continue
            m = json.load(open(base + ".json"))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", base + ".wav", "-ac", "1", "-ar", str(CFG["sample_rate"]),
                            "-c:a", "libmp3lame", "-b:a", f"{CFG['kbps']}k", "-id3v2_version", "0", "-write_xing", "1", dst], check=True)
            json.dump({"d": m["d"], "t": m["t"]}, open(dst[:-4] + ".json", "w"), separators=(",", ":"))
            entry = {"f": rel, "d": m["d"], "b": os.path.getsize(dst), "jb": os.path.getsize(dst[:-4] + ".json")}
        rec["p"].setdefault(pid, {}).setdefault(lang, {})[mode] = entry; keep.add(rel); keep.add(rel[:-4] + ".json")
    removed = 0
    for f in glob.glob(os.path.join(ROOT, "audio", "*", "*.mp3")) + glob.glob(os.path.join(ROOT, "audio", "*", "*.json")):
        rel = os.path.relpath(f, ROOT).replace(os.sep, "/")
        if rel not in keep: os.remove(f); removed += 1
    js = ("/* Audio registrato delle audioguide. Generato da tools/audio-rec (run.py): non modificare a mano.\n"
          "   voices: voce per lingua; p: luogo → lingua → modalità → {f: file MP3, d: durata in s, b: byte, jb: byte dei tempi}.\n"
          "   I tempi d'inizio di ogni frase sono accanto al file audio (stesso nome, .json), scaricati solo con l'audio. */\n"
          "export const REC=" + json.dumps(rec, separators=(",", ":"), ensure_ascii=False) + ";\n")
    open(REC_JS, "w").write(js)
    tot = sum(v["b"] + v["jb"] for p in rec["p"].values() for l in p.values() for v in l.values())
    n = sum(len(l) for p in rec["p"].values() for l in p.values())
    print(f"audio-rec.js: {n} file in {len(rec['p'])} luoghi, {tot/1e6:.1f} MB, elenco {len(js)/1024:.1f} KB; rimossi {removed}; mancanti {len(missing)}")
    return missing

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
