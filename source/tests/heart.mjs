import { chromium, devices } from 'playwright';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ ...devices['iPhone 13'] });
const errs=[]; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:8765/index.html');
await p.waitForFunction(() => window.__game && window.__meta, null, { timeout: 120000 });
await p.waitForTimeout(800); await p.click('.st-skip'); await p.waitForTimeout(800);
await p.evaluate(() => { localStorage.setItem('tl_test','1'); const m=__meta; m.closeSheet(); m.save.runs=8; m.persist(); m.showCity(); });
await p.waitForTimeout(800); await p.evaluate(() => __meta.closeSheet());
await p.click('#rideBtn'); await p.waitForTimeout(700); if (await p.$('#bGo')) await p.click('#bGo');
await p.waitForFunction(() => window.__warmed && window.__warmed.bkk === 'done', null, { timeout: 500000 });
const r = await p.evaluate(() => { renderer.setAnimationLoop(null); const g=__game; g.endIntro(); const out=[];
  for (let i=0;i<60*200 && out.length<2 && g.state!=='over';i++){ g.update(1/60); g.invuln=9; g.hearts=3;
    const h=g.items.find(it=>it.active&&it.kind==='heart'&&it.z>-30&&it.z<-20&&!it.seen); if(h){ h.seen=1; const row=g.obstacles.filter(o=>o.z<h.z&&o.z>h.z-12&&!o.decorOnly).map(o=>+o.x.toFixed(1)); out.push({hx:h.x,hy:h.y,obsX:row}); if(out.length===1){ __render(); } } }
  return out; });
await p.screenshot({ path: '/tmp/heart.png' });
await p.waitForTimeout(1500); console.log(JSON.stringify(r), errs, await p.evaluate(() => [...document.querySelectorAll('#stage > div')].map(d=>d.textContent).find(t=>t.startsWith('menu')))); await b.close();
