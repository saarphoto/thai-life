import { chromium, devices } from 'playwright';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ ...devices['iPhone 13'] });
await p.goto('http://localhost:8765/index.html');
await p.waitForFunction(() => window.__game && window.__meta, null, { timeout: 120000 });
await p.evaluate(() => { const l=document.getElementById('loading'); l.classList.remove('done'); document.getElementById('loadBar').style.width='55%'; document.getElementById('loadTxt').textContent='טוען את בנגקוק…'; l.style.zIndex=99; });
await p.waitForTimeout(800); await p.screenshot({ path: '/tmp/load_ui.png' }); await b.close();
