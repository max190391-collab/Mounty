#!/usr/bin/env python3
"""Place chaque descente dès 4.1 sur le relief. Ne dépend ni de la neige ni du jour.
usage, après prep_raides.py : python3 tel/build/prep_lignes.py dossier/ relief/   (numpy, scipy, shapely, rasterio ; quelques minutes)
dossier/ : c2c_detail.json (topos Camptocamp, traces comprises), sorties.json (sorties qui ont une trace), dem/ (rempli ici) ; lignes_poids.npy : poids appris sur 285 traces publiées ; relief/ : z.npy et zones.npy de prep_avalancheux.py
Dans l'ordre :
1. trace publiée avec le topo (Camptocamp ou Skitour, CC BY-SA) : c'est elle qu'on dessine ;
2. sorties tracées de ce topo : elles disent quel couloir, et on dessine la ligne de pente calculée la plus proche, jamais la trace de la sortie. Contrôle sur 86 topos : 16 m d'écart en médiane ;
3. rien de tout cela : la ligne de pente qui s'accorde le mieux avec le topo (versant, raideur, altitude, dénivelé, couloir). Contrôle sur 285 topos : moins de 150 m d'écart une fois sur deux seulement, donc on dessine une zone, pas une ligne.
Deux descentes différentes d'un même but ne reçoivent pas la même ligne.
Écrit data.json (s : point de calcul, versant, horizon ; lg : 1 trace, 2 ligne, 3 zone) et lignes_raides.json (travail) : {numéro : {k, P : ligne [e, n, z], Z : lignes de la zone}}."""
import json,math,os,re,sys,threading,collections,time
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from multiprocessing import Pool
D=sys.argv[1].rstrip('/')+'/';RE=sys.argv[2].rstrip('/')+'/';ICI=os.path.dirname(os.path.abspath(__file__))+'/';SITE=ICI+'../site/'
DIR=dict(N=0,NE=45,E=90,SE=135,S=180,SW=225,W=270,NW=315);SL=[39,41,43,45,47,49,51,52,53];H=260
NOM=re.compile(r'(?i)couloir|goulet|goulotte|canal|chenau|rinne|corridor|ravine|gully')
CARD=[(r'NNE',22),(r'ENE',67),(r'ESE',112),(r'SSE',157),(r'SS[WO]',202),(r'[WO]S[WO]',247),(r'[WO]N[WO]',292),(r'NN[WO]',337),(r'NE|nord[- ]?est',45),(r'SE|sud[- ]?est',135),(r'S[WO]|sud[- ]?ouest',225),(r'N[WO]|nord[- ]?ouest',315),(r'N|[Nn]ord',0),(r'S|[Ss]ud',180),(r'E|[Ee]st',90),(r'[WO]|[Oo]uest',270)]
def lv(la,lo):
    f=(la*3600-169028.66)/1e4;l=(lo*3600-26782.5)/1e4
    return 2600072.37+211455.93*l-10938.51*l*f-.36*l*f*f-44.54*l**3,1200147.07+308807.95*f+3745.25*l*l+76.63*f*f-194.56*l*l*f+119.79*f**3
def il(e,n):
    y=(e-2.6e6)/1e6;x=(n-1.2e6)/1e6;lo=2.6779094+4.728982*y+.791484*y*x+.1306*y*x*x-.0436*y**3;la=16.9023892+3.238272*x-.270978*y*y-.002528*x*x-.0447*y*y*x-.014*x**3;return la*100/36,lo*100/36
wm=lambda c:(math.degrees(2*math.atan(math.exp(c[1]/6378137))-math.pi/2),c[0]/111319.49079)
cle=lambda p:f'{p[0]:.3f}_{p[1]:.3f}';ecart=lambda a,b:abs((a-b+180)%360-180);loc=threading.local()
def fenetre(p): # swissALTIRegio 10 m, 5,2 km autour du but
    k=f'{D}dem/{cle(p)}.npz'
    if os.path.exists(k):return
    import rasterio;from rasterio.windows import Window
    if not hasattr(loc,'d'):loc.d=rasterio.open('/vsicurl/https://data.geo.admin.ch/ch.swisstopo.swissaltiregio/swissaltiregio/swissaltiregio_2056_5728.tif')
    T=loc.d.transform;e,n=lv(round(p[0],3),round(p[1],3));c=int((e-T.c)/10);r=int((T.f-n)/10)
    for t in range(3):
        try:a=loc.d.read(1,window=Window(c-H,r-H,2*H,2*H),boundless=True,fill_value=np.nan).astype(np.float32);break
        except Exception:time.sleep(1+t)
    else:return
    a[(a>1e5)|(a<-100)]=np.nan;np.savez_compressed(k,z=a,o=[T.c+(c-H)*10,T.f-(r-H)*10])
def bil(A,o,e,n):
    x=np.clip((np.asarray(e)-o[0])/10-.5,0,518);y=np.clip((o[1]-np.asarray(n))/10-.5,0,518);i=x.astype(int);j=y.astype(int);a=x-i;b=y-j
    return (A[j,i]*(1-a)+A[j,i+1]*a)*(1-b)+(A[j+1,i]*(1-a)+A[j+1,i+1]*a)*b
def charge(p): # relief lissé sur 30 m, ses pentes, et le creux à l'échelle de 150 m
    z=np.load(f'{D}dem/{cle(p)}.npz');A=z['z'];o=z['o'];P=np.pad(A,1,mode='edge');G=sum(P[1+a:521+a,1+b:521+b] for a in(-1,0,1) for b in(-1,0,1))/9;gy,gx=np.gradient(G,10.)
    P7=np.pad(np.where(np.isnan(G),np.nanmin(G),G),7,mode='edge');cs=np.pad(P7.cumsum(0).cumsum(1),((1,0),(1,0)));w=15;M=(cs[w:,w:]-cs[:-w,w:]-cs[w:,:-w]+cs[:-w,:-w])/w/w;return G,o,gx,gy,M-G
def titre_az(t): # versant nommé après « couloir », « face », « versant »…
    m=re.search(r'(?i:couloirs?|faces?|versants?|flanc|ravine|canale|parete|goulet)\s+(?:(?:de|des|du|the)\s+)?([A-Za-zéè\-]+)',t or '')
    if m:
        for k,a in CARD:
            if re.fullmatch(k,m[1]):return a
moy=lambda a:math.degrees(math.atan2(np.sin(np.radians(a)).mean(),np.cos(np.radians(a)).mean()))%360
def candidats(p,z,C): # lignes de plus grande pente qui partent sous le but, tant qu'elles restent raides
    G,o,gx,gy,creux=C;e0,n0=lv(*p);X=o[0]+5+10*np.arange(520);Y=o[1]-5-10*np.arange(520);E,N=np.meshgrid(X,Y);d=np.hypot(E-e0,N-n0);S=np.hypot(gx,gy)
    J,I=np.where((d<1100)&(G<z+25)&(G>z-140)&(S>math.tan(math.radians(30))));q=np.argsort(-(G[J,I]-d[J,I]/12));pris=np.zeros(G.shape,bool);st=[]
    for a in q:
        j,i=J[a],I[a]
        if pris[j,i]:continue
        pris[max(0,j-4):j+5,max(0,i-4):i+5]=1;st.append((E[j,i],N[j,i]))
        if len(st)>=900:break
    if not st:return[]
    st=np.array(st);e,n=st[:,0].copy(),st[:,1].copy();T=[(e.copy(),n.copy())];u=v=None
    for k in range(75):
        a,b=bil(gx,o,e,n),bil(gy,o,e,n);m=np.hypot(a,b)+1e-6;du,dv=-a/m,b/m
        if u is not None:du,dv=du*.65+u*.35,dv*.65+v*.35;m=np.hypot(du,dv)+1e-6;du,dv=du/m,dv/m
        u,v=du,dv;e=e+u*10;n=n+v*10;T.append((e.copy(),n.copy()))
    e=np.array([t[0] for t in T]);n=np.array([t[1] for t in T]);Z=bil(G,o,e,n);a,b=bil(gx,o,e,n),bil(gy,o,e,n);s=np.degrees(np.arctan(np.hypot(a,b)));az=np.degrees(np.arctan2(-a,b))%360;cr=bil(creux,o,e,n);R=[]
    for i in range(e.shape[1]):
        r=s[:,i]>=31;pl=f=0
        for k in range(len(r)):
            if r[k]:pl=0;f=k
            else:
                pl+=1
                if pl>=5:break
        if f<8 or np.isnan(Z[:f+1,i]).any():continue
        dz=Z[0,i]-Z[f,i]
        if dz<80:continue
        kk=max(6,int(round(f*min(1,150/dz))));R.append(dict(P=np.stack([e[:f+1,i],n[:f+1,i],Z[:f+1,i]],1),z=float(Z[0,i]),dz=float(dz),s=float(np.convolve(s[:f+1,i],np.ones(kk)/kk,'valid').max()),a=moy(az[:f+1,i]),c=float(np.median(cr[:f+1,i])),d=float(math.hypot(e[0,i]-e0,n[0,i]-n0)),mx=float(s[:f+1,i].max())))
    return R
def traits(c,x):
    t=(x.get('t') or '')+' '+x['n'];ta=titre_az(x.get('t'));o=[DIR[k] for k in x.get('o') or [] if k in DIR];co=bool(NOM.search(t) or 'corridor' in (x.get('cf') or []))
    eo=min((ecart(c['a'],k) for k in o),default=30)/45;et=min(2.5,ecart(c['a'],ta)/45) if ta is not None else eo;ds=c['s']-SL[x['r']];dg=(c['s']-min(55,x['dg'])) if x.get('dg') else ds;h=x.get('hd');dz=c['dz']
    return[min(eo,3),min(eo,3)**2,et,et**2,abs(ds)/6,(ds/6)**2,abs(dg)/6,(dg/6)**2,min(c['d'],1100)/300,math.sqrt(c['d']/300),max(0,x['z']-c['z'])/50,max(0,c['z']-x['z'])/20,min(3,abs(math.log(dz/max(80,min(h,900))))) if h else 0,0 if h else min(dz,400)/200,0 if h else max(0,150-dz)/50,c['c']/5 if co else 0,min(4,max(0,c['c']/5))**.5 if co else 0,0 if co else c['c']/5,max(0,c['mx']-58)/5,min(dz,600)/200]
dist=lambda P,B:float(np.median(np.hypot(P[:,None,0]-B[None,:,0],P[:,None,1]-B[None,:,1]).min(1)))
def morceaux(L,p,C): # parties raides (dès 29°) d'une trace [(lat, lon)…], du haut vers le bas
    G,o,gx,gy,creux=C;e0,n0=lv(*p);R=[]
    for l in L:
        q=np.array([lv(*c) for c in l])
        if len(q)<2:continue
        d=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(q,axis=0).T))])
        if not 100<d[-1]<90000:continue
        s=np.arange(0,d[-1],10.);e=np.interp(s,d,q[:,0]);n=np.interp(s,d,q[:,1]);k5=np.ones(5)/5
        if len(e)>20:e[2:-2]=np.convolve(e,k5,'valid');n[2:-2]=np.convolve(n,k5,'valid')
        w=(abs(e-o[0]-2600)<2450)&(abs(n-o[1]+2600)<2450)&(np.hypot(e-e0,n-n0)<2300)
        if w.sum()<8:continue
        z=np.where(w,bil(G,o,e,n),np.nan);a,b=bil(gx,o,e,n),bil(gy,o,e,n);sl=np.where(w,np.degrees(np.arctan(np.hypot(a,b))),0);az=np.degrees(np.arctan2(-a,b))%360;cr=bil(creux,o,e,n);k=np.where(sl>=29)[0]
        if not len(k):continue
        for g in np.split(k,np.where(np.diff(k)>6)[0]+1):
            i,j=g[0],g[-1]+1;zz=z[i:j]
            if j-i<8 or np.isnan(zz).any():continue
            dz=float(zz.max()-zz.min())
            if dz<70 or abs(zz[-1]-zz[0])/dz<.75:continue
            P=np.stack([e[i:j],n[i:j],zz],1);P=P if zz[0]>zz[-1] else P[::-1];kk=max(6,int(round((j-i)*min(1,150/dz))))
            R.append(dict(P=P,z=float(zz.max()),dz=dz,s=float(np.convolve(sl[i:j],np.ones(kk)/kk,'valid').max()),a=moy(az[i:j]),c=float(np.median(cr[i:j])),d=float(math.hypot(P[0,0]-e0,P[0,1]-n0)),mx=float(sl[i:j].max()),r=dz/((j-i)*10)))
    return R
def accord(c,x,o=55):
    A=[DIR[k] for k in x.get('o') or [] if k in DIR];ta=titre_az(x.get('t'));A=A+[ta] if ta is not None else A
    return (not A or min(ecart(c['a'],k) for k in A)<=o) and x['z']-420<c['z']<x['z']+60
lignes=lambda g:[] if not g else [[wm(c) for c in l] for l in([g['coordinates']] if g['type']=='LineString' else g['coordinates'] if g['type']=='MultiLineString' else [])]
MOT=re.compile(r'(?i)gauche|links|droite|rechts|central|ant[ée]cime|[ée]paule|\b[1-4]\d{3}\b')
autre=lambda x,y:abs(x['r']-y['r'])>1 or {m.lower() for m in MOT.findall(x.get('t') or '')}!={m.lower() for m in MOT.findall(y.get('t') or '')}
def groupe(a): # toutes les descentes d'un même but, ensemble
    p,X,T,O,W,V=a;R={} # V : autres buts proches, dont les couloirs ne sont pas les nôtres
    try:C=charge(p)
    except Exception:return R
    G=C[0]
    if np.isnan(G[200:320,200:320]).mean()>.5:return R
    F={};pris=[];note=lambda c,x:float(np.array(traits(c,x))@W);TR=[]
    for x in X:
        for t in T.get(x['i'],[]): # 1. trace publiée
            M=morceaux(t,p,C);m=[c for c in M if accord(c,x,60)] or [c for c in M if accord(c,x,95) and c['s']>32]
            if m:c=max(m,key=lambda c:note(c,x)+c['r']);TR.append((note(c,x),x,c));break
    for v,x,c in sorted(TR,key=lambda t:(bool(MOT.search(t[1].get('t') or '')),-(t[1].get('q') or 0),-t[0])): # une même trace publiée avec deux couloirs différents : elle reste au topo sans « de gauche », le plus parcouru
        if any(min(dist(c['P'],Q),dist(Q,c['P']))<45 and autre(x,y) for y,Q in pris):continue
        R[x['i']]=dict(k=1,P=c['P'],a=c['a']);pris.append((x,c['P']))
    pris=[(x['i'],P) for x,P in pris]
    for x in X:
        if x['i'] in R:continue
        U=[]
        for t in O.get(x['i'],[]): # 2. sorties
            m=[c for c in morceaux(t,p,C) if accord(c,x)]
            if m:U.append(max(m,key=lambda c:note(c,x)+c['r']))
        if U:F[x['i']]=min(U,key=lambda c:sum(min(200,dist(c['P'],k['P'])) for k in U)-10*note(c,x))
    cand={}
    def C2(x):
        if x['z'] not in cand:cand[x['z']]=candidats(p,x['z'],C)
        return cand[x['z']]
    libre=lambda P,i:all(j==i or min(dist(P,Q),dist(Q,P))>70 for j,Q in pris)
    for x in X: # la ligne calculée la plus proche des sorties
        if x['i'] not in F:continue
        f=F[x['i']];L=[(dist(c['P'],f['P'])+.5*dist(f['P'],c['P']),k) for k,c in enumerate(C2(x)) if abs(c['z']-f['z'])<220];b=min(L) if L else (999,0)
        if b[0]<75:c=C2(x)[b[1]];r=dict(k=2,P=c['P'],a=c['a'])
        elif b[0]<300:c=C2(x)[b[1]];r=dict(k=3,P=c['P'],a=c['a'],Z=[c['P'],f['P']]) # zone entre les deux ; la ligne reste la nôtre
        else:continue
        if libre(r['P'],x['i']):R[x['i']]=r;pris.append((x['i'],r['P']))
        else:F[x['i']]=0;R.setdefault('pris',[]).append(x['i'])
    reste=[]
    for x in X: # 3. relief et texte du topo
        if x['i'] in R:continue
        L=C2(x)
        if not L:continue
        A=[DIR[k] for k in x.get('o') or [] if k in DIR];ta=titre_az(x.get('t'));A=[ta] if ta is not None else A;L=[c for c in L if not A or min(ecart(c['a'],k) for k in A)<=65] or L;L=[c for c in L if c['d']<80 or all(math.hypot(c['P'][0,0]-e,c['P'][0,1]-n)>.7*c['d'] for e,n in V)] or L
        s=np.array([traits(c,x) for c in L])@W;s=np.exp(s-s.max());s/=s.sum();reste.append((s,x,L))
    for s,x,L in sorted(reste,key=lambda r:-r[0].max()):
        q=[k for k in np.argsort(-s)[:80] if libre(L[k]['P'],x['i'])]
        if not q:q=list(np.argsort(-s)[:1])
        w=s[q]/s[q].sum();best=None
        for a in range(min(12,len(q))):
            v=[k for k in range(len(q)) if dist(L[q[k]]['P'],L[q[a]]['P'])<100];m=w[v].sum()
            if best is None or m>best[1]+.02:best=(a,m)
        c=L[q[best[0]]];zz=[];t=0
        for k in np.argsort(-w): # lignes plausibles, jusqu'à 70 % des chances, d'un seul tenant autour de la retenue
            if t>.7 or len(zz)>=14:break
            P=L[q[k]]['P'];t+=w[k]
            if dist(P,c['P'])<330:zz.append(P)
        R[x['i']]=dict(k=3,P=c['P'],a=c['a'],Z=[c['P']]+zz,m=round(float(best[1]),2));pris.append((x['i'],c['P']))
    return R
# horizon lointain et point de calcul, comme pour les descentes déjà placées
ZN=None;AZ=np.radians(np.arange(0,360,5));DD=np.concatenate([np.arange(60,1000,30),np.arange(1000,5000,100),np.arange(5000,25000,250),np.arange(25000,45000,500)]);NP=4096*256
def horizon(la,lo,z):
    x=(lo+180)/360*NP-2122*256-.5;y=(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*NP-1430*256-.5;c=40075016.7*math.cos(math.radians(la))/NP
    i=np.round(x+np.sin(AZ)[:,None]*DD/c).astype(int);j=np.round(y-np.cos(AZ)[:,None]*DD/c).astype(int);ok=(i>=0)&(j>=0)&(i<ZN.shape[1])&(j<ZN.shape[0]);v=np.where(ok,ZN[np.clip(j,0,ZN.shape[0]-1),np.clip(i,0,ZN.shape[1]-1)],0);v=np.nan_to_num(v)
    h=np.degrees(np.arctan2(v-z-5-DD**2*.87/12742000,DD)).max(1);return''.join(chr(48+min(int(round(max(0,q))),74)) for q in h).replace('\\','[')
if __name__=='__main__':
    t0=time.time();J=lambda f:json.load(open(f));A=J(SITE+'data.json');X=[x for x in A if x['k']=='r' and not x.get('dep')];CC=J(D+'c2c_detail.json');SO=J(D+'sorties.json');SK=J(ICI+'skitour.json');W=np.load(ICI+'lignes_poids.npy');ZN=np.load(RE+'z.npy',mmap_mode='r')
    os.makedirs(D+'dem',exist_ok=True)
    with ThreadPoolExecutor(16) as ex:list(ex.map(fenetre,list({cle(x['p']):x['p'] for x in X}.values())))
    B=collections.defaultdict(list)
    for x in X:B[cle(x['p'])].append(x)
    def traces(x):
        T=[]
        if x['i']<10**7 and (CC.get(str(x['i'])) or {}).get('g'):T.append(lignes(CC[str(x['i'])]['g']))
        g=SK.get(str(x.get('sk')),{}).get('gpx') if x['i']<2*10**7 else None
        if g:T.append([list(zip(g[::2],g[1::2]))])
        return T
    sorties=lambda x:[lignes(SO['o'][str(o)]['g']) for o in SO['s'].get(str(x['i']),[]) if (SO['o'].get(str(o)) or {}).get('g')]
    BU={cle(s[2:4]):lv(*s[2:4]) for s in J(SITE+'sommets.json')};BU.update({k:lv(*v[0]['p']) for k,v in B.items()});BL=list(BU.values())
    def voisins(p):e,n=lv(*p);return[q for q in BL if 150<math.hypot(q[0]-e,q[1]-n)<2200]
    L=[(v[0]['p'],v,{x['i']:traces(x) for x in v},{x['i']:sorties(x) for x in v},W,voisins(v[0]['p'])) for v in B.values()];R={};occ=[]
    with Pool() as po:
        for r in po.imap_unordered(groupe,L,8):occ+=r.pop('pris',[]);R.update(r)
    n=collections.Counter({'couloir des sorties déjà pris par un autre topo':len(occ)})
    for x in X:
        r=R.get(x['i']);x.pop('lg',None)
        if not r:n['non placées']+=1;continue
        x['lg']=r['k'];n[f"{'trace ligne zone'.split()[r['k']-1]}"]+=1;P=r['P'];m=P[int(np.argmin(np.abs(P[:,2]-(P[0,2]+P[-1,2])/2)))];s=x.get('s')
        if s:
            e,nn=lv(*s['p']);d=np.hypot(P[:,0]-e,P[:,1]-nn).min();garde=d<60 and ecart(s['a'],r['a'])<45;n['point de calcul gardé' if garde else 'point de calcul déplacé']+=1
            if garde:continue
            if x.get('c') and math.hypot(m[0]-x['c'][3],m[1]-x['c'][4])>380:x.pop('c')
            if r['k']!=1:x.pop('f',None)
        la,lo=il(m[0],m[1]);x['s']=dict(p=[round(la,5),round(lo,5)],z=round(float(m[2])),a=round(r['a'])%360,h=horizon(la,lo,float(m[2])),tr=1 if r['k']==1 else None);x.pop('ap',None);x.pop('kl',None);x['nv']=1 # nv : forme à mesurer par prep_formes.py
    # au-dessus d'une paroi (exposition.json, b) : refait pour les points déplacés, avec les classes de prep_avalancheux.py
    ZO=np.load(RE+'zones.npy',mmap_mode='r');EX=J(SITE+'exposition.json');b=set(EX['b']);paroi=lambda la,lo:int(ZO[int((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*NP-1430*256),int((lo+180)/360*NP-2122*256)])==5
    ids={x['i'] for x in X};b&=ids
    for x in X:
        if x.get('nv'):(b.add if paroi(*x['s']['p']) else b.discard)(x['i'])
    EX['b']=sorted(b);json.dump(EX,open(SITE+'exposition.json','w'),separators=(',',':'));n['au-dessus d’une paroi']=len(b)
    json.dump(A,open(SITE+'data.json','w'),ensure_ascii=False,separators=(',',':'))
    json.dump({i:dict(k=r['k'],P=r['P'].round(1).tolist(),**({'Z':[z.round().tolist() for z in r['Z']],'m':r.get('m')} if r.get('Z') else {})) for i,r in R.items()},open(D+'lignes_raides.json','w'));print(n,round(time.time()-t0),'s')
