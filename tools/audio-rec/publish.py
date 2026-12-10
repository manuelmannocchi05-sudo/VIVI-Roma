"""Comprime l'audio generato (gen.py) e scrive l'elenco usato dall'app (js/data/audio-rec.js).
Uso: python3 publish.py --it DIR --en DIR [--kbps 48]
- File: audio/<lingua>/<luogo>-<modalità>.<hash>.mp3 (l'hash del testo cambia se cambia il testo: niente cache vecchie).
- MP3 mono 24 kHz a bitrate costante: si legge ovunque (Safari, iPhone, Android) e la ricerca al secondo è precisa.
- I file di versioni precedenti della stessa guida vengono rimossi."""
import json, os, sys, glob, subprocess, argparse
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ap = argparse.ArgumentParser(); ap.add_argument("--it"); ap.add_argument("--en"); ap.add_argument("--kbps", type=int, default=48)
a = ap.parse_args()
VOICE_INFO = {
  "if_sara": {"name": "Sara", "engine": "Kokoro-82M", "license": "Apache-2.0"},
  "im_nicola": {"name": "Nicola", "engine": "Kokoro-82M", "license": "Apache-2.0"},
  "af_heart": {"name": "Heart", "engine": "Kokoro-82M", "license": "Apache-2.0"},
  "bf_emma": {"name": "Emma", "engine": "Kokoro-82M", "license": "Apache-2.0"},
  "it_IT-paola-medium": {"name": "Paola", "engine": "Piper", "license": "Piper voice (vedi crediti)"},
  "en_GB-cori-medium": {"name": "Cori", "engine": "Piper", "license": "CC BY 4.0 (vedi crediti)"},
}
rec = {"voices": {}, "p": {}}
for lang in ("it", "en"):
    d = getattr(a, lang)
    if not d: continue
    out = os.path.join(ROOT, "audio", lang); os.makedirs(out, exist_ok=True)
    for j in sorted(glob.glob(os.path.join(d, lang, "*.json"))):
        m = json.load(open(j)); wav = j[:-5] + ".wav"
        name = f"{m['id']}-{m['mode']}.{m['hash']}.mp3"; dst = os.path.join(out, name)
        for old in glob.glob(os.path.join(out, f"{m['id']}-{m['mode']}.*.mp3")):
            if old != dst: os.remove(old)
        if not os.path.exists(dst):
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame",
                            "-b:a", f"{a.kbps}k", "-id3v2_version", "0", "-write_xing", "1", dst], check=True)
        rec["voices"][lang] = dict(VOICE_INFO.get(m["voice"], {"name": m["voice"]}), id=m["voice"])
        rec["p"].setdefault(m["id"], {}).setdefault(lang, {})[m["mode"]] = {
            "f": f"audio/{lang}/{name}", "d": m["d"], "b": os.path.getsize(dst), "t": m["t"]}
js = ("/* Audio registrato delle audioguide (progetto pilota). Generato da tools/audio-rec/publish.py: non modificare a mano.\n"
      "   voices: voce per lingua; p: luogo → lingua → modalità → {f: file, d: durata in s, b: byte, t: inizio di ogni frase in s} */\n"
      "export const REC=" + json.dumps(rec, separators=(",", ":"), ensure_ascii=False) + ";\n")
open(os.path.join(ROOT, "js", "data", "audio-rec.js"), "w").write(js)
tot = sum(v["b"] for p in rec["p"].values() for l in p.values() for v in l.values())
print(f"audio-rec.js: {len(rec['p'])} luoghi, {tot/1e6:.1f} MB di audio, elenco {len(js)/1024:.1f} KB")
