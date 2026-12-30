#!/usr/bin/env python3
"""Profils des itinéraires pour la fiche : altitude, raideur et terrain avalancheux tous les 40 m environ. Ne dépend ni de la neige ni du jour.
usage, après prep_avalancheux.py travail/ (même dossier) : python3 tel/build/prep_profils.py travail/   dossier/lignes_raides.json (numpy ; environ 1 minute)
Randonnées (routes.json) : tracé swisstopo, du point bas vers le but ; les morceaux qui se touchent sont mis bout à bout, les variantes laissées de côté.
Pentes raides (data.json) : ligne de plus grande pente calculée sur le relief sous la ligne de prep_lignes.py (trace publiée, couloir retrouvé ou estimé : lg de data.json), à défaut depuis l'entrée du couloir (couloir.json).
Écrit tel/site/profils/{k}.json, k = numéro modulo 128 : {s|r + numéro : [[lat, lon, écarts...] en 1e-5 degré, altitudes, raideurs, classes 0 à 5 en texte, mètres manquants sous le but si le tracé s'arrête avant]}."""
import json,math,os,sys
import numpy as np
D=sys.argv[1].rstrip('/')+'/';ICI=os.path.dirname(os.path.abspath(__file__));SITE=os.path.join(ICI,'..','site')+'/';RAC=os.path.join(ICI,'..','..')+'/'
Z,S,ZO=(np.load(D+f,mmap_mode='r') for f in('z.npy','s.npy','zones.npy'));H,W=Z.shape;n=4096*256;X0,Y0=2122*256,1430*256
px=lambda la,lo:((lo+180)/360*n-X0-.5,(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n-Y0-.5)
ll=lambda x,y:(math.degrees(math.atan(math.sinh(math.pi*(1-2*(y+.5+Y0)/n)))),(x+.5+X0)/n*360-180)
def alt(x,y): # bilinéaire
    i,j=int(x),int(y)
    if not(0<=i<W-1 and 0<=j<H-1):return None
    a,b=x-i,y-j;v=float((Z[j,i]*(1-a)+Z[j,i+1]*a)*(1-b)+(Z[j+1,i]*(1-a)+Z[j+1,i+1]*a)*b);return v if v>0 else None
km=lambda p,q:math.hypot(q[0]-p[0],(q[1]-p[1])*math.cos(math.radians(p[0])))*111.195
def pas(L,mini=.04,maxi=160): # points régulièrement espacés le long d'une ligne
    c=[0]
    for p,q in zip(L,L[1:]):c.append(c[-1]+km(p,q))
    if c[-1]<.1:return None
    k=min(maxi,max(8,round(c[-1]/mini)))+1;t=np.linspace(0,c[-1],k);return[(float(a),float(b)) for a,b in zip(np.interp(t,c,[p[0] for p in L]),np.interp(t,c,[p[1] for p in L]))]
def profil(L):
    P=pas(L)
    if not P:return None
    z,s,a=[],[],''
    for la,lo in P:
        x,y=px(la,lo);h=alt(x,y)
        if h is None:return None
        i,j=round(x),round(y);z.append(round(h));s.append(round(float(S[j,i])/2));a+=str(int(ZO[j,i]))
    q=[(round(la*1e5),round(lo*1e5)) for la,lo in P];c=[*q[0]]
    for u,v in zip(q,q[1:]):c+=[v[0]-u[0],v[1]-u[1]]
    return[c,z,s,a]
def chaine(M): # morceaux qui se touchent (moins de 60 m), en partant du plus long
    M=sorted(([(g[i],g[i+1]) for i in range(0,len(g),2)] for g in M),key=lambda l:-sum(km(p,q) for p,q in zip(l,l[1:])));L=M.pop(0);ok=True
    while ok:
        ok=False
        for m in M:
            for c in(m,m[::-1]):
                if km(L[-1],c[0])<.06:L=L+c;ok=True
                elif km(L[0],c[-1])<.06:L=c+L;ok=True
                if ok:break
            if ok:M.remove(m);break
    return L
def versbut(M,but): # chemin le plus court dans tous les morceaux, du point bas vers le point le plus haut : quand la chaîne simple prend une variante et manque le but
    import heapq
    V,E={},{};G=[[(g[i],g[i+1]) for i in range(0,len(g),2)] for g in M]
    def lie(a,b):
        d=km(a,b);E.setdefault(a,[]).append((d,b));E.setdefault(b,[]).append((d,a))
    for g in G:
        for a,b in zip(g,g[1:]):lie(a,b)
        for a in g:V[a]=alt(*px(*a)) or 0
    for g in G:
        for a in(g[0],g[-1]):
            for h in G:
                if h is g:continue
                b=min(h,key=lambda q:km(a,q))
                if 0<km(a,b)<.06:lie(a,b)
    b=max(V,key=lambda p:-abs(V[p]-but)) if but else max(V,key=V.get)
    D,Q,pr={b:0},[(0,b)],{}
    while Q:
        d,a=heapq.heappop(Q)
        if d>D[a]:continue
        for l,c in E.get(a,[]):
            if d+l<D.get(c,9e9):D[c]=d+l;pr[c]=a;heapq.heappush(Q,(d+l,c))
    a=min((g[i] for g in G for i in(0,-1) if g[i] in D),key=lambda p:V[p],default=None)
    if a is None:return None
    L=[a]
    while a!=b:a=pr[a];L.append(a)
    return L
def pente(x,y): # direction de plus grande pente, lissée sur 50 m environ : (vers le bas en x, en y, degrés)
    c=40075016.7*math.cos(math.radians(ll(x,y)[0]))/n;v=[alt(x+1.5,y),alt(x-1.5,y),alt(x,y+1.5),alt(x,y-1.5)]
    if None in v:return None
    gx,gy=(v[0]-v[1])/3/c,(v[2]-v[3])/3/c;g=math.hypot(gx,gy);return(-gx/g,-gy/g,math.degrees(math.atan(g)),c) if g>1e-4 else None
def coule(p,sens,zfin,lmax): # suit la pente vers le bas (1) ou vers le haut (-1), par pas de 20 m
    x,y=px(*p);L=[];d=None;plat=0;l=0
    while l<lmax:
        g=pente(x,y)
        if not g:break
        u,v=g[0]*sens,g[1]*sens
        if d:u,v=u*.6+d[0]*.4,v*.6+d[1]*.4;m=math.hypot(u,v) or 1;u,v=u/m,v/m
        x2,y2=x+u*20/g[3],y+v*20/g[3];a,b=alt(x,y),alt(x2,y2)
        if a is None or b is None or(b-a)*sens>1.5:break
        plat=plat+20 if g[2]<13 else 0
        if plat>=160 or(zfin is not None and(b-zfin)*sens<0):break
        x,y,d=x2,y2,(u,v);l+=20;L.append(ll(x,y))
    return L
O={};nb=[0,0,0];rep=court=0
def pose(k,i,v):
    if v:O.setdefault(i%128,{})[f'{k}{i}']=v;nb[k=='r']+=1
    else:nb[2]+=1
for r in json.load(open(RAC+'routes.json')):
    if not r[5]:continue
    v=profil(chaine(r[6]))
    if v and v[1][0]>v[1][-1]:v=profil(chaine(r[6])[::-1])
    if v and r[4] and r[4]-max(v[1])>100:
        w=versbut(r[6],r[4]);w=w and profil(w)
        if w and max(w[1])>max(v[1])+30:v=w;rep+=1
        if r[4]-max(v[1])>150:court+=1;v.append(r[4]-max(v[1])) # le tracé publié s'arrête avant le but : la fiche le dit
    pose('s',r[0],v)
LR=json.load(open(sys.argv[2])) if len(sys.argv)>2 else {} # lignes de prep_lignes.py
def il(e,n):
    y=(e-2.6e6)/1e6;x=(n-1.2e6)/1e6;lo=2.6779094+4.728982*y+.791484*y*x+.1306*y*x*x-.0436*y**3;la=16.9023892+3.238272*x-.270978*y*y-.002528*x*x-.0447*y*y*x-.014*x**3;return la*100/36,lo*100/36
KL=json.load(open(ICI+'/couloir.json'))
for x in json.load(open(SITE+'data.json')):
    if x['k']!='r' or not x.get('s'):continue
    k=KL.get(str(x['i']));z0=x.get('z0')
    if str(x['i']) in LR:P=LR[str(x['i'])]['P'];L=[il(*p[:2]) for p in P[::4]+P[-1:]]
    elif k:L=[tuple(b[4:6]) for b in k['b']]
    else:p=tuple(x['s']['p']);L=coule(p,-1,min(x['z'],x['s']['z']+250),600)[::-1]+[p]
    L=L+coule(L[-1],1,z0,2500);pose('r',x['i'],profil(L) if len(L)>1 else None)
os.makedirs(SITE+'profils',exist_ok=True);t=0
for k in range(128):
    s=json.dumps(O.get(k,{}),separators=(',',':'));open(f'{SITE}profils/{k}.json','w').write(s);t+=len(s)
print(rep,'tracés recollés,',court,'arrêtés avant le but');print(nb[0],'randonnées,',nb[1],'pentes raides,',nb[2],'sans profil,',t//1000,'ko')
