// Test de la version téléphone : node tel/test/tel.js [dossier du site, défaut _site]   (après avoir préparé _site comme dans pages.yml)
// Pixel 7 émulé, position GPS simulée. Tuiles swisstopo remplacées par un aplat : le test ne dépend que du site.
const {chromium,devices}=require('playwright'),fs=require('fs'),http=require('http'),path=require('path');
const SITE=path.resolve(process.argv[2]||'_site'),OUT=process.env.CAPTURES,MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const lib=f=>fs.readFileSync(path.join(__dirname,'..','build','leaflet',f));let ko=0,n=0;const ok=(c,t)=>{console.log((c?'ok  ':'KO  ')+t);if(!c)ko++};
const srv=http.createServer((q,r)=>{let f=path.join(SITE,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});r.end(b)})}).listen(0);
(async()=>{const U=`http://localhost:${srv.address().port}/tel/`,b=await chromium.launch(),c=await b.newContext({...devices['Pixel 7'],locale:'fr-CH',geolocation:{latitude:46.36,longitude:7.37,accuracy:12},permissions:['geolocation']}),tuiles=[];
const PIX=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP88OXPfwAJpQPi8nVnGAAAAABJRU5ErkJggg==','base64');
await c.route(/cdnjs/,r=>{const s=/css$/.test(r.request().url());r.fulfill({body:lib(s?'leaflet.css':'leaflet.js'),contentType:s?'text/css':'text/javascript'})});
await c.route(/fonts\.g/,r=>r.abort());await c.route(/wmts\.geo\.admin/,r=>{tuiles.push(r.request().url());r.fulfill({body:PIX,contentType:'image/png'})});
const p=await c.newPage(),err=[];p.on('pageerror',e=>err.push(e.message));p.on('response',r=>r.status()>=400&&err.push(r.status()+' '+r.url()));
const vue=async t=>{await p.waitForTimeout(500);const w=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth||[...document.querySelectorAll('.pb,#sb')].some(e=>e.offsetParent&&e.scrollWidth>e.clientWidth+1));ok(!w,t+' : pas de débordement');if(OUT)await p.screenshot({path:path.join(OUT,`tel${++n}.png`),scale:'css'})};
const aller=h=>p.evaluate(h=>{location.hash=h},h),poser=(la,lo,z)=>p.evaluate(([la,lo,z])=>{__m.setView([la,lo],z,{animate:false})},[la,lo,z]);
await p.goto(U);await p.waitForFunction(()=>window.Carte?.live&&Carte.som.length&&window.__m,null,{timeout:30000});await poser(46.318,7.2,13);await p.waitForTimeout(1500);await vue('carte');
ok(tuiles.length&&tuiles.every(u=>/pixelkarte-farbe\/default\/current\/3857\/\d+\/\d+\/\d+\.jpeg$/.test(u)),'fond swisstopo demandé ('+tuiles.length+' tuiles)');
await p.locator('.mk[title^="Sommet des Diablerets"]').tap();await vue('fiche de sommet');ok(/topos? à ski/.test(await p.innerText('#sb')),'topos du sommet');
await p.tap('#sx');await p.tap('#bgps');await p.waitForTimeout(900);ok(await p.evaluate(()=>Math.abs(__m.getCenter().lat-46.36)<.01),'position GPS');await vue('position');await p.tap('#bsos');await p.waitForTimeout(600);ok(/Ta position, à 12 m/.test(await p.innerText('#sb')),'SOS avec la position');await p.tap('#sx');
await aller('couches');await p.waitForTimeout(700);await vue('couches');ok(await p.evaluate(()=>[...document.querySelectorAll('.gris .st')].every(e=>e.textContent)),'couches grisées avec raison');ok(/calculés le/.test(await p.textContent('#maj')),'date des données');
for(const c of['ski','typ','ris','hau','pen']){await p.evaluate(c=>{Carte.set.col=c;Carte.redraw()},c);await p.waitForTimeout(300)}
await aller('ou');await p.waitForTimeout(500);await vue('où aller');const nb=()=>p.evaluate(()=>parseInt(document.querySelector('#res .mu').textContent)||0);ok(await nb()>0,'randonnées : '+await nb());
await p.click('[data-act=raide]');await p.waitForTimeout(300);ok(await nb()>0,'pentes raides : '+await nb());await p.locator('#res .it').first().tap();await p.waitForTimeout(500);await vue('fiche');ok(await p.locator('#hor li').count()>=3,'horaire');
await aller('cond');await vue('conditions');await aller('sortie');await vue('ma sortie');
const L=JSON.stringify(await(await p.request.get(U+'live/live.json')).json())+JSON.stringify(await(await p.request.get(U+'live/retours.json')).json());ok(!/"perso"|"m":1/.test(L),'aucun retour personnel publié');
ok(!err.length,'aucune erreur'+(err.length?' : '+err.slice(0,5).join(' | '):''));await b.close();srv.close();process.exit(ko?1:0)})();
