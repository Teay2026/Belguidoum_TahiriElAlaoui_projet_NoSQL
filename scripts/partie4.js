// =====================================================================
// Projet VéloCité - Partie 4 : modélisation et indexation
// mongosh --quiet --file partie4.js      (après partie3.js)
// =====================================================================
const vel = db.getSiblingDB("velocite");
// Résumé d'un explain("executionStats") : étapes du plan et compteurs
const resume = (exp) => {
  const s = exp.executionStats, etapes = [];
  for (let e = s.executionStages; e; e = e.inputStage) etapes.push(e.stage);
  return { etapes: etapes.reverse().join(" > "), keys: s.totalKeysExamined, docs: s.totalDocsExamined,
           nReturned: s.nReturned, ms: s.executionTimeMillis };
};
const erreur = (e) => (e.message.match(/E11000.*?dup key: \{[^}]*\}/) || [e.message.slice(0, 120)])[0];
const supprimeIndex = (coll, nom) => { if (vel[coll].getIndexes().some(i => i.name === nom)) vel[coll].dropIndex(nom); };

print("== 4.2 Index et preuve de leur effet (avant / après)");
const tests = [
  { titre: "2.1 c  électrique > 30 min sous la pluie", coll: "trajets", index: { meteo: 1, "velo.type": 1, duree_min: 1 },
    requete: c => c.find({ "velo.type": "electrique", duree_min: { $gt: 30 }, meteo: "pluie" }) },
  { titre: "2.1 f  incident de type freins", coll: "trajets", index: { "incidents.type": 1 },
    requete: c => c.find({ "incidents.type": "freins" }) },
  { titre: "2.1 g  10 plus longs trajets de janvier (tri)", coll: "trajets", index: { distance_km: -1, "depart.date": 1 },
    requete: c => c.find({ "depart.date": { $gte: ISODate("2025-01-01"), $lt: ISODate("2025-02-01") } }).sort({ distance_km: -1 }).limit(10) },
  { titre: "2.1 h  3e page des avis à 1 étoile (tri)", coll: "avis", index: { note: 1, date: -1, _id: -1 },
    requete: c => c.find({ note: 1 }).sort({ date: -1, _id: -1 }).skip(40).limit(20) },
];
for (const t of tests) {
  const nom = Object.entries(t.index).map(([k, v]) => k + "_" + v).join("_");
  supprimeIndex(t.coll, nom);
  const avant = resume(t.requete(vel[t.coll]).explain("executionStats"));
  vel[t.coll].createIndex(t.index);
  const apres = resume(t.requete(vel[t.coll]).explain("executionStats"));
  print(t.titre + "   index " + JSON.stringify(t.index));
  print("   avant :", JSON.stringify(avant));
  print("   après :", JSON.stringify(apres));
}

print("== 4.3 Règle ESR : trajets électriques d'un usager, du plus récent au plus ancien");
const usager = "U00001";
const q43 = () => vel.trajets.find({ usager_id: usager, "velo.type": "electrique" }).sort({ "depart.date": -1 });
const A = { usager_id: 1, "velo.type": 1, "depart.date": -1 };   // Égalité, Égalité, Sort
const B = { "depart.date": -1, usager_id: 1, "velo.type": 1 };   // Sort d'abord
vel.trajets.createIndex(A); vel.trajets.createIndex(B);
print("trajets de", usager, ":", vel.trajets.countDocuments({ usager_id: usager }), "dont électriques :", vel.trajets.countDocuments({ usager_id: usager, "velo.type": "electrique" }));
print("index A", JSON.stringify(A), "->", JSON.stringify(resume(q43().hint(A).explain("executionStats"))));
print("index B", JSON.stringify(B), "->", JSON.stringify(resume(q43().hint(B).explain("executionStats"))));
print("plan choisi sans hint :", q43().explain().queryPlanner.winningPlan.inputStage ? JSON.stringify(q43().explain().queryPlanner.winningPlan.inputStage.keyPattern) : "?");
vel.trajets.dropIndex(B);   // B ne sert à rien : on ne le garde pas

print("== 4.4 Index particuliers");
// Index unique sur l'email : sans partialFilterExpression, les 25 usagers sans email (retiré au nettoyage)
// seraient tous indexés avec null et feraient un doublon.
supprimeIndex("usagers", "email_1");
try { vel.usagers.createIndex({ email: 1 }, { unique: true }); print("unique simple : créé"); }
catch (e) { print("unique simple :", erreur(e)); }
print("unique partiel :", vel.usagers.createIndex({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: "string" } } }));
// Sur la base brute (avant nettoyage, restaurée dans velocite_brut par partie4.sh), l'index unique échoue sur les vrais doublons
const brut = db.getSiblingDB("velocite_brut");
if (brut.usagers.countDocuments() > 0) {
  try { brut.usagers.createIndex({ email: 1 }, { unique: true }); print("base brute : créé"); }
  catch (e) { print("base brute :", erreur(e)); }
}
// Index sur les badges : c'est un index multikey (une entrée par badge)
vel.usagers.createIndex({ badges: 1 });
const ex = vel.usagers.find({ badges: "écolo" }).explain("executionStats");
print("badges_1 multikey :", ex.queryPlanner.winningPlan.inputStage.isMultiKey, "| entrées :", vel.usagers.validate().keysPerIndex.badges_1, "pour", vel.usagers.countDocuments(), "usagers");

print("== 4.5 Coût des index de trajets");
printjson(vel.trajets.stats().indexSizes);
print("totalIndexSize :", vel.trajets.totalIndexSize(), "octets | données :", vel.trajets.stats().storageSize, "octets");
