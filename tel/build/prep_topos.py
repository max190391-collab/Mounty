#!/usr/bin/env python3
"""Topos Camptocamp et Skitour sous 4.1, comme courses de « Où aller » (dès 4.1 : data.json, la pente raide). Ne dépend ni de la neige ni du jour.
usage, après prep_ski.py et prep_massifs.py : python3 tel/build/prep_topos.py dossier/   (routes.json de l'API Camptocamp et skt.json de Skitour ; shapely ; environ 20 s)
Ces topos n'ont pas de tracé : live.js calcule la neige et le risque sur leur versant, du départ au but, à la raideur de leur cotation.
Sans cotation connue : gardés, cotation vide. Laissés de côté : hors du bulletin du SLF, sans dénivelé ni altitudes, ou même course qu'une course du Club alpin (même but, même côté, montée à 150 m près : son lien est dans la fiche).
Topos déjà réunis par prep_relie.py : jumeaux = [[source, numéro, cotation, topo parent d'une variante], …], celui de la ligne compris.
Écrit tel/site/topos.json : [[id (c Camptocamp, k Skitour, w variante Skitour, et numéro), but (rang dans sommets.json, ou [nom, altitude, lat, lon, 1 si ce point est le départ]), intitulé, cotation, montée, départ (m), versants, massif, [jumeaux]], …]"""
import json,math,os,sys,re,collections,time
from shapely.geometry import shape,Point
from shapely.strtree import STRtree
import urllib.request
D=sys.argv[1].rstrip('/')+'/';ICI=os.path.dirname(os.path.abspath(__file__));SITE=os.path.join(ICI,'..','site')+'/'
J=lambda f:json.load(open(f));SO=J(SITE+'sommets.json');SK=J(SITE+'ski.json');MA=J(SITE+'massifs.json');C2=J(D+'routes.json');C2C={r['document_id']:r for r in C2};PR={}
for f in range(128):PR.update(J(f'{SITE}profils/{f}.json'))
ns={};src=open(os.path.join(ICI,'prep_ski.py')).read();exec(src[src.index('NOM='):src.index('O={r[0]')],{'re':re},ns);NOM=ns['NOM'];nomme=lambda t:[d for p,d in NOM if re.search(p,t or '',re.I)]
def lire(u):
    for k in range(6): # le serveur du SLF coupe parfois
        try:return json.load(urllib.request.urlopen(u,timeout=60))
        except OSError:
            if k==5:raise
            time.sleep(2+3*k)
G=[shape(f['geometry']).buffer(0) for f in lire('https://aws.slf.ch/api/bulletin/caaml/fr/geojson')['features']];T=STRtree(G)
suivi=lambda p:len(T.query(Point(p[1],p[0]),predicate='intersects'))>0
# massif : celui du but du Club alpin ou de la descente raide la plus proche, déjà rangés par prep_massifs.py
P=[(x[6][0][-2:],MA['c'][str(x[0])]) for x in J(os.path.join(ICI,'..','..','routes.json')) if x[5]]+[((x.get('s') or {}).get('p') or x['p'],MA['r'][str(x['i'])]) for x in J(SITE+'data.json') if x['k']=='r'];A=STRtree([Point(p[1]*.69,p[0]) for p,_ in P])
massif=lambda p:P[int(A.nearest(Point(p[1]*.69,p[0])))][1]
km=lambda a,b:math.hypot((a[0]-b[0])*111.2,(a[1]-b[1])*76.8);ll=lambda X:(math.degrees(2*math.atan(math.exp(X[1]/6378137))-math.pi/2),X[0]/111319.49)
def sansbut(): # topos Skitour dont le but n'a pas été retrouvé : placés à leur point de départ (numéro, but, intitulé, versant, montée, cotation, point, altitude du départ)
    ici={(j[0],j[1]) for s in SO for t in s[5] for j in [t]+(t[7] if len(t)>7 else [])}
    for i,t,o,dp,cot,la,lo,dep,za in J(D+'skt.json'):
        if ('s',int(i)) in ici or not dp or not za or dp>2600 or za+dp>4700:continue
        b=re.split(r'\s*[,:;(]\s*|\s+-\s+',t)[0];yield int(i),b,t[len(b):].lstrip(' ,:;-(').strip() or t,[o] if o else [],dp,cot,[round(la,5),round(lo,5)],za
cotee=lambda t:bool(re.match(r'^[1-3]\.[1-3]$',t or ''));n=collections.Counter();out=[]
haut={int(k[1:]):max(v[1])-min(v[1]) for k,v in PR.items() if k[0]=='s'};pris=collections.defaultdict(list)
for i,v in SK.items():
    if len(v)>1:
        for s,k,*_ in v[3]:pris[s,k].append(haut.get(int(i),-9e3))
def ajoute(g,s,i,titre,cot,up,ori,p,z,za=None,tw=None):
    if re.match(r'^[45]\.\d$',cot or ''):n['dès 4.1']+=1;return
    if not cotee(cot):cot='' # gardé : la page le dit, et le risque est calculé pour 35 à 40°
    r=C2C.get(i,{}) if s=='c' else {};top=z or r.get('elevation_max')
    if not top:n['sans altitude']+=1;return
    bas=za or r.get('elevation_min') or (top-up if up else None)
    if not suivi(p):n['hors bulletin']+=1;return
    if bas is None or top-bas<100:n['sans départ']+=1;return
    up=up or top-bas
    if any(abs(h-up)<=150 for h in pris[s,i]):n['course du Club alpin']+=1;return
    ori=ori or nomme(titre)[:1];n['retenus']+=1;n['sans cotation']+=not cot;n['sans versant']+=not ori
    out.append([{'c':'c','s':'k','v':'w'}[s]+str(i),g,titre,cot,round(up),round(max(bas,top-up if up<=top else bas)),' '.join(ori),massif(p),tw or []])
vus=set()
for g,s in enumerate(SO):
    for t in s[5]:
        if t[0]!='a':vus.add((t[0],t[1]));ajoute(g,t[0],t[1],t[2],t[3],t[4],t[5],s[2:4],s[1],None,[j[:3]+j[4:5] for j in t[7]] if len(t)>7 else None)
for r in C2: # topos dont le but n'a pas de fiche chez Camptocamp : nom et point du topo lui-même
    if ('c',r['document_id']) in vus or not(r.get('geometry') and r['geometry'].get('geom')):continue
    L={l['lang']:l for l in r['locales']};l=next((L[a] for a in('fr','de','it','en') if a in L),r['locales'][0]);p=ll(json.loads(r['geometry']['geom'])['coordinates']);z=r.get('elevation_max')
    n['but sans fiche']+=1;ajoute([(l.get('title_prefix') or l['title']).strip(),z or 0,round(p[0],5),round(p[1],5)],'c',r['document_id'],l['title'],r.get('ski_rating'),r.get('height_diff_up'),(r.get('orientations') or [])[:3],p,z)
for i,b,t,o,dp,cot,p,za in sansbut():n['Skitour au départ']+=1;ajoute([b,0,*p,1],'s',i,t,cot,dp,o,p,za+dp,za)
s=json.dumps(out,ensure_ascii=False,separators=(',',':'));open(SITE+'topos.json','w').write(s);print(n,len(out),len(s)//1000,'ko',collections.Counter(x[3] for x in out))
