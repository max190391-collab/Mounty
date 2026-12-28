// Pente raide : points clés, plan B, et âge réel des retours de terrain. Repris de l'outil privé « Préparer une pente raide », sans avis ni note personnelle.
// Chargé après engine.js ; app.js fournit la météo mesurée (live/hist.json) et l'horaire (planR).
window.Terrain=(()=>{
const TY=['none','powder','cold_old','spring','spring_am','wind_slab','wind_affected','wind_crust','sun_crust','wet','rain_crust','old','thin','powder_wind'];
const EX=['','la chute glisse sans obstacle','quelques obstacles aggravent la chute','barres ou rochers : mort probable en cas de chute','hautes barres : mort quasi certaine en cas de chute'];
const r10=x=>Math.round(x/10)*10,jm=d=>d.toLocaleDateString('fr-CH',{day:'numeric',month:'long',timeZone:'UTC'}),HC=new Map;
const today=()=>pd(new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Zurich'})),age=d=>Math.max(0,Math.round((today()-pd(d))/DAY));
let HI=null;

// ---------- ce que la météo mesurée a fait à une pente depuis 7 jours, par demi-journée ----------
function evol(x){
 if(!HI)return null;if(HC.has(x.i))return HC.get(x.i);const p=x.s?.p||x.p,z=x.s?.z||x.z,med=L=>{const v=L.filter(a=>a!=null).sort((a,b)=>a-b);return v.length?v[v.length>>1]:null};
 const near=(ok,dz,n)=>HI.s.map(s=>[km(p,s.p)+Math.abs(s.z-z)/dz,km(p,s.p),s]).filter(v=>v[1]<25&&Math.abs(v[2].z-z)<900&&ok(v[2])).sort((a,b)=>a[0]-b[0]).slice(0,n).map(v=>v[2]);
 const sn=near(s=>s.b.some(b=>b[0]!=null)&&!s.w,60,3),wi=near(s=>s.w,40,2),ta=near(s=>s.b.some(b=>b[5]!=null),80,3),ra=near(s=>s.b.some(b=>b[7]!=null),60,3);if(!ta.length||!sn.length&&!wi.length){HC.set(x.i,null);return null}
 const N=HI.s[0].b.length,B=[],t0=+pd(HI.d0);
 for(let i=0;i<N;i++){const am=i%2,W=wi.map(s=>[s,s.b[i]]).filter(v=>v[1][1]!=null).sort((a,b)=>b[1][3]-a[1][3]||b[1][1]-a[1][1])[0],T=j=>med(ta.map(s=>s.b[i][j]==null?null:s.b[i][j]-(z-s.z)*.0065));
  const cl=med(ra.map(s=>{const m=Math.max(...s.b.filter((_,k)=>k%2===am).map(b=>b[7]||0));return m>60&&s.b[i][7]!=null?Math.min(1,s.b[i][7]/m):null}))??.5;
  B.push({d:new Date(t0+(i+am>>1)*DAY),am,n:med(sn.map(s=>s.b[i][0]))||0,w:W?.[1][1]??null,g:W?.[1][2]??null,h:W?.[1][3]||0,f:W?.[1][4]??null,st:W?.[0].n,hi:Math.min(...ta.map(s=>s.b[i][5]==null?99:s.b[i][5]-(z-s.z)*.0065)), // le plus bas des trois : un capteur au soleil surestime
   lo:T(6),cl})}
 let cu=-60;for(const b of B){let mx=-150;const S=x.s?sunDay(x,b.d).P:null,ir=95*(.15+.85*b.cl); // de nuit la surface perd ou gagne, de jour le soleil s'ajoute
  for(let h=b.am?0:12;h<(b.am?12:24);h+=.5){const q=S&&h>=4.5&&h<=21?S[Math.round((h-4.5)*6)]:null,day=h>7.5&&h<17,sw=(q?.w||0)*1000*b.cl+(day?60:0),T=b.lo+(b.hi-b.lo)*(day?.8:.3);cu=Math.min(400,Math.max(-150,cu+(.27*sw-ir+(4+.25*(b.w??15)*.6)*T)*.5));mx=Math.max(mx,cu)}
  b.e=mx}
 const o={B,t0,wi:wi[0]?.n};HC.set(x.i,o);return o;
}
const since=(x,d)=>{const v=evol(x);if(!v)return null;const i=Math.round((+pd(d)-v.t0)/DAY)*2;return i<0?null:v.B.slice(i)};
// Un retour du jour d décrit-il encore la surface de x ? f de 0 à 1, s : 0 encore valable, 1 a pu changer, 2 dépassé, 3 inconnu ; R : les raisons.
function valid(x,d){
 const g=age(d),L=since(x,d);if(!L)return{f:g>7?.05:Math.exp(-g/3)*.6,s:g>7?2:3,R:[g>7?'plus de 7 jours, trop ancien pour juger la surface':'pas de station proche pour suivre la météo depuis']};
 const R=[],n=L.reduce((s,b)=>s+b.n,0),h=L.reduce((s,b)=>s+b.h,0),W=L.reduce((a,b)=>(b.w??0)>(a?.w??0)?b:a,null),M=L.reduce((a,b)=>b.e>(a?.e??-999)?b:a,null),T=Math.max(...L.map(b=>b.hi<90?b.hi:-99));let f=Math.exp(-g/14);
 if(n>=5){f*=n>=15?.12:n>=10?.3:.6;R.push(`${Math.round(n)} cm de neige tombés`)}
 if(h>=2&&W){f*=h>=12?.2:h>=5?.4:.65;R.push(`vent jusqu’à ${W.w} km/h le ${jm(W.d)}`)}
 if(!x.s){if(T>2){f*=.45;R.push(`redoux jusqu’à ${Math.round(T)} °C`)}} // tracé entier, versants mêlés : pas de bilan au soleil, seulement la température
 else if(M&&M.e>60){f*=M.e>220?.25:.45;R.push(M.e>220?`neige humidifiée le ${jm(M.d)}`:`surface ramollie le ${jm(M.d)}, croûte probable au regel`)}
 return{f,s:f>=.55?0:f>=.28?1:2,R:R.length?R:['ni neige, ni vent, ni fonte notables depuis']};
}
function sim(x,o){ // ressemblance de 0 à 1 ; o : {p,z,o orientations,s cotation}
 const p=x.s?.p||x.p,d=km(p,o.p),az=x.s?[x.s.a]:(x.o||[]).map(k=>DIR[k]);if(d>30)return 0;
 const a=az.length&&o.o?.length?Math.min(...az.flatMap(u=>o.o.map(k=>adf(u,DIR[k])))):null,fa=a==null?.45:a<=30?1:a<=50?.8:a<=95?.3:.08,m=parseFloat(o.s);
 return Math.exp(-d/14)*fa*Math.exp(-Math.abs((o.z||x.z-400)-x.z)/600)*(m>=4?1:m>=3?.8:.6)*((o.o?.length||0)>3?.8:1);
}

// ---------- points clés ----------
// Passages à 40° et plus sur la trace GPS, regroupés par altitude : [haut, bas, raideur max].
function passages(x){
 if(!x.f||x.f.m)return[];const q=x.f.z.map((z,i)=>[z,x.f.s[i]]).filter(p=>p[1]>=40).sort((a,b)=>b[0]-a[0]),G=[];
 for(const[z,s]of q){const g=G[G.length-1];if(g&&g[1]-z<60){g[1]=z;g[2]=Math.max(g[2],s)}else G.push([z,z,s])}
 return G.sort((a,b)=>b[2]-a[2]).slice(0,2).sort((a,b)=>b[0]-a[0]);
}
// Renvoie {K:[[titre, vérifier, passer, renoncer si]], T:[dangers à chercher], top, foot, P (horaire), note}
function points(x,v,d,planR){
 const l=x.kl,b=l?.b,p=v?.p||[],top=l?Math.min(r10(b[0][0]+.08*l.h),r10(x.z)):r10(x.s?.z&&!x.hd?x.s.z:x.z),foot=l?r10(top-l.h):x.hd?r10(x.z-x.hd):null,or=a=>FR[KD[Math.round(a/45)%8]],off=l&&x.o&&x.o.every(o=>adf(DIR[o],b[0][1])>60),P=x.s&&planR(x,pd(d)),G=passages(x),K=[];
 const niv=z=>l&&v?.b?v.b.reduce((m,c)=>Math.abs(c[0]-z)<Math.abs(m[0]-z)?c:m):null,plq=z=>{const n=niv(z);return n&&(n[3]===1||TY[n[1]]==='wind_slab')?' Le calcul y voit une neige déposée par le vent.':''},haut=(a,c)=>r10(a)-r10(c)>20?`de ${r10(a)} à ${r10(c)} m`:`vers ${r10(a)} m`;
 K.push([foot?`La ligne vue d’en bas, vers ${foot} m`:'La ligne vue d’en bas','Lis toute la pente : cassures, dépôts d’avalanche, surface lisse et bombée, corniche, rochers. Repère un endroit où t’arrêter, sur le bord et hors de l’axe.','Observe de loin, sans t’attarder sous la pente.','la pente a purgé récemment, paraît chargée, ou reste invisible.']);
 if(l&&(l.m>=20||l.g===2))K.push(['La pente au-dessus',`${l.m>=20?`Environ ${r10(l.m)} % du terrain autour du haut dépasse 50°. `:''}${l.g===2?'Les parois ramènent neige et pierres dans le couloir. ':''}Regarde la neige accrochée aux rochers et les corniches.`,`Reste hors de l’axe et ne t’arrête pas dessous.${P?.S.on!=null?` Le soleil arrive vers ${hm(P.S.on)}.`:''}`,'de la neige ou des pierres tombent, le soleil chauffe les parois, ou un groupe est au-dessus.']);
 const first=G[0]&&top-G[0][0]<60?G.shift():null,es=first?first[2]:null;
 K.push([`${es?'L’entrée raide':'L’entrée'}, ${first?haut(Math.max(top,first[0]),first[1]):`vers ${top} m`}${l&&!off?`, versant ${or(b[0][1])}`:''}`,`${es?`Jusqu’à ${es}° sur la trace GPS. `:l?`Environ ${Math.round(b[0][2]/5)*5}° sur le modèle de terrain. `:''}Avant, sur une petite pente sans danger de même orientation, sonde au bâton et isole un petit bloc. Au bord, vérifie la corniche et l’épaisseur de neige soufflée.${plq(top)}`,'Entre par le bord le plus sain, à pied ou en dérapage. L’autre attend à l’abri, en vue.','une couche dure repose sur une couche molle, la corniche barre le passage, ou tu trouves de la glace ou des rochers.']);
 if(!G.length&&!first&&l){const m=b.reduce((a,c)=>c[2]>a[2]?c:a);if(top-m[0]>=60&&m[2]>=40)G.push([m[0],m[0],Math.round(m[2]/5)*5,1])}
 G.forEach((g,i)=>K.push([`${i||first?'Autre passage raide':'Le passage le plus raide'}, ${haut(g[0],g[1])}`,`${g[3]?'Environ':'Jusqu’à'} ${g[2]}° ${g[3]?'sur le modèle de terrain':'sur la trace GPS'}.${l?.g===2&&l.w<=30?` Le couloir fait environ ${l.w} m de large, sans place pour contourner une plaque.`:''} Refais l’observation ici, même si le haut était bon.${plq(g[0])}`,'Un par un. Regroupez-vous avant, sur le côté, jamais dessous.','la neige change de son ou de dureté : arrête-toi sur le bord et remonte si c’est possible.']));
 const ex=x.f&&!x.f.m?r10(x.f.d[0]):x.hd||(l?r10(l.h):null);
 K.push([`La longueur exposée${ex?`, environ ${ex} m de dénivelé`:''}`,'Juge la neige dès les premiers virages, tant que tu peux encore remonter.','Un par un, d’un abri à l’autre, sans s’arrêter dans l’axe. Sans abri, d’une traite jusqu’en bas, puis sors de l’axe.','tu ne vois aucun arrêt sûr, ou l’autre ne peut pas te suivre des yeux.']);
 K.push(['Le terrain en dessous',`${x.e?`E${x.e} : ${EX[x.e]}. `:'Exposition non indiquée au topo. '}${x.gl?'Repère la rimaye et les crevasses. ':'Cherche les barres, les rochers et les trous où la neige s’entasserait. '}${x.pa?'Le calcul voit une paroi à moins de 400 m sous la pente. ':''}Même une petite coulée peut t’y emmener.`,`Garde une ligne d’échappée vers le côté.${x.e>=2?' Sur neige dure, crampons et piolet.':''}`,'une chute ou une petite coulée t’enverrait dans un obstacle.']);
 const T=[];if(p.includes('wind_slab')||p.includes('new_snow'))T.push(`<b>${p.includes('wind_slab')?'Plaque de neige soufflée':'Neige fraîche'}.</b> Elle reste souvent critique 1 à 3 jours. Elle se cherche sur place : zones lisses et bombées, couche dure sur couche molle, derrière les arêtes et dans les creux. Éviter la zone chargée est la mesure la plus efficace.`);
 if(p.includes('wet_snow'))T.push(`<b>Neige mouillée.</b> L’heure décide : regel vérifié au départ${P?`, sorti avant ${hm(P.b)}`:''}.`);if(p.includes('gliding_snow'))T.push('<b>Neige qui glisse au sol.</b> Imprévisible : ne passe pas sous une fissure ouverte, à la montée non plus.');
 if(!T.length)T.push(v?'<b>Pas de danger précis au bulletin pour ce versant.</b> Cherche quand même la neige soufflée récente.':'<b>Type de danger inconnu pour cette date.</b> Lis-le au bulletin la veille à 17 h. Si une couche fragile persistante y figure, c’est non à cette raideur.');
 return{K,T,top,foot,P,note:`Repérés par calcul sur le relief${x.f&&!x.f.m?' et la trace GPS':''}, à ajuster avec le topo et sur place.${!l?' Le relief détaillé manque ici : altitudes approximatives.':l.x?' Emplacement de la pente estimé.':''}${off?` Le modèle voit l’entrée en versant ${or(b[0][1])}, le topo annonce ${(x.o||[]).map(k=>FR[k]).join(', ')} : vérifie la ligne sur la carte.`:''}`};
}
return{evol,valid,sim,points,age,set hist(h){HI=h;HC.clear()}};
})();
