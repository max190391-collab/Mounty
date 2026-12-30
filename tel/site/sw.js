// Mounty sans réseau. App et données du jour : réseau d'abord, copie gardée en secours. Fonds et relief : copie d'abord.
const V='mounty-tel-2',T='mounty-tuiles',Z='mounty-zone',MAX=2500; // MAX : tuiles vues gardées, les plus anciennes partent
const CDN='https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min';
const BASE=['./','app.css','engine.js','terrain.js','carte.js','profil.js','app.js','badge.svg','manifest.webmanifest','data.json','passages.json','reseau.json','cabanes.json','sommets.json','massifs.json','exposition.json','ski.json','topos.json','liens.json','traces.json','live/topos.json','../courses.json','../routes.json','../summary.json','live/live.json','live/retours.json','live/hist.json','live/ski_0.webp','live/ski_1.webp','live/ski_2.webp','live/ski_3.webp','map/raideur_vue.webp','map/ava_vue.webp'];
const garde=async(c,u,o)=>{const r=await fetch(u,o);if(r.ok)await c.put(u,r.clone());return r};
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(V);await Promise.allSettled([...BASE.map(u=>garde(c,u)),garde(c,CDN+'.js',{mode:'cors'}),garde(c,CDN+'.css',{mode:'cors'})]);await self.skipWaiting()})()));
const PROFILS=[...Array(128)].map((_,i)=>`profils/${i}.json`); // 2 Mo environ : le profil de toutes les courses, une fois pour toutes (augmenter V quand prep_profils.py est relancé)
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('mounty-')&&![V,T,Z].includes(k))await caches.delete(k);await self.clients.claim()})()));

const estTuile=u=>u.hostname==='wmts.geo.admin.ch',fixe=u=>u.hostname!==self.location.hostname||/\/tel\/(relief|map)\//.test(u.pathname);
let n=0;
async function tuile(q){
 const m=await caches.match(q.url);if(m)return m;
 try{const r=await fetch(q.url,{mode:'cors'});if(r.ok){const c=await caches.open(T);await c.put(q.url,r.clone()).catch(()=>{});if(++n%200===0){const k=await c.keys();for(const x of k.slice(0,Math.max(0,k.length-MAX)))await c.delete(x)}}return r}
 catch(e){return await parente(q.url)||Response.error()}
}
async function parente(u){ // sans réseau, agrandit le quart utile d'une tuile moins détaillée
 const m=u.match(/^(.*\/)(\d+)\/(\d+)\/(\d+)(\.jpeg)$/);if(!m||!self.OffscreenCanvas)return null;let[z,x,y]=[+m[2],+m[3],+m[4]];
 for(let k=1;k<=4;k++){const r=await caches.match(`${m[1]}${z-k}/${x>>k}/${y>>k}${m[5]}`);if(!r)continue;const b=await createImageBitmap(await r.blob()),s=b.width/2**k,c=new OffscreenCanvas(256,256);c.getContext('2d').drawImage(b,(x%2**k)*s,(y%2**k)*s,s,s,0,0,256,256);return new Response(await c.convertToBlob({type:'image/jpeg',quality:.8}),{headers:{'content-type':'image/jpeg'}})}
 return null;
}
async function fixes(q){const m=await caches.match(q.url);if(m)return m;return garde(await caches.open(V),q.url,{mode:'cors'}).catch(()=>fetch(q))}
let lent=0; // réseau trop faible : pendant une minute, la copie tout de suite
async function profils(){const c=await caches.open(V);for(const u of PROFILS)if(!await c.match(u))await garde(c,u).catch(()=>{})}
async function frais(q){ // au bout de 6 s sans réponse, la copie ; la nouvelle version continue d'arriver pour la prochaine fois
 const c=await caches.open(V),u=q.mode==='navigate'?new URL('./',self.registration.scope).href:q.url,net=garde(c,u,{cache:'no-cache'}),m=await c.match(u);if(!m)return net;
 net.catch(()=>{});if(Date.now()<lent)return m;let fini=0;net.then(()=>{fini=1;lent=0},()=>{fini=1});return Promise.race([net.then(r=>r.ok?r:m).catch(()=>m),new Promise(f=>setTimeout(()=>{if(!fini)lent=Date.now()+6e4;f(m)},6000))]);
}
self.addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(q.method!=='GET'||!u.protocol.startsWith('http'))return;e.respondWith(estTuile(u)?tuile(q):fixe(u)?fixes(q):frais(q))});

self.addEventListener('message',e=>{if(e.data?.t==='profils')return e.waitUntil(profils());if(e.data?.t!=='zone')return;const P=e.ports[0],U=e.data.u;e.waitUntil((async()=>{ // carte d'une seule course à la fois
 const c=await caches.open(Z),W=new Set(U);for(const k of await c.keys())if(!W.has(k.url))await c.delete(k);let i=0,fait=0,ko=0;
 await Promise.all(Array.from({length:4},async()=>{while(i<U.length){const u=U[i++];try{const m=await caches.match(u);if(m)await c.put(u,m);else if(!(await garde(c,u,{mode:'cors'})).ok)ko++}catch(x){ko++}if(++fait%10===0)P.postMessage({p:fait})}}));P.postMessage({ko})})())});
