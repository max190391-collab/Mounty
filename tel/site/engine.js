// Moteur repris de l'outil pente raide (app.js) : soleil, climat, horaire, relief, règle de décision. Assemblé pour la maquette téléphone.
const rad=Math.PI/180,DAY=864e5,DIR={N:0,NE:45,E:90,SE:135,S:180,SW:225,W:270,NW:315},FR={N:'nord',NE:'nord-est',E:'est',SE:'sud-est',S:'sud',SW:'sud-ouest',W:'ouest',NW:'nord-ouest'},KD=Object.keys(DIR);
const RT=['4.1','4.2','4.3','5.1','5.2','5.3','5.4','5.5','5.6'],RS=[40,42,45,47,50,51,53,55,57];
const SC=[[30,'#f3df6b','30 à 35°'],[35,'#ee9a3a','35 à 40°'],[40,'#d8452f','40 à 45°'],[45,'#8a3a9c','45 à 50°'],[50,'#3b1f4a','50° et plus']],scol=v=>{let c=null;for(const s of SC)if(v>=s[0])c=s[1];return c};
const km=(a,b)=>Math.hypot((a[0]-b[0])*111.2,(a[1]-b[1])*76.4),adf=(a,b)=>Math.abs((a-b+540)%360-180),pd=s=>{const[a,b,c]=(s||'').split('-').map(Number);return new Date(Date.UTC(a,b-1,c,12))},iso=d=>d.toISOString().slice(0,10);
const hm=t=>{const m=Math.round(t*12)*5;return`${Math.floor(m/60)}:${String(m%60).padStart(2,'0')}`};
const steep=x=>x.dg?Math.min(x.dg,RS[x.r]+4):x.f?Math.min(x.f.mx,RS[x.r]+4):RS[x.r];
const DP=v=>!v?.l?null:v.l>=4?16:v.l===1?2:(v.l===2?4:8)*(v.s>0?1.4:v.s<0?.75:1);
const C=[],st={pace:'500'};
const TZ=new Map,ZF=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Zurich',hour:'2-digit',hourCycle:'h23'}),tz=d=>{let v=TZ.get(+d);if(v===undefined)TZ.set(+d,v=+ZF.format(d)-12);return v}; // décalage de l'heure suisse, gardé par date
function sunAt(d,p,h){ // position du soleil à l'heure suisse h
 const n=Math.floor((d-Date.UTC(d.getUTCFullYear(),0,0))/DAY),B=2*Math.PI*(n-81)/364,eq=9.87*Math.sin(2*B)-7.53*Math.cos(B)-1.5*Math.sin(B),de=23.45*rad*Math.sin(B);
 const z=tz(d),H=(h-z+p[1]/15+eq/60-12)*15*rad,la=p[0]*rad;
 const s=Math.sin(la)*Math.sin(de)+Math.cos(la)*Math.cos(de)*Math.cos(H),el=Math.asin(s),az=Math.atan2(-Math.cos(de)*Math.sin(H),Math.sin(de)*Math.cos(la)-Math.cos(de)*Math.sin(la)*Math.cos(H));
 return{el:el/rad,az:(az/rad+360)%360};
}
const hor=(x,az)=>{const i=az/5,a=Math.floor(i)%72,f=i-Math.floor(i),v=k=>x.s.h.charCodeAt(k%72)-48;return v(a)*(1-f)+v(a+1)*f};
const beam=(el,z)=>{if(el<=0)return 0;const m=Math.exp(-z/8400)/(Math.sin(el*rad)+.15*Math.pow(el+3.885,-1.253));return 1.353*Math.pow(.7,Math.pow(m,.678))};
const DC=new Map;
function sunDay(x,d){ // soleil direct dans la pente, par pas de 10 min
 const k=x.i+iso(d);if(DC.has(k))return DC.get(k);const s=steep(x),P=[];let cu=0,up=null,dn=null,on=null,off=null;
 for(let i=0;i<=17*6;i++){const h=4.5+i/6,q=sunAt(d,x.s.p,h);if(q.el>-.833){up??=h;dn=h}const lit=q.el>hor(x,q.az)&&q.el>0,c=Math.sin(q.el*rad)*Math.cos(s*rad)+Math.cos(q.el*rad)*Math.sin(s*rad)*Math.cos((q.az-x.s.a)*rad),w=lit&&c>.03?beam(q.el,x.s.z)*c:0;cu+=w/6;if(w>.05){on??=h;off=h}P.push({h,w,cu})}
 const o={P,up,dn,on,off,E:cu};DC.set(k,o);return o;
}
const BIN=[[12,0],[12,1],[1,0],[1,1],[2,0],[2,1],[3,0],[3,1],[4,0],[4,1],[5,0],[5,1],[6,0]],BL=['début décembre','fin décembre','début janvier','fin janvier','début février','fin février','début mars','fin mars','début avril','fin avril','début mai','fin mai','début juin'];
const bin=d=>BIN.findIndex(b=>b[0]===d.getUTCMonth()+1&&b[1]===(d.getUTCDate()>15?1:0));
function clim(p,z,d){
 const b=bin(d);if(b<0)return null;
 const near=(f,zmin,n=1)=>C.filter(c=>c.z>=zmin&&f(c.b[b]||{})).map(c=>[km(p,[c.la,c.lo])+Math.abs(c.z-z)/60,c]).sort((a,b)=>a[0]-b[0]).slice(0,n).map(x=>x[1]);
 const F=near(e=>e.fz,2200,3),W=near(e=>e.g!=null,2200)[0],O=near(e=>e.w&&e.w[0]!=null,1500)[0],N=C.filter(c=>c.z>=1600&&c.b[b]?.hs).sort((a,b)=>km(p,[a.la,a.lo])-km(p,[b.la,b.lo]))[0];
 const av=i=>Math.round(F.reduce((s,c)=>s+c.b[b].fz[i],0)/F.length/50)*50;
 return{b,fz:F.length?[av(0),av(1)]:null,F,W,O,N};
}
const climb=x=>{const u=x.u??Math.max(300,x.z-(x.z0??x.z-1200)),k=Math.min(x.hd??300,u,900);return{u,app:(u-k)/ +st.pace,up:k/(+st.pace*.6),k}};
function plan(x,d){ // fenêtre conseillée : neige froide avant le soleil, ou neige de printemps juste dégelée
 if(!x.s)return null;const S=sunDay(x,d),c=clim(x.s.p,x.s.z,d),k=climb(x),z=x.s.z,m=d.getUTCMonth()+1,fz=c?.fz?c.fz[1]:m>5&&m<11?3800:2000;
 const at=v=>S.P.find(p=>p.cu>=v)?.h,late=S.dn-2;let ty,a,b;
 if(S.E<.9+Math.max(0,z-fz)*.003){ty='froid';a=S.up+1;b=S.E<1?late:Math.min(at(1),late)}
 else{ty='printemps';const thr=Math.min(2.2,Math.max(.8,1.1+(z-fz)/2000));if(S.E<thr+.3||adf(x.s.a,0)<=60&&(at(thr)??24)>14){ // un versant nord ne se vise pas l'après-midi au printemps
   ty='mixte';a=S.up+1;b=Math.min(late,at(.9)??late)}else{a=at(thr);b=Math.min(at(thr+.9)??S.off,late)}}
 if(b<a+.5)b=a+.5;const t=k.app+k.up,min=x.li&&!x.hu?9:3;let dep=a-t-.25,forced=false;if(dep<min){dep=min;forced=dep+t+.25>b}
 const top=Math.max(a-.25,dep+t);return{ty,a,b,dep,foot:top-k.up,top,t,k,S,c,fz,forced};
}
const PX=160,imgs={};
async function patch(x){
 const im=await(imgs[x.c[0]]??=new Promise((y,n)=>{const i=new Image;i.onload=()=>y(i);i.onerror=()=>{delete imgs[x.c[0]];n()};i.src=`relief/${x.c[0]}.png`}));
 const c=document.createElement('canvas');c.width=c.height=PX;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,-(x.c[1]%5)*PX,-Math.floor(x.c[1]/5)*PX);const D=g.getImageData(0,0,PX,PX).data,Z=new Float32Array(PX*PX);for(let i=0;i<Z.length;i++){const v=D[i*4]*256+D[i*4+1];Z[i]=v?x.c[2]+(v-1)/4:NaN}return mesh(Z,x.i);
}
function mesh(Z,i){const n=PX,s=new Float32Array(n*n),nx=new Float32Array(n*n),ny=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=Math.max(0,x-1),b=Math.min(n-1,x+1),c=Math.max(0,y-1),e=Math.min(n-1,y+1),k=y*n+x,gx=(Z[y*n+b]-Z[y*n+a])/(b-a)/8,gy=(Z[e*n+x]-Z[c*n+x])/(e-c)/8;s[k]=Math.atan(Math.hypot(gx,gy))/rad;nx[k]=-gx;ny[k]=-gy}return{i,Z,s,nx,ny}}
function lv95([la,lo]){const f=(la*3600-169028.66)/1e4,l=(lo*3600-26782.5)/1e4;return[2600072.37+211455.93*l-10938.51*l*f-.36*l*f*f-44.54*l**3,1200147.07+308807.95*f+3745.25*l*l+76.63*f*f-194.56*l*l*f+119.79*f**3]}
function risk(dp,rr,v){return dp>=16?'fort':dp>=6?'marque':v?.p.includes('persistent_weak_layers')?'profonde':dp>4?'plus':rr>1.4?'neuf':rr>1?'cond':rr>.5?'mid':'go'}
