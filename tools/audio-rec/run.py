"""VIVI Voice — generazione automatica dell'audio registrato (una sola voce per lingua, impostazioni in config.json).
Uso (dalla cartella del progetto):
    python3 tools/audio-rec/run.py              # tutti i luoghi: genera solo ciò che manca o il cui testo è cambiato
    python3 tools/audio-rec/run.py pantheon,trevi
    python3 tools/audio-rec/run.py --check      # solo i controlli
Passi: esporta le frasi (export.mjs) → confronta le impronte con i file già pubblicati → genera con Kokoro solo le guide
nuove o modificate (gen.py) → comprime e aggiorna l'elenco (publish.py) → controlli (check.py) → node tools/stamp.mjs.
La cartella di lavoro (WAV e tempi) è .audio-work/, esclusa da git: si può cancellare dopo la pubblicazione."""
import json, os, sys, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
WORK = os.path.join(ROOT, ".audio-work"); SRC = os.path.join(WORK, "frasi.json")
sys.path.insert(0, HERE)
import publish

def sh(*a): subprocess.run(a, cwd=ROOT, check=True)

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    os.makedirs(WORK, exist_ok=True)
    with open(SRC, "w") as f:
        subprocess.run(["node", os.path.join(HERE, "export.mjs"), args[0] if args else "all"], cwd=ROOT, check=True, stdout=f)
    if "--check" not in sys.argv:
        rec = publish.load_rec(); todo = []
        for it in json.load(open(SRC)):
            r = rec["p"].get(it["id"], {}).get(it["lang"], {}).get(it["mode"])
            if not (r and f".{it['hash']}.mp3" in r["f"] and os.path.exists(os.path.join(ROOT, r["f"]))):
                todo.append(f"{it['id']}:{it['lang']}:{it['mode']}")
        print(f"da generare: {len(todo)} guide", flush=True)
        if todo:
            sh(sys.executable, os.path.join(HERE, "gen.py"), SRC, WORK, "--only", ",".join(todo))
        if args:   # aggiornamento parziale: l'elenco deve comunque contenere tutti i luoghi
            with open(SRC, "w") as f:
                subprocess.run(["node", os.path.join(HERE, "export.mjs"), "all"], cwd=ROOT, check=True, stdout=f)
        missing = publish.main(SRC, WORK)
        if missing: print("ATTENZIONE: senza audio (useranno la voce del dispositivo):", ", ".join(missing[:20]))
        sh("node", "tools/stamp.mjs")
    sh(sys.executable, os.path.join(HERE, "check.py"), SRC, WORK, "--json", os.path.join(WORK, "controlli.json"))

if __name__ == "__main__":
    main()
