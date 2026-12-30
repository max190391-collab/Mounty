// Carte de « Préparer une pente raide » : fond swisstopo, neige du jour, webcams, stations, sorties, danger, itinéraires.
// Fond : tuiles swisstopo en direct. live/ : état du jour, refait par tel/build/live.py à chaque publication.
window.Carte=(()=>{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),nf=x=>String(x).replace('.',','),rad=Math.PI/180;
const TY=['none','powder','cold_old','spring','spring_am','wind_slab','wind_affected','wind_crust','sun_crust','wet','rain_crust','old','thin','powder_wind'];
const TN={none:'Pas assez de neige',powder:'Poudreuse',powder_wind:'Poudreuse, ventée par endroits',cold_old:'Neige froide ancienne',spring:'Neige de printemps',spring_am:'Regel dur, à attendre',wind_slab:'Neige soufflée, plaquée',wind_affected:'Neige ventée, irrégulière',wind_crust:'Neige ventée dure',sun_crust:'Croûte regelée',wet:'Neige mouillée, lourde',rain_crust:'Croûte de pluie',old:'Neige ancienne variable',thin:'Neige mince, cailloux'};
const Q={powder:3,powder_wind:2.25,spring:3,cold_old:2,wind_slab:1.75,spring_am:1.5,old:1.5,wind_affected:1.25,wind_crust:1,sun_crust:1,wet:1,rain_crust:.5,thin:.5,none:0};
const FAM=[['#2563eb','Poudreuse ou froide',['powder','powder_wind','cold_old']],['#f59e0b','De printemps',['spring','spring_am']],['#9333ea','Travaillée par le vent',['wind_slab','wind_affected','wind_crust']],['#64748b','Dure ou croûtée',['sun_crust','rain_crust','old']],['#db2777','Humide et lourde',['wet']],['#cbd5e1','Peu ou pas de neige',['thin','none']]];
const QC=[[2.75,'#1d4ed8','Excellente'],[2,'#3b9ee6','Bonne'],[1.25,'#c8b68c','Moyenne'],[0,'#7a4f33','Médiocre']],qual=t=>QC.find(c=>Q[t]>=c[0]);
const RK=[['#2e9e4f','jusqu’à 0,5'],['#f2c230','0,5 à 1'],['#ee7a1d','1 à 1,5'],['#d32f2f','plus de 1,5']],HT=[['#e3ece6','moins de 40 cm'],['#9ccfc0','40 à 80 cm'],['#3f9a88','80 à 150 cm'],['#12493f','plus de 150 cm']];
const LV=['','#ccff66','#ffff00','#ff9900','#ff0000','#9e0000'],PB={new_snow:'neige fraîche',wind_slab:'neige soufflée',persistent_weak_layers:'couche fragile ancienne',wet_snow:'neige mouillée',gliding_snow:'avalanches de glissement',no_distinct_avalanche_problem:'pas de problème marqué',favourable_situation:'situation favorable'};
const SN={excellent:'excellente',good:'bonne',average:'moyenne',poor:'mauvaise',awful:'très mauvaise'},KD=['du nord','du nord-est','de l’est','du sud-est','du sud','du sud-ouest','de l’ouest','du nord-ouest'];
const lvl=v=>v.l?v.l+(v.s>0?'+':v.s<0?'−':''):'inconnu',fam=t=>FAM.find(f=>f[2].includes(t));
const day=(s,o={weekday:'long',day:'numeric',month:'long'})=>new Date(s.length>10?s:s+'T12:00:00Z').toLocaleDateString('fr-CH',{...o,timeZone:'Europe/Zurich'}),clock=s=>new Date(s).toLocaleTimeString('fr-CH',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Zurich'}).replace(':',' h ');
const WMTS=(c,z,x,y)=>`https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-${c}/default/current/3857/${z}/${x}/${y}.jpeg`;
const C={live:null,cams:[],TN,PB,SN,KD,lvl,fam,qual,day,clock,Q};
const set=C.set={base:'topo',col:'ski',cam:false,sor:false,sta:false,dan:false,iti:true,som:true,cab:true};try{Object.assign(set,JSON.parse(localStorage.getItem('mounty-tel-carte')||'{}'))}catch(e){}
const keep=()=>{try{localStorage.setItem('mounty-tel-carte',JSON.stringify(set))}catch(e){}};
let map,box,topoL,grisL,snowL,raiL,avaL,reliefG,G={},A=[],openF,IT=null,slopeP=new Map,onBig;

const img=src=>new Promise((y,n)=>{const i=new Image;i.onload=()=>y(i);i.onerror=n;i.src=src});

// ---------- neige du jour (trame au zoom 11) ----------
// Un seul jour en mémoire (60 Mo) : celui choisi dans la page. Sans trame pour ce jour, celle du bulletin reste affichée, avec sa date.
let ras=null,jr=0;
C.jourD=()=>C.live&&(C.live.jours||C.live.days)[jr];C.tendance=()=>jr>0;
C.jour=d=>{const j=Math.max(0,(C.live?.jours||[]).indexOf(d));if(!C.live||j===jr)return false;jr=j;ras=null;apply();return true};
function raster(){const j0=jr;return ras??=(async()=>{const s=C.live.ski,w=s.w/2,h=s.h/2,q=[],j=jr;for(let i=0;i<4;i++){const im=await img(`live/ski_${j?j+'_':''}${i}.webp`),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);const D=g.getImageData(0,0,w,h).data,o=new Uint16Array(w*h);for(let k=0;k<o.length;k++)o[k]=D[k*4]<<8|D[k*4+1];q.push(o)}if(j0===jr&&C.ras!==true){C.ras=true;C.onRas?.()}
 return(x,y)=>{x=Math.floor(x)-s.x*256;y=Math.floor(y)-s.y*256;return x<0||y<0||x>=s.w||y>=s.h?0:q[(y>=h?2:0)+(x>=w?1:0)][(y%h)*w+x%w]}})().catch(e=>{if(j0===jr){ras=null;if(C.ras!==false){C.ras=false;C.onRas?.()}}throw e})}
const dec=v=>v>>8?{t:TY[(v>>8&15)-1],sl:v>>12,rr:v&3,h:v>>2&3}:null,hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const HATCH=(()=>{const c=document.createElement('canvas');c.width=c.height=8;const g=c.getContext('2d');g.strokeStyle='#d70000';g.lineWidth=2.4;g.beginPath();for(const d of[-8,0,8]){g.moveTo(d-1,9);g.lineTo(d+9,-1)}g.stroke();return c})();
function shade(v,mode){const d=dec(v);if(!d||!d.sl)return null;if(mode==='ski')return d.sl===3?null:Q[d.t]?qual(d.t)[1]:'#8d8f94';if(mode==='typ')return fam(d.t)[0];if(mode==='ris')return RK[d.rr][0];return HT[d.h][0]}
const RGB={};const rgb=h=>RGB[h]??=hex(h);
const Snow=L.GridLayer.extend({createTile(c,done){
 const t=document.createElement('canvas');t.width=t.height=256;const mode=set.col;raster().then(at=>{
  const f=2**(11-c.z),n=f>=1?256:Math.max(8,256*f),s=f>=1?f:1,a=document.createElement('canvas'),b=document.createElement('canvas');a.width=a.height=b.width=b.height=n;const g=a.getContext('2d'),I=g.createImageData(n,n),bg=b.getContext('2d'),M=bg.createImageData(n,n);let hot=false;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const v=at(c.x*256*f+(x+.5)*s,c.y*256*f+(y+.5)*s),h=shade(v,mode),k=(y*n+x)*4;if(h){I.data.set(rgb(h),k);I.data[k+3]=255}if(mode==='ski'&&(v&3)>1&&v>>12&&v>>12<3){M.data[k+3]=255;hot=true}}
  g.putImageData(I,0,0);const o=t.getContext('2d');o.drawImage(a,0,0,256,256);
  if(hot&&c.z>=9){bg.putImageData(M,0,0);const w=document.createElement('canvas');w.width=w.height=256;const e=w.getContext('2d');e.drawImage(b,0,0,256,256);e.globalCompositeOperation='source-in';e.fillStyle=e.createPattern(HATCH,'repeat');e.fillRect(0,0,256,256);o.drawImage(w,0,0)}
  done(null,t)}).catch(e=>done(e,t));return t}});

// ---------- raideur partout (swissALTIRegio, map/raideur_*.webp : classe × 40, grille de zoom 12 ; raideur_vue au zoom 10) et terrain avalancheux (map/ava_*.webp, mêmes grilles, prep_avalancheux.py) ----------
const AVA=C.AVA=[['#f4e6a6','Atteint par une grande avalanche'],['#d9b23c','Atteint par une avalanche déclenchée par un skieur'],['#6a35a8','Creux où la neige s’entasse'],['#e8661c','Départ possible, 30° et plus'],['#8f1414','Pente au-dessus d’une paroi']];
const RA={x:2122*256,y:1430*256,w:3072,h:2432},rai=new Map;
function raiPart(k){let p=rai.get(k);if(!p){p=img(`map/${k}.webp`).then(im=>{const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);const D=g.getImageData(0,0,c.width,c.height).data,o=new Uint8Array(D.length/4);for(let i=0;i<o.length;i++)o[i]=Math.round(D[i*4]/40);return o});p.catch(()=>rai.delete(k));rai.set(k,p)}return p}
const Rai=L.GridLayer.extend({createTile(c,done){
 const t=document.createElement('canvas');t.width=t.height=256;(async()=>{
  const gz=c.z<=10?10:12,f=2**(gz-c.z),n=f>=1?256:Math.max(8,256*f),s=f>=1?f:1,k=2**(12-gz),W=RA.w,H=RA.h,X=i=>Math.floor((c.x*256*f+(i+.5)*s)-RA.x/k),Y=i=>Math.floor((c.y*256*f+(i+.5)*s)-RA.y/k),P={},ks=new Set;
  if(gz===10)ks.add('vue');else for(const y of[Y(0),Y(n-1)])for(const x of[X(0),X(n-1)]){const i=Math.floor(x/W),j=Math.floor(y/H);if(i>=0&&j>=0&&i<4&&j<4)ks.add(i+'_'+j)}
  await Promise.all([...ks].map(async q=>{P[q]=await raiPart(this.options.src+q)}));
  const a=document.createElement('canvas');a.width=a.height=n;const g=a.getContext('2d'),I=g.createImageData(n,n),C5=this.options.pal().map(hex);
  for(let j=0;j<n;j++){const y=Y(j);if(y<0||y>=(gz===10?H:4*H))continue;for(let i=0;i<n;i++){const x=X(i);if(x<0||x>=(gz===10?W:4*W))continue;const v=gz===10?P.vue[y*W+x]:P[Math.floor(x/W)+'_'+Math.floor(y/H)]?.[(y%H)*W+x%W];if(v){const q=(j*n+i)*4;I.data.set(C5[v-1],q);I.data[q+3]=255}}}
  g.putImageData(I,0,0);t.getContext('2d').drawImage(a,0,0,256,256);done(null,t)})().catch(e=>done(e,t));return t}});

// Classe du terrain avalancheux en un point : 0 à 5
C.avaAt=async ll=>{const n=2**20,x=Math.floor((ll.lng+180)/360*n-RA.x),y=Math.floor((1-Math.asinh(Math.tan(ll.lat*Math.PI/180))/Math.PI)/2*n-RA.y),i=Math.floor(x/RA.w),j=Math.floor(y/RA.h);if(i<0||j<0||i>3||j>3)return null;return(await raiPart(`ava_${i}_${j}`))[(y%RA.h)*RA.w+x%RA.w]};
// ---------- raideur fine près des descentes (vignettes swissALTI3D) ----------
async function slopes(){
 const on=set.col==='pen'&&map.getZoom()>=12.5,b=map.getBounds().pad(.1);for(const[i,o]of slopeP)if(!on||!b.intersects(o.b)){o.l?.remove();slopeP.delete(i)}
 if(!on)return;for(const x of A){if(!x.c||slopeP.has(x.i)||!b.contains(x.s.p))continue;const p=x.s.p,dy=700/111200,dx=700/(111320*Math.cos(p[0]*rad)),la=p[0]+(x.c[4]-C.lv95(p)[1])/111200,lo=p[1]+(x.c[3]-C.lv95(p)[0])/(111320*Math.cos(p[0]*rad)),B=L.latLngBounds([[la-dy,lo-dx],[la+dy,lo+dx]]),o={b:B};slopeP.set(x.i,o);
  try{const m=await C.patch(x);if(slopeP.get(x.i)!==o)continue;const n=176,c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d'),I=g.createImageData(n,n);
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){const[E,N]=C.lv95([la+dy-(j+.5)/n*2*dy,lo-dx+(i+.5)/n*2*dx]),u=Math.floor((E-x.c[3])/8+80),v=Math.floor(80-(N-x.c[4])/8);if(u<0||v<0||u>=160||v>=160)continue;const sl=m.s[v*160+u];if(isNaN(sl))continue;const h=C.scol(sl)||'#ffffff';{I.data.set(rgb(h),(j*n+i)*4);I.data[(j*n+i)*4+3]=255}}
   g.putImageData(I,0,0);o.l=L.imageOverlay(c.toDataURL(),B,{pane:'pen',zIndex:5}).addTo(map)}catch(e){slopeP.delete(x.i)}}
}

// ---------- points ----------
const ic=(c,h,s)=>L.divIcon({className:'mk '+c,html:`<i>${h}</i>`,iconSize:[s,s]}),CAM='<svg viewBox="0 0 24 24" width="15" height="15"><path d="M3 7h3.5l1.7-2.5h7.6L17.5 7H21v12H3z" fill="#fff"/><circle cx="12" cy="13" r="3.6" fill="#1f3a5f"/></svg>';
const at=C.camPic=c=>`<span class="cam" role="img" aria-label="Webcam ${esc(c.n)}" style="background-image:url(live/cams_${c.s[0]}.jpg);background-position:${c.s[1]%2*100}% ${Math.floor(c.s[1]/2)/7*100}%"></span>`;
const pop=(m,f)=>m.on('click',()=>C.sheet(f())); // maquette téléphone : tout s'ouvre dans le volet du bas
C.camCap=(c,d)=>`<b>${esc(c.n)}</b><br>${c.z} m${d?', '+d:''},  image du ${esc(day(c.t.slice(0,10),{day:'numeric',month:'long'}))} à ${esc(c.t.slice(11,16).replace(':',' h '))}<br><a class="tl" href="${esc(c.u)}">Voir en direct chez Roundshot</a>`;
C.staTxt=s=>[s.hs!=null&&`${s.hs} cm de neige`,s.hn24!=null&&`${s.hn24} cm en 24 h`,s.hn72!=null&&`${s.hn72} cm en 3 jours`,s.ta!=null&&`${nf(s.ta)} °C`,s.wMax!=null&&`vent moyen jusqu’à ${s.wMax} km/h${s.wFrom!=null?', venu '+KD[Math.round(s.wFrom/45)%8]:''}`,s.gMax!=null&&`rafales ${s.gMax} km/h`].filter(Boolean).join(', ');
 // Tuiles du fond choisi à moins de r km de p ; au-delà du dernier niveau, sw.js agrandit la tuile parente
 C.tuiles=(p,r)=>{const c=C.set.base==='gris'?'grau':'farbe',U=[],dx=r/111.3/Math.cos(p[0]*Math.PI/180),dy=r/111.3,X=(l,z)=>Math.floor((l+180)/360*2**z),Y=(l,z)=>Math.floor((1-Math.asinh(Math.tan(l*Math.PI/180))/Math.PI)/2*2**z);
  for(let z=9;z<=16;z++)for(let x=X(p[1]-dx,z);x<=X(p[1]+dx,z);x++)for(let y=Y(p[0]+dy,z);y<=Y(p[0]-dy,z);y++)U.push(WMTS(c,z,x,y));const i=Math.floor((X(p[1],20)-RA.x)/RA.w),j=Math.floor((Y(p[0],20)-RA.y)/RA.h);if(i>=0&&j>=0&&i<4&&j<4)for(const k of['ava','raideur'])U.push(new URL(`map/${k}_${i}_${j}.webp`,location.href).href);return U};
C.outTxt=o=>[o.cond&&`conditions ${({excellent:'excellentes',good:'bonnes',average:'moyennes',poor:'mauvaises',awful:'très mauvaises'})[o.cond]||o.cond}`,o.snowQ&&`neige ${SN[o.snowQ]||o.snowQ}`,o.upSnow&&`skis aux pieds dès ${o.upSnow} m`].filter(Boolean).join(', ')||'pas de note de neige';
C.outLink=o=>o.id?`<a href="${o.src==='skitour'?'https://skitour.fr/sorties/':'https://www.camptocamp.org/outings/'}${encodeURIComponent(o.id)}">Lire la sortie</a>`:'';C.proLink=p=>`<a href="https://snow-maps-sds.slf.ch/public/sds/profile/v2/${encodeURIComponent(p[0])}/fr/pdf">Ouvrir le profil</a>`;
C.stab=s=>({STRONG:'stabilité plutôt bonne',MEDIUM:'stabilité moyenne',WEAK:'stabilité faible'})[s]||'stabilité non notée';
// l'étiquette de la région au centre de l'écran reste visible, même zoomé
const labDan=(r,p)=>{const c=map.getCenter();return C.regAt(c.lat,c.lng)===r&&!map.getBounds().pad(-.12).contains(p)?map.containerPointToLatLng([map.getSize().x/2,Math.min(130,map.getSize().y*.3)]):p};
// Effet de chaque couche dans la zone affichée : {clé:[grisée ?, texte]}
C.etat=async()=>{
 const z=map.getZoom(),b=map.getBounds(),n=(l,g,un,pl)=>{const k=l.filter(x=>b.contains(g(x))).length;return k?[0,`${k} dans la zone affichée`]:[1,`${un?'Aucune':'Aucun'} dans la zone affichée`]},loin=[1,'Zoome davantage pour les voir'],V=C.live,E={};
 E.som=z<C.zMin?loin:n(C.som,s=>[s[2],s[3]]);E.cab=z<C.zMin?loin:n(C.cab,h=>h.p,1);E.cam=n(C.cams,c=>c.p,1);E.sta=V?n(V.st,s=>[s.lat,s.lon],1):[1,'Mesures indisponibles'];E.sor=V?n([...V.c2c.map(o=>[o.lat,o.lon]),...V.prof.map(p=>[p[1],p[2]])],p=>p,1):[1,'Sorties indisponibles'];
 const pts=[];for(let i=0;i<8;i++)for(let j=0;j<8;j++)pts.push(L.latLng(b.getSouth()+(i+.5)/8*(b.getNorth()-b.getSouth()),b.getWest()+(j+.5)/8*(b.getEast()-b.getWest())));
 E.dan=pts.some(p=>C.regAt(p.lat,p.lng)?.l)?[0,'']:[1,'Pas de bulletin suisse dans la zone affichée'];
 const at=V&&await raster().catch(()=>null),S=at?pts.map(p=>{const q=map.project(p,11);return dec(at(q.x,q.y))}).filter(Boolean):[];for(const k of['ski','typ','ris','hau'])E[k]=!at?[1,'Neige du jour indisponible']:S.length?[0,'']:[1,'Pas de calcul dans la zone affichée'];
 E.pen=pts.some(p=>{const q=map.project(p,12).subtract([RA.x,RA.y]);return q.x>0&&q.y>0&&q.x<4*RA.w&&q.y<4*RA.h})?[0,'']:[1,'Pas de relief dans la zone affichée'];E.ava=E.pen;
 if(z<C.zMin)E.iti=loin;else{const N=await(NET??=fetch('reseau.json').then(r=>r.json())).catch(()=>[]);E.iti=N.some(n=>{for(let i=0;i<n[2].length;i+=2)if(b.contains([n[2][i],n[2][i+1]]))return 1})?[0,'']:[1,'Aucun dans la zone affichée']}
 return E};
C.pal={ski:QC.map(c=>c[1]),typ:FAM.map(f=>f[0]),ris:RK.map(c=>c[0]),hau:HT.map(c=>c[0])};
function points(){
 for(const k of['cam','sor','sta','dan','iti'])G[k].clearLayers();const V=C.live;
 if(set.cam)for(const c of C.cams)pop(L.marker(c.p,{icon:ic('kc',CAM,26),title:c.n,alt:'Webcam '+c.n}),()=>at(c)+C.camCap(c)).addTo(G.cam);
 if(V&&set.sta)for(const s of V.st){const w=s.hs==null;pop(L.marker([s.lat,s.lon],{icon:ic(w?'ks w':'ks',w?'➤':s.hs,30),title:s.name,alt:'Station '+s.name}),()=>`<b>${esc(s.name)}, ${s.z} m</b><br>${esc(C.staTxt(s))}<br><small>Mesures SLF du ${esc(day(s.date,{day:'numeric',month:'long'}))}, ${esc(clock(s.date))}</small>`).addTo(G.sta)}
 if(V&&set.sor){for(const o of V.c2c)pop(L.marker([o.lat,o.lon],{icon:ic('ko '+(o.cond||''),'▲',24),title:o.title,alt:'Sortie '+o.title}),()=>`<b>${esc(o.title)}</b><br>${esc(day(o.date))} : ${esc(C.outTxt(o))}.<br>${C.outLink(o)}<br><small>${o.src==='skitour'?'Skitour'+(o.aut?', '+esc(o.aut):''):'Camptocamp'}</small>`).addTo(G.sor);
  for(const p of V.prof)pop(L.marker([p[1],p[2]],{icon:ic('kp '+(p[5]||''),'',18),title:'Profil de neige',alt:'Profil de neige'}),()=>`<b>Profil de neige</b><br>${esc(day(p[3]))} : ${C.stab(p[5])}.<br>${C.proLink(p)}<br><small>SLF</small>`).addTo(G.sor)}
 if(V&&set.dan)for(const r of V.reg){if(!r.l)continue;let best=null;for(const g of r.g){const P=[];for(let i=0;i<g.length;i+=2)P.push([g[i],g[i+1]]);L.polygon(P,{pane:'reg',renderer:C.rr,interactive:false,color:'#2b2420',weight:1.6,dashArray:'5 4',fill:set.col==='non',fillColor:LV[r.l],fillOpacity:.4}).addTo(G.dan);let a=0,x=0,y=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length],w=p[0]*q[1]-q[0]*p[1];a+=w;x+=(p[0]+q[0])*w;y+=(p[1]+q[1])*w}if(!best||Math.abs(a)>best.a)best={a:Math.abs(a),p:[x/3/a,y/3/a]}}
  best.p=labDan(r,best.p);L.marker(best.p,{interactive:false,keyboard:false,icon:L.divIcon({className:'mk kd',html:`<i style="background:${LV[r.l]};color:${r.l>3?'#fff':'#2b2420'}">${lvl(r)}</i>`,iconSize:[26,22]})}).addTo(G.dan)}
 iti();buts();
}
// Itinéraires au tracé swisstopo : continu = terrain habituel, tireté = prudence accrue, pointillé = à pied seulement.
C.zMin=9; // en dessous, les tracés et les buts couvriraient toute la carte
let NET=null,netR;const TR=C.TR=[['Itinéraire à ski',null],['Passage à pied','.1 7'],['Prudence accrue','9 5']];
async function iti(){
 ajouts(); G.iti.clearLayers();const z=map.getZoom();if(!set.iti||z<C.zMin)return;
 try{NET??=fetch('reseau.json').then(r=>{if(!r.ok)throw 0;return r.json()});const N=await NET;if(!set.iti||map.getZoom()!==z)return;G.iti.clearLayers();const b=map.getBounds().pad(.05),w=z<12.5?1.8:z<13.5?2.4:3;
  const V=[];for(const n of N){const g=n[2];if(!n.P){n.P=[];for(let i=0;i<g.length;i+=2)n.P.push([g[i],g[i+1]]);n.B=L.latLngBounds(n.P)}if(b.intersects(n.B))V.push(n)}
  if(z<11){L.polyline(V.map(n=>n.P),{pane:'net',renderer:netR,color:'#2b2420',weight:z<10?.9:1.3,opacity:.85,interactive:false,smoothFactor:1.5}).addTo(G.iti);return} // vue d'ensemble : un trait fin
  for(const n of V)L.polyline(n.P,{pane:'net',renderer:netR,color:'#fff8e7',weight:w+3,opacity:.95,interactive:false,smoothFactor:.5}).addTo(G.iti);
  for(const n of V)L.polyline(n.P,{pane:'net',renderer:netR,color:'#2b2420',weight:n[0]===1?w+1.2:w,dashArray:TR[n[0]][1],lineCap:n[0]===2?'butt':'round',interactive:false,smoothFactor:.5}).addTo(G.iti);fleches(V,w)}
 catch(e){NET=null}
}
// Tracés que Mounty ajoute (traces.json) : trace publiée d'un topo hors du réseau swisstopo, couloir retrouvé, ou zone quand l'emplacement n'est qu'approximatif. En violet, selon les mêmes filtres que les courses.
const AJ=C.AJ='#7b2cbf';let TRC=null,VUS=[];C.zAj=12;
const suite=c=>{const P=[[c[0]/1e5,c[1]/1e5]];let a=c[0],b=c[1];for(let i=2;i<c.length;i+=2){a+=c[i];b+=c[i+1];P.push([a/1e5,b/1e5])}return P};
C.traces=()=>TRC??=fetch('traces.json').then(r=>{if(!r.ok)throw 0;return r.json()}).then(T=>{for(const k in T){const t=T[k];for(const n of['t','q'])t[n]=(t[n]||[]).map(suite);if(t.d)t.d=suite(t.d);if(t.z)t.z=suite(t.z);t.B=L.latLngBounds([...t.t.flat(),...(t.d||[]),...(t.z||[]),...(t.t.length||t.d||t.z?[]:t.q.flat())])}return T}).catch(e=>{TRC=null;throw e});
async function ajouts(){
 G.aj.clearLayers();VUS=[];const z=map.getZoom();if(!set.iti||z<C.zAj)return;let T;try{T=await C.traces()}catch(e){return}if(map.getZoom()!==z||!set.iti)return;G.aj.clearLayers();VUS=[];const b=map.getBounds().pad(.05),ok=C.trOk?.(),w=z<13?2:2.6,o={pane:'net',renderer:netR,interactive:false,smoothFactor:.5};
 for(const k in T)if(b.intersects(T[k].B)&&(!ok||ok.has(k)))VUS.push([k,T[k]]);
 for(const[,t]of VUS)if(t.z&&z>=13)L.polygon(t.z,{...o,color:AJ,weight:2,opacity:.9,dashArray:'3 5',fillColor:AJ,fillOpacity:.1}).addTo(G.aj);
 const X=VUS.flatMap(([,t])=>[...t.t.map(p=>[p,w]),...(t.d?[[t.d,w+1.6]]:[])]);
 for(const[p,e]of X)L.polyline(p,{...o,color:'#ffffff',weight:e+3,opacity:.9}).addTo(G.aj);for(const[p,e]of X)L.polyline(p,{...o,color:AJ,weight:e}).addTo(G.aj);
}
C.ajouts=ajouts;
C.ajAt=ll=>{const q=map.latLngToLayerPoint(ll),R=[],D=P=>{const X=P.map(p=>map.latLngToLayerPoint(p));let d=99;for(let i=1;i<X.length;i++)d=Math.min(d,L.LineUtil.pointToSegmentDistance(q,X[i-1],X[i]));return d},dans=P=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++)if(P[i][0]>ll.lat!==P[j][0]>ll.lat&&ll.lng<(P[j][1]-P[i][1])*(ll.lat-P[i][0])/(P[j][0]-P[i][0])+P[i][1])c=!c;return c};
 for(const[k,t]of VUS){let d=Math.min(99,...t.t.map(D),t.d?D(t.d):99);if(d>=18&&t.z&&map.getZoom()>=13&&dans(t.z))d=17;if(d<18)R.push([d,k])}return R.sort((a,b)=>a[0]-b[0])}; // tracés ajoutés sous le doigt
let LIE=null;C.liens=()=>LIE??=fetch('liens.json').then(r=>{if(!r.ok)throw 0;return r.json()}).catch(e=>{LIE=null;throw e});
// Flèches de swisstopo : sens 1 (et 10, au départ) = tracé de montée ; 2 (et 20, au départ) = tracé de descente. Les tracés sont orientés de la vallée vers le haut.
function fleches(V,w){
 const s=w+4.5,pt=(g,o)=>L.polygon(g.map(p=>map.layerPointToLatLng(p)),{pane:'net',renderer:netR,interactive:false,smoothFactor:0,...o}).addTo(G.iti);
 for(const n of V){if(!n[1])continue;const P=n.P.map(p=>map.latLngToLayerPoint(p)),D=[0];for(let i=1;i<P.length;i++)D.push(D[i-1]+P[i].distanceTo(P[i-1]));const T=D[D.length-1];if(T<s*2.5)continue;
  const at=d=>{let i=1;while(i<P.length-1&&D[i]<d)i++;const k=Math.max(0,Math.min(1,(d-D[i-1])/(D[i]-D[i-1]||1)));return P[i-1].add(P[i].subtract(P[i-1]).multiplyBy(k))},m=Math.max(1,Math.round(T/200)),dn=n[1]===2||n[1]===20,X=n[1]===10?[s*1.3]:n[1]===20?[T-s*1.3]:[...Array(m)].map((_,i)=>(i+.5)*T/m);
  for(const x of X){const a=at(Math.max(0,x-s)),b=at(Math.min(T,x+s)),c=at(x);let u=b.subtract(a);const l=Math.hypot(u.x,u.y);if(l<1)continue;u=u.multiplyBy((dn?-1:1)/l);const v=L.point(-u.y,u.x),g=[c.add(u.multiplyBy(s*1.15)),c.add(u.multiplyBy(-s*.85)).add(v.multiplyBy(s)),c.add(u.multiplyBy(-s*.85)).add(v.multiplyBy(-s))];
   pt(g,{color:'#fff8e7',weight:4,fillColor:'#2b2420',fillOpacity:1});pt(g,{stroke:false,fillColor:'#2b2420',fillOpacity:1})}}
}
// Buts : cabanes (cabanes.json), sommets et cols qui ont au moins un topo (sommets.json, les plus décrits d'abord). Un but trop proche d'un autre attend un zoom plus fort.
const PIC='<svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 5 21 19H3z" fill="#fff"/></svg>',COL='<svg viewBox="0 0 24 24" width="16" height="16"><path d="M7 4c4 5 4 11 0 16M17 4c-4 5-4 11 0 16" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>',CAB='<svg viewBox="0 0 24 24" width="17" height="17"><path d="M12 4 21 12H18.500V20H5.500V12H3z" fill="#fff"/></svg>';
C.som=[];C.cab=[];C.pic={som:PIC,col:COL,cab:CAB};
function buts(){
 G.but.clearLayers();const z=map.getZoom();if(z<C.zMin)return;const b=map.getBounds().pad(.1),d=z<11?62:z<12.5?40:34,V=[],put=(p,c,h,n,f)=>{if(!b.contains(p))return;const q=map.latLngToLayerPoint(p);if(V.some(v=>Math.abs(v.x-q.x)<d&&Math.abs(v.y-q.y)<d))return;V.push(q);L.marker(p,{icon:ic(c,h,36),title:n,alt:n}).on('click',f).addTo(G.but)};
 if(set.cab)for(const h of C.cab)put(h.p,'kh',CAB,h.n,()=>C.onHut(h));if(set.som)for(const s of C.som)put([s[2],s[3]],s[4]?'km kl':'km',s[4]?COL:PIC,s[0]+(s[1]?', '+s[1]+' m':''),()=>C.onSom(s));
}
C.buts=buts;
C.netAt=async ll=>{ // segment du réseau sous le doigt
 if(!set.iti||map.getZoom()<11||!NET)return null;const q=map.latLngToLayerPoint(ll);let best=null;const TOUS=await NET;for(const n of TOUS){if(!n.B||!n.B.pad(.2).contains(ll)&&map.latLngToLayerPoint(n.B.getCenter()).distanceTo(q)>400)continue;const P=n.P.map(p=>map.latLngToLayerPoint(p));for(let i=1;i<P.length;i++){const d=L.LineUtil.pointToSegmentDistance(q,P[i-1],P[i]);if(d<18&&(!best||d<best.d))best={d,n,i:TOUS.indexOf(n),ll:map.layerPointToLatLng(L.LineUtil.closestPointOnSegment(q,P[i-1],P[i]))}}}return best};

// ---------- légende, choix ----------
const sw=(c,t,x='')=>`<span><i style="background:${c}${x}"></i>${t}</span>`;
function legend(){
 const m=set.col,d=C.live?`Neige du ${day(C.jourD(),{day:'numeric',month:'long'})}`:'',z=map.getZoom();let h='';
 if(!['non','pen','ava'].includes(m)&&!C.live)h=C.liveOff?'<span>L’état de la neige ne se charge pas.</span>':'<span>Chargement de la neige du jour…</span>';
 else if(['ski','typ','ris','hau'].includes(m)&&C.ras===false)h='<span>Les couleurs de ce jour ne se chargent pas.</span>';
 else if(m==='ski')h=`<b>${d}</b>`+QC.map(c=>sw(c[1],c[2])).join('')+sw('#8d8f94','Pas assez de neige')+'<span><i style="background:repeating-linear-gradient(135deg,#d70000 0 2px,#fff 2px 5px)"></i>Risque au-dessus de 1</span>';
 else if(m==='typ')h=`<b>${d}</b>`+FAM.map(f=>sw(f[0],f[1])).join('');else if(m==='ris')h=`<b>Risque résiduel, ${C.live?day(C.jourD(),{day:'numeric',month:'long'}):''}</b>`+RK.map(r=>sw(r[0],r[1])).join('');else if(m==='hau')h=`<b>${d}</b>`+HT.map(r=>sw(r[0],r[1])).join('');
 else if(m==='ava')h='<b>Terrain avalancheux</b>'+AVA.map(a=>sw(a[0],a[1])).reverse().join('')+'<span>Calcul sur le relief et la forêt seuls : il ne dit rien de la neige du jour.</span>';
 else if(m==='pen')h='<b>Raideur</b>'+C.SC.map(s=>sw(s[1],s[2])).join('')+'<span>Repérage à 10 m, plus fin près des descentes</span>';
 if(C.desOn?.())h+=`<b>${C.desOn()==='ski'?'Randonnées, par but':'Pente raide'}</b>`+[['#1d4ed8','Très bon'],['#3b9ee6','Bon'],['#c8b68c','Moyen'],['#7a4f33','Médiocre'],['#c8371e','Déconseillé'],...(C.desOn()==='raide'?[['#8d95a0','Non calculé']]:[])].map(v=>sw(v[0],v[1],';border-radius:50%;width:16px')).join('');if(set.iti)h+='<b>Tracés, comme sur la carte swisstopo</b>'+(z<C.zMin?'<span>Zoome davantage pour les voir.</span>':z<11?'<span>Zoome davantage pour distinguer les types.</span>':'')+TR.map((t,i)=>[t,i]).sort((a,b)=>[0,2,1][a[1]]-[0,2,1][b[1]]).map(([t,i])=>`<span><svg width="44" height="10" aria-hidden="true"><path d="M3 5H41" style="stroke:#fff8e7;stroke-width:8"/><path d="M3 5H41" style="stroke:#2b2420;stroke-width:${i===1?4:3};stroke-linecap:${i===2?'butt':'round'}${t[1]?';stroke-dasharray:'+t[1]:''}"/></svg>${t[0]}</span>`).join('')+'<span><svg width="44" height="18" aria-hidden="true"><path d="M3 9H41" style="stroke:#fff8e7;stroke-width:8"/><path d="M3 9H41" style="stroke:#2b2420;stroke-width:3;stroke-dasharray:9 5"/><path d="M30 9 17 2V16z" style="fill:#2b2420;stroke:#fff8e7;stroke-width:1.500"/></svg>Flèche : tracé de montée ou de descente</span><b>Tracés ajoutés par Mounty</b>'+(z<C.zAj?'<span>Zoome davantage pour les voir.</span>':'')+`<span><svg width="44" height="10" aria-hidden="true"><path d="M3 5H41" style="stroke:#fff;stroke-width:8"/><path d="M3 5H41" style="stroke:${AJ};stroke-width:3"/></svg>Trace ou couloir d’un topo, trait épais dans la pente raide</span><span><svg width="44" height="18" aria-hidden="true"><rect x="3" y="2" width="38" height="14" rx="6" style="fill:${AJ};fill-opacity:.15;stroke:${AJ};stroke-width:2;stroke-dasharray:3 4"/></svg>Couloir quelque part dans cette zone</span>`;
 if(set.som||set.cab)h+='<b>Touche-les pour ouvrir</b>'+(z<C.zMin?'<span>Zoome davantage pour les voir.</span>':'')+(set.som?`<span><i class="lg km">${PIC}</i>Sommet et ses topos</span><span><i class="lg km kl">${COL}</i>Col et ses topos</span>`:'')+(set.cab?`<span><i class="lg kh">${CAB}</i>Cabane et ses infos</span>`:'');$('mleg').innerHTML=(C.avantLeg?.()||'')+h;
}
function apply(){
 const gris=set.base==='gris';(gris?topoL:grisL).remove();(gris?grisL:topoL).addTo(map);box.classList.toggle('teinte',set.col!=='non');const s=['ski','typ','ris','hau'].includes(set.col)&&C.live;if(s){snowL.addTo(map);snowL.redraw()}else snowL.remove();for(const[k,l]of[['pen',raiL],['ava',avaL]])set.col===k?l.addTo(map):l.remove();slopes();legend();
}
Object.assign(C,{RK,QC,FAM,fond:()=>L.tileLayer(WMTS('farbe','{z}','{x}','{y}'),{detectRetina:true,maxNativeZoom:18,maxZoom:18})});
C.go=(p,z=13)=>{map.setView(p,Math.max(map.getZoom(),z),{animate:false})};
// Neige dominante dans un rayon de m mètres (part de la surface), pour ne pas juger un sommet sur sa seule crête
C.around=async(p,m=500)=>{const at=await raster(),q=map.project(p,11),k=Math.round(m/(40075017*Math.cos(p.lat*Math.PI/180)/(2**11*256))),N={};let n=0;for(let y=-k;y<=k;y++)for(let x=-k;x<=k;x++){if(x*x+y*y>k*k)continue;const d=dec(at(q.x+x,q.y+y));if(d){N[d.t]=(N[d.t]||0)+1;n++}}const[t,c]=Object.entries(N).sort((a,b)=>b[1]-a[1])[0]||[];return t?{t,part:c/n}:null};
C.snowAt=async p=>{const q=map.project(p,11);return dec((await raster())(q.x,q.y))};
async function point(e){ // neige à l'endroit touché
 if(!C.live)return;const p=map.project(e.latlng,11);let v;try{v=dec((await raster())(p.x,p.y))}catch(x){return}if(!v)return;
 const ins=(g,la,lo)=>{let c=false;for(let i=0,j=g.length-2;i<g.length;j=i,i+=2)if(g[i]>la!==g[j]>la&&lo<(g[j+1]-g[i+1])*(la-g[i])/(g[j]-g[i])+g[i+1])c=!c;return c},r=C.live.reg.find(r=>r.g.some(g=>ins(g,e.latlng.lat,e.latlng.lng)));
 C.onPoint({v,r,p:e.latlng,hs:HT[v.h][1],rk:RK[v.rr][1]});
}
C.point=point;C.regAt=(la,lo)=>{const ins=g=>{let c=false;for(let i=0,j=g.length-2;i<g.length;j=i,i+=2)if(g[i]>la!==g[j]>la&&lo<(g[j+1]-g[i+1])*(la-g[i])/(g[j]-g[i])+g[i+1])c=!c;return c};return C.live?.reg.find(r=>r.g.some(ins))};
C.LV=LV;C.legend=legend;C.redraw=()=>{keep();for(const i of $('mpan').querySelectorAll('input'))i.checked=i.type==='radio'?set[i.name]===i.value:set[i.name];apply();points()};
C.routes=()=>(IT??=fetch('../routes.json').then(r=>r.json()));
C.start=async o=>{
 map=o.map;A=o.A;box=$('mapbox');Object.assign(C,{lv95:o.lv95,patch:o.patch,scol:o.scol,SC:o.SC,top:o.top});
 for(const[n,z,e]of[['relief',210,1],['topo',220,1],['snow',300,.62],['pen',310,.62],['reg',350,.8]]){const p=map.createPane(n);p.style.zIndex=z;p.style.opacity=e;p.style.pointerEvents='none';if(n==='snow'||n==='pen')p.classList.add('mul')}
 C.rr=L.canvas({pane:'reg'});{const p=map.createPane('net');p.style.zIndex=360;p.style.pointerEvents='none';netR=L.canvas({pane:'net'})}[topoL,grisL]=['farbe','grau'].map(c=>L.tileLayer(WMTS(c,'{z}','{x}','{y}'),{pane:'topo',detectRetina:true,maxNativeZoom:18,maxZoom:18}));snowL=new Snow({pane:'snow',keepBuffer:1});raiL=new Rai({pane:'pen',keepBuffer:1,src:'raideur_',pal:()=>C.SC.map(v=>v[1])});avaL=new Rai({pane:'pen',keepBuffer:1,src:'ava_',pal:()=>AVA.map(v=>v[0])});for(const k of['iti','aj','dan','but','sta','sor','cam'])G[k]=L.layerGroup().addTo(map);
 const P=$('mpan');for(const i of P.querySelectorAll('input')){if(i.type==='radio')i.checked=set[i.name]===i.value;else i.checked=set[i.name];i.onchange=()=>{set[i.name]=i.type==='radio'?i.value:i.checked;keep();if(i.name==='base'||i.name==='col')apply();else{points();legend()}C.onSet?.()}}
 const far=()=>box.classList.toggle('far',map.getZoom()<9.75);far();map.on('zoomend',()=>{far();legend()});map.on('moveend',()=>{slopes();iti();buts();if(set.dan)points()});map.on('click',async e=>{const a=C.ajAt(e.latlng),h=await C.netAt(e.latlng);h||a.length?C.onRoute(h,a,e.latlng):point(e)});
 new ResizeObserver(()=>map.invalidateSize()).observe($('map'));
 const J=f=>fetch(f).then(r=>{if(!r.ok)throw 0;return r.json()});legend();
 await Promise.all([J('live/live.json').then(v=>{C.live=v}).catch(()=>{C.liveOff=true}),J('sommets.json').then(v=>{C.som=v}).catch(()=>{}),J('cabanes.json').then(v=>{C.cab=v}).catch(()=>{}),J('live/cams.json').then(v=>{C.cams=v}).catch(()=>{})]);apply();points();
};
return C})();
