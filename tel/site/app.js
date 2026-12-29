// Mounty sur téléphone : navigation (onglets, volet, pages), listes, fiche et horaire. La carte est dans carte.js, les calculs dans engine.js.
{
let IT_ok=false;const $=i=>document.getElementById(i),K=window.Carte,esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),r10=x=>Math.round(x/10)*10,nf=(x,n=1)=>x.toFixed(n).replace('.',',');
const TY=['none','powder','cold_old','spring','spring_am','wind_slab','wind_affected','wind_crust','sun_crust','wet','rain_crust','old','thin','powder_wind'],NON=['fort','marque','profonde','plus','neuf'];
const NQ={excellent:4,good:3,average:2,poor:1,awful:0},NT=['très mauvaise','mauvaise','moyenne','bonne','excellente'],up=s=>s.replace(/^./,c=>c.toUpperCase()),dj=(s,o={day:'numeric',month:'long'})=>pd(s).toLocaleDateString('fr-CH',{...o,timeZone:'UTC'});
const ui={vue:0,act:'ski',day:0,cotn:0,cot:1,expn:1,exp:2,skn:0,sk:4,scn:0,sc:11,oris:[],inc:true,up:1600,umin:800,ori:[],pts:'',lieu:null,pace:'500',gros:false,keep:null,dep:null};try{Object.assign(ui,JSON.parse(localStorage.getItem('mounty-tel')||'{}'));if(ui.des){ui.pts='raide'}delete ui.des}catch(e){}
ui.day=0; // toujours le premier jour à l'ouverture : c'est celui de la carte
const save=()=>{try{localStorage.setItem('mounty-tel',JSON.stringify(ui))}catch(e){}};
let A=[],R={},S=null,CO=null,MA={m:[],r:{},c:{}},RET=[],IT={},PASS={},EXPO={c:{},b:[]},SKI={},map,des,hot,cur=null,shown=12;
const toast=t=>{$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>$('toast').hidden=true,3500)};
const name=x=>x.n+(x.t?', '+x.t[0].toLowerCase()+x.t.slice(1):''),LI=(x,k=ui.day)=>K.live?.r[x.i]?.[k],ori=x=>x.o?x.o.map(k=>FR[k]).join(', '):x.s?FR[KD[Math.round(x.s.a/45)%8]]:'versant inconnu';
// Fraîcheur : quand la neige a été calculée, d'après quel bulletin, et si le SLF en a publié un plus récent depuis
let neuf=null;const jh=s=>`${K.day(s,{day:'numeric',month:'long'})} à ${K.clock(s)}`,zh=d=>new Date(d).toLocaleString('sv-SE',{timeZone:'Europe/Zurich'});
const majH=()=>{const t=K.live;if(!t)return'<p class="al">La neige et le danger du jour ne se chargent pas. Vérifie le réseau, puis recharge la page.</p>';return(neuf?`<p class="al"><b>Le SLF a publié un bulletin plus récent</b>, le ${jh(neuf)}. Le danger et le risque affichés ici ne le comptent pas encore. <a href="https://whiterisk.ch/fr/conditions">Lire le bulletin</a></p>`:'')+`<p class="mu">Calculé le ${jh(t.at)}, d’après le bulletin du ${jh(t.pub)}.</p>`};
async function bulletin(){ // le SLF publie vers 8 h et 17 h : on ne lui demande que si le bulletin affiché est d'avant la dernière parution attendue
 if(!K.live)return;const n=zh(Date.now()),h=+n.slice(11,13),j=n.slice(0,10),v=zh(Date.now()-864e5).slice(0,10),du=h>=17?j+' 16:30':h>=8?j+' 07:30':v+' 16:30';if(zh(K.live.pub)>=du)return;
 try{const p=(await(await fetch('https://aws.slf.ch/api/bulletin/caaml/fr/geojson')).json()).features[0].properties.publicationTime;if(new Date(p)>new Date(K.live.pub)){neuf=p;pill();if(location.hash==='#ou')ou();if(location.hash==='#cond')cond()}}catch(e){}
}
const days=()=>ui.act==='raide'?K.live?.days||[]:(S?.days||[]).map(d=>d.date);

// ---------- navigation : l'ancre porte la page, le bouton Retour du téléphone fonctionne ----------
const PG={ou:'ou',sortie:'sortie',cond:'cond',couches:'couches',fiche:'fiche'};
function show(){
 let h=location.hash.slice(1);if(!PG[h]||h==='fiche'&&!cur)h='carte';for(const k in PG)$('p-'+k).hidden=k!==h;$('toast').hidden=true;if(h!=='carte')sheet();
 const tab=h==='fiche'?show.tab||'ou':h==='couches'?'carte':h;if(h!=='fiche')show.tab=tab;for(const a of document.querySelectorAll('#tabs a'))a.getAttribute('href')==='#'+tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
 if(h==='ou')ou();if(h==='sortie')sortie();if(h==='cond')cond();if(h==='fiche')fiche();if(h==='carte')map?.invalidateSize();if(h==='couches')etats();
}
const go=h=>{location.hash===('#'+h)?show():location.hash=h};
function sheet(html){const s=$('sheet');s.classList.remove('up');s.hidden=!html;$('app').classList.toggle('big',!!html);hot?.clearLayers();$('sb').innerHTML=html||'';$('sb').scrollTop=0}
K.sheet=h=>sheet(h.replace(/^(<span class="cam".*?<\/span>)?<b>(.*?)<\/b>(<br>)?/s,'<h3>$2</h3>$1'));
{let y=null,m=false;const g=$('grab'),s=$('sheet');g.onpointerdown=e=>{y=e.clientY;m=false;g.setPointerCapture(e.pointerId)};g.onpointerup=e=>{const d=e.clientY-y;y=null;if(Math.abs(d)>25){m=true;if(d<0)s.classList.add('up');else if(s.classList.contains('up'))s.classList.remove('up');else sheet()}};g.onclick=()=>{if(!m)s.classList.toggle('up');m=false}}

// ---------- décision et textes communs ----------
function verdict(x,k=ui.day){ // même règle que l'outil pente raide
 const v=LI(x,k);if(!v||!v.l)return{c:'un',t:'Neige ou danger non calculés ici',p:'Lis le bulletin du SLF ou de Météo-France avant de décider.'};
 const dp=DP(v),a=x.s?.a??0,f=!v.c?4:adf(a,0)<=67.5?1:adf(a,180)<=45?3:2,rr=Math.max(dp/(f*3),v.rr),q=risk(dp,rr,v),t=nf(rr,rr<1?2:1);
 return{rr,q,no:NON.includes(q),...{fort:['no','Non : danger fort','Aucune pente raide en danger 4 ou 5.'],marque:['no','Non : danger marqué','La méthode demande de rester sous 40° en danger 3.'],profonde:['no','Non : couche fragile ancienne','Elle ne se voit pas depuis la surface. Reste sous 30°.'],plus:['no','Non : danger 2+',`Pas de marge à cette raideur (risque ${t}).`],neuf:['no','Non : trop de neige ou de vent récents',`Risque ${t}, bien au-dessus de ta limite de 1.`],cond:['mid','Au-dessus de ta limite',`Risque ${t} pour une limite de 1. Seulement si tous les points clés sont bons sur place ; un seul doute, demi-tour.`],mid:['mid','Acceptable, sans marge',`Risque ${t} pour une limite de 1. Vérifie chaque point clé sur place.`],go:['go','Le bulletin ne s’y oppose pas',`Risque ${t} pour une limite de 1. La neige et la chute restent à juger sur place.`]}[q].reduce((o,s,i)=>({...o,['ctp'[i]]:s}),{})};
}
const snow=v=>v?`<span class="sn" style="--c:${K.fam(v.t)[0]}">${esc(K.TN[v.t])}</span>`:'Neige non calculée';
const demi=q=>q.good+(q.mid||0)/2; // une neige moyenne (soufflée, regel) compte pour moitié, mais ne suffit jamais à elle seule pour « Bon »
const part=q=>`${q.good} % de bonne neige${q.mid>=10?`, ${q.mid} % de moyenne`:''}`;
// Deux questions à part : comment est la neige là où il y en a, et où elle commence. La note vient de la neige, puis baisse si on ne skie qu'une partie de la montée.
const NC={powder:'poudreuse',powder_wind:'poudreuse ventée',cold_old:'neige froide',spring:'neige de printemps',spring_am:'regel dur',wind_slab:'neige soufflée',wind_affected:'neige ventée',wind_crust:'neige ventée dure',sun_crust:'croûte regelée',wet:'neige lourde',rain_crust:'croûte de pluie',old:'neige ancienne'};
const haut=q=>Math.max(q.zMax,q.talt||0),aski=q=>q.zs==null?0:haut(q)-q.zs,apied=q=>q.dplus-aski(q),r50=v=>Math.round(v/50)*50;
const nature=q=>q.nat==null?part(q):q.zs==null?'pas assez de neige':q.nat.split(' ').map(t=>NC[t]||t).join(' et ').replace('poudreuse et poudreuse ventée','poudreuse, ventée par endroits').replace('poudreuse ventée et poudreuse','poudreuse, ventée par endroits');
// Passage du tracé que la carte (tous les 50 m) met au-dessus de la limite alors que la note de la course reste dessous : [mètres, altitude], écrit par live.py
const sauf=q=>q.rrMax<=1&&K.live?.px?.[q.id]?.[(K.live.jours||[]).indexOf(S?.days[ui.day]?.date)]||null;
const depuis=q=>q.nat==null||q.zs==null?'':apied(q)<50?'Neige dès le départ':`Neige dès ${r50(q.zs)} m environ : ${r50(apied(q))} m à pied, ${r50(aski(q))} m à ski`;
const NOTES=[['Très bon','#1d4ed8'],['Bon','#3b9ee6'],['Moyen','#c8b68c'],['Médiocre','#7a4f33']];
const palier=q=>{const v=q.nat==null?q:{good:q.gs,mid:q.ms},d=demi(v),n=d>=70&&v.good>=50?0:d>=50&&v.good>=30?1:d>=30?2:3,p=q.dplus?aski(q)/q.dplus:1;return q.nat==null?n:q.zs==null||aski(q)<300?3:Math.max(n,p<.5?2:p<.75?1:0)};
const noteT=t=>K.Q[t]>=2.5?0:K.Q[t]>=2?1:K.Q[t]>=1.25?2:3,neigeH=(n,t,s)=>`<div class="ng" style="--c:${n?n[1]:'#8d8f94'}"><small>Neige</small><b>${n?n[0]+' : '+esc(t):esc(up(t))}</b>${s}</div>`;
const good=q=>q.ko?['Déconseillé','#c8371e']:q.rrMax>1||q.expoMax>2?['Risque trop élevé','#c8371e']:NOTES[palier(q)];
const ou1=(p,m)=>[...new Set([K.regAt(...p)?.n,MA.m[m]?.[0]].filter(Boolean))].map(esc).join(', ');
const row=(id,t,h,s,x='')=>`<button type="button" class="it" data-o="${id}"><b>${t}</b><strong>${esc(h)}</strong><i aria-hidden="true">›</i><small>${s}${x?'<br>'+x:''}</small></button>`;
const rowR=x=>{const v=LI(x),d=verdict(x);return row('r'+x.i,RT[x.r],name(x),`${x.e?'E'+x.e+' · ':''}+${r10(climb(x).u)} m · ${esc(ori(x))}<br>${ou1(x.p,MA.r[x.i])}`,(v?snow(v)+'<br>':'')+(d.no?`<span class="no">${d.t}</span>`:d.t))};
const infoS=q=>{const v=versS(q.id),c=cotT(q.id),L=[c?'ski '+c:cotOn()&&'cotation à ski inconnue',v.length?'versant'+(v.length>1?'s ':' ')+roseT(v):ui.oris.length&&'versant inconnu'].filter(Boolean);return L.length?'<br>'+up(L.join(' · ')):''};
const rowS=(q,t)=>{const g=good(q);return row('s'+q.id,esc(q.diff||'?'),t||q.tgt+(q.talt?', '+q.talt+' m':''),`+${r10(q.dplus)} m · risque ${nf(q.rrMax,2)}${sauf(q)?`, plus de 1 vers ${r50(sauf(q)[1])} m`:''}${q.hut?' · depuis une cabane':''}<br>${q.p?ou1(q.p,q.m):esc(q.region||'')}${infoS(q)}`,`<span class="sn" style="--c:${g[1]}">${g[0]}${q.ko?' : '+esc(q.ko[0]):', '+nature(q)}</span>${depuis(q)?`<br>${depuis(q)}`:''}`)};
// Courses du Club alpin du jour choisi, les meilleures d'abord. courses.json les note toutes ; sans lui, les 60 premières du résumé.
const POOL={},HUTTE=/h(ü|ue)tte|cabane|capanna|rifugio|biwak|bivacco|bivouac|refuge/i;
function pool(){
 const d=S?.days[ui.day];if(!d)return[];const k=CO?CO.days.indexOf(d.date):-1;if(k<0)return d.pool;if(POOL[k])return POOL[k];const L=[],P=new Map(d.pool.map(q=>[q.id,q]));
 for(const id in CO.c){const r=IT[id],c=CO.c[id],v=c[2+k];if(!r||!v)continue;const e=CO.sect[k][v[4]],o=P.get(+id),g=r[6][0];r.b4??=r[6].flat().reduce((b,x,i)=>{const j=i%2;b[j]=Math.min(b[j],x);b[j+2]=Math.max(b[j+2],x);return b},[99,99,-99,-99]);
  L.push({id:+id,name:r[1],diff:r[2],tgt:r[3],talt:r[4],url:r[5],bb:r.b4,p:g.slice(-2),m:MA.c[id],dplus:c[0],zMax:c[1],good:v[0],mid:v[1],rrMax:v[2],expoMax:v[3],total:v[5],gs:v[6],ms:v[7],zs:v[8],nat:v[9],ko:e?.d,warn:e?.w||[],timing:e?.h||o?.timing||'',hut:HUTTE.test(r[1])})}
 return POOL[k]=L.map(q=>[noteS(q),q]).sort((a,b)=>a[0]-b[0]||b[1].total-a[1].total).map(v=>v[1]);
}
const seg=(n,L,v)=>`<div class="seg" role="group">${L.map(([k,t])=>`<button type="button" data-${n}="${k}" aria-pressed="${String(k)===String(v)}">${t}</button>`).join('')}</div>`;
// La pente raide n'est calculée que pour les premiers jours : retour au premier, carte comprise, en le disant
const borne=(L=days())=>{if(!L.length||ui.day<L.length)return;ui.day=0;toast(`La pente raide est calculée jusqu’au ${dj(L.at(-1))}. Retour au ${dj(L[0])}.`);jourC()};
const dayseg=()=>{const L=days();return seg('day',L.map((d,i)=>[i,up(dj(d,{weekday:'short',day:'numeric'}))]),ui.day)};

// Une liste ouverte sur la carte dit son jour, et prévient si la couleur de la carte en montre un autre
let refaire=null;
const jourH=()=>{const L=(S?.days||[]).map(d=>d.date),d=L[ui.day],c=K.jourD();return L.length?seg('day',L.map((d,i)=>[i,up(dj(d,{weekday:'short',day:'numeric'}))]),ui.day)+(c&&d&&d!==c&&!['non','pen','ava'].includes(K.set.col)?`<p class="al">La couleur de la carte montre le ${dj(c)}. Les courses ci-dessous sont notées pour le ${dj(d)}.</p>`:''):''};
// ---------- Où aller ----------
// Randonnées : versants skiés et cotation à ski (ski.json). La plus haute des cotations trouvées compte pour le filtre. Sans information : la course reste, sauf si on décoche « inc ».
const RC=['1.1','1.2','1.3','2.1','2.2','2.3','3.1','3.2','3.3','4.1','4.2','4.3'],coteS=id=>{const c=SKI[id]?.[2];if(!c)return null;const i=RC.indexOf(c);return i<0?11:i},versS=id=>(SKI[id]?.[0]||'').split(' ').filter(Boolean);
const cotOn=()=>ui.scn>0||ui.sc<11,infoOn=()=>cotOn()||!!ui.oris.length,sansInfo=q=>cotOn()&&coteS(q.id)==null||!!ui.oris.length&&!versS(q.id).length;
const passI=q=>{const c=coteS(q.id),v=versS(q.id);if(cotOn()&&c!=null&&(c<ui.scn||c>ui.sc))return false;if(ui.oris.length&&v.length&&!v.some(k=>ui.oris.includes(k)))return false;return ui.inc||!sansInfo(q)};
const roseT=L=>L.join(', ').replace(/W/g,'O'),cotT=id=>SKI[id]?.[1]?de(SKI[id][1],SKI[id][2]):'';
// filtres à deux bornes : clé → [borne basse, borne haute, min, max, pas, écart minimal, titre, texte]
const CD=['F','PD','AD','D','TD'],cd=q=>{const i=CD.indexOf((q.diff||'').replace(/[+-]/g,''));return i<0?null:i},de=(a,b,u='')=>a===b?a+u:a+' à '+b+u;
const BO={cot:['cotn','cot',0,7,1,0,'Cotation',(a,b)=>`${de(RT[a],RT[b])}, vers ${de(RS[a],RS[b],'°')}`],exp:['expn','exp',1,4,1,0,'Exposition',(a,b)=>de('E'+a,'E'+b)],sc:['scn','sc',0,11,1,0,'Cotation à ski',(a,b)=>a===0&&b===11?'toutes':de(RC[a],RC[b])],sk:['skn','sk',0,4,1,0,'Difficulté du Club alpin',(a,b)=>de(CD[a],CD[b])],up:['umin','up',0,2400,100,100,'Montée',(a,b)=>de(a,b,' m')]};
const bo=k=>{const[l,h,,,,,,f]=BO[k];return f(ui[l],ui[h])},cote=k=>{const[l,h,a,b]=BO[k],p=v=>(v-a)/(b-a)*100;return`--a:${p(ui[l])}%;--b:${p(ui[h])}%`};
const duo=k=>{const[l,h,a,b,s,,t]=BO[k],i=(q,w)=>`<input type="range" class="${w}" data-duo="${k}" data-q="${q}" min="${a}" max="${b}" step="${s}" value="${ui[q]}" aria-label="${t}, ${w==='lo'?'au moins':'au plus'}">`;return`<div class="rg"><span>${t} <b id="v-${k}">${bo(k)}</b></span><div class="duo" id="d-${k}" style="${cote(k)}">${i(l,'lo')}${i(h,'hi')}</div></div>`};
const resume=()=>ui.act==='raide'?`${de(RT[ui.cotn],RT[ui.cot])}, ${de('E'+ui.expn,'E'+ui.exp)}, ${bo('up')}${ui.ori.length?', '+ui.ori.join(' ').replace(/W/g,'O'):''}`:`${cotOn()?'ski '+bo('sc')+', ':''}${bo('sk')}, ${bo('up')}${ui.oris.length?', '+ui.oris.join(' ').replace(/W/g,'O'):''}`;
const passS=q=>{const c=cd(q);return q.dplus>=ui.umin&&q.dplus<=ui.up&&(c==null?ui.skn===0&&ui.sk===4:c>=ui.skn&&c<=ui.sk)&&passI(q)};
const pass=x=>x.r>=ui.cotn&&x.r<=ui.cot&&(x.e==null?ui.expn===1&&ui.exp===4:x.e>=ui.expn&&x.e<=ui.exp)&&climb(x).u<=ui.up&&climb(x).u>=ui.umin&&(!ui.ori.length||(x.o||[]).some(k=>ui.ori.includes(k)));
function rank(x){const v=LI(x);if(!v)return-9;const d=verdict(x),q=v.b?v.b.reduce((a,b)=>a+K.Q[TY[b[1]]],0)/v.b.length:K.Q[v.t];return q-(d.no?3:d.q==='cond'?.7:0)+Math.min(1,Math.log((x.q||0)+1)/4)-(v.t==='none'?3:0)}
const lieux=()=>typeof ui.lieu==='number'?MA.m[ui.lieu]?.[0]||'':ui.lieu==='carte'?'zone de la carte':'';
const dedans=(p,m)=>ui.lieu==null||(ui.lieu==='carte'?map.getBounds().contains(p):m===ui.lieu);
const posX=x=>x.s?.p||x.p,posQ=q=>q.p||[(q.bb[0]+q.bb[2])/2,(q.bb[1]+q.bb[3])/2];
function reglages(){
 const raide=ui.act==='raide',ORI=raide?ui.ori:ui.oris,rose=KD.map((k,j)=>{const p=(a,r)=>[66+r*Math.sin(a*rad),66-r*Math.cos(a*rad)].map(v=>v.toFixed(1)).join(' '),a=j*45;return`<path d="M${p(a-22.5,18)}L${p(a-22.5,64)}A64 64 0 0 1 ${p(a+22.5,64)}L${p(a+22.5,18)}Z" data-ori="${k}" role="checkbox" tabindex="0" aria-checked="${ORI.includes(k)}" aria-label="${FR[k]}"/><text x="${p(a,44).split(' ')[0]}" y="${+p(a,44).split(' ')[1]+5}" text-anchor="middle">${k.replace('W','O')}</text>`}).join('');
 return`${ui.act==='raide'?duo('cot')+duo('exp'):duo('sc')+duo('sk')}${duo('up')}
 <div class="rose"><svg viewBox="0 0 132 132" role="group" aria-label="Versants">${rose}</svg><p class="mu">Touche les versants voulus. Aucun choisi : tous.</p></div>${raide?'':`<label class="ly" id="incl"><span>Garder les courses sans information<small id="inct"></small></span><input class="sw" type="checkbox" id="inc"${ui.inc?' checked':''}></label>`}`;
}
// L'interrupteur n'agit que si la cotation ou les versants sont réglés : gris sinon, avec la raison
function inclus(){const l=$('incl');if(!l)return;const on=infoOn(),i=ui.inc,n=on?(ui.inc=true,pool().filter(q=>passS(q)&&sansInfo(q)).length):0;ui.inc=i;const agit=n>0,quoi=[cotOn()&&'la cotation',ui.oris.length&&'le versant'].filter(Boolean).join(' ou ');l.classList.toggle('gris',!agit);$('inc').disabled=!agit;$('inct').textContent=agit?`${n} course${n>1?'s':''} dont on ne connaît pas ${quoi}`:on?'Sans effet ici : l’information est connue pour toutes les courses':'Sans effet tant que la cotation à ski et les versants ne sont pas réglés'}
const filters=()=>`<details class="fl"${filters.on?' open':''}><summary>Filtres <span>${resume()}</span></summary><div>${reglages()}</div></details>`;
// Petite carte : un massif se touche pour le choisir. Couleur : les trois meilleures courses du massif ; chiffre : courses selon les filtres.
const GQ=[['Très bon','#1d4ed8'],['Bon','#3b9ee6'],['Moyen','#c8b68c'],['Médiocre','#7a4f33'],['Déconseillé','#c8371e']],XY=(la,lo)=>[(lo-5.92)*69,(47.32-la)*100].map(v=>+v.toFixed(1));
const noteR=x=>{const v=LI(x);if(!v)return null;return verdict(x).no?4:noteT(v.t)},noteS=q=>{const i=GQ.findIndex(g=>g[1]===good(q)[1]);return i<0?4:i};
function mini(L){ // L : résultat de trouve(), tous lieux confondus
 const G=MA.m.map(()=>[]);for(const[m,,n]of L)G[m]?.push(n);const b=map.getBounds(),[x0,y0]=XY(b.getNorth(),b.getWest()),[x1,y1]=XY(b.getSouth(),b.getEast());
 $('mm').innerHTML=`<svg viewBox="0 0 326 158" role="group" aria-label="Choisir un massif">${MA.m.map((m,i)=>{const N=G[i].filter(n=>n!=null).sort((a,b)=>a-b).slice(0,3),q=N.length?Math.round(N.reduce((a,b)=>a+b,0)/N.length):null;return`<path d="${m[1].map(g=>'M'+[...Array(g.length/2)].map((_,j)=>XY(g[j*2],g[j*2+1]).join(' ')).join('L')+'Z').join('')}" data-m="${i}" role="button" tabindex="0" aria-pressed="${ui.lieu===i}" aria-label="${esc(m[0])}, ${G[i].length} course${G[i].length>1?'s':''}${q!=null?', '+GQ[q][0].toLowerCase():''}" class="${G[i].length?'':'v'}" style="fill:${!G[i].length?'':q==null?'#8d95a0':GQ[q][1]}"/>`}).join('')}${typeof ui.lieu==='number'&&MA.m[ui.lieu]?`<path class="ch1" d="${MA.m[ui.lieu][1].map(g=>'M'+[...Array(g.length/2)].map((_,j)=>XY(g[j*2],g[j*2+1]).join(' ')).join('L')+'Z').join('')}"/>`:''}${ui.lieu==='carte'?`<rect class="ch1" x="${x0}" y="${y0}" width="${x1-x0}" height="${y1-y0}"/>`:''}${MA.m.map((m,i)=>{const[x,y]=XY(...m[2]);return G[i].length?`<text x="${x}" y="${y+4}" text-anchor="middle">${G[i].length}</text>`:''}).join('')}</svg>`;
}
function trouve(){ // courses selon les filtres : [massif, position, note, course], les meilleures d'abord
 return ui.act==='raide'?A.filter(pass).map(x=>[rank(x),x]).sort((a,b)=>b[0]-a[0]).map(([,x])=>[MA.r[x.i],posX(x),noteR(x),x]):pool().filter(passS).sort((a,b)=>sansInfo(a)-sansInfo(b)).map(q=>[q.m,posQ(q),noteS(q),q]); // sans information : après les autres
}
function results(){
 const el=$('res');if(!el||!map)return;const raide=ui.act==='raide',T=trouve(),L=T.filter(t=>dedans(t[1],t[0])).map(t=>t[3]),n=L.length,si=raide?0:L.filter(sansInfo).length,mot=(raide?'descente':'course')+(n>1?'s':'');if(MA.m.length)mini(T);
 const vide=!days().length||(raide?!K.live:!pool().length);
 if(vide)return void(el.innerHTML=`<p class="al"><b>Les ${raide?'conditions':'notes'} ${days().length?'de ce jour':'du jour'} ne se chargent pas.</b> Ce ne sont pas tes filtres. Vérifie le réseau, puis recharge la page.</p><p><button class="b" style="width:100%" type="button" id="recharge">Recharger</button></p>`);
 el.innerHTML=(!raide&&IT_ok&&!CO?'<p class="al">Liste réduite : seules les 60 meilleures courses se chargent pour le moment.</p>':'')+(n?`<div class="tete"><p><b>${n} ${mot}</b>, triées par note${si?`<br>${n-si} avec l’information, puis ${si} sans`:''}<br>${ui.lieu==null?'Suisse et abords':esc(up(lieux()))}</p><button class="b" type="button" id="surcarte">Voir sur la carte</button></div>`:`<p>${T.length&&ui.lieu!=null?`Rien ici avec ces filtres, mais ${T.length} ailleurs.</p><p><button class="b" style="width:100%" type="button" data-lieu="">Chercher partout</button>`:'Rien avec ces filtres. Élargis la montée'+(raide?', la cotation, l’exposition ou les versants.':', la cotation ou les versants.')}</p>`)+L.slice(0,shown).map(raide?rowR:q=>rowS(q)).join('')+(n>shown?'<p><button class="b" style="width:100%" type="button" id="more">En voir plus</button></p>':'');
}
function ou(){
 $('oub').innerHTML=seg('act',[['ski','Randonnée'],['raide','Pente raide']],ui.act)+dayseg()+majH()+filters()+`<h2>Où ?</h2>${seg('lieu',[['','Partout'],['carte','Zone de la carte']],ui.lieu??'')}<div id="mm"></div><p class="mu leg">${GQ.map(g=>`<span><i style="background:${g[1]}"></i>${g[0]}</span>`).join('')}${ui.act==='raide'?'<span><i style="background:#8d95a0"></i>Non calculé</span>':''}</p><p class="mu">Touche un massif. Chiffre : nombre de courses. Couleur : ses trois meilleures.${ui.act==='raide'?'':' La note juge la neige là où il y en a, puis baisse si une bonne part de la montée se fait à pied.'}</p><div id="res"></div>`;results();inclus();
}
// Les mêmes filtres, au-dessus de la carte : les points changent pendant le réglage
function filt(){
 if(!ui.pts)montre(ui.act);const y=$('sb').scrollTop;$('oub').innerHTML='';sheet(`<h2>Courses sur la carte</h2>${seg('pts',[['ski','Randonnée'],['raide','Pente raide'],['','Aucune']],ui.pts)}${dayseg()}<p id="nb"></p>${reglages()}<p><button class="b p" style="width:100%" type="button" id="liste">Voir la liste de cette zone</button></p>`);$('sb').scrollTop=y;compte();inclus();
}
function compte(){const e=$('nb');if(!e)return;const T=trouve(),b=map.getBounds(),n=T.filter(t=>b.contains(t[1])).length;e.innerHTML=`<b>${n}</b> dans la zone affichée, ${T.length} en tout`}
function montre(t){ui.pts=t;if(t)ui.act=t;borne();save();dots();K.legend();chrome()}

// ---------- fiche ----------
function near(p){const c=K.cams.map(c=>[km(p,c.p),c]).filter(v=>v[0]<20).sort((a,b)=>a[0]-b[0]).slice(0,3);return c.length?`<h2>Webcams proches</h2><div class="cams">${c.map(([d,c])=>`<div>${K.camPic(c)}${K.camCap(c,'à '+Math.round(d)+' km')}</div>`).join('')}</div>`:''}
const AV={danger_sign:'signes de danger',recent_avalanche:'avalanche récente',natural_avalanche:'départ spontané',accidental_avalanche:'avalanche déclenchée par un skieur'},VS=[['r0','encore valable'],['r1','a pu changer'],['r2','dépassé'],['r3','évolution inconnue']],nt=o=>NQ[o.q]??NQ[o.c];
// Retours utiles à la pente x (raide) ou autour du point p ; chacun est vieilli par la météo mesurée depuis, et pesé par sa ressemblance.
function terrain(p,x){
 const L=[];for(const o of RET){if(nt(o)==null&&!o.u&&!o.a?.length)continue;const own=!!x&&!!o.r?.includes(x.i),g=Terrain.age(o.d),d=km(p,o.p),si=own?1:x?Terrain.sim(x,o):d<12?Math.exp(-d/8):0;if(!own&&(si<.03||g>14))continue;const v=Terrain.valid(x||{i:'o'+(o.i||o.k),p:o.p,z:o.z||1800},o.d);L.push({o,own,si,g,d,v,w:si*v.f})}
 L.sort((a,b)=>b.w-a.w||b.si-a.si);const T=L.filter(l=>l.w>=.04&&l.v.s!==2&&nt(l.o)!=null).slice(0,8),W=T.reduce((s,l)=>s+l.w,0),q=W?T.reduce((s,l)=>s+l.w*nt(l.o),0)/W:null,top=L.filter(l=>l.w>.004).slice(0,4),own=L.filter(l=>l.own).sort((a,b)=>a.g-b.g)[0];if(own&&!top.includes(own))top.push(own);
 const c=x&&LI(x,0),e=c&&c.t!=='none'?K.Q[c.t]:null,sur=W>=.25&&T.reduce((s,l)=>s+(l.v.s===0?l.w:0),0)>=.15;return{top,q,n:T.length,ok:W>=.25,dis:!sur||e==null?0:q>=2.75&&e<=1.25?1:q<=1.4&&e>=1.75?-1:0,t:c?.t};
}
function retours(p,x){
 const f=terrain(p,x),C=K.live?.cal,src=o=>o.k?`<a href="https://skitour.fr/sorties/${encodeURIComponent(o.k)}">Skitour${o.au?', '+esc(o.au):''}</a>`:`<a href="https://www.camptocamp.org/outings/${o.i}">Camptocamp</a>`;
 return'<h2>Retours de terrain</h2>'+(!RET.length?'<p>Les retours ne se chargent pas.</p>':!f.top.length?'<p>Aucun retour récent assez proche.</p>':(x?`<p>${f.ok?`Neige <b>${NT[Math.round(f.q)]}</b> d’après ${f.n} retour${f.n>1?'s':''} encore utile${f.n>1?'s':''}, ici et sur des pentes semblables.`:'Aucun retour assez récent et assez semblable pour juger la neige d’aujourd’hui.'}</p>`:'')
 +(f.dis?`<p class="al"><b>Le calcul et le terrain se contredisent.</b> Mounty calcule « ${esc(K.TN[f.t].toLowerCase())} », des skieurs ont trouvé une neige ${NT[Math.round(f.q)]}. À vérifier sur place.${f.dis>0?' Une bonne neige ne dit rien du risque d’avalanche.':''}</p>`:'')
 +`<ul class="ps">${f.top.map(({o,own,si,d,g,v})=>`<li><b>${g===0?'auj.':g+' j'}</b><span><strong>${esc(o.t)}</strong> <em class="${VS[v.s][0]}">${VS[v.s][1]}</em><br>${own?'Ce tracé':(x&&si>=.5?'Très semblable, à ':'À ')+Math.max(1,Math.round(d))+' km'} : ${o.q?'neige '+NT[NQ[o.q]]:o.c?'conditions '+NT[NQ[o.c]]+'s':'pas de note de neige'}${o.u?`, skis aux pieds dès ${o.u} m`:''}.${o.a?.length?` <span class="no">${esc(up(o.a.map(k=>AV[k]||'signes d’avalanche').join(', ')))}.</span>`:''} ${src(o)}<small>${g===0?'Retour du jour':(/^(plus|pas)/.test(v.R[0])?'':'Depuis : ')+esc(v.R.join(', '))}.</small></span></li>`).join('')}</ul>`)
 +(x?mesures(x):'')+(C?.n?`<p class="mu">Justesse du calcul de neige : ${C.n} retours comparés, ${Math.round(C.reussite*100)} % à un cran près${C.n<60?'. C’est encore trop peu pour en tirer une règle':''}.</p>`:'');
}
function mesures(x){ // météo mesurée depuis 7 jours, ramenée à l'altitude de la pente
 const E=Terrain.evol(x);if(!E)return'';const D=[];for(const b of E.B){const l=D.at(-1);if(l&&+l.d===+b.d)l.b.push(b);else D.push({d:b.d,b:[b]})}
 return`<details class="fl"><summary>Météo mesurée<span>7 jours, vers ${r10(x.s?.z||x.z)} m</span></summary><div><ul class="ps">${D.reverse().map(({d,b})=>{const n=Math.round(b.reduce((s,c)=>s+c.n,0)),w=b.reduce((a,c)=>(c.w??-1)>(a.w??-1)?c:a),h=b.reduce((s,c)=>s+c.h,0),T=b.map(c=>c.hi).filter(t=>t<90),e=Math.max(...b.map(c=>c.e)),c=[n>=5&&'neige nouvelle',h>=2&&'neige déplacée par le vent',e>220?'neige humide':e>60&&'surface ramollie'].filter(Boolean);return`<li><b style="font-size:15px">${up(d.toLocaleDateString('fr-CH',{weekday:'short',day:'numeric',timeZone:'UTC'}))}</b><span>${n} cm de neige, ${w.w==null?'vent inconnu':'vent '+w.w+' km/h'}${T.length?', '+Math.round(Math.max(...T))+' °C au plus':''}${c.length?`<br><strong>${up(c.join(', '))}</strong>`:''}</span></li>`}).join('')}</ul><p class="mu">Stations SLF les plus proches${E.wi?`, vent à ${esc(E.wi)}`:''}. L’effet sur la surface est calculé pour ce versant.</p></div></details>`;
}
function cles(x,v,d){ // points clés : seulement quand la pente n'est pas déjà exclue
 if(d.c==='no')return'';const k=Terrain.points(x,v,cur.date,planR);
 return(d.q==='cond'?`<h2>Tes deux plans</h2><dl class="pl"><dt>Plan A</dt><dd>La pente, si le bulletin de la veille reste à 2 au plus et si tous les points clés sont bons.</dd><dt>Plan B</dt><dd>La même montée, puis demi-tour avant la partie raide et retour par la trace de montée. Prépare aussi une course sous 30°, au cas où le danger passe à 2+.</dd><dt>Demi-tour</dt><dd>${k.foot?`Au pied de la pente, vers ${k.foot} m, si tu montes par là. `:''}Sinon avant l’entrée, vers ${k.top} m${k.P?.ty==='printemps'?`, et avant ${hm(k.P.top)}`:''}. On décide là, à deux.</dd></dl>`:'')
 +`<h2>Le danger à chercher</h2>${k.T.map(t=>`<p>${t}</p>`).join('')}<h2>Points clés</h2><p class="mu">${esc(k.note)} La montée n’est pas analysée : regarde-la sur la carte des pentes.</p>${k.K.map((q,i)=>`<details class="fl pc"><summary><b>${i+1}</b>${esc(q[0])}</summary><div><dl class="pl"><dt>Vérifier</dt><dd>${esc(q[1])}</dd><dt>Passer</dt><dd>${esc(q[2])}</dd><dt class="no">Renoncer si</dt><dd>${esc(q[3])}</dd></dl></div></details>`).join('')}
 <p class="al"><b>Signaux d’arrêt, partout :</b> un « whoumf », une fissure qui part des skis, une avalanche récente dans la même orientation, du vent qui transporte de la neige. Un seul suffit.</p><p class="mu">S’espacer charge moins la neige et permet à l’autre de porter secours. Cela n’empêche ni le premier de déclencher, ni la chute sur neige dure.${d.q==='cond'?' Le risque affiché en tient déjà compte.':''}</p>`;
}
const acts=(id,u,src)=>`<div class="act"><button class="b p" type="button" data-keep="${id}">${ui.keep===id?'Retirer':'Garder'}</button><button class="b" type="button" id="see">Voir la carte</button><a class="b" href="${esc(u)}">${src}</a></div>`;
function band(S0,w,dep,top){const X=h=>Math.max(0,Math.min(100,h/24*100)),i=(c,a,b)=>a==null||b==null?'':`<i class="${c}" style="left:${X(a)}%;width:${X(b)-X(a)}%"></i>`;return`<div class="day" aria-hidden="true">${i('j',S0.up,S0.dn)}${i('s',S0.on,S0.off)}${w?i('w',w[0],w[1]):''}<i class="t" style="left:${X(dep)}%"></i><i class="t" style="left:${X(top)}%"></i></div><div class="hx"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>24 h</span></div>`}
function planR(x,d){ // poudreuse au soleil : descendre avant qu'elle chauffe, jamais une fenêtre de moquette
 const P=plan(x,d),v=LI(x);if(!P||!v||!['powder','powder_wind','cold_old'].includes(v.t)||P.ty==='froid'||P.S.on==null)return P;
 const a=P.S.up+1,b=Math.max(a+.5,P.S.P.find(p=>p.cu>=.9)?.h??P.S.dn-2),t=P.k.app+P.k.up,dep=Math.max(3,a-t-.25);return{...P,a,b,dep,frais:true};
}
function horR(){ // horaire d'une pente raide, recalculé quand on bouge le départ
 const x=cur.x,P=planR(x,pd(cur.date));if(!P)return'<p>Pente non placée sur le relief : pas d’horaire calculé.</p>';const dep=ui.dep??Math.round(P.dep*12)/12,foot=dep+P.k.app,top=foot+P.k.up+0,v=LI(x),S0=P.S,ok=top+.25<=P.b,early=top<P.a-.3;
 const at=h=>S0.P.reduce((a,b)=>Math.abs(b.h-h)<Math.abs(a.h-h)?b:a),sun=h=>at(h).w<.05?'à l’ombre':at(h).w<.4?'soleil faible':'au soleil',b=v?.b||[];
 return band(S0,[P.a,P.b],dep,top+.25)+`<p class="mu">Bleu clair : jour. Jaune : soleil dans la pente. Cadre vert : fenêtre conseillée. Traits roses : ton départ et ton début de descente.</p>
 <ul class="ps"><li><b>${hm(dep)}</b><span>Départ${x.ac?', '+esc(x.ac[0]):''}</span></li><li><b>${hm(foot)}</b><span>Pied de la pente, ${sun(foot)}</span></li><li><b>${hm(top)}</b><span>En haut, ${sun(top)}${b[0]?'<br>'+snow({t:TY[b[0][1]]}):''}</span></li><li><b>${hm(P.b)}</b><span>Heure limite pour être sorti de la pente</span></li></ul>
 <p>${ok?early?'Tu arrives avant la fenêtre conseillée : attends en haut ou pars plus tard.':'Ton horaire tient dans la fenêtre conseillée.':'<span class="no">Trop tard : pars plus tôt, ou choisis une autre pente.</span>'} ${S0.on==null?'Le soleil n’atteint pas la pente ce jour-là.':`Soleil dans la pente de ${hm(S0.on)} à ${hm(S0.off)}, par ciel clair.`}${P.frais?' Neige fraîche au soleil : elle s’alourdit et peut partir. La fenêtre s’arrête avant.':''}</p>`;
}
const len=q=>{const g=IT[q.id]?.[6];if(!g)return null;let s=0;for(const l of g)for(let i=2;i<l.length;i+=2)s+=km([l[i-2],l[i-1]],[l[i],l[i+1]]);return s};
function horS(){ // randonnée : durée selon Munter, distance comprise
 const q=cur.q,l=len(q),p=[(q.bb[0]+q.bb[2])/2,(q.bb[1]+q.bb[3])/2],u=(l||0)+q.dplus/100,t=u/(ui.pace/100),dn=((l||0)+q.dplus/200)/10,dep=ui.dep??8.5,d=pd(cur.date);let a=null,b=null;for(let h=4;h<22;h+=1/6)if(sunAt(d,p,h).el>-.8){a??=h;b=h}
 return band({up:a,dn:b},null,dep,dep+t)+`<ul class="ps"><li><b>${hm(dep)}</b><span>Départ</span></li><li><b>${hm(dep+t)}</b><span>Sommet, après ${hm(t).replace(':',' h ')}${dep+t>b-1.5?'<br><span class="no">Tard : le soleil se couche à '+hm(b)+'.</span>':''}</span></li><li><b>${hm(dep+t+.5+dn)}</b><span>Retour, avec 30 min en haut</span></li></ul><p class="mu">Règle de Munter : ${l?nf(l)+' km et ':''}${r10(q.dplus)} m de montée, à ton rythme de ${ui.pace} m/h. Traits roses : départ et sommet.</p>`;
}
const rythme=()=>`<label class="rg"><span>Rythme de montée <b id="v-f-pace">${ui.pace} m/h</b></span><input type="range" id="f-pace" min="300" max="800" step="50" value="${ui.pace}"></label>`;
const slider=v=>`<label class="rg"><span>Heure de départ <b id="v-dep">${hm(v)}</b></span><input type="range" id="f-dep" min="3" max="14" step="0.25" value="${v}"></label>${rythme()}`;
// mètres de tracé dans chaque classe du terrain avalancheux (exposition.json)
function avaH(id){const e=EXPO.c[id];if(!e)return'';const m=v=>v<50?null:v<1000?Math.round(v/50)*50+' m':nf(v/1000)+' km',L=[[e[3]+e[4],'là où une avalanche peut partir',4],[e[1]+e[2],'sous une pente qui peut partir',2],[e[2],'dont un creux où la neige s’entasse',3],[e[4],'au-dessus d’une paroi',5]].filter(v=>m(v[0]));
 return`<h2>Terrain avalancheux</h2>${L.length?`<ul class="ps">${L.map(([v,t,k])=>`<li><b style="font-size:16px">${m(v)}</b><span><span class="sn" style="--c:${K.AVA[k-1][0]}">${t}</span></span></li>`).join('')}</ul>`:'<p>Presque aucun passage exposé d’après le relief.</p>'}<p class="mu">Calcul sur le relief et la forêt, quel que soit le jour. Le danger dépend de la neige : lis-le avec le bulletin.</p><p><button class="b" style="width:100%" type="button" id="voirava">Voir ces zones sur la carte</button></p>`}
// d'où viennent la cotation à ski et les versants
const ficheI=q=>{const s=SKI[q.id];if(!s)return'';const T=(s[3]||[]).map(([k,i],j)=>`<a class="tl" href="${SRC[k][1]}${i}">${SRC[k][0]}${s[3].filter(t=>t[0]===k).length>1?' '+(s[3].slice(0,j+1).filter(t=>t[0]===k).length):''}</a>`);return`<p>${s[1]?`<b>Cotation à ski ${cotT(q.id)}</b>, reprise de topos du même but et du même côté : ${T.join(', ')}. Vérifie que c’est bien ton tracé.`:'<b>Cotation à ski inconnue</b> : aucun topo assez sûr pour ce tracé.'}${s[0]?` <b>Versants ${roseT(versS(q.id))}</b>, calculés sur le relief le long du tracé.`:''}</p>`};
function fiche(){
 if(!cur)return;const el=$('fib');if(cur.x){const x=cur.x,p=x.s?.p||x.p,L=K.live?.days||[zh(Date.now()).slice(0,10)];borne(L);cur.date=L[ui.day];const v=LI(x),d=verdict(x),P=planR(x,pd(cur.date)),b=v?.b||[];
  el.innerHTML=`<h1>${esc(x.n)}</h1><p>${esc(x.t||'')}</p><div class="ch"><span>Ski ${RT[x.r]}</span>${x.e?`<span>E${x.e}</span>`:''}${x.g?`<span>${esc(x.g)}</span>`:''}<span>${esc(ori(x))}</span></div>${seg('day',L.map((d,i)=>[i,up(dj(d,{weekday:'long',day:'numeric'}))]),ui.day)}
  ${v?neigeH(v.t==='none'?null:NOTES[noteT(v.t)],v.t==='none'?'Pas assez de neige':K.TN[v.t].toLowerCase(),`${v.h!=null?r10(v.h)+' cm de neige, dont ':''}${Math.round(v.f||0)} cm tombés en 3 jours.`):''}
  <div class="vd ${d.c}"><small>Risque</small><b>${d.t}</b>${d.p}</div>
  <div class="big3"><div><b>+${r10(climb(x).u)} m</b>montée</div><div><b>${x.z} m</b>point haut</div><div><b>${x.f&&!x.f.m?x.f.mx:steep(x)}°</b>${x.f&&!x.f.m?'mesurés':'d’après le topo'}</div>${v?`<div><b>${v.h!=null?r10(v.h)+' cm':'?'}</b>de neige</div><div><b>${Math.round(v.f||0)} cm</b>frais en 3 jours</div><div><b>${v.l?K.lvl(v):'?'}</b>danger</div>`:''}</div>${acts('r'+x.i,'https://www.camptocamp.org/routes/'+x.i,'Topo')}${Profil.html()}${cles(x,v,d)}
  <h2>L’horaire</h2>${P?slider(ui.dep??P.dep):''}<div id="hor">${horR()}</div>
  ${b.length?`<h2>La neige du haut en bas</h2><ul class="ps">${b.map((q,i)=>`<li><b style="font-size:16px">${q[0]} m</b><span>${snow({t:TY[q[1]]})}</span></li>`).join('')}</ul>${v.v?.[0]?`<p class="mu">Vent récent : ${v.v[0]} km/h, ${esc(v.v[2])}. ${v.d?`0 °C vers ${v.d.fz} m, rafales ${v.d.gust} km/h.`:''}</p>`:''}`:''}
  ${v?.p?.length?`<h2>Ce que vise le bulletin</h2><p>${up(v.p.map(y=>K.PB[y]||y).join(', '))}, sur ce versant et à cette altitude. Région ${esc(v.g)}.</p>`:''}${retours(p,x)}${near(p)}`;}
 else{const q=cur.q=pool().find(y=>y.id===cur.q.id)||cur.q,g=good(q),L=S.days.map((d,i)=>[i,up(dj(d.date,{weekday:'short',day:'numeric'})),CO?.days.includes(d.date)?CO.c[q.id]?.[2+CO.days.indexOf(d.date)]:d.pool.some(y=>y.id===q.id)]).filter(v=>v[2]),p=[(q.bb[0]+q.bb[2])/2,(q.bb[1]+q.bb[3])/2];cur.date=S.days[ui.day].date;
  el.innerHTML=`<h1>${esc(q.tgt)}</h1><p>${esc(q.name)}</p><div class="ch"><span>${esc(q.diff||'?')}</span>${cotT(q.id)?`<span>ski ${cotT(q.id)}</span>`:''}${versS(q.id).length?`<span>${roseT(versS(q.id))}</span>`:''}<span>${q.p?ou1(q.p,q.m):esc(q.region||'')}</span></div>${seg('day',L,ui.day)}
  ${neigeH(q.nat!=null&&q.zs==null?null:NOTES[palier(q)],nature(q),q.nat==null||q.zs==null?'':`${depuis(q)}. ${q.gs} % de bonne neige${q.ms>=10?` et ${q.ms} % de moyenne`:''} sur la partie enneigée.`)}
  <div class="vd ${q.ko||q.rrMax>1||q.expoMax>2?'no':q.rrMax<=.5&&!sauf(q)?'go':'mid'}"><small>Risque</small><b>${q.ko?'Déconseillé : '+esc(q.ko.join(', ')):q.rrMax>1||q.expoMax>2?'Trop élevé':sauf(q)?'Acceptable, sauf un passage':q.rrMax<=.5?'Le bulletin ne s’y oppose pas':'Acceptable, sans marge'}</b>Risque ${nf(q.rrMax,2)} au plus sur le tracé, pour une limite de 1.${sauf(q)?` Mais sur la carte, plus détaillée, environ ${sauf(q)[0]} m du tracé dépassent 1, vers ${r50(sauf(q)[1])} m. Regarde ce passage sur le profil, couleur « Risque », et prépare un contournement.`:''}${q.expoMax>1?' Une pente au-dessus du tracé peut partir : ne traîne pas dessous.':''}</div>
  <div class="big3"><div><b>+${r10(q.dplus)} m</b>montée</div><div><b>${q.talt||q.zMax} m</b>sommet</div><div><b>${len(q)?nf(len(q))+' km':'?'}</b>de tracé</div></div>${acts('s'+q.id,q.url,'Topo CAS')}${PASS[q.id]?`<p><b>Sur le tracé :</b> ${pas(PASS[q.id])}, d’après swisstopo.</p>`:''}${ficheI(q)}${Profil.html()}
  ${avaH(q.id)}<h2>L’horaire</h2>${slider(ui.dep??8.5)}<div id="hor">${horS()}</div>${q.warn?.length?`<h2>Attention</h2>${q.warn.map(w=>`<p>${esc(up(String(w)))}.</p>`).join('')}`:''}${q.timing?`<p>${esc(up(q.timing))}.</p>`:''}${retours(p)}${near(p)}`;}
 jourC();Profil.montre(cur.x?'r'+cur.x.i:'s'+cur.q.id,cur.x&&LI(cur.x),TY);
}
function open(id){const n=+id.slice(1);if(id[0]==='r'){if(!R[n])return;cur={x:R[n]}}else{let q=pool().find(y=>y.id===n);if(!q){const i=S.days.findIndex(d=>d.pool.some(y=>y.id===n));if(i<0)return toast('Cette course n’est pas dans le classement du jour.');ui.day=i;q=pool().find(y=>y.id===n)}cur={q}}ui.dep=ui.keep===id?ui.kdep??null:null;$('fib').scrollTop=0;go('fiche');$('fib').scrollTop=0}

// ---------- sans réseau : sw.js garde l'app, les données du jour et les cartes déjà vues ----------
const horsligne=q=>new Promise((ok,ko)=>{const s=navigator.serviceWorker?.controller;if(!s)return ko();const c=new MessageChannel;c.port1.onmessage=e=>e.data.p!=null?q.vu?.(e.data):ok(e.data);s.postMessage({...q,vu:undefined},[c.port2])});
const centre=id=>{if(id[0]==='r'){const x=R[+id.slice(1)];return x&&(x.s?.p||x.p)}const q=S.days.flatMap(d=>d.pool).find(y=>y.id===+id.slice(1));return q&&[(q.bb[0]+q.bb[2])/2,(q.bb[1]+q.bb[3])/2]};
const zoneH=id=>`<h2>Sans réseau</h2><p id="zt">${ui.zone===id?'La carte autour de cette course est enregistrée, avec les données du jour.':'Mounty garde les données du jour et les cartes que tu as déjà regardées. Tu peux aussi enregistrer d’avance la carte autour de cette course.'}</p>${ui.zone===id?'':'<button class="b" style="width:100%" type="button" id="zone">Enregistrer la carte de la course</button>'}`;
async function zone(){
 const id=ui.keep,p=centre(id),b=$('zone');if(!p)return toast('Je ne trouve pas l’emplacement de cette course.');b.disabled=true;const U=K.tuiles(p,3);
 try{const r=await horsligne({t:'zone',u:U,vu:m=>{b.textContent=`${Math.round(m.p/U.length*100)} %`}});if(r.ko>U.length*.1)throw 0;ui.zone=id;save();if(ui.keep===id)sortie();toast('Carte enregistrée, sur 3 km autour de la course.')}catch(e){b.disabled=false;b.textContent='Réessayer';toast('La carte n’a pas pu être enregistrée. Vérifie le réseau, puis recharge la page.')}
}
addEventListener('offline',()=>toast('Sans réseau : la page et les cartes déjà vues restent utilisables.'));
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});

// ---------- Ma sortie, Conditions ----------
function sortie(){const id=ui.keep;$('sob').innerHTML=id?`<p>Ta sortie gardée, avec les conditions du jour choisi.</p>${dayseg()}${id[0]==='r'?rowR(R[+id.slice(1)]):(q=>q?rowS(q):'<p>Cette course n’est pas dans le classement de ce jour.</p>')(pool().find(y=>y.id===+id.slice(1)))}<p><button class="b p" style="width:100%" type="button" data-o="${id}">Ouvrir la fiche et l’horaire</button></p>${zoneH(id)}<h2>Avant de partir</h2><ul class="ps"><li><b>17 h</b><span>La veille : relis le bulletin, il peut changer la décision.</span></li><li><b>Matin</b><span>Regel, vent, neige fraîche : compare avec ce qui est annoncé ici.</span></li><li><b>Pied</b><span>Dernier point pour renoncer sans regret.</span></li></ul>`:`<h2>Pas encore de sortie</h2><p>Ouvre une course dans « Où aller » ou sur la carte, puis touche « Garder ». Elle arrive ici avec son horaire.</p><p><a class="b p" href="#ou">Choisir une course</a></p>`}
function cond(){
 const c=map.getCenter(),p=[c.lat,c.lng],r=K.regAt(...p),V=K.live,Z=(V?.st||[]).map(s=>[km(p,[s.lat,s.lon]),s]).filter(v=>v[0]<30).sort((a,b)=>a[0]-b[0]).slice(0,4);
 $('cob').innerHTML=majH()+`<p class="mu">Autour du centre de la carte. Déplace la carte pour changer de région.</p>`+(r?`<h1>${esc(r.n)}</h1><p><span class="lv" style="background:${K.LV[r.l]||'#ccc'};${r.l>3?'color:#fff':''}">${K.lvl(r)}</span> <b>Danger ${['inconnu','faible','limité','marqué','fort','très fort'][r.l||0]}</b></p>${r.pr?.length?`<ul class="ps">${r.pr.map(q=>`<li><b style="font-size:15px">${q[2]?'≥ '+esc(q[2]):'Partout'}</b><span><strong>${esc(up(K.PB[q[0]]||q[0]))}</strong><br>${esc(String(q[1]||'').replace(/W/g,'O')||'tous versants')}</span></li>`).join('')}</ul>`:''}`:'<p>Hors de la zone du bulletin suisse.</p>')
 +`<p><a class="tl" href="https://whiterisk.ch/fr/conditions">Lire le bulletin complet du SLF</a></p><h2>Stations proches</h2>${Z.length?`<ul class="ps">${Z.map(([d,s])=>`<li><b style="font-size:16px">${s.z} m</b><span><strong>${esc(s.name)}</strong><br>${esc(K.staTxt(s))}</span></li>`).join('')}</ul>`:'<p>Aucune station à moins de 30 km.</p>'}`+retours(p)+near(p);
}

// ---------- carte ----------
const PRE=[['Où skier','Qualité de la neige, itinéraires, sommets, cabanes',{col:'ski',iti:true,som:true,cab:true,dan:false,sor:false,sta:false,cam:false},''],['Pente raide','Raideur des pentes, descentes dès 4.1',{col:'pen',iti:false,som:false,cab:false,dan:false,sor:false,sta:false,cam:false},'raide'],['Avalanche','Risque, danger par région, sorties récentes',{col:'ris',iti:false,som:false,cab:false,dan:true,sor:true,sta:false,cam:false},''],['Repérage','Sans couleur, webcams, stations, itinéraires',{col:'non',iti:true,som:true,cab:true,dan:false,sor:false,sta:true,cam:true},''],['Terrain avalancheux','Où une avalanche peut partir, passer et s’arrêter, quel que soit le jour',{col:'ava',iti:true,som:true,cab:false,dan:false,sor:false,sta:false,cam:false},'']];
const CN={ski:'Qualité de la neige',typ:'Type de neige',ris:'Risque d’avalanche',hau:'Hauteur de neige',pen:'Raideur des pentes',ava:'Terrain avalancheux',non:'Carte seule'};
const isPre=p=>Object.entries(p[2]).every(([k,v])=>K.set[k]===v)&&ui.pts===p[3];
// Couches sans effet dans la zone affichée : en gris, avec la raison
async function etats(){
 if(!map||$('p-couches').hidden)return;const E=await K.etat(),b=map.getBounds(),dit=n=>n?[0,`${n} dans la zone affichée`]:[1,'Aucune dans la zone affichée avec tes filtres'];E.cdes=dit(A.filter(x=>pass(x)&&b.contains(posX(x))).length);E.cran=dit(pool().filter(q=>passS(q)&&b.contains(posQ(q))).length);
 for(const l of document.querySelectorAll('[data-ly]')){const e=E[l.dataset.ly]||[0,''],t=l.querySelector('.st');l.classList.toggle('gris',!!e[0]);t.textContent=e[1];t.hidden=!e[1]}
}
const panne=()=>['ski','typ','ris','hau'].includes(K.set.col)&&(K.liveOff?'La neige du jour ne se charge pas. Touche ici pour recharger la page.':K.ras===false?`Les couleurs du ${dj(K.jourD())} ne se chargent pas. Touche ici pour réessayer.`:'');
K.onRas=()=>{chrome();K.legend()};
function hint(){const x=panne();$('hint').classList.toggle('ko',!!x);if(x){$('hint').hidden=false;$('hint').textContent=x;return}const l=map&&map.getZoom()<K.zMin?[K.set.iti&&'les itinéraires',K.set.som&&'les sommets',K.set.cab&&'les cabanes'].filter(Boolean):[];$('hint').hidden=!l.length;$('hint').textContent='Zoome davantage pour voir '+(l.length>1?l.slice(0,-1).join(', ')+' et ':'')+l.at(-1)}
function chrome(){
 $('nlay').textContent=['iti','som','cab','dan','sor','sta','cam'].filter(k=>K.set[k]).length+(ui.pts?1:0)+(K.set.col!=='non'?1:0);const sub=[K.set.iti&&'itinéraires',ui.pts==='raide'&&`raide ${de(RT[ui.cotn],RT[ui.cot])}`,ui.pts==='ski'&&`courses ${bo('sk')}`].filter(Boolean).join(', ');
 $('pt').innerHTML=`<b>${CN[K.set.col]}</b><small>${panne()?'<em>non chargée</em> · ':''}${K.live?esc(up(dj(K.jourD(),{weekday:'short',day:'numeric',month:'short'})))+(sub?' · ':''):''}${sub}</small>`;
 $('pre').innerHTML=PRE.map((p,i)=>`<button type="button" data-pre="${i}" aria-pressed="${isPre(p)}"${ui.vue===i&&!PRE.some(isPre)?' class="mod"':''}>${p[0]}<small>${ui.vue===i&&!PRE.some(isPre)?'Modifiée : touche pour la rétablir':p[1]}</small></button>`).join('');$('cdes').checked=ui.pts==='raide';$('cran').checked=ui.pts==='ski';$('bfil').setAttribute('aria-pressed',!!ui.pts);pill();hint();etats();
}
// La carte prend le jour choisi dans la page
const jourC=()=>{if(K.live&&K.jour(days()[ui.day])){chrome();K.snowAt(map.getCenter()).catch(()=>{})}};
K.avantLeg=()=>['non','pen','ava'].includes(K.set.col)&&!ui.pts||!days().length?'':dayseg()+(K.tendance()?`<span>Tendance : neige et vent prévus, danger du bulletin du ${dj(K.live.days[0])}.</span>`:'');
function pill(){if(!map||!K.live)return;const c=map.getCenter(),r=K.regAt(c.lat,c.lng),b=$('bdan');b.hidden=!r?.l;if(r?.l){b.innerHTML='Danger '+K.lvl(r)+(neuf?'<small>bulletin dépassé</small>':K.tendance()?`<small>bulletin du ${dj(K.live.days[0],{day:'numeric'})}</small>`:'');b.style.background=K.LV[r.l];b.style.color=r.l>3?'#fff':'#2b2420';b.setAttribute('aria-label',`${r.n}, danger ${K.lvl(r)}. Ouvrir les conditions`)}}
function dots(){jourC();
 des.clearLayers();if(!ui.pts)return;const z=map.getZoom(),b=map.getBounds().pad(.1),pt=(p,c,ll=p)=>L.circleMarker(ll,{radius:z<9.75?4:z<12?7:10,color:'#fffaf0',weight:z<9.75?1:2,fillColor:c,fillOpacity:1,bubblingMouseEvents:false}).on('click',()=>here(L.latLng(p))).addTo(des);
 if(ui.pts==='raide'){for(const x of A){const p=posX(x);if(pass(x)&&b.contains(p)){const n=noteR(x);pt(p,n==null?'#8d95a0':GQ[n][1])}}return}
 // randonnée : un point par but, à la couleur de sa meilleure course ; à côté de l'icône du sommet pour ne pas la couvrir. De près, les tracés aussi.
 const G=new Map;for(const q of pool()){if(!passS(q))continue;const p=posQ(q),k=p.map(v=>v.toFixed(3)).join();if(b.contains(p)&&!G.has(k))G.set(k,[p,q])}
 const V=[...G.values()].reverse(),d=K.set.som&&z>=K.zMin?13:0;if(z>=11.5)for(const[,q]of V.slice(-60))if(IT[q.id])L.polyline(line(IT[q.id]),{color:good(q)[1],weight:9,opacity:.45,interactive:false}).addTo(des);
 for(const[p,q]of V)pt(p,good(q)[1],d?map.layerPointToLatLng(map.latLngToLayerPoint(p).add([d,d])):p);
}
function here(ll,note='',R=[],encore){ // toutes les courses sous le doigt
 refaire=encore||(()=>here(ll,note,R)); const q=map.latLngToContainerPoint(ll),pres=(L,p,f)=>L.map(x=>[q.distanceTo(map.latLngToContainerPoint(p(x))),x]).filter(v=>v[0]<26).sort((a,b)=>a[0]-b[0]).slice(0,8).map(v=>f(v[1])),N=ui.pts==='raide'?pres(A.filter(pass),posX,rowR):ui.pts==='ski'&&!note&&!R.length?pres(pool().filter(passS),posQ,q=>rowS(q)):[];
 const n=N.length+R.length;sheet(`<h2>${n?`${n} course${n>1?'s':''} ici`:'Tracé sans topo'}</h2>`+note+(n?jourH():'')+R.join('')+N.join(''));L.circleMarker(ll,{radius:16,color:'#d11f7a',weight:4,fill:false,interactive:false}).addTo(hot);if(!note||R.length||N.length)lift(ll);
}
// place prise par le volet : en bas sur un téléphone debout, à droite sur un écran large ou tourné (même condition dans app.css)
const large=matchMedia('(min-width:700px),(orientation:landscape) and (max-height:560px)'),marges=()=>large.matches?{paddingTopLeft:[70,20],paddingBottomRight:[$('sheet').offsetWidth+70,20]}:{paddingTopLeft:[70,30],paddingBottomRight:[70,map.getSize().y*.45]};
const lift=ll=>{const s=map.getSize(),p=map.latLngToContainerPoint(ll);if(large.matches){const w=s.x-$('sheet').offsetWidth;if(p.x>w-50)map.panBy([p.x-w/2,0])}else if(p.y>s.y*.42)map.panBy([0,p.y-s.y*.3])};
const line=r=>r[6].map(g=>[...Array(g.length/2)].map((_,i)=>[g[i*2],g[i*2+1]])),trait=r=>L.polyline(line(r),{color:'#d11f7a',weight:9,opacity:.5,interactive:false}).addTo(hot);
const rowI=r=>{const q=pool().find(y=>y.id===r[0]),p=PASS[r[0]];return q?rowS(q):`<div class="it"><b>${esc(r[2]||'?')}</b><strong>${esc(r[3]||r[1])}${r[4]?', '+r[4]+' m':''}</strong><small>${esc(r[1])}${p?'<br>'+pas(p):''}<br><a href="${esc(r[5])}">Topo du Club alpin</a></small></div>`};
const lk=k=>k<1?r10(k*1000)+' m':nf(k)+' km',pas=p=>[p[0]&&lk(p[0])+' avec prudence accrue',p[1]&&lk(p[1])+' à pied'].filter(Boolean).join(', ');
K.onRoute=h=>{ // toutes les courses qui passent par le segment touché
 const q=map.latLngToLayerPoint(h.ll),N=[];for(const k in IT){const r=IT[k];if(!r[5])continue;r.B??=L.latLngBounds(line(r).flat()).pad(.05);if(!r.B.contains(h.ll))continue;let d=99;for(const g of line(r)){const P=g.map(p=>map.latLngToLayerPoint(p));for(let i=1;i<P.length;i++)d=Math.min(d,L.LineUtil.pointToSegmentDistance(q,P[i-1],P[i]))}if(d<Math.max(4,30/(40075016*.69/256/2**map.getZoom())))N.push(r)}
 const inP=r=>pool().some(y=>y.id===r[0]);N.sort((a,b)=>inP(b)-inP(a));const f=h.n[1],fl=f?`<p>La flèche de swisstopo indique ${f===1||f===10?'un tracé de montée':'un tracé de descente'}${f>9?', à son départ':''}.</p>`:'',t=h.n[0]?`<p>${h.n[0]===1?'Tracé pointillé : passage à pied, skis portés.':'Tracé tireté : prudence accrue (avalanche, crevasses, lac ou passage délicat).'}</p>`:'';
 here(h.ll,t+fl,N.slice(0,12).map(rowI),()=>K.onRoute(h));if(N[0])trait(N[0])};
K.onPoint=({v,r,p,hs,rk})=>{sheet(`<h2>${v.t==='none'?'Pas assez de neige':esc(K.TN[v.t])}</h2><div class="ch">${v.t==='none'?'':`<span>${hs}</span><span class="sn" style="--c:${K.qual(v.t)[1]}">qualité ${K.qual(v.t)[2].toLowerCase()}</span>`}</div><p>${v.sl?`<b>Risque ${rk}</b>, pour une limite de 1.`:'Terrain presque plat.'}</p>${r?`<p>${K.tendance()?`Bulletin du ${dj(K.live.days[0])} : `:''}<span class="lv" style="background:${K.LV[r.l]||'#ccc'}">${K.lvl(r)}</span> ${esc(r.n)}${r.pr?.length?' : '+[...new Set(r.pr.map(x=>K.PB[x[0]]||x[0]))].join(', '):''}</p>`:''}<p id="ava"></p><p class="mu">Calcul de Mounty pour le ${dj(K.jourD())}, à environ 50 m près.</p>`);K.avaAt(L.latLng(p)).then(c=>{if(c!=null&&$('ava'))$('ava').textContent='Relief : '+['hors du terrain avalancheux calculé','une grande avalanche peut arriver ici','une avalanche déclenchée par un skieur peut arriver ici','creux où la neige d’une avalanche s’entasse','départ d’avalanche possible','pente au-dessus d’une paroi'][c]+'.'}).catch(()=>{});L.circleMarker(p,{radius:9,color:'#d11f7a',weight:4,fill:false,interactive:false}).addTo(hot);lift(p)};
// un but : ses topos évalués par Mounty d'abord, puis les autres, du plus facile au plus dur
const SRC={c:['Camptocamp','https://www.camptocamp.org/routes/'],s:['Skitour','https://skitour.fr/topos/']},CAS=['F','PD','AD','D','TD','ED'];
const dif=t=>t[0]==='a'?(CAS.indexOf(t[3].replace(/[+-]/g,''))+1||9)*10+(t[3].includes('+')?2:t[3].includes('-')?-2:0):t[3]?+t[3]*10+4:99;
const rowT=t=>{const u=t[0]==='a'?IT[t[1]]?.[5]:SRC[t[0]][1]+t[1];return`<a class="it" href="${esc(u||'https://www.sac-cas.ch/fr/')}"><b>${esc(t[3]||'?')}</b><strong>${esc(up(t[2]))}</strong><i aria-hidden="true">›</i><small>${[t[0]==='a'?'Club alpin':SRC[t[0]][0],t[4]&&'+'+r10(t[4])+' m',t[6]&&'E'+t[6],t[5].map(k=>FR[k]||k).join(', ')].filter(Boolean).join(' · ')}</small></a>`};
function topos(T){const P=new Map(pool().map(q=>[q.id,q])),I=[],O=[];for(const t of T){if(t[0]==='c'&&R[t[1]])I.push(rowR(R[t[1]]));else if(t[0]==='a'&&P.has(t[1]))I.push(rowS(P.get(t[1]),up(t[2])));else O.push(t)}
 O.sort((a,b)=>dif(a)-dif(b));return(I.length?`<p class="gr">Avec la neige et le risque du jour choisi</p>${jourH()}${I.join('')}`:'')+(O.length?`<p class="gr">${I.length?'Autres topos':'Topos'}</p>${O.map(rowT).join('')}`:'')}
async function ici(p,som){hot.clearLayers();L.circleMarker(p,{radius:19,color:'#d11f7a',weight:4,fill:false,interactive:false}).addTo(hot);lift(L.latLng(p));const el=$('ici'),r=K.regAt(...p),v=await K.snowAt(L.latLng(p)).catch(()=>null),w=som&&v?await K.around(L.latLng(p)).catch(()=>null):null;if(!el?.isConnected)return;el.innerHTML=(r?.l&&!K.tendance()?`<span class="lv" style="background:${K.LV[r.l]};${r.l>3?'color:#fff':''}">${K.lvl(r)}</span> `:'')+(v&&K.live?`${som?'Au sommet même, le '+dj(K.jourD())+' : ':''}${v.t==='none'?'pas assez de neige':som?snow(v).replace(/>([^<]+)</,(m,t)=>'>'+t.toLowerCase()+'<'):snow(v)}${som?'.':', le '+dj(K.jourD())}`:'')+(w&&w.t!==v.t?`<br>Dans les 500 m autour, surtout : ${w.t==='none'?'pas assez de neige':K.TN[w.t].toLowerCase()} (${Math.round(w.part*100)} % de la surface).`:'')}
K.onSom=s=>{refaire=()=>K.onSom(s);const n=s[5].length;sheet(`<h2>${esc(s[0])}${s[1]?', '+s[1]+'\u00a0m':''}</h2><p id="ici"></p><p class="mu">${n} topo${n>1?'s':''} à ski</p>${topos(s[5])}`);ici([s[2],s[3]],1)};
K.onHut=h=>{refaire=()=>K.onHut(h);const w={couchage:`Hors gardiennage : ${h.win?h.win+' places':'couchage possible'}${h.chauf?', avec chauffage':''}.`,ferme:'Fermée quand elle n’est pas gardée.',cle:'Hors gardiennage, il faut une clé.',libre:`Non gardée${h.win?', '+h.win+' places':''}.`}[h.hors],[E,N]=lv95(h.p),tel=h.tel&&h.tel.replace(/\(0\)/,'').match(/\+?[\d\s./-]{8,}/)?.[0].replace(/[^\d+]/g,'');
 const l=[h.sac&&[h.sac,'Fiche du Club alpin'],h.url&&[h.url,'Site de la cabane'],h.c&&['https://www.camptocamp.org/waypoints/'+h.c,'Camptocamp']].filter(Boolean);if(!l.length)l.push([`https://map.geo.admin.ch/#/map?lang=fr&center=${Math.round(E)},${Math.round(N)}&z=9&layers=ch.swisstopo.unterkuenfte-winter`,'Voir chez swisstopo']);
 sheet(`<h2>${esc(h.n)}${h.z?', '+h.z+'\u00a0m':''}</h2><p id="ici"></p>${h.cap||w?`<p>${h.cap?`<b>${h.cap} places</b> en saison. `:''}${w||''}</p>`:''}${h.per?`<p>Gardée ou accessible : ${esc(h.per)}.</p>`.replace('..','.'):''}<div class="act hl">${tel?`<a class="b p" href="tel:${tel}">Appeler</a>`:''}${l.map((v,i)=>`<a class="b${!tel&&!i?' p':''}" href="${esc(v[0])}">${v[1]}</a>`).join('')}</div>${h.c&&(h.cap||w||h.per)?'<p class="mu">Places et accès d’après Camptocamp. Vérifie l’ouverture auprès de la cabane.</p>':''}${h.t?topos(h.t):''}`);ici(h.p)};
const allerA=(p,f)=>{map.setView(p,Math.max(13,map.getZoom()),{animate:false});f()};
K.onSet=chrome;K.desOn=()=>ui.pts;
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g,'');
function find(){sheet('<h2>Chercher</h2><input id="q" type="search" placeholder="Sommet, col, cabane ou couloir" autocomplete="off" aria-label="Sommet, col, cabane ou couloir"><div id="qr"></div>');$('sheet').classList.add('up');$('q').focus()}
// position : seulement à la demande, jamais envoyée ailleurs que dans la carte
let moi=null,suivi=null,gps=null;
function placer(p){const ll=[p.coords.latitude,p.coords.longitude];moi={ll,m:p.coords.accuracy,z:p.coords.altitude,t:Date.now()};gps.clearLayers();L.circle(ll,{radius:moi.m,weight:1,color:'#1668c7',fillOpacity:.1,interactive:false}).addTo(gps);L.circleMarker(ll,{radius:8,color:'#fff',weight:3,fillColor:'#1668c7',fillOpacity:1,interactive:false}).addTo(gps)}
function position(){
 const b=$('bgps');if(suivi!=null){navigator.geolocation.clearWatch(suivi);suivi=null;gps.clearLayers();b.setAttribute('aria-pressed','false');return}
 if(!navigator.geolocation)return toast('Ce téléphone ne donne pas la position.');let vu=false;b.setAttribute('aria-pressed','true');
 suivi=navigator.geolocation.watchPosition(p=>{placer(p);if(!vu){vu=true;map.options.maxBounds.contains(moi.ll)?map.setView(moi.ll,Math.max(13,map.getZoom())):toast('Tu es hors de la carte.')}},e=>{if(!vu||e.code===1){navigator.geolocation.clearWatch(suivi);suivi=null;b.setAttribute('aria-pressed','false');toast(e.code===1?'Position refusée. Autorise-la dans les réglages du navigateur.':'Position introuvable pour le moment.')}},{enableHighAccuracy:true,maximumAge:1e4,timeout:3e4});
}
function sos(){
 const f=v=>Math.round(v).toLocaleString('fr-CH').replace(/[\s’']/g,' '),lieu=()=>{const m=moi&&Date.now()-moi.t<12e4,c=m?L.latLng(moi.ll):map.getCenter(),[E,N]=lv95([c.lat,c.lng]);return`<b>${m?`Ta position, à ${Math.round(moi.m)} m près`:'Centre de la carte, pas ta position'}</b><br>${f(E)} / ${f(N)} (suisses)<br>${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}${m&&moi.z?`<br>Altitude GPS : environ ${Math.round(moi.z)} m`:''}`};
 sheet(`<h2>Secours</h2><p><a class="b p" href="tel:1414">Appeler la Rega : 1414</a></p><p><a class="b" href="tel:112">Urgences en Europe : 112</a></p><p id="lieu">${lieu()}</p><p class="mu" id="lieug"></p>`);$('sheet').classList.add('up');
 if(navigator.geolocation&&!(moi&&Date.now()-moi.t<2e4)){$('lieug').textContent='Recherche de ta position…';navigator.geolocation.getCurrentPosition(p=>{placer(p);if($('lieu')){$('lieu').innerHTML=lieu();$('lieug').textContent=''}},()=>{if($('lieug'))$('lieug').textContent='Position introuvable. Déplace la carte sur l’endroit où tu es.'},{enableHighAccuracy:true,timeout:2e4})}
}

document.addEventListener('click',e=>{
 const t=e.target.closest('button,a,path');if(!t)return;const d=t.dataset;
 if(d.o)return open(d.o);if(d.som){const s=K.som[+d.som];return allerA([s[2],s[3]],()=>K.onSom(s))}if(d.hut){const h=K.cab[+d.hut];return allerA(h.p,()=>K.onHut(h))}if(d.act){shown=12;if(ui.pts)montre(d.act);ui.act=d.act;borne();save();return ou()}
 if(d.pts!=null){montre(d.pts);return d.pts?filt():sheet()}if(d.m!=null||d.lieu!=null){ui.lieu=d.m!=null?(ui.lieu===+d.m?null:+d.m):d.lieu||null;shown=12;save();return d.m!=null&&$('res')?(results(),document.querySelectorAll('[data-lieu]').forEach(b=>b.closest('.seg')&&b.setAttribute('aria-pressed',b.dataset.lieu===(ui.lieu??'')))):ou()}
 if(d.day!=null){ui.day=+d.day;save();const h=location.hash,lg=t.closest('#mleg');dots();if(lg)return K.legend();return h==='#fiche'?fiche():h==='#sortie'?sortie():h==='#ou'?ou():$('nb')||!refaire?filt():refaire()}
 if(d.ori){const o=ui.act==='raide'?'ori':'oris';ui[o]=ui[o].includes(d.ori)?ui[o].filter(k=>k!==d.ori):[...ui[o],d.ori];filters.on=true;save();dots();return $('nb')?filt():ou()}
 if(d.pre!=null){const p=PRE[+d.pre];Object.assign(K.set,p[2]);ui.vue=+d.pre;montre(p[3]);K.redraw();dots();chrome();return go('carte')}
 if(d.keep){const on=ui.keep!==d.keep;ui.keep=on?d.keep:null;ui.kdep=on?ui.dep:null;save();t.textContent=on?'Retirer':'Garder';return toast(on?'Gardée dans « Ma sortie ».':'Retirée de « Ma sortie ».')}
 if('back' in d)return history.length>1?history.back():go('carte');
 if(t.id==='recharge')return location.reload();if(t.id==='more'){shown+=12;return results()}
 if(t.id==='liste'){ui.lieu='carte';shown=12;save();return go('ou')}
 if(t.id==='surcarte'){const P=trouve().filter(v=>dedans(v[1],v[0])).map(v=>v[1]);montre(ui.act);go('carte');return void setTimeout(()=>{map.invalidateSize();filt();if(ui.lieu!=='carte'&&P.length)map.fitBounds(L.latLngBounds(P),{...marges(),maxZoom:13,animate:false});dots()},60)}
 if(t.id==='see'||t.id==='voirava'){const ava=t.id==='voirava';const x=cur.x,q=cur.q,p=x?x.s?.p||x.p:null;if(x&&ui.pts!=='raide')montre('raide');go('carte');setTimeout(()=>{map.invalidateSize();if(!x)sheet('<h2>La course sur la carte</h2>'+rowS(q));if(x)map.setView(p,14,{animate:false});else map.fitBounds([[q.bb[0],q.bb[1]],[q.bb[2],q.bb[3]]],{...marges(),animate:false});dots();if(x)here(L.latLng(p));else if(IT[q.id]){if(ava||!K.set.iti||K.set.col==='pen'){K.set.iti=true;if(ava)K.set.col='ava';else if(K.set.col==='pen')K.set.col='ski';K.redraw();chrome()}sheet('<h2>La course sur la carte</h2>'+rowS(q));trait(IT[q.id])}},60)}
});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&(e.target.dataset?.ori||e.target.dataset?.m)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}if(e.key==='Escape')sheet()});
document.addEventListener('input',e=>{
 const i=e.target.id,v=+e.target.value;if(i==='q'){const q=norm(e.target.value).trim();const W=q.split(' '),ok=n=>W.every(w=>norm(n).includes(w)),top=(L,n)=>L.map((x,i)=>[n(x),i]).filter(v=>ok(v[0])).sort((a,b)=>norm(b[0]).startsWith(q)-norm(a[0]).startsWith(q)),bt=(a,i,h,s)=>`<button type="button" class="it" data-${a}="${i}"><b class="${a==='hut'?'kh':'km'}">${K.pic[a==='hut'?'cab':K.som[i][4]?'col':'som']}</b><strong>${esc(h)}</strong><i aria-hidden="true">›</i><small>${s}</small></button>`;
  $('qr').innerHTML=q.length<2?'':top(K.som,s=>s[0]).slice(0,8).map(([n,i])=>bt('som',i,n+(K.som[i][1]?', '+K.som[i][1]+'\u00a0m':''),K.som[i][5].length+' topo'+(K.som[i][5].length>1?'s':''))).join('')+top(K.cab,h=>h.n).slice(0,5).map(([n,i])=>bt('hut',i,n+(K.cab[i].z?', '+K.cab[i].z+'\u00a0m':''),'Cabane ou refuge')).join('')+A.filter(x=>q.split(' ').every(w=>norm(name(x)).includes(w))).slice(0,12).map(rowR).join('')+pool().filter(y=>norm(y.tgt+' '+y.name).includes(q)).slice(0,6).map(q=>rowS(q)).join('')||'<p>Rien à ce nom.</p>';return}
 if(i==='f-dep'){ui.dep=v;$('v-dep').textContent=hm(v);if(ui.keep===(cur.x?'r'+cur.x.i:'s'+cur.q.id))ui.kdep=v;save();$('hor').innerHTML=cur.x?horR():horS();return}
 if(i==='pace'||i==='f-pace'){st.pace=ui.pace=v;save();for(const q of['pace','f-pace'])if($(q)){$(q).value=v;$('v-'+q).textContent=v+' m/h'}if($('hor')&&cur){if(cur.x&&ui.dep==null){const P=planR(cur.x,pd(cur.date));if(P&&$('f-dep')){$('f-dep').value=P.dep;$('v-dep').textContent=hm(P.dep)}}$('hor').innerHTML=cur.x?horR():horS()}return}
 if(i==='inc'){ui.inc=e.target.checked;save();results();dots();compte();chrome();return}
 const k=e.target.dataset.duo;if(!k)return;const[l,h,,,,g]=BO[k],q=e.target.dataset.q;const o=q===l?h:l;ui[q]=q===l?Math.min(v,BO[k][3]-g):Math.max(v,BO[k][2]+g);if(q===l?ui[h]<ui[l]+g:ui[l]>ui[h]-g)ui[o]=ui[q]+(q===l?g:-g); // une poignée pousse l'autre
 $('d-'+k).querySelectorAll('input').forEach(n=>{n.value=ui[n.dataset.q]});
 $('v-'+k).textContent=bo(k);$('d-'+k).style.cssText=cote(k);{const f=$('oub').querySelector('.fl summary span');if(f){f.textContent=resume();filters.on=true}}save();results();dots();compte();inclus();chrome();
});
$('sob').addEventListener('click',e=>{if(e.target.id==='zone')zone()});$('oub').addEventListener('toggle',e=>{filters.on=e.target.open},true);
$('bfind').onclick=find;$('bsos').onclick=sos;$('bgps').onclick=position;$('blay').onclick=()=>go('couches');$('bdan').onclick=()=>go('cond');$('sx').onclick=()=>sheet();$('pill').onclick=()=>{const h=$('mleg').hidden=!$('mleg').hidden;$('pill').setAttribute('aria-expanded',!h)};
$('bfil').onclick=()=>filt();for(const[i,t]of[['cdes','raide'],['cran','ski']])$(i).onchange=e=>montre(e.target.checked?t:'');$('pace').value=st.pace=ui.pace=Math.max(300,Math.min(800,+ui.pace||500));$('v-pace').textContent=ui.pace+' m/h';
const gros=()=>{$('gros').checked=ui.gros;document.documentElement.style.setProperty('--k',ui.gros?1.3:1)};gros();$('gros').onchange=e=>{ui.gros=e.target.checked;save();gros()};

(async()=>{
 const J=f=>fetch(f).then(r=>{if(!r.ok)throw 0;return r.json()});let D;try{[D,S]=await Promise.all([J('data.json'),J('../summary.json').catch(()=>({days:[]}))])}catch(e){return toast('Les données ne se chargent pas. Recharge la page.')}
 [SKI,EXPO,PASS,MA]=await Promise.all([J('ski.json').catch(()=>({})),J('exposition.json').catch(()=>EXPO),J('passages.json').catch(()=>({})),J('massifs.json').catch(()=>MA)]);RET=(await J('live/retours.json').catch(()=>({r:[]}))).r;Terrain.hist=await J('live/hist.json').catch(()=>null);const B=[],paroi=new Set(EXPO.b);for(const x of D){if(x.k==='r'){x.pa=paroi.has(x.i);A.push(x);R[x.i]=x}else if(x.k==='c')C.push(x);else if(x.k==='b')B.push(x)}
 map=L.map('map',{minZoom:7,maxZoom:16,zoomSnap:.5,attributionControl:false,zoomControl:false,preferCanvas:true,maxBounds:[[45.4,6.2],[47.9,11]]}).setView([46.45,7.45],10);window.__m=map;
 L.control.attribution({prefix:false,position:'topright'});des=L.layerGroup().addTo(map);hot=L.layerGroup().addTo(map);gps=L.layerGroup().addTo(map);$('bin').onclick=()=>map.zoomIn();$('bout').onclick=()=>map.zoomOut();
 await K.start({map,A,B,lv95,patch,scol,SC});K.routes().then(async r=>{for(const x of r)IT[x[0]]=x;CO=await J('../courses.json').catch(()=>null);IT_ok=true;{if(location.hash==='#ou')ou();dots();chrome()}}).catch(()=>{});
 map.on('moveend',()=>{dots();compte();pill();hint()});$('hint').onclick=()=>panne()?K.liveOff?location.reload():K.redraw():map.setZoom(10);for(const e of document.querySelectorAll('[data-bar]')){const c=e.dataset.bar==='pen'?SC.map(v=>v[1]):e.dataset.bar==='ava'?K.AVA.map(v=>v[0]):K.pal[e.dataset.bar].slice();if(e.dataset.bar==='ski')c.reverse();e.style.background=`linear-gradient(90deg,${c.map((v,i)=>`${v} ${i/c.length*100}% ${(i+1)/c.length*100}%`).join(',')})`}dots();chrome();{const t=K.live&&new Date(K.live.at),h=t?(Date.now()-t)/36e5:99;$('maj').textContent=t?`Neige et risque calculés le ${K.day(K.live.at)} à ${K.clock(K.live.at)}, d’après le bulletin du ${K.day(K.live.pub)}. Recalculé après chaque bulletin, et plusieurs fois par jour.`:'';bulletin();if(h>30)toast(t?`Attention : données du ${K.day(K.live.at)}, pas mises à jour depuis.`:'La neige du jour ne se charge pas.')}
 addEventListener('hashchange',show);show();
})();
}
