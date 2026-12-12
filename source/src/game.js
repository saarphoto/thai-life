// Game state, spawning, collisions, economy and power-ups for Bangkok Tuk Tuk Rush.
import * as THREE from 'three';
import { M, OBSTACLE_BUILDERS, LOW_TYPES, makeGate, makeTukTuk, coinGeometry, makeSpecialCoin, makeMoneyBag, makeHeart, makePowerUp, makeOfficer, POWER_TYPES, makeItemLabel, makeBillboard, fitModel, makeMartSign, makeLantern, makeBridge, makeSeaRamp } from './models.js';
import { rngs, clamp, lerp, damp, easeInOut } from './util.js';
import { contactShadowTexture } from './textures.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { writeSave } from './storage.js';

export const LANES = [-2.3, 0, 2.3];
const SPAWN_Z = 140;          // rows are created this far ahead (inside fog)
const PHW = 0.5, PHD = 0.92; // player half extents (forgiving)
const RAMP_T = 0.95, RAMP_H = 2.3, RAMP_Y0 = 0.8;
const LANE_T = 0.17;
const BRAKE_T = 1.1, BRAKE_CD = 1.2, BRAKES_START = 2, BRAKES_MAX = 3;
const MAX_COINS = 220;
export const POWER_DUR = { magnet: 8, turbo: 6, multiplier: 10, songkran: 5, fly: 5 };
export const LEVEL = { name: 'רחוב קאו סאן', length: 3800, speeds: [25, 30, 35, 39], tod: 'dusk' };
const HEART_AT = [0.42, 0.72];      // exactly two hearts per run, each in the open lane of a two-obstacle row
export const GOLD_AT = 0.8, GOLD_TARGET = 330;
const GOLD_SLOW = 2.2;
const INTRO_T = 2.8;
const G = 26, BIG_VY = 14;   // gravity for free falls; launch speed of the big ramp up onto the bus roofs
const SETS = [{ at: 0.37, kind: 'alley' }, { at: 0.66, kind: 'elephants' }, { at: 0.92, kind: 'alley' }]; // bus-roof jams removed // seconds of opening camera move
const TURBO_AT = [0.3, 0.62];
const STICKY_AT = [0.16, 0.76], STICKY_MAG = 6; // two plates of mango sticky rice per ride, each a 6 s coin magnet
        // the mango shake appears exactly twice per course // gold card only for players who banked enough coins

// repaint a textured material by rotating its hue (keeps all the painted detail, changes the colour scheme)
function hueShifted(mat, hue) {
  const m = mat.clone();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHue = { value: hue };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uHue;
      vec3 hueRot(vec3 c, float a){ const vec3 k = vec3(0.57735); float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca); }`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = max(hueRot(diffuseColor.rgb, uHue), 0.0);');
  };
  m.customProgramCacheKey = () => 'hue' + hue;
  return m;
}
const isSea = (id) => /sea$/.test(id || ''); // a water route: hktsea, bkksea, ...
// first-ride tutorial flags (road / water), kept on the device
function tutSeen() { try { return JSON.parse(localStorage.getItem('tl_tut') || '{}'); } catch (e) { return {}; } }
function markTut(k) { try { const t = tutSeen(); t[k] = 1; localStorage.setItem('tl_tut', JSON.stringify(t)); } catch (e) { /* private mode */ } }

// Phang Nga Bay foam: a soft white oval (objects) and a V-shaped wake behind your boat
let _foamGeo, _foamMat, _wakeMat, _shadowMat;
function seaFoamGeo() { if (!_foamGeo) { _foamGeo = new THREE.PlaneGeometry(1, 1); _foamGeo.rotateX(-Math.PI / 2); } return _foamGeo; }
function foamCanvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function speckle(g, x, y, r, n, a) { for (let i = 0; i < n; i++) { const ang = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r; g.fillStyle = `rgba(255,255,255,${a * (0.4 + Math.random() * 0.6)})`; g.beginPath(); g.arc(x + Math.cos(ang) * d, y + Math.sin(ang) * d * 0.9, 1 + Math.random() * 3, 0, 7); g.fill(); } }
function seaFoamMat() {
  if (!_foamMat) _foamMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: true, map: foamCanvas(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 26, 64, 64, 62); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.62, 'rgba(255,255,255,0)'); gr.addColorStop(0.74, 'rgba(255,255,255,0.6)'); gr.addColorStop(0.86, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.filter = 'blur(1px)'; for (let a = 0; a < 6.28; a += 0.05) speckle(g, 64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50, 8, 2, 0.45);
  }) });
  return _foamMat;
}
function seaWakeMat() {
  // procedural wake: churned water right behind the stern opening into two soft foam arms, broken up by moving noise
  if (!_wakeMat) _wakeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, opacity: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime; uniform float opacity;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        float v = vUv.y, back = 1.0 - v, u = vUv.x - 0.5;           // v = 1 at the stern
        float spread = 0.07 + back * 0.75, w = 0.018 + back * 0.05;
        float d = abs(abs(u) - spread);
        float arm = exp(-d*d/(w*w));
        float mid = exp(-u*u/(0.0015 + back*0.008)) * smoothstep(0.5, 1.0, v) * 0.55;
        float nz = n(vec2(vUv.x*14.0, vUv.y*22.0 + uTime*3.0)) * 0.6 + n(vec2(vUv.x*34.0, vUv.y*50.0 + uTime*5.0)) * 0.4;
        float a = (arm*0.8 + mid) * pow(v, 1.1) * smoothstep(1.0, 0.93, v) * smoothstep(0.3, 0.8, nz + 0.2);
        gl_FragColor = vec4(vec3(1.0), clamp(a, 0.0, 1.0) * opacity);
      }`,
  });
  return _wakeMat;
}

// Phang Nga Bay: every street obstacle maps onto a boat (taxi = speedboat, tuktuk = longtail) or a fishing net (low)
const SEA_MAP = { tuktuk: 'tuktuk', taxi: 'taxi', scooter: 'tuktuk', cart: 'taxi', vendor: 'tuktuk', bus: 'taxi', workzone: 'coconuts', cones: 'coconuts', durian: 'coconuts', luggage: 'coconuts', lowbarrier: 'coconuts', mangoes: 'coconuts', chair: 'coconuts', coconuts: 'coconuts' };
const r = () => rngs.play();
const ri = (n) => Math.floor(r() * n);
const chance = (p) => r() < p;

export class Game {
  constructor({ scene, camera, world, particles, sound, ui, save }) {
    this.mods = { bigCoin: 10, turboAdd: 0, hearts: 3, finishMul: 1, magnet: 0, cash: 1, shields: 0, revive: 0, turboCash: 1, magDur: 0, finishPct: 0 };
    Object.assign(this, { scene, camera, world, particles, sound, ui, save });
    this.state = 'menu';
    this.tuk = makeTukTuk({});
    this.tukScale = 0.68; // 30%+ smaller so it never hides the road ahead
    this.tuk.traverse((o) => { if (o.isMesh && o !== this.tuk.userData.shadow) o.castShadow = true; });
    scene.add(this.tuk);
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), M.bubble.clone());
    this.shieldMesh.material.color.set(0xffe7a0); this.shieldMesh.material.emissive.set(0xffb020);
    this.shieldMesh.scale.set(1.35, 1.45, 1.9); this.shieldMesh.position.set(0, 1.25, 0.05); this.shieldMesh.visible = false;
    this.tuk.add(this.shieldMesh);
    // power auras: show on the tuk itself which power is running
    const ringMat = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false });
    this.magnetRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.07, 8, 48), ringMat(0x5dffa0));
    this.magnetRing.rotation.x = -Math.PI / 2; this.magnetRing.position.y = 0.25; this.magnetRing.visible = false;
    this.magnetRing2 = this.magnetRing.clone(); this.magnetRing2.material = ringMat(0x5dffa0);
    this.tuk.add(this.magnetRing, this.magnetRing2);
    this.goldRing = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.09, 8, 40), ringMat(0xffd23f));
    this.goldRing.position.set(0, 3.1, 0); this.goldRing.rotation.x = -Math.PI / 2; this.goldRing.visible = false;
    this.tuk.add(this.goldRing);
    this.waterMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), M.bubble.clone());
    this.waterMesh.material.color.set(0x7fd3ff); this.waterMesh.material.emissive.set(0x2a8cff);
    this.waterMesh.scale.set(1.5, 1.6, 2.05); this.waterMesh.position.set(0, 1.25, 0.05); this.waterMesh.visible = false;
    this.tuk.add(this.waterMesh);
    // turbo: a blazing orange aura + an 'unstoppable' tag, so it is obvious you can smash through
    this.fireMesh = new THREE.Group(); this.fireMesh.visible = false; this.tuk.add(this.fireMesh);
    this.flames = [];
    for (const sx of [-0.32, 0.32]) {
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.6, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      for (const m of [outer, inner]) { m.geometry.translate(0, 0.5 * (m === outer ? 1 : 0.6), 0); m.rotation.x = Math.PI / 2; m.position.set(sx * 0.95, 0.28, 0.95); this.fireMesh.add(m); }
      this.flames.push(outer, inner);
    }
    this.tagInvuln = makeItemLabel('invuln'); this.tagInvuln.position.set(0, 4.1, 0); this.tagInvuln.scale.set(3.4, 0.85, 1); this.tagInvuln.visible = false;
    this.tuk.add(this.tagInvuln);
    // kite that lifts the tuk while flying
    const kite = makePowerUp('kite'); kite.children.slice(1).forEach((c) => kite.remove(c));
    kite.scale.setScalar(1.3); kite.position.set(0, 6.4, 0.8); kite.visible = false; this.tuk.add(kite); this.kiteMesh = kite;
    // Phuket's surfboard: rides under the vehicle while surfing
    const surf = makePowerUp('surf'); surf.children.slice(1).forEach((c) => surf.remove(c));
    surf.scale.set(2.4, 2.4, 2.4); surf.rotation.set(-0.5, -0.6, 0); surf.position.set(0, 0.1, 0); surf.visible = false; this.tuk.add(surf); this.surfMesh = surf;
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 5.2, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    line.position.set(0, 4.3, 0.4); line.scale.y = 0.75; line.rotation.x = 0.12; kite.userData.line = line; line.visible = false; this.tuk.add(line);
    // standard coins: one instanced draw call
    this.coinMesh = new THREE.InstancedMesh(coinGeometry(), M.coin10, MAX_COINS);
    this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinMesh.castShadow = true; this.coinMesh.frustumCulled = false;
    scene.add(this.coinMesh);
    this.coins = [];
    for (let i = 0; i < MAX_COINS; i++) this.coins.push({ active: false, x: 0, y: 0, z: 0, mag: false });
    this.pools = {};
    this.obstacles = [];
    this.items = []; // hearts, power-ups, special coins, bags
    this.decor = [];
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
    this.trauma = 0; this.shakeT = 0;
    this.camPos = new THREE.Vector3(0, 3.05, 5.3);
    this.reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.hintsShown = {};
    this.resetRun();
  }

  // swap the procedural body for the generated 3D model, fitted to the same footprint
  // Phangan: the player's tube is towed by a speedboat cruising just outside the lanes, ahead and to the right, on a long rope
  setTow(boat) {
    if (this.tow) { this.scene.remove(this.tow.g); this.tow = null; }
    if (!boat) return;
    const g = new THREE.Group(); g.add(boat);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 5), new THREE.MeshStandardMaterial({ color: 0xffe14d, roughness: 0.6 }));
    g.add(rope); this.scene.add(g);
    this.tow = { g, boat, rope, ph: 0 };
  }
  updateTow(dt) {
    const T = this.tow; if (!T) return;
    T.ph += dt;
    const bx = 5.4, bz = -13 + Math.sin(T.ph * 0.6) * 0.6;
    T.boat.position.set(bx, Math.sin(T.ph * 2.2) * 0.05, bz); T.boat.rotation.z = Math.sin(T.ph * 1.7) * 0.03;
    const a = new THREE.Vector3(this.x + 0.25, 0.55 + this.y, -0.9), b = new THREE.Vector3(bx - 0.3, 0.55, bz + 1.7);
    const d = b.clone().sub(a), L = d.length();
    T.rope.position.copy(a).addScaledVector(d, 0.5); T.rope.scale.set(1, L, 1);
    T.rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  }
  useTukModel(model, rotY = window.__tukRot ?? Math.PI * 1.5, driver = true, len = 3.05) {
    const u = this.tuk.userData;
    if (u.model) { u.chassis.remove(u.model); u.model = null; u.plateDone = false; } // switching vehicle (another city)
    model.rotation.y = rotY;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const k = len / Math.max(size.z, size.x);
    const holder = new THREE.Group();
    model.position.set(-c.x, -box.min.y, -c.z);
    holder.add(model); holder.scale.setScalar(k);
    model.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (o.material) { o.material.envMapIntensity = 1.0; for (const t of [o.material.map, o.material.normalMap]) if (t) { t.anisotropy = 8; t.needsUpdate = true; } } } }); // sharp paint even at a slant
    for (const ch of u.chassis.children) if (ch !== u.driver) ch.visible = false;
    for (const w of u.wheels) w.visible = false;
    if (u.driver) { u.driver.visible = driver; u.driver.scale.setScalar(window.__drvS ?? 0.82); u.driver.position.set(0, window.__drvY ?? -0.42, window.__drvZ ?? -0.05); }
    u.chassis.add(holder);
    u.model = holder;
    u.backZ = size.z * k / 2; u.topY = size.y * k;

  }

  // SIAM TOURS logo painted straight into the tuk-tuk model's own colour texture, on its yellow plate.
  // Every model triangle that sits on the plate area (seen from behind) is redrawn in texture space with
  // the plate graphic projected onto it, so the logo becomes part of the paint job, not a stuck-on part.
  addPlate(img) {
    this.plateImg = img;
    const u = this.tuk.userData; if (!img || !u.model || u.plateDone) return false;
    const ch = u.chassis;
    this.tuk.updateMatrixWorld(true);
    // printed on the back of the black canopy, like the ads on real Bangkok tuk-tuks. The logo is projected
    // from the chase camera's point of view, so it reads flat and undistorted on the curved roof.
    const W2 = window.__plW ?? 0.4, H2 = window.__plH ?? 0.125, back = u.backZ ?? 1.5;
    const C = new THREE.Vector3(0, window.__plY ?? (u.topY ? u.topY * 0.865 : 1.86), window.__plZ ?? 0.6); // follows the canopy height of whichever model is loaded
    const camL = new THREE.Vector3(0, 3.05 / this.tukScale, 5.3 / this.tukScale);
    const D = camL.clone().sub(C).normalize(), RT = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, D.z, -D.y).normalize();
    const cU = C.dot(UP);
    const inv = new THREE.Matrix4().copy(ch.matrixWorld).invert();
    // plate graphic: the plate's own yellow, logo in dark navy
    // wordmark only ("siamtours", without the temple-plane icon) so the letters can be as big as the plate allows
    const k = img.width / 1129, sx = 255 * k, sy = 51 * k, sw = 874 * k, sh = 150 * k;
    const lc = document.createElement('canvas'); lc.width = Math.round(sw); lc.height = Math.round(sh);
    const lx = lc.getContext('2d'); lx.drawImage(img, sx, sy, sw, sh, 0, 0, lc.width, lc.height);
    lx.globalCompositeOperation = 'source-in'; lx.fillStyle = window.__plCol ?? '#ffffff'; lx.fillRect(0, 0, lc.width, lc.height);
    let done = 0;
    u.model.traverse((mesh) => {
      if (done || !mesh.isMesh || !mesh.material || !mesh.material.map || !mesh.geometry.attributes.uv) return;
      const g = mesh.geometry, pos = g.attributes.position, uv = g.attributes.uv, idx = g.index;
      const M = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
      const n = idx ? idx.count : pos.count;
      const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      const tris = [];
      for (let i = 0; i < n; i += 3) {
        const ids = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2];
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, ids[k]).applyMatrix4(M);
        const st = v.map((p) => ({ s: (p.dot(RT) - (window.__plX ?? 0.035) + W2) / (2 * W2), t: (cU + H2 - p.dot(UP)) / (2 * H2) }));
        if (Math.max(...st.map((q) => q.s)) < 0 || Math.min(...st.map((q) => q.s)) > 1 || Math.max(...st.map((q) => q.t)) < 0 || Math.min(...st.map((q) => q.t)) > 1) continue;
        const nrm = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0])).normalize();
        if (nrm.dot(D) < 0.02) continue; // only surfaces the camera actually sees
        if ((v[0].y + v[1].y + v[2].y) / 3 < (window.__plMinY ?? 1.6)) continue; // the canopy only, not the seat below it
        tris.push(ids.map((id, k) => ({ s: st[k].s, t: st[k].t, u: uv.getX(id), w: uv.getY(id) })));
      }
      if (tris.length < 2) return;
      const mat = mesh.material.clone(); mesh.material = mat; // traffic tuk-tuks keep the original paint
      const src = mat.map.image, Wt = src.width * 2, Ht = src.height * 2; // 2x so the logo prints sharp
      const cv = document.createElement('canvas'); cv.width = Wt; cv.height = Ht;
      const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, Wt, Ht);
      const flip = mat.map.flipY;
      const px = (p) => [p.u * Wt, (flip ? 1 - p.w : p.w) * Ht];
      // sample the plate's own yellow at the middle triangle
      const mid = tris.reduce((b, t) => { const d = Math.hypot((t[0].s + t[1].s + t[2].s) / 3 - 0.5, (t[0].t + t[1].t + t[2].t) / 3 - 0.5); return d < b.d ? { d, t } : b; }, { d: 9, t: tris[0] }).t;
      const mp = mid.map(px), c0 = x.getImageData(Math.round((mp[0][0] + mp[1][0] + mp[2][0]) / 3), Math.round((mp[0][1] + mp[1][1] + mp[2][1]) / 3), 1, 1).data;
      const yellow = `rgb(${c0[0]},${c0[1]},${c0[2]})`;
      const aspect = lc.width / lc.height, plateAspect = W2 / H2;
      const lw = 0.88, lh = Math.min(0.9, lw * plateAspect / aspect);
      for (const t of tris) {
        const [a, b, c] = t.map(px);
        // affine (s,t) -> pixel from the triangle's three corners
        const ds1 = t[1].s - t[0].s, dt1 = t[1].t - t[0].t, ds2 = t[2].s - t[0].s, dt2 = t[2].t - t[0].t;
        const det = ds1 * dt2 - ds2 * dt1; if (Math.abs(det) < 1e-9) continue;
        const ax = ((b[0] - a[0]) * dt2 - (c[0] - a[0]) * dt1) / det, cxx = ((c[0] - a[0]) * ds1 - (b[0] - a[0]) * ds2) / det;
        const ay = ((b[1] - a[1]) * dt2 - (c[1] - a[1]) * dt1) / det, cyy = ((c[1] - a[1]) * ds1 - (b[1] - a[1]) * ds2) / det;
        const ex = a[0] - ax * t[0].s - cxx * t[0].t, ey = a[1] - ay * t[0].s - cyy * t[0].t;
        x.save();
        // clip to the triangle (grown half a pixel so no seams show)
        const gx = (a[0] + b[0] + c[0]) / 3, gy = (a[1] + b[1] + c[1]) / 3, grow = (p) => { const dx = p[0] - gx, dy = p[1] - gy, L = Math.hypot(dx, dy) || 1; return [p[0] + dx / L * 0.7, p[1] + dy / L * 0.7]; };
        const A = grow(a), B = grow(b), C = grow(c);
        x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.lineTo(C[0], C[1]); x.closePath(); x.clip();
        x.setTransform(ax, ay, cxx, cyy, ex, ey);
        x.beginPath(); x.rect(0, 0, 1, 1); x.clip();
        if (window.__plDebug) { x.fillStyle = '#ff00ff'; x.fillRect(0, 0, 1, 1); x.fillStyle = '#00ff00'; for (let i = 1; i < 10; i++) x.fillRect(0, i / 10 - 0.01, 1, 0.02); }
        x.drawImage(lc, (1 - lw) / 2, (1 - lh) / 2, lw, lh);
        x.restore();
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.flipY = flip; tex.colorSpace = mat.map.colorSpace; tex.wrapS = mat.map.wrapS; tex.wrapT = mat.map.wrapT; tex.channel = mat.map.channel; tex.anisotropy = 8;
      mat.map = tex; mat.needsUpdate = true;
      done = tris.length;
    });
    u.plateDone = done > 0;
    return done;
  }
  // AI 3D models for the last procedural obstacles: cones, vegetable vendor, ramp, traffic officer
  setProps(p) {
    this.props = p;
    const om = this.objModels || (this.objModels = {});
    if (p.cones) om.cones = { scene: p.cones.scene, rotY: window.__coneRot ?? 0 };
    if (p.vendor) om.vendor = { scene: p.vendor.scene, rotY: window.__vendRot ?? Math.PI * 1.5 };
    for (const t of ['cones', 'vendor', 'ramp']) this.pools[t] = [];
  }
  // short phone vibrations (Android; iPhones ignore them)
  buzz(p) { try { if (navigator.vibrate && !this.save.muted) navigator.vibrate(p); } catch (e) {} }
  // a glowing finish-style line across the road where your best distance is
  placeRecordFlag(z) {
    const g = new THREE.Group();
    const glow = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 0.7), glow); line.rotation.x = -Math.PI / 2; line.position.y = 0.04; g.add(line);
    const steel = new THREE.MeshStandardMaterial({ color: 0x2f3a4a, metalness: 0.5, roughness: 0.5 });
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const x = cv.getContext('2d');
    x.fillStyle = '#ffd23f'; x.beginPath(); x.roundRect(0, 0, 512, 128, 24); x.fill();
    x.fillStyle = '#0b2a6b'; x.font = "800 64px Rubik, sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl'; x.fillText('השיא שלך', 256, 68);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8), steel); pole.position.set(side * 3.9, 1.3, 0); g.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide })); flag.position.set(side * 3.9 - side * 1.25, 2.3, 0); g.add(flag);
    }
    g.position.z = z; g.userData.record = true;
    this.scene.add(g); this.decor.push({ group: g });
    this.recordFlag = g;
  }
  setBillboards(texs) { this.bbTex = texs.filter(Boolean); }
  // a SIAM TOURS billboard every ~260 m, alternating sides, angled toward the oncoming tuk-tuk
  placeBillboard(z) {
    if (!this.bbTex || !this.bbTex.length) return;
    const i = this.bbCount++ % this.bbTex.length;
    const bb = makeBillboard(this.bbTex[i].R);
    bb.position.set(0, 0, z);
    this.scene.add(bb); this.decor.push({ group: bb });
  }

  // generated 3D models for obstacles: { type: { scene, rotY } }
  setObstacleModels(models) { this.objModels = models; }
  // another city: some obstacle types get that city's own models; pooled obstacles are rebuilt with them
  setCityModels(map) {
    this.cityModels = map;
    for (const k of Object.keys(this.pools)) if (!k.startsWith('item_')) this.pools[k] = [];
  }
  dressWithModel(o, type) {
    const m = (this.cityModels && this.cityModels[type]) || (this.objModels && this.objModels[type]);
    if (!m) return;
    const FIT = { // target footprint in world units: w (x), l (z), fit = which axis decides the scale
      taxi: { w: 1.8, l: 3.9, fit: 'l' }, scooter: { w: 0.75, l: 1.8, fit: 'l' }, bus: { w: 2.1, l: 8.8, fit: 'l' },
      cart: { w: 1.9, l: 1.6, fit: 'max' }, chair: { w: 1.55, l: 1.6, fit: 'max' }, workzone: { w: 1.9, l: 0.8, fit: 'w' },
      coconuts: { w: 1.6, l: 1.1, fit: 'w' }, luggage: { w: 1.6, l: 0.9, fit: 'w' }, durian: { w: 1.4, l: 1.2, fit: 'w' },
      lowbarrier: { w: 1.85, l: 0.6, fit: 'w' }, mangoes: { w: 1.5, l: 1.0, fit: 'w' }, elephant: { w: 1.6, l: 3.4, fit: 'l' },
      tuktuk: { w: 1.6, l: 3.0, fit: 'l' },
      cones: { w: 1.7, l: 0.7, fit: 'w' }, vendor: { w: 1.7, l: 2.4, fit: 'max' },
    }[type];
    if (!FIT) return;
    const inst = m.scene.clone(true);
    if (m.tint) inst.traverse((c) => { if (c.isMesh) { c.material = c.material.clone(); c.material.color.multiply(new THREE.Color(m.tint)); } });
    if (m.hue) inst.traverse((c) => { if (c.isMesh) c.material = hueShifted(c.material, m.hue); }); // same model as the player's vehicle: repainted another colour
    inst.rotation.y = m.rotY || 0;
    const holder = new THREE.Group(); holder.add(inst);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inst);
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    let k = FIT.fit === 'l' ? FIT.l / size.z : FIT.fit === 'w' ? FIT.w / size.x : Math.min(FIT.w / size.x, FIT.l / size.z);
    k = Math.min(k, FIT.w * 1.15 / size.x);
    if (m.len) k = m.len / Math.max(size.z, size.x); // a city vehicle used as traffic: same size as the player's own
    if (o.low && size.y * k > 1.15) k = 1.15 / size.y; // anything you jump over stays knee-high, so a clean jump never looks like a crash
    inst.position.set(-c.x, -box.min.y, -c.z);
    if (m.sink) inst.position.y -= size.y * m.sink; // boats and nets sit in the water, not on it
    holder.scale.setScalar(k);
    inst.traverse((c2) => { if (c2.isMesh) c2.castShadow = true; });
    // replace the procedural look, keep the same collision box; keep blinking indicators for lane-changers
    const keep = o.group.userData.indicator;
    for (const ch of [...o.group.children]) o.group.remove(ch);
    o.group.add(holder); o.group.userData.holder = holder;
    if (type === 'bus') { o.roofH = size.y * k; o.h = o.roofH; }
    if (keep) {
      for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), keep); b.position.set(sx * size.x * k * 0.48, size.y * k * 0.32, size.z * k * 0.5); o.group.add(b); }
    }
    if (type === 'elephant') o.group.userData.body = holder;
    if (isSea(this.cityId)) { // a ring of white foam where the boat or raft meets the water, and a gentle bob
      const f = new THREE.Mesh(seaFoamGeo(), seaFoamMat()); const w = Math.max(size.x, size.z) * k; f.scale.set(Math.max(size.x * k, 1.2) * 1.45, 1, Math.max(size.z * k, 1.2) * 1.3); f.position.y = 0.2; f.renderOrder = 2;
      o.group.add(f); o.group.userData.bob = holder; o.group.userData.bobPh = Math.random() * 6.28; holder.userData.w = w;
    }
  }

  // ---------- pools ----------
  // street: a soft dark contact shadow under every car, cart and crate so it sits on the asphalt; vehicles get a little suspension bounce
  // the bay's 'attraction hour': the crossing obstacle becomes a banana boat towed by a speedboat, a jet ski or a kayak
  // the shake (turbo) only turns up on an ordinary stretch: never in a special row, and never with a bridge / parasail,
  // the city event (rush hour, attractions...), a heart row or a set piece coming up while the turbo is still running
  calmAhead(rowDist, kind, special) {
    if (special || !['double', 'coins', 'ramp', 'jumprow', 'zigzag', 'closure'].includes(kind)) return false;
    const L = LEVEL.length, ahead = (POWER_DUR.turbo + (this.mods.turboAdd || 0) + 2) * Math.max(this.speed, 18) * 1.4 + 40;
    const clash = (at) => at >= rowDist - 20 && at <= rowDist + ahead;
    for (let i = this.bridgeIdx; i < this.bridgeAt.length; i++) if (clash(this.bridgeAt[i] * L)) return false;
    const ev = this.cityEvent; if (ev && rowDist + ahead > ev.from - 60 && rowDist < ev.from + ev.len) return false;
    for (let i = this.heartIdx; i < HEART_AT.length; i++) if (clash(HEART_AT[i] * L)) return false;
    const sets = this.sets || SETS; for (let i = this.setIdx; i < sets.length; i++) if (clash(sets[i].at * L)) return false;
    return true;
  }
  // the bay's 'bridge': a parasail flying low across the lanes, towed by a speedboat off to the side; the ramp throws you into it
  makeParasail() {
    const A = this.seaAttr, g = new THREE.Group();
    const p = A.para.clone(true); const b = new THREE.Box3().setFromObject(p), sz = b.getSize(new THREE.Vector3());
    const sc = 4.4 / Math.max(sz.x, sz.z); p.scale.multiplyScalar(sc); p.updateMatrixWorld(true); // about one lane and a half wide: it reads as over the ramp lane only
    const b2 = new THREE.Box3().setFromObject(p), c = b2.getCenter(new THREE.Vector3());
    const sway = new THREE.Group(); p.position.set(-c.x, 1.3 - b2.min.y, -c.z); sway.add(p); g.add(sway); // the rider's feet hang about 1.3 m above the water
    g.userData.sway = sway; g.userData.lamps = [];
    if (A.speed) { const sb = A.speed.clone(true); const bb = new THREE.Box3().setFromObject(sb), s2 = bb.getSize(new THREE.Vector3()); sb.scale.multiplyScalar(3.8 / Math.max(s2.x, s2.z)); sb.rotation.y = Math.PI * 0.5; sb.position.set(9.5, -0.1, -16); g.add(sb); }
    const top = new THREE.Vector3(0.3, 1.9, 0), end = new THREE.Vector3(9.5, 0.9, -14.5), mid = top.clone().add(end).multiplyScalar(0.5), len = top.distanceTo(end);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 5), new THREE.MeshStandardMaterial({ color: 0xf2e2c0 }));
    rope.position.copy(mid); rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(top).normalize()); g.add(rope);
    return g;
  }
  dressAttraction(o) {
    const A = this.seaAttr; if (!A) return;
    const kinds = (A.kinds || ['banana', 'jetski', 'kayak']).filter((k) => A[k] || (k === 'elephant' && this.objModels && this.objModels.elephant)); if (!kinds.length) return;
    const k = kinds[(this.attrN = (this.attrN || 0) + 1) % kinds.length];
    for (const ch of [...o.group.children]) o.group.remove(ch);
    const g = new THREE.Group(); o.group.add(g);
    const put = (src, L) => { const m = src.clone(true); const b = new THREE.Box3().setFromObject(m), sz = b.getSize(new THREE.Vector3()); const sc = L / Math.max(sz.x, sz.z); m.scale.multiplyScalar(sc); m.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(m), c = b2.getCenter(new THREE.Vector3()); m.position.set(-c.x, -b2.min.y - (b2.max.y - b2.min.y) * 0.1, -c.z); const h = new THREE.Group(); h.add(m); return h; };
    // models face +x; the crossing comes from the right and heads left, so they turn to face -x
    if (k === 'banana') {
      const ban = put(A.banana, 3.2); ban.rotation.y = Math.PI; g.add(ban);
      if (A.speed) { const sb = put(A.speed, 3.6); sb.rotation.y = Math.PI; sb.position.x = -6.5; g.add(sb); }
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 4.6, 5), new THREE.MeshStandardMaterial({ color: 0xf2e2c0 })); rope.rotation.z = Math.PI / 2; rope.position.set(-3.6, 0.45, 0); g.add(rope);
    } else if (k === 'jetski') { const j = put(A.jetski, 2.1); j.rotation.y = Math.PI; g.add(j); }
    else if (k === 'elephant') { const em = this.objModels && this.objModels.elephant; if (em) { const src = em.scene.clone(true); src.rotation.y = em.rotY || 0; const w = new THREE.Group(); w.add(src); const e = put(w, 3.4); e.rotation.y = -Math.PI / 2; g.add(e); } }
    else if (k === 'vendor') { const v = put(A.vendor, 3.0); v.rotation.y = Math.PI; g.add(v); }
    else if (k === 'longtail') { const v = put(A.longtail, 3.6); v.rotation.y = Math.PI; g.add(v); }
    else { const kk = put(A.kayak, 2.4); kk.rotation.y = Math.PI; g.add(kk); }
    if (A.player && k === A.player) g.traverse((c) => { if (c.isMesh) c.material = hueShifted(c.material, 2.2); });
    const f = new THREE.Mesh(seaFoamGeo(), seaFoamMat()); f.scale.set(k === 'banana' ? 4.2 : 3.2, 1, 1.6); f.position.y = 0.2; f.renderOrder = 2; o.group.add(f);
    o.group.userData.body = g; o.group.userData.wave = null; o.attr = k; o.h = 1.5; o.low = false; o.hw = { banana: 1.6, jetski: 1.05, kayak: 1.2, vendor: 1.5, longtail: 1.7, elephant: 1.5 }[k]; // a real collision: costs a heart (jumping a ramp over it still works)
  }
  repaint(mat, hue) { return hueShifted(mat, hue); }
  groundShadow(o, type) {
    o.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(o.group); if (box.isEmpty()) return;
    const sx = box.max.x - box.min.x, sz = box.max.z - box.min.z; if (!(sx > 0.2 && sz > 0.2) || sx > 12) return;
    if (!_shadowMat) _shadowMat = new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false, opacity: 0.85 });
    const m = new THREE.Mesh(seaFoamGeo(), _shadowMat); m.scale.set(sx * 1.25, 1, sz * 1.18); m.position.set((box.max.x + box.min.x) / 2 - o.group.position.x, 0.02, (box.max.z + box.min.z) / 2 - o.group.position.z); m.renderOrder = 1;
    o.group.add(m);
    if (['taxi', 'tuktuk', 'scooter', 'bus', 'cart', 'vendor'].includes(type)) {
      const body = o.group.userData.holder; if (body && !o.group.userData.bob) { o.group.userData.bob = body; o.group.userData.bobPh = Math.random() * 6.28; o.group.userData.bobAmp = 0.25; }
    }
  }
  dressRamp(o) {
    if (isSea(this.cityId) || this.trailKind) { // a wooden ramp on two barrels (afloat on the water, on the ground on a trail)
      for (const ch of o.group.children) if (ch !== o.group.userData.label && ch !== o.group.userData.arrow && ch !== o.group.userData.noLabel) ch.visible = false;
      const r = makeSeaRamp(); o.group.add(r.group); o.group.userData.mats = r.mats; o.dressed = true;
      if (isSea(this.cityId)) { const f = new THREE.Mesh(seaFoamGeo(), seaFoamMat()); f.scale.set(3.0, 1, 4.2); f.position.y = 0.2; f.renderOrder = 2; o.group.add(f); }
      return;
    }
    const p = this.props && this.props.ramp; if (!p) return;
    const inst = p.scene.clone(true); inst.rotation.y = window.__rampRot ?? Math.PI * 1.5;
    const holder = new THREE.Group(); holder.add(inst); holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inst), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    inst.position.set(-c.x, -box.min.y, -c.z);
    holder.scale.set(1.95 / size.x, (window.__rampH ?? 1.05) / size.y, 2.9 / size.z);
    const mats = []; inst.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.material = m.material.clone(); mats.push(m.material); } });
    o.group.userData.mats = mats; // own copies, so a trap ramp can turn red without painting every ramp
    for (const ch of o.group.children) if (ch !== o.group.userData.label && ch !== o.group.userData.arrow && ch !== o.group.userData.noLabel) ch.visible = false;
    o.group.add(holder); o.dressed = true;
  }
  paintTrap(o, on) {
    const ud = o.group.userData; ud.noLabel.visible = false; ud.top.material = on ? M.chevronRed : M.chevron;
    for (const m of ud.mats || []) { if (m.color) m.color.setHex(on ? 0xff4a4a : 0xffffff); if (m.emissive) { m.emissive.setHex(on ? 0x6a0000 : 0x000000); m.emissiveIntensity = 1; } }
  }
  walkerKinds() { const p = this.props || {}; return ['walkerA', 'walkerB', 'walkerC'].filter((k) => p[k] && p[k].animations && p[k].animations.length); }
  // a beach-goer walking down the sand ahead of you, away from the camera (one of the animated pedestrians)
  dressPed(o) {
    const kinds = this.walkerKinds(); if (!kinds.length) return;
    const src = this.props[kinds[(this.pedN = (this.pedN || 0) + 1) % kinds.length]];
    const holder = fitModel(skClone(src.scene), 1.74 + Math.random() * 0.12, 0, { clone: false });
    const inst = holder.children[0];
    const mixer = new THREE.AnimationMixer(inst); const act = mixer.clipAction(src.animations[0]); act.play(); act.time = Math.random() * 3; act.timeScale = 0.95 + Math.random() * 0.2;
    holder.rotation.y = Math.PI; // the models face +z: turned to walk away down the beach
    holder.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.frustumCulled = false; } });
    for (const ch of [...o.group.children]) o.group.remove(ch);
    o.group.add(holder); o.group.userData.mixer = mixer;
  }
  getObstacle(type) {
    if (isSea(this.cityId) && SEA_MAP[type]) {
      type = SEA_MAP[type]; // the bay: street obstacles become boats and fishing nets
      // out on the water most obstacles are things, not people: buoys, a swim platform, river boulders, floating logs, buoy lines.
      // people (kayaks, jet skis, banana boats) only come in the short attraction moments
      const river = this.cityId === 'cnxsea' || this.cityId === 'bkksea', craft = this.cityId === 'cnxsea' || this.cityId === 'ptysea';
      if (type === 'tuktuk' && (craft || r() < 0.4)) type = river ? (this.cityId === 'cnxsea' ? 'boulder' : 'navbuoy') : (r() < 0.55 ? 'navbuoy' : 'pontoon');
      else if (type === 'coconuts' && r() < 0.45) type = river ? 'logs' : 'floatline';
    }
    // the beach track: people strolling on the sand instead of tuk-tuks, and only some of the cars are jeeps
    if (this.beachFolk && this.walkerKinds().length && (type === 'tuktuk' || (type === 'taxi' && r() < 0.5))) type = 'beachped';
    const pool = this.pools[type] || (this.pools[type] = []);
    let o = pool.pop();
    if (!o) {
      const d = OBSTACLE_BUILDERS[type]();
      o = { type, ...d };
      o.group.traverse((m) => { if (m.isMesh && !d.surface && !d.puddle) m.castShadow = true; });
      if (type === 'beachped') this.dressPed(o); else this.dressWithModel(o, type);
      if (type === 'ramp') this.dressRamp(o);
      if (isSea(this.cityId) && type === 'wave') this.dressAttraction(o);
      if (d.floats) { const f = new THREE.Mesh(seaFoamGeo(), seaFoamMat()); f.scale.set(d.hw * 2.6, 1, d.hd * 2.6); f.position.y = 0.2; f.renderOrder = 2; o.group.add(f); o.group.userData.bob = o.group.children[0]; o.group.userData.bobPh = Math.random() * 6.28; o.group.userData.bobAmp = 1; }
      if (!isSea(this.cityId) && !d.surface && !d.puddle && !d.wave && !o.fallable && !o.fwable && !o.group.userData.rope && type !== 'ramp') this.groundShadow(o, type);
    }
    o.warned = false; o.blockRow = false; o.big = false; o.hit = false; o.passed = false; o.hinted = false; o.hintJump = false; o.used = false; o.decorOnly = false; o.cross = null; o.trap = false; if (o.fallable) { o.fall = { t: -1, done: false }; o.group.userData.nut.position.y = 8.8; } if (o.fwable) o.fw = { t: -1 }; if (o.group.userData.noLabel) this.paintTrap(o, false); o.group.scale.setScalar(1); o.move = null; o.own = type === 'beachped' ? 1.3 : 0; o.roll = null; o.flip = 0; o.knock = null;
    o.group.visible = true; o.group.rotation.set(0, 0, 0); o.group.position.y = 0;
    if (type === 'ramp') { o.hd = 1.4; o.rampH = 0.8; }
    this.scene.add(o.group);
    this.obstacles.push(o);
    return o;
  }
  releaseObstacle(o) {
    this.scene.remove(o.group);
    if (o.group.userData.indicator) o.group.userData.indicator.emissiveIntensity = 0.15;
    (this.pools[o.type] || (this.pools[o.type] = [])).push(o);
  }
  getItem(kind) {
    const key = 'item_' + kind;
    const pool = this.pools[key] || (this.pools[key] = []);
    let it = pool.pop();
    if (!it) {
      let g;
      if (kind === 'heart') g = makeHeart();
      else if (kind === 'c50') g = makeSpecialCoin(50);
      else if (kind === 'c100') g = makeSpecialCoin(100);
      else if (kind === 'bag') g = makeMoneyBag();
      else if (kind === 'lantern') g = makeLantern();
      else { g = makePowerUp(kind); if (kind === 'sticky') { const lb = makeItemLabel('sticky'); lb.scale.set(2.2, 0.55, 1); lb.position.y = 1.05; g.add(lb); } }
      it = { kind, group: g };
    }
    it.active = true; it.mag = false; it.group.visible = true; it.group.scale.setScalar(1);
    this.scene.add(it.group);
    this.items.push(it);
    return it;
  }
  releaseItem(it) { this.scene.remove(it.group); it.active = false; (this.pools['item_' + it.kind]).push(it); }

  // ---------- run lifecycle ----------
  resetRun() {
    for (const o of this.obstacles) this.releaseObstacle(o);
    this.obstacles = [];
    for (const it of this.items) this.releaseItem(it);
    this.items = [];
    for (const d of this.decor) this.scene.remove(d.group);
    this.decor = [];
    for (const c of this.coins) c.active = false;
    this.particles.clear();
    Object.assign(this, {
      lane: 1, x: 0, laneFrom: 0, laneTo: 0, laneT: 1, jumpT: -1, y: 0,
      speed: 12, runTime: 0, dist: 0, hearts: this.mods.hearts, hitsTaken: 0, bigCoins: 0, shakesTaken: 0, maxMult: 1, heartsTaken: 0, bigMissed: 0, midT: 0, usedMid: false, rampJumps: 0, earnings: 0, coinsCollected: 0,
      invuln: 0, hitSlow: 1, brakeT: 0, brakeCd: 0, puddleT: 0, shields: this.mods.shields || 0, revived: false, finishPctBonus: 0,
      power: { magnet: 0, turbo: 0, multiplier: 0, songkran: 0, fly: 0 }, brakes: BRAKES_START + (this.mods.brakes || 0), heartIdx: 0, recordPlaced: false, recordPassed: false, recordFlag: null, setIdx: 0, alley: null, eleRows: 0, air: false, vy: 0, roofY: 0, chain: 0, maxChain: 0, mult: 1, nearSlow: 0, nextBill: 120, bbCount: 0, turboIdx: 0, zig: 0, sinceRest: 0, restEvery: 13, slowT: 0, goldDone: false, goldSpawned: false, goldGot: false, coinsSpawned: 0, nextBig: 5, graceT: 0, flyY: 0, prevPow: {}, turboF: 1, rampY: 0, onRamp: false, hornCd: 0, hornT: 0,
      stage: 1, stageDist: 0, stageLen: LEVEL.length, prevHd: 0, finishBonus: 0, won: false, lastTier: 0,
      ahead: 46, prevSafe: 1, rowIndex: 0, nextHeart: 1e9, nextPower: 14 + r() * 6,
      combo: 0, comboT: 0, cleanDist: 0, wobble: 0, banked: false, dieT: 0, hitstop: 0,
      lastRowGapExtra: 0, nearMisses: 0, newRecord: false, prevGap: 30, hurtT: 0, nextSafe: 1,
    });
    this.tuk.position.set(0, 0, 0);
    this.camPos.set(0, 3.05, 5.3);
  }

  startRun() {
    this.resetRun();
    this.state = 'playing'; this.goldTarget = GOLD_TARGET;
    // each city's signature moment: a ~20 s stretch somewhere in the middle of the street, a different spot every ride
    const ev = {
      bkk: { id: 'rush', title: '🚦 שעת עומס!', name: 'מוניות וטוק־טוקים עוברים נתיב · השחל ביניהם בלי לגעת' },
      cnx: { id: 'lanterns', title: '🏮 פסטיבל הפנסים!', name: 'פגיעה בפיל מורידה לב. על הרמפה בצד תופסים פנסים' },
      hkt: { id: 'flood', title: '🌊 הצפה!', name: 'שלוליות ענקיות · כל כניסה למים סוחפת לך כסף' },
      hktsea: { id: 'waves', title: '🍌 שעת האטרקציות!', name: 'סירות בננה, אופנועי ים וקיאקים חוצים את המפרץ · עבור ביניהם בלי לגעת ותקבל בונוס' },
      usmsea: { id: 'waves', title: '🍌 שעת האטרקציות!', name: 'סירות בננה, אופנועי ים וקיאקים חוצים את הים · עבור ביניהם בלי לגעת ותקבל בונוס' },
      kpgsea: { id: 'waves', title: '🍌 שעת האטרקציות!', name: 'סירות בננה, אופנועי ים וקיאקים חוצים את הים · עבור ביניהם בלי לגעת ותקבל בונוס' },
      ptysea: { id: 'waves', title: '🍌 שעת האטרקציות!', name: 'סירות בננה, אופנועי ים וקיאקים חוצים את הים · עבור ביניהם בלי לגעת ותקבל בונוס' },
      bkksea: { id: 'waves', title: '🛶 השוק הצף!', name: 'סירות של מוכרות פירות חוצות את התעלה · עבור ביניהן בלי לגעת ותקבל בונוס' },
      cnxsea: { id: 'waves', title: '🐘 פילים בנהר!', name: 'פילים חוצים את הנהר · עבור ביניהם בלי לגעת ותקבל בונוס' },
      pty: { id: 'fireworks', title: '🎆 פסטיבל הזיקוקים!', name: 'זיקוק שמהבהב על הכביש עומד להתפוצץ. צא מהנתיב שלו' },
      kpg: { id: 'party', title: '🌕 מסיבת ירח מלא!', name: 'חבלי אש חוסמים נתיבים. עבור בלי לגעת ותקבל בונוס' },
      usm: { id: 'coco', title: '🥥 קוקוסים נופלים!', name: 'צל עגול על החול = קוקוס שעומד ליפול. צא מהצל' },
    }[this.cityId || 'bkk'];
    this.cityEvent = ev ? { ...ev, from: LEVEL.length * (0.36 + r() * 0.2), len: 560, n: 0, shown: false, done: false, hits0: 0 } : null;
    this.sea = isSea(this.cityId); this.trail = this.sea ? null : this.trailKind || null;
    // a jungle trail has elephants crossing twice and no market alleys; the beach and the water have neither
    this.sets = this.trail === 'forest' ? [{ at: 0.37, kind: 'elephants' }, { at: 0.8, kind: 'elephants' }] : this.trail || this.sea ? [] : SETS;
    this.lanterns = 0; this.stickyIdx = 0; this.stickyTaken = 0; this.surfing = false; this.surfDue = false; this.rushBonus = 0; this.floodLost = 0;
    this.bridges = []; this.bridgeIdx = 0; this.bridgeAt = [0.2 + r() * 0.06, 0.55 + r() * 0.06, 0.82 + r() * 0.05]; // 3 overpasses per street, a bit different each ride
    if (!this.sea && !this.trail) { const gate = makeGate(false); gate.position.set(0, 0, -26); this.scene.add(gate); this.decor.push({ group: gate }); } // no street arch out on the water
    this.finishPlaced = false;
    // how-to hints only on the player's very first ride on the road and very first ride on the water
    this.tutKey = this.sea ? 'sea' : 'road'; this.tutor = !tutSeen()[this.tutKey];
    if (this.tutor) this.ui.showHint('החלק ◀ ▶ כדי להחליף נתיב', 3.2);
    this.ui.setBrakes(this.brakes); this.ui.setMult(1, false);
    this.hintsShown = this.tutor ? { lanes: true } : { lanes: true, ramp: true, jam: true };
  }

  // ---------- opening shot: close-up on the tuk-tuk, then a drone-style pull-back into the chase view ----------
  beginIntro() {
    this.state = 'intro'; this.introT = INTRO_T; this.speed = 0;
    this.spawnRows(0); // coins and obstacles are already on the road during the opening shot
    this.ui.hideHint();
    this.camPos.set(this.x, 3.05, 5.3);
    document.body.dataset.screen = 'intro'; // HUD fades out for the cinematic shot
  }
  endIntro() {
    if (this.state !== 'intro') return;
    this.state = 'playing'; this.introT = 0; if (this.mods.magnet > 0) this.power.magnet = this.mods.magnet;
    this.camPos.copy(this.camera.position);
    document.body.dataset.screen = 'play';
    if (this.tutor) this.ui.showHint('החלק ◀ ▶ כדי להחליף נתיב', 2.6);
  }

  // ---------- level: one location, finite length, speed steps up every quarter ----------
  stageName() { return LEVEL.name; }
  tier() { return Math.min(3, Math.floor((this.dist / LEVEL.length) * 4)); }
  baseSpeed(atDist = this.dist) {
    const p = clamp(atDist / LEVEL.length, 0, 1);
    const tier = Math.min(3, Math.floor(p * 4));
    const fin = Math.max(0, p - 0.8) / 0.2; // the last 20%: everything you've got
    return LEVEL.speeds[tier] + (p * 4 - tier) * 1.2 + fin * 6;
  }
  difficulty(atDist = this.dist) { const p = clamp(atDist / LEVEL.length, 0, 1); return p + Math.max(0, p - 0.8) * 1.25; }

  // ---------- spawning ----------
  spawnRows(dz) {
    if (!this.finishPlaced && LEVEL.length - this.dist < SPAWN_Z + 20) {
      this.finishPlaced = true;
      const gate = makeGate(true); gate.position.set(0, 0, -(LEVEL.length - this.dist)); this.scene.add(gate); this.decor.push({ group: gate });
    }
    this.ahead -= dz;
    while (this.ahead < SPAWN_Z) {
      const rowDist = this.dist + this.ahead;
      if (rowDist > LEVEL.length - 25) { this.ahead = 1e9; break; } // nothing past the finish line
      if (!this.recordPlaced && this.save.bestDist > 150 && rowDist > this.save.bestDist) { this.recordPlaced = true; this.placeRecordFlag(-(this.save.bestDist - this.dist)); }
      const gap = this.spawnRow(-this.ahead, rowDist);
      this.ahead += gap;
      this.clearCoinsBeforeObstacles();
    }
  }
  // fairness: a coin on the road must never sit right in front of something you'd crash into, or the coin hides it.
  // Keeps a clear stretch of road (about 0.25 s at speed) before every solid obstacle in that lane, including a car that is about to cut in.
  clearCoinsBeforeObstacles() {
    const gapM = Math.max(6, this.speed * 0.25);
    for (const o of this.obstacles) {
      if (o.ramp || o.decorOnly || o.puddle || o.cross || o.z > -10) continue;
      const lanes = o.move ? [o.move.from, o.move.to] : [o.x];
      for (const c of this.coins) {
        if (!c.active || c.y > 1.6 || c.z <= o.z || c.z - o.z > (o.hd || 1) + gapM) continue;
        if (!lanes.some((x) => Math.abs(c.x - x) < 0.6)) continue;
        if (this.obstacles.some((r) => r.ramp && Math.abs(r.x - c.x) < 0.6 && r.z > o.z && r.z < c.z + 3)) continue; // the ramp before it lifts you over
        c.active = false; if (this.coinsSpawned > 0) this.coinsSpawned--;
      }
    }
  }

  spawnRow(z, rowDist) {
    this.noCoinRow = false;
    const d = this.difficulty(rowDist);
    const vEst = this.baseSpeed(rowDist);
    const idx = this.rowIndex++;
    // the one guaranteed lane; a two-lane switch is allowed when there is room for it
    // the safe lane was chosen by the previous row so its spacing could account for the switch
    let safe = this.nextSafe ?? (this.mods.noMid ? 0 : 1);
    const others = [0, 1, 2].filter((l) => l !== safe);
    let kind, special = null;
    let zigRow = false;
    if (idx < 1) kind = 'coins';
    else if (this.zig > 0) { kind = 'double'; this.zig--; zigRow = true; }
    else if (this.alley) { kind = 'alleyRow'; }
    else if (this.eleRows > 0) { kind = 'eleRow'; this.eleRows--; }
    else if (this.cityEvent && rowDist > this.cityEvent.from && rowDist < this.cityEvent.from + this.cityEvent.len) {
      const ev = this.cityEvent, n = ev.n++;
      if (ev.id === 'lanterns') kind = n % 2 ? 'lanternSky' : 'eleCross';
      else if (ev.id === 'rush') kind = 'rushRow';
      else if (ev.id === 'coco') kind = 'cocoRow';
      else if (ev.id === 'party') kind = 'partyRow';
      else if (ev.id === 'fireworks') kind = 'fwRow';
      else if (ev.id === 'waves') kind = n % 2 ? 'double' : 'waveRow'; // attractions every other row, a normal row between them
      else kind = 'floodRow';
    }
    else if (idx > 5 && this.bridgeIdx < this.bridgeAt.length && rowDist > this.bridgeAt[this.bridgeIdx] * LEVEL.length) { kind = 'bridge'; this.bridgeIdx++; }
    else if (idx > 3 && this.setIdx < (this.sets || SETS).length && rowDist > (this.sets || SETS)[this.setIdx].at * LEVEL.length) { kind = (this.sets || SETS)[this.setIdx++].kind; }
    else if (idx > 4 && d < 0.8 && this.sinceRest >= this.restEvery) { kind = 'coins'; this.sinceRest = 0; this.restEvery = 12 + ri(5); } // a short breather between challenge blocks
    else if (idx > 2 && this.heartIdx < 2 && rowDist > HEART_AT[this.heartIdx] * LEVEL.length) { kind = 'double'; special = 'heart'; this.heartIdx++; }
    else if (!this.goldSpawned && rowDist > GOLD_AT * LEVEL.length && rowDist < 0.95 * LEVEL.length && this.coinsCollected >= GOLD_TARGET) {
      // the gold card: its own tight row, alone in the one open lane, no coins anywhere near it
      kind = 'double'; special = 'gold'; this.goldSpawned = true;
    } else {
      const w = [
        ['coins', 0.0],
        ['double', 0.42 + d * 0.15],
        ['ramp', 0.1],
        ['jumprow', 0.08 + d * 0.08],
        ['zigzag', d < 0.04 ? 0 : 0.14 + d * 0.08],
        ['closure', this.sea || this.trail ? 0 : 0.04],
        ['bus', this.sea || this.trail ? 0 : 0.06],
        ['puddle', this.sea || this.trail === 'beach' ? 0 : 0.03],
      ];
      let sum = w.reduce((a, b) => a + b[1], 0), p = r() * sum;
      kind = w.find((x) => (p -= x[1]) < 0)?.[0] || 'double';
    }
    // spacing: tight, but always long enough to react and change lanes past the previous row
    let rowHd = 0;
    const lowPick = () => LOW_TYPES[ri(LOW_TYPES.length)];
    const tallPick = () => ['taxi', 'tuktuk', 'scooter', 'cart', 'vendor', 'workzone'][ri(6)];
    const place = (type, lane, zz = z) => { const o = this.getObstacle(type); o.x = LANES[lane]; o.z = zz; o.lane = lane; o.group.position.set(o.x, 0, zz); rowHd = Math.max(rowHd, o.hd); return o; };
    const rampBefore = (lane) => { const rz = z + 1.4 + Math.max(2.6, RAMP_T * vEst * 0.26); const ro = place('ramp', lane, rz); ro.blockRow = true; this.lastRamp = ro; return rz; };
    let coinArc = null, arcFrom = null, extra = 0;

    if (kind === 'jam') {
      // traffic jam: the open lane is a convoy of three buses with a big ramp onto their roofs,
      // the other two lanes are bumper-to-bumper cars. Over the roofs is the way through (and the coins are up there).
      const busL = 8.8, gapB = 0.7, span = busL * 3 + gapB * 2;
      for (let b = 0; b < 3; b++) place('bus', safe, z - busL / 2 - b * (busL + gapB));
      for (const lane of others) for (let cz = z - 1; cz > z - span + 1; cz -= 4.6) place(chance(0.5) ? 'taxi' : 'tuktuk', lane, cz);
      const busRoof = this.obstacles.find((o) => o.type === 'bus' && o.lane === safe && Math.abs(o.z - (z - busL / 2)) < 0.01)?.roofH || 3.0;
      const RL = 8; // drive-up ramp length
      // the top of the ramp tucks 1.6 m under the bus's rear edge
      const ro = place('ramp', safe, z + RL / 2 - 1.6); ro.big = true; ro.blockRow = true; ro.hd = RL / 2; ro.rampH = busRoof;
      ro.group.scale.set(1, busRoof / 0.8, RL / 2.8);
      if (!this.hintsShown.jam) { this.hintsShown.jam = true; this.ui.showHint('עלה על הרמפה – נוסעים על הגגות!', 2.4); }
      for (let cz = z - 1; cz > z - span + 2; cz -= 2.4) this.addCoin(LANES[safe], busRoof + 1.0, cz);
      rowHd = span; extra = 6;
    } else if (kind === 'alley' || kind === 'alleyRow') {
      // narrow market alley: one edge lane is a solid line of market carts, the other two alternate blocks
      if (kind === 'alley') {
        const edge = safe === 0 ? 2 : safe === 2 ? 0 : (chance(0.5) ? 0 : 2);
        this.alley = { lane: edge, rows: 6 + ri(2) };
      }
      const E = this.alley.lane, open = [0, 1, 2].filter((l) => l !== E);
      if (safe === E) safe = open[0];
      const block = open.find((l) => l !== safe);
      place(chance(0.5) ? tallPick() : lowPick(), block);
      for (let cz = z + 2; cz > z - 12; cz -= 4.2) place(chance(0.5) ? 'cart' : 'vendor', E, cz);
      this.alleyNext = open.find((l) => l !== safe); // force the next open lane to swap sides
      if (--this.alley.rows <= 0) { this.alley = null; this.alleyNext = undefined; }
    } else if (kind === 'elephants' || kind === 'eleRow') {
      // elephant crossing: rows of two standing elephants, the gap swings from row to row
      if (kind === 'elephants') this.eleRows = 2;
      for (const lane of others) place('elephant', lane);
      extra = 2;
    } else if (kind === 'eleCross' || kind === 'waveRow') {
      // something walks or rolls across the road: it reaches the rider's distance in one of the blocked lanes,
      // so the open lane stays open and the crossing is readable from far away
      const n = kind === 'waveRow' && !this.sea ? 2 : 1, lanes = [...others].sort(() => r() - 0.5);
      for (let i = 0; i < n; i++) {
        const side = kind === 'waveRow' ? 1 : (chance(0.5) ? 1 : -1); // the sea is on the right
        const o = place(kind === 'waveRow' ? 'wave' : 'elephant', lanes[i], z - i * 9);
        const x0 = side * 7.5, tArr = (125 + (o.z < -125 ? 0 : 0)) / Math.max(vEst, 8);
        o.x = x0; o.cross = { v: (LANES[lanes[i]] - x0) / tArr };
        if (kind === 'eleCross') o.group.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        o.group.position.x = o.x;
      }
      extra = 6;
    } else if (kind === 'bridge') {
      // a trap: the ramp in one lane flies you straight into the overpass; the way through is the open lane under it
      // the open lane is always right next to the ramp, so it really is a split-second choice
      const adj = others.filter((l) => Math.abs(l - safe) === 1), trap = adj[Math.floor(r() * adj.length)], wall = others.find((l) => l !== trap);
      const rz = rampBefore(trap); const ro = this.lastRamp; ro.trap = true; ro.blockRow = false;
      place(lowPick(), trap); place(tallPick(), wall);
      const bz = rz - 1.4 - RAMP_T * vEst * 0.42;
      const para = this.sea && this.seaAttr && this.seaAttr.para;
      // the parasail flies right over the trap ramp's lane: you only hit it if you jump into it, never from a lane away
      const br = para ? this.makeParasail() : makeBridge(this.trail === 'forest' ? 'forest' : this.cityId || 'bkk'); br.position.set(para ? LANES[trap] : 0, 0, bz); this.scene.add(br);
      this.decor.push({ group: br }); this.bridges.push({ group: br, hit: false, warned: false, x: para ? LANES[trap] : null });
      // clear any coin trail leading up to the bridge (left over from the row before): choose the lane by eye
      for (const c of this.coins) if (c.active && c.z > z - 4 && c.z < z + 40) { c.active = false; if (this.coinsSpawned > 0) this.coinsSpawned--; }
      extra = 8;
    } else if (kind === 'lanternSky') {
      // a choice: coins on the ground in the open lane, or a ramp in the side lane that flies you up to the sky lanterns
      // (there is no manual jump in this game: only ramps get you into the air)
      const [blocked, free] = [...others].sort(() => r() - 0.5);
      place(tallPick(), blocked);
      const rz = rampBefore(free); place(lowPick(), free);
      const flight = RAMP_T * vEst;
      for (const t of [0.32, 0.5, 0.68]) {
        const it = this.getItem('lantern'); it.x = LANES[free]; it.z = rz - 1.4 - t * flight;
        it.y = 1.0 + RAMP_Y0 * (1 - t) + RAMP_H * 4 * t * (1 - t) + 0.5;
      }
      extra = RAMP_T * vEst * 0.5;
    } else if (kind === 'rushRow') {
      // rush hour: both side lanes jammed, and now and then a car indicates and cuts into the open lane
      for (const lane of others) place(['taxi', 'tuktuk', 'scooter'][ri(3)], lane);
      if (chance(0.65)) {
        const adj = others.filter((l) => Math.abs(l - safe) === 1);
        const lane = adj[ri(adj.length)], o = this.obstacles.find((x) => x.lane === lane && Math.abs(x.z - z) < 0.01);
        if (o) { o.move = { t: -1, from: LANES[lane], to: LANES[safe], fromLane: lane, dur: 0.85 }; o.lane = safe; this.noCoinRow = true; } // no coin trail into a car that cuts in: coins would hide it
      }
      extra = 7;
    } else if (kind === 'fwRow') {
      // Pattaya fireworks festival: launch tubes on the road blink, then shoot a fountain of sparks a moment before you reach them
      const hit = chance(0.55) ? [...others] : [others[ri(2)]];
      for (const lane of hit) place('fwtube', lane);
      extra = 4;
    } else if (kind === 'partyRow') {
      // full moon party: fire dancers' ropes spin in one or two lanes, the open lane is lined with coins
      const hit = chance(0.5) ? [...others] : [others[ri(2)]];
      for (const lane of hit) place('firerope', lane);
      extra = 5;
    } else if (kind === 'cocoRow') {
      // Koh Samui: coconuts drop from the palms; a round shadow on the road shows where, a moment before
      const hit = chance(0.55) ? [...others] : [others[ri(2)]];
      for (const lane of hit) place('cocofall', lane);
      extra = 4;
    } else if (kind === 'floodRow') {
      // the flood: one or two lanes under water; coins float on the water too, tempting you in
      const wet = chance(0.6) ? [...others] : [others[ri(2)]];
      for (const lane of wet) place('flood', lane);
      const bait = wet[ri(wet.length)];
      for (let i = 0; i < 4; i++) this.addCoin(LANES[bait], 1.0, z - 1.8 + i * 1.6);
      extra = 3;
    } else if (kind === 'lanternRamp') {
      const rz = rampBefore(safe);
      place(lowPick(), safe);
      place(chance(0.6) ? tallPick() : lowPick(), others[0]);
      coinArc = safe; arcFrom = rz; special = 'lanterns';
      extra = RAMP_T * vEst * 0.5;
    } else if (kind === 'surfRow') {
      this.cityEvent.surf = true; this.surfDue = true;
      place(chance(0.5) ? tallPick() : lowPick(), others[0]);
    } else if (kind === 'single') {
      const o = place(chance(0.35) ? lowPick() : tallPick(), others[ri(2)]);
    } else if (kind === 'double' && special === 'heart') {
      // a heart sits on the normal way through: in the open lane, at riding height, a little before the row.
      // finding the open lane is the whole task (no ramp, no darting into a blocked lane)
      for (const lane of others) place(tallPick(), lane);
      const it = this.getItem('heart'); it.x = LANES[safe]; it.z = z + rowHd + 7; it.y = 0.9;
    } else if (kind === 'double') {
      // only one way through
      for (const lane of others) place(chance(0.3) ? lowPick() : tallPick(), lane);
    } else if (kind === 'ramp') {
      const rz = rampBefore(safe);
      place(lowPick(), safe);
      place(chance(0.6) ? tallPick() : lowPick(), others[0]);
      if (chance(0.6)) place(tallPick(), others[1]);
      coinArc = safe; arcFrom = rz;
      if (!this.hintsShown.ramp) { this.hintsShown.ramp = true; this.rampHintZ = rz; }
      extra = RAMP_T * vEst * 0.5;
    } else if (kind === 'jumprow') {
      const rz = rampBefore(safe);
      for (const lane of [0, 1, 2]) place(lowPick(), lane);
      coinArc = safe; arcFrom = rz;
      extra = RAMP_T * vEst * 0.5 + 3;
    } else if (kind === 'zigzag') {
      // designed pattern: three tight 'two lanes blocked' rows whose open lane swings edge to edge
      for (const lane of others) place(chance(0.3) ? lowPick() : tallPick(), lane);
      this.zig = d > 0.5 ? 3 : 2;
    } else if (kind === 'closure') {
      const lane = others[ri(2)];
      place('workzone', lane);
      place('cones', lane, z + 7);
      if (chance(0.5)) place(tallPick(), others.find((l) => l !== lane));
      if (lane !== 1) {
        const off = this.props && this.props.police ? fitModel(this.props.police.scene, 1.85, 0, { shadow: true }) : makeOfficer();
        const side = lane === 0 ? -1 : 1;
        off.position.set(side * 4.2, 0.15, z + 2); off.rotation.y = side > 0 ? -0.6 : 0.6;
        this.scene.add(off); this.decor.push({ group: off, z: z + 2 });
      }
      extra = 4;
    } else if (kind === 'bus') {
      const bl = others[ri(2)];
      place('bus', bl, z - 2.6); rowHd = 2;
      if (chance(0.5)) place(tallPick(), others.find((l) => l !== bl));
      extra = 7;
    } else if (kind === 'puddle') {
      place(lowPick(), others[0]);
      place(tallPick(), others[1]);
    }

    // coins along the safe lane, approaching this row; hearts and power-ups ride in the middle
    const prevGap = this.prevGap || 30;
    const nearZ = z + Math.min(prevGap - (this.prevHd || 2) - 3, 26);
    const eta = this.runTime + (-z) / vEst;
    let item = null;
    if (!this.goldSpawned && rowDist >= 0.95 * LEVEL.length) this.goldDone = true;
    if (kind === 'bridge' && special !== 'gold') item = null; // keep the bridge row clean: the shake / big coin waits for the next row
    else if (special === 'gold') item = 'ticket';
    else if (this.surfDue) { item = 'surf'; }
    else if (this.turboIdx < 2 && rowDist > TURBO_AT[this.turboIdx] * LEVEL.length && this.calmAhead(rowDist, kind, special)) item = 'turbo';
    else if (this.stickyIdx < 2 && rowDist > STICKY_AT[this.stickyIdx] * LEVEL.length) item = 'sticky';
    else if (eta > this.nextBig) item = 'c100';
    const startZ = arcFrom !== null ? arcFrom + 3 : z + rowHd + 1.5;
    const count = Math.min(7, Math.max(0, Math.floor((nearZ - startZ) / 2.4)));
    const mid = Math.floor(count / 2);
    for (let i = 0; i < count; i++) {
      const cz = startZ + i * 2.4;
      if (item && count >= 3 && i === mid) {
        const it = this.getItem(item); it.x = LANES[safe]; it.z = cz; it.y = item === 'ticket' ? 1.7 : item === 'sticky' ? 1.1 : 1.25;
        if (item === 'turbo' && !this.sea) { // the mango shake hangs out under a 24-hour mini-mart sign
          const sign = makeMartSign(LANES[safe], safe === 0 ? -1 : safe === 2 ? 1 : (chance(0.5) ? -1 : 1));
          sign.position.z = cz; this.scene.add(sign); this.decor.push({ group: sign });
        }
        continue;
      }
      if (item && count >= 3) continue; // pickups stand alone, never hidden in a coin line
      if (kind === 'bridge' || this.noCoinRow) continue; // no coins before a bridge: the player has to read the road, not follow a coin trail
      if (special === 'heart') continue; // a heart row has no coins at all
      if (kind === 'coins' || chance(0.7)) this.addCoin(LANES[safe], 1.0, cz);
    }
    if ((kind === 'double' || kind === 'zigzag' || kind === 'bus' || kind === 'closure') && special !== 'heart' && idx > 3 && chance(0.4 + Math.min(1, d) * 0.25)) {
      const bl = [safe - 1, safe + 1].filter((l) => l >= 0 && l <= 2)[ri(safe === 1 ? 2 : 1)];
      const bEnd = z + rowHd + vEst * 0.5 + 2.5, bStart = Math.min(nearZ, bEnd + 16);
      for (let cz = bEnd; cz <= bStart; cz += 2.4) this.addCoin(LANES[bl], 1.0, cz);
    }
    if (item && count >= 3) {
      if (item === 'surf') this.surfDue = false;
      if (item === 'ticket') { /* one per run */ }
      else if (item === 'turbo') this.turboIdx++;
      else if (item === 'sticky') this.stickyIdx++;
      else this.nextBig = eta + 7 + r() * 5;
    }
    if (coinArc !== null) {
      const flight = RAMP_T * vEst, n = 7;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const cz = arcFrom - 1.4 - t * flight;
        const cy = 1.0 + RAMP_Y0 * (1 - t) + RAMP_H * 4 * t * (1 - t);
        if (special === 'lanterns') { if (i % 2 === 0) { const it = this.getItem('lantern'); it.x = LANES[coinArc]; it.z = cz; it.y = cy + 0.4; } else this.addCoin(LANES[coinArc], cy, cz); }
        else if (special && i === 3) { const it = this.getItem(special); it.x = LANES[coinArc]; it.z = cz; it.y = cy; }
        else if (!special) this.addCoin(LANES[coinArc], cy, cz);
      }
    }
    // next row distance: reaction time + lane-change time (more for a two-lane switch) + obstacle depths
    if (kind !== 'coins') this.sinceRest = (this.sinceRest || 0) + 1;
    const zigNext = this.zig > 0; // the next row is part of a zigzag: swing the open lane to the other side
    if (kind === 'zigzag') zigRow = true;
    let step = ri(3) - 1;
    if (this.alleyNext !== undefined && this.alley) step = this.alleyNext - safe;
    else if (kind === 'eleRow' || kind === 'elephants') step = safe === 1 ? (chance(0.5) ? 1 : -1) : (safe === 0 ? 1 : -1);
    else if (zigNext) step = safe === 0 ? 2 : safe === 2 ? -2 : (chance(0.5) ? 1 : -1);
    else if (idx > 2 && chance(0.18 + d * 0.15)) step = safe === 0 ? 2 : safe === 2 ? -2 : step;
    let nextSafe = clamp(safe + step, 0, 2);
    if (this.mods.noMid && nextSafe === 1) nextSafe = safe !== 1 ? safe : 0; // the acrobat's ride keeps the way through on the edges
    const shift = Math.abs(nextSafe - safe);
    const react = ((shift === 2 ? 0.9 : shift === 1 ? 0.58 : 0.42) - d * 0.05) * 0.85;
    const floor = zigRow || zigNext ? lerp(11, 9.5, d) : lerp(13, 10.5, d) + r() * 2; // zigzags run as tight as fairness allows
    let gap = Math.max(floor, vEst * react + rowHd + 1.6 + 2.0) + extra + (zigNext && shift === 2 ? 2.5 : 0);
    // chicane: a filler obstacle between rows, in a lane the path through never needs
    if (!zigRow && !zigNext && kind !== 'coins' && shift <= 1 && idx > 1 && gap > 13 && chance(0.35 + d * 0.25)) {
      const free = [0, 1, 2].filter((l) => l !== safe && l !== nextSafe);
      if (free.length) {
        const fl = free[ri(free.length)];
        const fz = z - Math.min(gap * 0.5, 9);
        const o = this.getObstacle(chance(0.5) ? LOW_TYPES[ri(6)] : ['scooter', 'cart', 'vendor', 'tuktuk'][ri(4)]);
        o.x = LANES[fl]; o.z = fz; o.lane = fl; o.group.position.set(o.x, 0, fz);
      }
    }
    // the NEXT row may shift lanes; make sure this gap also leaves room for that (checked next call)
    this.prevSafe = safe; this.nextSafe = nextSafe;
    this.prevGap = gap; this.prevHd = rowHd;
    return gap;
  }

  win() {
    if (this.state !== 'playing') return;
    this.state = 'finishing'; this.dieT = 1.6;
    this.sound.stageUp(); this.sound.setMusic(false);
    this.ui.hideHint();
    this.ui.popupScreen(`סיום! עברת את ${LEVEL.name}!`, '#ffd23f');
    const bonus = Math.round((150 + this.hearts * 50) * this.mods.finishMul);
    this.earn(bonus, null);
    this.finishBonus = bonus;
    if (this.mods.finishPct > 0) { // arrival bonus (ride upgrade): a share of the ride's earnings on top, paid only for reaching the end
      const st = this.moneyStep(), extra = Math.round((this.earnings * this.mods.finishPct) / 100 / st) * st;
      if (extra > 0) { this.earnings += extra; this.finishPctBonus = extra; this.ui.setEarnings(this.earnings); setTimeout(() => this.ui.showHint(`🏆 בונוס הגעה +${extra.toLocaleString('en-US')} ฿`, 2.2), 500); this.sound.bigCoin(); }
    }
    this.particles.emit(this.x, 3, -4, { n: 80, colors: [0xffd23f, 0xff6f91, 0x14c1b8, 0xffffff], speed: 7, up: 7, life: 1.4, size: 0.9, grav: -6, world: 0 });
  }

  addCoin(x, y, z) {
    const c = this.coins.find((c) => !c.active);
    if (!c) return;
    Object.assign(c, { active: true, x, y, z, mag: false });
    if (this.state === 'playing') this.coinsSpawned++;
  }

  // ---------- actions ----------
  action(a) {
    if (this.state === 'intro') { this.endIntro(); return; }
    if (this.state !== 'playing') return;
    if (a === 'left' || a === 'right') {
      const nl = clamp(this.lane + (a === 'left' ? -1 : 1), 0, 2);
      if (nl === this.lane) { this.wobble = 0.25; return; }
      this.laneFrom = this.x; this.lane = nl; this.laneT = 0;
      if (this.y < 0.05) this.particles.emit(this.x + (a === 'left' ? 0.5 : -0.5), 0.12, 0.6, { n: 5, color: 0xd9ccb2, speed: 0.6, up: 0.4, life: 0.35, size: 0.12, grav: 1, grow: 0.25, world: 0 });
      this.sound.swipe();
    } else if (a === 'jump') {
      // no manual jumping: swipe up honks the horn (ramps do the jumping)
      if (this.hornCd > 0) return;
      this.hornCd = 0.5; this.sound.horn(); this.hornT = 0.25;
      this.ui.popupWorld('טוּט טוּט!', this.x, 3.0, -0.6, '#ffffff', true);
    } else if (a === 'brake') {
      return; // the brake is gone: the ride never slows down
      if (this.brakeCd > 0 || this.brakeT > 0) return;
      if (this.brakes <= 0) { this.ui.setBrakes(0, true); return; } // no brakes left: just a little shake of the button, no text
      this.brakes--; this.ui.setBrakes(this.brakes);
      this.brakeT = BRAKE_T; this.brakeCd = BRAKE_CD; this.sound.brake();
    }
  }

  // ---------- main update ----------
  update(rawDt) {
    if (this.state === 'explain') return; // frozen while a first-time explanation is on screen
    let dt = rawDt;
    if (this.tow) this.updateTow(rawDt);
    if (this.hitstop > 0) { this.hitstop -= rawDt; dt = rawDt * 0.12; }
    else if (this.slowT > 0) {
      // gold-card moment: ease down to ~6% in 0.25 s, hold, ease back up over the last 0.45 s
      this.slowT -= rawDt;
      const el = GOLD_SLOW - this.slowT, left = Math.max(0, this.slowT);
      const f = el < 0.25 ? 1 - (el / 0.25) * 0.94 : left < 0.45 ? 0.06 + (1 - left / 0.45) * 0.94 : 0.06;
      dt = rawDt * f;
    }
    const playing = this.state === 'playing';
    const dying = this.state === 'dying' || this.state === 'finishing';
    if (playing) this.runTime += dt;

    // speed model
    const base = this.baseSpeed();
    if (this.hornCd > 0) this.hornCd -= dt;
    if (this.hornT > 0) this.hornT -= dt;
    if (this.brakeT > 0) this.brakeT -= dt;
    if (this.brakeCd > 0) this.brakeCd -= dt;
    if (this.puddleT > 0) this.puddleT -= dt;
    this.hitSlow = damp(this.hitSlow, 1, 1.6, dt);
    const turboTarget = this.power.turbo > 0.6 ? 1.6 : 1;
    this.turboF = damp(this.turboF, turboTarget, 3, dt);
    let target = base * this.turboF * this.hitSlow * (this.puddleT > 0 ? 0.75 : 1); // hits and water still slow you; no brake, no slow-motion
    if (this.state === 'menu') target = 7;
    if (this.state === 'intro') target = 0;
    if (dying || this.state === 'over') target = 0;
    this.speed = damp(this.speed, target, dying ? 2.2 : 4, dt);
    const dz = this.speed * dt;
    if (playing) {
      this.dist += dz; this.cleanDist += dz; this.stageDist = this.dist;
      const tier = this.tier();
      const ev = this.cityEvent; // the city's signature moment is announced just before it starts
      if (ev && !ev.shown && this.dist > ev.from - 90) { ev.shown = true; ev.hits0 = this.hitsTaken; this.onEvent && this.onEvent(ev.id, true); this.ui.popupScreen(ev.title, '#ffe14d'); this.ui.showHint(ev.name, 3.4); this.sound.stageUp && this.sound.stageUp(); }
      if (ev && ev.id === 'fireworks' && ev.shown && !ev.done && Math.random() < dt * 1.6) { // bursts in the sky ahead
        const c = [[0xff6ad8, 0xffffff], [0x7fffe0, 0xffe14d], [0xffd23f, 0xff5a1f], [0xb06aff, 0x6ad0ff]][Math.floor(Math.random() * 4)];
        this.particles.emit((Math.random() - 0.5) * 22, 16 + Math.random() * 8, -55 - Math.random() * 35, { n: 46, colors: c, speed: 7, up: 0, life: 1.3, size: 1.1, grav: -2 });
        this.sound.boom && this.sound.boom(0.05, 70, 0.12);
      }
      if (ev && ev.shown && !ev.done && this.dist > ev.from + ev.len + 40) {
        ev.done = true; this.onEvent && this.onEvent(ev.id, false);
        if (ev.id === 'fireworks' && this.hitsTaken === ev.hits0) { const bonus = Math.round(6000 * (this.mods.cash || 1) / 100) * 100; this.earnings += bonus; this.ui.setEarnings(this.earnings); this.ui.showHint(`🎆 עברת את כל הזיקוקים! +${bonus.toLocaleString('en-US')} ฿`, 2.4); this.sound.bigCoin(); this.rushBonus = bonus; }
        if (ev.id === 'waves' && this.hitsTaken === ev.hits0) { const bonus = Math.round(6000 * (this.mods.cash || 1) / 100) * 100; this.earnings += bonus; this.ui.setEarnings(this.earnings); this.ui.showHint(`🏆 שייט מקצוען! +${bonus.toLocaleString('en-US')} ฿`, 2.4); this.sound.bigCoin(); this.rushBonus = bonus; }
        if (ev.id === 'party' && this.hitsTaken === ev.hits0) { const bonus = Math.round(6000 * (this.mods.cash || 1) / 100) * 100; this.earnings += bonus; this.ui.setEarnings(this.earnings); this.ui.showHint(`🌕 מלך המסיבה! +${bonus.toLocaleString('en-US')} ฿`, 2.4); this.sound.bigCoin(); this.rushBonus = bonus; }
        if (ev.id === 'rush' && this.hitsTaken === ev.hits0) { const bonus = Math.round(6000 * (this.mods.cash || 1)); this.earnings += bonus; this.ui.setEarnings(this.earnings); this.ui.showHint(`🚦 נהג בנגקוק אמיתי! +${bonus.toLocaleString('en-US')} ฿`, 2.4); this.sound.bigCoin(); this.rushBonus = bonus; }
      }
      if (tier > this.lastTier) this.lastTier = tier;
      if (this.dist >= LEVEL.length) this.win();
    }

    this.world.update(dt, dz, this.speed);
    if (playing) this.spawnRows(dz);

    // lane + jump
    if (this.laneT < 1) { this.laneT = Math.min(1, this.laneT + dt / LANE_T); }
    const prevX = this.x;
    this.x = lerp(this.laneFrom, LANES[this.lane], easeInOut(this.laneT));
    // acrobat passenger: settling in the middle lane counts (crossing it is fine, and the first seconds are free)
    if (playing && this.mods.noMid && !this.usedMid && this.runTime > 2.5) {
      this.midT = this.lane === 1 && this.laneT >= 1 ? this.midT + dt : 0;
      if (this.midT > 0.6) { this.usedMid = true; this.ui.showHint('🤹 האקרובטית: נסעת בנתיב האמצעי', 1.8); }
    }
    const vx = (this.x - prevX) / Math.max(dt, 1e-4);
    if (this.jumpT >= 0) {
      this.jumpT += dt / RAMP_T;
      if (this.jumpT >= 1) { this.jumpT = -1; this.y = Math.max(0, this.roofY); this.squash = 1; this.sound.land(); this.addTrauma(0.18); this.particles.emit(this.x, 0.15, 0.7, { n: 16, color: this.sea ? 0xffffff : this.trail === 'forest' ? 0x9a6a42 : this.trail === 'beach' ? 0xf3e0b8 : 0xe8dcc4, speed: 3, up: 1.2, life: 0.5, size: 1, grav: -3 }); }
      else this.y = RAMP_Y0 * (1 - this.jumpT) + RAMP_H * 4 * this.jumpT * (1 - this.jumpT);
    } else if (this.air) {
      this.vy -= G * dt; this.y += this.vy * dt;
      const sup = Math.max(this.rampY, this.roofY);
      if (this.y <= sup && this.vy <= 0) {
        this.y = sup; this.air = false; this.sound.land(); this.addTrauma(sup > 0.5 ? 0.3 : 0.22); this.squash = 1;
        this.particles.emit(this.x, sup + 0.15, 0.7, { n: 18, color: this.sea ? 0xffffff : this.trail === 'forest' ? 0x9a6a42 : this.trail === 'beach' ? 0xf3e0b8 : 0xe8dcc4, speed: 3, up: 1.2, life: 0.5, size: 1, grav: -3 });
      }
    } else {
      const sup = Math.max(this.rampY, this.roofY);
      if (this.y > sup + 0.08) { this.air = true; this.vy = 0; } else this.y = sup;
    }
    this.flyY = damp(this.flyY, this.power.fly > 0.45 ? 4.4 : 0, this.power.fly > 0.45 ? 3.2 : 4.5, dt);
    if (this.flyY < 0.02) this.flyY = 0;
    this.y = Math.max(this.y, this.flyY);

    // timers
    if (this.invuln > 0) this.invuln -= dt;
    if (this.hurtT > 0) this.hurtT -= dt;
    for (const k of Object.keys(this.power)) if (this.power[k] > 0) {
      this.power[k] = Math.max(0, this.power[k] - dt);
      if (this.power[k] === 0 && (k === 'turbo' || k === 'songkran' || k === 'fly') && playing) {
        // never drop the player straight into a wall when a protection runs out
        this.graceT = 1.6; this.invuln = Math.max(this.invuln, 1.6);
      }
    }
    if (this.graceT > 0) this.graceT -= dt;
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    if (playing && this.cleanDist >= 250) {
      this.cleanDist -= 250;
      this.earn(20, null);
      this.ui.popupScreen(this.sea ? 'שייט נקי! +200 ฿' : 'נסיעה נקייה! +200 ฿', '#3ccf6e');
      this.sound.milestone();
    }

    this.updateObstacles(dt, dz, playing);
    this.updateCoins(dt, dz, playing);
    this.updateItems(dt, dz, playing);
    for (const br of this.bridges || []) {
      const bz = br.group.position.z;
      // about 2.4 s out: a level-crossing style double beep and a short banner, so a player who is busy with coins gets a beat to look up
      if (playing && !br.warned && bz > -Math.max(this.speed, 12) * 2.4) { br.warned = true; this.sound.bridgeWarn && this.sound.bridgeWarn(); this.ui.popupScreen(this.sea ? '⚠️ מצנח מתקרב' : '⚠️ גשר מתקרב', '#ffd23f'); this.buzz([30, 60, 30]); }
      if (br.group.userData.sway) { br.group.userData.sway.rotation.z = Math.sin(this.world.time * 1.3) * 0.06; br.group.userData.sway.position.y = Math.sin(this.world.time * 0.9) * 0.15; }
      for (const l of br.group.userData.lamps || []) l.material.color.setHex(Math.sin(this.world.time * 8) > 0 ? 0xffb000 : 0x5a3000);
      if (playing && !br.hit && Math.abs(bz) < 1.3 + PHD && Math.max(this.y, this.flyY) > 0.55 && (br.x == null || Math.abs(this.x - br.x) < 1.7)) {
        br.hit = true;
        if (this.flyY > 0.5) { this.power.fly = 0; this.flyY = 0; }
        this.jumpT = -1; this.air = false; this.y = 0; this.squash = 1;
        this.damage({ x: this.x, z: 0, group: br.group }, true);
        this.ui.popupWorld(this.sea ? 'נתקעת במצנח! −1 ♥' : 'נתקעת בגשר! −1 ♥', this.x, 3, -0.5, '#ffffff');
      }
    }
    if (this.bridges && this.bridges.length && this.bridges[0].group.position.z > 15) this.bridges.shift();
    for (let i = this.decor.length - 1; i >= 0; i--) {
      const dc = this.decor[i];
      dc.group.position.z += dz;
      if (dc.group.userData.arm) dc.group.userData.arm.rotation.z = Math.PI + Math.sin(this.world.time * 6) * 0.5;
      if (dc.group.position.z > 15) { this.scene.remove(dc.group); this.decor.splice(i, 1); }
    }

    if (this.state === 'intro') { this.introT -= rawDt; if (this.introT <= 0) this.endIntro(); }
    if (this.recordFlag && !this.recordPassed && this.recordFlag.position.z > 0 && playing) {
      this.recordPassed = true; this.sound.milestone(); this.buzz([20, 30, 20]);
      this.particles.emit(this.x, 2, -2, { n: 50, colors: [0xffd23f, 0xffffff, 0xffb020], speed: 6, up: 5, life: 1, size: 0.9, grav: -6, world: 0 });
    }
    this.animateTuk(dt, vx);
    this.particles.update(dt, dz);
    this.updateCamera(rawDt, dt);

    if (dying) {
      this.dieT -= rawDt;
      if (this.dieT <= 0) { this.won = this.state === 'finishing'; this.finishRun(); }
    }
    this.sound.engine(this.speed, playing);
  }

  // the acrobat's count, shown on every ramp jump until her goal is reached
  rampTick() { const n = this.mods.rampGoal; if (n && this.rampJumps <= n) this.ui.showHint(this.rampJumps === n ? '🤹 האקרובטית מרוצה! ' + n + '/' + n : '🤹 רמפה ' + this.rampJumps + '/' + n, 1.1); }
  updateObstacles(dt, dz, playing) {
    this.rampY = 0; this.onRamp = false; this.roofY = 0;
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (o.ramp) {
        o.z += dz; o.group.position.set(o.x, 0, o.z);
        const ud = o.group.userData;
        // small marker, shown only while the ramp is still far (about two seconds), then gone
        const show = o.used || o.trap ? 0 : clamp((o.z + 78) / 8, 0, 1) * clamp((-o.z - 22) / 8, 0, 1);
        // sized by distance so it stays a small, constant badge on screen (~55 px), never a wall of signs
        const dd = Math.max(10, -o.z);
        if (ud.arrow) { ud.arrow.scale.setScalar(dd * 0.035); ud.arrow.position.y = 1.2 + dd * 0.02 + Math.abs(Math.sin(this.world.time * 5)) * dd * 0.008; ud.arrow.material.opacity = show * 0.95; ud.arrow.visible = show > 0.02; }
        if (ud.noLabel) { const sh = 0; ud.noLabel.visible = sh > 0.02;
          if (sh > 0.02) { const pu = 1 + Math.sin(this.world.time * 9) * 0.06; ud.noLabel.scale.set(dd * 0.17 * pu, dd * 0.0425 * pu, 1); ud.noLabel.position.y = 1.0 + dd * 0.035; ud.noLabel.material.opacity = sh; } }
        if (ud.label) { ud.label.scale.set(dd * 0.17, dd * 0.0425, 1); ud.label.position.y = 1.6 + dd * 0.07; ud.label.material.opacity = show; ud.label.visible = show > 0.02; }
        if (playing && o.blockRow && !o.warned && o.z > -62 && o.z < -18 && this.power.turbo <= 0 && this.flyY < 0.5 && Math.abs(o.x - this.x) > 1.2) {
          o.warned = true; // no pop-up 'to the ramp' arrows any more: the ramp's own marker on the road is enough
        }
        if (playing && this.jumpT < 0 && !this.air && this.flyY < 0.5 && !o.used && Math.abs(o.x - this.x) < o.hw + 0.15) {
          const u = (o.z + o.hd) / (2 * o.hd);
          if (u >= 0 && u < 1) { this.rampY = o.rampH * u; this.onRamp = true; }
          else if (u >= 1 && u < 1.6 && o.big) { o.used = true; this.rampJumps++; this.rampTick(); this.roofY = Math.max(this.roofY, o.rampH); }
          else if (u >= 1 && u < 1.6) { o.used = true; this.rampJumps++; this.rampTick(); this.jumpT = 0; this.sound.jump(); this.particles.emit(this.x, 0.8, 0.4, { n: 14, color: 0xe8dcc4, speed: 2.5, up: 1, life: 0.5, size: 0.9, grav: -2 }); }
        }
        if (this.rampHintZ !== undefined && o.z > -34 && !o.hinted && !o.warned && !o.trap && !this.bridges.some((b) => b.group.position.z > -130 && b.group.position.z < 5)) { o.hinted = true; this.ui.showHint('עלה על הרמפה כדי לקפוץ!', 2.2); this.rampHintZ = undefined; markTut(this.tutKey); }
        if (o.z - o.hd > 14) { this.releaseObstacle(o); this.obstacles.splice(i, 1); }
        continue;
      }
      // vehicles creep forward a little only when close, so row spacing stays fair
      o.z += dz - (o.z > -35 ? o.own * dt : 0);
      if (o.knock) { // smashed aside during turbo
        o.knock.t += dt;
        o.x += o.knock.vx * dt; o.z -= o.knock.push * dt;
        o.group.position.y = Math.max(0, o.knock.vy * o.knock.t - 9 * o.knock.t * o.knock.t);
        o.group.rotation.z -= o.knock.vx * dt * 0.35; o.group.rotation.y += dt * 4;
        const k = Math.max(0.001, 1 - o.knock.t * 2.4);
        o.group.scale.setScalar(k);
        if (k <= 0.01) o.group.visible = false;
      }
      if (o.move) {
        const ind = o.group.userData.indicator;
        if (ind) ind.emissiveIntensity = Math.sin(this.world.time * 14) > 0 ? 2.5 : 0.1;
        if (o.move.t < 0 && o.z > -Math.max(this.speed, 12) * 3.0) {
          // if the player sits in the car's lane it simply holds its lane (moving away would be a free pass)
          if (this.lane === o.move.fromLane) { o.move = null; o.lane = Math.round(o.x / 2.3) + 1; }
          else o.move.t = 0;
        }
        if (o.move && o.move.t >= 0 && o.move.t < 1) {
          o.move.t = Math.min(1, o.move.t + dt / o.move.dur);
          o.x = lerp(o.move.from, o.move.to, easeInOut(o.move.t));
          o.group.rotation.y = Math.sin(o.move.t * Math.PI) * 0.18 * Math.sign(o.move.from - o.move.to);
        }
      }
      if (o.roll && o.z > -Math.max(this.speed, 12) * 3.2) {
        o.x += o.roll.v * dt;
        if (o.group.userData.spin) o.group.userData.spin.rotation.z -= o.roll.v * dt / 0.38;
        if ((o.roll.v > 0 && o.x >= o.roll.stopX) || (o.roll.v < 0 && o.x <= o.roll.stopX)) { o.x = o.roll.stopX; o.roll = null; }
      }
      if (o.cross && o.z > -125) {
        o.x += o.cross.v * dt;
        const body = o.group.userData.body; if (body) body.position.y = Math.abs(Math.sin(this.world.time * 4)) * 0.06;
        if (o.attr) { if (Math.random() < dt * 10) this.particles.emit(o.x - 1.4, 0.3, o.z, { n: 1, color: 0xffffff, speed: 1, up: 1.2, life: 0.4, size: 0.25, grav: -5 }); }
        else if (o.wave) { const w = o.group.userData.wave; w.scale.y = 1 + Math.sin(this.world.time * 6 + o.z) * 0.08; if (Math.random() < dt * 12) this.particles.emit(o.x + (Math.random() - 0.5) * 2, 1.4, o.z, { n: 2, colors: [0xffffff, 0xbfefff], speed: 1.5, up: 2, life: 0.5, size: 0.5, grav: -6 }); }
        if (Math.abs(o.x) > 9) o.cross.v *= 0.98;
      }
      if (o.fw) { // firework tube: fuse blinks, then a column of sparks; it only hurts while it erupts
        const ud = o.group.userData, lead = Math.max(this.speed, 12);
        if (o.fw.t < 0 && o.z > -lead * 1.15) { o.fw.t = 0; this.sound.horn && 0; }
        if (o.fw.t >= 0) { o.fw.t += dt; if (Math.random() < dt * 60 && o.z > -60) this.particles.emit(o.x, 0.6, o.z, { n: 3, colors: [0xffe14d, 0xff6ad8, 0x7fffe0, 0xffffff], speed: 1.6, up: 9, life: 0.7, size: 0.45, grav: -6 }); }
        const blink = Math.sin(this.world.time * (o.fw.t >= 0 ? 30 : 10)) > 0;
        ud.fuse.material.color.setHex(blink ? 0xfff1a0 : 0xff3a1a); ud.ring.material.opacity = o.fw.t >= 0 ? 0.9 : 0.35 + 0.35 * (blink ? 1 : 0);
        ud.column.visible = o.fw.t >= 0; if (o.fw.t >= 0) ud.column.scale.y = Math.min(1, o.fw.t * 6) * (0.9 + Math.random() * 0.2);
      }
      if (o.fall && !o.fall.done) { // falling coconut: the shadow grows, then the nut drops about a second before you get there
        const ud = o.group.userData, lead = Math.max(this.speed, 12);
        if (o.fall.t < 0 && o.z > -lead * 1.15) o.fall.t = 0;
        if (o.fall.t >= 0) {
          o.fall.t = Math.min(1, o.fall.t + dt / 0.42); const k = o.fall.t;
          ud.nut.position.y = 0.32 + 8.5 * (1 - k * k);
          if (k >= 1) { o.fall.done = true; this.sound.land && this.sound.land(); this.particles.emit(o.x, 0.3, o.z, { n: 14, colors: [0x6b8e23, 0xc8a165, 0xffffff], speed: 3, up: 3, life: 0.5, size: 0.6, grav: -10 }); if (Math.abs(o.z) < 30) this.addTrauma(0.08); }
        }
        const near = clamp((o.z + 80) / 60, 0, 1), sc = 0.6 + near * 0.6; ud.shadow.scale.set(sc * 1.1, sc * 2.4, 1); ud.shadow.material.opacity = 0.35 + near * 0.45;
        { const pu = 1 + 0.08 * Math.sin(this.world.time * 12); ud.ring.scale.set(sc * 1.1 * pu, sc * 2.4 * pu, 1); } ud.ring.material.opacity = 0.5 + 0.4 * Math.abs(Math.sin(this.world.time * 6)); ud.ring.visible = true;
      } else if (o.fall && o.fall.done) { o.group.userData.ring.visible = false; o.group.userData.shadow.material.opacity = 0.3;
      }
      if (o.group.userData.rope) { // spinning fire rope + sparks
        const rp = o.group.userData.rope; rp.rotation.x += dt * 5.2;
        if (Math.random() < dt * 30 && o.z > -60 && o.z < 5) { const a = rp.rotation.x; this.particles.emit(o.x + (Math.random() - 0.5) * 1.6, 1.75 - Math.cos(a) * 1.45, o.z + Math.sin(a) * 1.45, { n: 2, colors: [0xffb020, 0xff5a1f, 0xffe14d], speed: 1.2, up: 1, life: 0.35, size: 0.35, grav: 2 }); }
      }
      if (o.flood) { const rs = o.group.userData.rings, tt = this.world.time; rs.forEach((rg, j) => { const k = ((tt * 0.8 + j / 3) % 1); rg.scale.setScalar(0.6 + k * 2.2); rg.material.opacity = 0.35 * (1 - k); }); }
      o.group.position.x = o.x; o.group.position.z = o.z;
      if (o.group.userData.mixer && o.z > -140) o.group.userData.mixer.update(dt);
      const bob = o.group.userData.bob; if (bob) { const a = o.group.userData.bobAmp || 1, t = this.world.time * (a < 1 ? 9 : 1.9) + o.group.userData.bobPh; bob.position.y = (Math.sin(t) * 0.07 - (a < 1 ? 0 : 0.03)) * a; bob.rotation.z = Math.sin(t * 0.8) * 0.045 * a; bob.rotation.x = Math.cos(t * 0.9) * 0.03 * a; }
      if (o.roofH && playing && Math.abs(o.x - this.x) < o.hw + 0.15 && Math.abs(o.z) < o.hd + 0.5 && this.y >= o.roofH - 0.6) this.roofY = Math.max(this.roofY, o.roofH);

      // collision (world-space AABB, forgiving extents)
      if (playing && !o.hit && !o.knock && !o.decorOnly && !(o.fall && !o.fall.done) && !(o.fw && o.fw.t < 0) && this.flyY < 1.6) {
        const dx = Math.abs(o.x - this.x), dzc = Math.abs(o.z - 0);
        if (dx < o.hw + PHW - 0.1 && dzc < o.hd + PHD - 0.1) {
          if (o.flood) {
            o.hit = true;
            if (this.y < 0.3) {
              const lost = Math.min(this.earnings, Math.round(Math.max(800 * (this.mods.cash || 1), this.earnings * 0.06) / 10) * 10);
              this.earnings -= lost; this.ui.setEarnings(this.earnings); this.floodLost = (this.floodLost || 0) + lost;
              this.puddleT = 1.1; this.sound.splash(); this.buzz([20, 30, 20]); this.addTrauma(0.15);
              this.particles.emit(this.x, 0.4, 0.2, { n: 36, colors: [0x9fd6ff, 0xffffff, 0x3aa8d0], speed: 5, up: 5, life: 0.8, size: 0.9, grav: -10 });
              this.ui.popupWorld(lost ? `−${lost.toLocaleString('en-US')} ฿ נסחפו במים!` : 'שפריץ!', this.x, 2.6, 0, '#ff8a8a');
            }
          } else if (o.puddle) {
            o.hit = true;
            if (this.y < 0.3) { this.puddleT = 0.7; this.sound.splash(); this.particles.emit(this.x, 0.3, 0.2, { n: 22, color: 0x9fd6ff, speed: 3.5, up: 3.5, life: 0.6, size: 0.7, grav: -10 }); this.ui.popupWorld('שפריץ!', this.x, 2.4, 0, '#7fd3ff'); }
          } else if (o.wave && !o.attr) { // soaked by the wave: slowed down and some cash washed away, no heart lost
            o.hit = true;
            if (this.y < o.h - 0.15) {
              const lost = Math.min(this.earnings, Math.round(300 * (this.mods.cash || 1)));
              this.earnings -= lost; this.ui.setEarnings(this.earnings);
              this.puddleT = 1.2; this.hitSlow = 0.5; this.addTrauma(0.25); this.sound.splash(); this.buzz([30, 30, 30]);
              this.particles.emit(this.x, 1.0, 0.2, { n: 40, colors: [0x9fd6ff, 0xffffff, 0x29b6d6], speed: 5, up: 5, life: 0.8, size: 0.9, grav: -10 });
              const what = { banana: 'בננה!', jetski: 'אופנוע ים!', kayak: 'קיאק!' }[o.attr] || 'גל!'; this.ui.popupWorld(lost ? `${what} -${lost.toLocaleString('en-US')} ฿` : what, this.x, 2.6, 0, '#7fd3ff');
            }
          } else if (this.y > o.h - 0.15 || (o.roofH && this.onRamp)) { // over it, or driving up the ramp onto its roof
            // cleared in the air after a ramp
          } else if (o.animal) {
            // never hurt animals: an abrupt stop instead of damage
            o.hit = true; this.sound.brake(); this.damage(o, true); this.hitSlow = 0.15;
            this.ui.popupWorld('נתקעת בפיל! −1 ♥', this.x, 3, -1, '#ffffff');
          } else {
            o.hit = true;
            if (o.fall) this.ui.popupWorld('🥥 בום! קוקוס', this.x, 3, -0.5, '#ffffff');
            if (o.fw) this.ui.popupWorld('🎆 בום! זיקוק', this.x, 3, -0.5, '#ffe14d');
            if (o.attr) { this.ui.popupWorld({ banana: '🍌 נכנסת בבננה! −1 ♥', jetski: 'נכנסת באופנוע ים! −1 ♥', kayak: 'נכנסת בקיאק! −1 ♥', vendor: '🍍 נכנסת בסירת הפירות! −1 ♥', longtail: 'נכנסת בסירה! −1 ♥', elephant: '🐘 נתקעת בפיל! −1 ♥' }[o.attr], this.x, 3, -0.5, '#ffffff'); this.sound.splash(); }
            this.damage(o);
          }
        }
      }
      // near miss: a tall obstacle slides past close by without contact
      if (playing && !o.passed && o.z - o.hd > PHD) {
        o.passed = true;
        if (!o.hit && !o.low && !o.decorOnly && !o.animal && Math.abs(o.x - this.x) < o.hw + PHW + 0.55) {
          this.nearMisses++; this.sound.nearMiss(); this.bumpChain(4);
          if (Math.abs(o.x - this.x) < o.hw + PHW + 0.2) this.nearSlow = 0;
        }
      }
      if (o.z - o.hd > 14) { this.releaseObstacle(o); this.obstacles.splice(i, 1); }
    }
  }

  damage(o, noKnock = false) {
    if (this.slowT > 0) { if (!noKnock) this.knockAway(o); return; } // nothing can hurt during the gold-card moment
    // priority: invulnerability (incl. turbo) -> shield -> hearts
    if (this.invuln > 0 || this.power.turbo > 0 || this.power.songkran > 0) {
      if (this.power.turbo > 0) { this.addTrauma(0.25); this.sound.nearMiss(); this.ui.popupWorld('בום!', o.x, 2.4, o.z, '#ffb020'); }
      if (this.power.songkran > 0) { this.sound.splash(); this.particles.emit(o.x, 1.2, o.z, { n: 26, colors: [0x7fd3ff, 0xffffff, 0x29a3ff], speed: 5, up: 4, life: 0.6, size: 0.8, grav: -9 }); }
      if (!noKnock) this.knockAway(o);
      return;
    }
    if (!noKnock) this.knockAway(o);
    if (this.shields > 0) {
      // the shield saves the heart, but it is still a crash: 'no crash' passengers and bonuses stay honest
      this.shields--; this.invuln = 1.0; this.hitsTaken++; this.cleanDist = 0; this.combo = 0;
      this.sound.shieldBreak(); this.addTrauma(0.35);
      this.particles.emit(this.x, 1.3, 0, { n: 30, colors: [0xffe7a0, 0xffffff, 0xffb020], speed: 5, up: 3, life: 0.7, size: 0.8 });
      this.ui.popupWorld(this.shields > 0 ? `המגן ספג את המכה! נשארו ${this.shields}` : 'המגן ספג את המכה!', this.x, 3, 0, '#ffe7a0');
      return;
    }
    this.hearts -= 1; this.hitsTaken++; this.buzz(70);
    this.chain = 0; if (this.mult > 1) { this.mult = 1; this.ui.setMult(1, false); }
    this.invuln = 1.0; this.hurtT = 1.0; this.hitSlow = 0.45; this.wobble = 1; this.hitstop = 0.06; this.cleanDist = 0; this.combo = 0;
    this.sound.hit(); this.addTrauma(0.7);
    this.particles.emit(this.x, 1.0, -0.8, { n: 30, colors: [0xffffff, 0xffd23f, 0xff6f91, 0xcfd6e0], speed: 5, up: 4, life: 0.7, size: 0.9 });
    this.ui.flashDamage();
    this.ui.setHearts(this.hearts, true);
    if (navigator.vibrate) { try { navigator.vibrate(80); } catch (e) {} }
    if (this.hearts <= 0) { if (this.mods.revive > 0 && !this.revived) this.revive(); else this.die(); }
  }

  // collided obstacles tumble off the road and shrink away so they never block the camera
  knockAway(o) {
    if (o.surface) return;
    o.knock = { t: 0, vx: (o.x >= this.x ? 1 : -1) * 13, vy: 5, push: this.speed * 0.9 };
    this.particles.emit(o.x, 1, o.z, { n: 16, colors: [0xffd23f, 0xff7a1a, 0xffffff], speed: 5, up: 4, life: 0.55, size: 0.8 });
  }

  // second chance (ride upgrade): once per ride, the run carries on from the same spot with fresh hearts
  revive() {
    this.revived = true;
    this.hearts = Math.min(this.mods.hearts, this.mods.revive);
    this.invuln = 2.6; this.hitSlow = 1; this.hurtT = 0; this.wobble = 0;
    for (const o of this.obstacles) if (o.z > -34 && o.z < 3 && !o.ramp && !o.decorOnly && !o.knock) this.knockAway(o); // clear the road just ahead
    this.ui.setHearts(this.hearts, false, true); this.ui.flashHeal && this.ui.flashHeal();
    this.ui.popupScreen('הזדמנות שנייה!', '#ff8fae');
    this.sound.heal(); this.buzz([30, 40, 30, 40, 80]);
    this.particles.emit(this.x, 1.4, 0, { n: 50, colors: [0xff6f91, 0xffffff, 0xffd23f], speed: 6, up: 5, life: 1, size: 0.9 });
  }
  die() {
    this.state = 'dying'; this.dieT = 1.1;
    this.sound.gameOver(); this.sound.setMusic(false);
    this.ui.hideHint();
  }

  // money is always shown and paid in round numbers: tens in the first cities, hundreds from Koh Samui on
  moneyStep() { return (this.mods.cash || 1) >= 4 ? 100 : 10; }
  finishRun() {
    this.state = 'over';
    if (!this.banked) {
      this.banked = true;
      const s = this.save;
      { const st = this.moneyStep(); this.earnings = Math.floor(this.earnings / st) * st; }
      this.extras = this.onRunEnd ? this.onRunEnd(this) : [];
      s.wallet += this.earnings + this.extras.reduce((a, e) => a + e.amount, 0);
      s.runs += 1;
      const dist = Math.floor(this.dist);
      this.newRecord = dist > s.bestDist && s.bestDist > 0;
      this.newRunRecord = this.earnings > s.bestRun && s.bestRun > 0;
      s.bestDist = Math.max(s.bestDist, dist);
      s.bestRun = Math.max(s.bestRun, this.earnings);
      writeSave(s);
    }
    this.ui.showGameOver(this);
  }

  earn(v, pos) {
    v = Math.round(v * 10 * (this.mods.cash || 1)); // money scale (x the city's price factor, so a run stays worth it in every city): a coin is 10 ฿, a big coin 100 ฿, a great run lands at 20-40 thousand
    this.earnings += v;
    this.ui.setEarnings(this.earnings);
    if (pos) this.ui.popupWorld('+' + v + ' ฿', pos.x, pos.y + 0.6, pos.z, v >= 1000 ? '#ff8ad0' : v >= 500 ? '#9fe0ff' : '#ffe14d');
  }

  updateCoins(dt, dz, playing) {
    const m = this._m, q = this._q, e = this._e, p = this._v, s = this._s;
    const spin = this.world.time * 3.2;
    const magnet = this.power.magnet > 0, turbo = this.power.turbo > 0;
    const py = this.y + 1.0;
    let n = 0;
    for (const c of this.coins) {
      if (!c.active) continue;
      c.z += dz;
      if (playing) {
        const dx = this.x - c.x, dzz = -c.z, dy = py - c.y;
        if (!c.mag && ((magnet && Math.abs(dzz) < 16 && c.z > -16) || (turbo && Math.abs(dx) < 1.3 && c.z > -12))) c.mag = true;
        if (c.mag) {
          // a pulled coin flies to the tuk in the tuk's own frame (undo the road scroll), so it can never trail behind
          c.z -= dz;
          const k = Math.min(1, dt * 16);
          c.x += (this.x - c.x) * k; c.y += (py - c.y) * k; c.z += (0 - c.z) * k;
          if (Math.hypot(this.x - c.x, c.z) < 1.0) { c.x = this.x; c.y = py; c.z = 0; }
        }
        if (Math.abs(this.x - c.x) < 0.95 && Math.abs(c.z) < 1.15 && Math.abs(py - c.y) < 1.35) {
          c.active = false;
          this.collectCoin(c);
          continue;
        }
      }
      if (c.z > 12) { c.active = false; continue; }
      p.set(c.x, c.y + Math.sin(spin * 0.7 + c.z * 0.3) * 0.08, c.z);
      e.set(0, spin + c.z * 0.15, 0); q.setFromEuler(e);
      m.compose(p, q, s);
      this.coinMesh.setMatrixAt(n++, m);
    }
    this.coinMesh.count = n;
    this.coinMesh.instanceMatrix.needsUpdate = true;
  }

  // coin streak multiplier: every 12 coins in a row (or a close shave) climbs x1 -> x5, a crash resets it
  bumpChain(n) {
    this.chain += n; this.maxChain = Math.max(this.maxChain || 0, this.chain);
    // each step takes clearly longer than the last: x2 after 30, x3 after 75, x4 after 140, x5 after 230 (coins count 1, gold 3, near-miss 4)
    const m = this.chain >= 230 ? 5 : this.chain >= 140 ? 4 : this.chain >= 75 ? 3 : this.chain >= 30 ? 2 : 1;
    if (m > this.mult) { this.mult = m; this.maxMult = Math.max(this.maxMult || 1, m); this.ui.setMult(m, true); this.sound.milestone(); }
  }
  // turbo earnings (ride upgrade): every coin is worth more while the turbo runs
  coinX() { return this.power.turbo > 0 ? this.mods.turboCash || 1 : 1; }
  collectCoin(c) {
    this.bumpChain(1);
    const v = 1 * this.mult * this.coinX(); // a coin is 1 ฿ (x the streak multiplier): a great run lands in the low thousands, not 30,000
    this.coinsCollected++;
    this.earn(v, null);
    this.sound.coin(this.combo);
    this.combo++; this.comboT = 0.7;
    this.particles.emit(c.x, c.y, c.z, { n: 7, colors: [0xffe14d, 0xffffff, 0xffc928], speed: 2.5, up: 2, life: 0.45, size: 0.55, grav: -4 });
  }

  updateItems(dt, dz, playing) {
    const t = this.world.time;
    const magnet = this.power.magnet > 0;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (!it.mag) it.z += dz;
      const isCoinLike = it.kind === 'c50' || (it.kind === 'c100' && !this.mods.noBig) || it.kind === 'bag' || it.kind === 'ticket';
      if (playing && magnet && isCoinLike && it.z > -16) it.mag = true;
      if (it.mag) { const k = Math.min(1, dt * 14); it.x += (this.x - it.x) * k; it.y += (this.y + 1 - it.y) * k; it.z += (0 - it.z) * k; if (playing && Math.hypot(this.x - it.x, it.z) < 1.2) it.z = 0; }
      const g = it.group;
      g.position.set(it.x, it.y + Math.sin(t * 3 + it.z) * 0.12, it.z);
      if (it.kind === 'lantern') { g.position.x += Math.sin(t * 1.3 + it.z) * 0.18; g.position.y += Math.sin(t * 0.9 + it.z * 0.5) * 0.15; g.scale.setScalar(clamp((-it.z - 1) / 7, 0.25, 1)); } // drifts gently, shrinks as it passes so it never hides the road
      if (g.userData.spin) g.userData.spin.rotation.y = t * 2.4;
      const lab = g.userData.label;
      if (lab) { lab.material.opacity = it.mag ? 0 : clamp((-it.z - 2.5) / 4, 0, 1) * clamp((95 + it.z) / 20, 0, 1); lab.visible = lab.material.opacity > 0.01; const k = 1 + clamp((-it.z - 8) / 30, 0, 1.2); lab.scale.set(3.6 * k, 0.9 * k, 1); lab.position.y = 1.55 + (k - 1) * 0.8; }
      if (playing && Math.abs(this.x - it.x) < 1.05 && Math.abs(it.z) < 1.25 && Math.abs(this.y + 1.0 - it.y) < 1.5) {
        this.collectItem(it);
        this.releaseItem(it); this.items.splice(i, 1);
        continue;
      }
      if (it.z > 12) {
        if (playing && it.kind === 'c100') this.bigMissed++;
        this.releaseItem(it); this.items.splice(i, 1);
      }
    }
  }

  endExplain() {}

  collectItem(it) {
    const pos = { x: it.x, y: it.y, z: it.z };
    const burst = (cols, n = 30) => this.particles.emit(this.x, 1.3, 0, { n, colors: cols, speed: 4, up: 3, life: 0.7, size: 0.8 });
    if (it.kind === 'c100') { // big coin: no text needed, the number pops up
      this.bumpChain(3); this.buzz(12); this.earn(this.mods.bigCoin * this.mult * this.coinX(), pos); this.coinsCollected++; this.bigCoins++; this.sound.bigCoin();
      this.particles.emit(pos.x, pos.y, pos.z, { n: 24, colors: [0xffe14d, 0xffffff, 0xffb020], speed: 4, up: 3, life: 0.7, size: 0.8 });
      return;
    }
    if (it.kind === 'lantern') { // Chiang Mai: a sky lantern caught in mid-air
      this.lanterns++; this.bumpChain(2); this.earn(5 * this.mult * this.coinX(), pos); // ~50 ฿ x the streak: a treat, not a jackpot (checked against the ride audit) this.sound.bigCoin(); this.buzz(15);
      this.particles.emit(pos.x, pos.y, pos.z, { n: 26, colors: [0xffb347, 0xffe14d, 0xff7a1f], speed: 4, up: 4, life: 0.8, size: 0.8, grav: -2 });
      return;
    }
    if (it.kind === 'surf') { // Phuket: the surfboard rides over everything for a few seconds
      this.surfing = true; this.power.fly = POWER_DUR.fly; this.sound.power && this.sound.power(); burst([0x7fe3ff, 0xffffff, 0x14c1b8]);
      this.ui.showHint('🏄 גולשים!', 1.4);
      return;
    }
    if (it.kind === 'heart') {
      this.sound.heal(); this.ui.flashHeal(); this.buzz([25, 40, 25]); burst([0xff6f91, 0xffffff, 0xffb3c7]);
      this.heartsTaken++;
      if (this.hearts < this.mods.hearts) { this.hearts++; this.ui.setHearts(this.hearts, false, true); this.ui.popupWorld('+1 ♥', this.x, 3.2, -0.5, '#ff8fae'); }
      else this.earn(20, pos);
      return;
    }
    if (it.kind === 'ticket') { // SIAM TOURS gold card: the big moment of the run
      this.earn(1000, null); this.sound.goldCard(); this.buzz([40, 50, 40, 50, 120]);
      this.ui.goldFx();
      this.slowT = GOLD_SLOW; // near-stop for ~2 s while the card shows, then the run carries on
      this.invuln = Math.max(this.invuln, 1.0);  // runs on game time: ~0.45 s is used during the slow-down, ~0.55 s of cover remains after it  // runs on game time: ~0.45 s is used during the slow-down, ~0.55 s of cover remains after it
      for (let k = 0; k < 3; k++) this.particles.emit(this.x + (k - 1) * 1.5, 2.5, -2 - k, { n: 50, colors: [0xffd23f, 0xffffff, 0xffb020, 0x14c1b8, 0xff6f91], speed: 8, up: 7, life: 1.5, size: 1, grav: -6, world: 0 });
      this.goldGot = true;
      return;
    }
    if (it.kind === 'sticky') { // mango sticky rice: the coins stick to you for a few seconds
      this.power.magnet = Math.max(this.power.magnet, this.mods.magDur || STICKY_MAG); this.stickyTaken = (this.stickyTaken || 0) + 1;
      if (this.sea) this.sound.seaShake(); else this.sound.shakeChime(); this.buzz([20, 30, 20]); burst([0xffffff, 0xffb81c, 0x5dffa0]);
      this.ui.popupWorld(`🍚 סטיקי רייס! מגנט ל־${this.mods.magDur || STICKY_MAG} שניות`, this.x, 3, -0.5, '#7dffb0');
      return;
    }
    if (it.kind === 'turbo') {
      if (this.sea) this.sound.seaShake(); else this.sound.shakeChime(); burst([0xffb020, 0xffffff]);
      this.invuln = 0; this.shakesTaken++; this.power.turbo = POWER_DUR.turbo + this.mods.turboAdd;
      if ((this.mods.turboCash || 1) > 1) this.ui.popupWorld(`טורבו רווחים! מטבעות פי ${this.mods.turboCash}`, this.x, 3.2, -0.5, '#ffd23f');
      return;
    }
  }

  animateTuk(dt, vx) {
    const u = this.tuk.userData, t = this.world.time;
    this.tuk.position.set(this.x, this.y, 0);
    if (this.squash > 0) this.squash = Math.max(0, this.squash - dt * 5);
    const sq = (this.squash || 0) * Math.sin((1 - (this.squash || 0)) * Math.PI * 2.5) * 0.16; // springy landing squash
    this.tuk.scale.set(this.tukScale * (1 + sq * 0.6), this.tukScale * (1 - sq), this.tukScale * (1 + sq * 0.6));
    for (const w of u.wheels) w.rotation.x -= (this.speed * dt) / 0.32;
    if (this.wobble > 0) this.wobble = Math.max(0, this.wobble - dt * 1.6);
    const lean = clamp(-vx * 0.022, -0.22, 0.22);
    u.chassis.rotation.z = damp(u.chassis.rotation.z, lean + Math.sin(t * 38) * 0.12 * this.wobble, 14, dt);
    let pitch = this.brakeT > 0 ? -0.06 : 0;
    if (this.onRamp) pitch = 0.27;
    else if (this.jumpT >= 0) pitch = 0.24 * Math.cos(this.jumpT * Math.PI);
    const onWater = this.sea && this.jumpT < 0 && !this.onRamp && this.y < 0.05;
    if (onWater) pitch += Math.sin(t * 2.3) * 0.045 - 0.03; // the bow rides up on the swell
    u.chassis.rotation.x = damp(u.chassis.rotation.x, pitch, 10, dt);
    if (onWater) u.chassis.rotation.z += Math.sin(t * 1.6) * 0.0025;
    if (this.sea) {
      if (!this.wake) { this.wake = new THREE.Mesh(seaFoamGeo(), seaWakeMat()); this.wake.renderOrder = 2; this.scene.add(this.wake); }
      this.wake.visible = this.y < 0.6; const sp = Math.min(1, this.speed / 14);
      this.wake.scale.set(4.2, 1, 7 * (0.6 + sp * 0.4)); this.wake.position.set(this.x, 0.22, 1.3 + this.wake.scale.z / 2);
      this.wake.material.uniforms.opacity.value = 0.5 + sp * 0.35; this.wake.material.uniforms.uTime.value = t;
      if (onWater && this.speed > 4 && Math.random() < dt * 30) for (const sx of [-1, 1]) this.particles.emit(this.x + sx * 0.45, 0.25, -1.1, { n: 1, color: 0xffffff, speed: 1.0, up: 1.1, life: 0.35, size: 0.1, grav: 6, grow: 0.2, world: 0 }); // bow spray
    } else if (this.wake) this.wake.visible = false;
    u.chassis.rotation.y = damp(u.chassis.rotation.y, clamp(-vx * 0.012, -0.12, 0.12), 12, dt);
    u.chassis.position.y = (onWater ? Math.sin(t * 2.3 + 0.6) * 0.06 - 0.06 : 0) + (this.hornT > 0 ? Math.sin(this.hornT * 40) * 0.04 : 0) + (this.jumpT >= 0 ? 0 : Math.sin(t * 17) * 0.018 * Math.min(1, this.speed / 12) + Math.abs(Math.sin(t * 5.3)) * 0.01);
    u.lightMat.emissiveIntensity = this.brakeT > 0 || this.state === 'dying' ? 3 : 0.6;
    u.shadow.position.y = (this.sea ? 0.2 : 0.03) - this.y; // stays on the ground (on the water: just above the swell)
    const sh = 1 - Math.min(0.55, this.y / 4);
    u.shadow.scale.set(sh, sh, 1); u.shadow.material.opacity = 0.35 + sh * 0.65;
    this.tuk.visible = !(this.hurtT > 0 && this.state === 'playing' && Math.floor(this.hurtT * 10) % 2 === 0) && !(this.graceT > 0 && this.hurtT <= 0 && Math.floor(this.graceT * 12) % 2 === 0);
    // turbo aura + tag (blinks in the last 1.5 s, then the grace blink takes over)
    const pt = this.power.turbo;
    const turboOn = pt > 0 && (pt > 1.5 || Math.floor(pt * 8) % 2 === 0);
    this.fireMesh.visible = turboOn;
    if (pt > 0) for (const [i, f] of this.flames.entries()) { const k = 0.75 + Math.random() * 0.5; f.scale.set(1, 1, 1); f.scale.y = k * (i % 2 ? 0.6 : 0.85); f.scale.x = f.scale.z = 1.3; }
    if (pt > 0 && Math.random() < dt * 45) this.particles.emit(this.x + (Math.random() < 0.5 ? -0.3 : 0.3), 0.3, 1.5, { n: 1, colors: [0xff8a1f, 0xffd23f, 0xff4f1f], speed: 0.3, up: 0.3, life: 0.16, size: 0.12, grav: 0, grow: 0.15, world: 0 });
    this.tagInvuln.visible = turboOn || (this.power.fly > 0 && this.power.fly > 1.5);
    // kite
    const flying = this.flyY > 0.3;
    if (this.power.fly <= 0) this.surfing = false;
    this.kiteMesh.visible = this.kiteMesh.userData.line.visible = flying && !this.surfing;
    if (this.surfMesh) this.surfMesh.visible = flying && this.surfing;
    if (flying && this.surfing && Math.random() < dt * 30) this.particles.emit(this.x + (Math.random() - 0.5) * 1.6, this.flyY - 0.2, 0.6, { n: 2, colors: [0xffffff, 0xbfefff, 0x7fe3ff], speed: 2, up: 1.5, life: 0.5, size: 0.5, grav: -8 });
    if (flying) { this.kiteMesh.rotation.z = Math.sin(t * 3) * 0.25; this.kiteMesh.position.x = Math.sin(t * 2) * 0.4; u.chassis.rotation.x = damp(u.chassis.rotation.x, -0.08 + Math.sin(t * 2.5) * 0.05, 6, dt); }
    this.shieldMesh.visible = this.shields > 0;
    if (this.shields > 0) { this.shieldMesh.rotation.y += dt; this.shieldMesh.material.opacity = 0.22 + Math.sin(t * 6) * 0.06; }
    const pm = this.power.magnet, px2 = this.power.multiplier, ps = this.power.songkran;
    const blinkOut = (v) => v > 1.5 || Math.floor(v * 8) % 2 === 0; // blink in the last 1.5 s
    this.magnetRing.visible = this.magnetRing2.visible = pm > 0 && blinkOut(pm);
    if (pm > 0) {
      const a = (t * 1.3) % 1, b = (a + 0.5) % 1;
      this.magnetRing.scale.setScalar(1.6 - a * 0.9); this.magnetRing.material.opacity = 0.2 + a * 0.7;
      this.magnetRing2.scale.setScalar(1.6 - b * 0.9); this.magnetRing2.material.opacity = 0.2 + b * 0.7;
    }
    this.goldRing.visible = px2 > 0 && blinkOut(px2);
    if (px2 > 0) {
      this.goldRing.position.y = 3.1 + Math.sin(t * 4) * 0.12;
      this.goldRing.material.opacity = 0.65 + Math.sin(t * 9) * 0.25;
      if (Math.random() < dt * 22) this.particles.emit(this.x + (Math.random() - 0.5) * 1.8, 0.6 + Math.random() * 2, (Math.random() - 0.5) * 1.6, { n: 1, colors: [0xffe14d, 0xffffff], speed: 0.4, up: 1.4, life: 0.6, size: 0.4, grav: 0, world: 0 });
    }
    this.waterMesh.visible = ps > 0 && blinkOut(ps);
    if (ps > 0) { this.waterMesh.rotation.y -= dt * 1.5; this.waterMesh.material.opacity = 0.28 + Math.sin(t * 7) * 0.07; }
    // exhaust puffs from the pipe (left rear), grey and small
    if (this.speed > 3 && this.y < 0.05 && this.power.turbo <= 0 && Math.random() < dt * 9) {
      this.particles.emit(this.x - 0.35, 0.35, 1.05, { n: 1, colors: [0xb9b4ad, 0xcfcac3], speed: 0.1, up: 0.5, life: 0.45, size: 0.09, grav: 0.4, grow: 0.3, world: 0 });
    }
    // dust / exhaust trail
    if (this.sea) { /* the wake mesh does this on the water */ } else if (this.speed > 3 && this.y < 0.05 && Math.random() < dt * 16) {
      const tr = this.trail; this.particles.emit(this.x + (Math.random() < 0.5 ? -0.5 : 0.5), 0.1, 0.75, { n: tr ? 2 : 1, color: tr === 'forest' ? 0xa87448 : tr === 'beach' ? 0xf0dcb0 : 0xe4d6bc, speed: 0.2, up: tr ? 0.7 : 0.3, life: tr ? 0.6 : 0.25, size: tr ? 0.32 : 0.16, grav: 0.3, grow: tr ? 0.5 : 0.25, world: 0 }); // dirt and sand kick up a real dust trail
    }
    if (!this.sea && this.state === 'playing' && this.y < 0.05 && Math.random() < dt * 14) // a thin grey exhaust haze from the tailpipe
      this.particles.emit(this.x + 0.25, 0.3, 1.2, { n: 1, colors: [0x6f6a66, 0x86807a], speed: 0.3, up: 0.45, life: 0.5, size: 0.1, grav: -0.4, grow: 1.4, world: 0 });
    if (this.power.turbo > 0 && Math.random() < dt * 40) {
      this.particles.emit(this.x + (Math.random() - 0.5) * 6, 0.5 + Math.random() * 3, -6 - Math.random() * 10, { n: 1, color: 0xffffff, speed: 0, up: 0, life: 0.25, size: 0.35, grav: 0, world: 1 });
    }
    if (this.power.songkran > 0 && Math.random() < dt * 40) {
      const sx = Math.random() < 0.5 ? -1 : 1;
      this.particles.emit(this.x + sx * 0.9, 1.6, 0.2, { n: 2, colors: [0x7fd3ff, 0xffffff], speed: 1, up: 3, life: 0.5, size: 0.55, grav: -9, world: 0 });
    }
    if (this.power.magnet > 0 && Math.random() < dt * 15) {
      this.particles.emit(this.x, 1.2, 0, { n: 1, color: 0x7dffb0, speed: 2.5, up: 0.5, life: 0.5, size: 0.5, grav: 0, world: 0 });
    }
  }

  addTrauma(a) { this.trauma = Math.min(1, this.trauma + a * (this.reduced ? 0.3 : 1)); }

  updateCamera(rawDt, dt) {
    const c = this.camera;
    if (this.state === 'intro') {
      // drone move: tight close-up on the canopy roof with the siamtours print, then a smooth pull-back
      // and rise along the chase-camera line until it settles behind the tuk-tuk
      const k = 1 - Math.max(0, this.introT) / INTRO_T;
      const e = k < 0.25 ? 0 : (() => { const q = (k - 0.25) / 0.75; return q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2; })(); // hold on the logo first
      const C = new THREE.Vector3(this.x, 1.27, 0.42);           // the logo on the back of the canopy
      const D = new THREE.Vector3(0, 1.78, 4.88).normalize();      // the chase camera's line of sight to it
      const d0 = this.introWide ? 4.6 : 3.1, dist = d0 + (5.2 - d0) * e; // a softer close-up: the whole canopy and logo stay sharp (other vehicles: barely any zoom)
      c.position.copy(C).addScaledVector(D, dist);
      c.position.x = this.x * (1 - e) + this.x * 0.55 * e;
      const look = C.clone().lerp(new THREE.Vector3(this.x * 0.45, 1.45, -18), Math.pow(e, 2.6));
      c.lookAt(look);
      const fov = 50 + (this.baseFov - 50) * e;
      if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); }
      return;
    }
    const tx = this.x * 0.55;
    const menu = this.state === 'menu';
    const roofLift = Math.min(this.y, 3.2) * (this.roofY > 0 || this.y > 2.4 ? 0.75 : 0.35); // rise with the tuk on the bus roofs
    const yTarget = menu ? 3.6 : 3.05 + roofLift + this.flyY * 0.55;
    const zTarget = menu ? 6.6 : 5.3 - (this.turboF - 1) * 1.2;
    this.camPos.x = damp(this.camPos.x, tx, 7, rawDt);
    this.camPos.y = damp(this.camPos.y, yTarget, 4, rawDt);
    this.camPos.z = damp(this.camPos.z, zTarget, 3, rawDt);
    c.position.copy(this.camPos);
    this.trauma = Math.max(0, this.trauma - rawDt * 1.3);
    this.shakeT += rawDt * 30;
    const sh = this.trauma * this.trauma;
    c.position.x += Math.sin(this.shakeT * 1.7) * 0.35 * sh;
    c.position.y += Math.sin(this.shakeT * 2.3) * 0.25 * sh;
    c.lookAt(this.x * 0.45, 1.45 + this.y * 0.55 + this.flyY * 0.45, -18);
    c.rotation.z += Math.sin(this.shakeT * 1.1) * 0.03 * sh;
    const fovT = this.baseFov + (this.turboF - 1) * 7; // a light speed-zoom on the shake, so your vehicle doesn't look like it shrank
    if (Math.abs(c.fov - fovT) > 0.05) { c.fov = damp(c.fov, fovT, 4, rawDt); c.updateProjectionMatrix(); }
  }
}
