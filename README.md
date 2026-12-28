# CHAOS

Bac a sable open world en 3D (low-poly), jouable directement dans le navigateur.
Une ville, des missions, des commerces, des voitures a voler, des explosions, la police.

## Jouer

- 3D (par defaut) : https://meir2578.github.io/chaos/
- 2D (version precedente, intacte) : https://meir2578.github.io/chaos/2d.html

## Commandes

- **ZQSD / WASD / fleches** : se deplacer (Maj pour courir)
- **Espace** : sauter (en voiture : freiner)
- **Clic gauche / bouton TIR** : tirer (pistolet) ou frapper
- **E** : monter / sortir d'un vehicule, entrer dans un commerce
- **F** : pistolet / poings
- **Souris** : camera. **Echap** : pause
- **Mobile** : joystick a gauche, glisser a droite pour la camera, boutons E / SAUT / TIR

## Le jeu

- Ville en monde ouvert : 64 blocs, rues, trottoirs, immeubles, parcs, place avec fontaine, reverberes.
- Personnage a la troisieme personne : marche, course, saut, collisions, camera qui suit.
- Voitures : on vole n'importe quelle voiture garee, on conduit, on abime, ca explose.
- Commerces : SUPERETTE (soin, munitions, nourriture), RESTO DU COIN (repas), GARAGE CHAOS (reparation, munitions).
- Missions enchainees (5 types) : livrer une voiture, arriver a temps, tout detruire, eliminer une cible, rapporter un colis. Panneau de mission, marqueur sur la mini-carte, recompense en argent.
- Chaos : etoiles de recherche, police qui rapplique et tire, explosions, score.
- Sauvegarde locale : argent, vie, munitions, missions faites, statistiques, position.

## Technique

Three.js vendorise localement (`vendor/three.min.js`, build minifiee, aucun CDN), JavaScript vanilla,
aucun build, aucun serveur. Geometrie instanciee pour les batiments, les trottoirs et les marquages :
la ville entiere tient en une poignee d'appels de dessin (~80 appels, ~22 000 triangles).

| fichier | role |
| --- | --- |
| `js3d/util.js` | maths, RNG deterministe, materiaux, textures d'enseignes |
| `js3d/city.js` | generation de la ville, collisions, commerces |
| `js3d/player.js` | personnage 3D, deplacements, camera |
| `js3d/cars.js` | vehicules, conduite, degats, explosions |
| `js3d/missions.js` | missions, cibles, marqueurs |
| `js3d/shops.js` | magasin, restaurant, garage |
| `js3d/police.js` | etoiles de recherche et poursuite |
| `js3d/fx.js` | particules, explosions, incendies |
| `js3d/ui.js` | HUD, mini-carte, ecrans |
| `js3d/input.js` | clavier, souris, tactile |
| `js3d/save.js` | sauvegarde locale (localStorage) |
| `js3d/game.js` | boucle de jeu, actions, visee assistee |

La version 2D reste dans `2d.html`, `js/` et `css/style.css`.
