#!/usr/bin/env python3
"""Faut-il refaire le site ? Appelé par pages.yml avant chaque mise à jour programmée. usage : python3 tel/build/verifier.py adresse_du_site commit
Affiche go=oui si le bulletin du SLF a changé, si les données en ligne ont plus de 4 h (de 4 h à 22 h), ou si la version en ligne n'est pas celle du dépôt ; go=non sinon.
GitHub lance les tâches programmées avec des heures de retard : on lui en demande donc souvent, et la plupart s'arrêtent ici."""
import datetime as dt,json,sys,urllib.request
from zoneinfo import ZoneInfo
def lire(u):return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'ski-conditions','Cache-Control':'no-cache'}),timeout=60).read()
def decide(live,pub,version,commit,now):
    if version!=commit:return'oui','version du dépôt pas encore en ligne'
    if pub and pub!=live.get('pub'):return'oui','nouveau bulletin '+pub
    h=(now-dt.datetime.fromisoformat(live['at'].replace('Z','+00:00'))).total_seconds()/3600
    if h>4 and 4<=now.astimezone(ZoneInfo('Europe/Zurich')).hour<22:return'oui',f'données de {h:.1f} h'
    return'non',f'données de {h:.1f} h, même bulletin'
def main():
    site,commit=sys.argv[1].rstrip('/'),sys.argv[2]
    try:
        live=json.loads(lire(site+'/tel/live/live.json'));version=lire(site+'/version.txt').decode().strip()
        pub=json.loads(lire('https://aws.slf.ch/api/bulletin/caaml/fr/geojson'))['features'][0]['properties']['publicationTime']
        r=decide(live,pub,version,commit,dt.datetime.now(dt.timezone.utc))
    except Exception as e:r='oui',f'contrôle impossible ({e})'
    print('go='+r[0]);print(r[1],file=sys.stderr)
if __name__=='__main__':main()
