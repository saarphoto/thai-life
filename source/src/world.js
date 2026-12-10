// The endless street: fixed road planes with scrolling textures, recycled scenery segments,
// a static horizon (sky, skyline, golden prang), the BTS viaduct and train, walkers and flags.
import * as THREE from 'three';
import * as T from './textures.js';
import { M, M as MAT, makeFacadeBuilding, FACADES, makeBuilding, makeFurniture, makeTower, makeViaduct, makeTrain, makeLandmark, makePedestrian, makeElephant, SHOP_TYPES, FLAG_GEO, FLAG_BASE } from './models.js';
import { rv, pick, Builder } from './util.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { fitModel } from './models.js';

export const SEG_L = 24;
export const SEG_N = 7;
export const ROAD_HALF = 3.5;
export const SIDEWALK = 6.6;

export class World {
  constructor(scene, particles, opts = {}) {
    this.scene = scene; this.particles = particles;
    this.types = opts.types || SHOP_TYPES; this.viaduct = opts.viaduct !== false; this.opts = opts;
    this.root = new THREE.Group(); scene.add(this.root);
    this.time = 0;
    this.buildGround();
    this.buildHorizon();
    // building/furniture variant libraries (built once, cloned cheaply: geometry is shared)
    this.lib = { shops: {}, furn: [], towers: [] };
    for (const t of new Set(this.types)) {
      const f = FACADES.find((x) => x.key === t && M.facadeMats[t]);
      this.lib.shops[t] = f ? [makeFacadeBuilding(f), makeFacadeBuilding(f)] : [makeBuilding(t), makeBuilding(t)];
    }
    for (let v = 0; v < 4; v++) this.lib.furn.push(makeFurniture(v, SEG_L));
    for (let i = 0; i < 8; i++) this.lib.towers.push(makeTower());
    this.viaductA = makeViaduct(SEG_L, true);
    this.viaductB = makeViaduct(SEG_L, false);
    this.segments = [];
    this.shopBag = [];
    for (let i = 0; i < SEG_N; i++) {
      const s = { group: new THREE.Group(), z: 0, steam: [] };
      s.group.position.z = SEG_L - i * SEG_L;
      this.root.add(s.group);
      this.dress(s, i);
      this.segments.push(s);
    }
    this.train = makeTrain(); this.train.position.set(-3.0, 11.9, -400); this.root.add(this.train);
    this.trainV = 0; this.trainTimer = this.viaduct ? 4 : 1e9;
    this.elephants = [];
    for (let i = 0; i < 2; i++) {
      const e = makeElephant({ blanket: i ? 0x1f4fd1 : 0xc0262d });
      e.scale.setScalar(0.8);
      const side = i ? 1 : -1;
      e.position.set(side * 5.3, 0.15, -60 - i * 70);
      e.userData = { side, v: 1.1 };
      this.root.add(e); this.elephants.push(e);
    }
    this.walkers = [];
    for (let i = 0; i < 14; i++) {
      const p = makePedestrian();
      const side = i % 2 ? 1 : -1;
      p.position.set(side * (4.6 + rv() * 1.4), 0.15, -i * 12 + 10);
      p.userData = { v: (rv() < 0.5 ? -1 : 1) * (0.8 + rv() * 0.6), phase: rv() * 6, side };
      p.rotation.y = p.userData.v > 0 ? 0 : Math.PI;
      this.root.add(p); this.walkers.push(p);
    }
  }

  buildGround() {
    const LEN = 220;
    const road = T.roadTexture(); road.repeat.set(1, LEN / 32);
    this.roadTex = road;
    // asphalt with real relief: grain, cracks and patches catch the light; worn tracks and stains are smoother and pick up
    // a warm sheen of the sky (uSkyRefl follows the time of day), like the concept art
    const rr = T.reliefMaps(road, { strength: 2.6, rough: [0.8, 0.95] });
    this.roadMat = new THREE.MeshStandardMaterial({ map: road, normalMap: rr.normal, normalScale: new THREE.Vector2(0.9, 0.9), roughnessMap: rr.rough, roughness: 1, metalness: 0.04, envMapIntensity: 0.8, color: 0xc9c4c0 });
    this.skyRefl = { value: new THREE.Color(0xffc890) };
    const detail = T.asphaltDetailTexture(), wet = T.roadWetMask();
    this.roadMat.onBeforeCompile = (sh) => {
      sh.uniforms.uSkyRefl = this.skyRefl; sh.uniforms.uDetail = { value: detail }; sh.uniforms.uWet = { value: wet };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSkyRefl; uniform sampler2D uDetail; uniform sampler2D uWet;')
        // close-up grain (tile 1.5 m), fading out with distance
        .replace('#include <map_fragment>', `#include <map_fragment>
          { float dd = texture2D(uDetail, vMapUv * vec2(7.0, 32.0) / 1.5).r; float near = 1.0 - smoothstep(12.0, 45.0, length(vViewPosition)); diffuseColor.rgb *= mix(1.0, 0.55 + dd * 0.75, near); }`)
        // oil stains, tyre tracks and damp patches are smoother: they take a warm sheen of the low sky
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float wetK = texture2D(uWet, vMapUv).r; roughnessFactor = mix(roughnessFactor, 0.35, wetK * 0.8);`)
        .replace('#include <opaque_fragment>', `{ vec3 vv = normalize(vViewPosition); float fr = pow(1.0 - clamp(dot(normal, -vv), 0.0, 1.0), 2.0);
            outgoingLight += uSkyRefl * fr * wetK * 0.3 * (1.0 - smoothstep(18.0, 60.0, length(vViewPosition))); }
          #include <opaque_fragment>`);
    };
    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, LEN), this.roadMat);
    roadMesh.rotation.x = -Math.PI / 2; roadMesh.position.set(0, 0, 20 - LEN / 2); roadMesh.receiveShadow = true;
    this.scene.add(roadMesh); this.roadMesh = roadMesh; this.landParts = [];
    const sw = T.sidewalkTexture(); sw.repeat.set(1.5, LEN / 3);
    this.swTex = sw;
    const sr = T.reliefMaps(sw, { strength: 3.2, rough: [0.55, 0.95] });
    const swMat = new THREE.MeshStandardMaterial({ map: sw, normalMap: sr.normal, normalScale: new THREE.Vector2(1, 1), roughnessMap: sr.rough, roughness: 1, envMapIntensity: 0.7 });
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(SIDEWALK - ROAD_HALF + 0.6, LEN), swMat);
      m.rotation.x = -Math.PI / 2; m.position.set(s * (ROAD_HALF + (SIDEWALK - ROAD_HALF + 0.6) / 2), 0.15, 20 - LEN / 2); m.receiveShadow = true;
      this.scene.add(m); this.landParts.push(m);
    }
    const curb = T.curbTexture(); curb.repeat.set(LEN / 4, 1);
    this.curbTex = curb;
    const curbMat = new THREE.MeshStandardMaterial({ map: curb, roughness: 0.7 });
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(LEN, 0.16), curbMat);
      m.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2; m.position.set(s * ROAD_HALF, 0.08, 20 - LEN / 2);
      this.scene.add(m); this.landParts.push(m);
    }
    // soft shade along the foot of the curb and the foot of the shop fronts, so the street has depth
    const st = T.shadeStripTexture(), shadeMat = new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, fog: true });
    for (const s of [-1, 1]) for (const [x0, w, flip] of [[SIDEWALK + 0.3, 1.1, true], [ROAD_HALF, 0.6, true]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, LEN), shadeMat); m.rotation.x = -Math.PI / 2;
      // texture runs dark -> clear along u: point the dark edge at the curb / the wall
      const toOut = flip ? s > 0 : s < 0; if (toOut) m.rotation.z = Math.PI;
      const y = x0 <= ROAD_HALF ? 0.012 : 0.155;
      m.position.set(s * (x0 + (flip ? -w / 2 : w / 2)), y, 20 - LEN / 2); m.renderOrder = 1;
      this.scene.add(m); this.landParts.push(m);
    }
    // distant ground under the horizon
    const far = new THREE.Mesh(new THREE.PlaneGeometry(600, 400), new THREE.MeshLambertMaterial({ color: 0xcfc2a5 }));
    far.rotation.x = -Math.PI / 2; far.position.set(0, -0.05, -150); this.scene.add(far); this.far = far;
  }

  // the sea route (Phang Nga Bay): open water instead of the street, karst islands instead of shops
  setSea(on, models, style = {}) {
    if (on && !this.seaMesh) this.makeSeaMesh();
    if (on && this.seaMesh) this.seaMesh.position.set(0, -0.02, this.seaMesh.position.z);
    if (on && models) this.seaProps = models;
    if (on) {
      // each water route has its own look: water colours and what lines the banks (karst | canal | jungle | isles)
      this.seaStyle = style.kind || 'karst';
      const w = Object.assign({ shallow: 0x14aab6, deep: 0x04527a, sky: 0x9fdcf2, far: 0x4fa9cf }, style.water || {}), U = this.seaMat.uniforms;
      U.uShallow.value.set(w.shallow); U.uDeep.value.set(w.deep); U.uSky.value.set(w.sky); U.uFar.value.set(w.far);
      // a river has banks: grassy jungle floor with a muddy edge on both sides
      if (!this.banks) {
        const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
        const gr = x.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, '#7a5a3a'); gr.addColorStop(0.12, '#6f6a3a'); gr.addColorStop(0.3, '#5f8a3a'); gr.addColorStop(1, '#3f6f2a');
        x.fillStyle = gr; x.fillRect(0, 0, 64, 256);
        for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '40,70,20' : '120,150,60'},0.35)`; x.fillRect(Math.random() * 64, Math.random() * 256, 2, 3); }
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 30); this.bankTex = t;
        this.banks = [-1, 1].map((sd) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 260), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 })); m.rotation.x = -Math.PI / 2; if (sd < 0) m.rotation.z = Math.PI; m.position.set(sd * (7.6 + 30), 0.18, 30 - 130); m.receiveShadow = true; this.scene.add(m); return m; });
      }
    }
    this.sea = !!on;
    if (this.seaMesh) this.seaMesh.visible = this.sea;
    if (this.banks) for (const b of this.banks) b.visible = this.sea && this.seaStyle === 'jungle';
    this.shoreSetup();
    this.roadMesh.visible = !this.sea;
    for (const m of this.landParts) m.visible = !this.sea;
    this.far.visible = !this.sea;
    for (const w of this.walkers) w.visible = !this.sea && !(this.lowDetail && this.walkers.indexOf(w) >= 4);
    for (const e of this.elephants) e.visible = !this.sea;
    if (this.sea) { this.trainV = 0; this.train.position.z = -400; }
    this.trainTimer = this.sea || !this.viaduct ? 1e9 : 4;
    for (const s of this.segments) this.dress(s, Math.floor(rv() * 2));
  }
  makeSeaMesh() {
      // painted-style animated sea: soft turquoise swells, horizontal light streaks like the backdrop painting,
      // small sun glints, and the far water fades into the painting's own horizon colour
      const mat = new THREE.ShaderMaterial({
        fog: true,
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uScroll: { value: 0 },
          uShallow: { value: new THREE.Color(0x14aab6) }, uDeep: { value: new THREE.Color(0x04527a) }, uSky: { value: new THREE.Color(0x9fdcf2) },
          uFar: { value: new THREE.Color(0x4fa9cf) }, uSun: { value: new THREE.Vector3(0.25, 0.55, -0.8).normalize() } }]),
        vertexShader: `uniform float uTime; uniform float uScroll; varying vec3 vW; varying float vD; varying float vH; varying vec2 vG;
          #include <fog_pars_vertex>
          // four travelling swells; returns height and its slope
          vec3 waves(vec2 p, float t){
            vec3 r = vec3(0.0);
            vec2 d[4]; d[0]=normalize(vec2(0.3,1.0)); d[1]=normalize(vec2(-0.6,1.0)); d[2]=normalize(vec2(1.0,0.35)); d[3]=normalize(vec2(-1.0,0.6));
            float L[4]; L[0]=9.0; L[1]=5.7; L[2]=3.6; L[3]=2.3;
            float A[4]; A[0]=0.16; A[1]=0.10; A[2]=0.055; A[3]=0.035;
            for(int i=0;i<4;i++){ float k=6.2832/L[i]; float ph=k*dot(d[i],p)+t*sqrt(9.8*k); float c=cos(ph);
              r.x += A[i]*sin(ph); r.y += A[i]*k*d[i].x*c; r.z += A[i]*k*d[i].y*c; }
            return r;
          }
          void main(){
            vec4 w = modelMatrix * vec4(position,1.0);
            vec2 p = vec2(w.x, w.z - uScroll);
            vec3 wv = waves(p, uTime);
            float fade = 1.0 - smoothstep(60.0, 150.0, -w.z); // calm far water so the horizon stays clean
            w.y += wv.x * fade; vH = wv.x * fade; vG = wv.yz * fade; vW = w.xyz;
            vec4 mvPosition = viewMatrix * w; vD = -mvPosition.z; gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `uniform float uTime; uniform float uScroll; uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uSky; uniform vec3 uFar; uniform vec3 uSun;
          varying vec3 vW; varying float vD; varying float vH; varying vec2 vG;
          #include <fog_pars_fragment>
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
          float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
          void main(){
            vec2 p = vec2(vW.x, vW.z - uScroll);
            // ripples on top of the swells
            vec2 q = p*1.4 + vec2(uTime*0.45, -uTime*0.25), q2 = p*3.7 + vec2(-uTime*0.6, uTime*0.3);
            float e = 0.08, r0 = fbm(q), rx = fbm(q+vec2(e,0.0)), rz = fbm(q+vec2(0.0,e));
            float s0 = n(q2), sx = n(q2+vec2(e,0.0)), sz = n(q2+vec2(0.0,e));
            float near = 1.0 - smoothstep(20.0, 70.0, vD);
            vec2 rip = vec2((rx-r0), (rz-r0))/e*0.32 + vec2((sx-s0), (sz-s0))/e*0.12*near;
            vec3 N = normalize(vec3(-vG.x*1.6 - rip.x, 1.0, -vG.y*1.6 - rip.y));
            vec3 V = normalize(cameraPosition - vW);
            float ndv = max(dot(N,V), 0.0), fres = pow(1.0 - ndv, 5.0);
            // troughs deep blue, faces turned to the light clear turquoise
            float lit = clamp(dot(N, normalize(vec3(0.0, 1.0, 0.9))) * 1.6 - 0.75, 0.0, 1.0);
            vec3 col = mix(uDeep, uShallow, clamp(lit * 0.75 + smoothstep(-0.2, 0.25, vH) * 0.35, 0.0, 1.0));
            col = mix(col, uSky, clamp(fres * 0.55, 0.0, 0.5));
            vec3 R = reflect(-uSun, N);
            float sp = pow(max(dot(R, V), 0.0), 300.0) * 3.0 + pow(max(dot(R, V), 0.0), 24.0) * 0.08;
            col += vec3(1.0,0.97,0.9) * sp * (1.0 - smoothstep(30.0, 100.0, vD));
            // thin white crest lines on the tallest swells, a few streaks of foam
            float cr = vH + (fbm(p*0.8+uTime*0.25)-0.5)*0.22;
            float crest = smoothstep(0.2, 0.24, cr) * (1.0 - smoothstep(0.24, 0.32, cr)) * 0.8 * smoothstep(0.5, 0.72, fbm(p*3.2 + uTime*0.4)); // lacy, broken foam
            float sv = fbm(vec2(p.x*0.5+uTime*0.12, p.y*2.2)); float streak = smoothstep(0.74, 0.76, sv) * (1.0 - smoothstep(0.76, 0.8, sv)) * 0.3;
            float foam = max(crest, streak) * (1.0 - smoothstep(25.0, 90.0, vD));
            col = mix(col, vec3(0.94,0.99,1.0), foam);
            col = mix(col, uFar, smoothstep(45.0, 165.0, vD));
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`,
      });
      this.seaMat = mat;
      this.seaMesh = new THREE.Mesh(new THREE.PlaneGeometry(320, 260, 200, 220), mat);
      this.seaMesh.rotation.x = -Math.PI / 2; this.seaMesh.position.set(0, -0.02, 30 - 130);
      this.scene.add(this.seaMesh);
      // lane lines: small real floating buoys on a rope, shared geometry
      this.buoyGeo = new THREE.SphereGeometry(0.075, 12, 8); this.buoyGeo.scale(1, 0.6, 1);
      this.buoyMats = [new THREE.MeshStandardMaterial({ color: 0xff5a3a, roughness: 0.5 }), new THREE.MeshStandardMaterial({ color: 0xf6f6f0, roughness: 0.5 })];
      this.ropeGeo = new THREE.CylinderGeometry(0.025, 0.025, SEG_L, 5); this.ropeGeo.rotateX(Math.PI / 2);
      this.ropeMat = new THREE.MeshStandardMaterial({ color: 0xf2e2c0, roughness: 0.9 });
      // a soft white foam ring around every island where it meets the water
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      const gr = x.createRadialGradient(64, 64, 30, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      const ft = new THREE.CanvasTexture(c); ft.colorSpace = THREE.SRGBColorSpace;
      this.foamGeo = new THREE.PlaneGeometry(1, 1); this.foamGeo.rotateX(-Math.PI / 2);
      this.foamMat = new THREE.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false });
    }
  // a land route that is not a street: a jungle dirt trail (Chiang Mai) or a track along the sand by the sea (Samui)
  // opts: { ground, side, walls[], beachFacades } textures already loaded
  setTrail(kind, opts = {}) {
    const LEN = 220;
    if (kind && !this.trailParts) {
      this.trailParts = [];
      const mk = (w, x, y, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, LEN), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, 20 - LEN / 2); m.receiveShadow = true; this.scene.add(m); this.trailParts.push(m); return m; };
      this.trailRoadMat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
      this.trailSideMat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
      // the edge of the track fades into the ground beside it instead of a hard line
      const c = document.createElement('canvas'); c.width = 64; c.height = 4; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 64, 0);
      gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff'); x.fillStyle = gr; x.fillRect(0, 0, 64, 4);
      const fade = new THREE.CanvasTexture(c);
      this.trailVergeMats = [-1, 1].map(() => new THREE.MeshStandardMaterial({ roughness: 1, transparent: true, alphaMap: fade, depthWrite: false }));
      this.trailRoad = mk(ROAD_HALF * 2 + 0.6, 0, 0.002, this.trailRoadMat);
      this.trailSides = [-1, 1].map((sd) => mk(60, sd * (ROAD_HALF + 0.3 + 30), 0.004, this.trailSideMat));
      this.trailVerges = [-1, 1].map((sd, i) => { const m = mk(1.8, sd * (ROAD_HALF - 0.3), 0.008, this.trailVergeMats[i]); if (sd < 0) m.rotation.z = Math.PI; m.renderOrder = 1; return m; });
      // the beach: a strip of sand on the sea side, then the surf line, then the water
      this.beachStrip = mk(2.2, -(ROAD_HALF + 0.3 + 1.1), 0.004, this.trailSideMat);
      const f = document.createElement('canvas'); f.width = 64; f.height = 256; const y = f.getContext('2d');
      for (let i = 0; i < 256; i += 2) { const a = 0.4 + 0.45 * Math.abs(Math.sin(i * 0.11) * Math.cos(i * 0.037)); const g2 = y.createLinearGradient(0, 0, 64, 0); g2.addColorStop(0, 'rgba(255,255,255,0)'); g2.addColorStop(0.5, `rgba(255,255,255,${a})`); g2.addColorStop(0.7, `rgba(255,255,255,${a * 0.6})`); g2.addColorStop(1, 'rgba(255,255,255,0)'); y.fillStyle = g2; y.fillRect(0, i, 64, 2); }
      this.surfTex = new THREE.CanvasTexture(f); this.surfTex.wrapT = THREE.RepeatWrapping; this.surfTex.repeat.set(1, 18);
      this.beachSurf = mk(2.4, -(ROAD_HALF + 0.3 + 2.2), 0.03, new THREE.MeshBasicMaterial({ map: this.surfTex, transparent: true, depthWrite: false }));
      this.beachSurf.rotation.z = Math.PI;
      // sunbeams in the jungle: soft light shafts slanting down between the trees
      const sb = document.createElement('canvas'); sb.width = 64; sb.height = 256; const z = sb.getContext('2d');
      const g3 = z.createLinearGradient(0, 0, 64, 0); g3.addColorStop(0, 'rgba(255,240,190,0)'); g3.addColorStop(0.5, 'rgba(255,240,190,1)'); g3.addColorStop(1, 'rgba(255,240,190,0)'); z.fillStyle = g3; z.fillRect(0, 0, 64, 256);
      const g4 = z.createLinearGradient(0, 0, 0, 256); g4.addColorStop(0, 'rgba(0,0,0,0.0)'); g4.addColorStop(0.25, 'rgba(0,0,0,0.0)'); g4.addColorStop(1, 'rgba(0,0,0,1)'); z.globalCompositeOperation = 'destination-out'; z.fillStyle = g4; z.fillRect(0, 0, 64, 256);
      this.beamMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sb), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      this.beamGeo = new THREE.PlaneGeometry(2.2, 22); this.beamGeo.translate(0, 11, 0);
      this.trailMats = { wood: new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9 }), cloth: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
        umb: [0xff5a5a, 0x2ab4e8, 0xffc93a, 0xff8ac0, 0x3ac08a].map((c2) => new THREE.MeshStandardMaterial({ color: c2, roughness: 0.7, side: THREE.DoubleSide })), flame: new THREE.MeshBasicMaterial({ color: 0xffa040 }) };
      this.trailGeo = { pole: new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), cone: new THREE.ConeGeometry(1.25, 0.55, 10, 1, true), seat: new THREE.BoxGeometry(0.7, 0.12, 1.9), torch: new THREE.CylinderGeometry(0.045, 0.06, 1.6, 5), flame: new THREE.ConeGeometry(0.13, 0.42, 6) };
      this.wallGeo = new THREE.PlaneGeometry(1, 1); this.wallGeo.translate(0, 0.5, 0);
    }
    this.trail = kind || null;
    if (kind) {
      const set = (mat, tex, rx, ry) => { if (!tex) return; const t = tex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; mat.map = t; mat.needsUpdate = true; return t; };
      const rw = ROAD_HALF * 2 + 0.6;
      this.trailRoadTex = set(this.trailRoadMat, opts.ground, 1, LEN / rw);
      const nm = opts.ground && T.reliefMaps(this.trailRoadTex, { strength: 3, rough: [0.85, 1] }); if (nm) { nm.normal.repeat.copy(this.trailRoadTex.repeat); nm.normal.wrapS = nm.normal.wrapT = THREE.RepeatWrapping; this.trailRoadMat.normalMap = nm.normal; this.trailRoadMat.normalScale = new THREE.Vector2(1, 1); this.trailRoadMat.needsUpdate = true; }
      this.trailSideTex = set(this.trailSideMat, opts.side, 60 / 6, LEN / 6);
      this.trailVergeTex = this.trailVergeMats.map((m) => set(m, opts.side, 1.8 / 6, LEN / 6));
      this.trailWalls = (opts.walls || []).map((t) => { t.colorSpace = THREE.SRGBColorSpace; return { mat: new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }), far: new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, color: 0x9fb8a8 }), ar: t.image.width / t.image.height }; });
      this.trailOpts = opts;
      this.far.material.color.set(kind === 'forest' ? 0x3f6a2e : 0xf1dcae);
    } else if (this.far) this.far.material.color.set(0xcfc2a5);
    const forest = kind === 'forest', beach = kind === 'beach';
    if (this.trailParts) {
      this.trailRoad.visible = !!kind; for (const m of this.trailSides) m.visible = !!kind; for (const m of this.trailVerges) m.visible = !!kind;
      this.trailSides[0].visible = forest; // on the beach the sea side is water past a strip of sand
      this.beachStrip.visible = beach; this.beachSurf.visible = beach;
    }
    if (beach) { this.makeSeaMesh && !this.seaMesh && this.makeSeaMesh(); const U = this.seaMat.uniforms; U.uShallow.value.set(0x2fd0c8); U.uDeep.value.set(0x0a86a8); U.uSky.value.set(0xffc8a0); U.uFar.value.set(0x6cc0d0); }
    if (this.seaMesh && !this.sea) { this.seaMesh.visible = beach; this.seaMesh.position.x = beach ? -(ROAD_HALF + 0.3 + 2.2 + 160 - 0.6) : 0; this.seaMesh.position.y = beach ? -0.12 : -0.02; } // the water only out past the sand
    this.roadMesh.visible = !kind && !this.sea;
    for (const m of this.landParts) m.visible = !kind && !this.sea;
    this.trainTimer = kind || this.sea || !this.viaduct ? 1e9 : 4; if (kind) { this.trainV = 0; this.train.position.z = -400; }
    for (const w of this.walkers) { w.visible = !forest && !this.sea && !(this.lowDetail && this.walkers.indexOf(w) >= 4); if (beach) w.position.x = 4.9 + rv() * 4; }
    for (const e of this.elephants) e.visible = !beach && !this.sea;
    for (const s of this.segments) this.dress(s, Math.floor(rv() * 2));
  }
  // a painted wall of jungle standing beside the trail, facing the road
  jungleWall(g, side, x, z, w, far) {
    const W = pick(this.trailWalls); if (!W) return;
    const m = new THREE.Mesh(this.wallGeo, far ? W.far : W.mat); m.scale.set(w, w / W.ar, 1); m.position.set(side * x, -0.2, z); m.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; if (rv() < 0.5) m.scale.x *= -1; g.add(m);
  }
  dressForest(s) {
    const g = s.group, P = this.props || {}, O = this.trailOpts || {};
    const one = (v) => (Array.isArray(v) ? pick(v) : v);
    for (const side of [-1, 1]) {
      // three layers of jungle: close painted walls, a taller one behind, and a dim far one, so the forest has depth
      this.jungleWall(g, side, 8.4 + rv() * 1.2, -SEG_L / 2 + (rv() - 0.5) * 4, 27 + rv() * 4);
      this.jungleWall(g, side, 14 + rv() * 3, -SEG_L / 2 + 6, 36 + rv() * 6, true);
      if (rv() < 0.6) this.jungleWall(g, side, 24 + rv() * 6, -rv() * SEG_L, 48, true);
      // 3D trees and bamboo in front of the walls, rocks and logs on the forest floor
      for (let k = 0; k < 2; k++) {
        const z = -k * 12 - rv() * 8, x = side * (6.4 + rv() * 2.4), roll = rv();
        const src = roll < 0.45 ? one(P.palm) : roll < 0.8 ? one(P.tree) : null;
        if (src) { const p = src.clone(); p.position.set(x, 0, z); p.rotation.y = rv() * 6.28; p.scale.multiplyScalar(0.85 + rv() * 0.3); g.add(p); this.propShadow(g, x, z, 2.2); }
      }
      if (O.boulder && rv() < 0.55) { const b = O.boulder.clone(), H = 0.9 + rv() * 1.6; b.scale.multiplyScalar(H); b.position.set(side * (5 + rv() * 3), 0, -rv() * SEG_L); b.rotation.y = rv() * 6.28; g.add(b); }
      if (O.log && rv() < 0.3) { const b = O.log.clone(); b.position.set(side * (6.5 + rv() * 2), 0, -rv() * SEG_L); b.rotation.y = rv() * 0.6 - 0.3 + Math.PI / 2; g.add(b); }
      if (P.pot && rv() < 0.06) { const p = one(P.pot).clone(); p.position.set(side * 5.2, 0, -rv() * SEG_L); p.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(p); } // a little spirit house in the trees
      // a shaft of morning light through the canopy
      if (rv() < 0.7) { const b = new THREE.Mesh(this.beamGeo, this.beamMat); b.position.set(side * (2 + rv() * 6), 0, -rv() * SEG_L); b.rotation.set(0, (rv() - 0.5) * 0.8, side * (0.25 + rv() * 0.2)); g.add(b); }
    }
  }
  dressBeach(s) {
    const g = s.group, P = this.props || {}, O = this.trailOpts || {}, Mt = this.trailMats, G = this.trailGeo;
    const one = (v) => (Array.isArray(v) ? pick(v) : v);
    // the land side: beach bars and stalls set back on the sand, umbrellas and loungers in front of them, palms everywhere
    for (let k = 0; k < 2; k++) {
      const type = this.nextShop(); const lib = type && this.lib.shops[type];
      if (lib) { const v = pick(lib).clone(), z = -6 - k * 12; v.position.set(13.5, 0, z); v.scale.multiplyScalar(0.92); g.add(v); }
    }
    for (let k = 0; k < 2; k++) if (rv() < 0.85) {
      const x = 6.4 + rv() * 4.5, z = -3 - k * 12 - rv() * 5, mi = Math.floor(rv() * 5);
      if (O.lounger && rv() < 0.5) { const l = O.lounger.clone(); l.position.set(x, 0, z); l.rotation.y = -Math.PI / 2 + (rv() - 0.5) * 0.6; g.add(l); }
      else { const p = new THREE.Mesh(G.pole, Mt.wood); p.position.set(x, 1.1, z); g.add(p); const c = new THREE.Mesh(G.cone, Mt.umb[mi]); c.position.set(x, 2.25, z); g.add(c);
        for (const dz of [-0.9, 0.9]) { const l = new THREE.Mesh(G.seat, Mt.cloth); l.position.set(x - 0.4, 0.2, z + dz); l.rotation.y = Math.PI / 2; g.add(l); } }
    }
    if (O.surf && rv() < 0.35) { const r = O.surf.clone(); r.position.set(6 + rv() * 2, 0, -rv() * SEG_L); r.rotation.y = -Math.PI / 2; g.add(r); }
    if (O.castle && rv() < 0.25) { const c = O.castle.clone(); c.position.set(-(ROAD_HALF + 1.2 + rv() * 0.6), 0, -rv() * SEG_L); c.rotation.y = rv() * 6.28; g.add(c); }
    for (const side of [-1, 1]) {
      const n = side > 0 ? 2 : 1;
      for (let k = 0; k < n && P.palm; k++) { const p = one(P.palm).clone(), x = side > 0 ? 5.2 + rv() * 8 : -(ROAD_HALF + 1.2 + rv() * 0.8), z = -k * 12 - rv() * 8; p.position.set(x, 0, z); p.rotation.y = rv() * 6.28; p.scale.multiplyScalar(1 + rv() * 0.45); if (side < 0) p.rotation.z = -0.12; g.add(p); this.propShadow(g, x, z, 1.8); }
    }
    // tiki torches along the land side of the track
    for (let k = 0; k < 2; k++) { const z = -k * 12 - 4; const t = new THREE.Mesh(G.torch, Mt.wood); t.position.set(4.6, 0.8, z); g.add(t); const f = new THREE.Mesh(G.flame, Mt.flame); f.position.set(4.6, 1.75, z); g.add(f); }
    // out in the shallows: over-water villas on stilts
    if (O.villa && rv() < 0.35) { const v = O.villa.clone(); v.position.set(-(16 + rv() * 10), -0.25, -6 - rv() * 12); v.rotation.y = Math.PI / 2; g.add(v); }
  }
  propShadow(g, x, z, r) { // a soft shade on the tiles under a tree or planter
    if (!this.propShadowMat) { this.propShadowMat = new THREE.MeshBasicMaterial({ map: T.contactShadowTexture(), transparent: true, depthWrite: false, opacity: 0.7 }); this.propShadowGeo = new THREE.PlaneGeometry(1, 1); this.propShadowGeo.rotateX(-Math.PI / 2); }
    const m = new THREE.Mesh(this.propShadowGeo, this.propShadowMat); m.scale.set(r, 1, r); m.position.set(x, 0.165, z); m.renderOrder = 1; g.add(m);
  }
  laneFloats(g) {
    for (const lx of [-ROAD_HALF / 3, ROAD_HALF / 3]) for (let k = 0; k < 8; k++) {
      const b = new THREE.Mesh(this.buoyGeo, this.buoyMats[k % 2 === 0 ? 0 : 1]); b.position.set(lx, 0.12, -k * 3 - 1.5); g.add(b);
    }
  }
  foamAt(g, x, z, w) { const f = new THREE.Mesh(this.foamGeo, this.foamMat); f.scale.set(w, 1, w); f.position.set(x, 0.12, z); g.add(f); }
  // Bangkok khlong: stilt houses, canal shops and temple steps line both banks; vendor boats moored at the piers
  dressCanal(s) {
    const g = s.group, P = this.seaProps || {};
    this.laneFloats(g);
    for (const side of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const type = this.nextShop(); if (!type || !this.lib.shops[type]) continue;
        const v = pick(this.lib.shops[type]).clone(), z = -6 - k * 12;
        v.position.set(side * (SIDEWALK + 0.4), -0.35, z); if (side < 0) v.rotation.y = Math.PI; g.add(v);
      }
      if (P.boat && rv() < 0.55) { const b = P.boat.clone(); b.position.set(side * (5.4 + rv() * 0.4), -0.05, -3 - rv() * 18); b.rotation.y = rv() < 0.5 ? 0.08 : Math.PI - 0.08; g.add(b); }
      if (P.palm && rv() < 0.4) { const p = pick([].concat(P.palm)).clone(); p.position.set(side * (SIDEWALK + 1.6), 0, -rv() * SEG_L); g.add(p); }
    }
  }
  // Chiang Mai river: jungle banks with big trees, mossy boulders in the shallows, now and then an elephant bathing
  dressJungle(s) {
    const g = s.group, P = this.seaProps || {}, rocks = [P.k1, P.k2].filter(Boolean);
    this.laneFloats(g);
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) { const src = P.tree && (rv() < 0.6 ? pick([].concat(P.tree)) : pick([].concat(P.palm || P.tree))); if (!src) break; const t = src.clone(); t.position.set(side * (9 + rv() * 7), 0.18, -k * 8 - rv() * 6); t.rotation.y = rv() * 6.28; t.scale.multiplyScalar(1.2 + rv() * 0.6); g.add(t); }
      if (rocks.length && rv() < 0.7) { const m = pick(rocks).clone(), H = 1.2 + rv() * 2.2, x = side * (6 + rv() * 2.5), z = -rv() * SEG_L; m.scale.setScalar(H); m.position.set(x, -H * 0.25, z); m.rotation.y = rv() * 6.28; g.add(m); this.foamAt(g, x, z, H * 1.6); }
      if (rocks.length && rv() < 0.5) { const m = pick(rocks).clone(), H = 8 + rv() * 10, x = side * (18 + rv() * 14), z = -rv() * SEG_L; m.scale.setScalar(H); m.position.set(x, -H * 0.05, z); m.rotation.y = rv() * 6.28; g.add(m); }
      if (P.elephant && rv() < 0.18) { const e = P.elephant.clone(); e.position.set(side * (7.2 + rv()), -0.55, -4 - rv() * 14); e.rotation.y = side > 0 ? -Math.PI / 2 + 0.6 : Math.PI / 2 - 0.6; g.add(e); this.foamAt(g, e.position.x, e.position.z, 3.4); }
    }
  }
  // the islands (Phangan, Pattaya): low sandy islets with palms, and karst headlands further out
  dressIsles(s) {
    const g = s.group, P = this.seaProps || {}, rocks = [P.k1, P.k2].filter(Boolean);
    this.laneFloats(g);
    if (!this.sandMat) { this.sandMat = new THREE.MeshStandardMaterial({ color: 0xf1dcae, roughness: 0.95 }); this.sandGeo = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); }
    for (const side of [-1, 1]) {
      if (rv() < 0.55) {
        const r = 4 + rv() * 5, x = side * (11 + r + rv() * 10), z = -rv() * SEG_L;
        const isl = new THREE.Mesh(this.sandGeo, this.sandMat); isl.scale.set(r, 0.7 + rv() * 0.5, r * (0.7 + rv() * 0.4)); isl.position.set(x, -0.15, z); g.add(isl);
        this.foamAt(g, x, z, r * 2.5);
        const n = 1 + Math.floor(rv() * 3);
        for (let i = 0; i < n && P.palm; i++) { const p = pick([].concat(P.palm)).clone(); p.position.set(x + (rv() - 0.5) * r, 0.45, z + (rv() - 0.5) * r * 0.6); p.rotation.y = rv() * 6.28; g.add(p); }
      }
      if (rocks.length && rv() < 0.35) { const m = pick(rocks).clone(), H = 14 + rv() * 16; m.scale.setScalar(H); m.rotation.y = rv() * 6.28; m.position.set(side * (40 + rv() * 20), -H * 0.05, -rv() * SEG_L); g.add(m); }
      if (P.boat && rv() < 0.2) { const b = P.boat.clone(); b.position.set(side * (6.4 + rv() * 0.8), -0.12, -4 - rv() * 16); b.rotation.y = rv() < 0.5 ? 0.15 : Math.PI - 0.15; g.add(b); }
    }
  }
  // the shore routes: a long white beach beside the water (Samui), the full-moon beach at sunset (Phangan), the city marina (Pattaya)
  shoreSetup() {
    const on = this.sea && /^(beach|party|marina)$/.test(this.seaStyle);
    if (on && !this.sandBanks) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
      const gr = x.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, '#d9c49a'); gr.addColorStop(0.05, '#e9d8b0'); gr.addColorStop(0.14, '#f7ecd2'); gr.addColorStop(1, '#fbf3e0');
      x.fillStyle = gr; x.fillRect(0, 0, 128, 256);
      for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '190,160,110' : '255,255,255'},${0.12 + Math.random() * 0.2})`; x.fillRect(Math.random() * 128, Math.random() * 256, 1.5, 1.5); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 20);
      this.sandBanks = [-1, 1].map((sd) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(70, 260), new THREE.MeshStandardMaterial({ map: t, roughness: 1 })); m.rotation.x = -Math.PI / 2; if (sd < 0) m.rotation.z = Math.PI; m.receiveShadow = true; this.scene.add(m); return m; });
      // a lacy line of surf where the sand meets the sea
      const f = document.createElement('canvas'); f.width = 64; f.height = 256; const y = f.getContext('2d');
      for (let i = 0; i < 256; i += 2) { const a = 0.35 + 0.45 * Math.abs(Math.sin(i * 0.11) * Math.cos(i * 0.037)); const g2 = y.createLinearGradient(0, 0, 64, 0); g2.addColorStop(0, 'rgba(255,255,255,0)'); g2.addColorStop(0.55, `rgba(255,255,255,${a})`); g2.addColorStop(0.75, `rgba(255,255,255,${a * 0.6})`); g2.addColorStop(1, 'rgba(255,255,255,0)'); y.fillStyle = g2; y.fillRect(0, i, 64, 2); }
      const ft = new THREE.CanvasTexture(f); ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(1, 18);
      this.surf = [-1, 1].map((sd) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 260), new THREE.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; if (sd < 0) m.rotation.z = Math.PI; this.scene.add(m); return m; });
      this.shoreMats = {
        pole: new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9 }), wood: new THREE.MeshStandardMaterial({ color: 0xa57a4e, roughness: 0.85 }),
        umb: [0xff5a5a, 0x2ab4e8, 0xffc93a, 0xff8ac0, 0x3ac08a].map((c2) => new THREE.MeshStandardMaterial({ color: c2, roughness: 0.7, side: THREE.DoubleSide })),
        cloth: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
        flame: new THREE.MeshBasicMaterial({ color: 0xffa040 }),
        bulbs: [0xff5ad0, 0x40e0ff, 0xffe14d, 0x8aff6a].map((c2) => new THREE.MeshBasicMaterial({ color: c2 })),
        wire: new THREE.MeshBasicMaterial({ color: 0x2a2030 }),
        hull: new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.4 }),
      };
      this.shoreGeo = { pole: new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), cone: new THREE.ConeGeometry(1.25, 0.55, 10, 1, true), seat: new THREE.BoxGeometry(0.7, 0.12, 1.9), torch: new THREE.CylinderGeometry(0.045, 0.06, 1.6, 5), flame: new THREE.ConeGeometry(0.13, 0.42, 6), bulb: new THREE.SphereGeometry(0.09, 6, 4), box: new THREE.BoxGeometry(1, 1, 1) };
      // tall hotel towers with a grid of windows (Pattaya's beach road)
      const w = document.createElement('canvas'); w.width = 64; w.height = 128; const z = w.getContext('2d');
      z.fillStyle = '#e8e2d6'; z.fillRect(0, 0, 64, 128);
      for (let r = 0; r < 16; r++) for (let k = 0; k < 8; k++) { z.fillStyle = Math.random() < 0.18 ? '#ffe3a0' : Math.random() < 0.5 ? '#5d8fb5' : '#4a7aa3'; z.fillRect(k * 8 + 1.5, r * 8 + 2, 5, 4.5); }
      const wt = new THREE.CanvasTexture(w); wt.colorSpace = THREE.SRGBColorSpace; wt.wrapS = wt.wrapT = THREE.RepeatWrapping; this.towerTex = wt;
    }
    if (!this.sandBanks) return;
    // inner edge of the sand on each side: wide open water by the lanes, the marina side has docks instead of sand
    const edge = { beach: [13, 13], party: [12, 12], marina: [16, 0] }[this.seaStyle] || [13, 13];
    this.shoreEdge = edge;
    this.sandBanks.forEach((m, i) => { const sd = i ? 1 : -1, e = edge[i]; m.visible = on && e > 0; m.position.set(sd * (e + 35), 0.06, 30 - 130); });
    this.surf.forEach((m, i) => { const sd = i ? 1 : -1, e = edge[i]; m.visible = on && e > 0; m.position.set(sd * (e - 0.6), 0.1, 30 - 130); });
  }
  umbrella(g, x, z, mi) {
    const S = this.shoreGeo, M = this.shoreMats, p = new THREE.Mesh(S.pole, M.pole); p.position.set(x, 1.15, z); g.add(p);
    const c = new THREE.Mesh(S.cone, M.umb[mi % M.umb.length]); c.position.set(x, 2.3, z); g.add(c);
    for (const dx of [-0.9, 0.9]) { const l = new THREE.Mesh(S.seat, M.cloth); l.position.set(x + dx, 0.2, z + 0.6); l.rotation.x = -0.08; g.add(l); }
  }
  dressShore(s) {
    const g = s.group, P = this.seaProps || {}, M = this.shoreMats, S = this.shoreGeo, st = this.seaStyle, E = this.shoreEdge || [13, 13];
    if (!M) return;
    this.laneFloats(g);
    for (const side of [-1, 1]) {
      const e = E[side < 0 ? 0 : 1];
      if (e > 0) {
        // palms along the beach
        const n = st === 'party' ? 2 : 3;
        for (let k = 0; k < n && P.palm; k++) { const p = pick([].concat(P.palm)).clone(); p.position.set(side * (e + 2.5 + rv() * 9), 0.06, -k * (SEG_L / n) - rv() * 5); p.rotation.y = rv() * 6.28; p.scale.multiplyScalar(1.1 + rv() * 0.5); g.add(p); }
        if (st === 'beach') { for (let k = 0; k < 2; k++) if (rv() < 0.8) this.umbrella(g, side * (e + 2 + rv() * 3), -4 - k * 11 - rv() * 4, Math.floor(rv() * 9)); }
        if (st === 'party') {
          // fire torches at the water's edge and strings of coloured bulbs between poles
          // merged into two meshes per side (lit and unlit parts): dozens of separate bulbs were dozens of draw calls
          const lit = new Builder(), wood = new Builder(), BC = [0xff5ad0, 0x40e0ff, 0xffe14d, 0x8aff6a];
          for (let k = 0; k < 3; k++) { const z = -k * 8 - 2; wood.add(S.torch.clone(), 0x8a6a48, { pos: [side * (e + 0.6), 0.8, z] }); lit.add(S.flame.clone(), 0xffa040, { pos: [side * (e + 0.6), 1.75, z] }); }
          const px = side * (e + 4);
          for (let k = 0; k < 2; k++) {
            const z0 = -k * 12, z1 = z0 - 12;
            wood.add(S.box.clone(), 0x8a6a48, { pos: [px, 1.8, z0], scale: [0.12, 3.6, 0.12] });
            for (let b = 1; b < 12; b++) { const u = b / 12, sag = Math.sin(u * Math.PI) * 0.7; lit.add(S.bulb.clone(), BC[(b + k) % 4], { pos: [px, 3.5 - sag, z0 + (z1 - z0) * u] }); }
          }
          if (!this.litMat) this.litMat = new THREE.MeshBasicMaterial({ vertexColors: true });
          g.add(lit.build(this.litMat)); g.add(wood.build(MAT.vc, { cast: false }));
          if (rv() < 0.5) this.umbrella(g, side * (e + 7 + rv() * 3), -6 - rv() * 12, 1 + Math.floor(rv() * 3));
        }
        if (st === 'marina') {
          // the beach road's hotel towers behind the sand
          for (let k = 0; k < 2; k++) if (rv() < 0.6) {
            const w = 7 + rv() * 7, h = 18 + rv() * 34, d = 7 + rv() * 5;
            const rx = Math.max(1, Math.round(w / 6)), ry = Math.max(2, Math.round(h / 9)), key = rx + 'x' + ry; this.towerMats = this.towerMats || {};
            const mat = this.towerMats[key] || (this.towerMats[key] = (() => { const t2 = this.towerTex.clone(); t2.repeat.set(rx, ry); t2.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t2, roughness: 0.6 }); })());
            const t = new THREE.Mesh(S.box, mat); t.scale.set(w, h, d); t.position.set(side * (e + 34 + rv() * 26), h / 2 - 0.5, -k * 12 - rv() * 6); g.add(t);
          }
        }
      } else {
        // the marina: a long wooden pier with finger docks and white yachts moored outside the lanes
        const pier = new THREE.Mesh(S.box, M.wood); pier.scale.set(1.6, 0.25, SEG_L); pier.position.set(side * 10.5, 0.32, -SEG_L / 2); g.add(pier);
        for (let k = 0; k < 3; k++) {
          const z = -4 - k * 8;
          const fd = new THREE.Mesh(S.box, M.wood); fd.scale.set(6, 0.2, 0.9); fd.position.set(side * 14.3, 0.3, z); g.add(fd);
          if (P.yacht && rv() < 0.85) { const y = P.yacht.clone(); y.position.set(side * 14.6, -0.05, z - 2.6); y.rotation.y = Math.PI / 2 * side + (rv() - 0.5) * 0.08; g.add(y); }
        }
        for (let k = 0; k < 4; k++) { const pl = new THREE.Mesh(S.box, M.pole); pl.scale.set(0.22, 1.4, 0.22); pl.position.set(side * 9.75, 0.2, -k * 6 - 1); g.add(pl); }
      }
      // over-water villas on stilts out in the shallows (Samui)
      if (st === 'beach' && P.villa && rv() < 0.45) { const v = P.villa.clone(), x = side * (e - 3.2); v.position.set(x, -0.25, -6 - rv() * 12); v.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(v); const wk = new THREE.Mesh(S.box, M.wood); wk.scale.set(4, 0.15, 0.9); wk.position.set(side * (e - 0.4), 0.55, v.position.z); g.add(wk); }
      if (st !== 'marina' && P.boat && rv() < 0.15) { const b = P.boat.clone(); b.position.set(side * (6.6 + rv() * 0.8), -0.12, -4 - rv() * 16); b.rotation.y = rv() < 0.5 ? 0.15 : Math.PI - 0.15; g.add(b); }
    }
  }
  dressSea(s) {
    const g = s.group, P = this.seaProps || {};
    const rocks = [P.k1, P.k2].filter(Boolean);
    // lane lines: small flat floats lying low on the water, every 3 m
    for (const lx of [-ROAD_HALF / 3, ROAD_HALF / 3]) for (let k = 0; k < 8; k++) {
      const b = new THREE.Mesh(this.buoyGeo, this.buoyMats[k % 2 === 0 ? 0 : 1]); b.position.set(lx, 0.12, -k * 3 - 1.5); g.add(b);
    }
    for (const side of [-1, 1]) {
      // a big limestone island out to the side, sitting in the water with foam at its base
      if (rocks.length && rv() < 0.6) {
        const m = pick(rocks).clone(), H = 22 + rv() * 26, z = -rv() * SEG_L; // giant cliffs: Phang Nga's karsts tower over the boat
        m.scale.setScalar(H); m.rotation.y = rv() * 6.28; m.position.set(0, -H * 0.05, z); m.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(m), half = Math.max(box.max.x - box.min.x, 1) / 2, cx = (box.max.x + box.min.x) / 2;
        // the island's inner edge always stays at least 14 m from the middle of the bay: you never sail into a rock
        const x = side * (14 + half + rv() * 14) - cx; m.position.x = x; g.add(m);
        const w = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
        const f = new THREE.Mesh(this.foamGeo, this.foamMat); f.scale.set(w * 1.2, 1, w * 1.2); f.position.set(x + cx, 0.12, (box.max.z + box.min.z) / 2); g.add(f);
      }
      // now and then a moored longtail boat by the lane rope
      if (P.boat && rv() < 0.22) { const b = P.boat.clone(); b.position.set(side * (6.4 + rv() * 0.8), -0.12, -4 - rv() * 16); b.rotation.y = rv() < 0.5 ? 0.15 : Math.PI - 0.15; g.add(b); }
    }
  }
  buildHorizon() {
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(700, 190), new THREE.MeshBasicMaterial({ map: T.skylineTexture(), transparent: true, fog: false, depthWrite: false }));
    sky.position.set(0, 70, -260); this.scene.add(sky);
    this.skyline = sky;
    const lm = makeLandmark(); lm.position.set(0, 0, -235); lm.scale.setScalar(1.25); this.scene.add(lm);
    this.landmark = lm;
    if (this.opts.backdrop) {
      // painted dusk panorama replaces the procedural skyline + landmark
      sky.material = new THREE.MeshBasicMaterial({ map: this.opts.backdrop, fog: false, depthWrite: false });
      sky.geometry = new THREE.PlaneGeometry(560, 560 * 752 / 1344);
      sky.position.set(0, 560 * 752 / 1344 / 2 - 38, -265);
      lm.visible = false;
      for (const c of this.clouds || []) c.visible = false;
    }
    this.clouds = [];
    const ct = T.cloudTexture();
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshBasicMaterial({ map: ct, transparent: true, fog: false, depthWrite: false, opacity: 0.9 }));
      c.position.set(-180 + i * 60 + rv() * 30, 95 + rv() * 45, -250); this.scene.add(c); this.clouds.push(c);
      if (this.opts.backdrop) c.visible = false;
    }
  }

  // life over the painted horizon: soft clouds drifting slowly across the sky, a flock of birds now and then,
  // sun glints twinkling on the far water, and on the full-moon beach small fireworks in the distance
  buildSkyLife() {
    if (this.skyLife || !this.opts.backdrop) return;
    const L = this.skyLife = { clouds: [], birds: [], glints: [], fw: [], birdT: 4, fwT: 2 };
    const ct = T.cloudTexture();
    for (let i = 0; i < 0; i++) { // (sky clouds sit above the visible frame; left out)
      const c = new THREE.Mesh(new THREE.PlaneGeometry(70, 26), new THREE.MeshBasicMaterial({ map: ct, transparent: true, fog: false, depthWrite: false, opacity: 0.38 }));
      c.position.set(-260 + i * 120 + rv() * 40, 126 + rv() * 14, -255); c.userData.v = 1.2 + rv() * 1.4; c.renderOrder = -1; this.scene.add(c); L.clouds.push(c);
    }
    const bg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1, 0.35, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0.35, 0)]);
    const bm = new THREE.LineBasicMaterial({ color: 0x1e1e28, fog: false, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 6; i++) { const b = new THREE.Line(bg, bm); b.scale.setScalar(2.4); b.visible = false; this.scene.add(b); L.birds.push(b); }
    const gc = document.createElement('canvas'); gc.width = gc.height = 32; const gx = gc.getContext('2d'); const gr = gx.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,250,220,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); gx.fillStyle = gr; gx.fillRect(0, 0, 32, 32);
    const gt = new THREE.CanvasTexture(gc); this.glintTex = gt;
    for (let i = 0; i < 10; i++) { const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, fog: false, depthWrite: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending })); g.scale.setScalar(3 + rv() * 3); g.userData.ph = rv() * 6.28; g.userData.sp = 0.6 + rv() * 1.2; this.scene.add(g); L.glints.push(g); }
    for (let i = 0; i < 18; i++) { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, fog: false, depthWrite: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending })); f.scale.setScalar(2.4); f.visible = false; this.scene.add(f); L.fw.push(f); }
    this.placeGlints();
  }
  placeGlints() {
    const L = this.skyLife; if (!L) return;
    // the painted horizon sits about 47% down the backdrop; glints scatter on the water band just below it
    const top = this.skyline.position.y + this.skyline.geometry.parameters.height / 2, hy = top - this.skyline.geometry.parameters.height * 0.5;
    for (const g of L.glints) { g.position.set(-200 + rv() * 400, hy - 6 - rv() * 22, -262); }
    L.hy = hy;
  }
  updateSkyLife(dt) {
    const L = this.skyLife; if (!L) return;
    const on = !!this.opts.backdrop;
    for (const c of L.clouds) { c.visible = on; c.position.x += c.userData.v * dt; if (c.position.x > 300) { c.position.x = -300; c.position.y = 126 + rv() * 14; } }
    // birds
    L.birdT -= dt;
    if (L.birdT < 0 && !L.flock) { const dir = rv() < 0.5 ? 1 : -1, y = (L.hy || 120) - 4 + rv() * 12; L.flock = { dir, t: 0 }; L.birds.forEach((b, i) => { b.visible = on; b.position.set(-dir * (190 + i * 7), y + (i % 2 ? 4 : -3) * Math.ceil(i / 2), -240); b.userData.ph = rv() * 6; }); }
    if (L.flock) { L.flock.t += dt; let gone = true; for (const b of L.birds) { b.position.x += L.flock.dir * 30 * dt; b.userData.ph += dt * 10; b.scale.y = 2.4 * (0.4 + 0.6 * Math.abs(Math.sin(b.userData.ph))); if (Math.abs(b.position.x) < 220) gone = false; } if (gone) { L.flock = null; L.birdT = 8 + rv() * 10; for (const b of L.birds) b.visible = false; } }
    // glints on the far water (sea routes only)
    const water = on && this.sea && this.seaStyle !== 'canal' && this.seaStyle !== 'jungle';
    for (const g of L.glints) { g.visible = water; if (water) { g.userData.ph += dt * g.userData.sp; const k = Math.max(0, Math.sin(g.userData.ph)); g.material.opacity = k * k * 0.85; if (g.userData.ph > 6.28) { g.userData.ph = 0; g.position.x = -200 + rv() * 400; } } }
    // small fireworks far away over the full-moon beach
    const party = on && this.sea && this.seaStyle === 'party';
    L.fwT -= dt;
    if (party && L.fwT < 0) {
      L.fwT = 1.6 + rv() * 2.5; const cx = -160 + rv() * 320, cy = (L.hy || 120) + 18 + rv() * 14, col = [0xff5ad0, 0x40e0ff, 0xffe14d, 0x8aff6a][Math.floor(rv() * 4)];
      L.fw.forEach((f, i) => { const a = (i / L.fw.length) * 6.28; f.visible = true; f.material.color.setHex(col); f.position.set(cx, cy, -250); f.userData.v = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(9 + rv() * 3); f.userData.life = 1.3; });
    }
    for (const f of L.fw) { if (!f.visible) continue; if (!party) { f.visible = false; continue; } f.userData.life -= dt; f.position.addScaledVector(f.userData.v, dt); f.userData.v.y -= 6 * dt; f.material.opacity = Math.max(0, f.userData.life / 1.3); if (f.userData.life <= 0) f.visible = false; }
  }
  // weather: another painting for the horizon, and a glossy wet road in the rain
  setBackdrop(tex) { if (tex && this.opts.backdrop) { this.skyline.material.map = tex; this.skyline.material.needsUpdate = true; this.placeGlints(); } }
  setWet(on) { if (this.roadMat) { this.roadMat.roughness = on ? 0.38 : 0.92; this.roadMat.metalness = on ? 0.18 : 0; this.roadMat.color.setHex(on ? 0x9c9894 : 0xc9c4c0); } }
  setTint(col, night) {
    if (this.opts.backdrop) { this.skyline.material.color.setScalar(1); }
    else this.skyline.material.color.copy(col);
    for (const c of this.clouds) { c.material.color.copy(col); c.material.opacity = 0.9 - night * 0.5; }
    const lmMat = this.landmark.children[0]?.material;
    if (lmMat) { lmMat.color.copy(col).lerp(new THREE.Color(0xffffff), 0.35); lmMat.emissiveIntensity = 0.25 + night * 0.9; }
  }

  nextShop() {
    if (!this.shopBag.length) {
      this.shopBag = this.types.filter((t) => t !== 'seven').sort(() => rv() - 0.5);
    }
    // a 7-Eleven turns up every so often (about every 100 m), like on a real Bangkok street
    if (this.types.includes('seven') && (this.sevenIn = (this.sevenIn ?? 3) - 1) <= 0) { this.sevenIn = 8 + Math.floor(rv() * 4); return 'seven'; }
    return this.shopBag.pop();
  }

  dress(s, idx) {
    const g = s.group;
    while (g.children.length) g.remove(g.children[0]);
    s.steam = []; s.sevens = [];
    if (this.trail === 'forest') { this.dressForest(s); s.flags = []; return; }
    if (this.trail === 'beach') { this.dressBeach(s); s.flags = []; return; }
    if (this.sea) { if (this.seaStyle === 'canal') this.dressCanal(s); else if (this.seaStyle === 'jungle') this.dressJungle(s); else if (this.seaStyle === 'isles') this.dressIsles(s); else if (/^(beach|party|marina)$/.test(this.seaStyle)) this.dressShore(s); else this.dressSea(s); s.flags = []; return; }
    for (const side of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const type = this.nextShop();
        const v = pick(this.lib.shops[type]).clone();
        const z = -6 - k * 12;
        if (side > 0) { v.position.set(SIDEWALK, 0.15, z); }
        else { v.position.set(-SIDEWALK, 0.15, z); v.rotation.y = Math.PI; }
        g.add(v);
        if (type === 'seven') s.sevens.push({ z, rang: false });
        for (const st of v.userData.steam || []) {
          const p = new THREE.Vector3(...st).applyEuler(v.rotation).add(v.position);
          s.steam.push(p);
        }
      }
      const f = pick(this.lib.furn).clone();
      if (side < 0) f.scale.x = -1;
      g.add(f);
      if (this.props) { // AI 3D street greenery: a palm, a flowering tree or a pair of big planters
        const z2 = -SEG_L * 0.5 - rv() * 3, roll = rv();
        const one = (v) => (Array.isArray(v) ? pick(v) : v);
        if (roll < 0.42) { const p = one(this.props.palm).clone(); p.position.set(side * 4.9, 0.15, z2); p.rotation.y = rv() * 6.28; g.add(p); this.propShadow(g, side * 4.9, z2, 1.6); }
        else if (roll < 0.75) { const p = one(this.props.tree).clone(); p.position.set(side * 4.9, 0.15, z2); p.rotation.y = rv() * 6.28; g.add(p); this.propShadow(g, side * 4.9, z2, 2.4); }
        else for (const dz of [-3, 3]) { const p = one(this.props.pot).clone(); p.position.set(side * 5.6, 0.15, z2 + dz); p.rotation.y = rv() * 6.28; g.add(p); this.propShadow(g, side * 5.6, z2 + dz, 1.1); }
      }
      const t = pick(this.lib.towers).clone();
      t.position.set(side * (24 + rv() * 12), 0, -rv() * SEG_L);
      g.add(t);
    }
    if (this.viaduct) {
      const via = (idx % 2 === 0 ? this.viaductA : this.viaductB).clone();
      via.position.set(-3.0, 0, 0);
      g.add(via);
    }
    s.flags = [];
    g.traverse((o) => { if (o.geometry === FLAG_GEO) s.flags.push(o); });
  }

  // slow phone: keep only a few pedestrians (each one is an animated skinned model)
  setLowDetail() {
    this.lowDetail = true;
    this.walkers.forEach((w, i) => { if (i >= 4) w.visible = false; });
    if (this.mixers) this.mixers = this.mixers.slice(0, 4);
  }

  // swap the old procedural greenery, pedestrians and sidewalk elephants for the AI 3D models
  setProps(p, elephantModel) {
    if (p.palm && p.tree && p.pot) {
      this.props = { palm: fitModel(p.palm.scene, 6.8), tree: fitModel(p.tree.scene, 4.6), pot: fitModel(p.pot.scene, 1.25) };
      this.lib.furn = []; for (let v = 0; v < 4; v++) this.lib.furn.push(makeFurniture(v, SEG_L, true));
      for (const s of this.segments) this.dress(s, Math.floor(rv() * 2));
    }
    const kinds = ['walkerA', 'walkerB', 'walkerC'].filter((k) => p[k] && p[k].animations && p[k].animations.length);
    if (kinds.length) {
      for (const w of this.walkers) this.root.remove(w);
      this.walkers = []; this.mixers = [];
      for (let i = 0; i < 10; i++) {
        const src = p[kinds[i % kinds.length]];
        const model = skClone(src.scene);
        const holder = fitModel(model, 1.72 + rv() * 0.12, 0, { clone: false });
        const inst = holder.children[0];
        const mixer = new THREE.AnimationMixer(inst);
        const act = mixer.clipAction(src.animations[0]); act.play(); act.time = rv() * 3; act.timeScale = 0.9 + rv() * 0.25;
        this.mixers.push(mixer);
        const side = i % 2 ? 1 : -1;
        holder.position.set(side * (4.6 + rv() * 1.4), 0.15, -i * 16 + 10);
        holder.userData = { v: (rv() < 0.5 ? -1 : 1) * (1.0 + rv() * 0.4), side, ai: true };
        holder.rotation.y = holder.userData.v > 0 ? Math.PI : 0; // AI models face +z
        this.root.add(holder); this.walkers.push(holder);
      }
    }
    if (elephantModel) {
      for (const e of this.elephants) {
        const m = fitModel(elephantModel.scene, 2.6, (elephantModel.rotY || 0) + (window.__eleRot ?? 0));
        while (e.children.length) e.remove(e.children[0]);
        e.scale.setScalar(1); e.add(m);
      }
    }
  }

  // another city: its storefronts (painted facades) and its roadside 3D props; the street is redressed at once
  setCity(defs, props) {
    const keys = [];
    for (const f of defs) {
      if (!M.facadeMats[f.key]) continue;
      if (!this.lib.shops[f.key]) this.lib.shops[f.key] = [makeFacadeBuilding(f), makeFacadeBuilding(f)];
      keys.push(f.key);
    }
    if (keys.length) { this.types = keys.concat(keys); this.shopBag = []; }
    if (props) this.props = props;
    for (const s of this.segments) this.dress(s, Math.floor(rv() * 2));
  }
  // dz: how far the street moved toward the camera this frame
  update(dt, dz, speed) {
    this.time += dt;
    if (!this.skyLife && this.opts.backdrop) this.buildSkyLife();
    this.updateSkyLife(dt);
    this.roadTex.offset.y += dz / 32;
    this.swTex.offset.y += dz / 3;
    this.curbTex.offset.x -= dz / 4;
    if (this.sea || this.trail === 'beach') { if (this.bankTex) this.bankTex.offset.y += dz / (260 / 30);
      this.seaMat.uniforms.uScroll.value += dz; this.seaMat.uniforms.uTime.value = this.time; }
    if (this.trail) {
      const rw = ROAD_HALF * 2 + 0.6; if (this.trailRoadTex) { this.trailRoadTex.offset.y += dz / rw; if (this.trailRoadMat.normalMap) this.trailRoadMat.normalMap.offset.y = this.trailRoadTex.offset.y; }
      if (this.trailSideTex) this.trailSideTex.offset.y += dz / 6; for (const t of this.trailVergeTex || []) if (t) t.offset.y += dz / 6;
      if (this.surfTex) { this.surfTex.offset.y += dz / (220 / 18); if (this.beachSurf) this.beachSurf.position.x = -(ROAD_HALF + 0.3 + 2.2) - 0.35 + Math.sin(this.time * 0.9) * 0.35; } // the surf runs up the sand and back
    }
    let farthest = Infinity;
    for (const s of this.segments) farthest = Math.min(farthest, s.group.position.z);
    for (const s of this.segments) {
      s.group.position.z += dz;
      if (s.group.position.z > SEG_L * 1.6) {
        s.group.position.z = farthest - SEG_L + (s.group.position.z - SEG_L * 1.6) * 0;
        farthest = s.group.position.z;
        this.dress(s, Math.floor(rv() * 2));
      }
      // 7-Eleven door chime as the tuk-tuk passes the shop
      for (const sv of s.sevens || []) {
        const wz = s.group.position.z + sv.z;
        if (!sv.rang && wz > -1 && wz < 6) { sv.rang = true; if (this.onSeven) this.onSeven(); }
      }
      // food-cart steam
      if (s.steam.length && Math.random() < dt * 6) {
        const p = pick(s.steam, Math.random);
        const z = p.z + s.group.position.z;
        if (z < -6 && z > -90) this.particles.emit(p.x, p.y, z, { n: 1, color: 0xf2efe9, speed: 0.15, up: 1.0, life: 1.3, size: 0.55, grav: 0.3, grow: 0.6, spread: 0.3 }); // softer, and never a white blob right at the camera
      }
    }
    // flag wave (shared geometry: one update moves every flag)
    const pos = FLAG_GEO.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = FLAG_BASE[i * 3];
      pos.setZ(i, Math.sin(x * 4 - this.time * 7) * 0.12 * x);
    }
    pos.needsUpdate = true;
    // walkers
    for (const p of this.walkers) {
      if (this.sea || this.trail === 'forest') break;
      const u = p.userData;
      p.position.z += dz + u.v * dt * -1;
      if (!u.ai) p.position.y = 0.15 + Math.abs(Math.sin(this.time * 6 + u.phase)) * 0.05;
      if (p.position.z > 14) { p.position.z -= 160; p.position.x = this.trail === 'beach' ? 4.9 + Math.random() * 4 : u.side * (4.6 + Math.random() * 1.4); }
      if (p.position.z < -150) p.position.z += 160;
    }
    if (this.mixers) for (const m of this.mixers) m.update(dt);
    for (const e of this.elephants) {
      e.position.z += dz - e.userData.v * dt;
      e.position.y = 0.15 + Math.abs(Math.sin(this.time * 2.2 + e.userData.side)) * 0.04;
      if (e.position.z > 16) { e.position.z -= 175 + Math.random() * 60; }
    }
    // BTS train
    this.trainTimer -= dt;
    if (this.trainTimer <= 0 && this.trainV === 0) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      this.trainV = dir * 22;
      this.train.position.z = dir > 0 ? -170 : 30;
      this.train.rotation.y = 0;
    }
    if (this.trainV !== 0) {
      this.train.position.z += this.trainV * dt + dz * 0.3;
      if (this.train.position.z > 60 || this.train.position.z < -230) { this.trainV = 0; this.trainTimer = 8 + Math.random() * 8; this.train.position.z = -400; }
    }
  }
}
