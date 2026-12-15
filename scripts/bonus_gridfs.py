"""
Projet VéloCité - Bonus GridFS : stocker les contrats d'abonnement en PDF.
python3 bonus_gridfs.py      (serveur habituel, base velocite ; demande pymongo et matplotlib)
Chaque contrat est rangé dans GridFS avec l'usager dans ses métadonnées, puis relu et comparé à l'original.
"""
import hashlib, io
import gridfs
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from pymongo import MongoClient

db = MongoClient("mongodb://localhost:27017")["velocite"]
fs = gridfs.GridFS(db)

def contrat_pdf(u):
    """Petit contrat d'abonnement d'une page, au format PDF."""
    fig = plt.figure(figsize=(8.27, 11.69))
    lignes = [f"Contrat d'abonnement VéloCité n° {u['_id']}", "",
              f"Usager : {u['prenom']} {u['nom']}", f"Formule : {u['abonnement']['formule']}",
              f"Prix mensuel : {u['abonnement']['prix_mensuel']} euros",
              f"Inscription : {u['inscription']:%d/%m/%Y}"] + [""] * 3 + \
             ["Le service de vélos en libre-service est accessible 24 h sur 24."] * 40
    fig.text(0.08, 0.95, "\n".join(lignes), va="top", fontsize=10, family="monospace")
    buf = io.BytesIO(); fig.savefig(buf, format="pdf"); plt.close(fig)
    return buf.getvalue()

for u in db.usagers.find({"_id": {"$in": ["U00001", "U00002", "U00003"]}}):
    nom = f"contrat_{u['_id']}.pdf"
    for ancien in fs.find({"filename": nom}):               # on peut rejouer le script
        fs.delete(ancien._id)
    data = contrat_pdf(u)
    fid = fs.put(data, filename=nom, contentType="application/pdf",
                 metadata={"usager_id": u["_id"], "type": "contrat"})
    relu = fs.get(fid).read()
    print(f"{nom} : {len(data)} octets, {db.fs.chunks.count_documents({'files_id': fid})} morceau(x), "
          f"identique à l'original : {hashlib.sha256(relu).hexdigest() == hashlib.sha256(data).hexdigest()}")

print("fichiers dans fs.files :", db.fs.files.count_documents({"metadata.type": "contrat"}))
f = db.fs.files.find_one({"metadata.usager_id": "U00002"}, {"_id": 0, "filename": 1, "length": 1, "chunkSize": 1, "metadata": 1})
print("contrat de U00002 :", f)
