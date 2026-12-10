import { chromium, devices } from 'playwright';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ ...devices['iPhone 13'] });
await p.goto('http://localhost:8765/index.html');
await p.waitForFunction(() => window.__game && window.__meta, null, { timeout: 120000 });
await p.waitForTimeout(800); await p.click('.st-skip'); await p.waitForTimeout(800);
for (const c of ['cnx','usm']) {
await p.evaluate((c) => { const m=__meta; m.closeSheet(); m.save.runs=40; for (const id of ['cnx','hkt','usm']) if (!m.save.meta.reveal.includes(id)) m.save.meta.reveal.push(id); m.save.meta.city=c; m.persist(); m.showCity(); }, c);
await p.waitForTimeout(2500); await p.evaluate(() => __meta.closeSheet()); await p.waitForTimeout(500);
await p.screenshot({ path: `/tmp/city_${c}.png` }); }
await b.close();
