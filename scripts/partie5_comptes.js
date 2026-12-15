// =====================================================================
// Projet VéloCité - 5.2 Comptes selon le principe du moindre privilège (à créer avant d'activer l'authentification)
// mongosh --quiet --file partie5_comptes.js
// Mots de passe de démonstration pour notre serveur local de test.
// =====================================================================
const admin = db.getSiblingDB("admin");
const cree = (user, pwd, roles) => { if (!admin.getUser(user)) admin.createUser({ user, pwd, roles }); };
cree("app_velocite", "VeloApp-2026", [{ role: "readWrite", db: "velocite" }]);      // l'application : lit et écrit dans velocite
cree("analyste", "VeloLecture-2026", [{ role: "read", db: "velocite" }]);           // l'analyste : lecture seule
cree("sauvegarde", "VeloBackup-2026", [{ role: "backup", db: "admin" }]);           // la sauvegarde : rôle backup (mongodump)
admin.getUsers().users.filter(u => ["app_velocite", "analyste", "sauvegarde"].includes(u.user))
  .forEach(u => print(u.user.padEnd(13), u.roles.map(r => r.role + " sur " + r.db).join(", ")));
