// =====================================================================
// Projet VéloCité - 6.1 Collection ml_trajets pour prédire la durée des trajets
// mongosh --quiet --file partie6.js      (après nettoyage.js)
// Puis : mongoexport --db velocite --collection ml_trajets --type=csv \
//          --fields "heure,jour_semaine,mois,type_velo,meteo,distance_km,formule,age,quartier_depart,duree_min" \
//          --out ../notebook/ml_trajets.csv
// =====================================================================
const vel = db.getSiblingDB("velocite");
const tz = "Europe/Paris";
const t0 = new Date();
vel.trajets.aggregate([
  // trajets nettoyés : durée et distance connues, station d'arrivée connue, pas de trajet de test
  { $match: { duree_min: { $gt: 0 }, distance_km: { $type: "number", $gt: 0 },
              "arrivee.station_id": { $ne: null }, test_bascule: { $exists: false } } },
  { $lookup: { from: "usagers", localField: "usager_id", foreignField: "_id", as: "u" } }, { $unwind: "$u" },
  { $match: { "u.age": { $type: "number" } } },          // on écarte les usagers sans âge
  { $lookup: { from: "stations", localField: "depart.station_id", foreignField: "_id", as: "s" } }, { $unwind: "$s" },
  { $project: { _id: 0,
      heure: { $hour: { date: "$depart.date", timezone: tz } },
      jour_semaine: { $isoDayOfWeek: { date: "$depart.date", timezone: tz } },   // 1 = lundi ... 7 = dimanche
      mois: { $month: { date: "$depart.date", timezone: tz } },
      type_velo: "$velo.type", meteo: 1, distance_km: 1,
      formule: "$u.abonnement.formule", age: "$u.age", quartier_depart: "$s.quartier",
      duree_min: 1 } },
  { $out: "ml_trajets" }
]);
print("ml_trajets :", vel.ml_trajets.countDocuments(), "lignes en", new Date() - t0, "ms");
printjson(vel.ml_trajets.findOne({}, { _id: 0 }));
