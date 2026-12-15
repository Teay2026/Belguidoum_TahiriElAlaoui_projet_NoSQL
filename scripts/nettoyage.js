// =====================================================================
// Projet VéloCité - 2.3 Nettoyage des données
// mongosh --quiet --file nettoyage.js
// Le script peut être rejoué : une deuxième exécution ne trouve plus rien à corriger.
// Pour chaque défaut : nombre de documents concernés avant, correction, nombre après.
// La station aux coordonnées inversées est corrigée dans partie3.js (3.2 a).
// =====================================================================
const vel = db.getSiblingDB("velocite");
const etape = (titre, coll, filtre, action) => {
  const avant = vel[coll].countDocuments(filtre);
  const res = avant ? action() : null;
  const apres = vel[coll].countDocuments(filtre);
  print(titre.padEnd(48), "avant :", String(avant).padStart(4), " corrigés :", String(res ? res.modifiedCount : 0).padStart(4), " après :", apres);
};

// 1. capacite en texte -> nombre (CORRIGER : la valeur est juste, seul le type est faux)
etape("stations.capacite en texte -> entier", "stations", { capacite: { $type: "string" } },
  () => vel.stations.updateMany({ capacite: { $type: "string" } }, [{ $set: { capacite: { $toInt: "$capacite" } } }]));

// 2. age en texte -> nombre (CORRIGER)
etape("usagers.age en texte -> entier", "usagers", { age: { $type: "string" } },
  () => vel.usagers.updateMany({ age: { $type: "string" } }, [{ $set: { age: { $toInt: "$age" } } }]));

// 3. age manquant (CONSERVER : on ne peut pas inventer l'âge ; $avg ignore les valeurs absentes)
print("usagers sans âge (conservés)".padEnd(48), "avant :", vel.usagers.countDocuments({ age: { $exists: false } }));

// 4. ville mal écrite (lyon, LYON, " Lyon ") -> "Lyon" (CORRIGER : même ville, saisie hétérogène)
etape("usagers.ville -> Lyon", "usagers", { ville: { $regex: /^\s*lyon\s*$/i, $ne: "Lyon" } },
  () => vel.usagers.updateMany({ ville: { $regex: /^\s*lyon\s*$/i, $ne: "Lyon" } }, { $set: { ville: "Lyon" } }));

// 5. emails en double (CORRIGER : on garde l'email sur le compte le plus ancien et on le retire de l'autre ;
//    on ne supprime pas le compte car il a des trajets)
const doublons = vel.usagers.aggregate([
  { $sort: { inscription: 1 } },
  { $group: { _id: "$email", ids: { $push: "$_id" }, n: { $sum: 1 } } },
  { $match: { _id: { $ne: null }, n: { $gt: 1 } } }
]).toArray();
const aRetirer = doublons.flatMap(d => d.ids.slice(1));
const avantDoublons = doublons.reduce((s, d) => s + d.n, 0);
const resEmail = aRetirer.length ? vel.usagers.updateMany({ _id: { $in: aRetirer } }, { $unset: { email: "" } }) : { modifiedCount: 0 };
const apresDoublons = vel.usagers.aggregate([{ $match: { email: { $type: "string" } } }, { $group: { _id: "$email", n: { $sum: 1 } } },
  { $match: { n: { $gt: 1 } } }]).toArray().length;
print("usagers.email en double -> retiré (compte récent)".padEnd(48), "avant :", String(avantDoublons).padStart(4),
      " corrigés :", String(resEmail.modifiedCount).padStart(4), " après :", apresDoublons);

// 6. duree_min négative -> valeur absolue (CORRIGER : |duree| est égale à l'écart entre les deux dates)
etape("trajets.duree_min négative -> valeur absolue", "trajets", { duree_min: { $lt: 0 } },
  () => vel.trajets.updateMany({ duree_min: { $lt: 0 } }, [{ $set: { duree_min: { $abs: "$duree_min" } } }]));

// 7. distance_km = 0 -> null (CONSERVER le trajet mais marquer la distance comme inconnue : impossible de la retrouver)
etape("trajets.distance_km nulle -> null", "trajets", { distance_km: 0 },
  () => vel.trajets.updateMany({ distance_km: 0 }, { $set: { distance_km: null } }));

// 8. station d'arrivée inexistante (ST999) -> null (CONSERVER le trajet : départ, durée et prix restent valables)
const idsStations = vel.stations.distinct("_id");
const filtreST = { "arrivee.station_id": { $nin: idsStations.concat([null]) } };
etape("trajets.arrivee.station_id inexistante -> null", "trajets", filtreST,
  () => vel.trajets.updateMany(filtreST, { $set: { "arrivee.station_id": null } }));

print("Bilan : stations", vel.stations.countDocuments(), "| usagers", vel.usagers.countDocuments(), "| trajets", vel.trajets.countDocuments(), "| avis", vel.avis.countDocuments());
