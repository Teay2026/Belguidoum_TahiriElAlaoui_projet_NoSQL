# Projet VéloCité

Amin Belguidoum & Youness Tahiri El Alaoui

Télécom Paris, DATA-IA-EXE705 : Bases de données non relationnelles

## Contenu du dépôt

- `Rapport_Projet_NoSQL_TAHIRI_EL_ALAOUI_BELGUIDOUM.pdf` : le rapport
- `scripts/` : les scripts MongoDB (mongosh), shell et Python
- `notebook/partie6_ml.ipynb` : le notebook de la partie 6 (déjà exécuté)

## Pour tout rejouer

Serveur MongoDB 8.0 sur localhost:27017, terminal ouvert dans `scripts/`.

1. `mongosh --file generer_velocite.js` (script fourni, non modifié), puis
   `mongodump --db velocite --out ~/sauvegardes/velocite_brut` (base brute, utilisée en 4.4)
2. `mongosh --quiet --file partie1.js`
3. `mongosh --quiet --file partie2.js` (2.1, 2.2 et 2.4 : les mises à jour 2.4 ne se lancent qu'une fois)
4. `mongosh --quiet --file nettoyage.js` (2.3, peut être rejoué)
5. `mongosh --quiet --file partie3.js`
6. `./partie4.sh` (restaure la base brute dans velocite_brut, lance partie4.js puis supprime velocite_brut)
7. `partie5.sh` : sauvegarde, comptes (partie5_comptes.js), authentification et replica set (ecrivain.js).
   Notre serveur tourne dans le conteneur Docker mongo-lab : les commandes docker sont à adapter à une autre installation.
8. `mongosh --quiet --file partie6.js`, puis la commande mongoexport écrite en tête du script, puis le notebook
9. `mongosh --quiet --file partie7.js`, puis
   `mongosh "mongodb://localhost:27018,localhost:27019,localhost:27020/?replicaSet=rsvelo" --quiet --file partie7_replica.js`
10. `python3 bonus_gridfs.py` (bonus GridFS)
