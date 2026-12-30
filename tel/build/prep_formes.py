#!/usr/bin/env python3
"""Forme de chaque descente raide placée ou déplacée par prep_lignes.py (nv=1 dans data.json), d'après swissALTI3D à 4 m. Mêmes mesures qu'avant (encaissement, largeur, abri au vent, horizon des parois), le long de la ligne retenue.
usage : python3 tel/build/prep_formes.py dossier/   (numpy, rasterio ; les tuiles de 1 km sont gardées dans dossier/t4 ; relancer si la lecture s'arrête)
Écrit couloir.json (pour live.js) et le champ kl de data.json :
kl = {w largeur m, e angle des parois °, x 1 si l'emplacement est estimé (zone), g 0 pente ouverte / 1 combe ou goulet large / 2 couloir, m part de parois raides au-dessus %, b [[z, versant, pente, abri], x3]}
abri : 8 lettres (vent de N, NE, …), angle du relief au vent par pas de 5° (a = 0° ou moins, d = 15°)."""
import json,math,os,sys,io,time,urllib.request
from multiprocessing import Pool
from multiprocessing.pool import ThreadPool
import numpy as np
D=sys.argv[1].rstrip('/')+'/';ICI=os.path.dirname(os.path.abspath(__file__))+'/';SITE=ICI+'../site/';os.makedirs(D+'t4',exist_ok=True)
HALF=900;N=2*HALF//4;rad=math.pi/180
def il(e,n):
    y=(e-2.6e6)/1e6;x=(n-1.2e6)/1e6;lo=2.6779094+4.728982*y+.791484*y*x+.1306*y*x*x-.0436*y**3;la=16.9023892+3.238272*x-.270978*y*y-.002528*x*x-.0447*y*y*x-.014*x**3;return la*100/36,lo*100/36
def lire(u):
    for i in range(4):
        try:return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'ski-conditions'}),timeout=40).read()
        except Exception as e:
            if getattr(e,'code',0)==404:return None
            time.sleep(1+i*2)
def tuile(t): # une tuile de 1 km, ramenée à 4 m
    from rasterio.io import MemoryFile
    x,y=t;fn=f'{D}t4/{x}_{y}.npy';la,lo=il(x*1000+500,y*1000+500);d=lire(f'https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items?bbox={lo-.0005:.5f},{la-.0005:.5f},{lo+.0005:.5f},{la+.0005:.5f}&limit=20')
    if not d:return 2
    U=[a['href'] for i in sorted(json.loads(d)['features'],key=lambda i:i['id']) if f'{x}-{y}' in i['id'] for a in i['assets'].values() if '_2_2056' in a['href'] and a['href'].endswith('.tif')]
    if not U:np.save(fn,np.zeros(0));return 1 # hors de Suisse
    b=lire(U[-1])
    if not b:return 2
    
    with MemoryFile(b) as m,m.open() as r:a=r.read(1).astype(np.float32)
    a[a<0]=np.nan
    if a.shape!=(500,500):return 3
    np.save(fn,a.reshape(250,2,250,2).mean((1,3)).astype(np.float32));return 0
cache={}
def tile(x,y):
    if (x,y) not in cache:
        if len(cache)>80:cache.pop(next(iter(cache)))
        f=f'{D}t4/{x}_{y}.npy';a=np.load(f) if os.path.exists(f) else np.zeros(0);cache[x,y]=a if a.size else np.full((250,250),np.nan,np.float32)
    return cache[x,y]
def win(e0,n1,w,h): # coin NO, taille en pixels de 4 m
    A=np.full((h,w),np.nan,np.float32);x0,y1=int(e0//1000),int(n1//1000)
    for x in range(x0,int((e0+w*4)//1000)+1):
        for y in range(int((n1-h*4)//1000),y1+1):
            t=tile(x,y);ox=round((x*1000-e0)/4);oy=round((n1-(y+1)*1000)/4);a,b,c,d=max(0,ox),min(w,ox+250),max(0,oy),min(h,oy+250)
            if a<b and c<d:A[c:d,a:b]=t[c-oy:d-oy,a-ox:b-ox]
    return A
def smooth(A,k):
    P=np.pad(A,k,mode='edge');S=np.nancumsum(np.nancumsum(P,0),1);S=np.pad(S,((1,0),(1,0)));w=2*k+1;return((S[w:,w:]-S[:-w,w:]-S[w:,:-w]+S[:-w,:-w])/w/w).astype(np.float32)
def bil(A,x,y):
    x=np.clip(x,0,N-1.01);y=np.clip(y,0,N-1.01);i=np.floor(x).astype(int);j=np.floor(y).astype(int);a=x-i;b=y-j
    return(A[j,i]*(1-a)+A[j,i+1]*a)*(1-b)+(A[j+1,i]*(1-a)+A[j+1,i+1]*a)*b
def ang(A,x,y,az,d): # angle maximal du relief dans la direction az, aux distances d (m)
    z=float(bil(A,x,y));h=bil(A,x+math.sin(az)*d/4,y-math.cos(az)*d/4)-z;return math.degrees(math.atan(float(np.max(h/d))))
def parois(A,gx,gy,L): # encaissement et largeur médians : relief de part et d'autre, le long de la courbe de niveau
    E=[];W=[];lo,hi=int(len(L)*.1),max(int(len(L)*.9),int(len(L)*.1)+1);d=np.arange(4,84,4.)
    for a,b in L[lo:hi:max(1,(hi-lo)//12)]:
        u,v=float(bil(gx,np.array(a),np.array(b))),float(bil(gy,np.array(a),np.array(b)));asp=math.atan2(-u,v);z=float(bil(A,np.array(a),np.array(b)));w=0;q=[]
        for c in(-1,1):
            h=bil(A,a+math.sin(asp+c*math.pi/2)*d/4,b-math.cos(asp+c*math.pi/2)*d/4)-z;q.append(math.degrees(math.atan(float(np.max(h[2:]/d[2:])))));m=np.where(h>5)[0];w+=d[m[0]] if len(m) else 90
        E.append(min(q));W.append(w)
    return float(np.median(E)),float(np.median(W))
def ligne(G,gx,gy,a0,b0,top): # ligne de plus grande pente, par pas de 6 m, tant que la pente reste raide
    def suivre(sens):
        a,b=a0,b0;P=[];plat=0;z0=float(bil(G,np.array(a),np.array(b)))
        for _ in range(150):
            u,v=float(bil(gx,np.array(a),np.array(b))),float(bil(gy,np.array(a),np.array(b)));t=math.hypot(u,v)
            if t<1e-3:break
            a+=sens*u/t*1.5;b+=sens*v/t*1.5
            if not(12<a<N-12 and 12<b<N-12):break
            z=float(bil(G,np.array(a),np.array(b)))
            if z>top or (z-z0)*sens<-3 or abs(z-z0)>450 or sens>0 and t>math.tan(62*rad):break # au-delà : rocher
            plat=plat+1 if t<math.tan((32 if sens>0 else 30)*rad) else 0
            if plat>=6:P=P[:-5];break
            P.append((a,b))
        return P
    return suivre(1)[::-1]+[(a0,b0)]+suivre(-1)
def pente(q):
    num,k,P,top=q;P=np.array(P);e,n=P[len(P)//2][:2];e0,n1=round(e/4)*4-HALF,round(n/4)*4+HALF;A=win(e0,n1,N,N)
    if np.isnan(A).mean()>.3 or np.isnan(A[N//2-60:N//2+60,N//2-60:N//2+60]).any():return num,None,None
    A=np.where(np.isnan(A),np.nanmin(A),A);G=smooth(A,2);gy,gx=np.gradient(G,4.);s=np.hypot(gx,gy);tz=lambda p:float(bil(G,np.array(p[0]),np.array(p[1])))
    L=[((a-e0)/4,(n1-b)/4) for a,b,_ in P];L=[p for p in L if 20<p[0]<N-20 and 20<p[1]<N-20];R=[p for p in L if bil(s,np.array(p[0]),np.array(p[1]))>math.tan(31*rad)];L=sorted(R if len(R)>=5 else L,key=lambda p:-tz(p)) # la partie raide de la ligne
    if len(L)<4:return num,None,None
    en,w=parois(A,gx,gy,L);Z=np.array([tz(p) for p in L]);b3=[];hz=[]
    for t in(.08,.5,.92):
        a,b=L[int(np.argmin(np.abs(Z-(Z.max()+(Z.min()-Z.max())*t))))];z=tz((a,b));u,v=float(bil(gx,np.array(a),np.array(b))),float(bil(gy,np.array(a),np.array(b)));asp=math.atan2(-u,v)%(2*math.pi);sl=math.degrees(math.atan(math.hypot(u,v)))
        sx=[ang(A,a,b,i*45*rad,np.arange(12,300,6.)) for i in range(8)]
        hz.append(''.join(chr(48+max(0,min(60,round(ang(A,a,b,i*10*rad,np.concatenate([np.arange(8,200,6.),np.arange(200,840,16.)]))/1.5)))) for i in range(36)))
        la,lo=il(e0+a*4,n1-b*4);b3.append([round(z),round(math.degrees(asp)),round(sl),''.join(chr(97+max(0,min(15,round(q/5)))) for q in sx),round(float(la),5),round(float(lo),5)])
    a,b=L[len(L)//2];i,j=int(a),int(b);q=slice(max(0,j-38),j+39),slice(max(0,i-38),i+39);m=int(100*((s[q]>math.tan(50*rad))&(G[q]>float(Z.max()*.3+Z.min()*.7))).mean())
    g=2 if en>=22 and w<=90 else 1 if en>=12 else 0
    return num,dict(w=round(w/5)*5,e=round(en),g=g,m=m,x=int(k==3),h=round(float(Z.max()-Z.min())),b=[v[:4] for v in b3]),dict(b=b3,h=hz)
if __name__=='__main__':
    t0=time.time();A=json.load(open(SITE+'data.json'));R=json.load(open(D+'lignes_raides.json'));F=ICI+'couloir.json';out=json.load(open(F));X={x['i']:x for x in A if x['k']=='r'};Q=[(i,R[str(i)]['k'],R[str(i)]['P'],x['z']+15) for i,x in X.items() if x.get('nv') and str(i) in R]
    T={(x,y) for _,_,P,_ in Q for e,n in [P[len(P)//2][:2]] for x in range(int((e-HALF)//1000),int((e+HALF)//1000)+1) for y in range(int((n-HALF)//1000),int((n+HALF)//1000)+1)};M=[t for t in T if not os.path.exists(f'{D}t4/{t[0]}_{t[1]}.npy')];r=[];print(len(Q),'descentes,',len(T),'tuiles,',len(M),'à lire',flush=True)
    with ThreadPool(16) as p:
        for v in p.imap_unordered(tuile,M):
            r.append(v)
            if time.time()-t0>float(sys.argv[2] if len(sys.argv)>2 else 1e9):print('à relancer',len(M)-len(r));os._exit(1)
    print('tuiles en échec',sum(v>1 for v in r));n=[0,0,0,0]
    with Pool() as p:
        for i,k,o in p.imap_unordered(pente,Q,8):
            out.pop(str(i),None);X[i].pop('kl',None);X[i].pop('nv',None)
            if k:X[i]['kl']=k;out[str(i)]=o;n[k['g']]+=1
            else:n[3]+=1
    out={i:v for i,v in out.items() if int(i) in X}
    json.dump(out,open(F,'w'),separators=(',',':'));json.dump(A,open(SITE+'data.json','w'),ensure_ascii=False,separators=(',',':'));print('ouvertes, combes, couloirs, hors relief suisse :',n,round(time.time()-t0),'s')
