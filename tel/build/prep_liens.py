#!/usr/bin/env python3
"""Relie les tracés bleus de swisstopo aux topos, et prépare les tracés que Mounty ajoute à la carte. Ne dépend ni de la neige ni du jour.
usage, en dernier (après prep_topos.py) : python3 tel/build/prep_liens.py dossier/ relief/   (numpy, scipy, shapely ; environ 2 minutes)
Topo avec trace : relié aux segments de reseau.json que sa trace suit (à moins de 45 m sur l'essentiel de leur longueur).
Topo sans trace : chemin le plus court sur le réseau, de son départ à son but (ou au pied de sa pente raide), en montant par son versant. Gardé si la montée correspond à celle du topo.
Segment sans topo : buts où il mène en montant, trois au plus ; la page le dit ainsi.
Écrit tel/site/liens.json : {t : [clé des topos : r descente dès 4.1, c Camptocamp, k Skitour, w variante], l : {segment : [rang, …]}, b : {segment : [but, …]}}
et tel/site/traces.json : {clé : {k : 1 trace publiée, 2 ligne retrouvée, 3 zone, t : [[morceau hors du réseau]], q : [[morceau sur le réseau]], d : [ligne de la pente raide], z : [[contour de la zone]]}}, coordonnées en écarts de 1e-5 degré."""
import json,math,os,re,sys,heapq,collections,time
import numpy as np
from scipy.spatial import cKDTree
from shapely.geometry import LineString,MultiLineString
from shapely.ops import unary_union
from shapely.strtree import STRtree
D=sys.argv[1].rstrip('/')+'/';RE=sys.argv[2].rstrip('/')+'/';ICI=os.path.dirname(os.path.abspath(__file__))+'/';SITE=ICI+'../site/';J=lambda f:json.load(open(f))
KD=['N','NE','E','SE','S','SW','W','NW'];Z=np.load(RE+'z.npy',mmap_mode='r');NP=4096*256;t0=time.time();n=collections.Counter()
xy=lambda la,lo:((lo-8.2)*111320*math.cos(math.radians(46.6)),(la-46.6)*111200);ll=lambda x,y:(y/111200+46.6,x/(111320*math.cos(math.radians(46.6)))+8.2) # plan local en mètres, assez juste pour comparer
def alt(la,lo):
    x=(lo+180)/360*NP-2122*256-.5;y=(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*NP-1430*256-.5;i,j=round(x),round(y);return float(Z[j,i]) if 0<=i<Z.shape[1] and 0<=j<Z.shape[0] and Z[j,i]>0 else None
wm=lambda c:(math.degrees(2*math.atan(math.exp(c[1]/6378137))-math.pi/2),c[0]/111319.49079);lignes=lambda g:[] if not g else [[wm(c) for c in l] for l in([g['coordinates']] if g['type']=='LineString' else g['coordinates'] if g['type']=='MultiLineString' else [])]
N=J(SITE+'reseau.json');SO=J(SITE+'sommets.json');CC=J(D+'c2c_detail.json');SK=J(ICI+'skitour.json');LS={int(t[0]):t for t in J(D+'skt.json')};LR=J(D+'lignes_raides.json')
def montee(h): # montée et descente, sans les ondulations de moins de 15 m qui viennent du relief en travers
    p=[h[0]]
    for v in h[1:-1]:
        if abs(v-p[-1])>=15:
            if len(p)>1 and (v-p[-1])*(p[-1]-p[-2])>0:p[-1]=v
            else:p.append(v)
    p.append(h[-1]);return sum(max(0,b-a) for a,b in zip(p,p[1:])),sum(max(0,a-b) for a,b in zip(p,p[1:]))
SEG=[];E=collections.defaultdict(list)
for i,s in enumerate(N):
    P=[xy(a,b) for a,b in zip(s[2][::2],s[2][1::2])];L=LineString(P);H=[]
    for d in np.arange(0,L.length+1,60):q=L.interpolate(min(d,L.length));H.append((q.x,q.y,alt(*ll(q.x,q.y)) or 0))
    h=[q[2] for q in H];up,dn=montee(h)
    v=[]
    for x,y,_ in H: # versant du terrain
        g=[alt(*ll(x+dx,y+dy)) for dx,dy in((60,0),(-60,0),(0,60),(0,-60))]
        if None not in g:
            gx,gy=(g[0]-g[1])/120,(g[2]-g[3])/120
            if math.hypot(gx,gy)>.2:v.append((-gx,-gy))
    a=math.degrees(math.atan2(sum(p for p,_ in v),sum(q for _,q in v)))%360 if v else None;k=tuple(tuple(round(c) for c in P[j]) for j in(0,-1));SEG.append(dict(L=L,l=L.length,c=L.centroid.coords[0],up=up,dn=dn,a=a,k=k,h=(h[0],h[-1]),H=H));E[k[0]].append((i,1));E[k[1]].append((i,0))
H0={k:SEG[v[0][0]]['h'][0 if v[0][1] else 1] for k,v in E.items()}
T=STRtree([s['L'] for s in SEG]);ND=list(E);TN=cKDTree(ND);PV=[(q[0],q[1],i) for i,s in enumerate(SEG) for q in s['H']];TV=cKDTree([p[:2] for p in PV]);print('réseau',len(SEG),round(time.time()-t0),'s',flush=True)
ecart=lambda a,b:abs((a-b+180)%360-180)
def chemin(dep,but,az,up,lmax): # du but vers le départ ; un segment dont le versant contredit le topo coûte plus cher près du but
    S={};
    for d,j in zip(*TV.query(but,k=12)):
        if d<=420: # le réseau passe à moins de 420 m du but
            for e in(0,1):k=SEG[PV[j][2]]['k'][e];S[k]=min(S.get(k,9e9),math.dist(but,k))
    dq,js=TV.query(dep,k=6);F={}
    for d,j in zip(dq,js):
        if d<900:
            for e in(0,1):F[SEG[PV[j][2]]['k'][e]]=min(F.get(SEG[PV[j][2]]['k'][e],9e9),2*math.dist(dep,SEG[PV[j][2]]['k'][e]))
    if not S or not F:n['réseau absent près du but' if not S else 'réseau absent au départ']+=1;return None
    V=dict(S);DB=math.dist(dep,but)*1.5+5000;Q=[(c,k) for k,c in S.items()];heapq.heapify(Q);pr={};fin=None;best=9e9
    while Q:
        c,k=heapq.heappop(Q)
        if c>V[k] or c>best or c>lmax*2:continue
        if k in F and c+F[k]<best:best=c+F[k];fin=k
        for i,sens in E[k]:
            s=SEG[i];o=s['k'][1] if sens else s['k'][0];l=s['l'];p=1
            if az and s['a'] is not None and math.dist(but,s['c'])<1800 and min(ecart(s['a'],x) for x in az)>70:p=3
            q=c+l*p+(s['up'] if sens else s['dn'])*3 # en partant du but : ce qui monte ici devra se redescendre
            if q<V.get(o,9e9) and math.dist(o,but)+math.dist(o,dep)<DB:V[o]=q;pr[o]=(k,i,sens);heapq.heappush(Q,(q,o))
    if fin is None:n['pas de chemin']+=1;return None
    R=[];k=fin;m=0;l=0
    while k in pr:k,i,sens=pr[k];R.append(i);m+=SEG[i]['dn'] if sens else SEG[i]['up'];l+=SEG[i]['l']
    if not R:n['but au départ']+=1;return None
    hb,hd=alt(*ll(*but)),alt(*ll(*dep));k0=k;m+=max(0,(hb or 0)-H0[k])*(hb is not None)+max(0,H0[fin]-(hd or 9e9)) # bouts hors réseau
    if l>lmax or not min(.62*up,up-260)<m<max(1.3*up,up+260):n['montée différente '+('+' if m>up else '-')]+=1;return None
    if az:
        A=[SEG[i]['a'] for i in R if SEG[i]['a'] is not None and math.dist(but,SEG[i]['c'])<1800]
        if A and min(ecart(a,x) for a in A for x in az)>70:n['autre versant']+=1;return None
    return R
import shapely
def suit(L): # segments suivis par une trace
    R=[];G=[LineString(l) for l in L if len(l)>1]
    if not G:return R
    B=MultiLineString(G).simplify(5).buffer(45);shapely.prepare(B)
    for i in T.query(B):
        s=SEG[i]['L']
        if s.length>25 and s.intersection(B).length>=.7*s.length:R.append(int(i))
    return R
latlon=lambda v:(float(v[0]),float(v[1])) if isinstance(v,list) and len(v)>1 and v[0] else None
def info(tw): # départs et trace de tous les topos réunis
    dep=[];g=None
    for t in tw:
        if t[0]=='c':
            c=CC.get(str(t[1])) or {};dep+=[tuple(w[4:6]) for w in c.get('w',[]) if w[1]=='access'];g=g or lignes(c.get('g'))
        else:
            i=t[3] if len(t)>3 else t[1];x=SK.get(str(i),{});p=latlon((x.get('dep') or [0,0,0])[2]) if len(x.get('dep') or [])>2 else None
            if p or i in LS:dep.append(p or (float(LS[i][5]),float(LS[i][6])))
            if t[0]=='s' and x.get('gpx') and not g:g=[list(zip(x['gpx'][::2],x['gpx'][1::2]))]
    return dep,g
DIR={k:45*i for i,k in enumerate(KD)};cles=[];LI=collections.defaultdict(list);TR={}
def code(P): # écarts de 1e-5 degré
    q=[(round(a*1e5),round(b*1e5)) for a,b in P];c=[*q[0]]
    for u,v in zip(q,q[1:]):c+=[v[0]-u[0],v[1]-u[1]]
    return c
def ajoute(cle,tw,but,az,up,raide=None):
    dep,g=info(tw);R=[];cles.append(cle);r={}
    if g:
        X=[[xy(*p) for p in l] for l in g];R=suit(X);G=MultiLineString([l for l in X if len(l)>1]).simplify(9) if any(len(l)>1 for l in X) else None
        if G is not None and G.length>300:
            near=[SEG[i]['L'] for i in T.query(G.buffer(90))];B=unary_union(near).buffer(55) if near else None;r['k']=1;hors=G.difference(B) if B is not None else G;sur=G.intersection(B) if B is not None else None
            mor=lambda q:[l for l in (getattr(q,'geoms',[q]) if q is not None and not q.is_empty else []) if l.geom_type=='LineString']
            loin=unary_union(near).buffer(85) if near else None;a=[l for l in mor(hors) if l.length>150 and (loin is None or l.difference(loin).length>40)];b=[l.simplify(20) for l in mor(sur) if l.length>40]
            if a:r['t']=[code([ll(*c) for c in l.coords]) for l in a]
            if b:r['q']=[code([ll(*c) for c in l.coords]) for l in b]
        n['reliés par leur trace']+=bool(R)
    if not R and dep and but and up:
        b=xy(*but)
        if raide:P=[xy(*il(*p[:2])) for p in raide['P']];b=min([P[-1],P[0]],key=lambda q:TV.query(q)[0]);up=up-(0 if b==P[0] else max(0,min(up*.6,raide['P'][0][2]-raide['P'][-1][2])))
        C=[c for c in (chemin(xy(*d),b,az if not raide else [],up,24000) for d in dep[:4]) if c]
        if C:R=min(C,key=len);n['reliés par le réseau']+=1
    if raide:
        r['k']=raide['k'];Q=[il(*p[:2]) for p in raide['P']];s=LineString([xy(*p) for p in Q]).simplify(6)
        if raide['k']<3:r['d']=code([ll(*c) for c in s.coords])
        else:
            z=unary_union([LineString([xy(*il(*p[:2])) for p in q]).buffer(38) for q in raide['Z'] if len(q)>1]).buffer(30).buffer(-30);z=max(getattr(z,'geoms',[z]),key=lambda g:g.area);r['z']=code([ll(*c) for c in z.simplify(9).exterior.coords])
    for i in R:LI[i].append(len(cles)-1)
    n['topos']+=1;n['sans départ connu']+=not R and not dep;n['sans but']+=not R and not but;n['sans montée']+=not R and not up;n['topos reliés']+=bool(R)
    if r:TR[cle]=r
def il(e,m):
    y=(e-2.6e6)/1e6;x=(m-1.2e6)/1e6;lo=2.6779094+4.728982*y+.791484*y*x+.1306*y*x*x-.0436*y**3;la=16.9023892+3.238272*x-.270978*y*y-.002528*x*x-.0447*y*y*x-.014*x**3;return la*100/36,lo*100/36
XX=J(SITE+'data.json')
for x in XX:
    if x['k']!='r':continue
    i=x['i'];tw=x.get('tw') or ([['c',i]] if i<10**7 else [['s',x['sk']]] if i<2*10**7 else [['v',i-2*10**7,'',x['sk']]]);ajoute(f'r{i}',tw,None if x.get('dep') else x['p'],[DIR[k] for k in x.get('o') or []],x.get('u') or (x['z']-x['z0'] if x.get('z0') else 0),LR.get(str(i)))
for t in J(SITE+'topos.json'):
    b=SO[t[1]][2:4] if isinstance(t[1],int) else None if len(t[1])>4 and t[1][4] else t[1][2:4];tw=t[8] or [[{'c':'c','k':'s','w':'v'}[t[0][0]],int(t[0][1:]),'']+([int(t[0][1:])//10] if t[0][0]=='w' else [])];ajoute(t[0],tw,b,[DIR[k] for k in t[6].split()],t[4])
print(n,round(time.time()-t0),'s',flush=True)
# courses du Club alpin : déjà sur le réseau
CAS=set()
for r in J(ICI+'../../routes.json'):
    if r[5]:CAS.update(suit([[xy(g[i],g[i+1]) for i in range(0,len(g),2)] for g in r[6]]))
seuls=[i for i in range(len(SEG)) if i not in LI and i not in CAS]
# buts desservis, en montant depuis le segment
BU=collections.defaultdict(list);BX=[xy(*s[2:4]) for s in SO];TB=cKDTree(BX)
for k in ND:
    for b in TB.query_ball_point(k,260):
        if any(t for t in SO[b][5]):BU[k].append(b)
MB={}
for i in seuls:
    s=SEG[i];haut=s['k'][1] if s['h'][1]>=s['h'][0] else s['k'][0];V={haut:0};Q=[(0,haut)];O=[]
    while Q and len(O)<3:
        c,k=heapq.heappop(Q)
        if c>V[k] or c>6000:continue
        for b in BU.get(k,[]):
            if b not in O:O.append(b)
        for j,sens in E[k]:
            g=SEG[j];o=g['k'][1] if sens else g['k'][0];up,dn=(g['up'],g['dn']) if sens else (g['dn'],g['up'])
            q=c+g['l']+8*dn
            if q<V.get(o,9e9):V[o]=q;heapq.heappush(Q,(q,o))
    if O:MB[i]=O[:3]
km=lambda I:round(sum(SEG[i]['L'].length for i in I)/1000);print('km :',km(range(len(SEG))),'| avec un topo Camptocamp ou Skitour',km(LI),'| seulement du Club alpin',km(CAS-set(LI)),'| seulement un but',km(MB),'| rien',km([i for i in seuls if i not in MB]))
s=json.dumps(dict(t=cles,l=LI,b=MB),separators=(',',':'));open(SITE+'liens.json','w').write(s);u=json.dumps(TR,separators=(',',':'));open(SITE+'traces.json','w').write(u);print(len(s)//1000,'ko liens,',len(u)//1000,'ko tracés',len(TR),round(time.time()-t0),'s')
