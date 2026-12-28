# CHAOS

Bac a sable open world en 3D (low-poly), jouable directement dans le navigateur.
Une ville, des missions, des commerces, des voitures a voler, des explosions, la police.

## Jouer

- 3D (par defaut) : https://meir2578.github.io/chaos/
- 2D (version precedente, intacte) : https://meir2578.github.io/chaos/2d.html

## Commandes

- **ZQSD / WASD / fleches** : se deplacer (Maj pour courir)
- **Espace** : sauter (en voiture : freiner)
- **Clic gauche maintenu / bouton TIR** : tirer (rafale au pistolet) ou frapper
- **E** : monter / sortir d'un vehicule, acheter un article, comptoir
- **1 2 3 4** : armes possedees. **Q** ou bouton ARME : roue des armes au pouce
- **Souris** : camera. **Echap** : pause
- **Mobile** : joystick a gauche, glisser a droite pour la camera, boutons TIR / SAUT / ARME,
  et un bouton d'action contextuel qui s'allume (vert) quand quelque chose est a portee

## Le jeu

- Ville en monde ouvert : 64 blocs, rues, trottoirs, immeubles, parcs, place avec fontaine, reverberes,
  panneaux publicitaires, poubelles, bouches d'incendie, bancs, feux de circulation.
- **Pietons** : 26 personnages qui marchent sur les trottoirs, evitent les murs, esquivent les voitures,
  paniquent et fuient quand on tire ou qu'une voiture explose, et tombent si on les touche.
- **Circulation** : des voitures roulent sur les routes, tournent aux intersections, freinent devant
  un obstacle, et se volent comme les autres (le bouton d'action affiche CONDUIRE).
- **Cycle jour / nuit** : la ville passe du plein jour a la nuit en ~5 minutes, reverberes allumes,
  ambiance sonore synthetisee (klaxons lointains, rumeur).
- Personnage a la troisieme personne : marche, course, saut, collisions, camera qui suit.
- **Armes** : poings, pistolet (rafale), fusil a pompe (7 projectiles), lance-roquettes (degats de zone,
  explosions en chaine). Chaque arme a son modele 3D tenu a l'epaule, et sa roue de selection.
- Voitures : on vole n'importe quelle voiture, on conduit, on abime, ca explose.
- **Commerces en 3D** : on entre par la porte, la salle existe vraiment (comptoir, caissier, rayonnages,
  neons). Les articles sont des objets 3D poses sur le comptoir, avec leur prix : on s'approche et on achete
  avec E. Le panneau du comptoir reste accessible pour acheter d'un coup.
- Missions enchainees (5 types) : livrer une voiture, arriver a temps, tout detruire, eliminer une cible,
  rapporter un colis. Panneau de mission, marqueur sur la mini-carte, recompense en argent.
- Chaos : etoiles de recherche, police qui rapplique et tire, explosions, score.
- Sauvegarde locale : argent, vie, munitions, armes, missions faites, statistiques, position, qualite.

## Technique

Three.js vendorise localement (`vendor/three.min.js`, build minifiee, aucun CDN), JavaScript vanilla,
aucun build, aucun serveur. Geometrie instanciee pour les batiments, les trottoirs et les marquages :
la ville entiere tient en une poignee d'appels de dessin (~100 appels, ~29 000 triangles).
Les pietons sont dessines en 6 maillages instancies (un par partie du corps), donc 26 pietons = 6 appels.
Un reglage **QUALITE : NORMALE / BASSE** (menu pause) baisse la resolution, le nombre de pietons et de
voitures et la distance de brouillard pour les telephones modestes.

| fichier | role |
| --- | --- |
| `js3d/util.js` | maths, RNG deterministe, materiaux, textures d'enseignes |
| `js3d/city.js` | generation de la ville, collisions, commerces (murs + porte) |
| `js3d/peds.js` | pietons instancies, promenade, panique, reactions |
| `js3d/traffic.js` | circulation automobile (lanes, intersections, freinage) |
| `js3d/interiors.js` | interieurs 3D des commerces, articles et achats au comptoir |
| `js3d/weapons.js` | armes, modeles 3D tenus en main, roue de selection |
| `js3d/life.js` | cycle jour / nuit, ambiance sonore |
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
