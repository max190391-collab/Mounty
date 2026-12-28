#!/usr/bin/env python3
"""Massifs de « Où aller » : contours simplifiés pour la petite carte, et massif de chaque descente (data.json) et course du CAS (routes.json).
usage : python3 tel/build/prep_massifs.py   (demande shapely ; à relancer si data.json, routes.json ou les régions du SLF changent)
Écrit tel/site/massifs.json : {m:[[nom,[contour [lat,lon,...]...],[lat,lon du chiffre]]], r:{descente:massif}, c:{course:massif}}"""
import json,os,urllib.request
from shapely.geometry import shape,Point,box,Polygon
from shapely.ops import unary_union
ICI=os.path.dirname(os.path.abspath(__file__));SITE=os.path.join(ICI,'..','site')
SUISSE=[('Préalpes vaudoises et Chablais',['CH-11','CH-13']),('Oberland bernois ouest',['CH-1211','CH-1212','CH-122']),('Oberland bernois est',['CH-1213','CH-123','CH-124']),
 ('Bas-Valais',['CH-41']),('Haut-Valais',['CH-42']),('Suisse centrale',['CH-2']),('Glaris et Suisse orientale',['CH-3']),('Grisons nord et centre',['CH-5']),
 ('Engadine et vallées du sud',['CH-7']),('Tessin et Moesano',['CH-6']),('Jura et Plateau',['CH-8','CH-9'])]
VOISINS=[('Savoie et Mont-Blanc',box(6.45,45.75,7.06,46.42)),('Aoste et Piémont',box(7.06,45.75,8.75,46.5)),('Lombardie et Tyrol',box(8.75,45.95,10.62,47.15))]
d=json.load(urllib.request.urlopen('https://aws.slf.ch/api/bulletin/caaml/fr/geojson',timeout=60));P=[(r['regionID'],shape(f['geometry']).buffer(0)) for f in d['features'] for r in f['properties']['regions']]
M=[]
for n,ids in SUISSE:M.append([n,unary_union([g.buffer(.004) for i,g in P if any(i.startswith(k) for k in ids)]).buffer(-.004)])
CH=unary_union([g for _,g in M]).buffer(.004)
pris=CH
for n,b in VOISINS:M.append([n,b.difference(pris)])
def plat(g):
    L=[]
    for q in sorted(getattr(g,'geoms',[g]),key=lambda q:-q.area):
        if q.area<.004 and L:continue
        q=Polygon(q.exterior).simplify(.012);L.append([round(v,3) for x,y in q.exterior.coords[:-1] for v in(y,x)])
    return L
def massif(la,lo):
    p=Point(lo,la)
    for i,(n,g) in enumerate(M):
        if g.contains(p):return i
    return min(range(len(M)),key=lambda i:M[i][1].distance(p))
D=[x for x in json.load(open(SITE+'/data.json')) if x['k']=='r'];R=[x for x in json.load(open(os.path.join(ICI,'..','..','routes.json'))) if x[5]]
r={x['i']:massif(*((x.get('s') or {}).get('p') or x['p'])) for x in D};c={x[0]:massif(*x[6][0][-2:]) for x in R}
N=[[0,0,0] for _ in M]
for x in D:
    n=N[r[x['i']]];n[0]+=x['p'][0];n[1]+=x['p'][1];n[2]+=1
m=[]
for i,(n,g) in enumerate(M):
    big=max(getattr(g,'geoms',[g]),key=lambda q:q.area);q=big.representative_point() if not big.contains(big.centroid) else big.centroid
    if i>=len(SUISSE) and N[i][2]: # à l'étranger, le chiffre va là où sont les courses
        q=Point(N[i][1]/N[i][2],N[i][0]/N[i][2])
    m.append([n,plat(g),[round(q.y,3),round(q.x,3)]])
json.dump(dict(m=m,r=r,c=c),open(SITE+'/massifs.json','w'),ensure_ascii=False,separators=(',',':'))
import collections
for i,x in enumerate(m):print(i,x[0],len(x[1]),x[2],sum(v==i for v in r.values()),sum(v==i for v in c.values()))
print(os.path.getsize(SITE+'/massifs.json')//1000,'ko')
