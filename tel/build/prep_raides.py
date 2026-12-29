#!/usr/bin/env python3
"""Descentes dès 4.1 qui manquaient à data.json : autres topos Camptocamp, et topos Skitour. Ne dépend ni de la neige ni du jour.
usage : python3 tel/build/prep_raides.py dossier/   (mêmes données que prep_topos.py ; peut être relancé, il remplace ses propres lignes)
La pente elle-même n'est pas placée sur le relief : ces lignes portent ap=1 et n'ont pas de « s ». live.js juge alors la neige 150 m sous le but, sur le premier versant du topo.
Skitour : numéro i = 10 000 000 + numéro du topo, et sk = numéro. Un topo Skitour semblable à un topo Camptocamp (même but, même cotation, versant commun) y est joint par sk.
Seulement dans le périmètre du bulletin du SLF."""
import json,os,re,sys,collections
ICI=os.path.dirname(os.path.abspath(__file__));src=open(os.path.join(ICI,'prep_topos.py')).read();SITE=os.path.join(ICI,'..','site')+'/'
L=[x for x in json.load(open(SITE+'data.json')) if not x.get('ap')]
for x in L:x.pop('sk',None)
N={'__file__':os.path.join(ICI,'prep_topos.py')};exec(src[src.index('import json'):src.index('cotee=')],N);SO,C2,C2C,MA,suivi,massif,ll,nomme,sansbut=(N[k] for k in'SO C2 C2C MA suivi massif ll nomme sansbut'.split()) # lecture des données, périmètre, massifs
RT=['4.1','4.2','4.3','5.1','5.2','5.3','5.4','5.5','5.6'];A={x['i']:x for x in L if x['k']=='r'};n=collections.Counter();new=[];G=collections.defaultdict(list)
def ligne(i,nom,t,p,z,z0,u,cot,e,g,o):
    if not suivi(p):n['hors bulletin']+=1;return None
    if not z:n['sans altitude']+=1;return None
    o=o or nomme(t)[:1] or None;x=dict(k='r',i=i,n=nom,t=t,p=[round(v,5) for v in p],z=z,z0=z0,u=u,r=RT.index(cot),e=e,g=g,o=o,ap=1);x={a:b for a,b in x.items() if b is not None};new.append(x);n['sans versant']+=not o;return x
vus=set()
for s in SO:
    ici=[]
    for t in s[5]:
        if t[0]!='c' or t[3] not in RT:continue
        vus.add(t[1]);r=C2C.get(t[1],{});x=A.get(t[1]) or ligne(t[1],s[0],t[2],s[2:4],s[1] or r.get('elevation_max'),r.get('elevation_min'),t[4] or None,t[3],t[6] or None,r.get('labande_global_rating'),t[5] or None)
        if x:ici.append(x);n['camptocamp ajoutés']+=t[1] not in A
    for t in s[5]:
        if t[0]!='s' or t[3] not in RT:continue
        m=next((x for x in ici if RT[x['r']]==t[3] and 'sk' not in x and (not x.get('o') or set(x['o'])&set(t[5]))),None)
        if m:m['sk']=t[1];n['Skitour joints']+=1
        elif ligne(10**7+t[1],s[0],t[2],s[2:4],s[1],None,t[4] or None,t[3],None,None,t[5] or None):new[-1]['sk']=t[1];n['Skitour ajoutés']+=1
for r in C2:
    i=r['document_id']
    if i in vus or i in A or r.get('ski_rating') not in RT or not(r.get('geometry') and r['geometry'].get('geom')):continue
    l=next((l for l in r['locales'] if l['lang']=='fr'),r['locales'][0]);p=ll(json.loads(r['geometry']['geom'])['coordinates'])
    if ligne(i,l.get('title_prefix') or l['title'],l['title'] if l.get('title_prefix') else '',p,r.get('elevation_max'),r.get('elevation_min'),r.get('height_diff_up'),r['ski_rating'],int(r['ski_exposition'][1]) if r.get('ski_exposition') else None,r.get('labande_global_rating'),r.get('orientations') or None):n['camptocamp ajoutés']+=1
for i,b,t,o,dp,cot,p,za in sansbut():
    if cot in RT and ligne(10**7+i,b,t,p,za+dp,za,dp,cot,None,None,o or None):new[-1].update(sk=i,dep=1);n['Skitour au départ']+=1
k=next(j for j,x in enumerate(L) if x['k']!='r');L=L[:k]+new+L[k:]
json.dump(L,open(SITE+'data.json','w'),ensure_ascii=False,separators=(',',':'))
for i in [i for i in MA['r'] if int(i) not in A]:del MA['r'][i]
for x in new:MA['r'][str(x['i'])]=massif(x['p'])
json.dump(MA,open(SITE+'massifs.json','w'),ensure_ascii=False,separators=(',',':'));print(n,len(new),collections.Counter(RT[x['r']] for x in new))
