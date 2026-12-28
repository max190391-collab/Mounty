#!/usr/bin/env python3
"""Terrain avalancheux de la Suisse et de ses abords, d'après le relief seul : ne dépend ni de la neige ni du jour.
usage : python3 tel/build/prep_avalancheux.py travail/   (rasterio, scipy, numba, pillow ; environ 3 minutes, 6 Go de mémoire)
Relief : swissALTIRegio 10 m (swisstopo). Forêt : ESA WorldCover 2021, 10 m (CC BY 4.0). Grille Web Mercator zoom 12, environ 26 m.
Idées publiées : zones de départ de Veitinger et al. 2016, écoulement de Flow-Py (D'Amboise et al. 2022), AutoATES 2 (Toft et al. 2024), cartes du SLF (Harvey et al. 2018).
Le code et les seuils sont propres à Mounty ; résultats différents des cartes CAT et ATH du SLF.
Classes : 1 atteint par une grande avalanche (angle de portée 23°), 2 atteint par une avalanche de skieur (28°), 3 creux où la neige s'entasse,
4 départ possible (30 à 55°, au moins 4 points, peu boisé), 5 pente au-dessus d'une paroi (62° et plus à moins de 400 m en suivant la pente).
Écrit tel/site/map/ava_{i}_{j}.webp, ava_vue.webp et tel/site/exposition.json."""
import os,sys,math,time,threading,json
import numpy as np,numba as nb,rasterio
from scipy import ndimage as ni
from PIL import Image
from rasterio.windows import Window
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from concurrent.futures import ThreadPoolExecutor
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_MAX_RETRY='4',GDAL_HTTP_RETRY_DELAY='1',VSI_CACHE='TRUE')
D=sys.argv[1].rstrip('/')+'/';os.makedirs(D,exist_ok=True);ICI=os.path.dirname(os.path.abspath(__file__));SITE=os.path.join(ICI,'..','site')+'/'
U='/vsicurl/https://data.geo.admin.ch/ch.swisstopo.swissaltiregio/swissaltiregio/swissaltiregio_2056_5728.tif'
X0,Y0,NX,NY=2122,1430,48,38;n=4096*256;H,W=NY*256,NX*256;t0=time.time();log=lambda *a:print(round(time.time()-t0),*a,flush=True)
def lv(la,lo):
    f=(la*3600-169028.66)/1e4;l=(lo*3600-26782.5)/1e4
    return 2600072.37+211455.93*l-10938.51*l*f-.36*l*f*f-44.54*l**3,1200147.07+308807.95*f+3745.25*l*l+76.63*f*f-194.56*l*l*f+119.79*f**3

# ---------- relief et forêt, gardés dans le dossier de travail ----------
def relief():
    loc=threading.local();Z=np.full((H,W),np.nan,np.float32);M=np.zeros((H,W),np.uint8);t0=time.time()
    with rasterio.open(U) as d:print(d.transform,d.shape,d.block_shapes[0],d.nodata,d.profile.get('compress'),flush=True);T=d.transform
    def job(k):
        j,i=k;B=256;s=np.s_[j:j+B,i:i+B]
        if not hasattr(loc,'d'):loc.d=rasterio.open(U)
        y,x=np.mgrid[j:j+B,i:i+B];la=np.degrees(np.arctan(np.sinh(np.pi*(1-2*(y+.5+Y0*256)/n))));lo=(x+.5+X0*256)/n*360-180;E,N=lv(la,lo)
        c=(E-T.c)/10-.5;r=(T.f-N)/10-.5;c0,r0=int(c.min())-3,int(r.min())-3;w=Window(c0,r0,int(c.max())+5-c0,int(r.max())+5-r0)
        for t in range(4):
            try:a=loc.d.read(1,window=w,boundless=True,fill_value=np.nan).astype(np.float32);break
            except Exception as e:
                time.sleep(1+t)
                if t==3:raise
        a[(a>1e5)|(a<-100)]=np.nan
        if np.isnan(a).all():return
        gy,gx=np.gradient(a,10);S=np.nan_to_num(np.degrees(np.arctan(np.hypot(gx,gy))));R=np.round(r-r0).astype(int);C=np.round(c-c0).astype(int)
        A=sum(np.roll(a,(p,q),(0,1)) for p in(-1,0,1) for q in(-1,0,1))/9;X=np.max([np.roll(S,(p,q),(0,1)) for p in(-1,0,1) for q in(-1,0,1)],0)
        Z[s]=A[R,C];M[s]=np.round(X[R,C]*2)
    K=[(j,i) for j in range(0,H,256) for i in range(0,W,256)]
    with ThreadPoolExecutor(24) as ex:
        for m,_ in enumerate(ex.map(job,K)):
            if m%200==0:print(m,len(K),round(time.time()-t0),flush=True)
    np.save(D+'z.npy',Z);np.save(D+'s10.npy',M);print('fini',round(time.time()-t0),np.isnan(Z).mean())

def foret():
    R=20037508.342789244;p=2*R/(4096*256);O=np.zeros((H,W),np.float32)
    for t in('N45E006','N45E009'):
        with rasterio.open(f'/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{t}_Map.tif') as d:
            # x3 plus fin, plus proche voisin, puis moyenne : part d'arbres (classe 10) par point
            with WarpedVRT(d,crs='EPSG:3857',transform=from_origin(-R+X0*256*p,R-Y0*256*p,p/3,p/3),width=W*3,height=H*3,resampling=Resampling.nearest,nodata=0) as v:
                for j in range(0,H,512):
                    a=v.read(1,window=((j*3,(j+min(512,H-j))*3),(0,W*3)));O[j:j+a.shape[0]//3]+=(a==10).reshape(a.shape[0]//3,3,W,3).mean((1,3))
    np.save(D+'arbres.npy',np.round(O*100).clip(0,100).astype(np.uint8));print('foret',(O>.5).mean())

if not os.path.exists(D+'z.npy'):relief()
if not os.path.exists(D+'arbres.npy'):foret()

# ---------- calcul ----------
Z=np.load(D+'z.npy');S10=np.load(D+'s10.npy')/2;F=np.load(D+'arbres.npy');Z=np.nan_to_num(Z,nan=-1e4).astype(np.float32)
lat=np.degrees(np.arctan(np.sinh(np.pi*(1-2*(np.arange(H)+.5+Y0*256)/n))));C=(40075016.7*np.cos(np.radians(lat))/n).astype(np.float32) # côté d'un point, m
@nb.njit(parallel=True)
def pente(Z,C):
    H,W=Z.shape;S=np.zeros((H,W),np.float32)
    for j in nb.prange(1,H-1):
        for i in range(1,W-1):
            gx=(Z[j-1,i+1]+2*Z[j,i+1]+Z[j+1,i+1]-Z[j-1,i-1]-2*Z[j,i-1]-Z[j+1,i-1])/8/C[j];gy=(Z[j+1,i-1]+2*Z[j+1,i]+Z[j+1,i+1]-Z[j-1,i-1]-2*Z[j-1,i]-Z[j-1,i+1])/8/C[j]
            S[j,i]=math.degrees(math.atan(math.hypot(gx,gy)))
    return S
DJ=np.array([-1,-1,-1,0,0,1,1,1]);DI=np.array([-1,0,1,-1,1,-1,0,1])
@nb.njit(parallel=True)
def creux(Z,C,R): # part des 8 directions où le terrain remonte d'au moins 14° à moins de R m
    H,W=Z.shape;O=np.zeros((H,W),np.uint8)
    for j in nb.prange(8,H-8):
        k=int(R/C[j])
        for i in range(8,W-8):
            m=0
            for d in range(8):
                l=C[j]*(1.41421 if DJ[d] and DI[d] else 1.);b=-1.
                for q in range(1,k+1):b=max(b,(Z[j+DJ[d]*q,i+DI[d]*q]-Z[j,i])/(l*q))
                m+=b>.25
            O[j,i]=m
    return O
@nb.njit(parallel=True)
def barre(Z,C,S,S10,seuil,dist): # suit la plus grande pente : une paroi à moins de dist m en dessous ?
    H,W=Z.shape;O=np.zeros((H,W),np.uint8)
    for j0 in nb.prange(2,H-2):
        for i0 in range(2,W-2):
            if S[j0,i0]<28:continue
            j,i,l=j0,i0,0.
            while l<dist and 0<j<H-1 and 0<i<W-1:
                b=0.;d0=-1
                for d in range(8):
                    q=(Z[j,i]-Z[j+DJ[d],i+DI[d]])/(1.41421 if DJ[d] and DI[d] else 1.)
                    if q>b:b=q;d0=d
                if d0<0:break
                l+=C[j]*(1.41421 if DJ[d0] and DI[d0] else 1.);j+=DJ[d0];i+=DI[d0]
                if S10[j,i]>=seuil:O[j0,i0]=1;break
                if S[j,i]<22:break # l'arrêt est possible avant
    return O
@nb.njit
def coulee(Z,C,ordre,dep,angle,xp,mini): # une passe du haut vers le bas : ligne d'énergie E et part d'écoulement w, au plus fort des parents
    H,W=Z.shape;E=np.full((H,W),-1e9,np.float32);w=np.zeros((H,W),np.float32);A=np.zeros((H,W),np.float32);ta=math.tan(math.radians(angle));g=np.zeros(8)
    for k in ordre:
        j,i=k//W,k%W
        if j<1 or i<1 or j>=H-1 or i>=W-1:continue
        z=Z[j,i]
        if dep[j,i]:E[j,i]=max(E[j,i],z);w[j,i]=1.;A[j,i]+=C[j]*C[j]
        if w[j,i]<mini or E[j,i]<z:continue
        s=0.;mx=0.
        for d in range(8):
            q=(z-Z[j+DJ[d],i+DI[d]])/(1.41421 if DJ[d] and DI[d] else 1.);g[d]=q**xp if q>0 else 0.;s+=g[d];mx=max(mx,g[d])
        if s<=0:continue
        for d in range(8):
            if g[d]<=0:continue
            v=w[j,i]*g[d]/mx
            if v<mini:continue
            a,b=j+DJ[d],i+DI[d];e=E[j,i]-ta*C[j]*(1.41421 if DJ[d] and DI[d] else 1.)
            if e<Z[a,b]:continue
            if e>E[a,b]:E[a,b]=e
            if v>w[a,b]:w[a,b]=v
            A[a,b]+=A[j,i]*g[d]/s
    return E>=Z,A
def comble(Z): # petites cuvettes du modèle : remontées d'un niveau à peine au-dessus du seuil (fermeture morphologique limitée à 5 m)
    for _ in range(3):
        m=np.minimum.reduce([np.roll(Z,(a,b),(0,1)) for a in(-1,0,1) for b in(-1,0,1) if a or b]);t=(Z<=m)&(m-Z<5);Z=np.where(t,m+.05,Z).astype(np.float32)
    return Z
S=pente(Z,C);np.save(D+'s.npy',np.round(S*2).astype(np.uint8));log('pente')
dep=(S>=30)&(S<=55)&(F<50)
L,nl=ni.label(dep,np.ones((3,3)));t=np.bincount(L.ravel());dep&=t[L]>=4;del L;log('départ',dep.mean())
Zc=comble(Z);ordre=np.argsort(-Zc,axis=None,kind='stable').astype(np.int64);log('tri')
pres,A=coulee(Zc,C,ordre,dep,28.,4.,.12);log('atteint 28',pres.mean());loin,_=coulee(Zc,C,ordre,dep,23.,4.,.12);log('atteint 23',loin.mean());del ordre
cr=creux(Z,C,110.);log('creux');ba=barre(Z,C,S,S10,62.,400.);log('barre')
lisse=lambda m:ni.uniform_filter(m.astype(np.float32),3)>=.5
pres,loin,ba=lisse(pres),lisse(loin),lisse(ba>0)
piege=pres&(S<27)&(cr>=5)&(A>=8000)
ZO=np.zeros((H,W),np.uint8);ZO[loin]=1;ZO[pres]=2;ZO[piege]=3;ZO[dep]=4;ZO[(dep|(pres&(S>=28)))&ba]=5
np.save(D+'zones.npy',ZO);h=Z>1500;log({k:(round((ZO==k).mean()*100,2),round((ZO[h]==k).mean()*100,1)) for k in range(6)})

# ---------- sorties ----------
os.makedirs(SITE+'map',exist_ok=True);h,w=H//4,W//4;T=0
for j in range(4):
    for i in range(4):
        f=f'{SITE}map/ava_{i}_{j}.webp';Image.fromarray(ZO[j*h:j*h+h,i*w:i*w+w]*40).save(f,lossless=True,quality=60,method=4);T+=os.path.getsize(f)
# vue d'ensemble, zoom 10 : classe la plus présente de chaque groupe de 4 × 4 points
B=ZO.reshape(H//4,4,W//4,4).transpose(0,2,1,3).reshape(H//4,W//4,16);V=np.argmax(np.stack([(B==k).sum(2) for k in range(6)],0),0).astype(np.uint8)
f=SITE+'map/ava_vue.webp';Image.fromarray(V*40).save(f,lossless=True,quality=60,method=4);log('Mo',(T+os.path.getsize(f))/1e6)
def px(la,lo):return (1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n-Y0*256,(lo+180)/360*n-X0*256
def expo(L): # mètres de tracé dans chaque classe
    c=[0.]*6
    for g in L:
        for i in range(2,len(g),2):
            a,b=px(g[i-2],g[i-1]),px(g[i],g[i+1]);l=math.hypot(a[0]-b[0],a[1]-b[1]);k=max(1,int(l*2))
            for t in range(k):
                j,q=int(a[0]+(b[0]-a[0])*(t+.5)/k),int(a[1]+(b[1]-a[1])*(t+.5)/k)
                if 0<=j<H and 0<=q<W:c[ZO[j,q]]+=l/k*C[j]
    return[round(v/10)*10 for v in c[1:]]
R=json.load(open(os.path.join(ICI,'..','..','routes.json')));P=[x for x in json.load(open(SITE+'data.json')) if x['k']=='r' and x.get('s')]
par=lambda p:(lambda q:bool(ba[int(q[0]),int(q[1])]))(px(*p))
json.dump(dict(c={r[0]:expo(r[6]) for r in R if r[5]},b=[x['i'] for x in P if par(x['s']['p'])]),open(SITE+'exposition.json','w'),separators=(',',':'));log('fini',os.path.getsize(SITE+'exposition.json')//1000,'ko')
