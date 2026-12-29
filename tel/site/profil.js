// Profil d'un itinéraire dans la fiche : petite carte, coupe en couleurs et curseur. Relief : profils/ (prep_profils.py) ; neige et risque : trame de la carte, au jour choisi.
window.Profil=(K=>{
const $=i=>document.getElementById(i),MO=[['ski','Qualité'],['typ','Neige'],['ris','Risque'],['pen','Pente'],['ava','Avalanche']],W=360,H=150,X0=36,Y0=10,Y1=128,GR='#8d8f94',PLAT='#cfc8ba',HT=['moins de 40 cm','40 à 80 cm','80 à 150 cm','plus de 150 cm'];
const AV=['hors du terrain avalancheux calculé','une grande avalanche peut arriver ici','une avalanche de skieur peut arriver ici','creux où la neige s’entasse','départ d’avalanche possible','pente au-dessus d’une paroi'];
const nf=(v,n=1)=>v.toFixed(n).replace('.',','),r10=v=>Math.round(v/10)*10;
let S=null,F={},mode='ski',carte=null,pt=null,tour=0;try{mode=localStorage.getItem('mounty-tel-profil')||'ski'}catch(e){}if(!MO.some(m=>m[0]===mode))mode='ski';
const fichier=k=>F[k]??=fetch(`profils/${k}.json`).then(r=>{if(!r.ok)throw r.status;return r.json()}).catch(e=>{delete F[k];throw e});
const html=()=>'<h2>À quoi s’attendre</h2><div id="prf"><p class="mu">Chargement du profil…</p></div>';
// Couleur d'un point selon le mode ; mêmes couleurs que la carte
function coul(p){const v=p.v;
 if(mode==='pen')return K.scol(p.s)||PLAT;if(mode==='ava')return p.a?K.AVA[p.a-1][0]:PLAT;if(!v)return'#dcdcdc';
 if(v.t==='none'||v.t==='thin')return GR;return mode==='ski'?K.qual(v.t)[1]:mode==='typ'?K.fam(v.t)[0]:K.RK[v.rr][0]}
const legende=()=>{const s=(c,t)=>`<span><i style="background:${c}"></i>${t}</span>`,vu=new Set(S.P.map(coul)),L=mode==='pen'?[[PLAT,'moins de 30°'],...K.SC.map(v=>[v[1],v[2]])]:mode==='ava'?[[PLAT,'Hors du terrain avalancheux'],...K.AVA]:[...(mode==='ski'?K.QC.map(c=>[c[1],c[2]]):mode==='typ'?K.FAM.slice(0,5):K.RK),[GR,'Pas assez de neige'],['#dcdcdc','Non calculé']];return L.filter(l=>vu.has(l[0])).map(l=>s(l[0],l[1])).join('')};
const X=d=>X0+d/S.D*(W-X0-8),Y=z=>Y1-(z-S.lo)/(S.hi-S.lo)*(Y1-Y0);
function coupe(){const P=S.P;let g='',i=1;
 while(i<P.length){const c=coul(P[i]);let j=i;while(j+1<P.length&&coul(P[j+1])===c)j++;let d=`M${X(P[i-1].d).toFixed(1)} ${Y1}`;for(let k=i-1;k<=j;k++)d+=`L${X(P[k].d).toFixed(1)} ${Y(P[k].z).toFixed(1)}`;g+=`<path d="${d}L${X(P[j].d).toFixed(1)} ${Y1}Z" fill="${c}" stroke="${c}" stroke-width=".7"/>`;i=j+1}
 const e=S.hi-S.lo>1200?400:S.hi-S.lo>500?200:100;let l='';for(let z=Math.ceil(S.lo/e)*e;z<=S.hi;z+=e)l+=`<path d="M${X0} ${Y(z)}H${W-8}" class="gl"/><text x="${X0-4}" y="${Y(z)+4}" text-anchor="end">${z}</text>`;
 return`<svg id="psv" viewBox="0 0 ${W} ${H}" role="img" aria-label="Profil, couleurs : ${MO.find(m=>m[0]===mode)[1].toLowerCase()}">${g}${l}<path d="M${P.map(p=>X(p.d).toFixed(1)+' '+Y(p.z).toFixed(1)).join('L')}" class="cr"/><text x="${X0}" y="${H-4}">${S.raide?'entrée':'départ'}</text><text x="${W-8}" y="${H-4}" text-anchor="end">${nf(S.D)} km</text><g id="pcu"></g></svg>`}
function trace(){ // la ligne sur la petite carte, colorée comme la coupe
 S.lg?.remove();S.lg=L.layerGroup().addTo(carte);L.polyline(S.P.map(p=>p.ll),{color:'#fffaf0',weight:9,interactive:false}).addTo(S.lg);let i=1;while(i<S.P.length){const c=coul(S.P[i]);let j=i;while(j+1<S.P.length&&coul(S.P[j+1])===c)j++;L.polyline(S.P.slice(i-1,j+1).map(p=>p.ll),{color:c,weight:6,interactive:false}).addTo(S.lg);i=j+1}
 L.polyline(S.P.map(p=>p.ll),{color:'#2b2420',weight:1.2,interactive:false}).addTo(S.lg);pt?.remove();pt=L.circleMarker(S.P[0].ll,{radius:8,color:'#2b2420',weight:3,fillColor:'#ffd400',fillOpacity:1,interactive:false}).addTo(carte)}
function curseur(i){const p=S.P[S.i=Math.max(0,Math.min(S.P.length-1,i))],x=X(p.d),y=Y(p.z),v=p.v,neige=v&&v.t!=='none'&&v.t!=='thin',d=Math.abs(p.z-S.P[0].z);
 $('pcu').innerHTML=`<path d="M${x} ${Y0}V${Y1}" class="cl"/><circle cx="${x}" cy="${y}" r="5.500"/>`;pt?.setLatLng(p.ll);$('pra').value=S.i;$('pra').setAttribute('aria-valuetext',`${p.z} mètres`);
 $('pli').innerHTML=`<p><b>${p.z} m</b> à ${nf(p.d)} km ${S.raide?`de l’entrée, ${d} m plus bas`:`du départ${p.z>S.P[0].z?`, ${d} m plus haut`:''}`}</p><p>${!v?'Neige non calculée ici.':`<span class="sn" style="--c:${neige?K.fam(v.t)[0]:GR}">${K.TN[v.t]}</span>${neige?`, qualité ${K.qual(v.t)[2].toLowerCase()}, ${HT[v.h]}`:''}`}</p><p><b>${p.s}°</b>${neige?`, risque ${K.RK[v.rr][1]}`:''}<br>${AV[p.a][0].toUpperCase()+AV[p.a].slice(1)}.</p>`}
function dessine(){$('pco').innerHTML=coupe();$('ple').innerHTML=legende();for(const b of document.querySelectorAll('[data-pmo]'))b.setAttribute('aria-pressed',b.dataset.pmo===mode);if(carte)trace();curseur(S.i)}
// id : s + randonnée ou r + descente ; v : conditions calculées pour la descente (l'emportent sur la trame dans la pente raide elle-même)
async function montre(id,v,TY){
 const moi=++tour,e=$('prf');carte?.remove();carte=pt=null;if(!e)return;let q;try{q=(await fichier(id.slice(1)%128))[id]}catch(x){if(moi===tour)e.innerHTML='<p class="mu">Le profil demande du réseau la première fois.</p>';return}
 if(moi!==tour||!e.isConnected)return;if(!q)return void(e.innerHTML='<p class="mu">Pas de profil : l’emplacement de cette course n’est pas connu.</p>');
 const[c,z,s,a,manque]=q,P=[];let la=0,lo=0,d=0;z.forEach((h,i)=>{la+=c[i*2];lo+=c[i*2+1];const l=[la/1e5,lo/1e5];if(i)d+=L.latLng(P[i-1].ll).distanceTo(l)/1000;P.push({ll:l,d,z:h,s:s[i],a:+a[i]})});
 const raide=id[0]==='r',b=raide&&v?.b,bas=b&&Math.min(...b.map(k=>k[0]))-60;
 await Promise.all(P.map(async p=>{p.v=await K.snowAt(L.latLng(p.ll)).catch(()=>null);if(p.v&&b&&p.z>=bas){const k=b.reduce((m,n)=>Math.abs(n[0]-p.z)<Math.abs(m[0]-p.z)?n:m);p.v={...p.v,t:TY[k[1]],rr:p.s>=35?(v.rr<=.5?0:v.rr<=1?1:v.rr<=1.5?2:3):p.v.rr}}}));
 if(moi!==tour||!e.isConnected)return;const zs=P.map(p=>p.z),garde=S?.id===id?S.i:null;S={id,P,D:d,raide,lo:Math.floor((Math.min(...zs)-20)/50)*50,hi:Math.ceil((Math.max(...zs)+20)/50)*50,i:garde??(raide?0:Math.round(P.length*.6))};
 e.innerHTML=(manque?`<p class="al">Le tracé publié s’arrête environ ${r10(manque)} m plus bas que le but. Le profil et la note ne comptent pas cette dernière partie.</p>`:'')+`<div class="seg pm" role="group" aria-label="Couleurs du profil">${MO.map(m=>`<button type="button" data-pmo="${m[0]}">${m[1]}</button>`).join('')}</div><div id="pca" role="img" aria-label="Tracé sur la carte"></div><div id="pco"></div><input type="range" id="pra" min="0" max="${P.length-1}" step="1" aria-label="Avancer le long de l’itinéraire"><div id="pli"></div><p class="leg" id="ple"></p><p class="mu">${K.jourD()?`Neige et risque du ${K.day(K.jourD(),{day:'numeric',month:'long'})}, à 50 m près. `:''}${raide?'Ligne calculée en suivant la pente depuis l’entrée supposée : ce n’est pas une trace.':'Du départ vers le but, sur le tracé swisstopo.'} Pente moyenne sur 50 m : un passage court peut être plus raide.</p>`;
 carte=L.map('pca',{zoomControl:false,dragging:false,touchZoom:false,scrollWheelZoom:false,doubleClickZoom:false,boxZoom:false,keyboard:false,attributionControl:false,zoomSnap:.25,fadeAnimation:false,zoomAnimation:false});K.fond().addTo(carte);carte.fitBounds(L.latLngBounds(P.map(p=>p.ll)),{padding:[24,24],maxZoom:15.5});dessine()}
const vers=ev=>{const r=$('psv').getBoundingClientRect(),d=((ev.clientX-r.left)/r.width*W-X0)/(W-X0-8)*S.D;curseur(S.P.reduce((m,p,i)=>Math.abs(p.d-d)<Math.abs(S.P[m].d-d)?i:m,0))};let doigt=false;
document.addEventListener('pointerdown',e=>{if(e.target.closest?.('#psv')){doigt=true;vers(e)}});document.addEventListener('pointermove',e=>{if(doigt&&$('psv'))vers(e)});for(const t of['pointerup','pointercancel'])document.addEventListener(t,()=>{doigt=false});
document.addEventListener('input',e=>{if(e.target.id==='pra')curseur(+e.target.value)});
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-pmo]');if(!b||!S)return;mode=b.dataset.pmo;try{localStorage.setItem('mounty-tel-profil',mode)}catch(x){}dessine()});
return{html,montre}})(window.Carte);
