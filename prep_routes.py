#!/usr/bin/env python3
"""Prépare routes.json pour SkiCondis à partir des itinéraires de ski swisstopo / CAS (données ouvertes).

Usage : python3 prep_routes.py [routes.gpkg]  (sinon télécharge le jeu de données sur data.geo.admin.ch)
Écrit routes.json à côté du script : [[id, nom, difficulté, sommet, altitude, lien CAS, [lat, lon, lat, lon, …]], …]
Tracés simplifiés (Douglas-Peucker, 25 m) et convertis de LV95 en WGS84.
"""
import io, json, math, pathlib, sqlite3, struct, sys, tempfile, urllib.request, zipfile

HERE = pathlib.Path(__file__).resolve().parent
URL = 'https://data.geo.admin.ch/ch.swisstopo-karto.skitouren/skitouren/skitouren_2056.gpkg.zip'


def lv95_to_wgs(e, n):
    y, x = (e - 2600000) / 1e6, (n - 1200000) / 1e6
    lon = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y ** 3
    lat = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.0140 * x ** 3
    return lat * 100 / 36, lon * 100 / 36


def parse_gpkg(blob):
    flags = blob[3]
    env = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(flags >> 1) & 7]
    return parse_wkb(memoryview(blob)[8 + env:])


def parse_wkb(b):
    lines = []
    def rd(off):
        bo = '<' if b[off] == 1 else '>'
        t, = struct.unpack_from(bo + 'I', b, off + 1)
        dims = 3 if (t // 1000 in (1, 2) or t & 0x80000000) else 2
        if t // 1000 == 3: dims = 4
        base = (t & 0xFFFF) % 1000
        off += 5
        if base == 2:
            n, = struct.unpack_from(bo + 'I', b, off); off += 4
            pts = [struct.unpack_from(bo + 'dd', b, off + i * 8 * dims) for i in range(n)]
            lines.append(pts); return off + n * 8 * dims
        if base in (5, 7):
            n, = struct.unpack_from(bo + 'I', b, off); off += 4
            for _ in range(n): off = rd(off)
            return off
        raise ValueError('type %d' % t)
    rd(0)
    return lines


def dp(pts, tol):
    if len(pts) < 3: return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, c = stack.pop(); (x1, y1), (x2, y2) = pts[a], pts[c]
        dx, dy = x2 - x1, y2 - y1; L = math.hypot(dx, dy)
        best, bi = 0, -1
        for i in range(a + 1, c):
            # boucle ou aller-retour fermé : distance au point de départ, sinon tout le morceau disparaît
            d = abs(dy * (pts[i][0] - x1) - dx * (pts[i][1] - y1)) / L if L > 1 else math.hypot(pts[i][0] - x1, pts[i][1] - y1)
            if d > best: best, bi = d, i
        if best > tol: keep[bi] = True; stack += [(a, bi), (bi, c)]
    return [p for p, k in zip(pts, keep) if k]


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else None
    if not src:
        data = urllib.request.urlopen(URL, timeout=300).read()
        tmp = tempfile.mkdtemp()
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            name = [n for n in z.namelist() if 'ski_routes' in n and n.endswith('.gpkg')][0]
            z.extract(name, tmp); src = str(pathlib.Path(tmp) / name)
    con = sqlite3.connect(src)
    out = []
    for fid, geom, name, dfr, dde, tgt, talt, url in con.execute(
            'select fid, geom, name, difficulty_fr, difficulty_de, target_name, target_altitude, url_sac_fr from ski_routes_2056'):
        try:
            lines = parse_gpkg(geom)
        except Exception as e:
            print('itinéraire', fid, 'ignoré :', e, file=sys.stderr); continue
        coords = []
        for ln in lines:
            pts = dp([(p[0], p[1]) for p in ln], 25)
            seg = []
            for e, n in pts:
                la, lo = lv95_to_wgs(e, n); seg += [round(la, 5), round(lo, 5)]
            coords.append(seg)
        out.append([fid, name or '', dfr or dde or '', tgt or '', round(talt) if talt else None, url or '', coords])
    (HERE / 'routes.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(len(out), 'itinéraires ->', HERE / 'routes.json', round((HERE / 'routes.json').stat().st_size / 1e6, 1), 'Mo')


if __name__ == '__main__':
    main()
