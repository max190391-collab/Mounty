"""Prévisions locales MétéoSuisse (données ouvertes) aux régions SLF -> meteo.json, au format attendu par le moteur de Mounty.
Passé : première échéance des prévisions conservées (3 jours) ; futur : dernière prévision."""
import csv,json,urllib.request,datetime as dt,math,io,sys,os
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo
W=sys.argv[1];C='https://data.geo.admin.ch/api/stac/v1/collections/ch.meteoschweiz.ogd-local-forecasting/items?limit=10';M='https://data.geo.admin.ch/ch.meteoschweiz.ogd-local-forecasting/ogd-local-forecasting_meta_point.csv'
def get(u):
    for t in range(4):
        try:return urllib.request.urlopen(u,timeout=90).read()
        except Exception as e:
            if t==3:raise
g=json.loads(get('https://aws.slf.ch/api/bulletin/caaml/fr/geojson'));B=((45.80,5.90),(47.85,10.55));P=[]
for f in g['features']: # mêmes points que regionPoints() de template.html
    if not f['geometry']:continue
    q=[f['geometry']['coordinates']] if f['geometry']['type']=='Polygon' else f['geometry']['coordinates'];c=[c for p in q for r in p for c in r];x=[a[0] for a in c];y=[a[1] for a in c]
    if max(x)<B[0][1] or min(x)>B[1][1] or max(y)<B[0][0] or min(y)>B[1][0]:continue
    r=max((p[0] for p in q),key=len);P.append((round(sum(a[1] for a in r)/len(r),3),round(sum(a[0] for a in r)/len(r),3)))
pts=[(r['point_id'],r['point_type_id'],float(r['point_height_masl']),float(r['point_coordinates_wgs84_lat']),float(r['point_coordinates_wgs84_lon'])) for r in csv.DictReader(io.StringIO(get(M).decode('latin1')),delimiter=';') if r['point_height_masl']]
# point de prévision proche et d'altitude de montagne (environ 2000 m)
S=[min(pts,key=lambda p:math.hypot((p[3]-la)*111.2,(p[4]-lo)*76.4)+abs(p[2]-2000)/100) for la,lo in P];need={(p[0],p[1]) for p in S}
run={}
for f in json.loads(get(C))['features']:
    for a,v in f['assets'].items():
        k=a.split('.')
        if len(k)==5:run.setdefault(k[2],{})[k[3]]=v['href']
V=dict(temperature_2m='tre200h0',precipitation='rre150h0',wind_speed_10m='fu3010h0',wind_direction_10m='dkl010h0',wind_gusts_10m='fu3010h1',freezing_level_height='zprfr0hs',c1='nprolohs',c2='npromths',c3='nprohihs')
full=[r for r in sorted(run) if all(v in run[r] for v in V.values())];use=[r for r in full if r[8:10] in('00','06','12','18')];use=sorted(set(use+[full[-1]]));print('prévisions',use[0],'à',use[-1],len(use))
def load(j):
    r,k,v=j;D={}
    for x in csv.reader(io.StringIO(get(run[r][v]).decode('latin1')),delimiter=';'):
        if len(x)>3 and (x[0],x[1]) in need:
            try:D.setdefault((x[0],x[1]),{})[x[2]]=float(x[3])
            except ValueError:pass
    return r,k,D
with ThreadPoolExecutor(8) as ex:J=list(ex.map(load,[(r,k,v) for r in use for k,v in V.items()]))
X={} # (point, variable, heure UTC) : la prévision la plus récente l'emporte
for r,k,D in sorted(J,key=lambda t:t[0]):
    for p,h in D.items():
        for t,v in h.items():X.setdefault((p,k),{})[t]=v
Z=ZoneInfo('Europe/Zurich');d0=dt.datetime.now(Z).replace(hour=0,minute=0,second=0,microsecond=0,tzinfo=None)-dt.timedelta(days=3)
# 3 jours passés, puis jusqu'à 4 jours après le bulletin du soir
T=[d0+dt.timedelta(hours=i) for i in range(9*24)];U=[t.replace(tzinfo=Z).astimezone(dt.timezone.utc).strftime('%Y%m%d%H%M') for t in T];out=[];mq=0
for (la,lo),p in zip(P,S):
    h={'time':[t.strftime('%Y-%m-%dT%H:%M') for t in T]};q=(p[0],p[1])
    for k in V:h[k]=[X.get((q,k),{}).get(u) for u in U]
    c=[h.pop(k) for k in('c1','c2','c3')];s=max((v for a in c for v in a if v is not None),default=0);s=100 if s<=1.01 else 12.5 if s<=8 else 1
    h['cloud_cover']=[None if any(v is None for v in t) else round(min(100,max(t[0]*s,t[1]*s,t[2]*s*.6))) for t in zip(*c)] # voile d'altitude : compte pour 60 %
    mq+=sum(v is None for v in h['precipitation'][24:96]);out.append(dict(p=[la,lo],d=dict(elevation=p[2],hourly=h)))
json.dump(out,open(os.path.join(W,'meteo.json'),'w'));print(len(out),'régions, altitude médiane',sorted(p[2] for p in S)[len(S)//2],'heures manquantes par région',mq/len(out))
