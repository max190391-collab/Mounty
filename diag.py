import collections, json
from build_snow import skitour_outings, skitour_topos
o = skitour_outings(); t = skitour_topos()
for x in o: print(x['date'], x['title'][:60], x['lat'], x['lon'], x['zmax'], x['ori'], x['cond'], x['dplus'], x['ski'])
print(len(json.dumps(t, ensure_ascii=False)) // 1000, 'ko'); print(t[0], t[-1]); print(len({(x[5], x[6]) for x in t}), 'départs')
