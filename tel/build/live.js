// Calcule, avec le moteur de Mounty (skicondis.html), les conditions du jour dans chaque descente et une carte de skiabilité.
// usage : node live.js dossier_travail data.json sortie/   (appelé par live.py)
const {chromium}=require(require.resolve('playwright-core',{paths:[process.cwd(),__dirname]})),fs=require('fs'),path=require('path'),http=require('http');
const [W,DATA,OUT]=process.argv.slice(2),{execFileSync}=require('child_process');
const lib=f=>fs.readFileSync(path.join(__dirname,'leaflet',f));
// météo : les réponses d'Open-Meteo reçues par summarize.js (openmeteo.json, moins de 3 h), pour que la carte et les notes des courses partent des mêmes prévisions ; à défaut, la même demande refaite.
// Les prévisions locales de MétéoSuisse ne servent qu'en secours : la somme de leurs heures sous-estime la neige d'une journée (31/12/2026 : 4,5 mm contre 8,7 pour leur propre total du jour).
const OMF=path.join(__dirname,'..','..','openmeteo.json'),OM=(()=>{try{return Date.now()-fs.statSync(OMF).mtimeMs<108e5?JSON.parse(fs.readFileSync(OMF)):{}}catch(e){return{}}})();let source='ICON-CH1 et CH2';
const prevu=async u=>{if(OM[u])return OM[u];const d=await get(u,0);try{if(d&&!JSON.parse(d).error)return d}catch(e){}source='prévisions locales, en secours';return meteo(u)};
// secours : prévisions locales MétéoSuisse préparées par meteo.py, servies au moteur sous la forme qu'il attend
const meteo=require('./secours.js')(W);
// Bilan d'énergie du moteur : pour la carte (window.__carte), résultats gardés par pas de 50 m, 4° de pente et 15° d'orientation.
// Les descentes, elles, sont calculées sans arrondi. Sans la fonction surfEnergy dans la page, rien ne change.
// localDay (mise en forme de date, lente) est appelée à chaque pixel par sunTable : gardée en mémoire.
const rapide=h=>h.replace('function localDay(d) {','const jours=new Map;function localDay(d){let v=jours.get(+d);if(!v)jours.set(+d,v=localDay0(d));return v}\nfunction localDay0(d) {').replace('function surfEnergy(',`const sfMemo=new WeakMap;
function surfEnergy(hrs,z,slope,aspDeg,alb,start,shade=0){
 if(!window.__carte||!hrs)return surfEnergy0(hrs,z,slope,aspDeg,alb,start,shade);
 let m=sfMemo.get(hrs);if(!m)sfMemo.set(hrs,m=new Map);const k0=(Math.round(alb*100)*2+(start?1:0))*512+shade;let t=m.get(k0);if(!t)m.set(k0,t=new Map);
 const zi=Math.round(z/50),si=Math.min(22,Math.round(slope/4)),ai=si?Math.round(aspDeg/15)%24:0,k=(zi*23+si)*24+ai;
 let v=t.get(k);if(!v)t.set(k,v=surfEnergy0(hrs,zi*50,si*4,ai*15,alb,start,shade));return v;
}
function surfEnergy0(`)
 // ombre des parois : horizon à 4 m mesuré par couloir.py, ajouté à l'ombre lointaine du moteur (un bit par heure)
 .replace('sh = shadeMask(lat, lon);','sh = shadeMask(lat, lon) | (window.__parois ? window.__parois(sunTable()) : 0);');
const TY=['none','powder','cold_old','spring','spring_am','wind_slab','wind_affected','wind_crust','sun_crust','wet','rain_crust','old','thin','powder_wind'];
const srv=http.createServer((q,r)=>{const f=path.join(W,path.basename(q.url.split('?')[0]));fs.existsSync(f)?r.end(/skicondis\.html$/.test(f)?rapide(fs.readFileSync(f,'utf8')):fs.readFileSync(f)):(r.statusCode=404,r.end())}).listen(0);
// les données sont téléchargées par curl (le navigateur n'a pas toujours le certificat du proxy)
// essais : 0 pour Open-Meteo, car curl attendrait la fin du quota (parfois des heures) avant de recommencer
const get=(u,essais=6)=>new Promise(k=>require('child_process').execFile('curl',['-s','--fail',...(essais?['--retry',String(essais),'--retry-all-errors','--retry-delay','1']:[]),'--retry-max-time','120','--max-time','60',u],{encoding:'buffer',maxBuffer:1e9},(e,o)=>k(e?null:o)));
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME||['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium'].find(f=>fs.existsSync(f))}),p=await b.newPage();p.on('pageerror',e=>console.error('page',e.message));
await p.route('**/*',async r=>{const u=r.request().url();if(u.startsWith('http://localhost'))return r.continue();if(/cdnjs.*leaflet\.min\.(js|css)/.test(u))return r.fulfill({body:lib(/css/.test(u)?'leaflet.css':'leaflet.js'),contentType:/css/.test(u)?'text/css':'text/javascript'});

 if(/open-meteo/.test(u))return r.fulfill({body:await prevu(u),headers:{'access-control-allow-origin':'*'},contentType:'application/json'});
 if(/aws\.slf\.ch|terrarium/.test(u)){const d=await get(u);return d?r.fulfill({body:d,headers:{'access-control-allow-origin':'*'},contentType:/png/.test(u)?'image/png':'application/json'}):r.abort()}return r.abort()});
await p.goto(`http://localhost:${srv.address().port}/skicondis.html`);await p.waitForFunction(()=>window.__sk&&__sk.S.wx.length&&__sk.S.features.length&&__sk.S.wind.length,null,{timeout:90000});
const KL=(()=>{try{return JSON.parse(fs.readFileSync(path.join(__dirname,'couloir.json')))}catch(e){return{}}})(),GE=Object.fromEntries(JSON.parse(fs.readFileSync(DATA)).filter(x=>x.kl).map(x=>[x.i,x.kl.g]));
const R=JSON.parse(fs.readFileSync(DATA)).filter(x=>x.k==='r'&&(x.s||x.ap&&x.o)).map(x=>x.s?[x.i,x.s.p[0],x.s.p[1],x.s.z,x.s.a,x.r]:[x.i,x.p[0],x.p[1],x.z-150,{N:0,NE:45,E:90,SE:135,S:180,SW:225,W:270,NW:315}[x.o[0]],x.r]); // ap : pente non placée, 150 m sous le but, premier versant du topo (prep_raides.py)
const out=await p.evaluate(async([R,KL,GE,TY])=>{const{S,evaluate,findRegion,setDay,setPeriod,shadeAt}=__sk;for(const[,la,lo]of shadeAt?R:[])await shadeAt(la,lo).catch(()=>{});const o={days:[],r:{}};await setPeriod('am');
 const parois=h=>T=>{let m=0;T.forEach((t,i)=>{const a=((t.az*180/Math.PI+360)%360)/10,j=Math.floor(a)%36,u=(h.charCodeAt(j)-48)*1.5,v=(h.charCodeAt((j+1)%36)-48)*1.5;if(Math.asin(t.se)*180/Math.PI<u+(v-u)*(a%1))m|=1<<i});return m};
 // vent dans la forme réelle du terrain : [type corrigé, 0 rien / 1 neige déposée / 2 neige arrachée / 3 vent canalisé dans le couloir]
 // après 15 cm de neige, un vent moyen de moins de 50 km/h ne change pas toute la surface (33 retours du 20 au 24/12, accord de Max le 26/12)
 const vent=(e,z,asp,ab,g)=>{const r=vent0(e,z,asp,ab,g);return e.fresh>=15&&(e.wind?.top??e.wind?.max??0)<50&&['wind_slab','wind_crust','wind_affected'].includes(r[0])?['powder_wind',r[1],r[0]]:r};
 const vent0=(e,z,asp,ab,g)=>{const v=e.wind,t=e.type;if(!v?.transport||v.from==null||z<1800||!['powder','powder_wind','cold_old','old','wind_slab','wind_crust','wind_affected'].includes(t))return[t,0];
  const a=(ab.charCodeAt(Math.round(v.from/45)%8)-97)*5,axe=Math.abs(((v.from-asp+540)%360)-180)<=40,c=g===2&&axe?3:a>=20?1:a<=5?2:0;if(t==='powder'&&z<2400)return[t,0,c===1?'wind_slab':c?'wind_crust':null]; // peu ventée d'après le moteur : l'effet du vent reste dans la fourchette
  return[c===1?'wind_slab':c?'wind_crust':t[0]==='w'?'wind_affected':t,c]};
 // crête frontière : le contour du bulletin, un peu grossier, peut laisser dehors le haut d'une descente qui part côté suisse ; on cherche alors jusqu'à 450 m plus bas, dans le sens de la pente seulement
 const lisiere=(la,lo,a)=>{for(const m of[150,300,450]){const f=findRegion(lo+m*Math.sin(a*Math.PI/180)/111320/Math.cos(la*Math.PI/180),la+m*Math.cos(a*Math.PI/180)/111200,S.features);if(f)return f}return null};
 for(let off=0;off<=(S.maxOff??1);off++){await setDay(off);o.days.push(S.day.toLocaleDateString('sv-SE',{timeZone:'Europe/Zurich'}));
  for(const[i,la,lo,z,a,r]of R){const f=findRegion(lo,la,S.features)||lisiere(la,lo,a);if(!f){continue}const e=evaluate(la,lo,z,42,a,f),w=e.w,b=Math.max(0,Math.min(39,Math.round((z-600)/100)));
   const k=KL[i],b3=k?.b.map(([kz,ka,,ab,kla,klo],n)=>{window.__parois=parois(k.h[n]);const c=kz>=2000?150:120,q=[[0,0],[c,0],[-c,0],[0,25],[0,-25]].map(([dz,da])=>vent(evaluate(kla,klo,kz+dz,42,(ka+da+360)%360,f),kz+dz,ka+da,ab,GE[i])),nb={};window.__parois=null;q.forEach(v=>{nb[v[0]]=(nb[v[0]]||0)+(v[2]?.6:1);if(v[2])nb[v[2]]=(nb[v[2]]||0)+.4});
    return[kz,TY.indexOf(q[0][0]),Object.keys(nb).map(t=>[TY.indexOf(t),+nb[t].toFixed(1)]).sort((x,y)=>y[1]-x[1]).flat(),q[0][1]]});
   (o.r[i]??=[]).push({t:b3?TY[b3[1][1]]:e.type,...(b3&&{b:b3}),h:e.hs,f:Math.round(e.fresh),u:w?.fut?Math.round(w.fut[b]):0,rr:+e.mu.rr.toFixed(2),l:e.d.lvl,s:e.d.sub==='neutral'?0:e.d.sub==='plus'?1:-1,c:e.d.core?1:0,p:e.d.probs.map(q=>q.problemType),w:e.wf,v:e.wind?[e.wind.max,Math.round(e.wind.from),e.wind.src]:null,d:w?.dw||null,g:f.properties.regions[0].name})}}
 await setDay(0);
 // archive pour l'apprentissage : type calculé ce jour-là par région, 8 versants, altitudes de 1400 à 3400 m
 o.grille=S.features.map(f=>{const c=(f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates).map(q=>q[0]).sort((a,b)=>b.length-a.length)[0];let x=0,y=0,A=0;for(let i=1;i<c.length;i++){const w=c[i-1][0]*c[i][1]-c[i][0]*c[i-1][1];A+=w;x+=(c[i-1][0]+c[i][0])*w;y+=(c[i-1][1]+c[i][1])*w}x/=3*A;y/=3*A;let t='';for(let z=1400;z<=3400;z+=200)for(let a=0;a<360;a+=45)t+=TY.indexOf(evaluate(y,x,z,35,a,f).type).toString(16);return{n:f.properties.regions[0].name,p:[+y.toFixed(3),+x.toFixed(3)],t}});
 o.ce=!!S.crust?.size;const P=S.features[0].properties;o.pub=P.publicationTime;o.valid=P.validTime;
 const LV={low:1,moderate:2,considerable:3,high:4,very_high:5};
 o.reg=S.features.map(f=>{let l=0,s=0;for(const d of f.properties.dangerRatings||[]){const v=LV[d.mainValue]||0;if(v>l){l=v;s=d.customData?.CH?.subdivision==='plus'?1:d.customData?.CH?.subdivision==='minus'?-1:0}}const Q=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;return{n:f.properties.regions[0].name,l,s,g:Q.map(q=>{const r=q[0],k=Math.max(1,Math.floor(r.length/60));return r.filter((_,i)=>i%k===0).flatMap(c=>[+c[1].toFixed(4),+c[0].toFixed(4)])}),pr:(f.properties.avalancheProblems||[]).map(a=>[a.problemType,(a.aspects||[]).join(' '),a.elevation?.lowerBound||null,a.elevation?.upperBound||null])}});
 return o},[R,KL,GE,TY]);
out.model='MétéoSuisse, '+source;console.log(out.model,Object.keys(OM).length,'jours',out.days,'descentes',Object.keys(out.r).length,out.pub);
// carte : relief z11, un octet par pixel utile ; R = type de neige (0 = rien) + 16 x classe de pente, G = classe de risque + 4 x classe de hauteur
const Z=11,X0=1061,X1=1084,Y0=715,Y1=733; // 6.6 à 10.6 E, 45.8 à 47.4 N
// Topos Camptocamp et Skitour (topos.json), sans tracé connu : neige et risque tous les 100 m du départ au but, sur les versants du topo (les huit s'il n'en dit rien).
// Neige jugée à 28°. Risque : le plus élevé trouvé, à la raideur de la cotation (1.x sous 30°, 2.x 30 à 35°, 3.x et sans cotation 35 à 40°). Mêmes règles que scoreRoute et neigeDuTrace dans template.html.
// Par course et par jour, comme courses.json : [bonne %, moyenne %, risque, bonne % sur la partie enneigée, moyenne % idem, altitude où la neige commence, natures]
const TP=(()=>{try{const F=path.join(path.dirname(path.resolve(DATA)),'topos.json'),KD=['N','NE','E','SE','S','SW','W','NW'],RA=JSON.parse(fs.readFileSync(DATA)).filter(x=>x.k==='r'&&x.z).map(x=>['r'+x.i,...(x.s?x.s.p:x.p),x.z,Math.min(x.z-100,x.z0??x.z-(x.u||1000)),3,x.o?x.o.join(' '):x.s?KD[Math.round(x.s.a/45)%8]:'']); // descentes dès 4.1 : seulement pour l'altitude où la neige commence
 const B=JSON.parse(fs.readFileSync(path.join(path.dirname(F),'sommets.json')));return JSON.parse(fs.readFileSync(F)).map(t=>{const g=Array.isArray(t[1])?t[1]:[0,B[t[1]][1],B[t[1]][2],B[t[1]][3]];return[t[0],g[2],g[3],Math.max(g[1],t[5]+100),t[5],+t[3][0]||3,t[6]]}).concat(RA)}catch(e){console.error('topos',e.message);return[]}})();
const topos={days:[],c:{}},topo=j=>p.evaluate(async T=>{const{S,evaluate,findRegion,shadeAt}=__sk,D={N:0,NE:45,E:90,SE:135,S:180,SW:225,W:270,NW:315},R={};window.__carte=true;
 if(!window.__ombre){window.__ombre=true;for(let i=0;i<T.length;i+=40)await Promise.all(T.slice(i,i+40).map(t=>shadeAt(t[1],t[2]).catch(()=>{})))}
 for(const[id,la,lo,top,bas,deg,o]of T){const f=findRegion(lo,la,S.features);if(!f)continue;const A=o?o.split(' ').map(k=>D[k]):Object.values(D),pas=Math.max(100,(top-bas)/30),alt=[],nat={};let g=0,m=0,rr=0,n=0;
  for(let z=bas+pas/2;z<top;z+=pas)for(const a of A){const e=evaluate(la,lo,z,28,a,f),nu=e.type==='none'||e.type==='thin';n++;alt.push([z,!nu]);if(nu)continue;nat[e.type]=(nat[e.type]||0)+1;if(e.q>=2)g++;else if(e.q>=1.25)m++;rr=Math.max(rr,evaluate(la,lo,z,[0,28,33,38][deg],a,f).mu.rr)}
  const k=alt.filter(a=>a[1]).length;let zs=null;if(k){let x=n-k,mi=x;zs=bas;alt.forEach((a,i)=>{x+=a[1]?1:-1;if(x<mi&&(!alt[i+1]||alt[i+1][0]!==a[0])){mi=x;zs=alt[i+1]?alt[i+1][0]-pas/2:a[0]}})}
  R[id]=[Math.round(g/n*100),Math.round(m/n*100),+rr.toFixed(2),k?Math.round(g/k*100):0,k?Math.round(m/k*100):0,zs==null?null:Math.round(zs),Object.entries(nat).sort((a,b)=>b[1]-a[1]).filter((x,i)=>!i||i===1&&x[1]/k>=.25).map(x=>x[0]).join(' ')]}
 return R},TP).then(R=>{topos.days.push(out.jours[j]);for(const i in R)(topos.c[i]??=[])[j]=R[i]}).catch(e=>console.error('topos, jour',j,e.message));
fs.mkdirSync(OUT,{recursive:true});out.jours=[];const nj=await p.evaluate(()=>__sk.S.maxOff??1);
// une trame par jour, jusqu'à 4 jours après le bulletin ; à partir du deuxième, le danger reste celui du bulletin en cours
for(let j=0;j<=nj;j++){await p.evaluate(j=>__sk.setDay(j),j);out.jours.push(await p.evaluate(()=>__sk.S.day.toLocaleDateString('sv-SE',{timeZone:'Europe/Zurich'})));
console.time('topos '+j);await topo(j);console.timeEnd('topos '+j);
console.time('carte '+j);const raw=await p.evaluate(async([Z,X0,X1,Y0,Y1])=>{window.__carte=true;const{S,evaluate,findRegion,shadeTile}=__sk,n=2**Z,TY=['none','powder','cold_old','spring','spring_am','wind_slab','wind_affected','wind_crust','sun_crust','wet','rain_crust','old','thin','powder_wind'];
 const W=(X1-X0+1)*256,H=(Y1-Y0+1)*256,B=new Uint8Array(W*H*2),lat=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI,q=[];for(let y=Y0;y<=Y1;y++)for(let x=X0;x<=X1;x++)q.push([x,y]);
 const D=window.__dem??=new Map,dem=async(x,y)=>{const cle=x+'/'+y;if(D.has(cle))return D.get(cle);const m=await createImageBitmap(await(await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`)).blob()),c=new OffscreenCanvas(256,256),g=c.getContext('2d');g.drawImage(m,0,0);const d=g.getImageData(0,0,256,256).data,e=new Float32Array(65536);for(let i=0;i<65536;i++)e[i]=d[i*4]*256+d[i*4+1]+d[i*4+2]/256-32768;D.set(cle,e);return e};
 await Promise.all([...Array(8)].map(async()=>{while(q.length){const[x,y]=q.pop();let e;try{e=await dem(x,y)}catch(_){continue}try{await shadeTile?.(x>>1,y>>1)}catch(_){}const la0=lat(y),la1=lat(y+1),lo0=x/n*360-180,lo1=(x+1)/n*360-180,cell=40075016.7*Math.cos((la0+la1)/2*Math.PI/180)/(256*n),C=S.features.filter(f=>!(f.bb[2]<lo0||f.bb[0]>lo1||f.bb[3]<la1||f.bb[1]>la0));if(!C.length)continue;
  const reg=[];for(let j=0;j<32;j++)for(let i=0;i<32;i++)reg.push(findRegion(lo0+(i+.5)/32*(lo1-lo0),la0+(j+.5)/32*(la1-la0),C));
  for(let j=0;j<256;j++)for(let i=0;i<256;i++){const z=e[j*256+i],f=reg[(j>>3)*32+(i>>3)];if(!f||z<700)continue;const a=Math.max(0,i-1),b=Math.min(255,i+1),c=Math.max(0,j-1),d=Math.min(255,j+1),gx=(e[j*256+b]-e[j*256+a])/(b-a)/cell,gy=(e[d*256+i]-e[c*256+i])/(d-c)/cell,s=Math.atan(Math.hypot(gx,gy))*180/Math.PI*1.08,as=(Math.atan2(-gx,gy)*180/Math.PI+360)%360,r=evaluate(la0+(j+.5)/256*(la1-la0),lo0+(i+.5)/256*(lo1-lo0),z,s,as,f),k=(((y-Y0)*256+j)*W+(x-X0)*256+i)*2,h=r.hs??0;
   B[k]=(TY.indexOf(r.type)+1)+16*(s<5?0:s<20?1:s<=50?2:3);B[k+1]=r.risk+4*(h>=150?3:h>=80?2:h>=40?1:0)}}}));
 let s='';for(let i=0;i<B.length;i+=32768)s+=String.fromCharCode.apply(null,B.subarray(i,i+32768));return[W,H,btoa(s)]},[Z,X0,X1,Y0,Y1]);
console.timeEnd('carte '+j);fs.writeFileSync(path.join(W,`ski_${j}.bin`),Buffer.from(raw[2],'base64'));out.ski={z:Z,x:X0,y:Y0,w:raw[0],h:raw[1]}}
fs.writeFileSync(path.join(W,'grille.json'),JSON.stringify({d:out.days[0],TY,grille:out.grille}));delete out.grille;fs.writeFileSync(path.join(W,'live0.json'),JSON.stringify(out));fs.writeFileSync(path.join(OUT,'topos.json'),JSON.stringify(topos));console.log('topos notés',Object.keys(topos.c).length);await b.close();srv.close()})().catch(e=>{console.error(e);process.exit(1)});
