#!/bin/zsh
# =====================================================================
# Projet VéloCité - Partie 5 : administration et réplication (commandes du terminal)
# Notre serveur habituel est le conteneur Docker mongo-lab (MongoDB 8.0, port 27017, volume mongo-data).
# Les commandes mongosh correspondantes sont dans partie5.js.
# =====================================================================
ARCHIVE=$HOME/sauvegardes/velocite.archive.gz

# 5.1 Sauvegarde compressée, perte de la collection avis, restauration de cette seule collection
mongosh --quiet --eval "db.getSiblingDB('velocite').avis.countDocuments()"
mongodump --db velocite --archive=$ARCHIVE --gzip
mongosh --quiet --eval "db.getSiblingDB('velocite').avis.drop()"
mongosh --quiet --eval "db.getSiblingDB('velocite').avis.countDocuments()"
mongorestore --archive=$ARCHIVE --gzip --nsInclude "velocite.avis"
mongosh --quiet --eval "db.getSiblingDB('velocite').avis.countDocuments()"

# 5.2 Sécurité : création des comptes (partie5.js, section 5.2), puis activation de l'authentification.
# On relance les mêmes données (volume mongo-data) dans un conteneur temporaire avec --auth.
mongosh --quiet --file partie5_comptes.js
docker stop mongo-lab
docker run --rm -d --name mongo-auth -p 127.0.0.1:27017:27017 -v mongo-data:/data/db mongo:8.0 --auth
#   ... démonstrations avec chaque compte (voir le rapport) :
#   mongosh -u app_velocite -p --authenticationDatabase admin
#   mongosh -u analyste -p --authenticationDatabase admin
#   mongodump -u sauvegarde --authenticationDatabase admin --db velocite --archive=$HOME/sauvegardes/velocite_sauvegarde.archive.gz --gzip
# Retour au serveur sans authentification pour la suite du projet
docker stop mongo-auth          # le conteneur se supprime tout seul (--rm)
docker start mongo-lab

# 5.3 Replica set local à 3 membres (ports 27018 à 27020) et restauration de la base
mkdir -p ~/rs_velocite/n1 ~/rs_velocite/n2 ~/rs_velocite/n3
mongod --replSet rsvelo --port 27018 --dbpath ~/rs_velocite/n1 > ~/rs_velocite/n1.log 2>&1 &
mongod --replSet rsvelo --port 27019 --dbpath ~/rs_velocite/n2 > ~/rs_velocite/n2.log 2>&1 &
mongod --replSet rsvelo --port 27020 --dbpath ~/rs_velocite/n3 > ~/rs_velocite/n3.log 2>&1 &
sleep 5
mongosh --port 27018 --quiet --eval 'rs.initiate({ _id: "rsvelo", members: [ { _id: 0, host: "localhost:27018" }, { _id: 1, host: "localhost:27019" }, { _id: 2, host: "localhost:27020" } ] })'
sleep 10
RS="mongodb://localhost:27018,localhost:27019,localhost:27020/?replicaSet=rsvelo"
mongorestore --uri "$RS" --archive=$ARCHIVE --gzip
# Bascule : on écrit en continu (ecrivain.js) et on arrête le primary (SIGINT, comme un Ctrl+C)
mongosh "$RS" --quiet --file ecrivain.js > ~/rs_velocite/ecrivain.log 2>&1 &
sleep 6
pkill -INT -f "mongod --replSet rsvelo --port 27018"
sleep 15
mongosh --port 27019 --quiet --eval 'rs.status().members.map(m => m.name + " " + m.stateStr)'
# L'ancien primary revient en secondary et rattrape les écritures
mongod --replSet rsvelo --port 27018 --dbpath ~/rs_velocite/n1 > ~/rs_velocite/n1.log 2>&1 &
sleep 30
mongosh --port 27018 --quiet --eval 'rs.status().members.map(m => m.name + " " + m.stateStr)'
tail -4 ~/rs_velocite/ecrivain.log
for p in 27018 27019 27020; do mongosh --port $p --quiet --eval 'db.getSiblingDB("velocite").trajets.countDocuments()'; done
