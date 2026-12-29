#!/usr/bin/env python3
"""Récupère les mesures des stations SLF (IMIS + sites manuels) de toute la Suisse
et les intègre dans skicondis.html (l'API SLF n'autorise pas les
appels depuis un navigateur, d'où cette étape).

Usage : python3 build_snow.py   (depuis n'importe quel dossier)
Écrit : skicondis.html à côté de ce script, à partir de template.html
"""
import html, json, math, os, re, sys, time, urllib.request, urllib.error, datetime, pathlib, concurrent.futures as cf

API = 'https://measurement-api.slf.ch/public/api'
BOX = (45.75, 5.85, 47.90, 10.60)  # lat0, lon0, lat1, lon1 : toute la Suisse
HERE = pathlib.Path(__file__).resolve().parent


def get(path):
    # l'API SLF expire parfois : 3 essais avant d'abandonner (échecs du workflow le 21 et le 22/12)
    # une connexion coupée se retente vite (7 fois au plus), un serveur muet plus lentement
    lent = 0
    for k in range(7):
        try:
            req = urllib.request.Request(API + path, headers={'User-Agent': 'skicondis/3'})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception as e:
            coupe = isinstance(getattr(e, 'reason', e), ConnectionError)
            lent += not coupe
            if lent == 3 or k == 6: raise
            time.sleep(1 if coupe else 10 * lent)


def ouvrir(req, timeout=60, essais=5):
    # le SLF coupe parfois la connexion (une fois sur trois le 29/12) : sans nouvel essai, les croûtes annoncées disparaissaient sans erreur
    for k in range(essais):
        try:
            return urllib.request.urlopen(req, timeout=timeout)
        except urllib.error.HTTPError as e:
            if e.code < 500 or k == essais - 1: raise
        except Exception:
            if k == essais - 1: raise
        time.sleep(1 + k)


def inbox(s):
    return BOX[0] <= s['lat'] <= BOX[2] and BOX[1] <= s['lon'] <= BOX[3]


def t(s):
    return datetime.datetime.fromisoformat(s.replace('Z', '+00:00'))


def imis_summary(st):
    rows = get(f"/imis/station/{st['code']}/measurements?period_in_days=3")
    rows = [r for r in rows if r.get('measure_date')]
    rows.sort(key=lambda r: r['measure_date'])
    if not rows:
        return None
    now = t(rows[-1]['measure_date'])
    out = {'code': st['code'], 'name': st['label'], 'lat': round(st['lat'], 5), 'lon': round(st['lon'], 5),
           'z': round(st['elevation']), 'type': st.get('type'), 'date': rows[-1]['measure_date']}
    hs = [(t(r['measure_date']), r['HS']) for r in rows if r.get('HS') is not None]
    if hs:
        out['hs'] = round(hs[-1][1])
        # neige nouvelle approx. : plus forte hausse de HS sur 72 h (minimum glissant -> maximum ultérieur)
        lo, best = 1e9, 0
        for _, v in hs:
            lo = min(lo, v)
            best = max(best, v - lo)
        out['hn72'] = round(best)
        h24 = [v for d, v in hs if (now - d).total_seconds() <= 86400]
        if h24:
            lo, b24 = 1e9, 0
            for v in h24:
                lo = min(lo, v); b24 = max(b24, v - lo)
            out['hn24'] = round(b24)
    ta = [r['TA_30MIN_MEAN'] for r in rows if r.get('TA_30MIN_MEAN') is not None]
    if ta:
        out['ta'] = round(ta[-1], 1)
        out['taMax24'] = round(max(ta[-48:]), 1)
        out['taMin24'] = round(min(ta[-48:]), 1)
    tss = [r['TSS_30MIN_MEAN'] for r in rows if r.get('TSS_30MIN_MEAN') is not None]
    if tss:
        out['tss'] = round(tss[-1], 1)
        out['tssMax24'] = round(max(tss[-48:]), 1)
    # vent (m/s -> km/h)
    vw = [(r['VW_30MIN_MEAN'], r.get('DW_30MIN_MEAN'), r.get('VW_30MIN_MAX')) for r in rows if r.get('VW_30MIN_MEAN') is not None]
    if vw and st.get('type') == 'WIND':
        vx = vy = 0.0
        hrs = 0
        for v, d, _ in vw:
            if v >= 5 and d is not None:
                vx += v * math.sin(math.radians(d)); vy += v * math.cos(math.radians(d))
            if v >= 7:
                hrs += 0.5
        out['wMax'] = round(max(v for v, _, _ in vw) * 3.6)
        out['gMax'] = round(max((g or 0) for _, _, g in vw) * 3.6)
        out['wNow'] = round(vw[-1][0] * 3.6)
        out['wTransportH'] = hrs  # heures de vent >= 25 km/h sur 72 h
        if vx or vy:
            out['wFrom'] = round((math.degrees(math.atan2(vx, vy)) + 360) % 360)
        elif vw[-1][1] is not None:
            out['wFrom'] = round(vw[-1][1])
    return out


def main():
    stations = [s for s in get('/imis/stations') if inbox(s)]
    plots = [s for s in get('/study-plot/stations') if inbox(s)]
    with cf.ThreadPoolExecutor(8) as ex:
        imis = [x for x in ex.map(lambda s: _safe(imis_summary, s), stations) if x]
    last = {}
    for r in get('/study-plot/measurements'):
        last[r['station_code']] = r
    manual = []
    for s in plots:
        r = last.get(s['code'])
        if r and r.get('HS') is not None:
            manual.append({'code': s['code'], 'name': s['label'], 'lat': round(s['lat'], 5), 'lon': round(s['lon'], 5),
                           'z': round(s['elevation']), 'type': 'MANUAL', 'hs': round(r['HS']),
                           'hn24': r.get('HN_1D'), 'date': r['measure_date']})
    data = {'built': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='minutes'),
            'stations': imis + manual}
    # observations webcams (écrites par la consultation quotidienne), facultatives
    obs = HERE / 'observations.json'
    if obs.exists():
        try:
            data['obs'] = json.loads(obs.read_text(encoding='utf-8'))
        except Exception as e:
            print('observations.json illisible :', e, file=sys.stderr)
    # sorties récentes de Camptocamp (ski de randonnée, 10 derniers jours) ; facultatif
    try:
        data['c2c'] = c2c_outings()
    except Exception as e:
        print('Camptocamp indisponible :', e, file=sys.stderr)
    # retours de terrain personnels (field_reports.json), affichés et pondérés comme les sorties C2C
    frp = pathlib.Path(__file__).resolve().with_name('field_reports.json')
    if frp.exists():
        fr = json.loads(frp.read_text(encoding='utf-8'))
        data['c2c'] = [dict(r, src='perso') for r in fr] + data.get('c2c', [])
        print(f"retours de terrain : {len(fr)}")
    # sorties et topos Skitour (API officielle, clé personnelle dans SKITOUR_KEY) ; facultatif
    if os.environ.get('SKITOUR_KEY'):
        try:
            data['c2c'] = data.get('c2c', []) + skitour_outings()
        except Exception as e:
            print('sorties Skitour indisponibles :', _nokey(e), file=sys.stderr)
        try:
            data['skt'] = skitour_topos()
        except Exception as e:
            print('topos Skitour indisponibles :', _nokey(e), file=sys.stderr)
    else:
        print('Skitour : pas de clé (SKITOUR_KEY), ignoré')
    # croûtes annoncées par les bulletins des 3 derniers jours ; facultatif
    try:
        data['crust'] = bulletin_crusts()
    except Exception as e:
        print('croûtes des bulletins indisponibles :', e, file=sys.stderr)
    # profils de neige du SLF des 7 derniers jours ; facultatif
    try:
        gj = json.loads(ouvrir(urllib.request.Request(SDS_URL, headers={'User-Agent': 'skicondis'}), timeout=60).read())
        data['profiles'] = [[f['properties']['id'], round(f['geometry']['coordinates'][1], 5), round(f['geometry']['coordinates'][0], 5),
                             f['properties']['obsDate'], f['properties']['type'], f['properties'].get('stabilityLevel')] for f in gj['features']]
    except Exception as e:
        print('profils SLF indisponibles :', e, file=sys.stderr)
    # webcams Roundshot de toute la Suisse (carte) ; facultatif
    try:
        sys.path.insert(0, str(HERE))
        from fetch_webcams import load_cams
        cams, meta = load_cams()
        lst = []
        for cid, c in cams.items():
            g, x = c.get('cam', {}), meta.get(cid)
            lat, lon, alt = g.get('latitude'), g.get('longitude'), g.get('altitude') or 0
            if not x or lat is None or lon is None or alt < 1000 or x.get('status') != 'working':
                continue
            if not (BOX[0] <= lat <= BOX[2] and BOX[1] <= lon <= BOX[3]):
                continue
            lst.append([cid, x['name'], round(lat, 4), round(lon, 4), round(alt), x['link']])
        data['cams'] = lst
    except Exception as e:
        print('liste des webcams indisponible :', e, file=sys.stderr)
    # justesse du calcul par type de neige, mesurée sur les sorties publiées ; facultatif
    try:
        data['calage'] = json.loads((HERE / 'calage.json').read_text(encoding='utf-8'))
    except FileNotFoundError:
        pass
    except Exception as e:
        print('calage.json illisible :', e, file=sys.stderr)
    tpl = (HERE / 'template.html').read_text(encoding='utf-8')
    blob = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    html = tpl.replace('/*SNOWDATA*/null', blob)
    (HERE / 'skicondis.html').write_text(html, encoding='utf-8')
    n_hs = sum(1 for s in data['stations'] if 'hs' in s)
    n_w = sum(1 for s in data['stations'] if 'wMax' in s)
    print(f"{len(data['stations'])} stations ({n_hs} avec hauteur de neige, {n_w} de vent) -> skicondis.html")


SDS_URL = 'https://snow-maps-sds.slf.ch/public/sds/map/SDS7D/v2/current/geojson'
C2C = 'https://api.camptocamp.org'


def c2c_outings(days=10):
    import math
    def get_json(u):
        return json.loads(ouvrir(urllib.request.Request(u, headers={'User-Agent': 'skicondis'}), timeout=60).read())
    since = (datetime.date.today() - datetime.timedelta(days=days)).isoformat()
    today = datetime.date.today().isoformat()
    docs = []
    for off in (0, 100):
        d = get_json(f"{C2C}/outings?act=skitouring&bbox=655000,5740000,1185000,6080000&date={since},{today}&limit=100&offset={off}&pl=fr")
        docs += d['documents']
        if len(d['documents']) < 100:
            break

    def detail(o):
        try:
            x = get_json(f"{C2C}/outings/{o['document_id']}?pl=fr")
        except Exception:
            return None
        g = json.loads((x.get('geometry') or {}).get('geom') or 'null')
        if not g:
            return None
        gx, gy = g['coordinates'][:2]
        lon = gx / 6378137 * 180 / math.pi
        lat = math.degrees(math.atan(math.sinh(gy / 6378137)))
        if not (BOX[0] <= lat <= BOX[2] and BOX[1] <= lon <= BOX[3]):
            return None
        ori = sorted({a for r in (x.get('associations') or {}).get('routes', []) for a in (r.get('orientations') or [])})
        return {'id': x['document_id'], 'title': (x.get('locales') or [{}])[0].get('title', ''), 'date': x.get('date_end') or x.get('date_start'),
                'lat': round(lat, 5), 'lon': round(lon, 5), 'zmax': x.get('elevation_max'), 'zmin': x.get('elevation_min'),
                'upSnow': x.get('elevation_up_snow'), 'downSnow': x.get('elevation_down_snow'), 'ori': ori,
                'cond': x.get('condition_rating'), 'snowQ': x.get('snow_quality'), 'snowN': x.get('snow_quantity'),
                'glacier': x.get('glacier_rating'), 'aval': [a for a in (x.get('avalanche_signs') or []) if a != 'no']}
    with cf.ThreadPoolExecutor(6) as ex:
        out = [o for o in ex.map(detail, docs) if o]
    print(f"Camptocamp : {len(out)} sorties de ski en Suisse depuis le {since}")
    return out


# --- Skitour (https://skitour.fr/api/) : 1000 appels par jour, 60 par minute ; auteur et lien obligatoires.
# On reprend les données structurées (titre, date, versant, skiabilité, relevés de neige), pas les récits.
SKT = os.environ.get('SKITOUR_URL', 'https://skitour.fr/api')
SKT_MASSIFS = re.compile(r"suisse|valais|berno|vaud|fribourg|glaron|churfirsten|engadine|albula|silvretta|samnaun|sesvenna|oberhalb|plessur|apenzel|tessin|adula|grison|conches|bernina|bregaglia|mont-blanc|chablais|aiguilles rouges|giffre|r[äa]tikon", re.I)
SKT_Q = {'5': 'excellent', '4': 'good', '3': 'average', '2': 'poor', '1': 'awful'}


def bulletin_crusts(days=3):
    """Phrases « En dessous d'environ X m, une croûte se forme… » par région ; la page les interprète (crustOf)."""
    now = datetime.datetime.now(datetime.timezone.utc)
    out = {}
    for k in range(0, days + 1):
        for h in (10, 17):  # bulletin du matin, puis celui du soir
            at = (now - datetime.timedelta(days=k)).replace(hour=h, minute=0, second=0, microsecond=0)
            if at > now:
                continue
            try:
                r = ouvrir(f"https://aws.slf.ch/api/bulletin/caaml/fr/geojson?activeAt={at:%Y-%m-%dT%H:%M:%SZ}", timeout=60)
                feats = json.load(r)['features']
            except Exception as e:
                print(f'bulletin du {at:%d/%m %H} h UTC :', e, file=sys.stderr)
                continue
            for f in feats:
                p = f['properties']
                txt = html.unescape(re.sub(r'<[^>]+>', ' ', (p.get('snowpackStructure') or {}).get('comment') or ''))
                s = ' '.join(x.strip() for x in re.split(r'(?<=\.)\s+|\n', txt) if 'croûte' in x.lower() and re.search(r'dessous', x, re.I))
                if s:
                    out.setdefault((p['validTime']['endTime'][:10], s), []).extend(x['regionID'] for x in p.get('regions', []))
    print(f"croûtes annoncées par les bulletins : {len(out)} phrases, {len({r for v in out.values() for r in v})} régions")
    return [[d, s, sorted(set(ids))] for (d, s), ids in sorted(out.items(), reverse=True)]


def _nokey(e):
    return str(e).replace(os.environ.get('SKITOUR_KEY', '\0'), '***')


def skitour(path):
    r = urllib.request.Request(SKT + path, headers={'cle': os.environ['SKITOUR_KEY'].strip(), 'User-Agent': 'mounty'})
    with ouvrir(r, timeout=60) as f:
        d = json.load(f)
    if isinstance(d, dict) and d.get('ERROR'):
        raise RuntimeError(d['ERROR'])
    return d


def _ll(o):
    try:
        la, lo = (float(v) for v in (o['latlon'] if 'latlon' in o else (o['lat'], o['lng'])))  # topos : latlon, sorties : lat et lng
    except (KeyError, TypeError, ValueError):
        return None
    return (round(la, 5), round(lo, 5)) if BOX[0] <= la <= BOX[2] and BOX[1] <= lo <= BOX[3] else None


def _txt(v):
    return html.unescape(str(v or '')).replace('\xa0', ' ').strip()


def _num(v):
    try:
        return round(float(v)) or None
    except (TypeError, ValueError):
        return None


def _ori(v):
    return [a for a in re.split(r'[^A-Z]+', str(v or '').upper().replace('O', 'W')) if a in ('N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW')]


def skitour_outings(days=10):
    from zoneinfo import ZoneInfo
    rows = skitour(f'/sorties?j={days}&c=1&l=1000')
    out = []
    for o in rows:
        tops = [(x, _ll(x)) for x in o.get('sommets') or []]
        tops = [(x, p) for x, p in tops if p]
        if not tops and _ll(o.get('depart') or {}):  # sortie sans sommet : point de départ, sans altitude
            tops = [({}, _ll(o['depart']))]
        if not tops:
            continue
        top, (la, lo) = max(tops, key=lambda t: _num(t[0].get('altitude')) or 0)
        q = SKT_Q.get(str(o.get('skiabilite') or '')[:1])
        out.append({'id': str(o['id']), 'src': 'skitour', 'title': _txt(o.get('titre') or top.get('sommet')),
                    'date': datetime.datetime.fromtimestamp(int(o['date']), ZoneInfo('Europe/Paris')).date().isoformat(),
                    'lat': la, 'lon': lo, 'zmax': _num(top.get('altitude')), 'ori': _ori(o.get('orientation')),
                    'cond': q, 'snowQ': q, 'dplus': _num(o.get('denivele')), 'ski': o.get('dif_ski') or None, 'aut': (o.get('auteur') or {}).get('pseudo'),
                    'neige': [{k: n.get(k) for k in ('lieu', 'alt', 'ori', 'heure', 'qte', 'type') if n.get(k)} for n in o.get('neige') or []][:6]})
    print(f"Skitour : {len(out)} sorties en Suisse et aux frontières sur {len(rows)} des {days} derniers jours, {sum(1 for x in out if x['cond'])} notées")
    return out


def skitour_topos():
    ids = [m['id'] for m in skitour('/massifs') if SKT_MASSIFS.search(m['nom'])]
    seen = {}
    for m in ids:  # l'API ne prend qu'un massif à la fois et renvoie tous ses topos
        try:
            seen.update((t['id'], t) for t in skitour(f'/topos?m={m}'))
        except Exception as e:
            print(f'topos Skitour, massif {m} :', _nokey(e), file=sys.stderr)
        time.sleep(.3)
    out = []
    for t in seen.values():
        d = t.get('depart') or {}
        p = _ll(d)
        if p:
            out.append([t['id'], _txt(t.get('nom')), (_ori(t.get('orientation')) or [''])[0], _num(t.get('denivele')), t.get('dif_ski') or '', p[0], p[1], _txt(d.get('nom')), _num(d.get('altitude'))])
    print(f"Skitour : {len(out)} topos en Suisse et aux frontières ({len(ids)} massifs)")
    return out


def _safe(f, s):
    try:
        return f(s)
    except Exception as e:  # une station en panne ne bloque pas le reste
        print('station', s.get('code'), 'ignorée :', e, file=sys.stderr)
        return None


if __name__ == '__main__':
    main()
