import { chromium, devices } from 'playwright';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ ...devices['iPhone 13'] });
await p.goto('http://localhost:8765/index.html');
await p.waitForFunction(() => window.__game && window.__meta, null, { timeout: 120000 });
await p.waitForTimeout(800); await p.click('.st-skip'); await p.waitForTimeout(800);
const list = process.argv.slice(2).length ? process.argv.slice(2) : ['kpg:4','bkk:4','cnx:3','hkt:1'];
for (const it of list) { const [c,lv]=it.split(':');
await p.evaluate(([c,lv]) => { const m=__meta; m.closeSheet(); m.save.runs=40; m.save.meta.collected1=1; for (const id of ['cnx','hkt','usm','kpg','pty']) if (!m.save.meta.reveal.includes(id)) m.save.meta.reveal.push(id); m.save.meta.city=c; const cs=m.cs(c); ['shake','massage','stay','attr'].forEach((k)=>cs.biz[k]={lv:+lv, t:Date.now()-3*3600e3}); m.persist(); m.showCity(); }, [c,lv]);
await p.waitForTimeout(2500); await p.evaluate(() => { __meta.closeSheet(); for (const e of document.querySelectorAll('#cityItems .biz')) { const d=document.createElement('i'); d.style.cssText=`position:absolute;left:${e.style.left};top:${e.style.top};width:8px;height:8px;margin:-4px;background:red;border-radius:50%;z-index:99`; document.getElementById('cityItems').appendChild(d);} }); await p.waitForTimeout(400);
await p.screenshot({ path: `/tmp/dot_${c}${lv}.png` });
}
await b.close();
