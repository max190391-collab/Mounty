// Calcule le résumé « Où aller » de SkiCondis : trois secteurs distincts pour toute la Suisse,
// pour le jour du bulletin et le lendemain (projection), en tenant compte de la neige de base mesurée,
// de l'engagement (danger, neige fraîche), de la météo de la journée et de l'évolution matin / après-midi.
// Usage : node summarize.js page.html   (réécrit la page ; a besoin de playwright-core et de Chrome)
const fs = require('fs'), path = require('path');
const { chromium } = require(require.resolve('playwright-core', { paths: [process.cwd(), __dirname] }));
const file = path.resolve(process.argv[2] || 'skicondis.html');
const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const VIEWS = [[46.25, 7.05], [46.25, 8.55], [46.45, 9.95], [46.85, 7.3], [46.9, 8.75], [46.95, 9.85]];
const ASP_FR = { N: 'nord', NE: 'nord-est', E: 'est', SE: 'sud-est', S: 'sud', SW: 'sud-ouest', W: 'ouest', NW: 'nord-ouest' };
const TYPE_FR = { powder: 'poudreuse', powder_wind: 'poudreuse ventée par endroits', cold_old: 'neige froide', spring: 'moquette', spring_am: 'regel dur', wind_slab: 'neige soufflée', wind_affected: 'neige ventée', wind_crust: 'neige ventée dure', sun_crust: 'croûte de soleil', wet: 'neige lourde', rain_crust: 'croûte de pluie', old: 'neige ancienne variable', thin: 'neige mince', none: 'pas de neige' };
const Q = { powder: 3, powder_wind: 2.25, cold_old: 2, spring: 3, spring_am: 1.5, wind_slab: 1.75, wind_affected: 1.25, wind_crust: 1, sun_crust: 1, wet: 1, rain_crust: .5, old: 1.5, thin: .5, none: 0 };
const km = (a, b) => { const R = 6371, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r; return 2 * R * Math.asin(Math.sqrt(Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2)); };

// trop peu de bonne neige là où il y en a, ou moins de la moitié de la montée à ski
const peu = r => r.goodS < .3 || r.zSnow == null || Math.max(r.zMax, r.talt || 0) - r.zSnow < .5 * r.dplus;
function judge(c, off) {
  const am = c.am, pm = c.pm, dw = am.dw || {}, why = [], warn = [], drop = [];
  // 1. neige de base, mesurée par des stations proches
  if (!am.region || !am.lvl) drop.push('hors des régions du bulletin');
  if (am.km > 20) drop.push('pas de station de mesure proche');
  if (am.base == null || am.base < 50) drop.push('neige de base insuffisante');
  // 2. météo de la journée
  if (dw.p >= 6) drop.push(dw.fz - 300 > c.z ? 'pluie en journée' : 'chutes de neige toute la journée');
  if (dw.wind >= 45 || dw.gust >= 80) drop.push('tempête');
  if (dw.fz - 300 > c.z && dw.p >= 1) drop.push('pluie à cette altitude');
  const foehn = am.north && dw.dir >= 150 && dw.dir <= 225 && dw.wind >= 30;
  // 3. engagement
  const lvlEff = am.lvl + (am.sub === 'plus' ? .3 : am.sub === 'minus' ? -.3 : 0) + (off && am.fut >= 15 ? 1 : 0);
  if (am.lvl >= 4 || lvlEff >= 3.6) drop.push('danger fort');
  if (am.fresh >= 2 * am.crit.cm && lvlEff >= 2.6) drop.push('neige fraîche au double de la hauteur critique');
  if (drop.length) return { drop };
  // qualité : le meilleur moment de la journée
  const qa = Q[am.type] ?? 1, qp = Q[pm.type] ?? 1;
  let q = Math.max(qa, qp), timing = '', horaire = ''; // horaire : conseil dû à la météo seule, valable quel que soit le versant
  if (qa >= qp + .5) timing = pm.type === 'wet' ? 'Tôt : la neige devient lourde l\'après-midi, être redescendu vers 13 h.' : 'Plutôt le matin.';
  else if (qp >= qa + .5 && ['spring_am', 'sun_crust'].includes(am.type) && pm.type === 'spring') timing = 'Pas trop tôt : la croûte de regel ramollit en fin de matinée (10 h 30 à 11 h).';
  if (!timing) q = qa; // sans horaire particulier, on juge la neige du matin
  let score = q;
  // dès J+2, « fresh » (72 h avant le jour choisi) contient déjà une partie de la neige à venir : pas de somme
  const freshTot = off > 1 ? Math.max(am.fresh, am.fut) : am.fresh + (off ? am.fut : 0);
  if (lvlEff >= 2.6) { score -= .7; warn.push(`danger ${am.lvl}${am.sub === 'plus' ? '+' : am.sub === 'minus' ? '−' : ''} : pentes de 30° au plus, terrain choisi`); }
  if (freshTot > 60) { score -= .8; warn.push(`${freshTot} cm de neige fraîche : terrain très engagé, attendre que ça se stabilise`); }
  else if (freshTot > 40) { score -= .4; warn.push(`${freshTot} cm de neige fraîche : prudence sur les pentes raides`); }
  if (off && am.fut >= 15) warn.push(`${am.fut} cm attendus d'ici là : le danger va probablement monter, vérifier le bulletin du soir`);
  if (dw.p >= 2) { score -= .5; warn.push(`précipitations en journée (${String(dw.p).replace('.', ',')} mm)`); }
  if (dw.wind >= 30 || dw.gust >= 60) { score -= .4; warn.push(`vent fort (${dw.wind} km/h, rafales ${dw.gust})`); }
  if (foehn) { score -= .6; warn.push('vent du sud, foehn probable : neige vite dégradée'); }
  if (dw.cloud >= 85) { score -= .5; warn.push('ciel couvert : visibilité faible, jour blanc possible'); }
  else if (am.sun >= 3) { score += .3; why.push(`soleil (${am.sun} h)`); }
  // type de chute
  if (am.fresh >= 10 && am.fresh >= am.crit.cm) { score -= am.fresh >= 2 * am.crit.cm ? 1 : .6; }
  if (am.warmOnCold >= 5 && am.fresh >= 15) score -= .5;
  if (am.wf.length) warn.push(...am.wf);
  // retours de terrain : sorties Camptocamp et profils SLF proches et récents
  const CR = { excellent: 2, good: 1, average: 0, poor: -1, awful: -2 }, CF = { excellent: 'excellentes', good: 'bonnes', average: 'moyennes', poor: 'mauvaises', awful: 'exécrables' };
  const SQ = { excellent: 'excellente', good: 'bonne', average: 'moyenne', poor: 'mauvaise', awful: 'exécrable' };
  const GL = { good: 'bien bouché', possible: 'passable', difficult: 'difficile', impossible: 'impraticable' };
  const dd = d => new Date(d).toLocaleDateString('fr-CH', { day: 'numeric', month: 'numeric' });
  // chaque retour pèse selon son âge (1 le jour même, ≈ 0,5 la veille, ≈ 0,15 à 3 jours) et la neige tombée depuis
  const rated = (am.c2c || []).filter(o => o.cond && o.w >= .05);
  if (rated.length) {
    const W = rated.reduce((s, o) => s + o.w, 0), m = rated.reduce((s, o) => s + CR[o.cond] * o.w, 0) / W, conf = Math.min(1, W);
    score += (m > 0 ? .25 : .35) * m * conf;
    const o = rated.slice().sort((a, b) => b.w - a.w)[0];
    (m < 0 ? warn : why).push(`${o.src === 'skitour' ? 'Skitour' : o.src === 'perso' ? 'Ton retour' : 'Camptocamp'} ${o.when}, ${o.title} (${o.km} km) : conditions ${CF[o.cond]}${o.snowQ ? `, neige ${SQ[o.snowQ]}` : ''}${rated.length > 1 ? ` (${rated.length} sorties proches)` : ''}${conf < .4 ? ', retour ancien, peu de poids' : ''}`);
  }
  const av = (am.c2c || []).find(o => o.aval && o.aval.length && o.w >= .1);
  if (av) { score -= .6 * av.w; warn.push(`signes d'instabilité ou avalanches signalés ${av.when} près de ${av.title}`); }
  const gl = c.z >= 2600 ? (am.c2c || []).find(o => o.glacier && o.w >= .1) : null;
  if (gl) { (gl.glacier === 'good' ? why : warn).push(`glacier ${GL[gl.glacier]} (sortie ${gl.when}, ${gl.title})`); if (['difficult', 'impossible'].includes(gl.glacier)) score -= .4; }
  const weak = (am.prof || []).find(x => x.st === 'WEAK' && x.w >= .1), strong = (am.prof || []).filter(x => x.st === 'STRONG' && x.w >= .2);
  if (weak) { score -= .8 * weak.w; warn.push(`profil SLF ${weak.when} à ${weak.km} km : stabilité faible (${weak.ty === 'ECT' ? 'test ECT' : 'bloc de glissement'})`); }
  else if (strong.length) why.push(`profil SLF ${strong[0].when} à ${strong[0].km} km : bonne stabilité`);
  // évolution de la journée à cette altitude
  const e = am.evo;
  if (e) {
    const fr = x => String(x).replace('.', ',');
    if (e.pm.p >= 2 && e.am.p < 1) { score -= .3; timing = `Le matin seulement : ${e.pm.rain ? 'pluie' : 'neige'} dès ${e.pStart ?? 12} h environ (${fr(e.pm.p)} mm l'après-midi).`; horaire = timing; }
    else if (e.am.p >= 2 && e.pm.p < 1) { timing = timing || `Plutôt l'après-midi : précipitations le matin (${fr(e.am.p)} mm), puis accalmie.`; horaire = `Plutôt l'après-midi : précipitations le matin (${fr(e.am.p)} mm), puis accalmie.`; }
    if (e.pm.w >= 30 && e.pm.w >= e.am.w + 15) { score -= .3; warn.push(`le vent forcit l'après-midi (${e.am.w} puis ${e.pm.w} km/h${e.wStart ? `, dès ${e.wStart} h` : ''}) : transport de neige, nouvelles plaques`); }
    if (e.pm.f - e.am.f >= 400) { score -= .3; warn.push(`réchauffement dans la journée (0 °C de ${e.am.f} à ${e.pm.f} m) : neige qui s'alourdit, être hors des pentes raides ensoleillées tôt`); }
    if (e.pm.rain && !e.am.rain) warn.push('la pluie remonte jusqu\'à cette altitude l\'après-midi');
    if (e.am.c >= 85 && e.pm.c < 60) { const t = 'Partir plus tard : éclaircies l\'après-midi, visibilité mauvaise le matin.'; timing = timing || t; horaire = horaire || t; }
    // après une nuit de chutes, les éclaircies prévues arrivent souvent 2 à 3 h plus tard (retour du Rauflihorn, 20/12)
    if (am.fresh >= 8 && e.am.c >= 60 && e.pm.c < 60) warn.push('éclaircie annoncée après une nuit de chutes : compter 2 à 3 h de retard, visibilité réduite en fin de matinée');
    if (e.am.c < 60 && e.pm.c >= 85) warn.push('le ciel se couvre l\'après-midi : visibilité en baisse');
  }
  if (am.base >= 100) score += .2;
  score -= Math.min(am.rr, 1) * .4;
  why.unshift(`${TYPE_FR[timing && q === qp && qp > qa ? pm.type : am.type]}, environ ${am.hs} cm (${am.base} cm mesurés)`);
  if (am.fresh >= 10) why.push(`${am.fresh} cm frais en 72 h`);
  why.push(`danger ${am.lvl}${am.sub === 'plus' ? '+' : am.sub === 'minus' ? '−' : ''}, RR ${am.rr.toFixed(2).replace('.', ',')} à 30°${am.rr35 <= 1 ? ', 35° encore acceptable' : ''}`);
  const cam = am.obs?.note && !off ? `${am.obs.name} : ${am.obs.note}` : '';
  return { score, why, warn, timing, cam, horaire };
}

(async () => {
  const launch = { executablePath: chrome };
  if (process.env.HTTPS_PROXY) launch.proxy = { server: process.env.HTTPS_PROXY };
  const b = await chromium.launch(launch);
  const p = await b.newPage({ viewport: { width: 1300, height: 900 } });
  p.on('pageerror', e => console.error('erreur page :', e.message));
  // réponses d'Open-Meteo gardées pour tel/build/live.js : la carte du téléphone part ainsi des mêmes prévisions que les notes des courses
  // si Open-Meteo refuse (quota), les prévisions locales de MétéoSuisse le remplacent, ici comme sur la carte
  const meteo = {}; let secours = null;
  await p.route('https://api.open-meteo.com/**', async r => {
    const u = r.request().url(); let t = null;
    if (!secours) try { const a = await fetch(u, { signal: AbortSignal.timeout(40000) }); if (a.ok) { t = await a.text(); if (JSON.parse(t).error) t = null; } } catch (e) { t = null; }
    if (!t) try { secours ??= require(path.join(__dirname, 'tel/build/secours.js'))(fs.mkdtempSync(path.join(require('os').tmpdir(), 'meteo-'))); t = secours(u); console.error('Open-Meteo refuse : prévisions locales de MétéoSuisse'); } catch (e) { console.error('météo : ' + e.message); return r.abort(); }
    meteo[u] = t; return r.fulfill({ body: t, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json' });
  });
  await p.goto('file://' + file);
  await p.waitForFunction(() => /stations/.test(document.getElementById('status').textContent), null, { timeout: 240000 });
  // notes de qualité de la page, corrigées ou non par les retours
  Object.assign(Q, await p.evaluate(() => Object.fromEntries(Object.entries(window.__sk.ST).map(([k, t]) => [k, t.q]))));
  // itinéraires swisstopo / CAS (routes.json à côté de la page ou du script)
  const rf = [path.join(path.dirname(file), 'routes.json'), path.join(process.cwd(), 'routes.json'), path.join(__dirname, 'routes.json')].find(f => fs.existsSync(f));
  if (rf) await p.evaluate(d => window.__sk.setRoutes(d), JSON.parse(fs.readFileSync(rf, 'utf8')));
  else console.error('routes.json absent : pas de suggestion d\'itinéraire');
  const gf = [path.join(path.dirname(file), 'glaciers.json'), path.join(process.cwd(), 'glaciers.json'), path.join(__dirname, 'glaciers.json')].find(f => fs.existsSync(f));
  if (gf) await p.evaluate(d => window.__sk.setGlaciers(d), JSON.parse(fs.readFileSync(gf, 'utf8')));
  else console.error('glaciers.json absent : glaciers non pris en compte');
  await p.evaluate(() => window.__sk.setFieldDays(7)); // l'analyse lit 7 jours, chaque retour pondéré par son âge
  await p.evaluate(() => { const o = document.getElementById('overviewLayer'); window.__sk.map.eachLayer(l => { if (l.createTile && l.options.minZoom === 8) window.__sk.map.removeLayer(l); }); });
  const days = [], toutes = await p.evaluate(() => window.__sk.listRoutes()), cours = { days: [], sect: [], c: {} }; // courses.json : toutes les courses du portail CAS, pour la version téléphone
  const maxOff = await p.evaluate(() => window.__sk.S.maxOff ?? 1);
  for (let off = 0; off <= maxOff; off++) {
    await p.evaluate(o => window.__sk.setPeriod('am').then(() => window.__sk.setDay(o)), off);
    // candidats : toutes les combinaisons région × exposition × 300 m sous la limite de risque
    const cands = new Map();
    for (const [la, lo] of VIEWS) {
      await p.evaluate(([la, lo]) => { window.__sk.map.setView([la, lo], 10, { animate: false }); window.__sk.S.hist = null; }, [la, lo]);
      await p.waitForTimeout(200);
      await p.evaluate(() => window.__sk.runBest());
      const list = await p.evaluate(() => (window.__sk.S.allOut || []).map(o => ({ key: o.f.properties.regions[0].regionID + o.asp + o.z0, lat: o.lat, lon: o.lon, z: Math.round(o.zm), z0: o.z0, asp: o.asp, n: o.n, pts: (o.pts || []).filter((_, i, A) => i % Math.ceil(A.length / 60) === 0) })));
      for (const c of list) { const e = cands.get(c.key); if (!e || c.n > e.n) cands.set(c.key, c); }
    }
    const L = [...cands.values()];
    const info = list => p.evaluate(l => l.map(c => window.__sk.sectorInfo(c.lat, c.lon, c.z, c.asp)), list);
    const amI = await info(L);
    await p.evaluate(() => window.__sk.setPeriod('pm'));
    const pmI = await info(L);
    await p.evaluate(() => window.__sk.setPeriod('am'));
    const drops = {}, ok = [];
    L.forEach((c, k) => { c.am = amI[k]; c.pm = pmI[k]; const j = judge(c, off); c.avis = j.drop ? { drop: j.drop } : { score: j.score, warn: j.warn.filter(w => !/^Ton retour|^danger /.test(w)), horaire: j.horaire }; if (j.drop) j.drop.forEach(d => drops[d] = (drops[d] || 0) + 1); else ok.push({ ...c, ...j }); });
    ok.sort((a, b) => b.score - a.score);
    // glaciers et part de bonne neige sur les itinéraires complets (retour de Max, 21/12) : on affine les 40 premiers
    const early = [10, 11, 0].includes(new Date(Date.now() + off * 864e5).getMonth());
    for (const c of ok.slice(0, 40)) {
      const g = await p.evaluate(pts => window.__sk.glacierFrac(pts), c.pts || [[c.lat, c.lon]]);
      if (g != null && g >= .3) {
        c.score -= early ? 1.2 : .3;
        c.warn.push(early ? 'sur glacier en début d\'hiver : ponts de neige encore minces, crevasses mal bouchées (encordement, matériel de sauvetage)' : 'sur glacier : crevasses, s\'encorder');
      }
      c.glacier = g;
      if (rf) {
        const ids = (await p.evaluate(([a, b]) => window.__sk.routesNear(a, b, 6), [c.lat, c.lon])).slice(0, 25);
        const all = ids.length ? await p.evaluate(l => window.__sk.routeStats(l), ids) : [];
        // course à la journée : on écarte les itinéraires qui partent d'une cabane ou d'un bivouac
        const HUT = /h(ü|ue)tte|cabane|capanna|rifugio|biwak|bivacco|bivouac|refuge/i;
        const st = all.filter(r => !HUT.test((r.name || '') + ' ' + (r.tgt || '')));
        if (!all.length) { c.score -= .4; c.warn.push('aucun itinéraire référencé à moins de 6 km'); }
        else if (!st.length) { c.score -= 1; c.warn.push('itinéraires proches seulement au départ d\'une cabane : course de plusieurs jours, longue approche'); }
        else {
          const best = st.reduce((a, r) => (r.good + .5 * r.mid) > (a.good + .5 * a.mid) ? r : a);
          const cov = best.good + .5 * best.mid;
          c.score += 1.2 * (cov - .5);
          c.cov = cov;
          const rg = await p.evaluate(id => window.__sk.routeGlacierFrac(id), best.id);
          if (rg != null && rg >= .25 && !(c.glacier >= .3)) { c.score -= early ? 1.2 : .3; c.glacier = rg; c.warn.push(early ? `l'itinéraire passe à ${Math.round(rg * 100)} % sur glacier : en début d'hiver, ponts de neige encore minces` : 'itinéraire glaciaire : s\'encorder'); }
          if (cov < .4) c.warn.push(`la bonne neige ne couvre qu'une petite partie des itinéraires (au mieux ${Math.round(best.good * 100)} % du tracé « ${best.tgt || best.name} »)`);
          else c.why.push(`itinéraire « ${best.tgt || best.name} » : ${Math.round(best.good * 100)} % du tracé en bonne neige`);
        }
      }
    }
    ok.sort((a, b) => b.score - a.score);
    const picks = [];
    for (const c of ok) { if (picks.some(x => km(x, c) < 35)) continue; picks.push(c); if (picks.length >= 3) break; }
    // itinéraires : autour des 20 meilleurs secteurs distincts, notés le long du tracé, pondérés par la note du secteur (météo, engagement)
    let routes = [], pool = [];
    if (rf) {
      const seeds = [];
      for (const c of ok) { if (seeds.some(x => km(x, c) < 15)) continue; seeds.push(c); if (seeds.length >= 20) break; }
      const ids = new Set();
      for (const sd of seeds) for (const id of (await p.evaluate(([a, b]) => window.__sk.routesNear(a, b, 10), [sd.lat, sd.lon])).slice(0, 80)) ids.add(id);
      const st = await p.evaluate(l => window.__sk.routeStats(l), [...ids].slice(0, off > 1 ? 600 : 1200));
      const tooHard = d => /^(D|TD|ED)/.test(d) || /^(S|SS|AS|EX)/.test(d);
      const cand = [], all = [];
      for (const r of st) {
        if (!r.km || r.km < 2 || tooHard(r.diff || '') || !r.url || /Keine Routeninfo/i.test(r.name) || !r.tgt) continue; // itinéraires complets du portail CAS seulement
        const ctr = { lat: (r.bb[0] + r.bb[2]) / 2, lon: (r.bb[1] + r.bb[3]) / 2 };
        const sd = seeds.slice().sort((a, b) => km(a, ctr) - km(b, ctr))[0];
        const x = { ...r, ctr, total: r.score + .6 * sd.score - 1.5 * r.rrMax - 1.5 * Math.max(0, (r.expoMax || 0) - 1) - Math.min(1.5, (r.expo || 0) * 3), seed: sd }; // marge de risque sur les passages raides
        const ko = r.rrMax > 1 || peu(r) || (r.expoMax || 0) > 2; // trop risqué, trop peu de bonne neige ou terrain au-dessus trop chargé
        if (ko) x.total -= 3; else cand.push(x);
        all.push(x); // liste complète, pour 5 itinéraires selon les critères de chacun, même moins bons
      }
      cand.sort((a, b) => b.total - a.total);
      all.sort((a, b) => b.total - a.total);
      pool = all.slice(0, off > 1 ? 150 : 300);
      for (const gap of [20, 10]) for (const r of cand) { if (routes.length >= 3) break; if (routes.includes(r) || routes.some(x => km(x.ctr, r.ctr) < gap)) continue; routes.push(r); }
      console.error(`jour +${off} itinéraires : ${st.length} notés, ${cand.length} retenus ; ${routes.map(r => r.name + ' (' + r.total.toFixed(2) + (r.expo > 0 ? ', expo ' + Math.round(r.expo * 1000) + ' m' : '') + ')').join(' | ')}`);
    }
    if (rf) {
      const t0 = Date.now(), T = (await p.evaluate(l => Promise.all([...Array(12)].map((_, i) => window.__sk.routeStats(l.filter((_, j) => j % 12 === i)))), toutes)).flat() /* 12 à la fois : les tuiles de relief s'attendent moins */, num = new Map(), S = [];
      for (const r of T) {
        if (!r.km || r.km < 2) continue;
        // météo et engagement : secteur le plus proche en distance et en altitude (100 m comptent comme 1 km)
        const ctr = { lat: (r.bb[0] + r.bb[2]) / 2, lon: (r.bb[1] + r.bb[3]) / 2 }; let sd = null, m = 20;
        for (const c of L) { if (Math.abs(c.lat - ctr.lat) > .2) continue; const d = km(c, ctr) + Math.abs(c.z - (r.zMax - 300)) / 100; if (d < m) { m = d; sd = c; } }
        const av = sd?.avis; let k = -1; if (sd) { k = num.get(sd); if (k === undefined) { num.set(sd, k = S.length); S.push(av.drop ? { d: av.drop } : { w: av.warn, h: av.horaire }); } }
        const total = r.score + .6 * (av?.score ?? 1) - 1.5 * r.rrMax - 1.5 * Math.max(0, (r.expoMax || 0) - 1) - Math.min(1.5, (r.expo || 0) * 3) - (r.rrMax > 1 || peu(r) || (r.expoMax || 0) > 2 ? 3 : 0) - (av?.drop ? 5 : 0);
        (cours.c[r.id] ??= [Math.round(r.dplus), Math.round(r.zMax)])[2 + off] = [Math.round(r.good * 100), Math.round(r.mid * 100), +r.rrMax.toFixed(2), +(r.expoMax || 0).toFixed(2), k, Math.round(total * 100), Math.round(r.goodS * 100), Math.round(r.midS * 100), r.zSnow, r.natures.join(' ')];
      }
      cours.sect.push(S);
      console.error(`jour +${off} : ${T.length} courses notées pour la version téléphone en ${Math.round((Date.now() - t0) / 1000)} s`);
    }
    const meta = await p.evaluate(() => ({ day: window.__sk.S.day.toISOString(), valid: window.__sk.S.valid?.endTime || null }));
    const lbl = new Date(meta.day).toLocaleDateString('fr-CH', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Zurich' });
    const tot = L.length, dl = Object.entries(drops).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d, n]) => `${d} (${Math.round(n / tot * 100)} %)`);
    cours.days.push(meta.day.slice(0, 10));
    days.push({ date: meta.day.slice(0, 10), label: lbl,
      note: off > 1 ? 'Tendance : météo et neige prévues par MeteoSuisse, mais le danger d\'avalanche de ce jour-là n\'est pas encore connu (celui du bulletin en cours est repris). Sert à repérer un secteur, pas à décider.' : off ? 'Projection : météo et neige prévues, danger du bulletin en cours relevé si de fortes chutes sont attendues. À revoir après le bulletin de 17 h.' : `Bulletin valable jusqu'au ${new Date(meta.valid).toLocaleString('fr-CH', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' })}.`,
      elsewhere: dl.length ? `Sur ${tot} secteurs examinés, écartés surtout pour : ${dl.join(', ')}.` : '',
      pool: pool.map(r => ({ id: r.id, name: r.name, tgt: r.tgt, talt: r.talt, diff: r.diff, url: r.url, bb: r.bb.map(v => +v.toFixed(4)), dplus: r.dplus, good: Math.round(r.good * 100), mid: Math.round(r.mid * 100), bad: Math.round(r.bad * 100), gs: Math.round(r.goodS * 100), ms: Math.round(r.midS * 100), zs: r.zSnow, rrMax: +r.rrMax.toFixed(2), zMax: r.zMax, expo: Math.round((r.expo || 0) * 1000), expoMax: +(r.expoMax || 0).toFixed(2), region: r.seed.am.region, timing: r.seed.timing, warn: [...(r.expo > 0 ? [`passage exposé au terrain au-dessus sur ${Math.round(r.expo * 1000)} m (pente de ${r.expoAt.sl}° vers ${r.expoAt.z} m, RR ${r.expoMax.toFixed(1)}, ${r.expoAt.why}) : s'espacer, ne pas stationner dessous`] : []), ...r.seed.warn].slice(0, 2) })),
      routes: routes.map(r => ({ id: r.id, dplus: r.dplus, name: r.name, tgt: r.tgt, talt: r.talt, diff: r.diff, url: r.url, bb: r.bb.map(v => +v.toFixed(4)), good: Math.round(r.good * 100), mid: Math.round(r.mid * 100), bad: Math.round(r.bad * 100), gs: Math.round(r.goodS * 100), ms: Math.round(r.midS * 100), zs: r.zSnow, rrMax: +r.rrMax.toFixed(2), zMax: r.zMax, expo: Math.round((r.expo || 0) * 1000), expoMax: +(r.expoMax || 0).toFixed(2), expoAt: r.expoAt || null, region: r.seed.am.region, timing: r.seed.timing, warn: [...(r.expo > 0 ? [`passage exposé au terrain au-dessus sur ${Math.round(r.expo * 1000)} m (pente de ${r.expoAt.sl}° vers ${r.expoAt.z} m, RR ${r.expoMax.toFixed(1)}, ${r.expoAt.why}) : s'espacer, ne pas stationner dessous`] : []), ...r.seed.warn].slice(0, 2) })),
      picks: picks.map(c => ({ region: c.am.region, asp: c.asp, aspFr: ASP_FR[c.asp], z0: c.z0, lat: +c.lat.toFixed(4), lon: +c.lon.toFixed(4), type: c.am.type, conf: c.am.conf, score: +c.score.toFixed(2), why: c.why, warn: c.warn, timing: c.timing, cam: c.cam, pts: c.pts })) });
    console.error(`jour +${off} : ${tot} secteurs, ${ok.length} retenus ; ${picks.map(c => `${c.am.region} ${c.asp} ${c.z0} (${c.score.toFixed(2)}${c.glacier >= .3 ? ', glacier' : ''}${c.cov != null ? ', couv ' + Math.round(c.cov * 100) + '%' : ''})`).join(' | ')} ; écartés : ${JSON.stringify(drops)}`);
  }
  if (Object.keys(meteo).length) fs.writeFileSync(path.join(path.dirname(file), 'openmeteo.json'), JSON.stringify(meteo));
  await b.close();
  const summary = { built: new Date().toISOString(), settings: 'à deux espacés, RR ≤ 1 à 30°', days };
  // version légère pour la page d'accueil (summary.json, à côté de la page)
  try {
    const lite = { ...summary, days: days.map(d => ({ ...d, picks: d.picks.map(({ pts, ...o }) => o), pool: (d.pool || []).slice(0, 60) })) };
    fs.writeFileSync(path.join(path.dirname(file), 'summary.json'), JSON.stringify(lite));
    if (Object.keys(cours.c).length) fs.writeFileSync(path.join(path.dirname(file), 'courses.json'), JSON.stringify(cours));
  } catch (e) { console.error('summary.json : ' + e.message); }
  const html = fs.readFileSync(file, 'utf8');
  if (!html.includes('/*SUMMARY*/null')) throw new Error('emplacement du résumé absent');
  fs.writeFileSync(file, html.replace('/*SUMMARY*/null', JSON.stringify(summary).replace(/<\//g, '<\\/')));
  console.error('résumé intégré');
})().catch(e => { console.error(e); process.exit(1); });
