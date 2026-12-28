#!/usr/bin/env python3
"""Retours de terrain des 30 derniers jours : python3 retours.py skicondis.html live/retours.json
Sorties Camptocamp à ski (licence CC BY-NC-ND : seulement les notes, la date et le lien, jamais le texte).
Le détail de chaque sortie est gardé dans retours_cache.json ; les sorties de moins de 4 jours sont relues, car leurs auteurs les complètent."""
import json,math,os,sys,time,datetime as dt,urllib.request
from concurrent.futures import ThreadPoolExecutor
ICI=os.path.dirname(os.path.abspath(__file__));CA=os.path.join(ICI,'retours_cache.json');API='https://api.camptocamp.org';J=30
def get(u):
    for t in range(4):
        try:return json.loads(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'ski-conditions'}),timeout=40).read())
        except Exception as e:
            if t==3:raise
            time.sleep(1.5*2**t)
def ll(g):
    g=json.loads((g or {}).get('geom') or 'null')
    if not g or g['type']!='Point':return None
    x,y=g['coordinates'][:2];return[round(math.degrees(2*math.atan(math.exp(y/6378137))-math.pi/2),5),round(math.degrees(x/6378137),5)]
def fiche(o):
    x=get(f"{API}/outings/{o['document_id']}?pl=fr");R=[r for r in x['associations'].get('routes',[]) if 'skitouring' in r['activities']]
    l=next((l for l in x['locales'] if l['lang']=='fr'),x['locales'][0]);p=ll(x.get('geometry')) or next((ll(r.get('geometry')) for r in R if ll(r.get('geometry'))),None)
    if not p:return None
    f=dict(i=x['document_id'],t=l['title'],d=x['date_start'],p=p,z=x.get('elevation_max') or max((r.get('elevation_max') or 0 for r in R),default=0) or None,o=sorted({a for r in R for a in r.get('orientations') or[]}),
      s=x.get('ski_rating') or next((r['ski_rating'] for r in R if r.get('ski_rating')),None),c=x.get('condition_rating'),q=x.get('snow_quality'),u=x.get('elevation_up_snow'),a=[a for a in x.get('avalanche_signs') or[] if a!='no'],r=[r['document_id'] for r in R],pt=1 if x.get('partial_trip') else None)
    return{k:v for k,v in f.items() if v not in(None,[],'')}
def skitour(page): # sorties Skitour déjà réunies par build_snow.py (10 derniers jours)
    h=open(page,encoding='utf-8').read();s,_=json.JSONDecoder().raw_decode(h[h.index('const SNOW = ')+13:])
    return{'s'+o['id']:{k:v for k,v in dict(k=o['id'],t=o['title'],d=o['date'],p=[o['lat'],o['lon']],z=o.get('zmax'),o=o.get('ori'),s=o.get('ski'),c=o.get('cond'),q=o.get('snowQ'),au=o.get('aut')).items() if v} for o in s['c2c'] if o.get('src')=='skitour'}
def main(page,out):
    t=dt.date.today();D=[];off=0
    while True:
        d=get(f"{API}/outings?act=skitouring&bbox=690000,5740000,1200000,6030000&date={t-dt.timedelta(days=J)},{t}&limit=100&offset={off}&pl=fr")['documents'];D+=d;off+=100
        if len(d)<100 or off>=3000:break
    C=json.load(open(CA)) if os.path.exists(CA) else {};rec=(t-dt.timedelta(days=4)).isoformat()
    L=[o for o in D if str(o['document_id']) not in C or o['date_start']>=rec];ko=0
    def f(o):
        try:return o['document_id'],fiche(o)
        except Exception as e:return o['document_id'],e
    with ThreadPoolExecutor(6) as ex:
        for i,r in ex.map(f,L):
            if isinstance(r,Exception):ko+=1
            else:C[str(i)]=r
    K={}
    try:K=skitour(page)
    except Exception as e:print('Skitour indisponible :',e)
    lim=(t-dt.timedelta(days=J)).isoformat();ids={str(o['document_id']) for o in D};C={k:v for k,v in {**C,**K}.items() if k in ids or k[0]=='s' and v['d']>=lim};json.dump(C,open(CA,'w'),ensure_ascii=False)
    if ko>len(D)*.2:sys.exit(f'{ko} sorties illisibles')
    R=[v for v in C.values() if v and (v.get('c') or v.get('q'))]
    R.sort(key=lambda r:r['d'],reverse=True);json.dump(dict(at=t.isoformat(),jours=J,skt=sum(1 for x in R if x.get('k')),r=R),open(out,'w'),ensure_ascii=False,separators=(',',':'))
    print('retours :',len(D),'sorties,',len(L),'lues,',ko,'illisibles,',len(R),'avec une note, dont Skitour',sum(1 for x in R if x.get('k')),',',os.path.getsize(out)//1000,'ko')
if __name__=='__main__':main(*sys.argv[1:3])
