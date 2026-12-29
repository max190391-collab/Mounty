// Secours quand Open-Meteo refuse (quota) : prévisions locales MétéoSuisse de meteo.py, mises sous la forme qu'attend le moteur.
// usage : require('./secours.js')(dossier) → fonction adresse Open-Meteo → texte JSON. meteo.json est préparé s'il manque.
const fs=require('fs'),path=require('path');
module.exports=W=>{let METEO=null;const lire=()=>{const f=path.join(W,'meteo.json');if(!fs.existsSync(f))require('child_process').execFileSync('python3',[path.join(__dirname,'meteo.py'),W],{stdio:'inherit',timeout:3e5});return JSON.parse(fs.readFileSync(f))};
return u=>{METEO??=lire();const q=new URL(u).searchParams,la=q.get('latitude').split(',').map(Number),lo=q.get('longitude').split(',').map(Number),
 // plusieurs modèles demandés : Open-Meteo ajoute le nom du modèle à chaque variable, le moteur s'y attend
 nom=/,/.test(q.get('models')||'')?x=>({...x,hourly:Object.fromEntries(Object.entries(x.hourly).map(([k,v])=>[k==='time'?k:k+'_meteoswiss_icon_ch2',v]))}):x=>x;return JSON.stringify(la.map((a,i)=>METEO.reduce((m,x)=>{const d=Math.abs(x.p[0]-a)+Math.abs(x.p[1]-lo[i]);return d<m[0]?[d,x.d]:m},[9])[1]).map(nom))};};
