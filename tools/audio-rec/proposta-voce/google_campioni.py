"""Campioni voce con Google Text-to-Speech (voci Chirp 3 HD). Gira su GitHub Actions con la chiave nel secret
GOOGLE_TTS_KEY: la chiave non passa mai in chat né nei file. Solo libreria standard di Python.
Sicurezza costi: si ferma prima di chiamare l'API se i caratteri superano max_chars (la quota gratuita è molto più alta).
Scrive google-out/<id>_<voce>.mp3 e google-out/report.json (voci trovate, caratteri usati, errori)."""
import base64, json, os, sys, urllib.request, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
CFG = json.load(open(os.path.join(HERE, "google.json")))
OUT = os.path.join(HERE, "google-out"); os.makedirs(OUT, exist_ok=True)
KEY = os.environ.get("GOOGLE_TTS_KEY", "").strip()
API = "https://texttospeech.googleapis.com/v1"
rep = {"run": CFG["run"], "voci": {}, "file": [], "caratteri": 0, "errori": []}

def save():
    json.dump(rep, open(os.path.join(OUT, "report.json"), "w"), ensure_ascii=False, indent=1)

def call(path, body=None):
    req = urllib.request.Request(f"{API}/{path}{'&' if '?' in path else '?'}key={KEY}",
                                 data=json.dumps(body).encode() if body else None,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r: return json.load(r)

def errore(e):
    msg = e.read().decode(errors="replace")[:600] if isinstance(e, urllib.error.HTTPError) else str(e)
    return msg.replace(KEY, "***") if KEY else msg

if not KEY:
    rep["errori"].append("Secret GOOGLE_TTS_KEY mancante: nessuna chiamata eseguita."); save(); sys.exit(0)

# 1) voci Chirp 3 HD realmente disponibili (nessun nome inventato)
for lang, code in CFG["lingue"].items():
    try:
        vs = [v for v in call(f"voices?languageCode={code}")["voices"] if "Chirp3-HD" in v["name"] and code in v["languageCodes"]]
    except Exception as e:
        rep["errori"].append(f"elenco voci {code}: {errore(e)}"); save(); sys.exit(0)
    m = sorted(v["name"] for v in vs if v.get("ssmlGender") == "MALE")
    f = sorted(v["name"] for v in vs if v.get("ssmlGender") == "FEMALE")
    n = CFG["voci_per_lingua"] // 2
    pref = CFG.get("preferite", {}).get(lang)
    rep["voci"][lang] = {"disponibili": len(vs), "maschili": m, "femminili": f,
                         "scelte": pref or (m[:n] + f[:n])}

# 2) tetto di sicurezza sui caratteri
need = sum(len(t["text"]) * len(rep["voci"][t["lang"]]["scelte"]) for t in CFG["testi"])
rep["caratteri_previsti"] = need
if need > CFG["max_chars"]:
    rep["errori"].append(f"{need} caratteri > tetto {CFG['max_chars']}: fermo."); save(); sys.exit(0)

# 3) sintesi: un testo intero per richiesta (intonazione del discorso, non frase per frase)
for t in CFG["testi"]:
    code = CFG["lingue"][t["lang"]]
    for name in rep["voci"][t["lang"]]["scelte"]:
        try:
            r = call("text:synthesize", {"input": {"text": t["text"]}, "voice": {"languageCode": code, "name": name},
                                         "audioConfig": {"audioEncoding": "MP3", "sampleRateHertz": 24000}})
            fn = f"{t['id']}_{name.split('-')[-1]}.mp3"
            open(os.path.join(OUT, fn), "wb").write(base64.b64decode(r["audioContent"]))
            rep["file"].append(fn); rep["caratteri"] += len(t["text"])
        except Exception as e:
            rep["errori"].append(f"{t['id']} {name}: {errore(e)}")
        save()
print(json.dumps(rep, ensure_ascii=False, indent=1))
