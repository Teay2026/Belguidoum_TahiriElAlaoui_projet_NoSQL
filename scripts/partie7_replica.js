// =====================================================================
// Projet VéloCité - Partie 7 (replica set de la partie 5) : R2 transactions, R4 change streams
// mongosh "mongodb://localhost:27018,localhost:27019,localhost:27020/?replicaSet=rsvelo" --quiet --file partie7_replica.js
// =====================================================================
const vel = db.getSiblingDB("velocite");

print("== R2 Transactions multi-documents");
const session = db.getMongo().startSession();
const us = session.getDatabase("velocite").usagers;
const solde = id => vel.usagers.findOne({ _id: id }).porte_monnaie;
function transfert(de, vers, montant) {
  session.startTransaction({ readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
  try {
    if (us.findOne({ _id: de }).porte_monnaie < montant) throw new Error("solde insuffisant");
    us.updateOne({ _id: de }, { $inc: { porte_monnaie: -montant } });
    us.updateOne({ _id: vers }, { $inc: { porte_monnaie: montant } });
    session.commitTransaction();
    print("  transaction validée");
  } catch (e) { session.abortTransaction(); print("  transaction annulée :", e.message); }
}
const riche = vel.usagers.findOne({ porte_monnaie: { $gte: 30 } })._id;
const pauvre = vel.usagers.findOne({ porte_monnaie: { $lt: 5 } })._id;
print("avant  :", riche, solde(riche), "|", pauvre, solde(pauvre));
print(riche, "donne 10 euros à", pauvre); transfert(riche, pauvre, 10);
print("après  :", riche, solde(riche), "|", pauvre, solde(pauvre));
print(pauvre, "veut donner 50 euros à", riche); transfert(pauvre, riche, 50);
print("après  :", riche, solde(riche), "|", pauvre, solde(pauvre));
// Sur un serveur seul (sans replica set), la transaction est refusée
const seul = new Mongo("mongodb://localhost:27017/?retryWrites=false").startSession();
seul.startTransaction();
try { seul.getDatabase("velocite").usagers.updateOne({ _id: riche }, { $inc: { porte_monnaie: 0 } }); seul.commitTransaction(); }
catch (e) { print("serveur seul :", e.message.slice(0, 90)); }

print("== R4 Change streams : afficher en temps réel les nouveaux trajets avec incident");
const flux = vel.trajets.watch([{ $match: { operationType: "insert", "fullDocument.incidents": { $exists: true } } }]);
const trajet = (usager, incidents) => Object.assign({ usager_id: usager, velo: { id: "V0042", type: "electrique" },
  depart: { station_id: "ST014", date: new Date() }, duree_min: 12, test_flux: true }, incidents ? { incidents } : {});
vel.trajets.insertOne(trajet("U00001"));                                                    // sans incident
vel.trajets.insertOne(trajet("U00002", [{ type: "freins", signale_a: new Date() }]));       // avec incident
const fin = Date.now() + 5000;
while (Date.now() < fin) {
  const ev = flux.tryNext();
  if (ev) print("  événement reçu :", ev.operationType, ev.fullDocument.usager_id, JSON.stringify(ev.fullDocument.incidents.map(i => i.type)));
}
flux.close();
print("trajets de test insérés :", vel.trajets.countDocuments({ test_flux: true }), "| supprimés :", vel.trajets.deleteMany({ test_flux: true }).deletedCount);
