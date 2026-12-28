#!/usr/bin/env python3
"""Météo mesurée des 7 derniers jours aux stations IMIS du SLF : python3 historique.py live/hist.json
Une ligne par demi-journée (coupure à midi, heure suisse), pour savoir ce qui a changé depuis un retour de terrain.
b[i] = [neige tombée cm, vent moyen max km/h, rafale km/h, heures de vent >= 25 km/h, provenance de ce vent °, T max, T min, rayonnement réfléchi Wh/m2]"""
import json,math,os,sys,time,datetime as dt,urllib.request
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo
API='https://measurement-api.slf.ch/public/api/imis/';Z=ZoneInfo('Europe/Zurich')
def get(u):
    for t in range(3):
        try:return json.loads(urllib.request.urlopen(urllib.request.Request(API+u,headers={'User-Agent':'ski-conditions'}),timeout=60).read())
        except Exception:
            if t==2:raise
            time.sleep(3*(t+1))
now=dt.datetime.now(Z);d0=dt.datetime.combine(now.date()-dt.timedelta(days=7),dt.time(12),Z) # premier midi couvert
NB=int(((now.replace(tzinfo=None)-d0.replace(tzinfo=None)).total_seconds())//43200)+1
def st(s):
    try:R=sorted((r for r in get(f"station/{s['code']}/measurements?period_in_days=7") if r.get('measure_date')),key=lambda r:r['measure_date'])
    except Exception as e:print(s['code'],e);return None
    B=[[] for _ in range(NB)];HS=[]
    for r in R:
        t=dt.datetime.fromisoformat(r['measure_date'].replace('Z','+00:00')).astimezone(Z);i=int((t.replace(tzinfo=None)-d0.replace(tzinfo=None)).total_seconds()//43200)
        if 0<=i<NB:B[i].append(r)
        if r.get('HS') is not None:HS.append((t.replace(tzinfo=None),r['HS'],i))
    snow=[0.]*NB;med=[] # hauteur lissée (médiane sur 3 h), puis somme des hausses nettes d'au moins 2 cm en 6 h
    for k in range(len(HS)):v=sorted(h[1] for h in HS[max(0,k-3):k+4]);med.append(v[len(v)//2])
    k=0
    while k+12<len(HS):
        g=med[k+12]-med[k]
        if g>=2 and HS[k+12][2]>=0:snow[min(NB-1,HS[k+12][2])]+=g
        k+=12
    o=[]
    for i,b in enumerate(B):
        g=lambda k:[r[k] for r in b if r.get(k) is not None];v=g('VW_30MIN_MEAN');ta=g('TA_30MIN_MEAN');sw=g('RSWR_30MIN_MEAN');w=[(r['VW_30MIN_MEAN'],r['DW_30MIN_MEAN']) for r in b if (r.get('VW_30MIN_MEAN') or 0)>=6.9 and r.get('DW_30MIN_MEAN') is not None]
        x=sum(a*math.sin(math.radians(d)) for a,d in w);y=sum(a*math.cos(math.radians(d)) for a,d in w)
        o.append([round(snow[i]) if HS else None,round(max(v)*3.6) if v else None,round(max(g('VW_30MIN_MAX') or [0])*3.6) if v else None,len([a for a in v if a>=6.9])/2 if v else None,round(math.degrees(math.atan2(x,y))%360) if w else None,round(max(ta),1) if ta else None,round(min(ta),1) if ta else None,round(sum(sw)/2) if sw else None])
    return dict(n=s['label'],p=[round(s['lat'],4),round(s['lon'],4)],z=round(s['elevation']),w=1 if s.get('type')=='WIND' else 0,b=o)
S=[s for s in get('stations') if 45.7<s['lat']<47.6 and 6<s['lon']<10.8]
with ThreadPoolExecutor(8) as ex:O=[x for x in ex.map(st,S) if x and any(any(v is not None for v in b) for b in x['b'])]
if len(O)<len(S)*.6:sys.exit(f'{len(O)} stations lues sur {len(S)}')
json.dump(dict(d0=d0.date().isoformat(),at=now.isoformat(timespec='minutes'),s=O),open(sys.argv[1],'w'),ensure_ascii=False,separators=(',',':'));print('historique :',len(O),'stations sur',len(S),NB,'demi-journées',os.path.getsize(sys.argv[1])//1000,'ko')
