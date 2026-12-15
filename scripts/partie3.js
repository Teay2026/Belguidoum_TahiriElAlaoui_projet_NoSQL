// =====================================================================
// Projet VéloCité - Partie 3 : agrégation, géospatial et texte
// mongosh --quiet --file partie3.js      (après nettoyage.js)
// Les dates sont en UTC : on donne le fuseau Europe/Paris pour les heures et les mois.
// =====================================================================
const vel = db.getSiblingDB("velocite");
const tz = "Europe/Paris";
const montre = (titre, res) => { print("-- " + titre); res.forEach(d => print(JSON.stringify(d))); };

print("== 3.1 Pipelines d'agrégation");
// a. nombre de trajets et durée moyenne, par type de vélo et par météo
montre("a", vel.trajets.aggregate([
  { $group: { _id: { velo: "$velo.type", meteo: "$meteo" }, trajets: { $sum: 1 }, duree_moy: { $avg: "$duree_min" } } },
  { $project: { _id: 0, velo: "$_id.velo", meteo: "$_id.meteo", trajets: 1, duree_moy: { $round: ["$duree_moy", 1] } } },
  { $sort: { velo: 1, duree_moy: 1 } }
]));
// b. les 5 stations de départ les plus fréquentées, avec leur nom et leur quartier
montre("b", vel.trajets.aggregate([
  { $group: { _id: "$depart.station_id", departs: { $sum: 1 } } },
  { $sort: { departs: -1 } }, { $limit: 5 },
  { $lookup: { from: "stations", localField: "_id", foreignField: "_id", as: "st" } }, { $unwind: "$st" },
  { $project: { _id: 1, nom: "$st.nom", quartier: "$st.quartier", departs: 1 } }
]));
// c. répartition des trajets selon l'heure de départ (heure de Lyon)
montre("c", vel.trajets.aggregate([
  { $group: { _id: { $hour: { date: "$depart.date", timezone: tz } }, trajets: { $sum: 1 } } },
  { $sort: { _id: 1 } }, { $project: { _id: 0, heure: "$_id", trajets: 1 } }
]));
// d. chiffre d'affaires de chaque mois de 2025
montre("d", vel.trajets.aggregate([
  { $group: { _id: { $month: { date: "$depart.date", timezone: tz } }, ca: { $sum: "$prix" }, trajets: { $sum: 1 } } },
  { $sort: { _id: 1 } }, { $project: { _id: 0, mois: "$_id", ca_euros: { $round: ["$ca", 2] }, trajets: 1 } }
]));
// e. les 3 types d'incidents les plus fréquents
montre("e", vel.trajets.aggregate([
  { $unwind: "$incidents" }, { $group: { _id: "$incidents.type", n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 3 }
]));
// f. par formule : nombre d'usagers, âge moyen, nombre moyen de trajets par usager.
//    On part des 5000 usagers et on compte leurs trajets avec un index sur trajets.usager_id
//    (sans cet index, chaque $lookup relirait les 200000 trajets).
vel.trajets.createIndex({ usager_id: 1 });
const t0 = new Date();
montre("f", vel.usagers.aggregate([
  { $lookup: { from: "trajets", localField: "_id", foreignField: "usager_id", pipeline: [{ $count: "n" }], as: "nb" } },
  { $group: { _id: "$abonnement.formule", usagers: { $sum: 1 }, age_moy: { $avg: "$age" },
              trajets_moy: { $avg: { $ifNull: [{ $first: "$nb.n" }, 0] } } } },
  { $project: { _id: 0, formule: "$_id", usagers: 1, age_moy: { $round: ["$age_moy", 1] }, trajets_moy: { $round: ["$trajets_moy", 1] } } },
  { $sort: { formule: 1 } }
]));
print("durée du pipeline f :", new Date() - t0, "ms");
// g. note moyenne des avis par quartier
montre("g", vel.avis.aggregate([
  { $lookup: { from: "stations", localField: "station_id", foreignField: "_id", as: "st" } }, { $unwind: "$st" },
  { $group: { _id: "$st.quartier", note_moy: { $avg: "$note" }, avis: { $sum: 1 } } },
  { $project: { _id: 0, quartier: "$_id", note_moy: { $round: ["$note_moy", 2] }, avis: 1 } }, { $sort: { note_moy: -1 } }
]));
// h. trajets dont la station d'arrivée n'existe pas dans stations
montre("h", vel.trajets.aggregate([
  { $lookup: { from: "stations", localField: "arrivee.station_id", foreignField: "_id", as: "st" } },
  { $match: { st: { $size: 0 } } },
  { $group: { _id: "$arrivee.station_id", trajets: { $sum: 1 } } }
]));
// i. statistiques par station enregistrées dans stats_stations
vel.trajets.aggregate([
  { $group: { _id: "$depart.station_id", departs: { $sum: 1 }, duree_moy: { $avg: "$duree_min" } } },
  { $unionWith: { coll: "trajets", pipeline: [
      { $match: { "arrivee.station_id": { $ne: null } } },
      { $group: { _id: "$arrivee.station_id", arrivees: { $sum: 1 } } } ] } },
  { $group: { _id: "$_id", departs: { $sum: "$departs" }, arrivees: { $sum: "$arrivees" }, duree_moy: { $max: "$duree_moy" } } },
  { $lookup: { from: "stations", localField: "_id", foreignField: "_id", as: "st" } },
  { $project: { nom: { $first: "$st.nom" }, quartier: { $first: "$st.quartier" }, departs: 1, arrivees: 1,
                solde: { $subtract: ["$arrivees", "$departs"] }, duree_moy: { $round: ["$duree_moy", 1] } } },
  { $out: "stats_stations" }
]);
print("-- i : stats_stations contient", vel.stats_stations.countDocuments(), "stations");
montre("i (5 stations les plus déficitaires)", vel.stats_stations.find().sort({ solde: 1 }).limit(5).toArray());

print("== 3.2 Géospatial");
vel.stations.createIndex({ position: "2dsphere" });
const bellecour = { type: "Point", coordinates: [4.8320, 45.7578] };
// a. toutes les stations sont-elles à Lyon ? (distance à Bellecour)
const loin = () => vel.stations.aggregate([
  { $geoNear: { near: bellecour, distanceField: "d", spherical: true } },
  { $match: { d: { $gt: 10000 } } }, { $project: { nom: 1, position: 1, km: { $round: [{ $divide: ["$d", 1000] }, 0] } } }
]).toArray();
montre("a : stations à plus de 10 km de Bellecour", loin());
// Correction : longitude et latitude ont été inversées pour ST117
printjson(vel.stations.updateOne({ _id: "ST117" }, [{ $set: { "position.coordinates": { $reverseArray: "$position.coordinates" } } }]));
montre("a : après correction", loin());
// b. les 5 stations les plus proches de la place Bellecour, distance en mètres
montre("b", vel.stations.aggregate([
  { $geoNear: { near: bellecour, distanceField: "distance_m", spherical: true } }, { $limit: 5 },
  { $project: { _id: 1, nom: 1, distance_m: { $round: ["$distance_m", 0] } } }
]));
// c. stations à moins d'un kilomètre de la gare Part-Dieu (rayon en radians : 1 km / 6378,1 km)
print("-- c :", vel.stations.countDocuments({ position: { $geoWithin: { $centerSphere: [[4.8590, 45.7605], 1 / 6378.1] } } }), "stations");

print("== 3.3 Texte");
vel.avis.createIndex({ commentaire: "text" }, { default_language: "french" });
print("batterie :", vel.avis.countDocuments({ $text: { $search: "batterie" } }), "avis");
montre("batterie (commentaires distincts)", vel.avis.aggregate([{ $match: { $text: { $search: "batterie" } } }, { $group: { _id: "$commentaire", n: { $sum: 1 } } }]));
print("station sans application :", vel.avis.countDocuments({ $text: { $search: "station -application" } }), "avis");
montre("station sans application (commentaires distincts)", vel.avis.aggregate([{ $match: { $text: { $search: "station -application" } } },
  { $group: { _id: "$commentaire", n: { $sum: 1 } } }, { $sort: { n: -1 } }]));
