// =====================================================================
// Projet VéloCité - Partie 7 (serveur habituel) : R1 validation de schéma, R3 fonctions de fenêtre
// mongosh --quiet --file partie7.js
// R2 (transactions) et R4 (change streams) demandent un replica set : voir partie7_replica.js
// =====================================================================
const vel = db.getSiblingDB("velocite");

print("== R1 Validation de schéma");
vel.runCommand({ collMod: "trajets", validator: {} });                     // pour pouvoir rejouer le script
vel.trajets.deleteMany({ test_R1: { $exists: true } });
vel.trajets.insertOne({ usager_id: "U00001", duree_min: -5, test_R1: "déjà là" });   // document invalide inséré AVANT la règle
const regle = { $jsonSchema: { bsonType: "object", required: ["usager_id"],
  properties: { usager_id: { bsonType: "string" }, duree_min: { bsonType: ["int", "long", "double"], minimum: 0 } } } };
printjson(vel.runCommand({ collMod: "trajets", validator: regle, validationLevel: "strict", validationAction: "error" }));
const essai = (titre, f) => { try { f(); print(titre, ": accepté"); } catch (e) { print(titre, ":", e.codeName || e.name, "-", e.message.split("\n")[0].slice(0, 70)); } };
essai("durée négative", () => vel.trajets.insertOne({ usager_id: "U00042", duree_min: -3, test_R1: "nouveau" }));
essai("sans usager_id", () => vel.trajets.insertOne({ duree_min: 12, test_R1: "nouveau" }));
essai("trajet valide", () => vel.trajets.insertOne({ usager_id: "U00042", duree_min: 12, test_R1: "nouveau" }));
print("documents existants qui violent la règle :", vel.trajets.countDocuments({ $nor: [regle] }));
essai("modifier le document invalide (strict)", () => vel.trajets.updateOne({ test_R1: "déjà là" }, { $set: { meteo: "soleil" } }));
vel.trajets.deleteMany({ test_R1: { $exists: true } });                     // la suppression reste permise

print("== R3 Fonctions de fenêtre : départs par jour de ST014 et moyenne mobile sur 7 jours");
const r3 = vel.trajets.aggregate([
  { $match: { "depart.station_id": "ST014" } },
  { $group: { _id: { $dateTrunc: { date: "$depart.date", unit: "day", timezone: "Europe/Paris" } }, departs: { $sum: 1 } } },
  { $setWindowFields: { sortBy: { _id: 1 }, output: {
      moyenne_7j: { $avg: "$departs", window: { range: [-6, 0], unit: "day" } } } } },
  { $project: { _id: 0, jour: { $dateToString: { date: "$_id", format: "%Y-%m-%d", timezone: "Europe/Paris" } },
                departs: 1, moyenne_7j: { $round: ["$moyenne_7j", 1] } } }
]).toArray();
print(r3.length, "jours");
r3.slice(0, 10).forEach(d => print(JSON.stringify(d)));
print("...");
r3.slice(180, 185).forEach(d => print(JSON.stringify(d)));
