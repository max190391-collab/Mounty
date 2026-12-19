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
- `.github/workflows/pages.yml` : regénère et publie la page sur GitHub Pages chaque jour à 7 h 50 et à 17 h 40 (heure d'hiver de Zurich), et à chaque modification.

Données : SLF, MeteoSuisse via Open-Meteo, swisstopo, Terrain Tiles (AWS), Roundshot.
