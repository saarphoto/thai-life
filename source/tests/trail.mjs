import { chromium, devices } from 'playwright';
const [city='cnx', n='3'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ ...devices['iPhone 13'] });
const errs=[]; p.on('pageerror', e => errs.push(e.message)); p.on('response', r => { if (r.status()===404) errs.push('404 '+r.url()); });
await p.goto('http://localhost:8765/index.html');
await p.waitForFunction(() => window.__game && window.__meta, null, { timeout: 120000 });
await p.waitForTimeout(800); await p.click('.st-skip'); await p.waitForTimeout(800);
await p.evaluate((c) => { const m=__meta; m.closeSheet(); m.save.runs=40; m.save.meta.collected1=1; for (const id of ['cnx','hkt','usm','kpg','pty']) if (!m.save.meta.reveal.includes(id)) m.save.meta.reveal.push(id); m.save.meta.city=c; m.save.meta.route='street'; m.persist(); m.showCity(); }, city);
await p.waitForTimeout(1500); await p.evaluate(() => __meta.closeSheet());
await p.click('#rideBtn'); await p.waitForTimeout(1500); if (await p.$('#bGo')) await p.click('#bGo');
await p.waitForFunction((c) => window.__warmed && window.__warmed[c] === 'done', city, { timeout: 500000 });
await p.waitForTimeout(6000);
await p.evaluate(() => { __game.endIntro && __game.endIntro(); });
for (let i=0;i<+n;i++){ await p.waitForTimeout(i?2500:500); await p.evaluate(()=>{ const g=__game; g.invuln=99; g.hearts=3; }); await p.screenshot({ path: `/tmp/tr_${city}_${i}.png` }); }
console.log(JSON.stringify(errs.slice(0,8))); await b.close();
