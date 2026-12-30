#!/usr/bin/env python3
"""Détail des topos Skitour de Suisse : exposition, sommets, variantes et trace. Lancé à la main par .github/workflows/skitour.yml (la clé est un secret GitHub).
usage : SKITOUR_KEY=… python3 tel/build/skitour_topos.py [combien]   (environ une seconde par topo)
Lit tel/build/skitour_ids.json (topos dans le périmètre du bulletin du SLF), écrit tel/build/skitour.json : les nouveaux d'abord, puis les plus anciens. Limites de Skitour : 60 appels par minute, 1000 par jour, dont une partie pour les mises à jour du site.
Topoguide sous licence CC BY-SA 4.0 : numéro et auteur gardés pour citer la page. Le texte n'est gardé que pour retrouver le bon couloir."""
import json,os,re,sys,time,html,datetime,urllib.request
ICI=os.path.dirname(os.path.abspath(__file__))+'/';N=int(sys.argv[1]) if len(sys.argv)>1 else 400;K=os.environ['SKITOUR_KEY'].strip()
F=ICI+'skitour.json';O=json.load(open(F)) if os.path.exists(F) else {};I=json.load(open(ICI+'skitour_ids.json'));J=datetime.date.today().isoformat();t0=0.;ko=forme=0
def lire(u):
    global t0
    time.sleep(max(0,t0+1.1-time.time()));t0=time.time()
    with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'mounty',**({'cle':K} if u.startswith('https://skitour.fr/api/') else {})}),timeout=60) as f:return f.read()
dic=lambda v:v if isinstance(v,dict) else {}
lis=lambda v:[x for x in (v if isinstance(v,list) else list(v.values()) if isinstance(v,dict) else []) if isinstance(x,dict)] # l'API change parfois de forme : liste, objet ou texte vide
tx=lambda v:re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',str(v or '')))).strip()
def points(b): # trace GPX : [lat, lon, …], un point sur n
    P=[]
    for m in re.finditer(r'<(?:trkpt|rtept)\b([^>]*)>',b):
        a,o=(re.search(k+r'\s*=\s*["\']([-\d.]+)',m[1]) for k in('lat','lon'))
        if a and o:P.append((round(float(a[1]),5),round(float(o[1]),5)))
    n=max(1,len(P)//600);return[v for p in P[::n] for v in p] if len(P)>5 else None
for i in sorted(I,key=lambda i:(O.get(str(i),{}).get('vu',''),i))[:N]:
    try:
        d=json.loads(lire(f'https://skitour.fr/api/topo/{i}'))
        if isinstance(d,list):d=dic(d[0] if d else None)
        if not forme:forme=1;print({k:type(v).__name__+' '+(json.dumps(v,ensure_ascii=False)[:160]) for k,v in d.items()})
        if d.get('ERROR'):raise RuntimeError(d['ERROR'])
        x=dict(vu=J,nom=tx(d.get('nom')),ori=d.get('orientation'),up=d.get('denivele'),ski=d.get('dif_ski'),expo=d.get('expo'),aut=dic(d.get('auteur')).get('pseudo') or d.get('auteur'),dep=[dic(d.get('depart')).get(k) for k in('nom','altitude','latlon')],som=[[s.get('id'),s.get('nom'),s.get('altitude'),s.get('latlon')] for s in lis(d.get('sommets'))],txt=tx(d.get('itineraire')),var=[dict(id=v.get('id'),nom=tx(v.get('nom')),ski=v.get('ski'),ori=v.get('orientation'),up=v.get('denivele'),expo=v.get('expo'),txt=tx(v.get('description'))) for v in lis(d.get('variantes'))])
        g=d.get('gpx')
        if g:
            try:x['gpx']=points(lire(g if g.startswith('http') else 'https://skitour.fr/'+g.lstrip('/')).decode('utf-8','replace'))
            except Exception as e:print(i,'trace :',str(e).replace(K,'***'),file=sys.stderr)
        O[str(i)]={k:v for k,v in x.items() if v not in(None,'',[])};ko=0
    except Exception as e:
        ko+=1;print(i,str(e).replace(K,'***'),file=sys.stderr)
        if ko>5:break # limite atteinte ou panne : on garde ce qui est lu
json.dump(O,open(F,'w'),ensure_ascii=False,separators=(',',':'))
print(len(O),'topos sur',len(I),';',sum(len(x.get('var',[])) for x in O.values()),'variantes ;',sum(bool(x.get('gpx')) for x in O.values()),'traces')
