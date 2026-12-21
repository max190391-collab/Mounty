"""Contours des glaciers (swissTLMRegio, swisstopo, données ouvertes) -> glaciers.json.
Usage : python3 prep_glaciers.py swissTLMRegio_LandCover.shp
Sortie : liste de polygones [[lat, lon, lat, lon, ...], ...] (anneaux extérieurs, simplifiés à 30 m)."""
import json, sys, pathlib
import shapefile  # pyshp
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from prep_routes import lv95_to_wgs, dp

r = shapefile.Reader(sys.argv[1])
iv = [f[0] for f in r.fields[1:]].index('OBJVAL')
out = []
for sr in r.iterShapeRecords():
    if sr.record[iv] != 'Gletscher':
        continue
    pts, parts = sr.shape.points, list(sr.shape.parts) + [len(sr.shape.points)]
    ring = [(p[0], p[1]) for p in pts[parts[0]:parts[1]]]   # anneau extérieur
    m = len(ring) // 2   # anneau fermé : simplifier les deux moitiés séparément
    ring = dp(ring[:m + 1], 30)[:-1] + dp(ring[m:], 30)
    if len(ring) < 4:
        continue
    flat = []
    for e, n in ring:
        la, lo = lv95_to_wgs(e, n)
        flat += [round(la, 4), round(lo, 4)]
    out.append(flat)
pathlib.Path(__file__).with_name('glaciers.json').write_text(json.dumps(out, separators=(',', ':')))
print(len(out), 'glaciers')
