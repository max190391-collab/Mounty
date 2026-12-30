#!/usr/bin/env python3
"""Randonnées : versants skiés et cotation à ski, pour les filtres et la fiche. Ne dépend ni de la neige ni du jour.
usage, après prep_avalancheux.py, prep_profils.py et sommets.json : python3 tel/build/prep_ski.py travail/   (numpy ; quelques secondes)
Versants : orientation du relief (moyenne sur environ 80 m) le long du tracé, là où la pente atteint 15°, les pentes raides et le haut du tracé comptant plus. Gardés : ceux qui font au moins un cinquième du total, trois au plus, le principal d'abord,
et celui que le Club alpin nomme dans son titre. Contrôle sur les 244 courses dont le titre nomme un versant : le même dans environ 85 % des cas, à un secteur près dans 98 %.
Cotation à ski (échelle Toponeige, 1.1 à 5.6) : le portail du Club alpin ne la donne pas. Elle vient des topos Camptocamp et Skitour du même but et du même versant (ou du même départ, si le topo ne dit pas son versant),
s'ils s'accordent entre eux et avec la difficulté du Club alpin. Sinon rien : mieux vaut pas de cotation qu'une cotation fausse.
Écrit tel/site/ski.json : {numéro : [versants en texte, cotation basse, cotation haute (la plus sévère : c'est elle que la page affiche), [[src, id, cotation, topo parent d'une variante], …]]}, les trois derniers seulement si la cotation est connue."""
import json,math,os,sys,glob,collections,re,unicodedata
import numpy as np
D=sys.argv[1].rstrip('/')+'/';ICI=os.path.dirname(os.path.abspath(__file__));SITE=os.path.join(ICI,'..','site')+'/';RAC=os.path.join(ICI,'..','..')+'/'
Z=np.load(D+'z.npy',mmap_mode='r');H,W=Z.shape;n=4096*256;X0,Y0=2122*256,1430*256;KD=['N','NE','E','SE','S','SW','W','NW']
px=lambda la,lo:((lo+180)/360*n-X0-.5,(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n-Y0-.5)
def pente(la,lo): # plan ajusté sur 5 x 5 points, environ 26 m entre deux
    x,y=(round(v) for v in px(la,lo))
    if not(2<=x<W-2 and 2<=y<H-2):return None
    a=np.asarray(Z[y-2:y+3,x-2:x+3],float)
    if np.isnan(a).any():return None
    m=40075017*math.cos(math.radians(la))/n;k=np.arange(-2,3);gx=(a*k).sum()/50/m;gy=-(a*k[:,None]).sum()/50/m # vers l'est, vers le nord
    return math.degrees(math.atan(math.hypot(gx,gy))),math.degrees(math.atan2(-gx,-gy))%360
def versants(p):
    c=p[0];la,lo=c[0],c[1];P=[(la,lo)]
    for i in range(2,len(c),2):la+=c[i];lo+=c[i+1];P.append((la,lo))
    z0,z1=min(p[1]),max(p[1]);V=[(*v,.1+.9*(z-z0)/max(1,z1-z0)) for v,z in((pente(a/1e5,b/1e5),z) for (a,b),z in zip(P,p[1])) if v]
    for mini in(15,8,0):
        L=[v for v in V if v[0]>=mini]
        if len(L)>=min(8,len(P)/5):break
    if not L:return[]
    w=np.zeros(8)
    for s,a,h in L: # partage entre les deux secteurs voisins
        q=a/45;i=int(q);f=q-i;t=min(3,s/15)**1.5*h;w[i%8]+=t*(1-f);w[(i+1)%8]+=t*f
    w/=w.sum();O=[i for i in np.argsort(-w)[:3] if w[i]>=.2] or [int(w.argmax())];return[KD[i] for i in O]
R=[r for r in json.load(open(RAC+'routes.json')) if r[5]];PR={}
for f in glob.glob(SITE+'profils/*.json'):PR.update(json.load(open(f)))
NOM=[(r'\b(Nord|N)[- ]?(flanke|hang|seite|rinne)|(versant|face|flanc|couloir|versante|canale) (N|nord)\b','N'),(r'\b(Süd|S)-?(flanke|hang|seite|rinne)|(versant|face|flanc|couloir|versante) (S|sud)\b','S'),(r'\b(Ost|E)-?(flanke|hang|seite|rinne)|(versant|face|flanc|versante) (E|est)\b','E'),(r'\b(West|W)-?(flanke|hang|seite|rinne)|(versant|face|flanc|versante) (W|O|ouest|ovest)\b','W'),(r'\b(Nordwest|NW)-?(flanke|hang|seite|rinne)|(versant|face|flanc) (NW|NO)\b','NW'),(r'\b(Nordost|NE)-?(flanke|hang|seite|rinne)|(versant|face|flanc) NE\b','NE'),(r'\b(Südwest|SW)-?(flanke|hang|seite|rinne)|(versant|face|flanc) (SW|SO)\b','SW'),(r'\b(Südost|SE)-?(flanke|hang|seite|rinne)|(versant|face|flanc) SE\b','SE')]
nomme=lambda t:[d for p,d in NOM if re.search(p,t,re.I)]
O={r[0]:versants(PR[f's{r[0]}']) for r in R if f's{r[0]}' in PR}
for r in R:
    k=nomme(r[1]);o=O.get(r[0],[])
    if len(k)==1 and k[0] not in o:O[r[0]]=o+k
RT=[f'{a}.{b}' for a in range(1,6) for b in range(1,(3 if a<5 else 6)+1)];ix={t:i for i,t in enumerate(RT)}
CAS={'F':(1.1,2.3),'PD':(1.3,3.1),'AD':(2.1,3.3),'D':(3.1,4.3),'TD':(4.1,5.6)} # cotations plausibles pour chaque difficulté du Club alpin
B={t[1]:s for s in json.load(open(SITE+'sommets.json')) for t in s[5] if t[0]=='a'};out={};c=collections.Counter();ex=[]
pres=lambda a,b:min((KD.index(a)-KD.index(b))%8,(KD.index(b)-KD.index(a))%8)<=1
GEN=set('cabane cabanna hutte huette capanna chamanna camona refuge rifugio abfahrt aufstieg descente discesa salita versant versante couloir canale canalone flanke seite route depuis durch nach ueber voie normale hiver traversee traversata sattel gletscher glacier ghiacciaio gipfel passo station strasse passstrasse uberschreitung arete cresta talstation bergstation'.split())
mots=lambda t,but:{w for w in re.findall(r'[a-z]{5,}',''.join(c for c in unicodedata.normalize('NFD',t.lower()) if not unicodedata.combining(c)))}-GEN-but
for r in R:
    o=O.get(r[0]) or [];s=B.get(r[0]);e=[''.join(k+' ' for k in o).strip()];out[r[0]]=e;c['versants']+=bool(o)
    if not s or not o:c['sans but']+=1;continue
    T=[t for t in s[5] if t[0]!='a' and t[3] in ix]
    if not T:c['aucun topo coté']+=1;continue
    but=mots(s[0]+' '+r[3],set());M=mots(r[1],but)
    T=[t for t in T if (t[5] and all(any(pres(k,j) for j in o) for k in t[5]) and any(k in o for k in t[5])) or (not t[5] and M&mots(t[2],but))]
    if not T:c['aucun topo du versant']+=1;continue
    g=CAS.get(r[2].strip('+-'),(1.1,5.6));G=[t for t in T if g[0]<=float(t[3])<=g[1]]
    if not G:c['incompatible']+=1;continue
    a,b=min(ix[t[3]] for t in G),max(ix[t[3]] for t in G)
    if b-a>2:c['topos en désaccord']+=1;continue
    c['cotées']+=1;c[f'écart {b-a}']+=1;out[r[0]]=e+[RT[a],RT[b],[j for t in sorted(G,key=lambda t:-ix[t[3]]) for j in ([k[:3]+k[4:5] for k in t[7]] if len(t)>7 and t[7] else [[t[0],t[1],t[3]]+t[8:9]])]];ex.append((r[1],r[2],r[3],o,[(t[2],t[3],t[5]) for t in G]))
print(c,collections.Counter(len(v) for v in O.values()),collections.Counter(k for v in O.values() for k in v))
s=json.dumps(out,ensure_ascii=False,separators=(',',':'));open(SITE+'ski.json','w').write(s);print(len(s)//1000,'ko')
if '-v' in sys.argv:
    import random;random.seed(2)
    for e in random.sample(ex,25):print(e)
