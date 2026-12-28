// Mounty sur téléphone : navigation (onglets, volet, pages), listes, fiche et horaire. La carte est dans carte.js, les calculs dans engine.js.
{
const $=i=>document.getElementById(i),K=window.Carte,esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),r10=x=>Math.round(x/10)*10,nf=(x,n=1)=>x.toFixed(n).replace('.',',');
const TY=['none','powder','cold_old','spring','spring_am','wind_slab','wind_affected','wind_crust','sun_crust','wet','rain_crust','old','thin','powder_wind'],NON=['fort','marque','profonde','plus','neuf'],RC=['#3f7cc0','#7a3b8f','#7a3b8f','#b23a2a'];
const NQ={excellent:4,good:3,average:2,poor:1,awful:0},NT=['très mauvaise','mauvaise','moyenne','bonne','excellente'],up=s=>s.replace(/^./,c=>c.toUpperCase()),dj=(s,o={day:'numeric',month:'long'})=>pd(s).toLocaleDateString('fr-CH',{...o,timeZone:'UTC'});
const ui={vue:0,act:'ski',day:0,cotn:0,cot:1,expn:1,exp:2,skn:0,sk:4,up:1600,umin:800,ori:[],des:false,pace:'500',gros:false,keep:null,dep:null};try{Object.assign(ui,JSON.parse(localStorage.getItem('mounty-tel')||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem('mounty-tel',JSON.stringify(ui))}catch(e){}};
let A=[],R={},S=null,RET=[],IT={},PASS={},map,des,hot,cur=null,shown=12;
const toast=t=>{$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>$('toast').hidden=true,3500)};
const name=x=>x.n+(x.t?', '+x.t[0].toLowerCase()+x.t.slice(1):''),LI=(x,k=ui.day)=>K.live?.r[x.i]?.[k],ori=x=>x.o?x.o.map(k=>FR[k]).join(', '):x.s?FR[KD[Math.round(x.s.a/45)%8]]:'versant inconnu';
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
const good=q=>q.good>=70?['Très bon','#15803d']:q.good>=50?['Bon','#3b9ee6']:q.good>=30?['Moyen','#c8b68c']:['Médiocre','#966e50'];
const row=(id,t,h,s,x='')=>`<button type="button" class="it" data-o="${id}"><b>${t}</b><strong>${esc(h)}</strong><i aria-hidden="true">›</i><small>${s}${x?'<br>'+x:''}</small></button>`;
const rowR=x=>{const v=LI(x),d=verdict(x);return row('r'+x.i,RT[x.r],name(x),`${x.e?'E'+x.e+' · ':''}+${r10(climb(x).u)} m · ${esc(ori(x))}`,(v?snow(v)+'<br>':'')+(d.no?`<span class="no">${d.t}</span>`:d.t))};
const rowS=(q,t)=>{const g=good(q);return row('s'+q.id,esc(q.diff||'?'),t||q.tgt+(q.talt?', '+q.talt+' m':''),`+${r10(q.dplus)} m · ${esc(q.region||'')} · risque ${nf(q.rrMax,2)}`,`<span class="sn" style="--c:${g[1]}">${g[0]}, ${q.good} % de bonne neige</span>`)};
const pool=()=>S?.days[ui.day]?.pool||[];
const seg=(n,L,v)=>`<div class="seg" role="group">${L.map(([k,t])=>`<button type="button" data-${n}="${k}" aria-pressed="${String(k)===String(v)}">${t}</button>`).join('')}</div>`;
const dayseg=()=>{const L=days();if(ui.day>=L.length)ui.day=0;return seg('day',L.map((d,i)=>[i,up(dj(d,{weekday:'short',day:'numeric'}))]),ui.day)};

// ---------- Où aller ----------
// filtres à deux bornes : clé → [borne basse, borne haute, min, max, pas, écart minimal, titre, texte]
const CD=['F','PD','AD','D','TD'],cd=q=>{const i=CD.indexOf((q.diff||'').replace(/[+-]/g,''));return i<0?null:i},de=(a,b,u='')=>a===b?a+u:a+' à '+b+u;
const BO={cot:['cotn','cot',0,7,1,0,'Cotation',(a,b)=>`${de(RT[a],RT[b])}, vers ${de(RS[a],RS[b],'°')}`],exp:['expn','exp',1,4,1,0,'Exposition',(a,b)=>de('E'+a,'E'+b)],sk:['skn','sk',0,4,1,0,'Difficulté',(a,b)=>de(CD[a],CD[b])],up:['umin','up',0,2400,100,100,'Montée',(a,b)=>de(a,b,' m')]};
const bo=k=>{const[l,h,,,,,,f]=BO[k];return f(ui[l],ui[h])},cote=k=>{const[l,h,a,b]=BO[k],p=v=>(v-a)/(b-a)*100;return`--a:${p(ui[l])}%;--b:${p(ui[h])}%`};
const duo=k=>{const[l,h,a,b,s,,t]=BO[k],i=(q,w)=>`<input type="range" class="${w}" data-duo="${k}" data-q="${q}" min="${a}" max="${b}" step="${s}" value="${ui[q]}" aria-label="${t}, ${w==='lo'?'au moins':'au plus'}">`;return`<div class="rg"><span>${t} <b id="v-${k}">${bo(k)}</b></span><div class="duo" id="d-${k}" style="${cote(k)}">${i(l,'lo')}${i(h,'hi')}</div></div>`};
const resume=()=>ui.act==='raide'?`${de(RT[ui.cotn],RT[ui.cot])}, ${de('E'+ui.expn,'E'+ui.exp)}, ${bo('up')}${ui.ori.length?', '+ui.ori.join(' ').replace(/W/g,'O'):''}`:`${bo('sk')}, ${bo('up')}`;
const passS=q=>{const c=cd(q);return q.dplus>=ui.umin&&q.dplus<=ui.up&&(c==null?ui.skn===0&&ui.sk===4:c>=ui.skn&&c<=ui.sk)};
const pass=x=>x.r>=ui.cotn&&x.r<=ui.cot&&(x.e==null?ui.expn===1&&ui.exp===4:x.e>=ui.expn&&x.e<=ui.exp)&&climb(x).u<=ui.up&&climb(x).u>=ui.umin&&(!ui.ori.length||(x.o||[]).some(k=>ui.ori.includes(k)));
function rank(x){const v=LI(x);if(!v)return-9;const d=verdict(x),q=v.b?v.b.reduce((a,b)=>a+K.Q[TY[b[1]]],0)/v.b.length:K.Q[v.t];return q-(d.no?3:d.q==='cond'?.7:0)+Math.min(1,Math.log((x.q||0)+1)/4)-(v.t==='none'?3:0)}
function filters(){

 const rose=KD.map((k,j)=>{const p=(a,r)=>[66+r*Math.sin(a*rad),66-r*Math.cos(a*rad)].map(v=>v.toFixed(1)).join(' '),a=j*45;return`<path d="M${p(a-22.5,18)}L${p(a-22.5,64)}A64 64 0 0 1 ${p(a+22.5,64)}L${p(a+22.5,18)}Z" data-ori="${k}" role="checkbox" tabindex="0" aria-checked="${ui.ori.includes(k)}" aria-label="${FR[k]}"/><text x="${p(a,44).split(' ')[0]}" y="${+p(a,44).split(' ')[1]+5}" text-anchor="middle">${k.replace('W','O')}</text>`}).join('');
 return`<details class="fl"${filters.on?' open':''}><summary>Filtres <span>${resume()}</span></summary><div>
 ${ui.act==='raide'?duo('cot')+duo('exp'):duo('sk')}${duo('up')}
 ${ui.act==='raide'?`<div class="rose"><svg viewBox="0 0 132 132" role="group" aria-label="Versants">${rose}</svg><p class="mu">Touche les versants voulus. Aucun choisi : tous.</p></div>`:''}</div></details>`;
}
function results(){
 const el=$('res');if(!el)return;const raide=ui.act==='raide',L=raide?A.filter(pass).map(x=>[rank(x),x]).sort((a,b)=>b[0]-a[0]).map(v=>v[1]):pool().filter(passS);
 el.innerHTML=`<p class="mu">${L.length?`${L.length} ${raide?'descente':'course'}${L.length>1?'s':''} en Suisse et aux abords, les meilleures d’abord.`:'Rien avec ces filtres. Élargis la montée'+(raide?', la cotation, l’exposition ou les versants.':' ou la difficulté.')}</p>`+L.slice(0,shown).map(raide?rowR:q=>rowS(q)).join('')+(L.length>shown?'<p><button class="b" style="width:100%" type="button" id="more">En voir plus</button></p>':'');
}
function ou(){$('oub').innerHTML=seg('act',[['ski','Randonnée'],['raide','Pente raide']],ui.act)+dayseg()+filters()+'<div id="res"></div>';results()}

// ---------- fiche ----------
function near(p){const c=K.cams.map(c=>[km(p,c.p),c]).filter(v=>v[0]<20).sort((a,b)=>a[0]-b[0]).slice(0,3);return c.length?`<h2>Webcams proches</h2><div class="cams">${c.map(([d,c])=>`<div>${K.camPic(c)}${K.camCap(c,'à '+Math.round(d)+' km')}</div>`).join('')}</div>`:''}
function retours(p,id){
 const now=+pd(K.live.days[0]),L=RET.map(o=>({o,own:!!o.r?.includes(id),d:km(p,o.p),g:Math.round((now-pd(o.d))/DAY)})).filter(l=>l.g>=0&&(l.own&&l.g<=30||l.d<12&&l.g<=7)).sort((a,b)=>b.own-a.own||a.g*2+a.d-b.g*2-b.d).slice(0,4);
 return'<h2>Retours de terrain</h2>'+(L.length?`<ul class="ps">${L.map(({o,own,d,g})=>`<li><b>${g===0?'auj.':g+' j'}</b><span><strong>${esc(o.t)}</strong><br>${own?'Ce tracé':'À '+Math.max(1,Math.round(d))+' km'} : ${o.q?'neige '+NT[NQ[o.q]]:o.c?'conditions '+NT[NQ[o.c]]+'s':'pas de note'}${o.u?`, skis aux pieds dès ${o.u} m`:''}.${o.a?' <span class="no">Signes d’avalanche notés.</span>':''} ${o.k?`<a href="https://skitour.fr/sorties/${encodeURIComponent(o.k)}">Skitour${o.au?', '+esc(o.au):''}</a>`:o.i?`<a href="https://www.camptocamp.org/outings/${o.i}">Camptocamp</a>`:''}</span></li>`).join('')}</ul>`:'<p>Aucun retour de moins d’une semaine à moins de 12 km.</p>');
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
function fiche(){
 if(!cur)return;const el=$('fib');if(cur.x){const x=cur.x,p=x.s?.p||x.p,L=K.live.days;if(ui.day>=L.length)ui.day=0;cur.date=L[ui.day];const v=LI(x),d=verdict(x),P=planR(x,pd(cur.date)),b=v?.b||[];
  el.innerHTML=`<h1>${esc(x.n)}</h1><p>${esc(x.t||'')}</p><div class="ch"><span>Ski ${RT[x.r]}</span>${x.e?`<span>E${x.e}</span>`:''}${x.g?`<span>${esc(x.g)}</span>`:''}<span>${esc(ori(x))}</span></div>${seg('day',L.map((d,i)=>[i,up(dj(d,{weekday:'long',day:'numeric'}))]),ui.day)}
  <div class="vd ${d.c}"><b>${d.t}</b>${d.p}</div>
  <div class="big3"><div><b>+${r10(climb(x).u)} m</b>montée</div><div><b>${x.z} m</b>point haut</div><div><b>${x.f&&!x.f.m?x.f.mx:steep(x)}°</b>${x.f&&!x.f.m?'mesurés':'d’après le topo'}</div>${v?`<div><b>${v.h!=null?r10(v.h)+' cm':'?'}</b>de neige</div><div><b>${Math.round(v.f||0)} cm</b>frais en 3 jours</div><div><b>${v.l?K.lvl(v):'?'}</b>danger</div>`:''}</div>${acts('r'+x.i,'https://www.camptocamp.org/routes/'+x.i,'Topo')}
  <h2>L’horaire</h2>${P?slider(ui.dep??P.dep):''}<div id="hor">${horR()}</div>
  ${b.length?`<h2>La neige du haut en bas</h2><ul class="ps">${b.map((q,i)=>`<li><b style="font-size:16px">${q[0]} m</b><span>${snow({t:TY[q[1]]})}</span></li>`).join('')}</ul>${v.v?.[0]?`<p class="mu">Vent récent : ${v.v[0]} km/h, ${esc(v.v[2])}. ${v.d?`0 °C vers ${v.d.fz} m, rafales ${v.d.gust} km/h.`:''}</p>`:''}`:''}
  ${v?.p?.length?`<h2>Ce que vise le bulletin</h2><p>${up(v.p.map(y=>K.PB[y]||y).join(', '))}, sur ce versant et à cette altitude. Région ${esc(v.g)}.</p>`:''}${retours(p,x.i)}${near(p)}`;}
 else{const q=cur.q,g=good(q),L=S.days.map((d,i)=>[i,up(dj(d.date,{weekday:'short',day:'numeric'})),d.pool.some(y=>y.id===q.id)]).filter(v=>v[2]),p=[(q.bb[0]+q.bb[2])/2,(q.bb[1]+q.bb[3])/2];cur.q=pool().find(y=>y.id===q.id)||q;cur.date=S.days[ui.day].date;
  el.innerHTML=`<h1>${esc(q.tgt)}</h1><p>${esc(q.name)}</p><div class="ch"><span>${esc(q.diff||'?')}</span><span>${esc(q.region||'')}</span></div>${seg('day',L,ui.day)}
  <div class="vd ${q.rrMax<=.5?'go':q.rrMax<=1?'mid':'no'}"><b>${g[0]} : ${q.good} % de bonne neige</b>Risque ${nf(q.rrMax,2)} au plus sur le tracé, pour une limite de 1.${q.expoMax>1?' Une pente au-dessus du tracé peut partir : ne traîne pas dessous.':''}</div>
  <div class="big3"><div><b>+${r10(q.dplus)} m</b>montée</div><div><b>${q.talt||q.zMax} m</b>sommet</div><div><b>${len(q)?nf(len(q))+' km':'?'}</b>de tracé</div></div>${acts('s'+q.id,q.url,'Topo CAS')}${PASS[q.id]?`<p><b>Sur le tracé :</b> ${pas(PASS[q.id])}, d’après swisstopo.</p>`:''}
  <h2>L’horaire</h2>${slider(ui.dep??8.5)}<div id="hor">${horS()}</div>${q.warn?.length?`<h2>Attention</h2>${q.warn.map(w=>`<p>${esc(up(String(w)))}.</p>`).join('')}`:''}${q.timing?`<p>${esc(up(q.timing))}.</p>`:''}${retours(p,-1)}${near(p)}`;}
}
function open(id){const n=+id.slice(1);if(id[0]==='r'){if(!R[n])return;cur={x:R[n]}}else{let q=pool().find(y=>y.id===n);if(!q){const i=S.days.findIndex(d=>d.pool.some(y=>y.id===n));if(i<0)return toast('Cette course n’est pas dans le classement du jour.');ui.day=i;q=pool().find(y=>y.id===n)}cur={q}}ui.dep=ui.keep===id?ui.kdep??null:null;$('fib').scrollTop=0;go('fiche');$('fib').scrollTop=0}

// ---------- Ma sortie, Conditions ----------
function sortie(){const id=ui.keep;$('sob').innerHTML=id?`<p>Ta sortie gardée, avec les conditions du jour choisi.</p>${dayseg()}${id[0]==='r'?rowR(R[+id.slice(1)]):(q=>q?rowS(q):'<p>Cette course n’est pas dans le classement de ce jour.</p>')(pool().find(y=>y.id===+id.slice(1)))}<p><button class="b p" style="width:100%" type="button" data-o="${id}">Ouvrir la fiche et l’horaire</button></p><h2>Avant de partir</h2><ul class="ps"><li><b>17 h</b><span>La veille : relis le bulletin, il peut changer la décision.</span></li><li><b>Matin</b><span>Regel, vent, neige fraîche : compare avec ce qui est annoncé ici.</span></li><li><b>Pied</b><span>Dernier point pour renoncer sans regret.</span></li></ul>`:`<h2>Pas encore de sortie</h2><p>Ouvre une course dans « Où aller » ou sur la carte, puis touche « Garder ». Elle arrive ici avec son horaire.</p><p><a class="b p" href="#ou">Choisir une course</a></p>`}
function cond(){
 const c=map.getCenter(),p=[c.lat,c.lng],r=K.regAt(...p),V=K.live,Z=V.st.map(s=>[km(p,[s.lat,s.lon]),s]).filter(v=>v[0]<30).sort((a,b)=>a[0]-b[0]).slice(0,4);
 $('cob').innerHTML=`<p class="mu">Autour du centre de la carte. Déplace la carte pour changer de région.</p>`+(r?`<h1>${esc(r.n)}</h1><p><span class="lv" style="background:${K.LV[r.l]||'#ccc'};${r.l>3?'color:#fff':''}">${K.lvl(r)}</span> <b>Danger ${['inconnu','faible','limité','marqué','fort','très fort'][r.l||0]}</b></p>${r.pr?.length?`<ul class="ps">${r.pr.map(q=>`<li><b style="font-size:15px">${q[2]?'≥ '+esc(q[2]):'Partout'}</b><span><strong>${esc(up(K.PB[q[0]]||q[0]))}</strong><br>${esc(String(q[1]||'').replace(/W/g,'O')||'tous versants')}</span></li>`).join('')}</ul>`:''}`:'<p>Hors de la zone du bulletin suisse.</p>')
 +`<p><a href="https://whiterisk.ch/fr/conditions">Lire le bulletin complet du SLF</a></p><h2>Stations proches</h2>${Z.length?`<ul class="ps">${Z.map(([d,s])=>`<li><b style="font-size:16px">${s.z} m</b><span><strong>${esc(s.name)}</strong><br>${esc(K.staTxt(s))}</span></li>`).join('')}</ul>`:'<p>Aucune station à moins de 30 km.</p>'}`+retours(p,-1)+near(p);
}

// ---------- carte ----------
const PRE=[['Où skier','Qualité de la neige, itinéraires, sommets, cabanes',{col:'ski',iti:true,som:true,cab:true,dan:false,sor:false,sta:false,cam:false},false],['Pente raide','Raideur des pentes, descentes dès 4.1',{col:'pen',iti:false,som:false,cab:false,dan:false,sor:false,sta:false,cam:false},true],['Avalanche','Risque, danger par région, sorties récentes',{col:'ris',iti:false,som:false,cab:false,dan:true,sor:true,sta:false,cam:false},false],['Repérage','Sans couleur, webcams, stations, itinéraires',{col:'non',iti:true,som:true,cab:true,dan:false,sor:false,sta:true,cam:true},false]];
const CN={ski:'Qualité de la neige',typ:'Type de neige',ris:'Risque d’avalanche',hau:'Hauteur de neige',pen:'Raideur des pentes',non:'Carte seule'};
const isPre=p=>Object.entries(p[2]).every(([k,v])=>K.set[k]===v)&&ui.des===p[3];
// Couches sans effet dans la zone affichée : en gris, avec la raison
async function etats(){
 if(!map||$('p-couches').hidden)return;const E=await K.etat(),b=map.getBounds(),n=A.filter(x=>pass(x)&&b.contains(x.s?.p||x.p)).length;E.cdes=n?[0,`${n} dans la zone affichée`]:[1,'Aucune dans la zone affichée avec tes filtres'];
 for(const l of document.querySelectorAll('[data-ly]')){const e=E[l.dataset.ly]||[0,''],t=l.querySelector('.st');l.classList.toggle('gris',!!e[0]);t.textContent=e[1];t.hidden=!e[1]}
}
function hint(){const l=map&&map.getZoom()<K.zMin?[K.set.iti&&'les itinéraires',K.set.som&&'les sommets',K.set.cab&&'les cabanes'].filter(Boolean):[];$('hint').hidden=!l.length;$('hint').textContent='Zoome davantage pour voir '+(l.length>1?l.slice(0,-1).join(', ')+' et ':'')+l.at(-1)}
function chrome(){
 $('nlay').textContent=['iti','som','cab','dan','sor','sta','cam'].filter(k=>K.set[k]).length+(ui.des?1:0)+(K.set.col!=='non'?1:0);const sub=[K.set.iti&&'itinéraires',ui.des&&'pente raide'].filter(Boolean).join(', ');
 $('pt').innerHTML=`<b>${CN[K.set.col]}</b><small>${K.live?esc(up(dj(K.live.days[0],{weekday:'short',day:'numeric',month:'short'})))+(sub?' · ':''):''}${sub}</small>`;
 $('pre').innerHTML=PRE.map((p,i)=>`<button type="button" data-pre="${i}" aria-pressed="${isPre(p)}"${ui.vue===i&&!PRE.some(isPre)?' class="mod"':''}>${p[0]}<small>${ui.vue===i&&!PRE.some(isPre)?'Modifiée : touche pour la rétablir':p[1]}</small></button>`).join('');$('cdes').checked=ui.des;pill();hint();etats();
}
function pill(){if(!map||!K.live)return;const c=map.getCenter(),r=K.regAt(c.lat,c.lng),b=$('bdan');b.hidden=!r?.l;if(r?.l){b.textContent='Danger '+K.lvl(r);b.style.background=K.LV[r.l];b.style.color=r.l>3?'#fff':'#2b2420';b.setAttribute('aria-label',`${r.n}, danger ${K.lvl(r)}. Ouvrir les conditions`)}}
function dots(){des.clearLayers();if(!ui.des)return;const z=map.getZoom(),b=map.getBounds().pad(.1);for(const x of A){const p=x.s?.p||x.p;if(!pass(x)||!b.contains(p))continue;L.circleMarker(p,{radius:z<9.75?4:z<12?7:10,color:'#fffaf0',weight:z<9.75?1:2,fillColor:RC[Math.min(3,x.r)],fillOpacity:1,bubblingMouseEvents:false}).on('click',()=>here(L.latLng(p))).addTo(des)}}
function here(ll,note='',R=[]){ // toutes les courses sous le doigt
 const q=map.latLngToContainerPoint(ll),N=ui.des?A.filter(pass).map(x=>[q.distanceTo(map.latLngToContainerPoint(x.s?.p||x.p)),x]).filter(v=>v[0]<26).sort((a,b)=>a[0]-b[0]).slice(0,8).map(v=>rowR(v[1])):[];
 const n=N.length+R.length;sheet(`<h2>${n?`${n} course${n>1?'s':''} ici`:'Tracé sans topo'}</h2>`+note+R.join('')+N.join(''));L.circleMarker(ll,{radius:16,color:'#d11f7a',weight:4,fill:false,interactive:false}).addTo(hot);if(!note||R.length||N.length)lift(ll);
}
const lift=ll=>{const h=map.getSize().y,y=map.latLngToContainerPoint(ll).y;if(y>h*.42)map.panBy([0,y-h*.3])};
const line=r=>r[6].map(g=>[...Array(g.length/2)].map((_,i)=>[g[i*2],g[i*2+1]])),trait=r=>L.polyline(line(r),{color:'#d11f7a',weight:9,opacity:.5,interactive:false}).addTo(hot);
const rowI=r=>{const q=pool().find(y=>y.id===r[0]),p=PASS[r[0]];return q?rowS(q):`<div class="it"><b>${esc(r[2]||'?')}</b><strong>${esc(r[3]||r[1])}${r[4]?', '+r[4]+' m':''}</strong><small>${esc(r[1])}${p?'<br>'+pas(p):''}<br><a href="${esc(r[5])}">Topo du Club alpin</a></small></div>`};
const lk=k=>k<1?r10(k*1000)+' m':nf(k)+' km',pas=p=>[p[0]&&lk(p[0])+' avec prudence accrue',p[1]&&lk(p[1])+' à pied'].filter(Boolean).join(', ');
K.onRoute=h=>{ // toutes les courses qui passent par le segment touché
 const q=map.latLngToLayerPoint(h.ll),N=[];for(const k in IT){const r=IT[k];if(!r[5])continue;r.B??=L.latLngBounds(line(r).flat()).pad(.05);if(!r.B.contains(h.ll))continue;let d=99;for(const g of line(r)){const P=g.map(p=>map.latLngToLayerPoint(p));for(let i=1;i<P.length;i++)d=Math.min(d,L.LineUtil.pointToSegmentDistance(q,P[i-1],P[i]))}if(d<Math.max(4,30/(40075016*.69/256/2**map.getZoom())))N.push(r)}
 const inP=r=>pool().some(y=>y.id===r[0]);N.sort((a,b)=>inP(b)-inP(a));const f=h.n[1],fl=f?`<p>La flèche de swisstopo indique ${f===1||f===10?'un tracé de montée':'un tracé de descente'}${f>9?', à son départ':''}.</p>`:'',t=h.n[0]?`<p>${h.n[0]===1?'Tracé pointillé : passage à pied, skis portés.':'Tracé tireté : prudence accrue (avalanche, crevasses, lac ou passage délicat).'}</p>`:'';
 here(h.ll,t+fl,N.slice(0,12).map(rowI));if(N[0])trait(N[0])};
K.onPoint=({v,r,p,hs,rk})=>{sheet(`<h2>${v.t==='none'?'Pas assez de neige':esc(K.TN[v.t])}</h2><div class="ch">${v.t==='none'?'':`<span>${hs}</span><span class="sn" style="--c:${K.qual(v.t)[1]}">qualité ${K.qual(v.t)[2].toLowerCase()}</span>`}</div><p>${v.sl?`<b>Risque ${rk}</b>, pour une limite de 1.`:'Terrain presque plat.'}</p>${r?`<p><span class="lv" style="background:${K.LV[r.l]||'#ccc'}">${K.lvl(r)}</span> ${esc(r.n)}${r.pr?.length?' : '+[...new Set(r.pr.map(x=>K.PB[x[0]]||x[0]))].join(', '):''}</p>`:''}<p class="mu">Calcul de Mounty pour le ${dj(K.live.days[0])}, à environ 50 m près.</p>`);L.circleMarker(p,{radius:9,color:'#d11f7a',weight:4,fill:false,interactive:false}).addTo(hot);lift(p)};
// un but : ses topos évalués par Mounty d'abord, puis les autres, du plus facile au plus dur
const SRC={c:['Camptocamp','https://www.camptocamp.org/routes/'],s:['Skitour','https://skitour.fr/topos/']},CAS=['F','PD','AD','D','TD','ED'];
const dif=t=>t[0]==='a'?(CAS.indexOf(t[3].replace(/[+-]/g,''))+1||9)*10+(t[3].includes('+')?2:t[3].includes('-')?-2:0):t[3]?+t[3]*10+4:99;
const rowT=t=>{const u=t[0]==='a'?IT[t[1]]?.[5]:SRC[t[0]][1]+t[1];return`<a class="it" href="${esc(u||'https://www.sac-cas.ch/fr/')}"><b>${esc(t[3]||'?')}</b><strong>${esc(up(t[2]))}</strong><i aria-hidden="true">›</i><small>${[t[0]==='a'?'Club alpin':SRC[t[0]][0],t[4]&&'+'+r10(t[4])+' m',t[6]&&'E'+t[6],t[5].map(k=>FR[k]||k).join(', ')].filter(Boolean).join(' · ')}</small></a>`};
function topos(T){const P=new Map(pool().map(q=>[q.id,q])),I=[],O=[];for(const t of T){if(t[0]==='c'&&R[t[1]])I.push(rowR(R[t[1]]));else if(t[0]==='a'&&P.has(t[1]))I.push(rowS(P.get(t[1]),up(t[2])));else O.push(t)}
 O.sort((a,b)=>dif(a)-dif(b));return(I.length?`<p class="gr">Avec la neige et le risque du jour</p>${I.join('')}`:'')+(O.length?`<p class="gr">${I.length?'Autres topos':'Topos'}</p>${O.map(rowT).join('')}`:'')}
async function ici(p){hot.clearLayers();L.circleMarker(p,{radius:19,color:'#d11f7a',weight:4,fill:false,interactive:false}).addTo(hot);lift(L.latLng(p));const el=$('ici'),r=K.regAt(...p),v=await K.snowAt(L.latLng(p)).catch(()=>null);if(!el?.isConnected)return;el.innerHTML=(r?.l?`<span class="lv" style="background:${K.LV[r.l]};${r.l>3?'color:#fff':''}">${K.lvl(r)}</span> `:'')+(v&&K.live?`${v.t==='none'?'Pas assez de neige ici':snow(v)}, le ${dj(K.live.days[0])}`:'')}
K.onSom=s=>{const n=s[5].length;sheet(`<h2>${esc(s[0])}${s[1]?', '+s[1]+'\u00a0m':''}</h2><p id="ici"></p><p class="mu">${n} topo${n>1?'s':''} à ski</p>${topos(s[5])}`);ici([s[2],s[3]])};
K.onHut=h=>{const w={couchage:`Hors gardiennage : ${h.win?h.win+' places':'couchage possible'}${h.chauf?', avec chauffage':''}.`,ferme:'Fermée quand elle n’est pas gardée.',cle:'Hors gardiennage, il faut une clé.',libre:`Non gardée${h.win?', '+h.win+' places':''}.`}[h.hors],[E,N]=lv95(h.p),tel=h.tel&&h.tel.replace(/\(0\)/,'').match(/\+?[\d\s./-]{8,}/)?.[0].replace(/[^\d+]/g,'');
 const l=[h.sac&&[h.sac,'Fiche du Club alpin'],h.url&&[h.url,'Site de la cabane'],h.c&&['https://www.camptocamp.org/waypoints/'+h.c,'Camptocamp']].filter(Boolean);if(!l.length)l.push([`https://map.geo.admin.ch/#/map?lang=fr&center=${Math.round(E)},${Math.round(N)}&z=9&layers=ch.swisstopo.unterkuenfte-winter`,'Voir chez swisstopo']);
 sheet(`<h2>${esc(h.n)}${h.z?', '+h.z+'\u00a0m':''}</h2><p id="ici"></p>${h.cap||w?`<p>${h.cap?`<b>${h.cap} places</b> en saison. `:''}${w||''}</p>`:''}${h.per?`<p>Gardée ou accessible : ${esc(h.per)}.</p>`.replace('..','.'):''}<div class="act hl">${tel?`<a class="b p" href="tel:${tel}">Appeler</a>`:''}${l.map((v,i)=>`<a class="b${!tel&&!i?' p':''}" href="${esc(v[0])}">${v[1]}</a>`).join('')}</div>${h.c&&(h.cap||w||h.per)?'<p class="mu">Places et accès d’après Camptocamp. Vérifie l’ouverture auprès de la cabane.</p>':''}${h.t?topos(h.t):''}`);ici(h.p)};
const allerA=(p,f)=>{map.setView(p,Math.max(13,map.getZoom()),{animate:false});f()};
K.onSet=chrome;K.desOn=()=>ui.des;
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
 if(d.o)return open(d.o);if(d.som){const s=K.som[+d.som];return allerA([s[2],s[3]],()=>K.onSom(s))}if(d.hut){const h=K.cab[+d.hut];return allerA(h.p,()=>K.onHut(h))}if(d.act){ui.act=d.act;shown=12;save();return ou()}
 if(d.day!=null){ui.day=+d.day;save();const h=location.hash;return h==='#fiche'?fiche():h==='#sortie'?sortie():ou()}
 if(d.ori){ui.ori=ui.ori.includes(d.ori)?ui.ori.filter(k=>k!==d.ori):[...ui.ori,d.ori];filters.on=true;save();dots();return ou()}
 if(d.pre!=null){const p=PRE[+d.pre];Object.assign(K.set,p[2]);ui.des=p[3];ui.vue=+d.pre;save();K.redraw();dots();chrome();return go('carte')}
 if(d.keep){const on=ui.keep!==d.keep;ui.keep=on?d.keep:null;ui.kdep=on?ui.dep:null;save();t.textContent=on?'Retirer':'Garder';return toast(on?'Gardée dans « Ma sortie ».':'Retirée de « Ma sortie ».')}
 if('back' in d)return history.length>1?history.back():go('carte');
 if(t.id==='more'){shown+=12;return results()}
 if(t.id==='see'){const x=cur.x,q=cur.q,p=x?x.s?.p||x.p:null;if(x&&!ui.des){ui.des=true;save();chrome()}go('carte');setTimeout(()=>{map.invalidateSize();if(x)map.setView(p,14,{animate:false});else map.fitBounds([[q.bb[0],q.bb[1]],[q.bb[2],q.bb[3]]],{paddingTopLeft:[70,30],paddingBottomRight:[70,$('app').clientHeight*.5],animate:false});dots();if(x)here(L.latLng(p));else if(IT[q.id]){if(!K.set.iti||K.set.col==='pen'){K.set.iti=true;if(K.set.col==='pen')K.set.col='ski';K.redraw();chrome()}sheet('<h2>La course sur la carte</h2>'+rowS(q));trait(IT[q.id])}},60)}
});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.dataset?.ori){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}if(e.key==='Escape')sheet()});
document.addEventListener('input',e=>{
 const i=e.target.id,v=+e.target.value;if(i==='q'){const q=norm(e.target.value).trim();const W=q.split(' '),ok=n=>W.every(w=>norm(n).includes(w)),top=(L,n)=>L.map((x,i)=>[n(x),i]).filter(v=>ok(v[0])).sort((a,b)=>norm(b[0]).startsWith(q)-norm(a[0]).startsWith(q)),bt=(a,i,h,s)=>`<button type="button" class="it" data-${a}="${i}"><b class="${a==='hut'?'kh':'km'}">${K.pic[a==='hut'?'cab':K.som[i][4]?'col':'som']}</b><strong>${esc(h)}</strong><i aria-hidden="true">›</i><small>${s}</small></button>`;
  $('qr').innerHTML=q.length<2?'':top(K.som,s=>s[0]).slice(0,8).map(([n,i])=>bt('som',i,n+(K.som[i][1]?', '+K.som[i][1]+'\u00a0m':''),K.som[i][5].length+' topo'+(K.som[i][5].length>1?'s':''))).join('')+top(K.cab,h=>h.n).slice(0,5).map(([n,i])=>bt('hut',i,n+(K.cab[i].z?', '+K.cab[i].z+'\u00a0m':''),'Cabane ou refuge')).join('')+A.filter(x=>q.split(' ').every(w=>norm(name(x)).includes(w))).slice(0,12).map(rowR).join('')+pool().filter(y=>norm(y.tgt+' '+y.name).includes(q)).slice(0,6).map(q=>rowS(q)).join('')||'<p>Rien à ce nom.</p>';return}
 if(i==='f-dep'){ui.dep=v;$('v-dep').textContent=hm(v);if(ui.keep===(cur.x?'r'+cur.x.i:'s'+cur.q.id))ui.kdep=v;save();$('hor').innerHTML=cur.x?horR():horS();return}
 if(i==='pace'||i==='f-pace'){st.pace=ui.pace=v;save();for(const q of['pace','f-pace'])if($(q)){$(q).value=v;$('v-'+q).textContent=v+' m/h'}if($('hor')&&cur){if(cur.x&&ui.dep==null){const P=planR(cur.x,pd(cur.date));if(P&&$('f-dep')){$('f-dep').value=P.dep;$('v-dep').textContent=hm(P.dep)}}$('hor').innerHTML=cur.x?horR():horS()}return}
 const k=e.target.dataset.duo;if(!k)return;const[l,h,,,,g]=BO[k],q=e.target.dataset.q;const o=q===l?h:l;ui[q]=q===l?Math.min(v,BO[k][3]-g):Math.max(v,BO[k][2]+g);if(q===l?ui[h]<ui[l]+g:ui[l]>ui[h]-g)ui[o]=ui[q]+(q===l?g:-g); // une poignée pousse l'autre
 $('d-'+k).querySelectorAll('input').forEach(n=>{n.value=ui[n.dataset.q]});
 $('v-'+k).textContent=bo(k);$('d-'+k).style.cssText=cote(k);document.querySelector('.fl summary span').textContent=resume();filters.on=true;save();results();dots();
});
$('oub').addEventListener('toggle',e=>{filters.on=e.target.open},true);
$('bfind').onclick=find;$('bsos').onclick=sos;$('bgps').onclick=position;$('blay').onclick=()=>go('couches');$('bdan').onclick=()=>go('cond');$('sx').onclick=()=>sheet();$('pill').onclick=()=>{const h=$('mleg').hidden=!$('mleg').hidden;$('pill').setAttribute('aria-expanded',!h)};
$('cdes').onchange=e=>{ui.des=e.target.checked;save();dots();K.legend();chrome()};$('pace').value=st.pace=ui.pace=Math.max(300,Math.min(800,+ui.pace||500));$('v-pace').textContent=ui.pace+' m/h';
const gros=()=>{$('gros').checked=ui.gros;document.documentElement.style.setProperty('--k',ui.gros?1.3:1)};gros();$('gros').onchange=e=>{ui.gros=e.target.checked;save();gros()};

(async()=>{
 const J=f=>fetch(f).then(r=>{if(!r.ok)throw 0;return r.json()});let D;try{[D,S]=await Promise.all([J('data.json'),J('../summary.json').catch(()=>({days:[]}))])}catch(e){return toast('Les données ne se chargent pas. Recharge la page.')}
 PASS=await J('passages.json').catch(()=>({}));RET=(await J('live/retours.json').catch(()=>({r:[]}))).r;const B=[];for(const x of D){if(x.k==='r'){A.push(x);R[x.i]=x}else if(x.k==='c')C.push(x);else if(x.k==='b')B.push(x)}
 map=L.map('map',{minZoom:7,maxZoom:16,zoomSnap:.5,attributionControl:false,zoomControl:false,preferCanvas:true,maxBounds:[[45.4,6.2],[47.9,11]]}).setView([46.45,7.45],10);window.__m=map;
 L.control.attribution({prefix:false,position:'topright'});des=L.layerGroup().addTo(map);hot=L.layerGroup().addTo(map);gps=L.layerGroup().addTo(map);$('bin').onclick=()=>map.zoomIn();$('bout').onclick=()=>map.zoomOut();
 await K.start({map,A,B,lv95,patch,scol,SC});K.routes().then(r=>{for(const x of r)IT[x[0]]=x});
 map.on('moveend',()=>{dots();pill();hint()});$('hint').onclick=()=>map.setZoom(10);for(const e of document.querySelectorAll('[data-bar]')){const c=e.dataset.bar==='pen'?SC.map(v=>v[1]):K.pal[e.dataset.bar].slice();if(e.dataset.bar==='ski')c.reverse();e.style.background=`linear-gradient(90deg,${c.map((v,i)=>`${v} ${i/c.length*100}% ${(i+1)/c.length*100}%`).join(',')})`}dots();chrome();{const t=K.live&&new Date(K.live.at),h=t?(Date.now()-t)/36e5:99;$('maj').textContent=t?`Neige et risque calculés le ${K.day(K.live.at)} à ${K.clock(K.live.at)}, d’après le bulletin du ${K.day(K.live.pub)}. Mise à jour deux fois par jour.`:'';if(h>30)toast(t?`Attention : données du ${K.day(K.live.at)}, pas mises à jour depuis.`:'La neige du jour ne se charge pas.')}
 addEventListener('hashchange',show);show();
})();
}
