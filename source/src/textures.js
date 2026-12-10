// Procedural canvas textures: road, pavement, signs, fabrics, coins, sky and skyline.
// Everything is generated at load time, so the game needs no image files.
import * as THREE from 'three';
import { rv } from './util.js';

export const FONTS = { latin: "'Fredoka', 'Trebuchet MS', 'Arial Rounded MT Bold', sans-serif", thai: "'Kanit', 'Thonburi', 'Leelawadee UI', sans-serif", thaiOK: false };
let maxAniso = 4;
export function setAniso(n) { maxAniso = Math.min(8, n || 4); }

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, { repeat, srgb = true, mips = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  if (!mips) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function noise(g, w, h, n, a, light = false) {
  for (let i = 0; i < n; i++) {
    const s = 1 + rv() * 2.5;
    g.fillStyle = light ? `rgba(255,255,255,${rv() * a})` : `rgba(0,0,0,${rv() * a})`;
    g.fillRect(rv() * w, rv() * h, s, s);
  }
}
function fitText(g, text, maxW, size, weight, family) {
  let s = size;
  do { g.font = `${weight} ${s}px ${family}`; s -= 2; } while (g.measureText(text).width > maxW && s > 8);
}

// Road: 7 units wide, one tile = 8 units long. Three lanes with dashed separators.
// AI-painted ground art, set by main.js before the world is built (procedural fallback otherwise)
export const GROUND = { asphalt: null, tiles: null };
export function roadTexture() {
  // one tile = 7 units wide x 32 units long
  const W = 512, H = 2340;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#4f5564'; g.fillRect(0, 0, W, H);
  if (GROUND.asphalt) {
    // real asphalt art tiled down the strip (each square ~7 x 7 units), slightly lifted to match the street
    for (let y = 0; y < H; y += W) g.drawImage(GROUND.asphalt, 0, y, W, W);
    g.fillStyle = 'rgba(95,100,118,0.18)'; g.fillRect(0, 0, W, H);
  } else { noise(g, W, H, 40000, 0.16); noise(g, W, H, 14000, 0.06, true); }
  // repaired patches
  for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(30,32,40,${0.12 + rv() * 0.12})`; const w = 60 + rv() * 120, h = 80 + rv() * 260; g.fillRect(rv() * (W - w), rv() * (H - h), w, h); }
  // cracks
  g.strokeStyle = 'rgba(20,20,26,0.22)'; g.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) { let x = rv() * W, y = rv() * H; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rv() - 0.5) * 40; y += rv() * 30; g.lineTo(x, y); } g.stroke(); }
  // tyre tracks
  for (const u of [1 / 6, 0.5, 5 / 6]) for (const o of [-0.07, 0.07]) {
    const grd = g.createLinearGradient((u + o - 0.03) * W, 0, (u + o + 0.03) * W, 0);
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.5, 'rgba(15,15,22,0.22)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect((u + o - 0.03) * W, 0, 0.06 * W, H);
  }
  // lane dashes (3 per tile), crisp white with slight wear
  g.fillStyle = '#f4f1e8';
  for (const u of [1 / 3, 2 / 3]) for (let k = 0; k < 4; k++) g.fillRect(u * W - 6, k * (H / 4) + 20, 12, H / 4 * 0.5);
  g.fillStyle = '#ffd23f'; g.fillRect(6, 0, 10, H); g.fillRect(W - 16, 0, 10, H);
  // painted forward arrow in the middle lane + a manhole cover in the right lane
  g.save(); g.translate(W / 2, H * 0.62); g.fillStyle = 'rgba(244,241,232,0.85)';
  g.fillRect(-9, -40, 18, 150); g.beginPath(); g.moveTo(-36, -30); g.lineTo(0, -110); g.lineTo(36, -30); g.closePath(); g.fill(); g.restore();
  g.save(); g.translate(W * 5 / 6, H * 0.25); g.fillStyle = '#3a3e48'; g.beginPath(); g.ellipse(0, 0, 34, 34, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#6a6f7a'; g.lineWidth = 4; for (let r = 10; r < 34; r += 8) { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); } g.restore();
  noise(g, W, H, 6000, 0.08);
  return tex(c, { repeat: [1, 1] });
}
export function sidewalkTexture() {
  if (GROUND.tiles) { const [c, g] = canvas(512, 512); g.drawImage(GROUND.tiles, 0, 0, 512, 512); return tex(c, { repeat: [1, 1] }); }
  const W = 256, H = 256;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#d9c7a8'; g.fillRect(0, 0, W, H);
  const cols = ['#e3d2b4', '#cdb894', '#d7b8a0', '#e8dcc4'];
  const s = 64;
  for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
    g.fillStyle = cols[Math.floor(rv() * cols.length)];
    g.fillRect(x + 2, y + 2, s - 4, s - 4);
  }
  noise(g, W, H, 2500, 0.12);
  return tex(c, { repeat: [1, 1] });
}
export function curbTexture() {
  const [c, g] = canvas(256, 32);
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#f4f1ea' : '#d8343b'; g.fillRect(i * 64, 0, 64, 32); }
  noise(g, 256, 32, 300, 0.15);
  return tex(c, { repeat: [1, 1] });
}

// Shop sign: big English line + optional Thai line + a small painted icon.
export function signTexture({ en, th, bg = '#0b3a5c', fg = '#ffffff', accent = '#ffd23f', icon, w = 512, h = 128, border = true, stripes }) {
  const [c, g] = canvas(w, h);
  if (stripes) {
    const sh = h / stripes.length;
    stripes.forEach((col, i) => { g.fillStyle = col; g.fillRect(0, i * sh, w, sh + 1); });
  } else {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, 'rgba(255,255,255,0.18)'); grd.addColorStop(1, 'rgba(0,0,0,0.12)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  }
  if (border) { g.strokeStyle = accent; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); }
  const hasThai = th && FONTS.thaiOK;
  let x0 = 24;
  if (icon) { drawIcon(g, icon, 20, h * 0.15, h * 0.7, accent, fg); x0 = h * 0.85 + 24; }
  const maxW = w - x0 - 22;
  g.fillStyle = fg; g.textBaseline = 'middle'; g.textAlign = 'left';
  if (hasThai) {
    fitText(g, en, maxW, h * 0.42, 700, FONTS.latin);
    g.fillText(en, x0, h * 0.36);
    fitText(g, th, maxW, h * 0.3, 600, FONTS.thai);
    g.fillStyle = accent; g.fillText(th, x0, h * 0.74);
  } else {
    fitText(g, en, maxW, h * 0.55, 700, FONTS.latin);
    g.fillText(en, x0, h * 0.53);
  }
  return tex(c);
}

function drawIcon(g, type, x, y, s, a, fg) {
  g.save(); g.translate(x, y);
  g.lineWidth = s * 0.07; g.strokeStyle = fg; g.fillStyle = a;
  if (type === 'lotus') {
    for (const [ang, sc] of [[0, 1], [-0.6, 0.8], [0.6, 0.8]]) {
      g.save(); g.translate(s / 2, s * 0.8); g.rotate(ang); g.beginPath();
      g.ellipse(0, -s * 0.32 * sc, s * 0.14, s * 0.34 * sc, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
  } else if (type === 'mango') {
    g.beginPath(); g.ellipse(s / 2, s / 2, s * 0.3, s * 0.4, 0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3ccf6e'; g.beginPath(); g.ellipse(s * 0.66, s * 0.12, s * 0.08, s * 0.16, 1, 0, Math.PI * 2); g.fill();
  } else if (type === 'bowl') {
    g.beginPath(); g.arc(s / 2, s * 0.45, s * 0.38, 0, Math.PI); g.fill();
    g.strokeStyle = fg; g.beginPath(); g.moveTo(s * 0.3, s * 0.05); g.lineTo(s * 0.5, s * 0.42); g.moveTo(s * 0.6, s * 0.02); g.lineTo(s * 0.62, s * 0.42); g.stroke();
  } else if (type === 'bed') {
    g.fillRect(s * 0.05, s * 0.5, s * 0.9, s * 0.18); g.fillRect(s * 0.05, s * 0.3, s * 0.14, s * 0.5); g.beginPath(); g.arc(s * 0.35, s * 0.42, s * 0.11, 0, Math.PI * 2); g.fill();
  } else if (type === 'plane') {
    g.translate(s / 2, s / 2); g.rotate(-0.6);
    g.beginPath(); g.moveTo(-s * 0.45, 0); g.lineTo(s * 0.45, 0); g.lineWidth = s * 0.12; g.strokeStyle = a; g.stroke();
    g.beginPath(); g.moveTo(-s * 0.05, 0); g.lineTo(-s * 0.2, -s * 0.38); g.lineTo(s * 0.05, -s * 0.38); g.lineTo(s * 0.12, 0); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-s * 0.05, 0); g.lineTo(-s * 0.2, s * 0.38); g.lineTo(s * 0.05, s * 0.38); g.lineTo(s * 0.12, 0); g.closePath(); g.fill();
  } else if (type === 'gift') {
    g.fillRect(s * 0.15, s * 0.35, s * 0.7, s * 0.55); g.fillStyle = fg; g.fillRect(s * 0.46, s * 0.35, s * 0.08, s * 0.55); g.fillRect(s * 0.15, s * 0.52, s * 0.7, s * 0.07);
  } else if (type === 'roti') {
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.4, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(120,60,10,0.6)';
    for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(s / 2, s / 2, s * (0.12 + i * 0.1), 0, Math.PI * 2); g.stroke(); }
  } else if (type === 'clock') {
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.4, 0, Math.PI * 2); g.fill(); g.strokeStyle = fg;
    g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2, s * 0.24); g.moveTo(s / 2, s / 2); g.lineTo(s * 0.7, s * 0.56); g.stroke();
  }
  g.restore();
}

export function awningTexture(a, b) {
  const [c, g] = canvas(256, 64);
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 32, 0, 32, 64); }
  // scalloped edge shading
  const grd = g.createLinearGradient(0, 0, 0, 64);
  grd.addColorStop(0, 'rgba(255,255,255,0.15)'); grd.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 64);
  return tex(c);
}

export function shopInteriorTexture(seed = 0) {
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#fff6df'; g.fillRect(0, 0, 256, 128);
  const shelfCols = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#f783ac', '#ff922b', '#845ef7'];
  for (let row = 0; row < 3; row++) {
    g.fillStyle = '#c9b48e'; g.fillRect(0, 30 + row * 34, 256, 4);
    for (let x = 4; x < 252; x += 9) {
      g.fillStyle = shelfCols[Math.floor(rv() * shelfCols.length)];
      const hh = 12 + rv() * 14;
      g.fillRect(x, 30 + row * 34 - hh, 7, hh);
    }
  }
  const grd = g.createLinearGradient(0, 0, 256, 128);
  grd.addColorStop(0, 'rgba(255,255,255,0.45)'); grd.addColorStop(0.4, 'rgba(255,255,255,0)'); grd.addColorStop(1, 'rgba(120,180,255,0.2)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 128);
  return tex(c);
}

export function floralTexture(base = '#1f6fd1', flower = '#ffd23f', leaf = '#2fbf8a') {
  const [c, g] = canvas(256, 256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 26; i++) {
    const x = rv() * 256, y = rv() * 256, r = 10 + rv() * 9;
    g.fillStyle = leaf;
    g.beginPath(); g.ellipse(x + r, y + r * 0.4, r * 0.8, r * 0.35, 0.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = i % 3 ? flower : '#ff7aa8';
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      g.beginPath(); g.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.45, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(x, y, r * 0.3, 0, Math.PI * 2); g.fill();
  }
  return tex(c, { repeat: [1, 1] });
}

export function seatTexture() {
  const [c, g] = canvas(256, 128);
  const cols = ['#ff4fa3', '#9b4dff', '#ff4fa3', '#ffcf3f', '#ff4fa3', '#14c1b8'];
  cols.forEach((col, i) => { g.fillStyle = col; g.fillRect(0, i * 128 / cols.length, 256, 128 / cols.length + 1); });
  g.strokeStyle = 'rgba(255,230,140,0.9)'; g.lineWidth = 3;
  for (let x = 0; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 16, 64); g.lineTo(x, 128); g.stroke(); }
  // tufted buttons
  g.fillStyle = 'rgba(80,0,60,0.35)';
  for (let x = 32; x < 256; x += 64) for (let y = 32; y < 128; y += 64) { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); }
  return tex(c);
}

export function plateTexture(text = 'SIAM 24', thai = 'กรุงเทพฯ') {
  const [c, g] = canvas(256, 112);
  g.fillStyle = '#ffe14d'; roundRect(g, 0, 0, 256, 112, 14); g.fill();
  g.strokeStyle = '#1b1b1b'; g.lineWidth = 6; roundRect(g, 6, 6, 244, 100, 10); g.stroke();
  g.fillStyle = '#1b1b1b'; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (FONTS.thaiOK) {
    g.font = `700 46px ${FONTS.latin}`; g.fillText(text, 128, 42);
    g.font = `600 26px ${FONTS.thai}`; g.fillText(thai, 128, 84);
  } else { g.font = `700 54px ${FONTS.latin}`; g.fillText(text, 128, 58); }
  return tex(c);
}

export function siamBannerTexture() {
  const [c, g] = canvas(512, 96);
  g.fillStyle = '#0b2a6b'; g.fillRect(0, 0, 512, 96);
  g.fillStyle = '#14c1b8'; g.fillRect(0, 78, 512, 18);
  g.fillStyle = '#ffd23f'; g.fillRect(0, 72, 512, 6);
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 50px ${FONTS.latin}`; g.fillText('SIAM TOURS', 256, 38);
  return tex(c);
}

export function stripeTexture(a = '#e8343b', b = '#ffffff', n = 6, diag = true) {
  const [c, g] = canvas(256, 64);
  g.fillStyle = b; g.fillRect(0, 0, 256, 64);
  g.fillStyle = a;
  const w = 256 / n;
  for (let i = -1; i < n + 1; i += 2) {
    g.beginPath();
    if (diag) { g.moveTo(i * w, 64); g.lineTo(i * w + w, 64); g.lineTo(i * w + w * 2, 0); g.lineTo(i * w + w, 0); }
    else { g.rect(i * w, 0, w, 64); }
    g.fill();
  }
  noise(g, 256, 64, 200, 0.12);
  return tex(c);
}

export function taxiSignTexture() {
  const [c, g] = canvas(256, 64);
  g.fillStyle = '#fff7d6'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#d6202a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 40px ${FONTS.latin}`; g.fillText('TAXI-METER', 128, 34);
  return tex(c);
}

export function flagTexture() {
  const [c, g] = canvas(192, 128);
  const rows = [['#d6202a', 1], ['#ffffff', 1], ['#1d2a6b', 2], ['#ffffff', 1], ['#d6202a', 1]];
  let y = 0;
  for (const [col, n] of rows) { g.fillStyle = col; g.fillRect(0, y, 192, (128 / 6) * n + 1); y += (128 / 6) * n; }
  return tex(c);
}

export function coinFaceTexture(kind) {
  const [c, g] = canvas(256, 256);
  const P = {
    10: ['#ffe066', '#f5b301', '#b77900', '฿'],
    50: ['#c9f2ff', '#4fb3ff', '#1c5fb8', '50'],
    100: ['#ffd1e8', '#ff5fa8', '#b0256a', '100'],
  }[kind];
  const grd = g.createRadialGradient(100, 90, 20, 128, 128, 130);
  grd.addColorStop(0, P[0]); grd.addColorStop(0.7, P[1]); grd.addColorStop(1, P[2]);
  g.fillStyle = grd; g.beginPath(); g.arc(128, 128, 126, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 8; g.beginPath(); g.arc(128, 128, 104, 0, Math.PI * 2); g.stroke();
  g.fillStyle = P[2]; g.textAlign = 'center'; g.textBaseline = 'middle';
  const txt = P[3];
  g.font = `700 ${txt.length > 2 ? 92 : txt.length > 1 ? 112 : 150}px ${FONTS.latin}`;
  g.fillText(txt, 132, 140);
  g.fillStyle = '#fffbe6'; g.fillText(txt, 126, 132);
  if (kind !== 10) { g.font = `700 54px ${FONTS.latin}`; g.fillStyle = P[2]; g.fillText('฿', 128, 206); }
  return tex(c);
}

export function bagTexture() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#c9965a'; g.fillRect(0, 0, 256, 256);
  noise(g, 256, 256, 3000, 0.2);
  g.fillStyle = '#7a4a16'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 150px ${FONTS.latin}`; g.fillText('฿', 128, 140);
  return tex(c);
}

export function labelTexture(text, bg, fg, w = 256, h = 96, thai) {
  const [c, g] = canvas(w, h);
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const fam = thai ? FONTS.thai : FONTS.latin;
  fitText(g, text, w - 16, h * 0.6, 700, fam);
  g.fillText(text, w / 2, h / 2 + 2);
  return tex(c);
}

export function toastTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#f2b45c'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#9a5a1c';
  for (let i = -2; i < 6; i++) { g.save(); g.translate(i * 28, 0); g.rotate(0.6); g.fillRect(0, -20, 8, 220); g.restore(); }
  noise(g, 128, 128, 400, 0.2);
  return tex(c);
}

export function skyTexture() {
  const [c, g] = canvas(16, 512);
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#2f8fe6'); grd.addColorStop(0.45, '#6fc3f7'); grd.addColorStop(0.72, '#bfe7fb'); grd.addColorStop(1, '#fff1d8');
  g.fillStyle = grd; g.fillRect(0, 0, 16, 512);
  const t = tex(c); t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

// Distant skyline silhouettes, pre-hazed so they read as far away.
export function skylineTexture() {
  const W = 2048, H = 512;
  const [c, g] = canvas(W, H);
  const layers = [
    { col: '#a9c9e3', min: 120, max: 330, w: [40, 90] },
    { col: '#8fb4d6', min: 80, max: 260, w: [50, 110] },
  ];
  for (const L of layers) {
    let x = 0;
    while (x < W) {
      const w = L.w[0] + rv() * (L.w[1] - L.w[0]);
      const mid = Math.abs(x / W - 0.5) < 0.09;
      const h = mid ? L.min * 0.5 : L.min + rv() * (L.max - L.min);
      g.fillStyle = L.col; g.fillRect(x, H - h, w, h);
      if (rv() < 0.25) { g.beginPath(); g.moveTo(x + w * 0.3, H - h); g.lineTo(x + w * 0.5, H - h - 60 - rv() * 60); g.lineTo(x + w * 0.7, H - h); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,0.22)';
      for (let yy = H - h + 10; yy < H - 10; yy += 14) g.fillRect(x + 6, yy, w - 12, 4);
      x += w + rv() * 20;
    }
  }
  const haze = g.createLinearGradient(0, H * 0.3, 0, H);
  haze.addColorStop(0, 'rgba(255,241,216,0)'); haze.addColorStop(1, 'rgba(255,241,216,0.65)');
  g.fillStyle = haze; g.fillRect(0, 0, W, H);
  const t = tex(c);
  return t;
}

export function cloudTexture() {
  const [c, g] = canvas(256, 128);
  for (let i = 0; i < 14; i++) {
    const x = 40 + rv() * 176, y = 60 + (rv() - 0.5) * 30, r = 22 + rv() * 26;
    const grd = g.createRadialGradient(x, y, 2, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.95)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return tex(c);
}

export function windowTexture(frame = '#f6efe0', glass = '#5b88b5') {
  const [c, g] = canvas(64, 128);
  g.fillStyle = frame; g.fillRect(0, 0, 64, 128);
  const grd = g.createLinearGradient(0, 0, 64, 128);
  grd.addColorStop(0, '#cfe6ff'); grd.addColorStop(0.35, glass); grd.addColorStop(1, '#2d4766');
  g.fillStyle = grd; g.fillRect(8, 8, 48, 112);
  g.fillStyle = frame; g.fillRect(30, 8, 4, 112); g.fillRect(8, 60, 48, 4);
  return tex(c);
}

export function softShadowTexture() {
  const [c, g] = canvas(128, 128);
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(0.6, 'rgba(0,0,0,0.22)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return tex(c, { srgb: false });
}

export function glowTexture() {
  const [c, g] = canvas(128, 128);
  const grd = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return tex(c, { srgb: false });
}

export function chevronTexture() {
  const [c, g] = canvas(256, 384);
  g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 256, 384);
  g.fillStyle = '#1b1b1b';
  for (let y = -40; y < 420; y += 96) {
    g.beginPath(); g.moveTo(20, y + 70); g.lineTo(128, y); g.lineTo(236, y + 70); g.lineTo(236, y + 110); g.lineTo(128, y + 40); g.lineTo(20, y + 110); g.closePath(); g.fill();
  }
  noise(g, 256, 384, 800, 0.15);
  return tex(c);
}
export function ticketTexture() {
  const [c, g] = canvas(512, 256);
  const gr = g.createLinearGradient(0, 0, 512, 256); gr.addColorStop(0, '#fff0a8'); gr.addColorStop(0.45, '#ffc928'); gr.addColorStop(1, '#d99a00');
  g.fillStyle = gr; roundRect(g, 0, 0, 512, 256, 26); g.fill();
  g.fillStyle = '#0b2a6b'; g.fillRect(0, 170, 512, 86);
  g.setLineDash([10, 10]); g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.beginPath(); g.moveTo(380, 10); g.lineTo(380, 246); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'middle';
  const he = "'Rubik', 'Fredoka', Arial, sans-serif";
  g.textAlign = 'right'; g.direction = 'rtl';
  g.fillStyle = '#0b2a6b'; g.font = `800 66px ${he}`; g.fillText('סיאם טורס', 352, 72);
  g.font = `700 46px ${he}`; g.fillStyle = '#7a4a00'; g.fillText('כרטיס זהב', 352, 130);
  g.direction = 'ltr'; g.fillStyle = '#ffd23f'; g.font = `700 52px ${FONTS.latin}`; g.fillText('+1,000 ฿', 352, 214); g.textAlign = 'left';
  g.save(); g.translate(446, 110); g.rotate(-0.6); g.fillStyle = '#0b2a6b';
  g.beginPath(); g.moveTo(-50, 0); g.lineTo(50, 0); g.lineWidth = 14; g.strokeStyle = '#0b2a6b'; g.stroke();
  g.beginPath(); g.moveTo(-5, 0); g.lineTo(-22, -42); g.lineTo(6, -42); g.lineTo(18, 0); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(-5, 0); g.lineTo(-22, 42); g.lineTo(6, 42); g.lineTo(18, 0); g.closePath(); g.fill();
  g.restore();
  return tex(c);
}
// Day/night sky dome material colours are set in world.js; this is the soft cloud puff.

// Phang Nga Bay: a tileable turquoise sea (one tile = 8 x 8 units) and the lane markers that float on it
export function seaTexture() {
  const W = 256, [c, g] = canvas(W, W), img = g.createImageData(W, W), d = img.data, P = Math.PI * 2;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / W;
    // integer frequencies only: the pattern wraps seamlessly
    const a = Math.sin(P * (3 * u + 2 * v) + Math.sin(P * (2 * v - u)) * 1.3) + Math.sin(P * (-2 * u + 4 * v) + Math.sin(P * 3 * u) * 1.1);
    const k = Math.pow(Math.max(0, 1 - Math.abs(a) * 0.9), 9) * 0.55; // thin bright caustic lines where the waves cross zero
    const sh = 0.5 + 0.5 * Math.sin(P * (u + 2 * v));
    const i = (y * W + x) * 4;
    d[i] = 14 + sh * 12 + k * 150; d[i + 1] = 142 + sh * 24 + k * 90; d[i + 2] = 176 + sh * 16 + k * 70; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(c, { repeat: [1, 1] });
}
export function seaLaneTexture() {
  // same tile as the road (7 wide x 32 long): two rows of floating buoys between the lanes, rope edges on the sides
  const W = 512, H = 2340, [c, g] = canvas(W, H);
  g.clearRect(0, 0, W, H);
  for (const u of [1 / 3, 2 / 3]) for (let k = 0; k < 8; k++) {
    const y = k * (H / 8) + 40;
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(u * W, y, 22, 34, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = k % 2 ? '#ffffff' : '#ff7a1a'; g.beginPath(); g.ellipse(u * W, y, 13, 19, 0, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(4, 0, 6, H); g.fillRect(W - 10, 0, 6, H);
  for (let y = 0; y < H; y += 140) { g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(7, y, 9, 0, 7); g.arc(W - 7, y, 9, 0, 7); g.fill(); }
  return tex(c, { repeat: [1, 1] });
}

// Surface relief for the ground: a normal map (Sobel on brightness) and a roughness map (dark, worn spots are smoother)
// built from a colour texture's canvas, so light glints and reflections follow cracks, patches, grout and tyre tracks.
export function reliefMaps(colorTex, { strength = 2.2, rough = [0.5, 0.95], invert = false } = {}) {
  const src = colorTex.image, W = src.width, H = src.height;
  const g0 = src.getContext ? src.getContext('2d') : (() => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(src, 0, 0); return x; })();
  const d = g0.getImageData(0, 0, W, H).data, L = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) L[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
  const [nc, ng] = canvas(W, H), [rc, rg] = canvas(W, H), nd = ng.createImageData(W, H), rd = rg.createImageData(W, H);
  const at = (x, y) => L[((y + H) % H) * W + ((x + W) % W)];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
    let dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
    if (invert) { dx = -dx; dy = -dy; }
    const nx = -dx * strength, ny = dy * strength, len = Math.hypot(nx, ny, 1), i = (y * W + x) * 4;
    nd.data[i] = (nx / len * 0.5 + 0.5) * 255; nd.data[i + 1] = (ny / len * 0.5 + 0.5) * 255; nd.data[i + 2] = (1 / len * 0.5 + 0.5) * 255; nd.data[i + 3] = 255;
    const r = rough[0] + (rough[1] - rough[0]) * Math.min(1, L[y * W + x] * 1.6);
    rd.data[i] = rd.data[i + 1] = rd.data[i + 2] = r * 255; rd.data[i + 3] = 255;
  }
  ng.putImageData(nd, 0, 0); rg.putImageData(rd, 0, 0);
  const n = tex(nc, { srgb: false }), r = tex(rc, { srgb: false });
  for (const t of [n, r]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat = colorTex.repeat; t.offset = colorTex.offset; } // scroll together with the colour map
  return { normal: n, rough: r };
}
// soft dark blob that grounds a car, cart or crate on the street
export function contactShadowTexture() {
  const [c, g] = canvas(128, 128);
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return tex(c, { srgb: false });
}
// a linear shade strip (dark on one edge, clear on the other): curb shadow, foot of the shop fronts
export function shadeStripTexture() {
  const [c, g] = canvas(64, 8);
  const gr = g.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(0.35, 'rgba(0,0,0,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 8);
  return tex(c, { srgb: false });
}
// fine tileable asphalt grain with hairline cracks and pebbles (one tile = 1.5 m), multiplied over the road up close
export function asphaltDetailTexture() {
  const W = 256, [c, g] = canvas(W, W), img = g.createImageData(W, W), d = img.data;
  for (let i = 0; i < W * W; i++) { const v = 150 + (Math.random() - 0.5) * 70; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 260; i++) { const x = Math.random() * W, y = Math.random() * W, r = 0.8 + Math.random() * 2.2; g.fillStyle = Math.random() < 0.5 ? 'rgba(235,235,235,0.55)' : 'rgba(40,40,40,0.5)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(20,20,20,0.55)'; g.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) { let x = Math.random() * W, y = Math.random() * W; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (Math.random() - 0.5) * 30; y += (Math.random() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
  return tex(c, { srgb: false, repeat: [1, 1] });
}
// where the street is smooth and shiny: oil stains, tyre tracks, old wet patches (white = shiny); same 7 x 32 tile as the road
export function roadWetMask() {
  const W = 256, H = 1170, [c, g] = canvas(W, H);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  for (const u of [1 / 6, 0.5, 5 / 6]) for (const o of [-0.07, 0.07]) { const gr = g.createLinearGradient((u + o - 0.04) * W, 0, (u + o + 0.04) * W, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect((u + o - 0.04) * W, 0, 0.08 * W, H); }
  for (let i = 0; i < 18; i++) { const x = Math.random() * W, y = Math.random() * H, rx = 8 + Math.random() * 22, ry = 14 + Math.random() * 50; const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry)); gr.addColorStop(0, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rx, ry, Math.random(), 0, 7); g.fill(); }
  return tex(c, { srgb: false, repeat: [1, 1] });
}
