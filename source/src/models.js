// All 3D models, built procedurally from primitives. Static parts are baked into merged
// vertex-coloured meshes; textured or animated parts stay as separate meshes.
import * as THREE from 'three';
import { Builder, rbox, rv, pick } from './util.js';
import * as T from './textures.js';

const PI = Math.PI;
export const M = {}; // shared materials

export function initMaterials() {
  M.vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.0 });
  M.vcGloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05 });
  M.vcFar = new THREE.MeshLambertMaterial({ vertexColors: true });
  M.chrome = new THREE.MeshStandardMaterial({ color: 0xe9eef5, metalness: 1, roughness: 0.18 });
  M.gold = new THREE.MeshStandardMaterial({ color: 0xffc928, metalness: 0.85, roughness: 0.25, emissive: 0x3a2400, emissiveIntensity: 0.4 });
  M.glass = new THREE.MeshStandardMaterial({ color: 0x223a55, metalness: 0.3, roughness: 0.08, transparent: true, opacity: 0.78 });
  M.tire = new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.9 });
  M.canopy = new THREE.MeshPhysicalMaterial({ color: 0x141c3f, roughness: 0.28, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.15, side: THREE.DoubleSide });
  M.shadow = new THREE.MeshBasicMaterial({ map: T.softShadowTexture(), transparent: true, depthWrite: false, opacity: 1 });
  M.flag = new THREE.MeshStandardMaterial({ map: T.flagTexture(), side: THREE.DoubleSide, roughness: 0.8 });
  M.awnings = [
    ['#ff6f91', '#fff1d8'], ['#14c1b8', '#ffffff'], ['#ffc928', '#e8343b'], ['#1f4fd1', '#ffffff'], ['#3ccf6e', '#fff1d8'], ['#9b4dff', '#ffd6f0'],
  ].map(([a, b]) => new THREE.MeshStandardMaterial({ map: T.awningTexture(a, b), side: THREE.DoubleSide, roughness: 0.8 }));
  M.shirt = new THREE.MeshStandardMaterial({ map: T.floralTexture(), roughness: 0.8 });
  M.seat = new THREE.MeshStandardMaterial({ map: T.seatTexture(), roughness: 0.55 });
  M.plate = new THREE.MeshStandardMaterial({ map: T.plateTexture(), roughness: 0.5 });
  M.siam = new THREE.MeshStandardMaterial({ map: T.siamBannerTexture(), roughness: 0.5 });
  M.barrierStripes = new THREE.MeshStandardMaterial({ map: T.stripeTexture('#e8343b', '#ffffff', 6, true), roughness: 0.6 });
  M.orangeStripes = new THREE.MeshStandardMaterial({ map: T.stripeTexture('#ff7a1a', '#ffffff', 5, true), roughness: 0.6 });
  M.taxiSign = new THREE.MeshStandardMaterial({ map: T.taxiSignTexture(), emissive: 0xffffff, emissiveMap: T.taxiSignTexture(), emissiveIntensity: 0.25 });
  M.toast = new THREE.MeshStandardMaterial({ map: T.toastTexture(), roughness: 0.7 });
  M.bag = new THREE.MeshStandardMaterial({ map: T.bagTexture(), roughness: 0.85 });
  M.glow = new THREE.SpriteMaterial({ map: T.glowTexture(), color: 0xfff1a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  M.bubble = new THREE.MeshStandardMaterial({ color: 0xbff9ff, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.2, depthWrite: false, emissive: 0x2ad4ff, emissiveIntensity: 0.25 });
  M.puddle = new THREE.MeshStandardMaterial({ color: 0x7fb6d9, roughness: 0.04, metalness: 0.6, transparent: true, opacity: 0.85 });
  M.pothole = new THREE.MeshStandardMaterial({ color: 0x24252b, roughness: 1 });
  M.coin10 = coinMats(10); M.coin50 = coinMats(50); M.coin100 = coinMats(100);
  M.heart = new THREE.MeshStandardMaterial({ color: 0xff2d55, roughness: 0.25, metalness: 0.1, emissive: 0x7a0018, emissiveIntensity: 0.55 });
  M.signCache = new Map();
  M.lantern = new THREE.MeshBasicMaterial({ vertexColors: true });
  M.shopGlow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0xffc77a, emissiveIntensity: 0 });
  M.lampGlow = new THREE.SpriteMaterial({ map: T.glowTexture(), color: 0xffd98a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  M.chevron = new THREE.MeshStandardMaterial({ map: T.chevronTexture(), roughness: 0.6 });
  M.chevronRed = new THREE.MeshStandardMaterial({ map: M.chevron.map, color: 0xff3b3b, emissive: 0x7a0000, emissiveIntensity: 0.6, roughness: 0.6 }); // trap ramp: red = danger, in any light
  M.ticket = new THREE.MeshStandardMaterial({ map: T.ticketTexture(), roughness: 0.4, emissive: 0xffffff, emissiveMap: T.ticketTexture(), emissiveIntensity: 0.25 });
}

function coinMats(k) {
  const face = new THREE.MeshStandardMaterial({ map: T.coinFaceTexture(k), metalness: 0.6, roughness: 0.28, emissive: 0xffffff, emissiveMap: T.coinFaceTexture(k), emissiveIntensity: 0.22 });
  const rim = new THREE.MeshStandardMaterial({ color: k === 10 ? 0xf5b301 : k === 50 ? 0x4fb3ff : 0xff5fa8, metalness: 0.8, roughness: 0.25, emissive: k === 10 ? 0x4a3000 : 0x102040, emissiveIntensity: 0.5 });
  return [rim, face, face];
}

function signMat(key, opts) {
  if (!M.signCache.has(key)) { const t = T.signTexture(opts); M.signCache.set(key, new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 })); }
  return M.signCache.get(key);
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s);
const sph = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);

// ---------- people ----------
const SKIN = [0xf2c39b, 0xe0a97e, 0xc98d64, 0xf5d0b0, 0xa8714a];
const HAIR = [0x2b1a10, 0x3d2614, 0x111111, 0x6b3e1e];
export function personInto(b, x, y, z, { shirt = 0xff6f91, pants = 0x2a3550, skin = pick(SKIN), hair = pick(HAIR), face = 0, scale = 1, apron, hat, wave = 0, long = rv() < 0.4 } = {}) {
  // Cartoon proportions (big head, round body) with a simple face; front is local -z.
  const s = scale;
  const R = [0, face, 0];
  const at = (dx, dy, dz) => {
    const c = Math.cos(face), sn = Math.sin(face);
    return [x + (dx * c + dz * sn) * s, y + dy * s, z + (-dx * sn + dz * c) * s];
  };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 8);
  for (const sx of [-1, 1]) {
    b.add(cap(0.085, 0.42), pants, { pos: at(sx * 0.11, 0.36, 0), rot: R, scale: s });
    b.add(rbox(0.16, 0.09, 0.26, 0.04), 0x2a2a2a, { pos: at(sx * 0.11, 0.05, -0.04), rot: R, scale: s });
  }
  b.add(cap(0.23, 0.32), shirt, { pos: at(0, 0.98, 0), rot: R, scale: [s, s, s * 0.82] });
  if (apron) b.add(rbox(0.38, 0.5, 0.04, 0.02), apron, { pos: at(0, 0.88, -0.19), rot: R, scale: s });
  b.add(cap(0.065, 0.4), shirt, { pos: at(-0.31, 0.98, 0), rot: [0, face, 0.15], scale: s });
  b.add(cap(0.065, 0.4), shirt, { pos: at(0.31, 0.98 + wave * 0.35, -wave * 0.05), rot: [0, face, -0.15 - wave * 2.6], scale: s });
  b.add(sph(0.075, 8, 6), skin, { pos: at(-0.34, 0.68, 0), scale: s });
  b.add(sph(0.075, 8, 6), skin, { pos: at(0.34 + wave * 0.18, 0.68 + wave * 0.95, 0), scale: s });
  b.add(cyl(0.07, 0.08, 0.12, 8), skin, { pos: at(0, 1.3, 0), scale: s });
  b.add(sph(0.27, 16, 12), skin, { pos: at(0, 1.58, 0), scale: s });
  // hair: cap + volume, optional long hair
  b.add(sph(0.285, 14, 8), hair, { pos: at(0, 1.64, 0.035), scale: [s, s * 0.82, s] });
  if (long) b.add(rbox(0.5, 0.45, 0.16, 0.08), hair, { pos: at(0, 1.42, 0.18), rot: R, scale: s });
  // face
  for (const sx of [-1, 1]) {
    b.add(sph(0.058, 8, 6), 0xffffff, { pos: at(sx * 0.095, 1.6, -0.235), scale: s });
    b.add(sph(0.032, 6, 4), 0x1a1a1a, { pos: at(sx * 0.095, 1.6, -0.282), scale: s });
    b.add(sph(0.045, 6, 4), 0xff9a9a, { pos: at(sx * 0.16, 1.5, -0.215), scale: [s, s * 0.6, s * 0.5] });
    b.add(sph(0.05, 6, 4), skin, { pos: at(sx * 0.27, 1.57, 0), scale: s });
  }
  b.add(new THREE.TorusGeometry(0.07, 0.016, 4, 10, Math.PI), 0x7a2a2a, { pos: at(0, 1.47, -0.245), rot: [0, face, Math.PI], scale: s });
  if (hat) {
    b.add(cyl(0.2, 0.42, 0.14, 14), hat, { pos: at(0, 1.86, 0), scale: s });
    b.add(cyl(0.16, 0.2, 0.16, 12), hat, { pos: at(0, 1.95, 0), scale: s });
  }
}

export function makeElephant({ blanket = 0xc0262d } = {}) {
  const b = new Builder();
  const g = 0x9aa0aa, dk = 0x868c96;
  b.add(sph(1.0, 18, 14), g, { pos: [0, 1.9, 0], scale: [0.95, 0.9, 1.35] });
  for (const [x, z] of [[-0.5, -0.75], [0.5, -0.75], [-0.5, 0.8], [0.5, 0.8]]) {
    b.add(new THREE.CapsuleGeometry(0.28, 0.9, 3, 10), g, { pos: [x, 0.75, z] });
    b.add(cyl(0.3, 0.32, 0.12, 12), 0xd9d2c4, { pos: [x, 0.08, z] });
  }
  b.add(sph(0.72, 16, 12), g, { pos: [0, 2.35, -1.45] });
  for (const sx of [-1, 1]) {
    b.add(sph(0.62, 12, 10), dk, { pos: [sx * 0.7, 2.35, -1.25], scale: [0.18, 1, 0.85], rot: [0, sx * 0.4, 0] });
    b.add(sph(0.1, 8, 6), 0xffffff, { pos: [sx * 0.3, 2.55, -2.02] });
    b.add(sph(0.06, 6, 4), 0x1a1a1a, { pos: [sx * 0.3, 2.56, -2.1] });
    b.add(new THREE.ConeGeometry(0.07, 0.55, 8), 0xfff8e8, { pos: [sx * 0.25, 1.85, -1.95], rot: [-2.2, 0, sx * 0.2] });
  }
  const trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 2.2, -1.95), new THREE.Vector3(0, 1.6, -2.25), new THREE.Vector3(0, 0.9, -2.2), new THREE.Vector3(0, 0.55, -1.95)]), 12, 0.17, 8);
  b.add(trunk, g);
  // ceremonial blanket and headpiece
  b.add(rbox(1.75, 0.08, 1.6, 0.04), blanket, { pos: [0, 2.72, 0.05] });
  for (const sx of [-1, 1]) b.add(box(0.06, 0.9, 1.6), blanket, { pos: [sx * 0.92, 2.3, 0.05], rot: [0, 0, sx * 0.25] });
  b.add(box(1.9, 0.08, 1.7), 0xffc928, { pos: [0, 2.7, 0.05] });
  b.add(rbox(0.5, 0.45, 0.06, 0.04), blanket, { pos: [0, 2.6, -2.12], rot: [0.25, 0, 0] });
  b.add(new THREE.TorusGeometry(0.2, 0.04, 6, 12), 0xffc928, { pos: [0, 2.6, -2.16], rot: [0.25, 0, 0] });
  b.add(new THREE.CapsuleGeometry(0.06, 0.5, 3, 6), dk, { pos: [0, 1.7, 1.35], rot: [0.5, 0, 0] });
  const m = b.build(M.vc, { cast: true });
  return m;
}

// ---------- buildings (facade at x=0, body extends to +x, width along z) ----------
const WALLS = [0xfff1d8, 0xffd56b, 0x8fd8d0, 0xff9fb5, 0xb9d3ff, 0xf2b880, 0xc8e69a, 0xf7c6c6, 0xe8a06a, 0xa8e0c0];
const GLASS = 0x4f7fae;
const SHELF = [0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c, 0xf783ac, 0xff922b, 0x845ef7, 0xffffff];

function storefront(b, W, bays, frameCol, gb = b) {
  const bw = W / bays;
  for (let i = 0; i < bays; i++) {
    const zc = -W / 2 + bw * (i + 0.5);
    gb.add(box(0.1, 2.3, bw - 0.7), 0xfff6df, { pos: [-0.06, 1.3, zc] });
    for (let row = 0; row < 3; row++) {
      b.add(box(0.05, 0.05, bw - 0.9), 0xc9b48e, { pos: [-0.12, 0.55 + row * 0.62, zc] });
      for (let k = 0; k < Math.floor((bw - 1) / 0.32); k++) {
        const hh = 0.18 + rv() * 0.22;
        b.add(box(0.06, hh, 0.24), pick(SHELF), { pos: [-0.14, 0.58 + row * 0.62 + hh / 2, zc - (bw - 1.1) / 2 + k * 0.32] });
      }
    }
    b.add(box(0.12, 2.4, 0.12), frameCol, { pos: [-0.16, 1.3, zc - (bw - 0.7) / 2] });
    b.add(box(0.12, 2.4, 0.12), frameCol, { pos: [-0.16, 1.3, zc + (bw - 0.7) / 2] });
    b.add(box(0.12, 0.1, bw - 0.6), frameCol, { pos: [-0.16, 2.48, zc] });
  }
}

function upperFloors(b, W, H, bays, wall, trim, opts = {}, gb = b) {
  const floors = Math.max(1, Math.floor((H - 3.6) / 2.8));
  const bw = W / bays;
  for (let f = 0; f < floors; f++) {
    const y = 3.6 + 1.4 + f * 2.8;
    for (let i = 0; i < bays; i++) {
      const zc = -W / 2 + bw * (i + 0.5);
      const balcony = opts.balcony && rv() < 0.45;
      for (const dz of [-bw / 4.2, bw / 4.2]) {
        b.add(box(0.06, 1.75, 1.25), 0xffffff, { pos: [-0.03, y, zc + dz] });
        (rv() < 0.45 ? gb : b).add(box(0.08, 1.5, 1.0), GLASS, { pos: [-0.06, y, zc + dz], jitter: 0.3 });
        b.add(box(0.1, 1.5, 0.06), 0xffffff, { pos: [-0.09, y, zc + dz] });
        b.add(box(0.32, 0.1, 1.4), trim, { pos: [-0.16, y - 0.85, zc + dz] });
        if (opts.shutters) {
          b.add(box(0.06, 1.5, 0.3), opts.shutters, { pos: [-0.1, y, zc + dz - 0.68] });
          b.add(box(0.06, 1.5, 0.3), opts.shutters, { pos: [-0.1, y, zc + dz + 0.68] });
        }
      }
      if (balcony) {
        b.add(box(1.0, 0.14, bw - 0.5), trim, { pos: [-0.5, y - 0.95, zc] });
        b.add(box(0.06, 0.06, bw - 0.5), 0xffffff, { pos: [-0.97, y - 0.2, zc] });
        for (let p = 0; p < 7; p++) b.add(box(0.05, 0.75, 0.05), 0xffffff, { pos: [-0.97, y - 0.55, zc - (bw - 0.6) / 2 + p * ((bw - 0.6) / 6)] });
        for (let p = 0; p < 4; p++) {
          const pz = zc - bw / 2 + 0.6 + p * ((bw - 1.2) / 3);
          b.add(cyl(0.16, 0.12, 0.25, 8), 0xb5582c, { pos: [-0.7, y - 0.75, pz] });
          b.add(sph(0.3, 8, 6), rv() < 0.5 ? 0x3c9e55 : 0xff4fa3, { pos: [-0.7, y - 0.45, pz], jitter: 0.25 });
        }
      } else if (rv() < 0.35) {
        b.add(box(0.55, 0.45, 0.75), 0xf2f2f2, { pos: [-0.28, y - 1.15, zc + (rv() < 0.5 ? -1 : 1) * bw / 4.2] });
        b.add(box(0.04, 0.3, 0.5), 0x999999, { pos: [-0.57, y - 1.15, zc + (rv() < 0.5 ? -1 : 1) * bw / 4.2] });
      }
    }
    b.add(box(0.3, 0.16, W + 0.1), trim, { pos: [-0.1, y + 1.2, 0] });
  }
}

function bougainvillea(b, x, yTop, z, len) {
  for (let i = 0; i < len; i++) {
    const y = yTop - i * 0.42 - rv() * 0.2;
    b.add(sph(0.38 + rv() * 0.2, 8, 6), rv() < 0.75 ? 0xff3fa4 : 0x3a9a4a, { pos: [x - 0.25 - rv() * 0.3, y, z + (rv() - 0.5) * 1.2], jitter: 0.3 });
  }
}

function hipRoof(b, W, H, D) {
  const g = new THREE.ConeGeometry(1, 1, 4, 1); g.rotateY(PI / 4);
  const col = pick([0xd8582f, 0xc8452c, 0x2a7d4f, 0xe06a2c]);
  b.add(g, col, { pos: [D / 2 - 0.3, H + 1.25, 0], scale: [D * 0.78, 2.5, W * 0.78] });
  b.add(box(D + 1.2, 0.18, W + 1.2), 0xffc928, { pos: [D / 2 - 0.3, H + 0.05, 0] });
  for (const sz of [-1, 1]) b.add(new THREE.ConeGeometry(0.1, 0.8, 6), 0xffc928, { pos: [-0.3, H + 0.45, sz * (W / 2 + 0.5)], rot: [sz * 0.6, 0, 0.3] });
}
function roofTop(b, W, H, trim) {
  b.add(box(0.45, 0.7, W + 0.15), trim, { pos: [0.1, H + 0.3, 0] });
  if (rv() < 0.6) {
    b.add(cyl(0.7, 0.7, 1.3, 12), 0x8fd3e8, { pos: [3.5, H + 0.65, (rv() - 0.5) * W * 0.6] });
  }
}

// Temple-style tiered roof along z (gable faces the road side).
function thaiRoof(b, x0, y0, W, D, tiers = 2) {
  for (let t = 0; t < tiers; t++) {
    const sh = new THREE.Shape();
    const w = D * (1 - t * 0.22), h = 1.6;
    sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: W * (1 - t * 0.15), bevelEnabled: false });
    g.translate(0, 0, -W * (1 - t * 0.15) / 2);
    b.add(g, t % 2 ? 0x2a7d4f : 0xd8432f, { pos: [x0 + D / 2, y0 + t * 1.1, 0] });
    // gold trim + chofa horns
    b.add(box(0.12, 0.12, W * (1 - t * 0.15) + 0.2), 0xffc928, { pos: [x0 + D / 2, y0 + t * 1.1 + h, 0] });
    for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(0.12, 0.9, 6), 0xffc928, { pos: [x0 + D / 2, y0 + t * 1.1 + h + 0.35, s * W * (1 - t * 0.15) / 2], rot: [s * 0.5, 0, 0] });
  }
}

export const SHOP_TYPES = ['mart', 'massage', 'mango', 'padthai', 'hotel', 'souvenir', 'siam', 'temple', 'roti', 'market', 'cafe', 'home'];
export const KHAOSAN_TYPES = ['bar', 'guesthouse', 'tattoo', 'pancake', 'insects', 'reggae', 'massage', 'padthai', 'siam', 'souvenir', 'mart', 'roti', 'bar', 'guesthouse'];

export function makeBuilding(type) {
  const b = new Builder();
  const gb = new Builder(); // parts that glow warm at night (shop interiors, lit windows)
  const W = 12, D = 7;
  let H = 7.5 + Math.floor(rv() * 3) * 2.8;
  let wall = pick(WALLS), trim = 0xffffff, signs = [], steam = [];
  const blades = [];
  let awning = pick(M.awnings);
  let bays = 2;
  let sign = null, blade = null;
  const vendorAt = (x, z, shirt, apron, face = -PI / 2) => personInto(b, x, 0.15, z, { shirt, apron, face });

  if (type === 'mart') {
    wall = 0xfbfbf7; trim = 0x0f9d58; H = 7.5;
    sign = { key: 'mart', en: 'MART 24', th: 'ร้านสะดวกซื้อ', stripes: ['#ff7a1a', '#0f9d58', '#e8343b'], fg: '#ffffff', accent: '#ffffff', border: false };
    blade = { key: 'mart-b', en: '24 HRS', th: 'เปิดตลอด', bg: '#0f9d58', icon: 'clock' };
    awning = null;
    b.add(box(0.6, 0.8, 0.7), 0x3d7bd9, { pos: [-1.2, 0.55, 4.2] });
  } else if (type === 'bar') {
    wall = pick([0x2a2550, 0x3a2a5a, 0x1f3a5a]); trim = 0xff4fa3;
    sign = { key: 'bar', en: 'KHAO SAN BAR', th: 'บาร์', bg: '#140f2e', fg: '#ff5fd2', accent: '#29e0ff' };
    blade = { key: 'bar-b', en: 'BUCKETS', th: '3 FOR 500', bg: '#140f2e', fg: '#29e0ff', accent: '#ff5fd2' };
    awning = null;
    for (const z of [-3.5, -1.5, 1.5]) { b.add(cyl(0.45, 0.45, 0.06, 14), 0x8a5a2b, { pos: [-1.8, 0.95, z] }); b.add(cyl(0.06, 0.06, 0.8, 6), 0x333333, { pos: [-1.8, 0.55, z] }); stools(b, -2.4, z); }
    personInto(b, -2.2, 0.15, 3.4, { shirt: 0xffffff, face: -PI / 2, wave: 1 });
    personInto(b, -1.4, 0.15, 3.6, { shirt: 0x3ccf6e, face: -PI / 2 + 0.4 });
  } else if (type === 'guesthouse') {
    trim = 0x2a7d4f; H = 10.3;
    sign = { key: 'gh', en: 'BACKPACKER GUEST HOUSE', th: 'ห้องพัก', bg: '#2a7d4f', accent: '#ffd23f', icon: 'bed' };
    blade = { key: 'gh-b', en: 'ROOMS 300฿', th: 'ห้องว่าง', bg: '#ffd23f', fg: '#2a7d4f', accent: '#2a7d4f', icon: 'bed' };
    personInto(b, -1.6, 0.15, -2.6, { shirt: 0xff922b, face: -PI / 2 });
    b.add(rbox(0.5, 0.75, 0.32, 0.1), 0x1f4fd1, { pos: [-1.6, 1.15, -2.3] });
  } else if (type === 'tattoo') {
    wall = 0x1d1d26; trim = 0xe8343b;
    sign = { key: 'tattoo', en: 'TATTOO', th: 'สักลาย', bg: '#0e0e14', fg: '#ff3b3b', accent: '#ffd23f' };
    blade = { key: 'tattoo-b', en: 'TATTOO', th: 'สัก', bg: '#e8343b', fg: '#ffffff', accent: '#0e0e14' };
    awning = M.awnings[2];
  } else if (type === 'pancake') {
    sign = { key: 'pancake', en: 'BANANA PANCAKE', th: 'โรตีกล้วย', bg: '#ffc928', fg: '#6b3e1e', accent: '#ff6f91', icon: 'roti' };
    blade = { key: 'pancake-b', en: 'PANCAKE', th: 'โรตี', bg: '#ff6f91', icon: 'roti' };
    stall(b, -1.7, 2.0, 0xe9eef5, 'roti'); steam.push([-1.7, 1.3, 2.0]);
    personInto(b, -1.0, 0.15, 2.0, { shirt: 0xffc928, face: -PI / 2, apron: 0xffffff });
  } else if (type === 'insects') {
    sign = { key: 'insects', en: 'STREET FOOD', th: 'อาหาร', bg: '#e8343b', accent: '#ffd23f', icon: 'bowl' };
    blade = { key: 'insects-b', en: 'FRIED BUGS', th: 'แมลงทอด', bg: '#ff8a1f', icon: 'bowl' };
    stall(b, -1.7, -2.0, 0xe9eef5, 'wok'); steam.push([-1.7, 1.4, -2.0]);
    for (let i = 0; i < 4; i++) b.add(box(0.3, 0.06, 0.3), pick([0x8a5a2b, 0x6b3e1e, 0xa0522d]), { pos: [-1.7 + (i % 2) * 0.35 - 0.17, 1.08, -2.0 + Math.floor(i / 2) * 0.35 - 0.17] });
    personInto(b, -1.0, 0.15, -2.0, { shirt: 0xe8343b, face: -PI / 2, hat: 0xe8cf8a });
  } else if (type === 'reggae') {
    wall = 0x1f7a3a; trim = 0xffd23f;
    sign = { key: 'reggae', en: 'REGGAE BAR', th: 'บาร์', stripes: ['#1fae5b', '#ffd23f', '#e8343b'], fg: '#14141a', accent: '#14141a', border: false };
    blade = { key: 'reggae-b', en: 'LIVE MUSIC', th: 'ดนตรีสด', bg: '#14141a', fg: '#ffd23f', accent: '#1fae5b' };
    awning = null;
    stools(b, -2.2, -3); stools(b, -2.2, 2);
    personInto(b, -1.6, 0.15, 0, { shirt: 0xffd23f, face: -PI / 2, long: true });
  } else if (type === 'massage') {
    wall = 0xf3e3ff; trim = 0x7d3fbf;
    sign = { key: 'massage', en: 'THAI MASSAGE', th: 'นวดแผนไทย', bg: '#6a2fb0', accent: '#ffd23f', icon: 'lotus' };
    blade = { key: 'massage-b', en: 'MASSAGE', th: 'นวด', bg: '#8e44d6', icon: 'lotus' };
    awning = M.awnings[5];
    for (const z of [-3, -1.2]) {
      b.add(box(0.8, 0.45, 1.9), 0x6a3b8f, { pos: [-1.6, 0.4, z] });
      b.add(rbox(0.75, 0.15, 1.6, 0.06), 0xffd6f0, { pos: [-1.6, 0.7, z] });
      b.add(rbox(0.3, 0.12, 0.45, 0.05), 0xffffff, { pos: [-1.6, 0.82, z - 0.55] });
    }
    vendorAt(-0.9, 1.2, 0x8e44d6);
    for (const z of [2.5, 3.6]) { b.add(cyl(0.3, 0.22, 0.5, 10), 0xb5582c, { pos: [-0.6, 0.4, z] }); b.add(sph(0.45, 8, 6), 0xff4fa3, { pos: [-0.6, 0.9, z], jitter: 0.3 }); }
  } else if (type === 'mango') {
    sign = { key: 'mango', en: 'MANGO SHAKE', th: 'มะม่วงปั่น', bg: '#ff9f1c', accent: '#ffffff', icon: 'mango' };
    blade = { key: 'mango-b', en: 'SHAKE 40฿', th: 'น้ำปั่น', bg: '#ff6f91', icon: 'mango' };
    stall(b, -1.7, 1.5, 0xffc928, 'mango');
    vendorAt(-1.0, 1.5, 0xff6f91, 0xffffff);
    stools(b, -2.4, 3.6);
  } else if (type === 'padthai') {
    sign = { key: 'padthai', en: 'PAD THAI', th: 'ผัดไทย', bg: '#d8432f', accent: '#ffd23f', icon: 'bowl' };
    blade = { key: 'padthai-b', en: 'NOODLES', th: 'ก๋วยเตี๋ยว', bg: '#d8432f', icon: 'bowl' };
    stall(b, -1.7, -1.8, 0xe9eef5, 'wok');
    steam.push([-1.7, 1.4, -1.8]);
    vendorAt(-1.0, -1.8, 0xffffff, 0xd8432f);
    b.add(box(1.0, 0.06, 1.0), 0xe9eef5, { pos: [-2.0, 0.75, 2.6] });
    b.add(cyl(0.05, 0.05, 0.7, 6), 0x999999, { pos: [-2.0, 0.4, 2.6] });
    stools(b, -2.0, 1.6); stools(b, -2.0, 3.6);
  } else if (type === 'hotel') {
    H = 16.5 + Math.floor(rv() * 2) * 2.8; wall = pick([0xfff1d8, 0xd9e8ff, 0xbfece8]); trim = 0xc9a24a; bays = 3;
    sign = { key: 'hotel', en: 'GRAND ORCHID HOTEL', th: 'โรงแรม', bg: '#16365e', accent: '#e6c36a', icon: 'bed' };
    blade = { key: 'hotel-b', en: 'HOTEL', th: 'โรงแรม', bg: '#16365e', icon: 'bed' };
    awning = null;
    b.add(box(2.4, 0.2, 4), 0x16365e, { pos: [-1.2, 2.9, 0] });
    for (const z of [-1.9, 1.9]) b.add(cyl(0.06, 0.06, 2.9, 8), 0xc9a24a, { pos: [-2.3, 1.45, z] });
    for (const z of [-4.5, 4.5]) { b.add(cyl(0.35, 0.28, 0.6, 10), 0xc9a24a, { pos: [-0.6, 0.45, z] }); b.add(sph(0.55, 8, 6), 0x3c9e55, { pos: [-0.6, 1.1, z] }); }
  } else if (type === 'souvenir') {
    sign = { key: 'souv', en: 'SOUVENIRS', th: 'ของที่ระลึก', bg: '#1f4fd1', accent: '#ffd23f', icon: 'gift' };
    blade = { key: 'souv-b', en: 'GIFTS', th: 'ของฝาก', bg: '#14c1b8', icon: 'gift' };
    // rack of colourful elephant pants
    b.add(box(0.06, 1.7, 3.2), 0x999999, { pos: [-1.6, 1.0, -2.6] });
    b.add(box(0.06, 0.06, 3.2), 0x999999, { pos: [-1.6, 1.85, -2.6] });
    for (let i = 0; i < 9; i++) b.add(box(0.05, 1.0, 0.3), pick([0xff4fa3, 0x14c1b8, 0xffc928, 0x9b4dff, 0x3ccf6e, 0x1f4fd1]), { pos: [-1.55, 1.3, -4.0 + i * 0.35] });
    for (let i = 0; i < 3; i++) b.add(cyl(0.25, 0.3, 0.12, 10), 0xe8cf8a, { pos: [-1.5, 0.9 + i * 0.15, 2.8] });
  } else if (type === 'siam') {
    wall = 0xe9fbfa; trim = 0x0b2a6b;
    sign = { key: 'siam', en: 'SIAM TOURS', th: 'ทัวร์ทั่วไทย', bg: '#0b2a6b', fg: '#ffffff', accent: '#14c1b8', icon: 'plane' };
    blade = { key: 'siam-b', en: 'SIAM TOURS', th: 'ทัวร์', bg: '#14c1b8', fg: '#0b2a6b', accent: '#0b2a6b', icon: 'plane' };
    awning = M.awnings[1];
    b.add(box(0.15, 1.6, 1.0), 0x14c1b8, { pos: [-1.6, 0.95, 3.4] });
    b.add(box(0.12, 1.2, 0.8), 0xffffff, { pos: [-1.68, 1.05, 3.4] });
    personInto(b, -1.1, 0.15, -2.0, { shirt: 0x14c1b8, face: -PI / 2 });
  } else if (type === 'temple') {
    H = 4.2; wall = 0xfffaf0; trim = 0xffc928; awning = null; bays = 0;
    b.add(box(D, H, W), wall, { pos: [D / 2, H / 2, 0] });
    for (let i = 0; i < 3; i++) b.add(box(0.12, 2.6, 1.2), 0xb5282e, { pos: [-0.06, 1.6, -3.5 + i * 3.5] });
    thaiRoof(b, 0, H, W, D, 3);
    // golden chedi behind
    b.add(cyl(1.6, 2.2, 2.2, 16), 0xfff6e0, { pos: [5, H + 1.1, 0] });
    b.add(new THREE.ConeGeometry(1.5, 6, 16), 0xffc928, { pos: [5, H + 5.2, 0] });
    b.add(sph(0.3, 8, 6), 0xffc928, { pos: [5, H + 8.3, 0] });
    blade = null;
    sign = { key: 'temple', en: 'WAT SUAN', th: 'วัด', bg: '#b5282e', accent: '#ffd23f' };
    for (const z of [-5, 5]) { b.add(box(0.6, 1.6, 0.6), 0xfff6e0, { pos: [-0.4, 0.8, z] }); b.add(new THREE.ConeGeometry(0.35, 0.9, 8), 0xffc928, { pos: [-0.4, 2.05, z] }); }
  } else if (type === 'roti') {
    sign = { key: 'roti', en: 'BANANA ROTI', th: 'โรตีกล้วย', bg: '#ffc928', fg: '#6b3e1e', accent: '#ff6f91', icon: 'roti' };
    blade = { key: 'roti-b', en: 'ROTI', th: 'โรตี', bg: '#ff6f91', icon: 'roti' };
    stall(b, -1.7, -2.5, 0xe9eef5, 'roti');
    steam.push([-1.7, 1.3, -2.5]);
    vendorAt(-1.0, -2.5, 0xffc928);
  } else if (type === 'market') {
    H = 4.6; awning = null; bays = 2; wall = 0xf6d7b0;
    sign = { key: 'market', en: 'NIGHT MARKET', th: 'ตลาด', bg: '#e8343b', accent: '#ffd23f' };
    blade = null;
    for (const z of [-3.6, 0, 3.6]) {
      b.add(box(1.4, 0.8, 2.6), pick([0x8a5a2b, 0x6b3e1e]), { pos: [-1.6, 0.5, z] });
      for (let i = 0; i < 10; i++) b.add(sph(0.14, 6, 4), pick([0xffc928, 0x3ccf6e, 0xff6f91, 0xff922b, 0xe8343b]), { pos: [-1.6 + (rv() - 0.5) * 1.1, 0.98, z + (rv() - 0.5) * 2.2] });
      umbrella(b, -1.6, z, pick([0xff6f91, 0x14c1b8, 0xffc928, 0x1f4fd1]));
    }
    personInto(b, -0.6, 0.15, 1.8, { shirt: 0xffc928, face: -PI / 2 });
  } else if (type === 'cafe') {
    sign = { key: 'cafe', en: 'COCONUT CAFE', th: 'น้ำมะพร้าว', bg: '#2a7d4f', accent: '#ffe08a', icon: 'mango' };
    blade = { key: 'cafe-b', en: 'COCONUT', th: 'มะพร้าว', bg: '#3ccf6e', icon: 'mango' };
    b.add(box(1.0, 0.8, 1.4), 0x8a5a2b, { pos: [-1.7, 0.45, -2.5] });
    for (let i = 0; i < 8; i++) b.add(sph(0.2, 8, 6), 0x7bc043, { pos: [-1.7 + (rv() - 0.5) * 0.7, 0.95, -2.5 + (rv() - 0.5) * 1.1] });
    umbrella(b, -1.9, 2.6, 0x3ccf6e); stools(b, -2.4, 1.6);
  } else {
    // residential shophouse with laundry & plants
    awning = rv() < 0.5 ? awning : null;
    sign = rv() < 0.5 ? { key: 'pharm', en: 'PHARMACY', th: 'ร้านขายยา', bg: '#1d8a5c', accent: '#ffffff' } : null;
    blade = null;
    for (let i = 0; i < 5; i++) b.add(box(0.05, 0.5, 0.45), pick([0xffffff, 0xff6f91, 0x4dabf7, 0xffd43b]), { pos: [-0.6, 5.6, -3 + i * 0.55] });
    b.add(box(0.03, 0.03, 3.2), 0x666666, { pos: [-0.6, 5.88, -1.9] });
  }

  if (type !== 'temple') {
    b.add(box(D, H, W), wall, { pos: [D / 2, H / 2, 0] });
    b.add(box(0.25, 0.3, W + 0.1), trim, { pos: [-0.05, 3.45, 0] });
    if (bays) storefront(b, W, bays, trim === 0xffffff ? 0x8a8a8a : trim, gb);
    upperFloors(b, W, H, bays || 2, wall, trim, { balcony: type !== 'mart', shutters: rv() < 0.4 ? pick([0x2a7d4f, 0x1f4fd1, 0xb5582c]) : null }, gb);
    if (['massage', 'souvenir', 'roti', 'cafe', 'siam', 'home', 'padthai'].includes(type) && rv() < 0.55) hipRoof(b, W, H, D);
    else roofTop(b, W, H, trim);
    if (rv() < 0.45 && H > 8) bougainvillea(b, 0, H - 0.4, (rv() < 0.5 ? -1 : 1) * 4.6, 5 + Math.floor(rv() * 4));
  }

  const group = b.build(M.vc, { cast: false, receive: false });
  if (gb.parts.length) group.add(gb.build(M.shopGlow));
  if (sign) {
    const mat = signMat(sign.key, { ...sign, w: 768, h: 128 });
    b.tex = [];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W - 1.2, 0.85), mat);
    m.rotation.y = -PI / 2; m.position.set(-0.2, 2.95, 0);
    group.add(m);
  }
  if (blade) {
    const mat = signMat(blade.key, { ...blade, w: 384, h: 224 });
    const g = new THREE.PlaneGeometry(1.6, 0.95);
    for (const s of [1, -1]) {
      const m = new THREE.Mesh(g, mat);
      m.position.set(-1.0, 5.0, s * 0.03 + 3.2);
      if (s < 0) m.rotation.y = PI;
      group.add(m);
    }
    const br = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.07, 0.07), M.chrome);
    br.position.set(-0.95, 5.5, 3.2); group.add(br);
    if (['bar', 'guesthouse', 'tattoo', 'reggae', 'massage', 'insects', 'pancake'].includes(type)) {
      for (const s of [1, -1]) { const m2 = new THREE.Mesh(g, mat); m2.position.set(-1.0, 7.4, s * 0.03 - 3.4); if (s < 0) m2.rotation.y = PI; group.add(m2); }
    }
  }
  if (awning) {
    // horizontal strip (x: out from facade, z: along the street), tilted down toward the road
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, W - 0.6), awning);
    m.rotation.set(-PI / 2, 0, 0);
    m.position.set(-0.75, 0, 0);
    const pivot = new THREE.Group();
    pivot.add(m);
    pivot.rotation.z = 0.32; pivot.position.set(0, 2.62, 0);
    group.add(pivot);
  }
  group.userData = { type, steam, H };
  return group;
}

function stall(b, x, z, top, kind) {
  b.add(box(1.0, 0.85, 1.6), 0xc9d3dc, { pos: [x, 0.55, z] });
  b.add(box(1.05, 0.06, 1.65), top, { pos: [x, 1.0, z] });
  for (const dz of [-0.55, 0.55]) { b.add(cyl(0.12, 0.12, 0.08, 10), 0x222222, { pos: [x + 0.5, 0.12, z + dz], rot: [0, 0, PI / 2] }); }
  if (kind === 'mango') {
    for (let i = 0; i < 12; i++) b.add(sph(0.13, 8, 6), pick([0xffc928, 0xffb020, 0xa6d14a]), { pos: [x + (rv() - 0.5) * 0.7, 1.12, z + (rv() - 0.5) * 1.3], scale: [1, 1, 1.3] });
    b.add(box(0.8, 0.7, 0.05), 0xe8f6ff, { pos: [x, 1.4, z - 0.8] });
  } else if (kind === 'wok') {
    b.add(new THREE.SphereGeometry(0.4, 12, 6, 0, PI * 2, PI / 2, PI / 2), 0x333333, { pos: [x, 1.4, z] });
    b.add(box(0.9, 0.5, 0.05), 0xe8f6ff, { pos: [x - 0.0, 1.3, z + 0.8] });
  } else if (kind === 'roti') {
    b.add(cyl(0.38, 0.38, 0.05, 16), 0x333333, { pos: [x, 1.05, z] });
    b.add(cyl(0.3, 0.3, 0.02, 12), 0xf2c46d, { pos: [x, 1.09, z] });
  }
  umbrella(b, x, z, pick([0xff6f91, 0xffc928, 0x14c1b8, 0xe8343b]));
}
function umbrella(b, x, z, col) {
  b.add(cyl(0.035, 0.035, 2.4, 6), 0xdddddd, { pos: [x, 1.2, z] });
  b.add(new THREE.ConeGeometry(1.25, 0.55, 10, 1, true), col, { pos: [x, 2.55, z] });
  b.add(new THREE.ConeGeometry(1.27, 0.12, 10, 1, true), 0xffffff, { pos: [x, 2.3, z] });
}
function stools(b, x, z) {
  for (const [dx, dz] of [[0, 0], [0.5, 0.45], [-0.45, 0.5]]) b.add(cyl(0.18, 0.15, 0.45, 10), pick([0xe8343b, 0x1f4fd1, 0x14c1b8]), { pos: [x + dx, 0.37, z + dz] });
}

// ---------- street furniture (right side; mirrored with scale.x=-1 on the left) ----------
export function makeFurniture(variant, L, bare = false) {
  const b = new Builder();
  // utility pole at z=0 with tangled wires to the next pole (z=-L)
  b.add(cyl(0.14, 0.2, 9.2, 8), 0xb8b2a6, { pos: [4.0, 4.6, 0] });
  b.add(box(0.12, 0.12, 1.6), 0x777777, { pos: [4.0, 8.4, 0], rot: [0, PI / 2, 0] });
  b.add(box(0.12, 0.12, 1.2), 0x777777, { pos: [4.0, 7.8, 0], rot: [0, PI / 2, 0] });
  b.add(cyl(0.3, 0.3, 0.8, 10), 0x8a8f96, { pos: [4.35, 7.2, 0] });
  const wires = 4 + Math.floor(rv() * 3);
  for (let i = 0; i < wires; i++) {
    const y = 7.6 + i * 0.22 + rv() * 0.1, x = 3.6 + rv() * 0.8, sag = 0.5 + rv() * 0.9;
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, y, 0), new THREE.Vector3(x + (rv() - 0.5) * 0.4, y - sag * 2, -L / 2), new THREE.Vector3(x, y, -L));
    b.add(new THREE.TubeGeometry(curve, 10, 0.025, 4), 0x1d1d1d);
  }
  // a coil of cable on the pole
  b.add(new THREE.TorusGeometry(0.35, 0.05, 6, 12), 0x1d1d1d, { pos: [4.0, 6.7, 0.2], rot: [0, 0, PI / 2] });
  if (variant === 3) {
    for (let i = 0; i < 2; i++) {
      const y = 8.0 + i * 0.3;
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(4.0, y, 0), new THREE.Vector3(0, y - 1.4, -0.5), new THREE.Vector3(-4.0, y, -1));
      b.add(new THREE.TubeGeometry(curve, 12, 0.025, 4), 0x1d1d1d);
    }
  }
  const z2 = -L * 0.5 - rv() * 3;
  if (bare) { /* trees and planters come from the AI 3D props (World.setProps) */ if (variant === 2) { b.add(cyl(0.07, 0.1, 5.5, 8), 0x2f3a4a, { pos: [3.9, 2.75, z2] }); b.add(box(0.9, 0.08, 0.12), 0x2f3a4a, { pos: [3.5, 5.45, z2] }); b.add(sph(0.18, 8, 6), 0xfff4c2, { pos: [3.1, 5.3, z2] }); } }
  else if (variant === 0 || variant === 3) palm(b, 4.9, z2);
  else if (variant === 1) tree(b, 4.9, z2);
  else { // lamp + planters
    b.add(cyl(0.07, 0.1, 5.5, 8), 0x2f3a4a, { pos: [3.9, 2.75, z2] });
    b.add(box(0.9, 0.08, 0.12), 0x2f3a4a, { pos: [3.5, 5.45, z2] });
    b.add(sph(0.18, 8, 6), 0xfff4c2, { pos: [3.1, 5.3, z2] });
    for (const dz of [-3, 3]) { b.add(box(0.8, 0.5, 1.6), 0x9c6b3f, { pos: [5.6, 0.4, z2 + dz] }); for (let i = 0; i < 6; i++) b.add(sph(0.28, 8, 6), pick([0xff3fa4, 0xffc928, 0x3c9e55]), { pos: [5.6 + (rv() - 0.5) * 0.5, 0.8, z2 + dz + (rv() - 0.5) * 1.2] }); }
  }
  const g = b.build(M.vc, { cast: false });
  if (variant !== 2) {
    // string of paper lanterns across the street
    const lb = new Builder();
    const y0 = 8.6, curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(4.0, y0, -L * 0.35), new THREE.Vector3(0, y0 - 1.0, -L * 0.35), new THREE.Vector3(-4.0, y0, -L * 0.35));
    lb.add(new THREE.TubeGeometry(curve, 12, 0.02, 4), 0x1d1d1d);
    for (let i = 1; i < 10; i++) {
      const p = curve.getPoint(i / 10);
      const col = pick([0xff3b3b, 0xffc928, 0xff6f91, 0xff8a1f]);
      lb.add(sph(0.26, 10, 8), col, { pos: [p.x, p.y - 0.35, p.z], scale: [1, 1.25, 1] });
      lb.add(cyl(0.12, 0.12, 0.06, 8), 0xffc928, { pos: [p.x, p.y - 0.02, p.z] });
    }
    const lm = lb.build(M.lantern);
    g.add(lm);
  }
  if (variant === 2) {
    const sp = new THREE.Sprite(M.lampGlow); sp.position.set(3.1, 5.3, z2); sp.scale.set(3.2, 3.2, 1); g.add(sp);
  }
  if (variant === 1 || variant === 2) {
    const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 4.2, 6), M.chrome);
    fp.position.set(3.85, 2.1, -L * 0.2); g.add(fp);
    const flag = new THREE.Mesh(FLAG_GEO, M.flag);
    flag.position.set(3.85, 3.7, -L * 0.2 + 0.6); flag.rotation.y = -PI / 2; g.add(flag);
  }
  return g;
}
export const FLAG_GEO = new THREE.PlaneGeometry(1.2, 0.8, 8, 2);
FLAG_GEO.translate(0.6, 0, 0);
export const FLAG_BASE = FLAG_GEO.attributes.position.array.slice();

function palm(b, x, z) {
  let px = x, py = 0, pz = z;
  const lean = (rv() - 0.5) * 0.3;
  for (let i = 0; i < 7; i++) {
    b.add(cyl(0.2 - i * 0.012, 0.23 - i * 0.012, 1.15, 8), i % 2 ? 0x9b7448 : 0x8a6539, { pos: [px, py + 0.55, pz], rot: [0, 0, lean * i * 0.4] });
    py += 1.1; px -= lean * 1.1 * (i * 0.15);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2;
    const leaf = new THREE.ConeGeometry(0.42, 3.4, 4);
    leaf.translate(0, 1.7, 0);
    b.add(leaf, i % 2 ? 0x2e9e4f : 0x3cbf5e, { pos: [px, py, pz], rot: [0, a, 1.15 + rv() * 0.3], scale: [1, 1, 0.22] });
  }
  for (let i = 0; i < 4; i++) b.add(sph(0.17, 8, 6), 0x6b8e23, { pos: [px + (rv() - 0.5) * 0.4, py - 0.25, pz + (rv() - 0.5) * 0.4] });
}
function tree(b, x, z) {
  b.add(cyl(0.18, 0.28, 3.2, 8), 0x7a5230, { pos: [x, 1.6, z] });
  for (let i = 0; i < 6; i++) b.add(sph(1.0 + rv() * 0.5, 10, 8), pick([0x3c9e55, 0x2e8b4a, 0x4cb860]), { pos: [x + (rv() - 0.5) * 1.6, 3.6 + rv() * 1.2, z + (rv() - 0.5) * 1.8], jitter: 0.2 });
  for (let i = 0; i < 5; i++) b.add(sph(0.35, 8, 6), 0xff3fa4, { pos: [x + (rv() - 0.5) * 2, 3.4 + rv() * 1.8, z + (rv() - 0.5) * 2] });
}

// ---------- painted facade buildings (AI-painted storefront art on a 3D shell) ----------
export const FACADES = [
  { key: 'bar', wall: 0xd9894a, glow: 0.9 },
  { key: 'guesthouse', wall: 0x9fc79a, glow: 0.6 },
  { key: 'massage', wall: 0x7d3fa0, glow: 0.8 },
  { key: 'padthai', wall: 0xf2b13a, glow: 0.7 },
  { key: 'siam', wall: 0xf4f6f8, glow: 0.6 },
  { key: 'tattoo', wall: 0x3a8f8a, glow: 0.8 },
];
M.facadeMats = {};
export const CITY_FACADES = {
  // Bangkok khlong: stilt houses and canal shops along the water
  bkksea: [
    { key: 'cn_stilt', wall: 0x6b4a2e, glow: 0.8, water: 1 }, { key: 'cn_shop', wall: 0x7a5232, glow: 0.9, water: 1 }, { key: 'cn_temple', wall: 0xf2e8dc, glow: 0.7, water: 1 },
    { key: 'cn_turq', wall: 0x2f8f8a, glow: 0.8, water: 1 }, { key: 'cn_noodle', wall: 0x5c3d24, glow: 0.9, water: 1 },
  ],
  cnx: [
    { key: 'cm_coffee', wall: 0x6b4a2e, glow: 0.7 }, { key: 'cm_khaosoi', wall: 0xe8dcc2, glow: 0.7 },
    { key: 'cm_umbrella', wall: 0x7a4a2a, glow: 0.8 }, { key: 'cm_guesthouse', wall: 0x5c3d24, glow: 0.6 },
    { key: 'cm_temple', wall: 0xf2efe8, glow: 0.6 }, { key: 'cm_bazaar', wall: 0x8a3a24, glow: 0.9 },
  ],
  pty: [
    { key: 'py_muaythai', wall: 0xa02a2a, glow: 0.9 }, { key: 'py_seafood', wall: 0x2a5ab0, glow: 0.8 },
    { key: 'py_music', wall: 0x5a2a8a, glow: 1.0 }, { key: 'py_icebar', wall: 0x6ac0e0, glow: 0.9 },
    { key: 'py_souvenir', wall: 0xe0b030, glow: 0.8 }, { key: 'py_food', wall: 0xe07a2a, glow: 0.8 },
  ],
  kpg: [
    { key: 'pg_bucket', wall: 0x1a1a2a, glow: 1.0 }, { key: 'pg_neon', wall: 0x3a1a6a, glow: 1.0 },
    { key: 'pg_pizza', wall: 0xd07a3a, glow: 0.8 }, { key: 'pg_tattoo', wall: 0x4a1a5a, glow: 0.8 },
    { key: 'pg_smoothie', wall: 0x5ac0a0, glow: 0.8 }, { key: 'pg_fire', wall: 0x8a3a1a, glow: 0.9 },
  ],
  usm: [
    { key: 'sm_coconut', wall: 0x3f8f3a, glow: 0.8 }, { key: 'sm_seafood', wall: 0x1f4f9a, glow: 0.8 },
    { key: 'sm_beachbar', wall: 0xb8864a, glow: 0.9 }, { key: 'sm_dive', wall: 0x1fb0c0, glow: 0.8 },
    { key: 'sm_massage', wall: 0xb08ac8, glow: 0.7 }, { key: 'sm_icecream', wall: 0xf3c2a8, glow: 0.8 },
  ],
  hkt: [
    { key: 'pk_seafood', wall: 0x2a4f8a, glow: 0.8 }, { key: 'pk_smoothie', wall: 0xd44a8a, glow: 0.9 },
    { key: 'pk_beach', wall: 0xf0e4c8, glow: 0.8 }, { key: 'pk_muaythai', wall: 0x8a2a2a, glow: 0.8 },
    { key: 'pk_dive', wall: 0x2a6fb0, glow: 0.9 }, { key: 'pk_oldtown', wall: 0xf2b8c8, glow: 0.7 },
  ],
};
export function setFacadeTexture(key, tex) {
  M.facadeMats[key] = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.08 });
}
export function makeFacadeBuilding(f) {
  const W = 12, H = W * 688 / 1024, D = 7;
  const b = new Builder();
  b.add(box(D, H, W), f.wall, { pos: [D / 2, H / 2, 0] });
  b.add(box(D + 0.4, 0.5, W + 0.3), 0xf6efe0, { pos: [D / 2 - 0.2, H + 0.2, 0] });
  if (rv() < 0.6) { // tiled Thai roof above the parapet for a richer skyline
    const g = new THREE.ConeGeometry(1, 1, 4, 1); g.rotateY(PI / 4);
    b.add(g, pick([0xc8452c, 0xd8582f, 0x2a7d4f]), { pos: [D / 2 + 0.4, H + 1.6, 0], scale: [D * 0.7, 2.6, W * 0.72] });
  }
  // a few real 3D props on the pavement in front of the painting add depth
  if (!f.water) for (const z of [-5.2, 5.2]) { b.add(cyl(0.3, 0.24, 0.5, 10), 0xb5582c, { pos: [-0.45, 0.25, z] }); b.add(sph(0.5, 10, 8), rv() < 0.5 ? 0x3c9e55 : 0xff4fa3, { pos: [-0.45, 0.85, z], jitter: 0.25 }); }
  if (f.key === 'bar' || f.key === 'padthai') stools(b, -1.6, (rv() - 0.5) * 4);
  const group = b.build(M.vc);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), M.facadeMats[f.key]);
  face.rotation.y = -PI / 2; face.position.set(-0.02, H / 2, 0);
  group.add(face);
  group.userData = { type: f.key, steam: f.key === 'padthai' ? [[-0.6, 2.4, 2.5]] : [], H, facade: true };
  return group;
}

// ---------- street gate (start banner and finish line) ----------
export const GATE_TEXT = { en: 'KHAO SAN ROAD', th: 'ถนนข้าวสาร' };
// an overpass that spans the whole street: driving under it is fine, flying off a ramp into it is not
export function makeBridge(city) {
  const S = {
    bkk: { deck: 0xd6d2ca, side: 0xbfb9ae, stripe: 0x2bb24c, rail: 0x8a939e, pillar: 0xcfc9bf, text: 'SKY TRAIN' },
    cnx: { deck: 0x8a5a2e, side: 0x6b4423, stripe: 0xc0392b, rail: 0x5a3a1a, pillar: 0x7a4f2a, text: 'THA PHAE WALK' },
    pty: { deck: 0x30284a, side: 0x241e3a, stripe: 0xb06aff, rail: 0xffc928, pillar: 0x30284a, text: 'WALKING STREET' },
    kpg: { deck: 0x2a2a3a, side: 0x1f1f2c, stripe: 0xff3fd0, rail: 0x3fffd0, pillar: 0x2a2a3a, text: 'HAAD RIN · FULL MOON' },
    usm: { deck: 0xe8d6b0, side: 0xd4c098, stripe: 0xff7a59, rail: 0x8a5a2e, pillar: 0xe0cfa6, text: 'CHAWENG BEACH' },
    hkt: { deck: 0xf2f2ee, side: 0xe4e4de, stripe: 0x14c1b8, rail: 0x14c1b8, pillar: 0xe9e9e4, text: 'PATONG BEACH →' },
    forest: { deck: 0x6b4a2c, side: 0x5a3c22, stripe: 0x3f7a2e, rail: 0xc8a878, pillar: 0x5e4630, text: '' },
    hktsea: { deck: 0x9a6a3c, side: 0x7a5230, stripe: 0x14c1b8, rail: 0xf2e2c0, pillar: 0x6b4a2c, text: 'PHANG NGA BAY' },
  }[city] || null;
  const st = S || { deck: 0xd6d2ca, side: 0xbfb9ae, stripe: 0x2bb24c, rail: 0x8a939e, pillar: 0xcfc9bf, text: 'SKY TRAIN' };
  const g = new THREE.Group(), b = new Builder();
  const Y = 3.55, W = 17, D = 2.6, TH = 0.85; // deck underside at 3.55 m: a vehicle on the road passes, a flying one does not
  b.add(box(W, TH, D), st.deck, { pos: [0, Y + TH / 2, 0] });
  for (const sz of [-1, 1]) {
    b.add(box(W, 0.2, 0.08), st.stripe, { pos: [0, Y + TH * 0.78, sz * (D / 2 + 0.04)] });
    b.add(box(W, 0.12, 0.12), st.rail, { pos: [0, Y + TH + 1.0, sz * (D / 2 - 0.1)] });
    for (let x = -W / 2 + 0.5; x <= W / 2 - 0.4; x += 1.1) b.add(box(0.07, 1.0, 0.07), st.rail, { pos: [x, Y + TH + 0.5, sz * (D / 2 - 0.1)] });
  }
  for (const sx of [-1, 1]) {
    b.add(cyl(0.55, 0.65, Y, 14), st.pillar, { pos: [sx * 6.4, Y / 2, 0] });
    b.add(box(1.8, 0.5, D + 0.3), st.side, { pos: [sx * 6.4, Y - 0.1, 0] });
  }
  if (city === 'forest') { // a canopy walkway: thatch over it, vines hanging from the deck and the trunks
    b.add(box(W - 1, 0.18, D + 1.2), 0xb08a4a, { pos: [0, Y + TH + 2.0, 0] });
    for (const x of [-6.5, -2.2, 2.2, 6.5]) b.add(box(0.16, 1.1, 0.16), 0x5a3c22, { pos: [x, Y + TH + 1.5, D / 2 - 0.1] });
    for (let x = -7.6; x <= 7.6; x += 0.9) { const L = 0.5 + ((x * 7.3) % 1 + 1) % 1 * 1.6; b.add(box(0.06, L, 0.06), 0x3f8a2e, { pos: [x, Y - L / 2, D / 2 * ((Math.round(x * 3) % 2) ? 1 : -1)] }); }
    for (const sx of [-1, 1]) for (let k = 0; k < 6; k++) b.add(box(0.08, 1.6, 0.08), 0x4a9a32, { pos: [sx * (6.4 + (k % 3 - 1) * 0.45), 1.2 + k * 0.4, (k % 2 ? 0.7 : -0.7)] });
  }
  if (city === 'cnx') { // a small Lanna roof over the footbridge
    b.add(box(W - 2, 0.12, D + 0.8), 0xa0392b, { pos: [0, Y + TH + 2.0, 0] });
    for (const x of [-6.5, -2.2, 2.2, 6.5]) b.add(box(0.14, 1.0, 0.14), st.rail, { pos: [x, Y + TH + 1.5, D / 2 - 0.1] });
  }
  if (city === 'bkk') { // a sky train passing on top
    b.add(rbox(12, 1.7, 2.1, 0.3), 0xf4f6f8, { pos: [1.5, Y + TH + 0.95, 0] });
    b.add(box(12.05, 0.45, 2.12), 0x2bb24c, { pos: [1.5, Y + TH + 0.55, 0] });
    for (let x = -3.6; x <= 6.6; x += 1.4) b.add(box(0.9, 0.55, 2.14), 0x22303c, { pos: [x, Y + TH + 1.25, 0] });
  }
  g.add(b.build(M.vcGloss, { cast: true }));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.62), new THREE.MeshStandardMaterial({ map: T.labelTexture(st.text, '#ffffff', '#0b2a6b', 512, 76), emissive: 0xffffff, emissiveIntensity: 0.25 }));
  sign.material.emissiveMap = sign.material.map;
  sign.position.set(0, Y + TH * 0.42, D / 2 + 0.1); if (st.text) g.add(sign);
  // a bright colour band on both faces so the bridge pops out of any sky, day or night
  const bandM = new THREE.MeshStandardMaterial({ color: st.stripe, emissive: st.stripe, emissiveIntensity: 0.55, roughness: 0.5 });
  for (const sz of [-1, 1]) { const bm = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.3), bandM); bm.position.set(0, Y + TH * 0.8, sz * (D / 2 + 0.1)); if (sz < 0) bm.rotation.y = Math.PI; g.add(bm); }
  // low-clearance warning: yellow-black hazard band along the underside edge, like a real height bar
  const hz = new THREE.MeshStandardMaterial({ map: M.chevron.map.clone(), emissive: 0xffc928, emissiveIntensity: 0.18, roughness: 0.6 });
  hz.map.wrapS = THREE.RepeatWrapping; hz.map.repeat.set(9, 1); hz.map.needsUpdate = true;
  const band = new THREE.Mesh(new THREE.PlaneGeometry(W - 3.6, 0.34), hz); band.position.set(0, Y + 0.17, D / 2 + 0.09); g.add(band);
  for (const sx of [-1, 1]) { // blinking amber lamps at both ends of the beam (they read in daylight as amber, glow at night)
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffa000, toneMapped: false }));
    lamp.position.set(sx * 5.4, Y + 0.2, D / 2 + 0.2); g.add(lamp); (g.userData.lamps = g.userData.lamps || []).push(lamp);
  }
  return g;
}
export function makeGate(finish) {
  const g = new THREE.Group();
  const b = new Builder();
  for (const sx of [-1, 1]) {
    b.add(rbox(0.7, 7.5, 0.7, 0.12), 0xb5282e, { pos: [sx * 4.3, 3.75, 0] });
    b.add(rbox(1.0, 0.5, 1.0, 0.1), 0xffc928, { pos: [sx * 4.3, 0.25, 0] });
    b.add(new THREE.ConeGeometry(0.5, 1.2, 8), 0xffc928, { pos: [sx * 4.3, 8.1, 0] });
  }
  b.add(rbox(9.6, 0.5, 0.6, 0.1), 0xffc928, { pos: [0, 7.3, 0] });
  g.add(b.build(M.vcGloss, { cast: true }));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.5), new THREE.MeshStandardMaterial({ map: T.signTexture({ en: finish ? 'FINISH · ' + GATE_TEXT.en : GATE_TEXT.en, th: GATE_TEXT.th, bg: '#b5282e', accent: '#ffd23f', w: 1024, h: 200 }), emissive: 0xffffff, emissiveIntensity: 0.25 }));
  sign.material.emissiveMap = sign.material.map;
  sign.position.set(0, 6.3, 0.32); g.add(sign);
  if (finish) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 16, j * 16, 16, 16); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const line = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 0.9), new THREE.MeshStandardMaterial({ map: t }));
    line.rotation.x = -PI / 2; line.position.y = 0.03; g.add(line);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 0.6), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide }));
    banner.position.set(0, 5.2, 0.3); g.add(banner);
  }
  return g;
}

// ---------- mid-ground towers ----------
export function makeTower() {
  const b = new Builder();
  const w = 5 + rv() * 5, d = 5 + rv() * 5, h = 16 + rv() * 26;
  const col = pick([0xe9e4d8, 0xd5e3ef, 0xf3d9c2, 0xcfe8e2, 0xe8d7f0, 0xf6efc9]);
  b.add(box(w, h, d), col, { pos: [0, h / 2, 0] });
  for (let y = 3; y < h - 1; y += 2.4) b.add(box(w + 0.08, 0.9, d + 0.08), 0x7e9bbd, { pos: [0, y, 0], jitter: 0.15 });
  if (rv() < 0.5) { b.add(box(w * 0.6, 2.5, d * 0.6), col, { pos: [0, h + 1.25, 0] }); }
  if (rv() < 0.3) b.add(cyl(0.08, 0.08, 6, 4), 0xdddddd, { pos: [0, h + 3, 0] });
  return b.build(M.vcFar);
}

// ---------- BTS skytrain viaduct ----------
export function makeViaduct(L, withPillar) {
  const b = new Builder();
  b.add(box(3.6, 0.9, L + 0.02), 0xd9d4c8, { pos: [0, 10, -L / 2] });
  b.add(box(0.25, 0.7, L + 0.02), 0xbfb8aa, { pos: [-1.7, 10.75, -L / 2] });
  b.add(box(0.25, 0.7, L + 0.02), 0xbfb8aa, { pos: [1.7, 10.75, -L / 2] });
  b.add(box(3.4, 0.15, L), 0x6b6f78, { pos: [0, 10.5, -L / 2] });
  if (withPillar) {
    b.add(cyl(0.6, 0.7, 9.6, 12), 0xd9d4c8, { pos: [-1.4, 4.8, -2] });
    b.add(box(4.2, 0.8, 1.6), 0xd9d4c8, { pos: [-0.2, 9.4, -2] });
  }
  return b.build(M.vc);
}
export function makeTrain() {
  const g = new THREE.Group();
  const b = new Builder();
  for (let i = 0; i < 3; i++) {
    const z = -i * 7.2;
    b.add(rbox(2.6, 2.7, 7.0, 0.35, 3), 0xf4f6f8, { pos: [0, 0, z] });
    b.add(box(2.64, 0.35, 6.6), 0x14a37f, { pos: [0, -0.55, z] });
    b.add(box(2.64, 0.12, 6.6), 0x1f4fd1, { pos: [0, -0.3, z] });
    b.add(box(2.66, 0.85, 6.2), 0x2a3f5f, { pos: [0, 0.45, z] });
  }
  b.add(rbox(2.4, 1.6, 0.4, 0.2), 0x2a3f5f, { pos: [0, 0.5, 3.55] });
  b.add(rbox(2.4, 1.6, 0.4, 0.2), 0x2a3f5f, { pos: [0, 0.5, -17.95] });
  g.add(b.build(M.vcGloss));
  return g;
}

// ---------- backdrop landmark: golden prang on the horizon ----------
export function makeLandmark() {
  const b = new Builder();
  const gold = 0xf2c14e, white = 0xfdf4e3;
  b.add(box(30, 4, 14), white, { pos: [0, 2, 0] });
  b.add(cyl(7, 9, 6, 16), white, { pos: [0, 7, 0] });
  let y = 10, r = 6.2;
  for (let i = 0; i < 6; i++) {
    b.add(cyl(r * 0.85, r, 3.2, 16), i % 2 ? gold : 0xffd77a, { pos: [0, y + 1.6, 0] });
    y += 3.2; r *= 0.78;
  }
  b.add(new THREE.ConeGeometry(r * 1.1, 14, 16), gold, { pos: [0, y + 7, 0] });
  for (const s of [-1, 1]) {
    b.add(cyl(2.2, 3, 8, 12), white, { pos: [s * 15, 4, 2] });
    b.add(new THREE.ConeGeometry(2.2, 12, 12), gold, { pos: [s * 15, 14, 2] });
    // tiered temple roofs on both sides
    const sh = new THREE.Shape(); sh.moveTo(-6, 0); sh.lineTo(6, 0); sh.lineTo(0, 4); sh.closePath();
    const rg = new THREE.ExtrudeGeometry(sh, { depth: 8, bevelEnabled: false }); rg.translate(0, 0, -4);
    b.add(rg, 0xd8432f, { pos: [s * 9, 4, 6], rot: [0, PI / 2, 0] });
  }
  const m = b.build(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, emissive: 0x3a2a10, emissiveIntensity: 0.25 }));
  return m;
}

// ---------- the hero tuk-tuk ----------
export function makeTukTuk({ body = 0x1f4fd1, accent = 0xff8a1f, trim = 0xffc928, driver = true, hero = true, roofCol } = {}) {
  const root = new THREE.Group();
  const chassis = new THREE.Group(); root.add(chassis);
  const b = new Builder();
  const chrome = 0xe8edf3;
  // under-frame
  b.add(rbox(1.3, 0.24, 2.7, 0.08), 0x262a33, { pos: [0, 0.44, 0.0] });
  // rear passenger tub: chunky and rounded like the reference art
  b.add(rbox(1.78, 0.74, 1.45, 0.22, 4), body, { pos: [0, 0.86, 0.55] });
  b.add(rbox(1.82, 0.13, 1.42, 0.06), trim, { pos: [0, 1.12, 0.55] });
  b.add(rbox(1.82, 0.1, 1.42, 0.05), accent, { pos: [0, 0.98, 0.55] });
  b.add(rbox(1.84, 0.06, 1.48, 0.03), trim, { pos: [0, 1.26, 0.55] });
  // rear face panel + chrome bumper
  b.add(rbox(1.6, 0.42, 0.08, 0.04), 0x16318f, { pos: [0, 0.78, 1.28] });
  b.add(rbox(1.7, 0.16, 0.2, 0.08), chrome, { pos: [0, 0.5, 1.33] });
  for (const sx of [-1, 1]) b.add(rbox(0.36, 0.3, 0.08, 0.05), chrome, { pos: [sx * 0.6, 0.86, 1.3] });
  // cockpit + nose
  b.add(rbox(1.08, 0.66, 1.0, 0.2, 3), body, { pos: [0, 0.86, -0.62] });
  b.add(rbox(0.7, 0.8, 0.6, 0.24, 3), body, { pos: [0, 0.95, -1.28] });
  b.add(rbox(0.72, 0.14, 0.56, 0.05), trim, { pos: [0, 1.12, -1.28] });
  b.add(cyl(0.15, 0.15, 0.1, 16), 0xfff6c8, { pos: [0, 1.05, -1.58], rot: [PI / 2, 0, 0] });
  b.add(cyl(0.04, 0.04, 0.8, 6), chrome, { pos: [0.13, 0.55, -1.45] });
  b.add(cyl(0.04, 0.04, 0.8, 6), chrome, { pos: [-0.13, 0.55, -1.45] });
  b.add(rbox(0.62, 0.16, 0.5, 0.06), 0x3a2a2a, { pos: [0, 1.22, -0.48] });
  b.add(cyl(0.03, 0.03, 0.95, 6), chrome, { pos: [0, 1.5, -1.05], rot: [0, 0, PI / 2] });
  for (const sx of [-1, 1]) b.add(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 16, 1, true, 0, PI), body, { pos: [sx * 0.74, 0.38, 0.78], rot: [0, 0, PI / 2] });
  b.add(cyl(0.06, 0.07, 0.32, 8), 0x8a929c, { pos: [0.48, 0.42, 1.38], rot: [PI / 2, 0, 0] });
  const body1 = b.build(M.vcGloss, { cast: true });
  chassis.add(body1);

  // chrome cage behind the passenger bench + canopy posts
  const rails = new Builder();
  for (const y of [1.36, 1.6, 1.84]) rails.add(cyl(0.035, 0.035, 1.62, 8), 0xffffff, { pos: [0, y, 1.24], rot: [0, 0, PI / 2] });
  for (const x of [-0.78, -0.39, 0, 0.39, 0.78]) rails.add(cyl(0.03, 0.03, 0.6, 6), 0xffffff, { pos: [x, 1.58, 1.24] });
  for (const [x, z] of [[-0.84, 1.24], [0.84, 1.24], [-0.7, -0.85], [0.7, -0.85]]) rails.add(cyl(0.04, 0.04, 1.45, 8), 0xffffff, { pos: [x, 1.95, z] });
  chassis.add(rails.build(M.chrome));

  // canopy: tall, glossy, with yellow piping (reference look) and a roof light
  const roofMat = roofCol ? new THREE.MeshStandardMaterial({ color: roofCol, roughness: 0.3, side: THREE.DoubleSide }) : M.canopy;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 2.75, 24, 1, true, -0.95, 1.9), roofMat);
  roof.rotation.x = -PI / 2; roof.position.set(0, 1.5, 0.15);
  roof.castShadow = true;
  chassis.add(roof);
  const tb = new Builder();
  for (const z of [1.52, -1.22]) tb.add(new THREE.TorusGeometry(1.13, 0.055, 6, 24, 1.9), trim, { pos: [0, 1.5, z], rot: [0, 0, PI / 2 - 0.95] });
  for (const sx of [-1, 1]) tb.add(cyl(0.05, 0.05, 2.75, 6), trim, { pos: [sx * 1.13 * Math.sin(0.95), 1.5 + 1.13 * Math.cos(0.95), 0.15], rot: [PI / 2, 0, 0] });
  tb.add(rbox(0.5, 0.2, 0.3, 0.06), 0xffd84a, { pos: [0, 2.7, -0.95] });
  chassis.add(tb.build(M.vcGloss));
  if (hero) {
    const val = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.26), M.siam);
    val.position.set(0, 2.38, 1.5); val.rotation.x = -0.2;
    chassis.add(val);
  }
  // passenger bench: big patterned cushions facing the camera
  const seatBack = new THREE.Mesh(rbox(1.5, 0.52, 0.26, 0.11, 3), M.seat);
  seatBack.position.set(0, 1.45, 1.02); chassis.add(seatBack);
  for (const sx of [-1, 1]) { const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 14).rotateX(PI / 2), M.seat); bol.position.set(sx * 0.66, 1.45, 1.06); bol.rotation.z = PI / 2; chassis.add(bol); }
  const seat = new THREE.Mesh(rbox(1.5, 0.18, 0.55, 0.07), M.seat);
  seat.position.set(0, 1.24, 0.72); chassis.add(seat);
  // big tail lights (own material so brakes glow)
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff1a1a, emissiveIntensity: 0.6, roughness: 0.25 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xffa31a, emissive: 0xff8c00, emissiveIntensity: 0.35, roughness: 0.25 });
  for (const s of [-1, 1]) {
    const l = new THREE.Mesh(rbox(0.3, 0.2, 0.06, 0.04), lightMat); l.position.set(s * 0.6, 0.9, 1.35); chassis.add(l);
    const am = new THREE.Mesh(rbox(0.3, 0.07, 0.06, 0.03), amberMat); am.position.set(s * 0.6, 0.76, 1.35); chassis.add(am);
  }
  if (hero) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.22), M.plate);
    plate.position.set(0, 0.74, 1.335); chassis.add(plate);
  }
  // wheels
  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 20); wheelGeo.rotateZ(PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.26, 12); hubGeo.rotateZ(PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.27, 0.05, 0.32);
  for (const [x, z] of [[-0.74, 0.78], [0.74, 0.78], [0, -1.42]]) {
    const w = new THREE.Group();
    const t = new THREE.Mesh(wheelGeo, M.tire); t.castShadow = true; w.add(t);
    w.add(new THREE.Mesh(hubGeo, M.chrome));
    w.add(new THREE.Mesh(spokeGeo, M.chrome));
    w.position.set(x, 0.36, z); root.add(w); wheels.push(w);
  }
  // driver: tourist in a floral shirt, backpack, sunglasses pushed up
  let driverG = null;
  if (driver) {
    driverG = new THREE.Group();
    const db = new Builder();
    const skin = 0xf2c39b, hairC = 0x6b3e1e;
    db.add(sph(0.25, 16, 12), skin, { pos: [0, 2.08, -0.42] });
    db.add(sph(0.265, 16, 10), hairC, { pos: [0, 2.14, -0.38], scale: [1, 0.85, 1.05] });
    for (let i = 0; i < 7; i++) db.add(new THREE.ConeGeometry(0.08, 0.2, 6), hairC, { pos: [(i - 3) * 0.07, 2.34, -0.32 + (i % 2) * 0.06], rot: [0.6, 0, (i - 3) * 0.2] });
    for (const sx of [-1, 1]) { db.add(sph(0.065, 8, 6), skin, { pos: [sx * 0.25, 2.06, -0.42] }); db.add(sph(0.085, 10, 8), 0x14141a, { pos: [sx * 0.1, 2.34, -0.55], scale: [1, 0.7, 0.4] }); }
    db.add(box(0.06, 0.02, 0.02), 0x14141a, { pos: [0, 2.35, -0.56] });
    db.add(cyl(0.09, 0.09, 0.14, 8), skin, { pos: [0, 1.86, -0.42] });
    for (const s of [-1, 1]) db.add(new THREE.CapsuleGeometry(0.075, 0.42, 3, 8), skin, { pos: [s * 0.33, 1.58, -0.72], rot: [1.0, 0, -s * 0.15] });
    db.add(rbox(0.5, 0.56, 0.26, 0.1), 0xc9964d, { pos: [0, 1.6, -0.18] });
    db.add(rbox(0.38, 0.22, 0.08, 0.05), 0xa87a35, { pos: [0, 1.46, -0.04] });
    db.add(rbox(0.4, 0.08, 0.27, 0.03), 0x8a5a22, { pos: [0, 1.84, -0.18] });
    for (const s of [-1, 1]) db.add(rbox(0.07, 0.6, 0.04, 0.02), 0x6b4a22, { pos: [s * 0.17, 1.62, -0.3] });
    driverG.add(db.build(M.vc, { cast: true }));
    const torso = new THREE.Mesh(rbox(0.62, 0.62, 0.38, 0.15, 3), M.shirt);
    torso.position.set(0, 1.6, -0.45); torso.castShadow = true; driverG.add(torso);
    for (const s of [-1, 1]) {
      const sl = new THREE.Mesh(rbox(0.2, 0.24, 0.22, 0.07), M.shirt);
      sl.position.set(s * 0.37, 1.76, -0.48); driverG.add(sl);
    }
    chassis.add(driverG);
  }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.6), M.shadow);
  shadow.rotation.x = -PI / 2; shadow.position.y = 0.03;
  root.add(shadow);
  root.userData = { chassis, wheels, lightMat, shadow, driver: driverG, roof };
  return root;
}

// ---------- obstacles ----------
// Each returns { group, h (collision height), hw (half width), hd (half depth), low (jumpable) }
const OB = {};
function vehicleWheels(b, xs, zs, r = 0.36) {
  for (const x of xs) for (const z of zs) b.add(cyl(r, r, 0.26, 14), 0x1d1f24, { pos: [x, r, z], rot: [0, 0, PI / 2] });
}
OB.taxi = () => {
  const b = new Builder();
  const green = 0x1fae5b, yellow = 0xffd62e;
  b.add(rbox(1.75, 0.7, 3.9, 0.2, 3), green, { pos: [0, 0.75, 0] });
  b.add(rbox(1.6, 0.62, 2.2, 0.22, 3), yellow, { pos: [0, 1.38, 0.15] });
  b.add(rbox(1.62, 0.44, 2.0, 0.14), 0x24384f, { pos: [0, 1.42, 0.15] });
  b.add(rbox(1.78, 0.12, 0.2, 0.05), 0xd9dde3, { pos: [0, 0.5, 1.95] });
  b.add(rbox(1.78, 0.12, 0.2, 0.05), 0xd9dde3, { pos: [0, 0.5, -1.95] });
  vehicleWheels(b, [-0.8, 0.8], [-1.25, 1.25]);
  const g = b.build(M.vcGloss, { cast: true });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.24, 0.32), [M.taxiSign, M.taxiSign, M.taxiSign, M.taxiSign, M.taxiSign, M.taxiSign]);
  sign.position.set(0, 1.84, 0.1); g.add(sign);
  addTailLights(g, 0.66, 0.85, 1.96, 0.3);
  return { group: g, h: 2.0, hw: 0.88, hd: 1.95, low: false };
};
function addTailLights(g, x, y, z, w = 0.25) {
  const tl = new THREE.MeshStandardMaterial({ color: 0xff3030, emissive: 0xff0000, emissiveIntensity: 0.7 });
  const ind = new THREE.MeshStandardMaterial({ color: 0xffa31a, emissive: 0xff8c00, emissiveIntensity: 0.15 });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.06), tl); m.position.set(s * x, y, z); g.add(m);
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.07), ind); a.position.set(s * (x + w / 2 + 0.06), y, z); a.userData.side = s; g.add(a);
  }
  g.userData.indicator = ind;
}
OB.tuktuk = () => {
  const t = makeTukTuk({ body: pick([0xe8343b, 0xff7a1a, 0x9b4dff]), accent: 0xffc928, trim: 0xffffff, hero: false, driver: true, roofCol: pick([0x2a7d4f, 0xe8343b, 0x1d1d1d]) });
  t.userData.indicator = null;
  return { group: t, h: 2.7, hw: 0.88, hd: 1.45, low: false, isTuk: true };
};
OB.scooter = () => {
  const b = new Builder();
  b.add(rbox(0.45, 0.4, 1.4, 0.15), pick([0xe8343b, 0xffffff, 0x1f4fd1]), { pos: [0, 0.6, 0] });
  b.add(rbox(0.4, 0.5, 0.35, 0.12), 0xe8343b, { pos: [0, 0.95, -0.55] });
  b.add(cyl(0.03, 0.03, 0.6, 6), 0xcccccc, { pos: [0, 1.25, -0.7], rot: [0, 0, PI / 2] });
  b.add(cyl(0.28, 0.28, 0.14, 12), 0x1d1f24, { pos: [0, 0.28, -0.6], rot: [0, 0, PI / 2] });
  b.add(cyl(0.28, 0.28, 0.14, 12), 0x1d1f24, { pos: [0, 0.28, 0.6], rot: [0, 0, PI / 2] });
  personInto(b, 0, 0.35, 0.05, { shirt: pick([0xff7a1a, 0x14c1b8, 0x3ccf6e]), face: PI, hat: null });
  b.add(sph(0.25, 12, 8), pick([0xffffff, 0xffc928, 0xe8343b]), { pos: [0, 2.0, 0.05], scale: [1, 0.9, 1.1] });
  const g = b.build(M.vcGloss, { cast: true });
  addTailLights(g, 0.12, 0.75, 0.72, 0.16);
  return { group: g, h: 2.2, hw: 0.55, hd: 0.85, low: false };
};
// a person walking on the beach (dressed with an animated pedestrian model in game.js)
OB.beachped = () => {
  const b = new Builder(); personInto(b, 0, 0, 0, { shirt: pick([0xff7a1a, 0x14c1b8, 0xff6f91]), face: PI });
  return { group: b.build(M.vc, { cast: true }), h: 1.9, hw: 0.42, hd: 0.38, low: false };
};
OB.bus = () => {
  const b = new Builder();
  b.add(rbox(2.0, 2.4, 8.8, 0.3, 3), 0x1f4fd1, { pos: [0, 1.6, 0] });
  b.add(box(2.04, 0.8, 8.4), 0xfff1d8, { pos: [0, 2.2, 0] });
  b.add(box(2.06, 0.6, 8.2), 0x2a3f5f, { pos: [0, 2.2, 0] });
  b.add(box(1.7, 0.9, 0.06), 0x2a3f5f, { pos: [0, 2.2, 4.41] });
  b.add(box(1.8, 0.35, 0.06), 0xffc928, { pos: [0, 3.0, 4.41] });
  vehicleWheels(b, [-0.95, 0.95], [-3, 3], 0.48);
  const g = b.build(M.vcGloss, { cast: true });
  const lbl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.3), new THREE.MeshStandardMaterial({ map: T.labelTexture('CITY BUS 8', '#ffc928', '#1b1b1b', 256, 52) }));
  lbl.position.set(0, 3.0, 4.45); g.add(lbl);
  addTailLights(g, 0.8, 0.9, 4.42, 0.3);
  return { group: g, h: 2.9, hw: 1.0, hd: 4.4, low: false };
};
OB.cart = () => {
  const b = new Builder();
  stall(b, 0, 0, 0xe9eef5, pick(['mango', 'wok', 'roti']));
  const g = b.build(M.vc, { cast: true });
  g.rotation.y = PI / 2;
  const wrap = new THREE.Group(); wrap.add(g);
  return { group: wrap, h: 2.6, hw: 0.9, hd: 0.7, low: false };
};
// street vendor pushing a vegetable / fruit cart across the lane, straw hat and all
OB.vendor = () => {
  const b = new Builder();
  b.add(box(1.5, 0.45, 1.0), 0xa0683a, { pos: [0, 0.85, -0.2] });
  for (const z of [-0.68, 0.28]) b.add(box(1.52, 0.08, 0.06), 0x7a4e26, { pos: [0, 1.1, z] });
  for (const sx of [-1, 1]) b.add(cyl(0.34, 0.34, 0.08, 16), 0x3a2a1a, { pos: [sx * 0.78, 0.36, -0.2], rot: [0, 0, PI / 2] });
  for (const sx of [-1, 1]) b.add(box(0.05, 0.05, 0.9), 0x7a4e26, { pos: [sx * 0.45, 1.0, 0.65], rot: [-0.35, 0, 0] });
  b.add(box(0.95, 0.05, 0.05), 0x7a4e26, { pos: [0, 1.15, 1.05] });
  const veg = [0x3ccf6e, 0xe8343b, 0xff9f1c, 0x7bc043, 0xffc928, 0x9b4dff];
  for (let i = 0; i < 14; i++) b.add(sph(0.14, 8, 6), pick(veg), { pos: [-0.55 + (i % 5) * 0.27, 1.18 + Math.floor(i / 5) * 0.08, -0.55 + (i % 3) * 0.3] });
  b.add(cyl(0.03, 0.03, 1.3, 6), 0xdddddd, { pos: [0.6, 1.7, -0.6] });
  b.add(new THREE.ConeGeometry(0.9, 0.35, 16), 0xff6f91, { pos: [0.6, 2.4, -0.6] });
  personInto(b, 0, 0, 1.45, { shirt: pick([0x1f4fd1, 0x2a7d4f, 0xe8343b]), face: 0, apron: true });
  b.add(new THREE.ConeGeometry(0.42, 0.22, 16), 0xe6c36a, { pos: [0, 1.82, 1.45] });
  return { group: b.build(M.vc, { cast: true }), h: 2.4, hw: 0.85, hd: 1.25, low: false };
};
OB.chair = () => {
  const b = new Builder();
  b.add(box(1.5, 0.2, 1.6), 0x9c6b3f, { pos: [0, 0.25, 0] });
  for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) b.add(cyl(0.1, 0.1, 0.1, 8), 0x222222, { pos: [x, 0.1, z], rot: [0, 0, PI / 2] });
  b.add(rbox(0.9, 0.4, 0.9, 0.12), 0xa3202d, { pos: [0, 0.6, 0.05] });
  b.add(rbox(0.9, 1.1, 0.3, 0.14), 0xa3202d, { pos: [0, 1.15, 0.45], rot: [-0.25, 0, 0] });
  for (const s of [-1, 1]) b.add(rbox(0.2, 0.35, 0.9, 0.08), 0x8a1a25, { pos: [s * 0.5, 0.95, 0.05] });
  b.add(box(0.5, 0.06, 0.5), 0xffffff, { pos: [0, 1.65, 0.5], rot: [-0.25, 0, 0] });
  b.add(cyl(0.12, 0.1, 0.2, 8), 0xffffff, { pos: [0.55, 0.45, -0.55] });
  b.add(sph(0.18, 8, 6), 0xd65db1, { pos: [0.55, 0.7, -0.55] });
  const g = b.build(M.vcGloss, { cast: true });
  return { group: g, h: 1.9, hw: 0.78, hd: 0.82, low: false };
};
OB.workzone = () => {
  const g = new THREE.Group();
  const b = new Builder();
  for (const x of [-0.75, 0.75]) { b.add(box(0.1, 1.6, 0.1), 0x777777, { pos: [x, 0.8, 0] }); b.add(box(0.5, 0.08, 0.5), 0x333333, { pos: [x, 0.04, 0] }); }
  b.add(sph(0.12, 8, 6), 0xffa31a, { pos: [0.75, 1.75, 0] });
  g.add(b.build(M.vc, { cast: true }));
  for (const y of [0.55, 1.2]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.4, 0.08), M.orangeStripes);
    p.position.set(0, y, 0); p.castShadow = true; g.add(p);
  }
  const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.3), new THREE.MeshStandardMaterial({ map: T.labelTexture('ROAD WORK', '#ffc928', '#1b1b1b', 256, 80) }));
  lbl.position.set(0, 1.72, 0.06); g.add(lbl);
  return { group: g, h: 2.0, hw: 0.9, hd: 0.35, low: false };
};
OB.police = () => {
  const g = OB.workzone().group;
  return { group: g, h: 2.0, hw: 0.9, hd: 0.35, low: false };
};
// low, jumpable
OB.coconuts = () => {
  const b = new Builder();
  b.add(box(1.5, 0.55, 1.0), 0xa06a3a, { pos: [0, 0.3, 0] });
  for (let i = 0; i < 4; i++) b.add(box(1.52, 0.06, 1.02), 0x7a4e26, { pos: [0, 0.08 + i * 0.15, 0] });
  for (let i = 0; i < 6; i++) b.add(sph(0.24, 10, 8), 0x7bc043, { pos: [-0.5 + (i % 3) * 0.5, 0.72, -0.22 + Math.floor(i / 3) * 0.44], jitter: 0.2 });
  return { group: b.build(M.vc, { cast: true }), h: 0.95, hw: 0.8, hd: 0.55, low: true };
};
OB.mangoes = () => {
  const b = new Builder();
  b.add(box(1.4, 0.45, 0.9), 0xd9b072, { pos: [0, 0.25, 0] });
  for (let i = 0; i < 10; i++) b.add(sph(0.15, 8, 6), pick([0xffc928, 0xffb020, 0xa6d14a]), { pos: [-0.55 + (i % 5) * 0.27, 0.55, -0.2 + Math.floor(i / 5) * 0.4], scale: [1, 0.9, 1.3] });
  const g = b.build(M.vc, { cast: true });
  const l = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.3), new THREE.MeshStandardMaterial({ map: T.labelTexture('MANGO', '#ff9f1c', '#ffffff', 256, 90) }));
  l.position.set(0, 0.25, 0.46); g.add(l);
  return { group: g, h: 0.75, hw: 0.75, hd: 0.5, low: true };
};
OB.durian = () => {
  const b = new Builder();
  b.add(cyl(0.65, 0.5, 0.45, 14), 0x9c6b3f, { pos: [0, 0.22, 0] });
  for (let i = 0; i < 4; i++) {
    const g = new THREE.IcosahedronGeometry(0.28, 1);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const s = 1 + (k % 3 === 0 ? 0.35 : 0); p.setXYZ(k, p.getX(k) * s, p.getY(k) * s * 1.2, p.getZ(k) * s); }
    b.add(g, 0x9fb83a, { pos: [-0.25 + (i % 2) * 0.5, 0.62 + (i > 1 ? 0.15 : 0), -0.15 + Math.floor(i / 2) * 0.3], jitter: 0.2 });
  }
  return { group: b.build(M.vc, { cast: true }), h: 0.95, hw: 0.68, hd: 0.6, low: true };
};
OB.cones = () => {
  const b = new Builder();
  for (const x of [-0.6, 0, 0.6]) {
    b.add(new THREE.ConeGeometry(0.22, 0.75, 12), 0xff6a13, { pos: [x, 0.42, 0] });
    b.add(cyl(0.135, 0.165, 0.12, 12), 0xffffff, { pos: [x, 0.42, 0] });
    b.add(box(0.5, 0.05, 0.5), 0xff6a13, { pos: [x, 0.03, 0] });
  }
  return { group: b.build(M.vcGloss, { cast: true }), h: 0.8, hw: 0.85, hd: 0.3, low: true };
};
OB.luggage = () => {
  const b = new Builder();
  b.add(rbox(1.0, 0.7, 0.45, 0.08), 0xff4fa3, { pos: [-0.3, 0.38, 0] });
  b.add(rbox(0.8, 0.5, 0.4, 0.08), 0x14c1b8, { pos: [0.45, 0.28, 0.05] });
  b.add(rbox(0.7, 0.3, 0.35, 0.06), 0xffc928, { pos: [0.1, 0.88, 0], rot: [0, 0.3, 0] });
  b.add(box(0.3, 0.06, 0.06), 0x333333, { pos: [-0.3, 0.78, 0] });
  for (const z of [-0.24, 0.24]) b.add(box(0.95, 0.06, 0.02), 0xffffff, { pos: [-0.3, 0.38, z] });
  return { group: b.build(M.vcGloss, { cast: true }), h: 1.0, hw: 0.75, hd: 0.3, low: true };
};
OB.lowbarrier = () => {
  const g = new THREE.Group();
  const m = new THREE.Mesh(rbox(1.75, 0.7, 0.4, 0.12), M.barrierStripes); m.position.y = 0.38; m.castShadow = true; g.add(m);
  const b = new Builder();
  for (const x of [-0.7, 0.7]) b.add(box(0.2, 0.05, 0.7), 0x333333, { pos: [x, 0.03, 0] });
  g.add(b.build(M.vc));
  return { group: g, h: 0.8, hw: 0.88, hd: 0.25, low: true };
};
export function setPotholeTexture(t) { M.potholeArt = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }); }
OB.pothole = () => {
  const g = new THREE.Group();
  if (M.potholeArt) { // painted pothole with broken edges, blended into the road
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.7), M.potholeArt); m.rotation.x = -PI / 2; m.position.y = 0.03; g.add(m);
    return { group: g, h: 0.4, hw: 0.75, hd: 0.55, low: true, surface: true };
  }
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.85, 16), M.pothole); m.rotation.x = -PI / 2; m.scale.set(1, 0.75, 1); m.position.y = 0.025; g.add(m);
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.82, 0.98, 16), new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 1 }));
  rim.rotation.x = -PI / 2; rim.scale.set(1, 0.75, 1); rim.position.y = 0.022; g.add(rim);
  return { group: g, h: 0.4, hw: 0.75, hd: 0.55, low: true, surface: true };
};
// Phuket's tropical wave: a curling wall of sea water that sweeps across the road
M.waveMat = null;
OB.wave = () => {
  const g = new THREE.Group();
  if (!M.waveMat) {
    M.waveMat = new THREE.MeshStandardMaterial({ color: 0x29b6d6, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.82, emissive: 0x0a5f7a, emissiveIntensity: 0.35, side: THREE.DoubleSide });
    M.foamMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, emissive: 0xbfefff, emissiveIntensity: 0.25 });
  }
  const body = new THREE.Group(); g.add(body);
  // a breaking wave: smooth profile rising from the sea, the lip curling toward the rider, deep teal at the base to white foam on top
  if (!M.waveGeo) {
    const sh = new THREE.Shape();
    sh.moveTo(-0.95, 0); sh.quadraticCurveTo(-0.35, 0.15, 0.0, 1.1); sh.quadraticCurveTo(0.3, 1.5, 0.85, 1.05);
    sh.quadraticCurveTo(0.55, 1.08, 0.46, 0.72); sh.quadraticCurveTo(0.48, 0.25, 1.0, 0); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 2.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.08, bevelSegments: 3, curveSegments: 18 });
    geo.translate(0, 0, -1.15); geo.rotateY(-PI / 2);
    { const P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const f = Math.pow(Math.max(0, Math.sin(PI * (P.getX(i) + 1.27) / 2.54)), 0.55); P.setY(i, P.getY(i) * f); } } // the swell rises in the middle and sinks into the sea at both ends
    const pos = geo.attributes.position, col = [], c = new THREE.Color(), deep = new THREE.Color(0x05587e), mid = new THREE.Color(0x1aaec2), top = new THREE.Color(0xf4feff);
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < 0.8) c.copy(deep).lerp(mid, y / 0.8); else c.copy(mid).lerp(top, Math.min(1, (y - 0.8) / 0.3)); col.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    M.waveGeo = geo;
    M.waveMat2 = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.05, transparent: true, opacity: 0.95, emissive: 0x032c40, emissiveIntensity: 0.2 });
  }
  body.add(new THREE.Mesh(M.waveGeo, M.waveMat2));
  for (let i = 0; i < 10; i++) { const xx = -0.9 + i * 0.2, ff = Math.pow(Math.sin(PI * (xx + 1.27) / 2.54), 0.55); const f = new THREE.Mesh(sph(0.09 + rv() * 0.07, 8, 6), M.foamMat); f.position.set(xx, 1.2 * ff + rv() * 0.08, 0.2 + rv() * 0.3); f.scale.y = 0.6; body.add(f); }
  for (let i = 0; i < 10; i++) { const f = new THREE.Mesh(sph(0.1, 8, 6), M.foamMat); f.position.set(-1.1 + i * 0.24, 0.08, 1.0 + rv() * 0.15); f.scale.y = 0.4; body.add(f); }
  g.userData.body = body; g.userData.wave = body;
  return { group: g, h: 1.25, hw: 1.15, hd: 0.9, low: true, wave: true };
};
// Chiang Mai's sky lantern (khom loi): glowing paper lantern, collected in the air
export function makeLantern() {
  const grp = new THREE.Group();
  const paper = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff8a1f, emissiveIntensity: 1.4, roughness: 0.8, transparent: true, opacity: 0.95, toneMapped: false });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.6, 14, 1, true), paper); grp.add(body);
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.3, 14), paper); top.rotation.x = -PI / 2; top.position.y = 0.3; grp.add(top);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 16), new THREE.MeshStandardMaterial({ color: 0x5a3a1a })); ring.rotation.x = PI / 2; ring.position.y = -0.3; grp.add(ring);
  const glow = new THREE.Sprite(M.glow.clone()); glow.material.color.set(0xffa040); glow.material.opacity = 0.55; glow.scale.set(1.2, 1.2, 1); grp.add(glow);
  return grp;
}
// Phuket's flood: a long, deep sheet of water across one lane, with rings that ripple out
OB.fwtube = () => { // a cluster of firework launch tubes with a blinking fuse; erupts into a column of sparks
  const g = new THREE.Group(), b = new Builder();
  const cols = [0xd02a6a, 0x2a6ad0, 0xe0b020, 0x7a2ad0];
  [[0, 0], [0.32, 0.12], [-0.3, 0.16], [0.05, -0.3], [-0.12, 0.38]].forEach(([x, z], i) => { b.add(cyl(0.14, 0.15, 0.7 + (i % 2) * 0.2, 12), cols[i % 4], { pos: [x, 0.35 + (i % 2) * 0.1, z] }); b.add(cyl(0.145, 0.145, 0.05, 12), 0xf2f2f2, { pos: [x, 0.72 + (i % 2) * 0.2, z] }); });
  b.add(box(1.0, 0.08, 1.0), 0x5a3a1a, { pos: [0, 0.04, 0] });
  g.add(b.build(M.vcGloss, { cast: true }));
  const fuse = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3a1a, toneMapped: false })); fuse.position.set(0, 1.0, 0); g.add(fuse);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 32), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false })); ring.rotation.x = -PI / 2; ring.position.y = 0.05; ring.scale.set(1, 1.8, 1); g.add(ring);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.55, 6, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  column.geometry.translate(0, 3, 0); column.visible = false; g.add(column);
  g.userData.fuse = fuse; g.userData.ring = ring; g.userData.column = column;
  return { group: g, h: 1.2, hw: 0.8, hd: 0.7, low: false, fwable: true, fw: { t: -1 } };
};
OB.firerope = () => { // two bamboo poles and a burning rope that whirls between them, blocking the lane
  const g = new THREE.Group(), b = new Builder();
  for (const sx of [-1, 1]) {
    b.add(cyl(0.08, 0.1, 2.6, 8), 0x9a7a3a, { pos: [sx * 0.95, 1.3, 0] });
    b.add(cyl(0.16, 0.12, 0.22, 10), 0x3a2a1a, { pos: [sx * 0.95, 2.62, 0] });
  }
  for (const sx of [-1, 1]) b.add(box(0.5, 0.06, 0.5), 0x2a1a10, { pos: [sx * 0.95, 0.03, 0] });
  g.add(b.build(M.vcGloss, { cast: true }));
  for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.4, 8), new THREE.MeshBasicMaterial({ color: 0xffa020, toneMapped: false })); f.position.set(sx * 0.95, 2.92, 0); g.add(f); }
  const rope = new THREE.Group(); rope.position.y = 1.75;
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.92, 0, 0), new THREE.Vector3(0, -2.9, 0), new THREE.Vector3(0.92, 0, 0));
  const rm = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.07, 6), new THREE.MeshBasicMaterial({ color: 0xffb030, toneMapped: false })); rope.add(rm);
  const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.17, 6), new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false })); rope.add(glow);
  g.add(rope); g.userData.rope = rope;
  return { group: g, h: 3.0, hw: 0.95, hd: 0.5, low: false };
};
OB.cocofall = () => { // a cluster of coconuts that drops from above; until then only its shadow is on the road
  const g = new THREE.Group();
  if (!M.cocoShadow) M.cocoShadow = new THREE.MeshBasicMaterial({ color: 0x1a1206, transparent: true, opacity: 0.5, depthWrite: false });
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.95, 28), M.cocoShadow.clone()); sh.rotation.x = -PI / 2; sh.position.y = 0.06; sh.renderOrder = 2; g.add(sh);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.88, 1.02, 32), new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false })); ring.rotation.x = -PI / 2; ring.position.y = 0.07; ring.renderOrder = 3; g.add(ring); g.userData.ring = ring;
  const nut = new THREE.Group(), b = new Builder();
  for (const [x, z, s] of [[0, 0, 1], [0.42, 0.18, 0.85], [-0.38, 0.22, 0.9], [0.05, -0.38, 0.8]]) {
    b.add(new THREE.SphereGeometry(0.34, 14, 10), 0x5f8f2a, { pos: [x, 0, z], scale: [s, s * 0.92, s] });
    b.add(new THREE.SphereGeometry(0.1, 8, 6), 0x7a5a2a, { pos: [x, 0.3 * s, z] });
  }
  b.add(box(0.5, 0.04, 0.12), 0x3b7d2a, { pos: [0.1, 0.33, 0.05], rot: [0.2, 0.6, 0.3] }); // a bit of frond
  nut.add(b.build(M.vcGloss, { cast: true })); nut.position.y = 8.8; g.add(nut);
  g.userData.nut = nut; g.userData.shadow = sh;
  return { group: g, h: 0.75, hw: 0.75, hd: 0.9, low: true, fallable: true, fall: { t: -1, done: false } };
};
OB.flood = () => {
  const g = new THREE.Group();
  if (!M.floodMat) {
    M.floodMat = new THREE.MeshStandardMaterial({ color: 0x166f99, roughness: 0.02, metalness: 0.55, transparent: true, opacity: 0.95, emissive: 0x0d4a68, emissiveIntensity: 0.5 });
    M.floodRing = new THREE.MeshBasicMaterial({ color: 0xcff6ff, transparent: true, opacity: 0.35, depthWrite: false });
  }
  const m = new THREE.Mesh(new THREE.CircleGeometry(1.0, 28), M.floodMat); m.rotation.x = -PI / 2; m.scale.set(1.25, 3.4, 1); m.position.y = 0.025; g.add(m);
  const rings = [];
  for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 24), M.floodRing.clone()); r.rotation.x = -PI / 2; r.position.set((i - 1) * 0.35, 0.035, (i - 1) * 1.7); g.add(r); rings.push(r); }
  g.userData.rings = rings;
  return { group: g, h: 0.2, hw: 1.05, hd: 3.2, low: true, puddle: true, flood: true };
};
OB.puddle = () => {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CircleGeometry(1.0, 20), M.puddle); m.rotation.x = -PI / 2; m.scale.set(0.9, 1.4, 1); m.position.y = 0.02; g.add(m);
  return { group: g, h: 0.2, hw: 0.85, hd: 1.2, low: true, puddle: true };
};
OB.rollcoco = () => {
  // a loose car tyre rolling across the road: reads instantly as 'get out of the way'
  const inner = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.17, 12, 28), new THREE.MeshStandardMaterial({ color: 0x1b1b1f, roughness: 0.85 }));
  tyre.castShadow = true; inner.add(tyre);
  const rim = new THREE.Mesh(cyl(0.24, 0.24, 0.2, 18), new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.8, roughness: 0.3 }));
  rim.rotation.x = PI / 2; inner.add(rim);
  for (let i = 0; i < 5; i++) { const sp = new THREE.Mesh(box(0.05, 0.4, 0.05), rim.material); sp.rotation.z = i * PI / 5 * 2; inner.add(sp); }
  for (let i = 0; i < 14; i++) { const tr = new THREE.Mesh(box(0.07, 0.07, 0.36), tyre.material); const a = i / 14 * PI * 2; tr.position.set(Math.cos(a) * 0.53, Math.sin(a) * 0.53, 0); tr.rotation.z = a; inner.add(tr); }
  const g = new THREE.Group(); inner.position.y = 0.55; g.add(inner);
  g.userData.spin = inner;
  return { group: g, h: 1.1, hw: 0.45, hd: 0.3, low: true };
};
OB.ramp = () => {
  // wooden/steel launch ramp: low end faces the player (+z), high end ahead (-z)
  const g = new THREE.Group();
  const len = 2.8, hgt = 0.8, w = 1.9;
  const sh = new THREE.Shape(); sh.moveTo(len / 2, 0); sh.lineTo(-len / 2, 0); sh.lineTo(-len / 2, hgt); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }); geo.translate(0, 0, -w / 2); geo.rotateY(-PI / 2);
  const b = new Builder();
  b.add(geo, 0x6b7280);
  for (const sx of [-1, 1]) b.add(box(0.08, 0.1, len + 0.1), 0xffc928, { pos: [sx * (w / 2), hgt / 2, 0], rot: [Math.atan2(hgt, len), 0, 0] });
  b.add(box(w, hgt, 0.1), 0x3a3f48, { pos: [0, hgt / 2, -len / 2] });
  g.add(b.build(M.vcGloss, { cast: true }));
  const tilt = new THREE.Group(); tilt.rotation.x = Math.atan2(hgt, len); tilt.position.set(0, hgt / 2 + 0.03, 0);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, Math.hypot(len, hgt)), M.chevron); top.rotation.x = -PI / 2; tilt.add(top);
  g.userData.top = top;
  const no = makeItemLabel('trap'); no.scale.set(3.4, 0.85, 1); no.position.y = 2.3; no.visible = false; g.add(no); g.userData.noLabel = no;
  g.add(tilt);
  const lab = makeItemLabel('ramp'); lab.scale.set(3.4, 0.85, 1); lab.position.y = 2.3; g.add(lab); g.userData.label = lab;
  // tall glowing arrow so the way out is visible from far away
  const arr = new THREE.Shape(); arr.moveTo(0, 0.6); arr.lineTo(0.5, 0); arr.lineTo(0.2, 0); arr.lineTo(0.2, -0.5); arr.lineTo(-0.2, -0.5); arr.lineTo(-0.2, 0); arr.lineTo(-0.5, 0); arr.closePath();
  const am = new THREE.Mesh(new THREE.ShapeGeometry(arr), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.95, side: THREE.DoubleSide, toneMapped: false, fog: false }));
  am.position.set(0, 1.35, 0.6); g.add(am); g.userData.arrow = am;
  return { group: g, h: 0, hw: 0.95, hd: len / 2, low: true, ramp: true, rampH: hgt };
};
OB.elephant = () => {
  const g = new THREE.Group();
  const e = makeElephant({ blanket: pick([0xc0262d, 0x1f4fd1, 0x9b4dff]) });
  g.add(e); g.userData.body = e;
  return { group: g, h: 3, hw: 1.0, hd: 1.4, low: false, animal: true };
};
// water objects (no people): a channel-marker buoy, a swim platform, a river boulder, floating logs, a line of buoys
OB.navbuoy = () => {
  const b = new Builder();
  b.add(cyl(0.62, 0.66, 0.45, 18), 0xd62a2a, { pos: [0, 0.12, 0] });
  b.add(cyl(0.34, 0.5, 0.55, 16), 0xf5f5f0, { pos: [0, 0.6, 0] });
  b.add(cyl(0.22, 0.34, 0.5, 16), 0xd62a2a, { pos: [0, 1.12, 0] });
  b.add(cyl(0.05, 0.05, 0.5, 6), 0x3a3a3a, { pos: [0, 1.6, 0] });
  b.add(new THREE.ConeGeometry(0.24, 0.36, 12), 0xd62a2a, { pos: [0, 2.0, 0] });
  b.add(new THREE.TorusGeometry(0.64, 0.05, 6, 20), 0x222222, { pos: [0, 0.36, 0], rot: [PI / 2, 0, 0] });
  const g = b.build(M.vc, { cast: true });
  const lamp = new THREE.Mesh(sph(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe14d })); lamp.position.y = 1.85; g.add(lamp);
  const w = new THREE.Group(); w.add(g);
  return { group: w, h: 2.2, hw: 0.72, hd: 0.72, low: false, floats: true };
};
OB.pontoon = () => {
  const b = new Builder();
  for (const x of [-0.7, 0.7]) b.add(cyl(0.26, 0.26, 1.9, 12), 0x2a7be0, { pos: [x, 0.05, 0], rot: [PI / 2, 0, 0] });
  for (let i = 0; i < 7; i++) b.add(box(1.95, 0.07, 0.26), 0xb07a48, { pos: [0, 0.34, -0.84 + i * 0.28], jitter: 0.15 });
  for (const x of [-0.85, 0.85]) b.add(cyl(0.035, 0.035, 0.75, 6), 0xdddddd, { pos: [x, 0.72, 0.8] });
  b.add(cyl(0.035, 0.035, 1.6, 6), 0xffffff, { pos: [0.6, 1.1, -0.6] });
  b.add(new THREE.ConeGeometry(0.95, 0.4, 10, 1, true), 0xff5a5a, { pos: [0.6, 1.95, -0.6] });
  b.add(box(0.55, 0.12, 1.2), 0xf6f2e6, { pos: [-0.35, 0.44, -0.1] });
  const w = new THREE.Group(); w.add(b.build(M.vc, { cast: true }));
  return { group: w, h: 2.0, hw: 1.0, hd: 1.0, low: false, floats: true };
};
OB.boulder = () => {
  const b = new Builder();
  b.add(sph(0.85, 10, 8), 0x7d7d70, { pos: [0, 0.35, 0], scale: [1.05, 0.9, 0.95], jitter: 0.1 });
  b.add(sph(0.5, 9, 7), 0x8a8a7a, { pos: [0.55, 0.2, 0.3], scale: [1, 0.8, 1] });
  b.add(sph(0.6, 9, 7), 0x5f8a3e, { pos: [-0.1, 0.95, -0.05], scale: [1.1, 0.35, 1.0] }); // moss on top
  const w = new THREE.Group(); w.add(b.build(M.vc, { cast: true }));
  return { group: w, h: 1.4, hw: 0.95, hd: 0.85, low: false, floats: true };
};
OB.logs = () => {
  const b = new Builder();
  for (let i = 0; i < 3; i++) b.add(cyl(0.2, 0.22, 1.9, 10), [0x7a5230, 0x8a6038, 0x6a4628][i], { pos: [0, 0.1 + (i === 2 ? 0.3 : 0), -0.24 + (i === 2 ? 0.0 : i * 0.48)], rot: [0, 0, PI / 2 + (i - 1) * 0.06] });
  for (const x of [-0.95, 0.95]) for (let i = 0; i < 3; i++) b.add(cyl(0.18, 0.18, 0.02, 10), 0xd9b07a, { pos: [x * (1 + i * 0.01), 0.1 + (i === 2 ? 0.3 : 0), -0.24 + (i === 2 ? 0 : i * 0.48)], rot: [0, 0, PI / 2] });
  const w = new THREE.Group(); w.add(b.build(M.vc, { cast: true }));
  return { group: w, h: 0.7, hw: 0.95, hd: 0.5, low: true, floats: true };
};
OB.floatline = () => {
  const b = new Builder();
  b.add(cyl(0.03, 0.03, 1.9, 5), 0xf2e2c0, { pos: [0, 0.2, 0], rot: [0, 0, PI / 2] });
  for (let i = 0; i < 6; i++) b.add(sph(0.2, 10, 8), i % 2 ? 0xffffff : 0xff7a1a, { pos: [-0.85 + i * 0.34, 0.2, 0] });
  for (const x of [-0.95, 0.95]) b.add(cyl(0.06, 0.06, 1.1, 6), 0xffc928, { pos: [x, 0.55, 0] });
  const w = new THREE.Group(); w.add(b.build(M.vc, { cast: true }));
  return { group: w, h: 0.75, hw: 0.95, hd: 0.35, low: true, floats: true };
};
export const OBSTACLE_BUILDERS = OB;
// Phang Nga Bay: a bamboo raft carrying two woven fish traps (the low obstacle out on the water)
export function makeRaft() {
  const g = new THREE.Group();
  const bam = new THREE.MeshStandardMaterial({ color: 0xd9a24a, roughness: 0.6 }), node = new THREE.MeshStandardMaterial({ color: 0xa8722c, roughness: 0.7 });
  const rope = new THREE.MeshStandardMaterial({ color: 0xe6cf98, roughness: 0.9 });
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#7a4a1c'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#d9a456'; x.lineWidth = 5;
  for (let i = 0; i <= 128; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(128, i); x.stroke(); }
  const wt = new THREE.CanvasTexture(c); wt.colorSpace = THREE.SRGBColorSpace; wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(6, 3);
  const weave = new THREE.MeshStandardMaterial({ map: wt, roughness: 0.8, side: THREE.DoubleSide });
  const pole = new THREE.CylinderGeometry(0.085, 0.085, 1.7, 10); pole.rotateX(PI / 2);
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(pole, bam); m.position.set(-0.72 + i * 0.18, 0.09, 0); g.add(m);
    for (const z of [-0.5, 0.15, 0.7]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 5, 10), node); r.position.set(m.position.x, 0.09, z); g.add(r); } }
  const cross = new THREE.CylinderGeometry(0.07, 0.07, 1.75, 10); cross.rotateZ(PI / 2);
  for (const z of [-0.65, 0.65]) { const m = new THREE.Mesh(cross, bam); m.position.set(0, 0.22, z); g.add(m);
    for (const sx of [-0.7, 0, 0.7]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 6, 10), rope); r.rotation.y = PI / 2; r.position.set(sx, 0.2, z); g.add(r); } }
  const dome = (rad, h) => { const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(rad * (1 - 0.55 * t * t) + 0.001, h * t)); } return new THREE.LatheGeometry(pts, 20); };
  const b1 = new THREE.Mesh(dome(0.42, 0.62), weave); b1.position.set(-0.3, 0.2, -0.05); g.add(b1);
  const b2 = new THREE.Mesh(dome(0.3, 0.44), weave); b2.position.set(0.38, 0.2, 0.08); g.add(b2);
  for (const [bx, bz, rr] of [[-0.3, -0.05, 0.42], [0.38, 0.08, 0.3]]) { const r = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.03, 6, 20), node); r.rotation.x = PI / 2; r.position.set(bx, 0.22, bz); g.add(r); }
  const fl = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.45 }), flw = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
  for (const sx of [-0.85, 0.85]) for (const sz of [-0.8, 0.8]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), fl); b.position.set(sx, 0.08, sz); g.add(b); const w = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.022, 6, 14), flw); w.rotation.x = PI / 2; w.position.copy(b.position); g.add(w); }
  return g;
}
// Phang Nga Bay: a raft of wooden planks tilted up, floating on two barrels, a painted yellow arrow on top
let _plankTex;
export function makeSeaRamp() {
  const g = new THREE.Group(), len = 2.9, hgt = 1.0, w = 1.95;
  if (!_plankTex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 384; const x = c.getContext('2d');
    const cols = ['#a8703c', '#9a6434', '#b37a44', '#8f5c30'];
    for (let i = 0; i < 6; i++) { x.fillStyle = cols[i % 4]; x.fillRect(0, i * 64, 256, 64); x.fillStyle = 'rgba(60,30,10,0.55)'; x.fillRect(0, i * 64 + 60, 256, 4);
      for (let k = 0; k < 14; k++) { x.strokeStyle = `rgba(70,40,15,${0.12 + Math.random() * 0.15})`; x.lineWidth = 1 + Math.random() * 2; x.beginPath(); const yy = i * 64 + 6 + Math.random() * 52; x.moveTo(0, yy); x.bezierCurveTo(80, yy + 4, 170, yy - 4, 256, yy + 2); x.stroke(); }
      x.fillStyle = '#3a2412'; for (const xx of [22, 234]) { x.beginPath(); x.arc(xx, i * 64 + 32, 4, 0, 7); x.fill(); } }
    x.fillStyle = 'rgba(255,210,63,0.92)';
    for (const y of [70, 210]) { x.beginPath(); x.moveTo(40, y + 70); x.lineTo(128, y); x.lineTo(216, y + 70); x.lineTo(216, y + 100); x.lineTo(128, y + 34); x.lineTo(40, y + 100); x.closePath(); x.fill(); }
    _plankTex = new THREE.CanvasTexture(c); _plankTex.colorSpace = THREE.SRGBColorSpace; _plankTex.anisotropy = 4;
  }
  const top = new THREE.MeshStandardMaterial({ map: _plankTex, roughness: 0.85 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a4a24, roughness: 0.9 });
  const sh = new THREE.Shape(); sh.moveTo(len / 2, 0); sh.lineTo(-len / 2, 0); sh.lineTo(-len / 2, hgt); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }); geo.translate(0, 0, -w / 2); geo.rotateY(-PI / 2);
  const body = new THREE.Mesh(geo, wood); body.castShadow = true; g.add(body);
  const tilt = new THREE.Group(); tilt.rotation.x = Math.atan2(hgt, len); tilt.position.set(0, hgt / 2 + 0.02, 0);
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.04, Math.hypot(len, hgt)), top); deck.rotation.x = -PI / 2; tilt.add(deck); g.add(tilt);
  // side rails, rope lashings and the two blue barrels it floats on
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, Math.hypot(len, hgt) + 0.1), wood); rail.position.set(sx * (w / 2 + 0.02), hgt / 2 + 0.06, 0); rail.rotation.x = Math.atan2(hgt, len); g.add(rail);
  }
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x2f6fd0, roughness: 0.55 });
  for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, len * 0.95, 16), barrelMat); b.rotation.x = PI / 2; b.position.set(sx * 0.62, 0.02, 0); g.add(b); }
  return { group: g, mats: [top, wood] };
}
// no potholes (hard to read at speed) and no mango baskets (looked like the mango shake)
export const LOW_TYPES = ['coconuts', 'durian', 'cones', 'luggage', 'lowbarrier', 'coconuts'];
export const TALL_TYPES = ['taxi', 'tuktuk', 'scooter', 'cart', 'chair', 'workzone', 'bus'];

// Traffic officer (decoration on the curb next to a lane closure)
export function makeOfficer() {
  const b = new Builder();
  personInto(b, 0, 0, 0, { shirt: 0x8a6d4b, pants: 0x5a4a35, face: 0 });
  b.add(box(0.52, 0.5, 0.33), 0xd8ff3a, { pos: [0, 1.15, 0] });
  b.add(cyl(0.22, 0.24, 0.12, 12), 0xffffff, { pos: [0, 1.86, 0] });
  b.add(cyl(0.26, 0.26, 0.03, 12), 0x1d1d1d, { pos: [0, 1.8, 0.03] });
  const g = b.build(M.vc, { cast: true });
  const arm = new THREE.Group();
  const a = new THREE.Mesh(rbox(0.13, 0.6, 0.13, 0.05), new THREE.MeshStandardMaterial({ color: 0x8a6d4b }));
  a.position.y = 0.3; arm.add(a);
  const glove = new THREE.Mesh(sph(0.1), new THREE.MeshStandardMaterial({ color: 0xffffff })); glove.position.y = 0.62; arm.add(glove);
  arm.position.set(-0.33, 1.35, 0); g.add(arm);
  g.userData.arm = arm;
  return g;
}

// Pedestrian with a separate group so it can bob as it walks
export function makePedestrian() {
  const b = new Builder();
  personInto(b, 0, 0, 0, { shirt: pick([0xff6f91, 0x14c1b8, 0xffc928, 0xffffff, 0x1f4fd1, 0x3ccf6e, 0xff922b]), pants: pick([0x2a3550, 0x8a6d4b, 0x3d3d3d, 0xd9c7a8]), hat: rv() < 0.25 ? 0xe8cf8a : null });
  if (rv() < 0.4) b.add(rbox(0.36, 0.42, 0.18, 0.06), pick([0xc9964d, 0x1f4fd1, 0x2a2a2a]), { pos: [0, 1.15, 0.22] });
  return b.build(M.vc);
}

// ---------- pickups ----------
// coin faces: the ฿ stands upright on both sides (the cylinder's own cap mapping laid it on its side)
function coinUV(g, r) {
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nz = nor.getZ(i); if (Math.abs(nz) < 0.5) continue;
    uv.setXY(i, (nz > 0 ? pos.getX(i) : -pos.getX(i)) / (2 * r) + 0.5, pos.getY(i) / (2 * r) + 0.5);
  }
  uv.needsUpdate = true;
  return g;
}
export function coinGeometry() {
  const g = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 28);
  g.rotateX(PI / 2);
  return coinUV(g, 0.42);
}
export function makeSpecialCoin(kind) {
  // the big coin: same gold as the normal coins, just much bigger and glowing, alone on the road
  const big = kind === 100;
  const g = new THREE.Mesh(coinUV(new THREE.CylinderGeometry(big ? 0.78 : 0.52, big ? 0.78 : 0.52, big ? 0.16 : 0.12, 30).rotateX(PI / 2), big ? 0.78 : 0.52), big ? M.coin10 : M.coin50);
  const grp = new THREE.Group(); grp.add(g);
  const glow = new THREE.Sprite(M.glow.clone()); glow.material.color.set(big ? 0xffd23f : 0x9fe0ff); glow.scale.set(big ? 3.2 : 2.2, big ? 3.2 : 2.2, 1); grp.add(glow);
  grp.userData.spin = g;
  return grp;
}
export function makeMoneyBag() {
  const grp = new THREE.Group();
  const bag = new THREE.Mesh(sph(0.5, 16, 12), M.bag); bag.scale.set(1, 0.95, 0.9); bag.castShadow = true; grp.add(bag);
  const neck = new THREE.Mesh(cyl(0.18, 0.28, 0.25, 12), M.bag); neck.position.y = 0.52; grp.add(neck);
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.3, 12), M.bag); top.position.y = 0.74; top.rotation.x = PI; grp.add(top);
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 14), M.gold); rope.rotation.x = PI / 2; rope.position.y = 0.6; grp.add(rope);
  const glow = new THREE.Sprite(M.glow.clone()); glow.scale.set(2.4, 2.4, 1); grp.add(glow);
  grp.userData.spin = grp;
  return grp;
}
export function makeHeart() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.45);
  s.bezierCurveTo(-0.15, -0.3, -0.55, -0.05, -0.55, 0.2);
  s.bezierCurveTo(-0.55, 0.45, -0.3, 0.55, -0.15, 0.5);
  s.bezierCurveTo(-0.05, 0.47, 0, 0.4, 0, 0.32);
  s.bezierCurveTo(0, 0.4, 0.05, 0.47, 0.15, 0.5);
  s.bezierCurveTo(0.3, 0.55, 0.55, 0.45, 0.55, 0.2);
  s.bezierCurveTo(0.55, -0.05, 0.15, -0.3, 0, -0.45);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, -0.09);
  const m = new THREE.Mesh(g, M.heart); m.castShadow = true;
  const grp = new THREE.Group(); grp.add(m);
  const glow = new THREE.Sprite(M.glow.clone()); glow.material.color.set(0xff8aa8); glow.scale.set(2, 2, 1); grp.add(glow);
  grp.userData.spin = m;
  return grp;
}

// kept small on purpose: six pickups in total (these five + the heart), each with one clear job
export const POWER_TYPES = ['magnet', 'shield', 'turbo', 'brake', 'kite'];
export function makePowerUp(type) {
  const grp = new THREE.Group();
  const inner = new THREE.Group(); grp.add(inner);
  const b = new Builder();
  if (type === 'magnet') { // herbal inhaler
    b.add(cyl(0.16, 0.16, 0.7, 16), 0xffffff, { rot: [0, 0, 0.5] });
    b.add(cyl(0.165, 0.165, 0.3, 16), 0x1fae5b, { pos: [0.1, -0.16, 0], rot: [0, 0, 0.5] });
    b.add(cyl(0.12, 0.16, 0.2, 16), 0x1f4fd1, { pos: [-0.2, 0.37, 0], rot: [0, 0, 0.5] });
  } else if (type === 'shield') { // herbal compress ball
    b.add(sph(0.36, 14, 10), 0xd9c38a);
    b.add(new THREE.ConeGeometry(0.2, 0.35, 8), 0xd9c38a, { pos: [0, 0.42, 0] });
    b.add(new THREE.TorusGeometry(0.12, 0.03, 6, 12), 0x7a3e1d, { pos: [0, 0.3, 0], rot: [PI / 2, 0, 0] });
    for (let i = 0; i < 5; i++) b.add(box(0.4, 0.02, 0.02), 0xbfa56d, { pos: [0, -0.1 + i * 0.06, 0.34], rot: [0, 0, (rv() - 0.5) * 0.4] });
  } else if (type === 'turbo') { // mango shake
    b.add(cyl(0.3, 0.22, 0.75, 16), 0xffb020);
    b.add(new THREE.SphereGeometry(0.31, 16, 8, 0, PI * 2, 0, PI / 2), 0xfff7e0, { pos: [0, 0.37, 0] });
    b.add(cyl(0.03, 0.03, 0.6, 6), 0xff4fa3, { pos: [0.08, 0.75, 0], rot: [0, 0, -0.25] });
    b.add(sph(0.1, 8, 6), 0xffc928, { pos: [-0.12, 0.6, 0.1] });
  } else if (type === 'toastie' || type === 'ticket' || type.startsWith('L')) {
    b.add(box(0.2, 0.2, 0.2), 0xffffff, { scale: 0.01 });
  } else if (type === 'sticky') { // mango sticky rice on a banana-leaf plate: white rice dome, mango fan, coconut cream, sesame
    b.add(cyl(0.78, 0.66, 0.07, 24), 0x22b04a, { pos: [0, -0.32, 0] });                 // a big bright banana leaf: a flat green disc, nothing like the tall shake cup
    b.add(cyl(0.56, 0.5, 0.05, 24), 0xf4efe2, { pos: [0, -0.27, 0] });                  // plate
    b.add(new THREE.SphereGeometry(0.34, 18, 10, 0, PI * 2, 0, PI / 2), 0x6f6bf0, { pos: [-0.16, -0.25, 0], scale: [1, 0.95, 1] }); // butterfly-pea rice dome: purple-blue
    for (let i = 0; i < 5; i++) b.add(sph(0.15, 12, 8), 0xffb81c, { pos: [0.2 + i * 0.015, -0.17, -0.3 + i * 0.15], scale: [1.5, 0.5, 0.8], rot: [0, 0.35, 0] }); // mango slices
    b.add(sph(0.2, 12, 8), 0xfff6d8, { pos: [-0.16, 0.04, 0], scale: [1, 0.3, 1] });  // coconut cream
    for (let i = 0; i < 7; i++) b.add(sph(0.025, 4, 3), 0x3a2a1a, { pos: [-0.16 + Math.cos(i) * 0.12, 0.07, Math.sin(i) * 0.12] }); // sesame
    b.add(sph(0.08, 6, 4), 0x3ccf6e, { pos: [-0.42, -0.16, 0.14], scale: [1.8, 0.3, 0.8] }); // mint leaf
  } else if (type === 'chayen') { // Thai iced tea
    b.add(cyl(0.27, 0.2, 0.75, 16), 0xe8873a);
    b.add(cyl(0.275, 0.26, 0.18, 16), 0xf6dcc0, { pos: [0, 0.3, 0] });
    b.add(new THREE.SphereGeometry(0.28, 16, 8, 0, PI * 2, 0, PI / 2), 0xf4f7fb, { pos: [0, 0.39, 0] });
    b.add(cyl(0.03, 0.03, 0.6, 6), 0xe8343b, { pos: [0.06, 0.75, 0], rot: [0, 0, -0.2] });
    for (let i = 0; i < 4; i++) b.add(box(0.1, 0.1, 0.1), 0xdff4ff, { pos: [(rv() - 0.5) * 0.25, -0.1 + i * 0.12, 0.18] });
  } else if (type === 'songkran') { // water gun
    b.add(rbox(0.75, 0.24, 0.2, 0.08), 0xff4fa3, { pos: [0, 0, 0] });
    b.add(cyl(0.16, 0.16, 0.36, 14), 0x29a3ff, { pos: [-0.05, 0.24, 0], rot: [0, 0, PI / 2] });
    b.add(cyl(0.04, 0.05, 0.3, 8), 0xffc928, { pos: [0.5, 0.02, 0], rot: [0, 0, PI / 2] });
    b.add(rbox(0.16, 0.36, 0.16, 0.05), 0x3ccf6e, { pos: [-0.2, -0.24, 0], rot: [0, 0, -0.3] });
    b.add(box(0.06, 0.12, 0.06), 0xffc928, { pos: [-0.05, -0.17, 0] });
  } else if (type === 'brake') { // hourglass: one more slow-down
    b.add(cyl(0.34, 0.34, 0.08, 16), 0x8a4b22, { pos: [0, 0.44, 0] });
    b.add(cyl(0.34, 0.34, 0.08, 16), 0x8a4b22, { pos: [0, -0.44, 0] });
    for (const a of [0, 2.1, 4.2]) b.add(cyl(0.035, 0.035, 0.84, 6), 0x8a4b22, { pos: [Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28] });
    b.add(new THREE.ConeGeometry(0.24, 0.38, 16), 0xdff4ff, { pos: [0, 0.2, 0], rot: [PI, 0, 0] });
    b.add(new THREE.ConeGeometry(0.24, 0.38, 16), 0xdff4ff, { pos: [0, -0.2, 0] });
    b.add(new THREE.ConeGeometry(0.17, 0.2, 16), 0xffc928, { pos: [0, -0.3, 0] });
  } else if (type === 'kite') { // Thai kite: diamond with a long tail
    const sh = new THREE.Shape(); sh.moveTo(0, 0.55); sh.lineTo(0.38, 0); sh.lineTo(0, -0.6); sh.lineTo(-0.38, 0); sh.closePath();
    b.add(new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false }), 0xe8343b);
    const sh2 = new THREE.Shape(); sh2.moveTo(0, 0.55); sh2.lineTo(0.38, 0); sh2.lineTo(0, 0); sh2.closePath();
    b.add(new THREE.ExtrudeGeometry(sh2, { depth: 0.05, bevelEnabled: false }), 0xffc928);
    const sh3 = new THREE.Shape(); sh3.moveTo(0, -0.6); sh3.lineTo(-0.38, 0); sh3.lineTo(0, 0); sh3.closePath();
    b.add(new THREE.ExtrudeGeometry(sh3, { depth: 0.05, bevelEnabled: false }), 0x1f4fd1);
    for (let i = 0; i < 4; i++) b.add(box(0.14, 0.08, 0.02), [0xffc928, 0x14c1b8, 0xff4fa3, 0xffffff][i], { pos: [Math.sin(i) * 0.06, -0.72 - i * 0.15, 0], rot: [0, 0, 0.6] });
  } else if (type === 'surf') { // surfboard (Phuket)
    b.add(sph(0.5, 18, 10), 0x14c1b8, { scale: [0.36, 0.08, 1.25], rot: [0.5, 0.6, 0] });
    b.add(sph(0.5, 18, 10), 0xffffff, { scale: [0.1, 0.085, 1.18], rot: [0.5, 0.6, 0] });
    b.add(sph(0.5, 18, 10), 0xffc928, { scale: [0.37, 0.07, 0.25], rot: [0.5, 0.6, 0], pos: [0.12, -0.1, 0.18] });
  } else if (type === 'mystery') { // surprise box
    b.add(rbox(0.66, 0.66, 0.66, 0.06), 0x9b4dff);
    b.add(box(0.68, 0.12, 0.68), 0xffc928, { pos: [0, 0.12, 0] });
    b.add(box(0.12, 0.68, 0.68), 0xffc928);
  } else if (type === 'multiplier') { // golden elephant
    b.add(sph(0.36, 14, 10), 0xffc928, { scale: [1.2, 0.95, 0.9] });
    b.add(sph(0.24, 12, 8), 0xffc928, { pos: [0.42, 0.18, 0] });
    for (const z of [-0.2, 0.2]) b.add(cyl(0.16, 0.16, 0.04, 12), 0xffd65a, { pos: [0.36, 0.2, z], rot: [PI / 2, 0, 0] });
    const trunk = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.6, 0.12, 0), new THREE.Vector3(0.78, -0.05, 0), new THREE.Vector3(0.7, -0.32, 0)), 8, 0.06, 6);
    b.add(trunk, 0xffc928);
    for (const x of [-0.25, 0.22]) for (const z of [-0.15, 0.15]) b.add(cyl(0.09, 0.09, 0.3, 8), 0xffc928, { pos: [x, -0.38, z] });
  }
  const mat = type === 'multiplier' ? M.gold : M.vcGloss;
  const model = b.build(type === 'multiplier' ? new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.2, emissive: 0x4a3000, emissiveIntensity: 0.5 }) : mat, { cast: true });
  inner.add(model);
  if (type === 'ticket') {
    const t = new THREE.Mesh(rbox(1.1, 0.55, 0.04, 0.03), [M.ticket, M.ticket, M.ticket, M.ticket, M.ticket, M.ticket]);
    t.material = new THREE.MeshStandardMaterial({ color: 0xffc928, metalness: 0.7, roughness: 0.25, emissive: 0x664400, emissiveIntensity: 0.6 });
    t.scale.setScalar(2.0);
    // a pillar of gold light so the card is seen from far down the street
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, 16, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    beam.position.y = 6.5; grp.add(beam);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 32), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    ring.rotation.x = -PI / 2; ring.position.y = -1.6; grp.add(ring);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.53), M.ticket); face.position.z = 0.025; t.add(face);
    const back = face.clone(); back.rotation.y = PI; back.position.z = -0.025; t.add(back);
    inner.add(t);
  }
  if (type === 'mystery') {
    const q = new THREE.MeshStandardMaterial({ map: T.labelTexture('?', '#9b4dff', '#ffffff', 128, 128), roughness: 0.5 });
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), q); f.rotation.y = i * PI / 2; f.position.set(Math.sin(i * PI / 2) * 0.335, -0.12, Math.cos(i * PI / 2) * 0.335); inner.add(f); }
  }
  if (type.startsWith('L')) { // SIAM letter coin (Hebrew)
    const ch = 'סיאם'[+type[1]];
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const x = cv.getContext('2d');
    x.fillStyle = '#ffc928'; x.beginPath(); x.arc(128, 128, 124, 0, PI * 2); x.fill();
    x.lineWidth = 14; x.strokeStyle = '#c98a00'; x.stroke();
    x.fillStyle = '#0b2a6b'; x.font = '800 170px Rubik, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, 128, 140);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const disc = new THREE.Mesh(cyl(0.5, 0.5, 0.1, 32), new THREE.MeshStandardMaterial({ color: 0xffc928, metalness: 0.6, roughness: 0.3 }));
    disc.rotation.x = PI / 2; inner.add(disc);
    const fm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: 0x332200, emissiveIntensity: 0.3 });
    const f1 = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), fm); f1.position.z = 0.052; inner.add(f1);
    const f2 = f1.clone(); f2.rotation.y = PI; f2.position.z = -0.052; inner.add(f2);
  }
  if (type === 'toastie') {
    for (let i = 0; i < 2; i++) {
      const t = new THREE.Mesh(rbox(0.62, 0.1, 0.62, 0.05), M.toast);
      t.position.y = -0.08 + i * 0.16; t.rotation.y = 0.785; inner.add(t);
    }
    const ch = new THREE.Mesh(box(0.66, 0.05, 0.66), new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.4 })); ch.rotation.y = 0.785; inner.add(ch);
    inner.rotation.x = 0.5;
  }
  if (type === 'sticky') { inner.scale.setScalar(0.95); inner.rotation.x = 0.85; } // the plate turned to face the camera: a round green-purple disc, clearly not a cup
  if (type !== 'ticket') { const bubble = new THREE.Mesh(sph(0.72, 20, 14), M.bubble); grp.add(bubble); }
  const glow = new THREE.Sprite(M.glow.clone());
  glow.material.color.set({ magnet: 0x7dffb0, shield: 0xffe7a0, turbo: 0xffb347, toastie: 0xffd27a, multiplier: 0xffe14d, sticky: 0xb47bff, chayen: 0xffb070, songkran: 0x7fd3ff, ticket: 0xffd23f, brake: 0xbfe7ff, kite: 0xff8a5c, mystery: 0xc59bff, surf: 0x7fe3ff }[type] || 0xffe14d);
  const gs = type === 'ticket' ? 4.2 : type === 'sticky' ? 2.0 : 2.6; glow.scale.set(gs, gs, 1); grp.add(glow);
  grp.userData.spin = inner;
  return grp;
}

// ---------- floating pickup labels: tell the player what an item does before they grab it ----------
export const ITEM_LABELS = {
  magnet: ['מגנט', '#7dffb0'], shield: ['מגן', '#ffd27a'], turbo: ['טורבו', '#ffb020'],
  multiplier: ['כסף כפול', '#ffe14d'], heart: ['לב נוסף', '#ff8fae'], toastie: ['לב נוסף', '#ff8fae'],
  sticky: ['סטיקי רייס 🧲', '#7dffb0'], chayen: ['גשם מטבעות', '#ffb070'], songkran: ['מגן מים', '#7fd3ff'],
  ticket: ['+500 ฿', '#7fffee'], brake: ['בלם נוסף', '#bfe7ff'], kite: ['עפיפון', '#ff9a6b'], mystery: ['הפתעה', '#d4b3ff'],
  L0: ['אות ס', '#ffd23f'], L1: ['אות י', '#ffd23f'], L2: ['אות א', '#ffd23f'], L3: ['אות ם', '#ffd23f'], ramp: ['קפיצה ▲', '#ffd23f'], trap: ['⛔ גשר! לא לקפוץ', '#ff6b6b'], invuln: ['בלתי פגיע!', '#ffb020'], 
};
export function makeItemLabel(kind) {
  const def = ITEM_LABELS[kind]; if (!def) return null;
  const [text, color] = def;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
  const x = cv.getContext('2d');
  x.font = '800 60px Rubik, Fredoka, Arial, sans-serif'; x.direction = 'rtl';
  const w = Math.min(500, x.measureText(text).width + 56);
  x.fillStyle = 'rgba(11,42,107,0.82)';
  const rx = (512 - w) / 2;
  x.beginPath(); x.roundRect(rx, 14, w, 100, 50); x.fill();
  x.lineWidth = 6; x.strokeStyle = color; x.stroke();
  x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 256, 68);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, fog: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(3.6, 0.9, 1); s.position.y = 1.55; s.renderOrder = 5;
  s.userData.isLabel = true;
  return s;
}

// SIAM TOURS roof sign for the player's tuk-tuk (both faces lit, so it reads at night too)
export function makeRoofSign() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
  const x = cv.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 160); gr.addColorStop(0, '#16d6cc'); gr.addColorStop(1, '#0fa59d');
  x.fillStyle = '#0b2a6b'; x.beginPath(); x.roundRect(0, 0, 512, 160, 34); x.fill();
  x.fillStyle = gr; x.beginPath(); x.roundRect(8, 8, 496, 144, 28); x.fill();
  x.fillStyle = '#ffffff'; x.font = "800 88px Rubik, Fredoka, Arial, sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl';
  x.fillText('סיאם טורס', 230, 86);
  x.save(); x.translate(448, 80); x.rotate(-0.6); x.fillStyle = '#ffd23f';
  x.beginPath(); x.moveTo(-34, 0); x.lineTo(34, 0); x.lineWidth = 10; x.strokeStyle = '#ffd23f'; x.stroke();
  x.beginPath(); x.moveTo(-4, 0); x.lineTo(-16, -30); x.lineTo(4, -30); x.lineTo(13, 0); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(-4, 0); x.lineTo(-16, 30); x.lineTo(4, 30); x.lineTo(13, 0); x.closePath(); x.fill();
  x.restore();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const face = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35, roughness: 0.4 });
  const g = new THREE.Group();
  const body = new THREE.Mesh(rbox(1.25, 0.4, 0.22, 0.06), new THREE.MeshStandardMaterial({ color: 0x0b2a6b, roughness: 0.5 }));
  body.position.y = 0.26; body.castShadow = true; g.add(body);
  for (const sz of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.375), face); p.position.set(0, 0.26, sz * 0.112); if (sz < 0) p.rotation.y = PI; g.add(p); }
  for (const sx of [-0.4, 0.4]) { const leg = new THREE.Mesh(box(0.06, 0.08, 0.14), body.material); leg.position.set(sx, 0.04, 0); g.add(leg); }
  return g;
}

// ---------- SIAM TOURS billboards along the street: AI-painted holiday art + a Hebrew logo panel ----------
const BB_LINES = ['החופשה שלך באיים', 'חוויות שלא שוכחים', 'תאילנד מחכה לך'];
export function makeBillboardTexture(img, i, mirror = false) {
  const W = 1024, H = 512;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  // cover-crop the 16:9 art into 2:1
  const sh = img.width * H / W, sy = (img.height - sh) / 2;
  // mirrored copy for billboards on the left side of the street, so the logo panel sits on the road side
  if (mirror) { x.save(); x.translate(W, 0); x.scale(-1, 1); }
  x.drawImage(img, 0, Math.max(0, sy), img.width, Math.min(img.height, sh), 0, 0, W, H);
  if (mirror) x.restore();
  // logo panel over the empty sky in the art
  const pw = 360, ph = 300, px = mirror ? W - pw - 26 : 26, py = 40;
  x.fillStyle = 'rgba(11,42,107,0.88)'; x.beginPath(); x.roundRect(px, py, pw, ph, 28); x.fill();
  x.lineWidth = 6; x.strokeStyle = '#14c1b8'; x.stroke();
  x.textAlign = 'center'; x.direction = 'rtl'; x.textBaseline = 'middle';
  x.fillStyle = '#ffffff'; x.font = "800 70px Rubik, Fredoka, Arial, sans-serif"; x.fillText('סיאם', px + pw / 2, py + 78);
  x.fillStyle = '#14c1b8'; x.fillText('טורס', px + pw / 2, py + 152);
  x.fillStyle = '#ffd23f'; x.font = "700 34px Rubik, Fredoka, Arial, sans-serif"; x.fillText(BB_LINES[i % BB_LINES.length], px + pw / 2, py + 236);
  // little plane
  x.save(); x.translate(px + (mirror ? pw - 40 : 40), py + 40); x.rotate(-0.6); x.fillStyle = '#ffd23f';
  x.beginPath(); x.moveTo(-22, 0); x.lineTo(22, 0); x.lineWidth = 7; x.strokeStyle = '#ffd23f'; x.stroke();
  x.beginPath(); x.moveTo(-2, 0); x.lineTo(-10, -19); x.lineTo(3, -19); x.lineTo(9, 0); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(-2, 0); x.lineTo(-10, 19); x.lineTo(3, 19); x.lineTo(9, 0); x.closePath(); x.fill();
  x.restore();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}
export function makeBillboard(tex) {
  // gantry billboard spanning the street, high above the traffic, facing the oncoming tuk-tuk
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x0b2a6b, metalness: 0.5, roughness: 0.45 });
  const W = 7.6, H = 3.8, base = 6.4, span = 4.4;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.7, roughness: 0.6 }));
  board.position.set(0, base + H / 2, 0.09); g.add(board);
  const frame = new THREE.Mesh(box(W + 0.3, H + 0.3, 0.16), steel); frame.position.set(0, base + H / 2, 0); frame.castShadow = true; g.add(frame);
  for (const sx of [-span, span]) {
    const pole = new THREE.Mesh(cyl(0.16, 0.22, base + H, 12), steel); pole.position.set(sx, (base + H) / 2, -0.1); pole.castShadow = true; g.add(pole);
  }
  const beam = new THREE.Mesh(box(span * 2 + 0.4, 0.22, 0.22), steel); beam.position.set(0, base - 0.1, -0.1); g.add(beam);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffe08a, emissiveIntensity: 2.2 });
  for (const lx of [-2.6, 0, 2.6]) {
    const arm = new THREE.Mesh(box(0.05, 0.05, 0.6), steel); arm.position.set(lx, base + H + 0.3, 0.25); g.add(arm);
    const lamp = new THREE.Mesh(box(0.34, 0.1, 0.18), lampMat); lamp.position.set(lx, base + H + 0.27, 0.55); lamp.rotation.x = 0.5; g.add(lamp);
  }
  g.userData.isBillboard = true;
  return g;
}

// ---------- AI 3D props: normalise a GLB scene to stand on the ground at a given height ----------
export function fitModel(scene, height, rotY = 0, { shadow = false, clone = true } = {}) {
  const inst = clone ? scene.clone(true) : scene;
  inst.rotation.y = rotY;
  const holder = new THREE.Group(); holder.add(inst);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inst), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  inst.position.set(-c.x, -box.min.y, -c.z);
  holder.scale.setScalar(height / size.y);
  inst.traverse((m) => { if (m.isMesh) { m.castShadow = shadow; m.receiveShadow = false; } });
  return holder;
}

// ---------- original 24-hour mini-mart sign hanging over the lane where a mango shake waits ----------
let MART_TEX = null;
// optional partner artwork: if assets/sign_logo.png exists (a licensed file the owner adds), the sign shows it instead
export function setSignArt(img) { if (!img) return; const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; MART_TEX = t; }
function martTexture() {
  if (MART_TEX) return MART_TEX;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const x = cv.getContext('2d');
  x.fillStyle = '#ffffff'; x.beginPath(); x.roundRect(0, 0, 512, 256, 28); x.fill();
  x.fillStyle = '#1f4fd1'; x.beginPath(); x.roundRect(10, 10, 492, 236, 22); x.fill();
  x.fillStyle = '#ffd23f'; x.fillRect(10, 168, 492, 22); x.fillStyle = '#ff4fa3'; x.fillRect(10, 190, 492, 10);
  x.fillStyle = '#ffd23f'; x.font = "900 120px Fredoka, Rubik, Arial, sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('24', 120, 96);
  x.fillStyle = '#ffffff'; x.font = "800 62px Rubik, Arial, sans-serif"; x.direction = 'rtl';
  x.fillText('מיני', 360, 62); x.fillText('מרקט', 360, 128);
  x.font = "700 30px Rubik, Arial, sans-serif"; x.fillStyle = '#ffffff'; x.fillText('פתוח תמיד', 256, 222);
  MART_TEX = new THREE.CanvasTexture(cv); MART_TEX.colorSpace = THREE.SRGBColorSpace; MART_TEX.anisotropy = 8;
  return MART_TEX;
}
export function makeMartSign(laneX, side) {
  // pole on the curb, arm reaching over the lane, lit sign hanging right above the shake
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x2f3a4a, metalness: 0.5, roughness: 0.5 });
  const poleX = side * 3.85, top = 5.4;
  const pole = new THREE.Mesh(cyl(0.09, 0.12, top, 10), steel); pole.position.set(poleX, top / 2, 0); pole.castShadow = true; g.add(pole);
  const armL = Math.abs(poleX - laneX);
  const arm = new THREE.Mesh(box(armL, 0.09, 0.09), steel); arm.position.set((poleX + laneX) / 2, top - 0.1, 0); g.add(arm);
  const tex = martTexture();
  const face = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.5 });
  const board = new THREE.Mesh(box(2.0, 1.0, 0.12), [steel, steel, steel, steel, face, face]);
  board.position.set(laneX, top - 0.75, 0); board.castShadow = true; g.add(board);
  for (const dx of [-0.8, 0.8]) { const ch = new THREE.Mesh(box(0.03, 0.2, 0.03), steel); ch.position.set(laneX + dx, top - 0.18, 0); g.add(ch); }
  return g;
}
