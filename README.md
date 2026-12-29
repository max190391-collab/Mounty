# SkiCondis

Carte des conditions de ski de randonnée en Suisse : où trouver de la bonne neige, et pour quel risque d'avalanche.

Elle croise :
- le bulletin d'avalanches du SLF (niveau, sous-niveau, expositions et altitudes critiques) ;
- les mesures des stations SLF (hauteur de neige, vent, température) ;
- la météo MeteoSuisse ICON-CH2 (neige fraîche, pluie, isotherme 0 °C, vent, nébulosité) ;
- le relief (pente et exposition, environ 30 m) ;
- des observations de webcams d'altitude (réseau Roundshot).

Le risque est exprimé avec la méthode de réduction de Munter (risque résiduel, RR ≤ 1 = standard).

**C'est une aide à la préparation, pas un outil officiel.** Elle ne remplace ni la lecture complète du bulletin, ni l'observation sur le terrain.

## Fonctionnement

- `template.html` : la page (Leaflet). Le bulletin et la météo se chargent en direct dans le navigateur.
- `build_snow.py` : récupère les mesures des stations SLF (leur API ne se lit pas depuis un navigateur), ajoute `observations.json` s'il existe, et écrit `skicondis.html`.
- `fetch_webcams.py` : télécharge un panorama récent d'environ 45 webcams d'altitude, pour la consultation quotidienne.
- `.github/workflows/pages.yml` : regénère et publie la page sur GitHub Pages après chaque nouveau bulletin du SLF et au moins toutes les 4 h en journée (`tel/build/verifier.py` décide), et à chaque modification.
- `tel/` : la version téléphone, servie sous `/tel/`. `tel/site` contient la page et ses données fixes (relief, raideur, réseau d'itinéraires swisstopo, sommets, cabanes) ; `tel/build/live.py` calcule chaque jour la neige et le risque avec le moteur de `skicondis.html`. `node tel/test/tel.js` la teste au format d'un téléphone.

Données : SLF, MeteoSuisse via Open-Meteo, swisstopo, Terrain Tiles (AWS), Roundshot, Camptocamp (CC BY-SA et CC BY-NC-ND), Skitour (CC BY-SA).
