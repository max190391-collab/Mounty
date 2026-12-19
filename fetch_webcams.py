#!/usr/bin/env python3
"""Télécharge une image récente de webcams d'altitude suisses (réseau Roundshot)
pour la consultation quotidienne de SkiCondis.

Usage : python3 fetch_webcams.py [dossier_sortie]   (défaut : /tmp/skicondis-webcams)
Écrit : <dossier>/index.json (liste des webcams retenues) et une image <id>.jpg par webcam
(panorama 360° « quarter », environ 1200 × 500 px).

Choix des webcams : en Suisse, altitude ≥ 1400 m, en service, image de moins de 3 h ;
une par case de 0,25° × 0,25° (la plus haute), pour couvrir tous les massifs.
"""
import json, re, sys, pathlib, datetime, urllib.request, concurrent.futures as cf

BACKEND = 'https://backend.roundshot.com'
BOX = (45.75, 5.85, 47.90, 10.60)
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/skicondis-webcams')
UA = {'User-Agent': 'Mozilla/5.0 (skicondis)'}


def get(url, binary=False):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        data = r.read()
        return (data, r.geturl()) if binary else data.decode('utf-8', 'replace')


def load_cams():
    html = get(BACKEND + '/embedded/map/12')
    # la page contient un objet JSON {id: {cam: {latitude, longitude, altitude}, instances: {...}}}
    m = re.search(r'\{"\d+":\{"cam"', html)
    cams, _ = json.JSONDecoder().raw_decode(html[m.start():])
    meta = {}
    for x in json.loads(get(BACKEND + '/schema_list/12/list_frame.json'))['list']:
        mid = re.search(r'/cams/(\d+)/', x['picture'])
        if mid: meta[mid.group(1)] = x
    return cams, meta


def main():
    cams, meta = load_cams()
    now = datetime.datetime.now()
    cand = []
    for cid, c in cams.items():
        g, x = c.get('cam', {}), meta.get(cid)
        lat, lon, alt = g.get('latitude'), g.get('longitude'), g.get('altitude') or 0
        if not x or lat is None or not (BOX[0] <= lat <= BOX[2] and BOX[1] <= lon <= BOX[3]) or alt < 1400:
            continue
        if x.get('status') != 'working':
            continue
        try:
            age = (now - datetime.datetime.strptime(x['date'], '%d.%m.%Y %H:%M')).total_seconds() / 3600
        except Exception:
            continue
        if age > 3:
            continue
        cand.append({'id': cid, 'name': x['name'], 'lat': lat, 'lon': lon, 'alt': alt, 'north': g.get('north'),
                     'link': x['link'], 'date': x['date']})
    best = {}
    for c in cand:
        k = (int(c['lat'] / .25), int(c['lon'] / .25))
        if k not in best or c['alt'] > best[k]['alt']:
            best[k] = c
    sel = sorted(best.values(), key=lambda c: c['lon'])
    OUT.mkdir(parents=True, exist_ok=True)

    def fetch(c):
        try:
            _, url = get(f"{BACKEND}/cams/{c['id']}/thumbnail", binary=True)
            data, _ = get(url.replace('_thumbnail', '_quarter'), binary=True)
            p = OUT / f"{c['id']}.jpg"; p.write_bytes(data)
            c['image'] = str(p); c['host'] = url.split('/')[2]
            return c
        except Exception as e:
            print('webcam', c['id'], 'ignorée :', e, file=sys.stderr)
            return None

    with cf.ThreadPoolExecutor(8) as ex:
        got = [c for c in ex.map(fetch, sel) if c]
    (OUT / 'index.json').write_text(json.dumps(got, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f"{len(got)} webcams (sur {len(cand)} en service au-dessus de 1400 m) -> {OUT}/index.json")
    print('hôtes :', ' '.join(sorted({c['host'] for c in got})))


if __name__ == '__main__':
    main()
