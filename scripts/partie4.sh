#!/bin/zsh
# Projet VéloCité - 4.4 : restaurer la base brute (dump fait juste après la génération) dans velocite_brut
# pour montrer l'échec de l'index unique sur les emails avant nettoyage, puis la supprimer.
mongorestore --nsInclude "velocite.usagers" --nsFrom "velocite.*" --nsTo "velocite_brut.*" ~/sauvegardes/velocite_brut
mongosh --quiet --file partie4.js
mongosh --quiet --eval 'db.getSiblingDB("velocite_brut").dropDatabase()'
