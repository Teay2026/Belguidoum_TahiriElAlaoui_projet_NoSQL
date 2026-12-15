// =====================================================================
// Projet VéloCité - 5.3 Écritures continues pendant la bascule du replica set
// mongosh "mongodb://localhost:27018,localhost:27019,localhost:27020/?replicaSet=rsvelo" --quiet --file ecrivain.js
// Le driver suit le primary : pendant l'élection, l'écriture attend puis est rejouée (retryWrites).
// =====================================================================
const t = db.getSiblingDB("velocite").trajets;
for (let i = 1; i <= 200; i++) {
  const debut = new Date();
  t.insertOne({ usager_id: "U00001", velo: { id: "V0001", type: "mecanique" },
                depart: { station_id: "ST001", date: debut }, arrivee: { station_id: "ST002", date: debut },
                duree_min: 10, distance_km: 2.5, prix: 0, meteo: "soleil", test_bascule: i });
  const ms = new Date() - debut;
  if (i % 25 === 0 || ms > 300) print(new Date().toISOString().slice(11, 19), "insertion", i, "en", ms, "ms sur", db.hello().primary);
  sleep(200);
}
print("fin :", t.countDocuments({ test_bascule: { $exists: true } }), "trajets de test insérés");
