// =====================================================================
// Projet VéloCité - Partie 2 : requêtes CRUD et qualité des données
// mongosh --quiet --file partie2.js     (avant nettoyage.js pour l'audit 2.2)
// Le nettoyage (2.3) est dans nettoyage.js. Les mises à jour métier (2.4) sont à la fin.
// =====================================================================
const vel = db.getSiblingDB("velocite");
const montre = (titre, curseur, n) => { print("-- " + titre); printjson(curseur.limit(n).toArray()); };

print("== 2.1 Requêtes de recherche");
// a. stations de Confluence, de la plus grande à la plus petite capacité
montre("a", vel.stations.find({ quartier: "Confluence" }, { _id: 0, nom: 1, capacite: 1 }).sort({ capacite: -1 }), 12);
// b. usagers de moins de 25 ans abonnés à la formule annuelle
print("b :", vel.usagers.countDocuments({ age: { $lt: 25 }, "abonnement.formule": "annuel" }), "usagers");
montre("b (extrait)", vel.usagers.find({ age: { $lt: 25 }, "abonnement.formule": "annuel" }, { prenom: 1, nom: 1, age: 1 }), 3);
// c. trajets en vélo électrique de plus de 30 minutes par temps de pluie
const qc = { "velo.type": "electrique", duree_min: { $gt: 30 }, meteo: "pluie" };
print("c :", vel.trajets.countDocuments(qc), "trajets");
montre("c (extrait)", vel.trajets.find(qc, { _id: 0, usager_id: 1, duree_min: 1, meteo: 1, "velo.type": 1 }), 3);
// d. usagers qui ont à la fois les badges écolo et lève-tôt
print("d :", vel.usagers.countDocuments({ badges: { $all: ["écolo", "lève-tôt"] } }), "usagers");
montre("d (extrait)", vel.usagers.find({ badges: { $all: ["écolo", "lève-tôt"] } }, { prenom: 1, nom: 1, badges: 1 }), 3);
// e. stations qui ont une borne électrique mais pas d'abri
const qe = { $and: [{ services: "borne_electrique" }, { services: { $ne: "abri" } }] };
print("e :", vel.stations.countDocuments(qe), "stations");
montre("e (extrait)", vel.stations.find(qe, { nom: 1, services: 1 }), 3);
// f. trajets qui ont connu un incident de type freins
print("f :", vel.trajets.countDocuments({ "incidents.type": "freins" }), "trajets");
montre("f (extrait)", vel.trajets.find({ "incidents.type": "freins" }, { _id: 0, usager_id: 1, "velo.id": 1, incidents: 1 }), 2);
// g. les 10 trajets les plus longs (en distance) de janvier 2025 (dates en UTC)
montre("g", vel.trajets.find({ "depart.date": { $gte: ISODate("2025-01-01"), $lt: ISODate("2025-02-01") } },
  { _id: 0, usager_id: 1, distance_km: 1, "depart.date": 1 }).sort({ distance_km: -1 }), 10);
// h. 3e page de 20 avis à 1 étoile, du plus récent au plus ancien (on trie aussi sur _id pour une pagination stable)
montre("h", vel.avis.find({ note: 1 }, { _id: 0, station_id: 1, commentaire: 1, date: 1 }).sort({ date: -1, _id: -1 }).skip(40), 20);

print("== 2.2 Audit de qualité (nombre de documents concernés)");
const idsStations = vel.stations.distinct("_id");
const audit = [
  ["stations.capacite en texte", vel.stations.countDocuments({ capacite: { $type: "string" } })],
  ["stations hors de Lyon (coordonnées)", vel.stations.countDocuments({ "position.coordinates.0": { $not: { $gte: 4.7, $lte: 5.0 } } })],
  ["usagers sans âge", vel.usagers.countDocuments({ age: { $exists: false } })],
  ["usagers.age en texte", vel.usagers.countDocuments({ age: { $type: "string" } })],
  ["usagers.ville mal écrite", vel.usagers.countDocuments({ ville: { $regex: /^\s*lyon\s*$/i, $ne: "Lyon" } })],
  ["usagers dont l'email est en double", vel.usagers.aggregate([
      { $group: { _id: "$email", n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }, { $group: { _id: null, n: { $sum: "$n" } } }
    ]).toArray()[0].n],
  ["trajets.duree_min négative ou nulle", vel.trajets.countDocuments({ duree_min: { $lte: 0 } })],
  ["trajets.distance_km nulle", vel.trajets.countDocuments({ distance_km: 0 })],
  ["trajets vers une station inexistante", vel.trajets.countDocuments({ "arrivee.station_id": { $nin: idsStations } })],
];
audit.forEach(([defaut, n]) => print(defaut.padEnd(40), n));
print("emails distincts en double :", vel.usagers.aggregate([{ $group: { _id: "$email", n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }, { $count: "n" }]).toArray()[0].n);
print("stations d'arrivée inexistantes :", JSON.stringify(vel.trajets.distinct("arrivee.station_id", { "arrivee.station_id": { $nin: idsStations } })));
print("durée négative cohérente avec les dates :", vel.trajets.countDocuments({ duree_min: { $lt: 0 },
  $expr: { $eq: [{ $abs: "$duree_min" }, { $dateDiff: { startDate: "$depart.date", endDate: "$arrivee.date", unit: "minute" } }] } }));

// =====================================================================
// 2.4 Mises à jour métier (à lancer une seule fois : $inc n'est pas rejouable)
// =====================================================================
print("== 2.4 Mises à jour métier");
// Créditer 5 euros aux usagers qui ont le badge 100_trajets
print("usagers 100_trajets :", vel.usagers.countDocuments({ badges: "100_trajets" }));
printjson(vel.usagers.updateMany({ badges: "100_trajets" }, { $inc: { porte_monnaie: 5 } }));
// Badge fidèle pour les inscrits avant 2023, sans doublon ($addToSet n'ajoute pas un badge déjà présent)
printjson(vel.usagers.updateMany({ inscription: { $lt: ISODate("2023-01-01") } }, { $addToSet: { badges: "fidèle" } }));
printjson(vel.usagers.updateMany({ inscription: { $lt: ISODate("2023-01-01") } }, { $addToSet: { badges: "fidèle" } }));   // 2e fois : rien ne change
// Nouvelle station ST121 avec un upsert, lancé deux fois
const nouvelle = { nom: "Gerland - Stade", quartier: "Gerland", position: { type: "Point", coordinates: [4.83200, 45.72400] },
                   capacite: 20, services: ["borne_electrique", "abri"], mise_en_service: ISODate("2026-01-15T00:00:00Z") };
printjson(vel.stations.updateOne({ _id: "ST121" }, { $set: nouvelle }, { upsert: true }));
printjson(vel.stations.updateOne({ _id: "ST121" }, { $set: nouvelle }, { upsert: true }));
print("stations :", vel.stations.countDocuments());
