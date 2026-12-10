// One pooled point-sprite system for dust, sparkles, hit bursts, steam and water.
import * as THREE from 'three';
import { glowTexture } from './textures.js';

const N = 700;
export class Particles {
  constructor(scene) {
    this.pos = new Float32Array(N * 3);
    this.col = new Float32Array(N * 3);
    this.size = new Float32Array(N);
    this.alpha = new Float32Array(N);
    this.vel = new Float32Array(N * 3);
    this.life = new Float32Array(N);
    this.max = new Float32Array(N);
    this.grav = new Float32Array(N);
    this.grow = new Float32Array(N);
    this.world = new Uint8Array(N); // 1 = moves with the street
    this.cursor = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: glowTexture() }, scale: { value: 400 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying float vA; varying vec3 vC; uniform float scale;
        void main(){ vA = alpha; vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying float vA; varying vec3 vC;
        void main(){ vec4 t = texture2D(map, gl_PointCoord); if (vA <= 0.0) discard; gl_FragColor = vec4(vC, t.a * vA); }`,
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.geo = g;
  }
  setScale(h) { this.points.material.uniforms.scale.value = h * 0.6; }
  emit(x, y, z, { n = 10, color = 0xffffff, speed = 3, up = 2, life = 0.7, size = 0.6, grav = -6, spread = 1, grow = 0, world = 1, colors } = {}) {
    const c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const i = this.cursor; this.cursor = (this.cursor + 1) % N;
      c.set(colors ? colors[k % colors.length] : color);
      this.pos[i * 3] = x + (Math.random() - 0.5) * spread * 0.4;
      this.pos[i * 3 + 1] = y + (Math.random() - 0.5) * spread * 0.3;
      this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * spread * 0.4;
      const a = Math.random() * Math.PI * 2, r = Math.random() * speed;
      this.vel[i * 3] = Math.cos(a) * r;
      this.vel[i * 3 + 1] = up * (0.4 + Math.random() * 0.8);
      this.vel[i * 3 + 2] = Math.sin(a) * r;
      this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
      this.size[i] = size * (0.6 + Math.random() * 0.7);
      this.life[i] = this.max[i] = life * (0.6 + Math.random() * 0.6);
      this.grav[i] = grav; this.grow[i] = grow; this.world[i] = world;
      this.alpha[i] = 1;
    }
  }
  update(dt, worldDz) {
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const k = i * 3;
      this.vel[k + 1] += this.grav[i] * dt;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt + (this.world[i] ? worldDz : 0);
      this.size[i] += this.grow[i] * dt;
      const t = this.life[i] / this.max[i];
      this.alpha[i] = Math.max(0, Math.min(1, t * 1.6));
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.alpha.needsUpdate = true;
    this.geo.attributes.size.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
  clear() { this.life.fill(0); this.alpha.fill(0); }
}
