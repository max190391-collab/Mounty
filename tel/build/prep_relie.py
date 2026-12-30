#!/usr/bin/env python3
"""Un seul topo par itinéraire : réunit dans chaque but les topos Camptocamp, Skitour et les variantes Skitour qui décrivent la même descente. Ne dépend ni de la neige ni du jour.
usage : python3 tel/build/prep_relie.py dossier/   (c2c_detail.json : détail des topos Camptocamp ; skt.json : liste de Skitour ; skitour.json est dans tel/build)
Lit tel/build/topos_bruts.json (buts et topos de chaque site, non réunis). Écrit tel/site/sommets.json : [but, altitude, lat, lon, 1 si col, [[source, numéro, intitulé, cotation, montée, versants, exposition, [jumeaux], topo parent], …]]
source : c Camptocamp, s Skitour, v variante Skitour (parent = topo qui la décrit), a Club alpin. jumeau = [source, numéro, cotation, intitulé, parent].
Même itinéraire : même but, versants compatibles, montée et départ proches, cotations à deux crans près, et aucun mot qui les sépare (gauche ou droite, antécime, point coté…). La cotation gardée est la plus sévère, l'exposition aussi."""
import json,math,os,re,sys,collections,unicodedata
D=sys.argv[1].rstrip('/')+'/';ICI=os.path.dirname(os.path.abspath(__file__))+'/';SITE=ICI+'../site/';J=lambda f:json.load(open(f))
S=J(ICI+'topos_bruts.json');C=J(D+'c2c_detail.json');SK=J(ICI+'skitour.json');LI={int(t[0]):t for t in J(D+'skt.json')}
RT=[f'{a}.{b}' for a in range(1,6) for b in range(1,(3 if a<5 else 6)+1)];ix={t:i for i,t in enumerate(RT)};KD=['N','NE','E','SE','S','SW','W','NW'];n=collections.Counter()
km=lambda a,b:math.hypot((a[0]-b[0])*111.2,(a[1]-b[1])*76.8);ec=lambda a,b:min((KD.index(a)-KD.index(b))%8,(KD.index(b)-KD.index(a))%8)
sans=lambda t:''.join(c for c in unicodedata.normalize('NFD',(t or '').lower()) if not unicodedata.combining(c))
def oris(o):o=re.findall(r'[NSEOW]+',(o or '').replace('O','W')) if isinstance(o,str) else list(o or []);return[k for k in o if k in KD]
def nombre(v):
    try:return int(float(re.sub(r'[^\d.]','',str(v)) or 0)) or None
    except ValueError:return None
def latlon(v):
    if isinstance(v,str):v=re.findall(r'-?\d+\.\d+',v)
    if isinstance(v,dict):v=[v.get('lat'),v.get('lon') or v.get('lng')]
    try:a,b=float(v[0]),float(v[1]);return(a,b) if 44<a<49 and 5<b<12 else None
    except(TypeError,ValueError,IndexError):return None
# mots qui séparent deux descentes voisines
MOTS=dict(gauche=r'gauche|links|left|sinistr|rive g',droite=r'droite|rechts|right|destr|rive d',central=r'central|milieu|mittler',antecime=r'antecime|epaule|avant-sommet|vorgipfel|schulter|epaulement',traversee=r'travers|uberschreit|boucle|circuit|tour (de|du|des)\b',arete=r'\barete|\bgrat\b|cresta',direct=r'\bdirect',petit=r'\bpetit|\bklein',glacier=r'glacier|gletscher|ghiacciaio',col=r'\b(col|brèche|breche|sattel|lucke|furka|passo) (?!de la cabane)')
CO=re.compile(r'couloir|goulet|goulotte|canal|rinne|corridor|chenau');FA=re.compile(r'\bface|flanke|parete|parois')
def signe(t):t=sans(t);return{k for k,p in MOTS.items() if re.search(p,t)}|{'pt'+x for x in re.findall(r'\b[1-4]\d{3}\b',t)}
def nomme(t): # versant que l'intitulé nomme
    m=re.search(r'(?:couloirs?|faces?|versants?|versante|combe|combes|flanc|parete)\s+(?:du\s+|de\s+)?([a-z-]+)',sans(t));k=m and re.sub(r'nord','n',re.sub('sud','s',re.sub(r'ouest|ovest','w',re.sub('est$','e',m[1])))).replace('-','').replace('o','w').upper()
    if not k or not re.fullmatch('[NSEW]{1,3}',k):return[]
    return[k] if k in KD else {'NNE':['N','NE'],'ENE':['NE','E'],'ESE':['E','SE'],'SSE':['SE','S'],'SSW':['S','SW'],'WSW':['SW','W'],'WNW':['W','NW'],'NNW':['NW','N']}.get(k,[])
VIDE=set('couloir couloirs face versant arete depuis combe topo par les des une dans avec sud nord est ouest sommet cote pour vers voie normale descente montee rampe pente pentes grand grande petit gauche droite central directe direct variante traversee saint sankt flanke rinne abfahrt aufstieg uber durch'.split())
nom=lambda t,but:{w for w in re.findall(r'[a-z]{4,}',sans(t))}-VIDE-but
def pareil(a,b,but): # accord de deux topos : None si ce n'est pas la même descente, sinon une note
    v=0.
    if a['o'] and b['o']:
        e=min(ec(p,q) for p in a['o'] for q in b['o'])
        if e>1:return None
        v+=1.2 if e==0 else .2
    if a['h'] and b['h'] and min(ec(p,q) for p in a['h'] for q in b['h'])>1:return None
    if a['u'] and b['u']:
        d=abs(a['u']-b['u'])
        if d>max(250,.22*max(a['u'],b['u'])):return None
        v+=1-d/250
    if a['c'] in ix and b['c'] in ix:
        g=abs(ix[a['c']]-ix[b['c']])
        if g>3 or g==3 and min(ix[a['c']],ix[b['c']])>=9:return None
        v+=[1.2,.7,.1,-.4][g]-(.5 if g>1 and a['o'] and b['o'] and e else 0)
    if a['d'] and b['d']:
        d=min(km(p,q) for p in a['d'] for q in b['d'])
        if d>4:return None
        v+=1 if d<1 else .5 if d<2 else -.6
    x=a['m']^b['m']
    for w in x:
        if w.startswith('pt'):
            if any(k.startswith('pt') for k in a['m']) and any(k.startswith('pt') for k in b['m']):return None
            v-=.5
        else:v-={'gauche':1.6,'droite':1.6,'central':1.,'antecime':1.6,'traversee':1.3,'arete':.9,'direct':.6}.get(w,.4)
    v+=.8*len([w for w in a['m']&b['m'] if w!='glacier']);v+=1.1*min(2,len(a['n']&b['n']))-.6*(bool(a['n']) and bool(b['n']) and not a['n']&b['n'])
    v+=.6*(a['vn'] and b['vn'])
    if (a['k'],b['k']) in((1,2),(2,1)):v-=.7
    elif a['k'] and a['k']==b['k']:v+=.5
    if not(a['o'] and b['o']):v-=.7
    return v
def desc(t,but,d,titre):return dict(t=t,o=oris(t[5]),u=t[4] or None,c=t[3],d=d,m=signe(titre),n=nom(titre,but),h=nomme(titre),vn=bool(re.search(r'voie normale|^normale|normalroute|via normale|normalweg',sans(titre))),k=1 if CO.search(sans(titre)) else 2 if FA.search(sans(titre)) else 0)
depC=lambda i:[tuple(w[4:6]) for w in (C.get(str(i)) or {}).get('w',[]) if w[1]=='access']
def depS(i):
    x=SK.get(str(i),{});p=latlon((x.get('dep') or [0,0,0])[2]) if x.get('dep') else None
    if not p and i in LI:p=(float(LI[i][5]),float(LI[i][6]))
    return[p] if p else []
# topos Skitour dont le but n'avait pas été retrouvé : le site donne maintenant le point du sommet
deja={t[1] for s in S for t in s[5] if t[0]=='s'};V=collections.defaultdict(list)
for g,s in enumerate(S):V[round(s[2]*50),round(s[3]*35)].append(g)
def but_de(p,z,nm):
    c=[(km(p,S[g][2:4]),g) for a in(-1,0,1) for b in(-1,0,1) for g in V[round(p[0]*50)+a,round(p[1]*35)+b]];c=[(d+(0 if set(re.findall(r'[a-z]{4,}',sans(nm)))&set(re.findall(r'[a-z]{4,}',sans(S[g][0]))) else .15),g) for d,g in c if d<.4];return min(c)[1] if c and min(c)[0]<.4 else None
for i,x in SK.items():
    if int(i) in deja or not x.get('som'):continue
    s=x['som'][-1] if len(x['som'])==1 else max(x['som'],key=lambda s:nombre(s[2]) or 0);p=latlon(s[3]);g=p and but_de(p,nombre(s[2]),s[1] or '')
    if g is None:n['Skitour sans but']+=1;continue
    b=re.split(r'\s*[,:;(]\s*|\s+-\s+',x['nom'])[0];S[g][5].append(['s',int(i),x['nom'][len(b):].lstrip(' ,:;-(').strip() or x['nom'],x.get('ski') or '',nombre(x.get('up')) or 0,oris(x.get('ori')),nombre(x.get('expo')) or 0]);n['Skitour rattachés à leur but']+=1
nv=0;TV={} # numéro d'une variante : celui du topo x 10 + son rang
for s in S: # variantes Skitour : des itinéraires à part entière
    for t in [t for t in s[5] if t[0]=='s']:
        x=SK.get(str(t[1]),{})
        if x.get('ski') in ix:t[3]=x['ski']
        if x.get('expo'):t[6]=nombre(x['expo']) or t[6]
        if x.get('ori') and not t[5]:t[5]=oris(x['ori'])
        for v in x.get('var',[]):
            cot=v.get('ski') if v.get('ski') in ix else ''
            if not v.get('id') or not v.get('nom'):continue
            s[5].append(['v',t[1]*10+int(v['id']),v['nom'],cot,nombre(v.get('up')) or 0,oris(v.get('ori')) or nomme(v['nom']) or t[5],nombre(v.get('expo')) or 0,[],t[1]]);TV[t[1]*10+int(v['id'])]=v.get('txt') or '';nv+=1
ex=[]
for s in S:
    but={w for w in re.findall(r'[a-z]{4,}',sans(s[0]))};T=s[5];A=[desc(t,but,depC(t[1]),t[2]) for t in T if t[0]=='c'];B=[]
    for t in T:
        if t[0]=='s':B.append(desc(t,but,depS(t[1]),t[2]))
        elif t[0]=='v':b=desc(t,but,depS(t[8]),t[2]);b['m']|=signe(TV[t[1]][:110])&{'gauche','droite','central'};B.append(b)
    if not B:continue
    P=[]
    for i,a in enumerate(A):
        for j,b in enumerate(B):
            v=pareil(a,b,but)
            if v is not None and v>=2.25:P.append((v,i,j))
    pa,pb,mort=set(),set(),set()
    for v,i,j in sorted(P,reverse=True):
        if i in pa or j in pb:continue
        a,b=A[i]['t'],B[j]['t'];pa.add(i);pb.add(j);mort.add((b[0],b[1]));av=a[3]
        while len(a)<8:a.append([])
        a[7].append([b[0],b[1],b[3],b[2]]+([b[8]] if b[0]=='v' else []));a[7].insert(0,[a[0],a[1],av,a[2]]) if len(a[7])==1 else 0
        if b[3] in ix and (a[3] not in ix or ix[b[3]]>ix[a[3]]):a[3]=b[3];n['cotation relevée']+=1
        a[6]=max(a[6] or 0,b[6] or 0);a[5]=a[5] or b[5];a[4]=a[4] or b[4];n['réunis '+b[0]]+=1;ex.append((round(v,1),s[0],a[2],av,a[4],A[i]['o'],'|',b[2],b[3],b[4],B[j]['o']))
    s[5]=[t for t in T if (t[0],t[1]) not in mort]
    if '-v' in sys.argv:
        for j,b in enumerate(B):
            if j not in pb and A:n['seuls '+b['t'][0]]+=1
json.dump(S,open(SITE+'sommets.json','w'),ensure_ascii=False,separators=(',',':'));print(n,nv,'variantes',collections.Counter(t[0] for s in S for t in s[5]))
if '-v' in sys.argv:
    for g in('Grand Golliat','Mont Fourchon','Pointe de Combette','Pointe Ronde'):print(g,json.dumps([s[5] for s in S if s[0]==g],ensure_ascii=False)[:1800])
    ex.sort(key=lambda e:e[0]);print(*ex[:25],sep='\n');print('…');print(*ex[len(ex)//2:len(ex)//2+10],sep='\n')
