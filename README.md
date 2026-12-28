# CHAOS

Bac a sable open world en vue de dessus, jouable directement dans le navigateur.
Une ville, des voitures a voler, des pietons, des armes, des explosions, la police.

## Jouer

https://meir2578.github.io/chaos/

## Commandes

- **ZQSD / WASD / fleches** : se deplacer (Maj pour courir)
- **Clic gauche / Espace** : frapper ou tirer
- **E** : monter / sortir d'un vehicule
- **1 2 3** : poing / pistolet / roquettes
- **Echap** : pause
- **Mobile** : joystick a gauche, boutons TIR / E / ARME a droite

## Technique

Canvas 2D, JavaScript vanilla, aucun build, aucune dependance.
Tout est statique : un simple dossier servi par GitHub Pages suffit.

| fichier | role |
| --- | --- |
| `js/util.js` | maths, RNG, grille spatiale |
| `js/world.js` | generation et dessin de la ville |
| `js/cars.js` | vehicules, conduite, degats |
| `js/peds.js` | pietons et panique |
| `js/player.js` | personnage, armes, balles |
| `js/police.js` | etoiles de recherche et riposte |
| `js/fx.js` | particules, explosions, incendies |
| `js/audio.js` | tout le son synthetise en WebAudio |
| `js/ui.js` | HUD, ecrans |
| `js/save.js` | sauvegarde locale (localStorage) |
| `js/game.js` | boucle de jeu, camera |

La sauvegarde locale garde le meilleur score, les statistiques cumulees,
la position et les armes debloquees. Aucun compte, aucun serveur.
