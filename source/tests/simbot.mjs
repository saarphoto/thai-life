// realistic skill bots: real hearts, limited reaction, partial coin following. Measures money per ride at the city's price factor.
import { chromium, devices } from 'playwright';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ ...devices['iPhone 13'] });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:' + (process.env.PORT || 8765) + '/index.html');
await p.waitForFunction(() => window.__game && window.__meta, null, { timeout: 120000 });
await p.waitForTimeout(800); await p.click('.st-skip'); await p.waitForTimeout(800);
const city = process.env.CITY || 'bkk', route = process.env.ROUTE || 'street', N = +(process.env.N || 5);
await p.evaluate(([city, route]) => { const m = __meta; m.closeSheet(); m.save.runs = 5; for (const id of ['cnx','hkt','usm','kpg','pty']) if (!m.save.meta.reveal.includes(id)) m.save.meta.reveal.push(id); m.save.meta.city = city; m.save.meta.route = route; m.save.meta.rider = 'pack'; m.save.meta.tut = 1; try { localStorage.setItem('tl_tut', JSON.stringify({ street: 1, sea: 1, ramp: 1 })); } catch (e) {} m.persist(); m.showCity(); }, [city, route]);
await p.waitForTimeout(600); await p.evaluate(() => __meta.closeSheet());
await p.click(route === 'sea' ? '#seaBtn' : '#rideBtn'); await p.waitForTimeout(600); if (await p.$('#bGo')) await p.click('#bGo');
const rc = route === 'sea' ? city + 'sea' : city;
await p.waitForFunction((c) => window.__warmed && window.__warmed[c] === 'done', rc, { timeout: 500000 });
const out = await p.evaluate(([N]) => {
  renderer.setAnimationLoop(null); const g = __game, res = {};
  const TIERS = { weak: { react: 11, p: 0.55, coin: 0.25, trap: 0.3 }, avg: { react: 17, p: 0.82, coin: 0.5, trap: 0.6 }, strong: { react: 26, p: 0.96, coin: 0.8, trap: 0.92 } };
  const LX = (l) => (l - 1) * 2.3;
  for (const [name, T] of Object.entries(TIERS)) {
    res[name] = [];
    for (let run = 0; run < N; run++) {
      __seed(1000 + run * 17 + name.length); T.trapSee = Math.random() < T.trap; g.startRun(); g.endIntro();
      let think = 0, plan = null; const hist = []; const hitLog = []; const od = g.damage.bind(g); g.damage = (o, nk) => { if (!(g.invuln > 0)) hitLog.push([hist.slice(-8), o.type || o.kind, +o.x.toFixed(1), g.lane, Math.round(g.dist), !!o.ramp, !!o.trap, !!o.low, o.hw]); return od(o, nk); };
      for (let i = 0; i < 60 * 300 && g.state !== 'over'; i++) {
        if (g.state === 'explain' && g.endExplain) g.endExplain();
        g.update(1 / 60);
        if (g.state !== 'playing') continue;
        if (i % 6 === 0) { hist.push([Math.round(g.dist), g.lane, +g.x.toFixed(1), +g.laneT.toFixed(2), g.obstacles.filter((o) => !o.hit && o.z < 0 && o.z > -30).map((o) => o.type[0] + (o.x / 2.3 + 1).toFixed(0) + '@' + Math.round(-o.z)).join(' ')]); if (hist.length > 30) hist.shift(); }
        if ((think -= 1 / 60) > 0 || g.laneT < 1) continue;
        think = 0.12; (T.ck = (T.ck||0) + 1);
        const blocks = (o, l) => !o.hit && !o.decorOnly && (!o.ramp || (o.trap && T.trapSee)) && Math.abs(o.x - LX(l)) < (o.hw || 1) + 0.5 && o.z - (o.hd || 1) < 1.5;
        const clear = (l) => { let d = 999; for (const o of g.obstacles) if (blocks(o, l)) d = Math.min(d, -(o.z + (o.hd || 1))); return d; };
        const danger = (l) => clear(l) < T.react;
        if (danger(g.lane)) {
          if (Math.random() < T.p) { const z0 = clear(g.lane); const rowFree = (l) => clear(l) > z0 + 5; const rampAt = (l) => g.obstacles.some((o) => o.ramp && !o.trap && !o.used && Math.abs(o.x - LX(l)) < 1 && -o.z > 1 && -o.z < z0 && clear(l) > -o.z - 1); let free = [0, 1, 2].filter((l) => l !== g.lane && rowFree(l)); if (!free.length) free = [0, 1, 2].filter((l) => rampAt(l)); free.sort((x, y) => Math.abs(x - g.lane) - Math.abs(y - g.lane) || clear(y) - clear(x)); T.dg=(T.dg||0)+1; if (free.length && free[0] !== g.lane) { const step = free[0] < g.lane ? g.lane - 1 : g.lane + 1; if (step === free[0] || clear(step) > 8 || rampAt(step)) { T.mv=(T.mv||0)+1; g.action(step < g.lane ? 'left' : 'right'); } } }
          continue;
        }
        const tgt = g.items.filter((it) => it.active && it.z < -2 && it.z > -24).sort((a, b) => b.z - a.z)[0]
          || g.obstacles.filter((o) => o.ramp && !o.trap && !o.used && o.z < -3 && o.z > -24).sort((a, b) => b.z - a.z)[0]
          || g.coins.filter((c) => c.active && c.z < -2 && c.z > -16).sort((a, b) => b.z - a.z)[0];
        if (tgt && Math.random() < T.coin) { const tl = tgt.x < -1 ? 0 : tgt.x > 1 ? 2 : 1; const st = tl < g.lane ? g.lane - 1 : g.lane + 1; if (tl !== g.lane && !danger(st) && !danger(tl)) g.action(tl < g.lane ? 'left' : 'right'); }
      }
      res[name].push({ won: g.won, dist: Math.round(g.dist), earn: g.earnings, coins: g.coinsCollected, hits: g.hitsTaken, ck: T.ck, dg: T.dg, mv: T.mv, lt: g.laneT, gold: !!g.goldGot, hitLog }); g.damage = od;
    }
  }
  return res;
}, [N]);
const sum = {};
for (const [k, a] of Object.entries(out)) sum[k] = { avgEarn: Math.round(a.reduce((x, r) => x + r.earn, 0) / a.length), winRate: a.filter((r) => r.won).length / a.length, avgDist: Math.round(a.reduce((x, r) => x + r.dist, 0) / a.length), gold: a.filter((r) => r.gold).length };
console.log(JSON.stringify({ city, route, sum, runs: out }));
if (errs.length) console.log('ERR', errs.slice(0, 3));
await b.close();
