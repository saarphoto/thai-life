// Small helpers: seeded RNG, math, and a vertex-colour geometry builder that bakes many
// primitive parts into ONE merged mesh (one draw call per building / prop / vehicle body).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Visual randomness (scenery) and gameplay randomness (spawns) use separate streams so a
// debug seed reproduces obstacle patterns regardless of how much scenery was built.
export const rngs = {
  vis: mulberry32(1234567),
  play: mulberry32(Date.now() & 0xffffffff),
};
export function seedPlay(seed) { rngs.play = mulberry32(seed); }
export const rv = () => rngs.vis();
export const pick = (arr, r = rv) => arr[Math.floor(r() * arr.length) % arr.length];
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

export function rbox(w, h, d, r = 0.06, seg = 2) {
  return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
}

function prep(geo) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

export function xform(o = {}) {
  _p.set(...(o.pos || [0, 0, 0]));
  _e.set(...(o.rot || [0, 0, 0]));
  _q.setFromEuler(_e);
  const s = o.scale;
  if (typeof s === 'number') _s.set(s, s, s); else _s.set(...(s || [1, 1, 1]));
  return _m.clone().compose(_p, _q, _s);
}

export class Builder {
  constructor() { this.parts = []; this.tex = []; }
  // Add a primitive with a flat colour, baked into the merged mesh.
  add(geo, color, o = {}) {
    const g = prep(geo);
    g.applyMatrix4(xform(o));
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    _c.set(color);
    if (o.jitter) {
      // subtle per-part shade variation for a hand-made look
      const k = 1 + (rv() - 0.5) * o.jitter;
      _c.multiplyScalar(k);
    }
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
    return this;
  }
  // Add a separately-materialled mesh (signs, textured panels, glass, emissive lights).
  mesh(geo, material, o = {}) {
    const m = new THREE.Mesh(geo, material);
    m.applyMatrix4(xform(o));
    if (o.cast) m.castShadow = true;
    this.tex.push(m);
    return m;
  }
  build(material, { cast = false, receive = false } = {}) {
    const group = new THREE.Group();
    if (this.parts.length) {
      const merged = mergeGeometries(this.parts, false);
      merged.computeBoundingSphere();
      const m = new THREE.Mesh(merged, material);
      m.castShadow = cast; m.receiveShadow = receive;
      group.add(m);
      for (const p of this.parts) p.dispose();
    }
    for (const t of this.tex) group.add(t);
    return group;
  }
}
