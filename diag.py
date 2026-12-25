# structure des réponses Skitour (aucun texte ni auteur affiché)
import collections, json
from build_snow import skitour, SKT_MASSIFS
def shape(v, d=0):
    if isinstance(v, dict): return {k: ('…' if k in ('auteur', 'recit', 'conditions', 'com', 'photos') else shape(x, d + 1)) for k, x in v.items()}
    if isinstance(v, list): return [shape(v[0], d + 1), len(v)] if v else []
    return str(v)[:40]
def t(p):
    try: r = skitour(p)
    except Exception as e: print(p, 'ERR', type(e).__name__, e if 'HTTP' in str(e) else ''); return []
    print(p, type(r).__name__, len(r)); return r
a = t('/sorties?j=10&c=1&l=1000')
if a:
    print(json.dumps(shape(a[0]), ensure_ascii=False)); print(json.dumps(shape(a[1]), ensure_ascii=False))
    print(collections.Counter((o.get('massif') or {}).get('nom') if isinstance(o.get('massif'), dict) else str(o.get('massif')) for o in a).most_common())
b = t('/sorties?j=10&l=1000')
if b: print(json.dumps(shape(b[0]), ensure_ascii=False))
c = t('/conditions?j=10')
if c: print(json.dumps(shape(c[0]), ensure_ascii=False))
m = [x for x in t('/massifs') if SKT_MASSIFS.search(x['nom'])]; print([(x['id'], x['nom']) for x in m])
ids = [str(x['id']) for x in m]
for q in ('m=' + ','.join(ids), 'm=' + ','.join(ids) + '&p=2', 'm=' + ids[0], 'm=' + ids[1], 'm=' + ids[-1]):
    r = t('/topos?' + q)
    if r: print(json.dumps(shape(r[0]), ensure_ascii=False), collections.Counter((o.get('massif') or {}).get('nom') for o in r).most_common(6), sum(1 for o in r if (o.get('depart') or {}).get('latlon')))
