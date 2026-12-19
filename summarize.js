// Calcule le résumé « Où aller » de SkiCondis : meilleurs secteurs de toute la Suisse,
// pour le jour du bulletin et le lendemain (projection), et l'intègre à la page.
// Usage : node summarize.js page.html   (réécrit la page ; a besoin de playwright-core et de Chrome)
const fs = require('fs'), path = require('path');
const { chromium } = require(require.resolve('playwright-core', { paths: [process.cwd(), __dirname] }));
const file = path.resolve(process.argv[2] || 'skicondis.html');
const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
// six vues au zoom 10 qui couvrent les Alpes suisses (1300 × 900 px ≈ 70 tuiles de relief chacune)
const VIEWS = [[46.25, 7.05], [46.25, 8.55], [46.45, 9.95], [46.85, 7.3], [46.9, 8.75], [46.95, 9.85]];
(async () => {
  const launch = { executablePath: chrome };
  if (process.env.HTTPS_PROXY) launch.proxy = { server: process.env.HTTPS_PROXY };
  const b = await chromium.launch(launch);
  const p = await b.newPage({ viewport: { width: 1300, height: 900 } });
  p.on('pageerror', e => console.error('erreur page :', e.message));
  await p.goto('file://' + file);
  await p.waitForFunction(() => /stations/.test(document.getElementById('status').textContent), null, { timeout: 240000 });
  const days = [];
  for (const off of [0, 1]) {
    await p.evaluate(o => window.__sk.setDay(o), off);
    const all = [];
    for (const [la, lo] of VIEWS) {
      await p.evaluate(([la, lo]) => { window.__sk.map.setView([la, lo], 10, { animate: false }); window.__sk.S.hist = null; }, [la, lo]);
      await p.waitForTimeout(300);
      await p.evaluate(() => window.__sk.runBest());
      const top = await p.evaluate(() => (window.__sk.S.top || []).map(o => ({
        region: o.f.properties.regions.map(r => r.name).join(', '), asp: o.asp, z0: o.z0,
        lat: +o.lat.toFixed(4), lon: +o.lon.toFixed(4), type: o.r.type, hs: o.r.hs ?? null, q: o.r.q, rr: +o.r.mu.rr.toFixed(2), steep: o.steep, n: o.n,
        lvl: o.r.d.lvl ? o.r.d.lvl + (o.r.d.sub === 'plus' ? '+' : o.r.d.sub === 'minus' ? '−' : '') : '–'
      })));
      all.push(...top);
      console.error(`jour +${off} vue ${la},${lo} : ${top.length} secteurs`);
    }
    all.sort((a, b) => b.q - a.q || (b.steep - a.steep) || a.rr - b.rr || (b.hs ?? 0) - (a.hs ?? 0) || b.n - a.n);
    const seen = new Set(), regions = new Map(), top = [];
    for (const o of all) {
      const k = o.region + o.asp; if (seen.has(k)) continue; seen.add(k);
      const c = regions.get(o.region) || 0; if (c >= 2) continue; regions.set(o.region, c + 1); // variété : 2 expositions par région au plus
      top.push(o); if (top.length >= 8) break;
    }
    const info = await p.evaluate(() => ({ day: window.__sk.S.day.toISOString(), valid: window.__sk.S.valid?.endTime || null }));
    const d = new Date(info.day);
    const lbl = d.toLocaleDateString('fr-CH', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Zurich' });
    days.push({ date: info.day.slice(0, 10), label: (off ? 'Lendemain, ' : '') + lbl,
      note: off ? 'Projection : météo et neige fraîche prévues, danger du bulletin en cours. À revoir après le prochain bulletin.' : `Bulletin valable jusqu'au ${new Date(info.valid).toLocaleString('fr-CH', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' })}.`,
      top: top.map(({ q, n, ...o }) => o) });
  }
  await b.close();
  const summary = { built: new Date().toISOString(), settings: 'à deux espacés, RR ≤ 1 à 30°, matin', days };
  const html = fs.readFileSync(file, 'utf8');
  if (!html.includes('/*SUMMARY*/null')) throw new Error('emplacement du résumé absent');
  fs.writeFileSync(file, html.replace('/*SUMMARY*/null', JSON.stringify(summary).replace(/<\//g, '<\\/')));
  console.error('résumé intégré :', days.map(d => `${d.date} ${d.top.length}`).join(', '));
})().catch(e => { console.error(e); process.exit(1); });
