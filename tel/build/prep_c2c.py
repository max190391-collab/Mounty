#!/usr/bin/env python3
"""Lit chez Camptocamp ce qu'il faut pour placer et relier les topos. Ne dépend ni de la neige ni du jour.
usage : python3 tel/build/prep_c2c.py dossier/   (shapely ; environ 10 minutes ; dossier/routes.json : liste des topos à ski de l'API)
Écrit dossier/c2c_detail.json : départs, trace, versants et texte de chaque topo du périmètre du SLF et de data.json ; et dossier/sorties.json : sorties des topos dès 4.1 qui ont une trace.
Topos : CC BY-SA. Sorties : CC BY-NC-ND, leurs traces ne servent qu'à reconnaître le couloir et ne sont jamais publiées ni redessinées.
Ordre complet : prep_c2c, prep_relie, prep_ski, prep_raides, prep_lignes, prep_topos, prep_formes, prep_profils, prep_liens."""
import json,urllib.request,time,sys,math,os
from concurrent.futures import ThreadPoolExecutor
from shapely.geometry import shape,Point
from shapely.strtree import STRtree
def J(u):
    for t in range(5):
        try:return json.loads(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'ski-conditions'}),timeout=40).read())
        except Exception as e:time.sleep(1+2*t)
A='https://api.camptocamp.org';G=[shape(f['geometry']).buffer(.01) for f in J('https://aws.slf.ch/api/bulletin/caaml/fr/geojson')['features']];T=STRtree(G)
ll=lambda X:(math.degrees(2*math.atan(math.exp(X[1]/6378137))-math.pi/2),X[0]/111319.49)
R=[r for r in json.load(open(sys.argv[1].rstrip('/')+'/routes.json')) if r['geometry'].get('geom')];I=[]
for r in R:
    p=ll(json.loads(r['geometry']['geom'])['coordinates'])
    if len(T.query(Point(p[1],p[0]),predicate='intersects')):I.append((r['document_id'],r.get('ski_rating') or '',bool(r['geometry'].get('has_geom_detail'))))
W=lambda w:[w['document_id'],w['waypoint_type'],next((l['title'] for l in w['locales'] if l['lang']=='fr'),w['locales'][0]['title']),w.get('elevation'),*(round(v,5) for v in ll(json.loads(w['geometry']['geom'])['coordinates']))]
def f(i):
    d=J(f'{A}/routes/{i}')
    if not d:return i,None
    g=d['geometry'].get('geom_detail');a=d['associations']
    return i,dict(m=d.get('main_waypoint_id'),w=[W(w) for w in a['waypoints'] if (w.get('geometry') or {}).get('geom')],r=[x['document_id'] for x in a.get('routes',[])],g=json.loads(g) if g else None,l=[[l['lang'],l.get('title'),l.get('slope'),l.get('description')] for l in d['locales']],hd=d.get('height_diff_difficulties'),cf=d.get('configuration'),o=d.get('orientations'))
t0=time.time();D=sys.argv[1].rstrip('/')+'/';ICI=os.path.dirname(os.path.abspath(__file__));V={i for i,_,_ in I};I+=[(x['i'],'4.1',False) for x in json.load(open(ICI+'/../site/data.json')) if x['k']=='r' and x['i']<10**7 and x['i'] not in V]
if 1:
    with ThreadPoolExecutor(7) as ex:O=dict(ex.map(f,[i[0] for i in I]))
    json.dump(O,open(D+'c2c_detail.json','w'));print(len(O),sum(v is None for v in O.values()),round(time.time()-t0),'s')
if 1:
    L=[i for i,c,g in I if c>='4' ]
    def s(i):
        d=J(f'{A}/outings?r={i}&limit=100&pl=fr');return i,[o['document_id'] for o in (d or {}).get('documents',[]) if (o.get('geometry') or {}).get('has_geom_detail')][:6]
    with ThreadPoolExecutor(5) as ex:S=dict(ex.map(s,L))
    U=sorted({o for v in S.values() for o in v});print(len(L),'raides',sum(bool(v) for v in S.values()),'avec sorties tracées',len(U),round(time.time()-t0),flush=True)
    def o(i):
        d=J(f'{A}/outings/{i}');g=(d or {}).get('geometry',{}).get('geom_detail');return i,dict(g=json.loads(g) if g else None,r=[x['document_id'] for x in d['associations'].get('routes',[])]) if d else None
    with ThreadPoolExecutor(5) as ex:Q=dict(ex.map(o,U))
    json.dump(dict(s=S,o=Q),open(D+'sorties.json','w'));print(len(Q),round(time.time()-t0),'s')
