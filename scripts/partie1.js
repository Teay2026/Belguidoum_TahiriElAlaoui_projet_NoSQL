// =====================================================================
// Projet VéloCité - Partie 1 : mise en place et exploration
// Lancer dans un terminal : mongosh --quiet --file partie1.js
// (la base est d'abord générée avec : mongosh --file generer_velocite.js)
// =====================================================================
const vel = db.getSiblingDB("velocite");

print("== 1.1 Vérification de la génération");
print("collections :", vel.getCollectionNames().sort().join(", "));
print("trajets en vélo électrique :", vel.trajets.countDocuments({ "velo.type": "electrique" }));   // attendu : 70117
print("avis à 5 étoiles :", vel.avis.countDocuments({ note: 5 }));                                // attendu : 957

print("== 1.2 Exploration (complète l'onglet Schema de Compass)");
for (const c of ["stations", "usagers", "trajets", "avis"]) print(c, ":", vel[c].countDocuments(), "documents");

// Types réellement présents pour quelques champs : un champ qui a plusieurs types est un indice de défaut
const types = (coll, champ) => vel[coll].aggregate([
  { $group: { _id: { $type: "$" + champ }, n: { $sum: 1 } } }, { $sort: { n: -1 } }
]).toArray().map(t => t._id + " : " + t.n).join(" | ");
print("stations.capacite ->", types("stations", "capacite"));
print("usagers.age       ->", types("usagers", "age"));
print("trajets.duree_min ->", types("trajets", "duree_min"));

// Valeurs fréquentes de la ville : la même ville apparaît sous plusieurs écritures
printjson(vel.usagers.aggregate([{ $group: { _id: "$ville", n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray());

// Bornes de quelques champs numériques : des valeurs impossibles apparaissent
printjson(vel.trajets.aggregate([{ $group: { _id: null,
  duree_min: { $min: "$duree_min" }, duree_max: { $max: "$duree_min" },
  distance_min: { $min: "$distance_km" }, distance_max: { $max: "$distance_km" } } }]).toArray());
