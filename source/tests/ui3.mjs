import { chromium, devices } from 'playwright';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ ...devices['iPhone 13'] });
const errs=[]; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:8765/index.html');
await p.waitForFunction(() => window.__game && window.__meta, null, { timeout: 120000 });
await p.waitForTimeout(800); await p.click('.st-skip'); await p.waitForTimeout(800);
await p.evaluate(() => { const m=__meta; m.closeSheet(); m.save.runs=8; m.persist(); m.showCity(); });
await p.waitForTimeout(800); await p.evaluate(() => __meta.closeSheet());
await p.evaluate(() => document.querySelector('.rcard')?.click()); await p.waitForTimeout(900); if (await p.$('#bGo')) await p.click('#bGo');
await p.waitForTimeout(9000);
await p.evaluate(() => { const g=__game; g.endIntro && g.endIntro(); g.power.magnet=5; g.ui.setPowers(g); });
await p.waitForTimeout(1200); console.log(await p.evaluate(async () => { const g=__game; renderer.setAnimationLoop(null); g.mult=1; g.ui.setMult(3,true); const r=[]; for (let i=0;i<3;i++){ r.push(!!document.querySelector('.comboBig')); await new Promise(z=>setTimeout(z,100)); } return [r, g.state, document.body.dataset.screen]; }));
await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/ui_play.png' }); console.log(await p.evaluate(()=>{const d=document.querySelector('.comboBig'); if(!d) return 'none'; const r=d.getBoundingClientRect(); return [r.x,r.y,r.width,r.height,getComputedStyle(d).opacity, d.parentElement.id];}));
for (const fail of [true,false]) {
await p.evaluate((fail) => { const g=__game; renderer.setAnimationLoop(null);
  const face=document.querySelector('.face')?.outerHTML||'<span class="face fx"><i>🙂</i></span>';
  g.riderWin = fail ? { fail:true, face:'<span class="face fx"><i>😞</i></span>', name:'התרמילאי הממהר', happy:'מאוכזב', why:'הוא רצה: להגיע לסוף הרחוב', tip:0, lost:19600, n:0, of:13 }
                    : { face:'<span class="face fx"><i>😄</i></span>', name:'התרמילאי הממהר', happy:'מרוצה', why:'הגעת לסוף הרחוב', tip:4200, n:3, of:13 };
  g.ui.showGameOver(g); }, fail);
await p.waitForTimeout(1800); await p.screenshot({ path: `/tmp/ui_over_${fail?'f':'s'}.png` });
}
console.log(errs); await b.close();
