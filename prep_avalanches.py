"""Accidents d'avalanche en Suisse depuis 1970/71 (SLF, EnviDat, CC BY 4.0) -> avalanches_hist.json.

Ne garde que les accidents de randonnée et de hors-piste, regroupés par cases d'environ 1 km :
où des gens ont déjà été pris, et dans quelles conditions (niveau de danger prévu, exposition, altitude, pente, mois).
Usage : python3 prep_avalanches.py [fichier.csv]   (sans argument : téléchargement depuis EnviDat)
"""
import csv, io, json, re, sys, urllib.request, pathlib, collections

URL = ('https://www.envidat.ch/dataset/aa035efb-630a-4b7f-a406-f7a579a74de9/resource/'
       '944beac1-11d1-4c84-9bd9-683d12a3c581/download/version2_avalanche_accidents_all_switzerland_since_1970.csv')
OUT = pathlib.Path(__file__).resolve().parent / 'avalanches_hist.json'
ASP = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
ASP8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']


def load(src):
    if src:
        raw = pathlib.Path(src).read_bytes()
    else:
        req = urllib.request.Request(URL, headers={'User-Agent': 'mounty'})
        raw = urllib.request.urlopen(req, timeout=120).read()
    txt = raw.decode('utf-8-sig', errors='replace')
    lines = txt.splitlines()
    start = next(i for i, l in enumerate(lines) if 'avalanche.id' in l)
    clean = []
    for l in lines[start:]:
        l = l.strip()
        # certaines lignes sont entourées d'une couche de guillemets en trop
        if len(l) > 1 and l.startswith('"') and l.endswith('"') and l.count('"') % 2 == 0 and ',' in l and l[1:2] != '"':
            inner = l[1:-1]
            if '""' in inner or inner.count(',') >= 10:
                l = inner.replace('""', '"')
        clean.append(l)
    return list(csv.DictReader(io.StringIO('\n'.join(clean))))


def num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def incl(v):
    # la pente est une classe : « 3035 » ou « 30-35 » = 30 à 35°, parfois une valeur seule
    v = (v or '').strip()
    m = re.fullmatch(r'(\d{2})\s*[-–]?\s*(\d{2})', v)
    if m and int(m.group(1)) < int(m.group(2)):
        return f'{m.group(1)}–{m.group(2)}'
    n = num(v)
    return str(int(n)) if n and 5 <= n <= 70 else None


def asp8(a):
    a = (a or '').strip().upper()
    if a in ASP8:
        return a
    if a in ASP:
        return ASP8[round(ASP.index(a) / 2) % 8]
    return None


def main():
    rows = load(sys.argv[1] if len(sys.argv) > 1 else None)
    cells = collections.defaultdict(list)
    kept = 0
    for r in rows:
        act = (r.get('activity') or '').strip().lower()
        if act not in ('tour', 'offpiste'):
            continue
        la, lo = num(r.get('start.zone.coordinates.latitude')), num(r.get('start.zone.coordinates.longitude'))
        if la is None or lo is None or not (45.7 < la < 47.9 and 5.8 < lo < 10.6):
            continue
        kept += 1
        cells[(round(la / .009), round(lo / .013))].append(r)
    out = []
    for (i, j), rs in cells.items():
        la = sum(num(r['start.zone.coordinates.latitude']) for r in rs) / len(rs)
        lo = sum(num(r['start.zone.coordinates.longitude']) for r in rs) / len(rs)
        yrs = sorted(int(r['date'][:4]) for r in rs if (r.get('date') or '')[:4].isdigit())
        dl = [0] * 5
        for r in rs:
            v = num(r.get('forecasted.dangerlevel.rating1'))
            if v and 1 <= v <= 5:
                dl[int(v) - 1] += 1
        a8 = collections.Counter(x for x in (asp8(r.get('start.zone.slope.aspect')) for r in rs) if x)
        zs = [num(r.get('start.zone.elevation')) for r in rs]
        zs = [z for z in zs if z]
        incs = collections.Counter(x for x in (incl(r.get('start.zone.inclination')) for r in rs) if x)
        mo = collections.Counter(int(r['date'][5:7]) for r in rs if len(r.get('date') or '') >= 7 and r['date'][5:7].isdigit())
        out.append({
            'lat': round(la, 4), 'lon': round(lo, 4), 'n': len(rs),
            'dead': int(sum(num(r.get('number.dead')) or 0 for r in rs)),
            'caught': int(sum(num(r.get('number.caught')) or 0 for r in rs)),
            'y0': yrs[0] if yrs else None, 'y1': yrs[-1] if yrs else None,
            'dl': dl, 'asp': dict(a8.most_common()), 'z0': int(min(zs)) if zs else None, 'z1': int(max(zs)) if zs else None,
            'inc': incs.most_common(1)[0][0] if incs else None,
            # points de départ de chaque avalanche (précision variable selon coordinates.quality)
            'pts': [[round(num(r['start.zone.coordinates.latitude']), 4), round(num(r['start.zone.coordinates.longitude']), 4)] for r in rs], 'mo': dict(sorted(mo.items())),
        })
    out.sort(key=lambda c: -c['n'])
    OUT.write_text(json.dumps({'source': 'SLF, Avalanche accidents in Switzerland since 1970/71, EnviDat (doi:10.16904/envidat.411), CC BY 4.0',
                               'years': [min((c['y0'] for c in out if c['y0']), default=None), max((c['y1'] for c in out if c['y1']), default=None)],
                               'cells': out}, ensure_ascii=False, separators=(',', ':')))
    print(f'avalanches_hist.json : {kept} accidents (randonnée, hors-piste) en {len(out)} cases')


if __name__ == '__main__':
    main()
