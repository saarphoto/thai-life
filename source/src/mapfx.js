// A little life over the painted map screens: now and then a flock of birds,
// and a few floating motes that suit the place (petals, sparkles, fireflies). Drawn only while a map screen is open.
const THEME = {
  world: { motes: 'spark', tint: '255,240,190' },
  bkk: { motes: 'spark', tint: '255,214,120' }, cnx: { motes: 'spark', tint: '255,230,170' }, hkt: { motes: 'spark', tint: '255,255,255' },
  usm: { motes: 'spark', tint: '255,240,200' }, kpg: { motes: 'firefly', tint: '255,236,140' }, pty: { motes: 'spark', tint: '255,220,160' },
};
export class MapFx {
  constructor(host, kind) {
    this.c = document.createElement('canvas'); this.c.className = 'mapfx';
    this.c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
    const tb = host.querySelector(':scope > .topbar'); if (tb) host.insertBefore(this.c, tb); else host.appendChild(this.c); this.x = this.c.getContext('2d'); this.kind = kind; this.theme = THEME.world;
    this.clouds = [0, 1, 2].map((i) => ({ x: Math.random(), y: 0.15 + i * 0.32, r: 0.35 + Math.random() * 0.2, v: 0.006 + Math.random() * 0.006 }));
    this.motes = []; this.birds = null; this.birdT = 3 + Math.random() * 4; this.sweep = 6; this.t0 = 0;
    const loop = (t) => { requestAnimationFrame(loop); this.frame(t); };
    requestAnimationFrame(loop);
  }
  setCity(id) { this.theme = THEME[id] || THEME.world; this.motes = []; }
  frame(t) {
    const sc = document.body.dataset.screen, on = this.kind === 'world' ? sc === 'world' : sc === 'cityScr';
    if (!on) { this.t0 = 0; return; }
    const dt = this.t0 ? Math.min(0.05, (t - this.t0) / 1000) : 0; this.t0 = t;
    const c = this.c, dpr = Math.min(window.devicePixelRatio || 1, 2), W = c.clientWidth, H = c.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const x = this.x; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    // floating motes
    const th = this.theme, want = th.motes === 'firefly' ? 26 : 22;
    while (this.motes.length < want) this.motes.push({ x: Math.random() * W, y: Math.random() * H, p: Math.random() * 6.28, s: 0.6 + Math.random() * 0.8 });
    for (const m of this.motes) {
      m.p += dt;
      if (th.motes === 'petal' || th.motes === 'leaf') { m.y += 14 * m.s * dt; m.x += Math.sin(m.p * 1.3) * 10 * dt + 6 * dt; }
      else if (th.motes === 'firefly') { m.x += Math.sin(m.p * 0.7) * 12 * dt; m.y += Math.cos(m.p * 0.9) * 9 * dt; }
      else { m.y -= 8 * m.s * dt; m.x += Math.sin(m.p) * 4 * dt; }
      if (m.y > H + 10) { m.y = -10; m.x = Math.random() * W; } if (m.y < -10) { m.y = H + 10; m.x = Math.random() * W; }
      const tw = 0.5 + 0.5 * Math.sin(m.p * 3);
      if (th.motes === 'petal' || th.motes === 'leaf') { x.save(); x.translate(m.x, m.y); x.rotate(m.p * 1.7); x.fillStyle = `rgba(${th.tint},0.85)`; x.beginPath(); x.ellipse(0, 0, 6.5 * m.s, 3.4 * m.s, 0, 0, 7); x.fill(); x.restore(); }
      else { const r = (th.motes === 'firefly' ? 3.4 : 2.8) * m.s; const g = x.createRadialGradient(m.x, m.y, 0, m.x, m.y, r * 4); g.addColorStop(0, `rgba(${th.tint},${0.9 * tw})`); g.addColorStop(1, `rgba(${th.tint},0)`); x.fillStyle = g; x.fillRect(m.x - r * 4, m.y - r * 4, r * 8, r * 8); }
    }
    // a flock of birds crossing from time to time
    this.birdT -= dt;
    if (!this.birds && this.birdT < 0) { const n = 3 + Math.floor(Math.random() * 3), y0 = H * (0.12 + Math.random() * 0.35), dir = Math.random() < 0.5 ? 1 : -1; this.birds = Array.from({ length: n }, (_, i) => ({ x: (dir > 0 ? -30 : W + 30) - dir * i * 18, y: y0 + (i % 2 ? 10 : -6) * Math.ceil(i / 2), dir, p: Math.random() * 6 })); }
    if (this.birds) {
      x.strokeStyle = 'rgba(30,30,40,0.75)'; x.lineWidth = 1.8; x.lineCap = 'round';
      for (const b of this.birds) { b.x += b.dir * 55 * dt; b.p += dt * 9; const f = Math.sin(b.p) * 4; x.beginPath(); x.moveTo(b.x - 7, b.y - f); x.quadraticCurveTo(b.x - 3, b.y - 3, b.x, b.y); x.quadraticCurveTo(b.x + 3, b.y - 3, b.x + 7, b.y - f); x.stroke(); }
      if (this.birds.every((b) => b.x < -60 || b.x > W + 60)) { this.birds = null; this.birdT = 7 + Math.random() * 8; }
    }
  }
}
