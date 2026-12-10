// Time of day per stage: day -> golden hour -> sunset -> night market, blended smoothly.
import * as THREE from 'three';
import { M } from './models.js';

const C = (h) => new THREE.Color(h);
export const TOD = {
  day:    { top: C(0x2a86e3), mid: C(0x8fd0f7), bot: C(0xfff0d8), sun: C(0xfff0d6), sunI: 2.8, sunDir: new THREE.Vector3(7, 16, 9), hs: C(0xcfeaff), hg: C(0xe9c99a), hI: 1.3, fog: C(0xf3e6cf), near: 42, far: 165, exp: 1.08, night: 0, tint: C(0xffffff) },
  golden: { top: C(0x3a78d0), mid: C(0xa9cdec), bot: C(0xffd59a), sun: C(0xffcf8a), sunI: 2.7, sunDir: new THREE.Vector3(10, 10, 6), hs: C(0xffe6c8), hg: C(0xd9a874), hI: 1.15, fog: C(0xf8d9a6), near: 42, far: 165, exp: 1.1, night: 0.05, tint: C(0xffe2b8) },
  sunset: { top: C(0x3d3c9a), mid: C(0xc36aa0), bot: C(0xffab6b), sun: C(0xff9a5c), sunI: 2.3, sunDir: new THREE.Vector3(12, 6, 4), hs: C(0xffc0ae), hg: C(0x8a5a7a), hI: 1.0, fog: C(0xf0a28a), near: 38, far: 160, exp: 1.06, night: 0.45, tint: C(0xffb09a) },
  dusk:   { top: C(0x23246e), mid: C(0x7a4c9c), bot: C(0xff9a6a), sun: C(0xffa070), sunI: 1.7, sunDir: new THREE.Vector3(9, 7, 5), hs: C(0xd4b0e0), hg: C(0x6a4a6a), hI: 0.85, fog: C(0xb27a98), near: 34, far: 155, exp: 1.12, night: 0.7, tint: C(0xd8a0b8) },
  rain:   { top: C(0x4a5566), mid: C(0x7d8896), bot: C(0xa9b1ba), sun: C(0xc9d3e0), sunI: 1.0, sunDir: new THREE.Vector3(5, 14, 8), hs: C(0xb9c6d6), hg: C(0x4d5560), hI: 1.05, fog: C(0x8d97a3), near: 26, far: 135, exp: 1.12, night: 0.42, tint: C(0x9aa6b4) },
  night:  { top: C(0x050a26), mid: C(0x17225a), bot: C(0x47326e), sun: C(0x9fb0ff), sunI: 0.4, sunDir: new THREE.Vector3(-6, 14, 8), hs: C(0x4a5aa8), hg: C(0x2a2040), hI: 0.42, fog: C(0x221f4c), near: 28, far: 145, exp: 1.25, night: 1, tint: C(0x4a5590) },
};
TOD.sea = { ...TOD.day, hs: C(0xd6f2ff), hg: C(0x7fd0d8), fog: C(0x58aed2), near: 55, far: 200, tint: C(0xffffff) }; // Phang Nga Bay: a sea-blue haze that melts into the painted horizon
TOD.party = { top: C(0x0a0630), mid: C(0x3a1260), bot: C(0x9a2a8a), sun: C(0xd0a0ff), sunI: 0.55, sunDir: new THREE.Vector3(-6, 14, 8), hs: C(0xff6ad8), hg: C(0x20c8d0), hI: 0.75, fog: C(0x3a1650), near: 28, far: 145, exp: 1.3, night: 1, tint: C(0x9a5ad0) }; // full moon party: neon pink and cyan light
TOD.forest = { ...TOD.day, top: C(0x3a8ad8), mid: C(0xa8d8c0), bot: C(0xf4f0c8), sun: C(0xfff0c0), sunI: 2.5, hs: C(0xe0f4d0), hg: C(0x5a7a32), hI: 1.25, fog: C(0xc4d8a8), near: 30, far: 150, tint: C(0xf6ffe6) }; // jungle trail: a soft green-gold morning mist
export const STAGE_TOD = ['day', 'day', 'golden', 'sunset', 'night', 'night'];

export class Atmosphere {
  constructor({ scene, renderer, hemi, sun, world }) {
    Object.assign(this, { scene, renderer, hemi, sun, world });
    this.cur = this.clone(TOD.day);
    this.target = TOD.day;
    this.sunDir = new THREE.Vector3();
    const mat = new THREE.ShaderMaterial({
      uniforms: { top: { value: this.cur.top.clone() }, mid: { value: this.cur.mid.clone() }, bot: { value: this.cur.bot.clone() }, stars: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform float stars; varying vec3 vP;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
        void main(){ float y = vP.y; vec3 c = mix(bot, mid, smoothstep(-0.02, 0.16, y)); c = mix(c, top, smoothstep(0.16, 0.6, y));
          if (stars > 0.0) { vec3 q = floor(vP * 260.0); float s = step(0.9975, h(q)) * smoothstep(0.1, 0.4, y); c += vec3(s * stars); }
          gl_FragColor = vec4(c, 1.0);
#include <colorspace_fragment>
}`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(390, 32, 16), mat);
    this.sky.renderOrder = -10;
    scene.add(this.sky);
    scene.background = null;
    this.apply();
  }
  clone(p) { const o = {}; for (const k in p) o[k] = p[k].clone ? p[k].clone() : p[k]; return o; }
  set(name) { this.target = TOD[name] || TOD.day; }
  snap(name) { this.target = TOD[name] || TOD.day; this.cur = this.clone(this.target); this.apply(); }
  update(dt, camera) {
    const k = 1 - Math.exp(-dt * 0.8);
    const c = this.cur, t = this.target;
    for (const key in c) {
      if (c[key].isColor) c[key].lerp(t[key], k);
      else if (c[key].isVector3) c[key].lerp(t[key], k);
      else c[key] += (t[key] - c[key]) * k;
    }
    this.apply();
    this.sky.position.copy(camera.position);
  }
  apply() {
    const c = this.cur;
    const u = this.sky.material.uniforms;
    u.top.value.copy(c.top); u.mid.value.copy(c.mid); u.bot.value.copy(c.bot); u.stars.value = Math.max(0, c.night - 0.4) * 1.6;
    this.sun.color.copy(c.sun); this.sun.intensity = c.sunI;
    this.sunDir.copy(c.sunDir);
    this.hemi.color.copy(c.hs); this.hemi.groundColor.copy(c.hg); this.hemi.intensity = c.hI;
    this.scene.fog.color.copy(c.fog); this.scene.fog.near = c.near; this.scene.fog.far = c.far;
    this.renderer.toneMappingExposure = c.exp;
    const n = c.night;
    M.shopGlow.emissiveIntensity = n * 1.4;
    M.lantern.color.setScalar(1 + n * 1.6);
    this.scene.environmentIntensity = 0.45 * (1 - n * 0.65);
    if (this.onApply) this.onApply(c);
    M.lampGlow.opacity = n;
    for (const m of Object.values(M.facadeMats || {})) m.emissiveIntensity = 0.06 + n * 0.32;
    for (const m of M.signCache.values()) m.emissiveIntensity = 0.12 + n * 1.5;
    for (const m of [M.coin10[1], M.coin50[1], M.coin100[1]]) m.emissiveIntensity = 0.22 + n * 0.5;
    this.world.setTint(c.tint, n);
  }
}
