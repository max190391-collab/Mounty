#!/usr/bin/env python3
"""Données du jour de la version téléphone (tel/). usage, à la racine du dépôt, après build_snow.py : python3 tel/build/live.py sortie/ [--sans-cams]
Écrit live.json (neige, danger, stations, sorties), ski_0..3.webp et ski_J_0..3.webp (carte de skiabilité de chaque jour), retours.json, hist.json (météo mesurée depuis 7 jours), cams.json et cams_N.jpg.
1) meteo.py : prévisions locales MétéoSuisse, en secours d'Open-Meteo  2) retours.py : sorties Camptocamp et Skitour  3) historique.py : stations SLF  4) webcams Roundshot  5) live.js : moteur de Mounty (skicondis.html)."""
import json,os,sys,shutil,urllib.request,subprocess,io,tempfile,datetime as dt,math
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
ICI=os.path.dirname(os.path.abspath(__file__));RAC=os.path.join(ICI,'..','..');DATA=os.path.join(ICI,'..','site','data.json')
OUT=os.path.abspath(sys.argv[1]);W=tempfile.mkdtemp();os.makedirs(OUT,exist_ok=True)
A=[x for x in json.load(open(DATA)) if x['k']=='r'];km=lambda a,b:math.hypot((a[0]-b[0])*111.2,(a[1]-b[1])*76.4)
def precedentes(): # la nuit : reprend les dernières images de jour, déjà en ligne (chacune porte sa date)
    U=os.environ.get('MOUNTY','https://max190391-collab.github.io/Mounty')+'/tel/live/';lire=lambda f:urllib.request.urlopen(urllib.request.Request(U+f,headers={'User-Agent':'ski-conditions'}),timeout=60).read()
    c=lire('cams.json');n=max(x['s'][0] for x in json.loads(c))+1;P=[lire(f'cams_{i}.jpg') for i in range(n)]
    for i,d in enumerate(P):open(f'{OUT}/cams_{i}.jpg','wb').write(d)
    open(OUT+'/cams.json','wb').write(c);print('nuit : images de jour précédentes gardées')
def jour(t,la=46.8,lo=8.2): # le soleil est-il levé ? (à quelques minutes près)
    n=t.timetuple().tm_yday;d=math.radians(-23.44*math.cos(2*math.pi*(n+10)/365));h=math.radians((t.hour+t.minute/60+lo/15-12)*15);a=math.radians(la);return math.sin(a)*math.sin(d)+math.cos(a)*math.cos(d)*math.cos(h)>.03
def cams():
    if not jour(dt.datetime.now(dt.timezone.utc)):return precedentes()
    sys.path.insert(0,RAC);import fetch_webcams as F
    C,meta=F.load_cams();now=dt.datetime.now(dt.timezone.utc).astimezone(__import__('zoneinfo').ZoneInfo('Europe/Zurich')).replace(tzinfo=None);L=[]
    for i,c in C.items():
        g,x=c.get('cam',{}),meta.get(i);la,lo,z=g.get('latitude'),g.get('longitude'),g.get('altitude') or 0
        if not x or la is None or z<1000 or x.get('status')!='working':continue
        try:t=dt.datetime.strptime(x['date'],'%d.%m.%Y %H:%M')
        except Exception:continue
        if (now-t).total_seconds()>4*3600:continue
        d=min(km((la,lo),a['p']) for a in A)
        if d<14:L.append(dict(i=i,n=x['name'],p=[round(la,5),round(lo,5)],z=round(z),u=x['link'],t=t.strftime('%Y-%m-%dT%H:%M'),d=d))
    best={} # une par case d'environ 7 km, la plus haute
    for c in L:
        k=(int(c['p'][0]/.065),int(c['p'][1]/.09))
        if k not in best or c['z']>best[k]['z']:best[k]=c
    def f(c):
        try:
            _,u=F.get(f"{F.BACKEND}/cams/{c['i']}/thumbnail",binary=True);d,_=F.get(u.replace('_thumbnail','_quarter'),binary=True);im=Image.open(io.BytesIO(d)).convert('RGB')
            if np.asarray(im.resize((32,16))).mean()<35:return None # nuit
            w,h=im.size;r=max(960/w,400/h);im=im.resize((math.ceil(w*r),math.ceil(h*r)));a,b=(im.width-960)//2,(im.height-400)//2;return c,im.crop((a,b,a+960,b+400))
        except Exception as e:print('webcam',c['i'],e);return None
    with ThreadPoolExecutor(8) as ex:G=[x for x in ex.map(f,sorted(best.values(),key=lambda c:c['p'][1])) if x]
    if len(G)<10:return precedentes()
    N=16
    for s in range(0,len(G),N):
        S=Image.new('RGB',(1920,3200))
        for j,(c,im) in enumerate(G[s:s+N]):S.paste(im,(j%2*960,j//2*400));c['s']=[s//N,j];del c['d']
        S.save(f'{OUT}/cams_{s//N}.jpg',quality=62)
    json.dump([c for c,_ in G],open(OUT+'/cams.json','w'),ensure_ascii=False,separators=(',',':'));print(len(L),'webcams proches,',len(G),'images,',math.ceil(len(G)/N),'planches')
def main():
    page=os.path.join(RAC,'skicondis.html');shutil.copy(page,W);lance=lambda f,*a:subprocess.Popen([sys.executable,os.path.join(ICI,f),*a])
    met,ret,his=lance('meteo.py',W),lance('retours.py',page,OUT+'/retours.json'),lance('historique.py',OUT+'/hist.json')
    if '--sans-cams' not in sys.argv:
        try:cams()
        except Exception as e:print('webcams indisponibles :',e)
    if ret.wait():print('retours de terrain indisponibles')
    if his.wait():print('météo mesurée des 7 derniers jours indisponible')
    if met.wait():print('prévisions de secours indisponibles')
    subprocess.run(['node',os.path.join(ICI,'live.js'),W,DATA,OUT],check=True,timeout=900)
    d=json.load(open(W+'/live0.json'));s=d['ski']
    def trame(j): # premier jour : ski_0 à ski_3 ; jours suivants : ski_J_0 à ski_J_3, chargés par la page si on choisit ce jour
        a=np.fromfile(f'{W}/ski_{j}.bin',np.uint8).reshape(s['h'],s['w'],2);a=np.dstack([a,a[...,:1]*0]);H,L=a.shape[0]//2,a.shape[1]//2
        for q in range(4):Image.fromarray(a[q//2*H:(q//2+1)*H,q%2*L:(q%2+1)*L]).save(f"{OUT}/ski_{f'{j}_' if j else ''}{q}.webp",'webp',lossless=True,method=4)
    with ThreadPoolExecutor(4) as ex:list(ex.map(trame,range(len(d['jours']))))
    # passages des randonnées où la carte dépasse un risque de 1 : {course: {jour: [mètres, altitude]}}
    d['px']={};n=2**s['z']*256;T=[np.fromfile(f'{W}/ski_{j}.bin',np.uint8).reshape(s['h'],s['w'],2)[...,1]&3 for j in range(len(d['jours']))]
    for k in range(128):
        for i,v in json.load(open(os.path.join(ICI,'..','site','profils',f'{k}.json'))).items():
            if i[0]!='s':continue
            a=np.array(v[0]).reshape(-1,2).cumsum(0)/1e5;x=((a[:,1]+180)/360*n-s['x']*256).astype(int);y=((1-np.arcsinh(np.tan(np.radians(a[:,0])))/math.pi)/2*n-s['y']*256).astype(int);ok_=(x>=0)&(y>=0)&(x<s['w'])&(y<s['h']);l=np.hypot(np.diff(a[:,0])*111195,np.diff(a[:,1])*76400).mean()
            for j,t in enumerate(T):
                r=np.where(ok_,t[y.clip(0,s['h']-1),x.clip(0,s['w']-1)],0);m=np.flatnonzero(r>=2)
                if len(m):d['px'].setdefault(i[1:],{})[j]=[max(50,int(round(len(m)*l/50)*50)),int(np.median(np.array(v[1])[m]))]
    h=open(page,encoding='utf-8').read();sn,_=json.JSONDecoder().raw_decode(h[h.index('const SNOW = ')+13:]);ok=lambda la,lo:min(km((la,lo),x['p']) for x in A)<25
    d['st']=[{k:x[k] for k in('code','name','lat','lon','z','type','date','hs','hn24','hn72','ta','wMax','gMax','wFrom','wNow','wTransportH') if x.get(k) is not None} for x in sn['stations'] if ok(x['lat'],x['lon'])]
    # sans les retours personnels de Max (décision du 28/12/2026)
    d['c2c']=[{k:v for k,v in x.items() if v not in(None,[],'')} for x in sn['c2c'] if x.get('src')!='perso' and ok(x['lat'],x['lon'])];d['prof']=[x for x in sn.get('profiles',[]) if ok(x[1],x[2])]
    d['cal']=sn.get('calage') and {k:sn['calage'].get(k) for k in('n','reussite','types')} # justesse du calcul : calage.json
    d['at']=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ');json.dump(d,open(OUT+'/live.json','w'),ensure_ascii=False,separators=(',',':'))
    print({k:len(d[k]) for k in('r','reg','st','c2c','prof')},[(f,os.path.getsize(OUT+'/'+f)//1000) for f in sorted(os.listdir(OUT))])
if __name__=='__main__':main()
