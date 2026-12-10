"""Applica un file di arricchimento (patch-*.json) ai sorgenti delle audioguide (01–19.json).
   chiave «capitolo»  → testo aggiunto in coda al capitolo; «capitolo=» → capitolo sostituito;
   «quick» → aggiunto in coda; «cur» → impostata se assente, altrimenti aggiunta in coda."""
import json,sys,glob,os
D=os.path.dirname(os.path.abspath(__file__))
src={}
for f in sorted(glob.glob(os.path.join(D,"[0-9][0-9].json"))):
    for k in json.load(open(f)):src[k]=f
for pf in sys.argv[1:]:
    patch=json.load(open(pf))
    files={}
    for pid,langs in patch.items():
        f=src[pid];data=files.setdefault(f,json.load(open(f)))
        for L,ch in langs.items():
            g=data[pid][L]
            for k,v in ch.items():
                rep=k.endswith("=");k=k.rstrip("=")
                if k=="quick":g["quick"]=v if rep else g["quick"].rstrip()+" "+v
                elif k=="cur":g["cur"]=v if (rep or not g.get("cur")) else g["cur"].rstrip()+" "+v
                elif k=="hook":g["hook"]=v
                else:
                    assert k in g["full"],(pid,L,k)
                    g["full"][k]=v if rep else g["full"][k].rstrip()+" "+v
    for f,data in files.items():json.dump(data,open(f,"w"),ensure_ascii=False,indent=0)
    print(pf,"applicato a",len(files),"file")
