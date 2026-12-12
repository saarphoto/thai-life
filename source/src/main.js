// Boot: renderer, lights, fonts, world, game loop, overlays, pause/resume, adaptive resolution.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const gltfLoader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
import { FONTS, setAniso, GROUND } from './textures.js';
import { OBSTACLE_BUILDERS, POWER_TYPES, makeGate, makeMartSign, makeBridge, makeOfficer, initMaterials, KHAOSAN_TYPES, FACADES, CITY_FACADES, GATE_TEXT, fitModel, setFacadeTexture, makeBillboardTexture, setPotholeTexture, setSignArt, makeRaft } from './models.js';
import { World } from './world.js';
import { Game, LEVEL } from './game.js';
import { Meta } from './meta.js';
import { track } from './analytics.js';
import { Particles } from './particles.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { iconize } from './icons.js';
import { Input } from './input.js';
import { loadSave, writeSave } from './storage.js';
import { seedPlay } from './util.js';
import { Atmosphere } from './atmosphere.js';

const $ = (id) => document.getElementById(id);
const progress = (p, t) => { $('loadBar').style.width = Math.round(p * 100) + '%'; if (t) $('loadTxt').textContent = t; };
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

async function loadFonts() {
  if (!document.fonts || !document.fonts.load) return;
  const wait = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
  try {
    await wait(Promise.all([
      document.fonts.load(`800 40px Rubik`, 'SIAM ฿ 0123'),
      document.fonts.load(`900 40px Rubik`, 'שחק'),
      document.fonts.load(`600 40px Kanit`, 'กขค'),
      document.fonts.load(`700 40px Rubik`, 'שחק'),
    ]), 3000);
  } catch (e) {}
  try { FONTS.thaiOK = document.fonts.check('600 20px Kanit', 'กขค'); } catch (e) { FONTS.thaiOK = false; }
}

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

const T0 = performance.now(), MARK = {}; window.__marks = MARK;
async function boot() {
  iconize(); // the game's own icons everywhere instead of phone emoji
  if (!webglOK()) { progress(0, 'במכשיר או בדפדפן הזה WebGL כבוי, ולכן המשחק לא יכול לעלות. נסה בספארי או בכרום.'); $('loading').classList.add('err'); return; }
  progress(0.05, 'טוען את מפת תאילנד…');
  // start the big model files downloading right away, side by side, instead of one after another later in the boot
  // ?tuk=rodin / ?tuk=tripo tries one of the new tuk-tuk models instead of the current one (for comparing on a phone)
  let tukPick = ''; try { tukPick = new URLSearchParams(location.search).get('tuk') || ''; } catch (e) {}
  const TUK_SRC = /^(rodin|tripo)$/.test(tukPick) ? 'assets/tuk_model_' + tukPick + '.js' : 'assets/tuk_model.js';
  for (const u of [TUK_SRC]) { const l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = u; document.head.appendChild(l); }
  await loadFonts();
  const stage = $('stage');
  const canvas = $('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // if the phone drops the graphics context (memory pressure), start the page again instead of drawing black models
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!window.__resetting) setTimeout(() => location.reload(), 400); }, false);
  const mobile = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && window.innerWidth < 900);
  const ios = /iPhone|iPad/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
  let pr = Math.min(window.devicePixelRatio || 1, ios ? 2 : mobile ? 1.35 : 1.5); // iPhones have strong graphics chips: draw sharp; other phones a touch softer for a lighter load (the adaptive quality still steps down if a phone struggles)
  renderer.setPixelRatio(pr);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  setAniso(renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xf3e6cf, 42, 165);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  const camera = new THREE.PerspectiveCamera(70, 9 / 16, 0.3, 420);

  const hemi = new THREE.HemisphereLight(0xcfeaff, 0xe9c99a, 1.35); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  const sc = sun.shadow.camera; sc.left = -9; sc.right = 9; sc.top = 26; sc.bottom = -10; sc.near = 1; sc.far = 60;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun); scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0xffd9e8, 0.45); fill.position.set(-8, 6, 10); scene.add(fill);

  progress(0.2, 'טוען את מפת תאילנד…'); await frame();
  initMaterials();
  progress(0.3, 'טוען את מפת תאילנד…');
  // painted art: storefront facades + dusk backdrop (shipped beside the page as assets/*.webp)
  const loader = new THREE.TextureLoader();
  const loadTex = (url) => new Promise((res) => loader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); res(t); }, undefined, () => res(null)));
  const facadeKeys = [];
  let done = 0;
  const texs = await Promise.all([...FACADES.map((f) => loadTex('assets/fa_' + f.key + '.webp').then((t) => { progress(0.3 + 0.4 * (++done / 8)); return t; })), loadTex('assets/backdrop.webp')]);
  // AI-painted ground: asphalt, sidewalk tiles, pothole
  const [asph, tiles, hole] = await Promise.all(['asphalt.webp', 'tiles.webp', 'pothole.png'].map((f) => loadTex('assets/' + f)));
  if (asph) GROUND.asphalt = asph.image; if (tiles) GROUND.tiles = tiles.image;
  if (hole) setPotholeTexture(hole);
  // partner sign artwork slot: drop a licensed 2:1 image at assets/sign_logo.png to replace the mini-mart sign
  const signArt = await loadTex('assets/sign_logo.png'); if (signArt && signArt.image) setSignArt(signArt.image);
  FACADES.forEach((f, i) => { if (texs[i]) { setFacadeTexture(f.key, texs[i]); facadeKeys.push(f.key); } });
  const backdrop = texs[FACADES.length];
  // AI-generated 3D tuk-tuk (GLB); the procedural one stays as a fallback
  // the model ships as base64 inside assets/tuk_model.js (a served type), decoded here
  const tukGLB = await new Promise((res) => {
    const sc = document.createElement('script'); sc.src = TUK_SRC;
    sc.onload = () => {
      try {
        const bin = atob(window.__TUK_GLB); const buf = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        window.__TUK_GLB = null;
        gltfLoader().parse(buf.buffer, '', (g) => res(g.scene), () => res(null));
      } catch (e) { res(null); }
    };
    sc.onerror = () => res(null);
    document.head.appendChild(sc);
  });
  progress(0.72, 'מכין את הטוק טוק…'); await frame();
  const particles = new Particles(scene);
  // painted facades when they loaded, procedural shops as a fallback
  const types = facadeKeys.length >= 4 ? facadeKeys.concat(facadeKeys) : KHAOSAN_TYPES;
  const world = new World(scene, particles, { types, viaduct: false, backdrop });
  progress(0.8, 'מכין את הטוק טוק…'); await frame();

  const save = loadSave();
  const sound = new Sound(); sound.muted = save.muted;
  const ui = new UI(camera); ui.sound = sound;
  ui.onNextRider = (el, rb) => meta.fillNextRider(el, rb); // end card: the next passenger, with a way to change them right there
  const game = new Game({ scene, camera, world, particles, sound, ui, save });
  fetch('assets/shake_chime.mp3').then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => { if (b) sound.setChimeData(b); }).catch(() => {});
  game.baseFov = 70;
  if (tukGLB) game.useTukModel(tukGLB.clone(true));
  // SIAM TOURS logo as the tuk-tuk's licence plate
  // the logo on the vehicles is off for now (it only showed on some of them); the plate code stays for later
  // const logo = await loadTex('assets/siam_logo.png');
  // if (logo && logo.image) game.addPlate(logo.image);
  // generated obstacle models (base64 GLBs bundled in assets/objects.js)
  progress(0.9, 'כמעט מוכן…');
  // the traffic and street models (about 4 MB) are not needed for the maps: they download in the background while the
  // player looks at the menu, and a ride waits for them only if it is started before they are in
  MARK.boot = Math.round(performance.now());
  const objModels = {};
  const objLoad = new Promise((res) => {
    const sc = document.createElement('script'); sc.src = 'assets/objects.js';
    sc.onload = async () => {
      const out = {};
      const entries = Object.entries(window.__OBJ || {});
      await Promise.all(entries.map(([type, rec]) => new Promise((r2) => {
        try {
          const bin = atob(rec.b64); const buf = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
          gltfLoader().parse(buf.buffer, '', (g) => { out[type] = { scene: g.scene, rotY: rec.rotY || 0 }; r2(); }, () => r2());
        } catch (e) { r2(); }
      })));
      window.__OBJ = null;
      res(out);
    };
    sc.onerror = () => res({});
    document.head.appendChild(sc);
  });
  game.setObstacleModels(objModels);
  // second wave of AI 3D models: street greenery, walking pedestrians, officer, cones, vendor, ramp
  const propsLoad = new Promise((res) => {
    const sc = document.createElement('script'); sc.src = 'assets/props.js';
    sc.onload = async () => {
      const out = {};
      await Promise.all(Object.entries(window.__PROPS || {}).map(([k, b64]) => new Promise((r2) => {
        try {
          const bin = atob(b64); const buf = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
          gltfLoader().parse(buf.buffer, '', (g) => { out[k] = { scene: g.scene, animations: g.animations }; r2(); }, () => r2());
        } catch (e) { r2(); }
      })));
      window.__PROPS = null; res(out);
    };
    sc.onerror = () => res({});
    document.head.appendChild(sc);
  });
  const late = {};
  const assetsReady = Promise.all([objLoad, propsLoad]).then(([om, props]) => {
    Object.assign(objModels, om);
    if (tukGLB) objModels.tuktuk = { scene: tukGLB, rotY: Math.PI * 1.5, tint: 0xff8f80 };
    for (const k of Object.keys(game.pools)) if (!k.startsWith('item_')) game.pools[k] = []; // anything built before the models arrived is rebuilt with them
    world.setProps(props, objModels.elephant);
    game.setProps(props);
    late.bkkProps = world.props;
    MARK.models = Math.round(performance.now());
  });
  const atmo = new Atmosphere({ scene, renderer, hemi, sun, world });
  // the street's wet-look sheen takes the colour of the low sky (golden at dusk, purple-neon at night)
  atmo.onApply = (c) => { if (world.skyRefl) world.skyRefl.value.copy(c.sun).lerp(c.bot, 0.5).multiplyScalar(0.6 + c.night * 0.3); };
  atmo.snap(LEVEL.tod);
  game.atmo = atmo;
  Object.assign(window, { renderer, scene, __game: game, __seed: seedPlay, __atmo: atmo });
  window.__render = () => { grade.uniforms.vig.value = 0.3 + atmo.cur.night * 0.12; bloom.strength = 0.3 + atmo.cur.night * 0.45; bloom.threshold = 2.8 - atmo.cur.night * 1.5; if (useBloom) composer.render(0.016); else renderer.render(scene, camera); };
  
  // soft bloom for coins, neon signs, lanterns and sunsets (dropped automatically on slow devices)
  // render into a multisampled target: without this, post-processing drops the anti-aliasing and every pole and wire looks jagged
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.45, 2.8);
  composer.addPass(bloom);
  // colour grade: a little more colour and depth, warm highlights / cool shadows, a soft vignette (like a travel poster)
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, sat: { value: 1.14 }, vig: { value: 0.32 }, warm: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float sat; uniform float vig; uniform float warm; varying vec2 vUv;
      void main(){ vec4 t = texture2D(tDiffuse, vUv); vec3 c = t.rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, sat);
        float lt = clamp(l, 0.0, 1.0);
        c *= mix(vec3(0.96, 0.98, 1.05), vec3(1.04, 1.0, 0.95), smoothstep(0.08, 0.7, lt) * warm + (1.0 - warm) * 0.5);
        vec2 d = vUv - 0.5; d.x *= 0.8; c *= 1.0 - vig * smoothstep(0.25, 0.75, length(d) * 1.35);
        gl_FragColor = vec4(c, t.a); }`,
  });
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  let useBloom = true, lowShadow = false, frameN = 0;
  // quality level 0 (full) to 6 (lightest): glow -> lighter shadows -> fewer details -> lower resolution x2 -> no post-processing
  const basePr = pr;
  let qLevel = 0, qPending = 0;
  try { qPending = Math.min(6, Math.max(0, parseInt(localStorage.getItem('tl_q') || '0', 10) || 0)); } catch (e) {}
  // mid-range Android phones (Xiaomi / Redmi and the like, with Mali-G5x or Adreno 6xx graphics) start a few steps lighter,
  // so the very first ride is already smooth instead of the game finding it out ride by ride
  const android = /Android/i.test(navigator.userAgent);
  let gpu = ''; try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch (e) {}
  const weakGpu = /Mali-(T|G[1-6]\d\b)|Adreno \(TM\) ([1-5]\d\d|6[0-4]\d)(?!\d)|PowerVR|Adreno.*\b(5\d\d|6[0-4]\d)(?!\d)/i.test(gpu);
  if (android) qPending = Math.max(qPending, weakGpu ? 3 : 1);
  window.__gpu = gpu;
  const applyQuality = () => {
    if (qPending <= qLevel) return;
    const L = qLevel = qPending;
    try { localStorage.setItem('tl_q', String(L)); } catch (e) {}
    if (L >= 1) bloom.enabled = false;
    if (L >= 2 && !lowShadow) { lowShadow = true; sun.shadow.mapSize.set(512, 512); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } renderer.shadowMap.autoUpdate = false; }
    if (L >= 3 && !world.lowDetail) world.setLowDetail();
    if (L >= 3) for (const rt of [composer.renderTarget1, composer.renderTarget2]) if (rt && rt.samples) { rt.samples = 0; rt.dispose(); } // no multisampling in the post-processing buffers
    const want = Math.max(0.8, basePr - 0.2 * Math.max(0, L - 3));
    if (Math.abs(want - pr) > 0.01) { pr = want; renderer.setPixelRatio(pr); resize(); }
    if (L >= 6) useBloom = false;
  };
  window.__quality = () => ({ qLevel, qPending, pr });
  function resize() {
    const vw = window.innerWidth, vh = window.innerHeight;
    let w = vw, h = vh;
    if (vw / vh > 0.62) { w = Math.round(vh * 9 / 16); }
    stage.style.width = w + 'px'; stage.style.height = h + 'px';
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
    bloom.resolution.set(Math.round(w * 0.5), Math.round(h * 0.5));
    camera.aspect = w / h;
    const hf = THREE.MathUtils.degToRad(47);
    game.baseFov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / camera.aspect)), 58, 84);
    camera.fov = game.baseFov;
    camera.updateProjectionMatrix();
    particles.setScale(h * renderer.getPixelRatio());
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  resize();

  // ---------- screens & controls ----------
  const setMuteLabels = () => {
    for (const b of document.querySelectorAll('[data-mute]')) { b.textContent = save.muted ? 'סאונד: כבוי' : 'סאונד: פועל'; b.setAttribute('aria-pressed', String(!save.muted)); }
  };
  setMuteLabels();
  const toggleMute = () => { save.muted = !save.muted; sound.setMuted(save.muted); writeSave(save); setMuteLabels(); };
  for (const b of document.querySelectorAll('[data-mute]')) b.addEventListener('click', toggleMute);

  let resumeT = 0;
  const meta = new Meta({ save, sound, onRide: () => play() });
  track.session();
  window.__meta = meta;
  game.onEvent = (id, on) => { if (id === 'party' || id === 'fireworks') atmo.set(on ? 'party' : meta.weather().tod); }; // full moon party / fireworks: the street turns neon // full moon party: the street turns neon pink and cyan
  game.onRunEnd = (g) => { try { track.ride(g, meta.onWater() ? 'sea' : 'street', meta.city().id); } catch (e) {} const ex = meta.runEnd(g); g.metaInfo = meta.overSummary(g); g.nearGoal = () => meta.nearGoal(); return ex; };
  // this ride's weather: sky lighting, the matching painted horizon, rain, wet road and rain sound
  const skyTex = { 'assets/backdrop.webp': backdrop };
  const applyWeather = () => {
    const wx = meta.weather();
    atmo.snap(wx.tod);
    game.rain = !!wx.rain; world.setWet(game.rain); sound.setRain(game.rain);
    if (skyTex[wx.img]) world.setBackdrop(skyTex[wx.img]);
    else loadTex(wx.img).then((t) => { if (t) { skyTex[wx.img] = t; if (meta.weather().img === wx.img) world.setBackdrop(t); } });
  };
  // ---------- cities: each one has its own street (storefronts, roadside props, obstacles, vehicle) ----------
  // Bangkok ships with the page; another city's art loads only when that city is played, to spare the phone's memory
  // a proper spare wheel: tyre, cream rim and hub, facing backwards
  const makeSpare = (o) => {
    const g = new THREE.Group(), r = o.r;
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, r * 0.3, 12, 28), new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.85 }));
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, r * 0.32, 20), new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.45, metalness: 0.2 })); rim.rotation.x = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.16, r * 0.4, 12), new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.4, metalness: 0.6 })); hub.rotation.x = Math.PI / 2;
    for (let i = 0; i < 5; i++) { const n = new THREE.Mesh(new THREE.SphereGeometry(r * 0.05, 6, 4), hub.material); const a = i / 5 * Math.PI * 2; n.position.set(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3, r * 0.17); g.add(n); }
    for (let i = 0; i < 16; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(r * 0.14, r * 0.07, r * 0.6), tyre.material); const a = i / 16 * Math.PI * 2; t.position.set(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98, 0); t.rotation.z = a; g.add(t); } // chunky off-road tread
    g.add(tyre, rim, hub);
    g.rotation.y = -Math.PI / 2; g.position.set(o.x, o.y, o.z);
    g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    return g;
  };
  const CITY_ART = {
    bkk: { gate: { en: 'KHAO SAN ROAD', th: 'ถนนข้าวสาร' } },
    // Chiang Mai: a jeep on a red-earth trail through the jungle
    cnx: {
      trail: 'forest', street: 'שביל הג׳ונגל', noPlate: true,
      len: { jeep: 3.05 }, vlen: 3.05,
      gate: { en: 'JUNGLE TRAIL', th: 'เส้นทางป่า' }, file: ['assets/city_cnx.js', 'assets/city_usm.js', 'assets/city_cnxforest.js'], facades: [],
      vehicle: 'jeep',
      obstacles: { taxi: 'jeep', tuktuk: 'jeep', scooter: 'buffalo', cart: 'boulder', vendor: 'buffalo', workzone: 'boulder', chair: 'bamboo', coconuts: 'log', luggage: 'log', lowbarrier: 'log', durian: 'bamboo', mangoes: 'log', cones: 'bamboo' },
      rot: { jeep: Math.PI * 0.5, buffalo: 0, bamboo: 0, log: 0, boulder: 0 },
      props: { palm: [['raintree', 7.5], ['bambooclump', 7]], tree: [['bambooclump', 6.5], ['raintree', 6.2]], pot: [['spirithouse', 2.2]] },
      trailTex: { ground: 'trail_dirt', side: 'trail_grass', walls: ['jwall1', 'jwall2'] },
      trailProps: { boulder: ['boulder', 1], log: ['log', 0.9] },
    },
    pty: {
      noPlate: true,
      len: { buggy: 3.0 }, vlen: 3.0,
      gate: { en: 'WALKING STREET', th: 'วอล์กกิ้งสตรีท' }, file: 'assets/city_pty.js', facades: CITY_FACADES.pty,
      vehicle: 'buggy',
      obstacles: { taxi: 'buggy', tuktuk: 'buggy', cart: 'wokcart', vendor: 'wokcart', chair: 'floats', luggage: 'floats', coconuts: 'floats' },
      rot: { buggy: Math.PI * 0.5, wokcart: 0, floats: 0 },
      props: { palm: [['@palm']], tree: [['@palm'], ['@tree']], pot: [['@palm']] },
    },
    kpg: {
      noPlate: true,
      len: { moto: 2.8 }, vlen: 2.8, // a scooter is shorter than a tuk-tuk: player and traffic at the same size
      gate: { en: 'HAAD RIN', th: 'หาดริ้น' }, file: 'assets/city_kpg.js', facades: CITY_FACADES.kpg,
      vehicle: 'moto',
      obstacles: { taxi: 'moto', tuktuk: 'moto', cart: 'bcart', vendor: 'bcart', chair: 'speakers' },
      rot: { moto: Math.PI * 0.5, bcart: 0, speakers: 0 },
      props: { palm: [['@palm']], tree: [['@palm'], ['@tree']], pot: [['@palm']] },
    },
    // Koh Samui: a quad bike along the sand, the sea on one side and the beach bars on the other
    usm: {
      trail: 'beach', street: 'חוף למאי', noPlate: true,
      len: { atv: 2.3, jeep: 3.0 }, vlen: 2.3,
      gate: { en: 'LAMAI BEACH', th: 'หาดละไม' }, file: ['assets/city_usm.js', 'assets/city_usmbeach.js', 'assets/city_usmsea.js'], facades: CITY_FACADES.usm,
      vehicle: 'atv',
      obstacles: { taxi: 'jeep', scooter: 'monkey', cart: 'ccart', vendor: 'ccart', workzone: 'lounger', chair: 'lounger', coconuts: 'castle', lowbarrier: 'castle', cones: 'castle' }, // the surfboard rack stays by the track: as a jump obstacle it stood 3 m tall
      beachFolk: true, // on the sand most traffic is people walking, plus a few jeeps; no copies of your own quad
      rot: { atv: Math.PI * 1.5, jeep: Math.PI * 0.5, ccart: 0, monkey: 0, lounger: 0, castle: 0, surf: 0 },
      props: { palm: [['@palm']], tree: [['@palm'], ['@tree']], pot: [['@palm']] },
      trailTex: { ground: 'trail_sand', side: 'trail_sand', walls: [] },
      trailProps: { lounger: ['lounger', 2.5], surf: ['surf', 1.9], castle: ['castle', 0.75] },
    },
    hktsea: {
      sea: true, seaStyle: 'karst', street: 'מפרץ פאנג נגה', noPlate: true,
      len: { longtail: 3.6, speed: 3.9 }, vlen: 3.4, sink: { longtail: 0.12, speed: 0.12, raft: 0.12, vendor: 0.1, kayak: 0.1, jetski: 0.12 },
      gate: { en: 'PHANG NGA BAY', th: 'อ่าวพังงา' }, file: ['assets/city_seacommon.js'], facades: [],
      vehicle: 'longtail',
      // every obstacle the street would use is a boat or a raft out here (game.js maps the rest onto these three)
      obstacles: { taxi: 'speed', tuktuk: 'longtail', coconuts: 'raft' },
      rot: { longtail: Math.PI * 0.5, speed: Math.PI * 0.5, raft: 0 },
      rotType: { tuktuk: -Math.PI * 0.5 }, // traffic longtails come toward you, so they never look like your own boat
      props: {},
    },
    // Bangkok: a khlong lined with stilt houses, vendor boats of the floating market crossing
    bkksea: {
      sea: true, seaStyle: 'canal', street: 'תעלות בנגקוק', noPlate: true, water: { shallow: 0x2a9a86, deep: 0x0f4f4a, sky: 0xffb48a, far: 0xc98a86 },
      len: { longtail: 3.6, vendor: 3.0 }, vlen: 3.3, sink: { longtail: 0.12, vendor: 0.1, raft: 0.12 },
      gate: { en: 'KHLONG BANGKOK', th: 'คลองบางกอก' }, file: ['assets/city_seacommon.js', 'assets/city_bkksea.js'], facades: CITY_FACADES.bkksea,
      vehicle: 'sampan', moored: 'vendor', mooredLen: 3.0, attr: ['vendor', 'longtail'],
      obstacles: { taxi: 'longtail', tuktuk: 'vendor', coconuts: 'raft' },
      rot: { longtail: Math.PI * 0.5, vendor: Math.PI * 0.5, raft: 0, sampan: Math.PI * 0.5 }, rotType: { tuktuk: -Math.PI * 0.5, taxi: -Math.PI * 0.5 },
      props: {},
    },
    // Chiang Mai: bamboo rafting down a jungle river, elephants wading across
    cnxsea: {
      sea: true, seaStyle: 'jungle', street: 'נהר מאה טאנג', noPlate: true, water: { shallow: 0x5e9a72, deep: 0x23503a, sky: 0xcfe8d8, far: 0x7fa898 },
      len: { longtail: 3.6, kayak: 3.0 }, vlen: 3.6, sink: { longtail: 0.12, kayak: 0.1, raft: 0.12 },
      gate: { en: 'MAE TAENG RIVER', th: 'แม่น้ำแม่แตง' }, vy: 0.8, file: ['assets/city_seacommon.js', 'assets/city_cnxsea.js'], facades: [],
      vehicle: 'bamboo', attr: ['elephant'],
      obstacles: { taxi: 'longtail', tuktuk: 'kayak', coconuts: 'raft' },
      rot: { longtail: Math.PI * 0.5, kayak: Math.PI * 0.5, raft: 0, bamboo: Math.PI * 0.5 }, rotType: { tuktuk: -Math.PI * 0.5 },
      props: {},
    },
    // Koh Samui: a jet ski through the Ang Thong marine park
    usmsea: {
      sea: true, seaStyle: 'beach', street: 'חוף צ׳אוונג', noPlate: true, water: { shallow: 0x2fd0c8, deep: 0x0a86a8, sky: 0xc8f2f8, far: 0x6cd0dc },
      len: { longtail: 3.6, speed: 3.9, jetski: 2.6 }, vlen: 2.7, sink: { longtail: 0.12, speed: 0.12, raft: 0.12, jetski: 0.12 },
      gate: { en: 'CHAWENG BEACH', th: 'หาดเฉวง' }, file: ['assets/city_seacommon.js', 'assets/city_usmsea.js'], facades: [],
      vehicle: 'jetski', attr: ['banana', 'kayak', 'jetski'],
      obstacles: { taxi: 'speed', tuktuk: 'longtail', coconuts: 'raft' },
      rot: { longtail: Math.PI * 0.5, speed: Math.PI * 0.5, raft: 0, jetski: Math.PI * 0.5 }, rotType: { tuktuk: -Math.PI * 0.5 },
      props: {},
    },
    // Koh Phangan: a little catamaran past sandy palm islets
    kpgsea: {
      sea: true, seaStyle: 'party', street: 'חוף האד רין בשקיעה', noPlate: true, water: { shallow: 0x3a8aa8, deep: 0x1a2f6a, sky: 0xffa070, far: 0xc77a8a },
      len: { longtail: 3.6, speed: 3.9 }, vlen: 2.0, sink: { longtail: 0.12, speed: 0.12, raft: 0.12 },
      gate: { en: 'FULL MOON BEACH', th: 'หาดริ้น' }, file: ['assets/city_seacommon.js', 'assets/city_kpgsea.js'], facades: [],
      vehicle: 'tube', tow: 'speed', attr: ['banana', 'jetski', 'kayak'],
      obstacles: { taxi: 'speed', tuktuk: 'longtail', coconuts: 'raft' },
      rot: { longtail: Math.PI * 0.5, speed: Math.PI * 0.5, raft: 0, tube: 0 }, rotType: { tuktuk: -Math.PI * 0.5 },
      props: {},
    },
    // Pattaya: a speedboat out to Koh Larn
    ptysea: {
      sea: true, seaStyle: 'marina', street: 'מפרץ פאטיה', noPlate: true, water: { shallow: 0x1f9cc0, deep: 0x0a3f7a, sky: 0xbfe0f4, far: 0x5a9ec8 },
      len: { longtail: 3.6, jetski: 2.6 }, vlen: 3.8, sink: { longtail: 0.12, jetski: 0.12, raft: 0.12 },
      gate: { en: 'PATTAYA MARINA', th: 'อ่าวพัทยา' }, file: ['assets/city_seacommon.js', 'assets/city_ptysea.js'], facades: [],
      vehicle: 'speed', attr: ['banana', 'jetski', 'kayak'],
      obstacles: { taxi: 'longtail', tuktuk: 'jetski', coconuts: 'raft' },
      rot: { longtail: Math.PI * 0.5, jetski: Math.PI * 0.5, raft: 0, speed: Math.PI * 0.5 }, rotType: { tuktuk: -Math.PI * 0.5, taxi: -Math.PI * 0.5 },
      props: {},
    },
    hkt: {
      gate: { en: 'BANGLA ROAD', th: 'ถนนบางลา' }, file: 'assets/city_hkt.js', facades: CITY_FACADES.hkt,
      vehicle: 'pktuk',
      obstacles: { taxi: 'pktuk', tuktuk: 'pktuk', cart: 'grill', vendor: 'grill', coconuts: 'gear', luggage: 'gear', chair: 'gear' },
      rot: { pktuk: Math.PI * 0.5, grill: 0, gear: 0 }, // this model's nose points the other way than the songthaew's
      // '@name': borrow Bangkok's own palm / tree / planter
      props: { palm: [['@palm'], ['tiki', 2.6]], tree: [['@palm'], ['@tree']], pot: [['neon', 4.4], ['tiki', 2.6]] },
    },
  };
  const cityCache = {}, fileCache = {};
  const bkkBase = { facades: FACADES, get props() { return late.bkkProps || world.props; }, tuk: tukGLB };
  const loadCity = (id) => cityCache[id] || (cityCache[id] = (async () => { const t0 = performance.now(); try { return await loadCity0(id); } finally { MARK['city_' + id] = Math.round(performance.now() - t0); } })());
  const loadCity0 = (id) => ((async () => {
    const art = CITY_ART[id];
    if (!art || !art.file) return null;
    // a route can ship several model files (e.g. the shared sea kit + its own boats); each sets window.__CITY_<name>
    const loadFile = (file) => fileCache[file] || (fileCache[file] = new Promise((res) => {
      const key = file.replace(/^.*city_/, '').replace(/\.js$/, '');
      const sc = document.createElement('script'); sc.src = file;
      sc.onload = async () => {
        const raw = window['__CITY_' + key] || {}, out = {};
        await Promise.all(Object.entries(raw).map(([k, b64]) => new Promise((r2) => {
          try { const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); gltfLoader().parse(buf.buffer, '', (g) => { out[k] = g.scene; r2(); }, () => r2()); } catch (e) { r2(); }
        })));
        window['__CITY_' + key] = null; res(out);
      };
      sc.onerror = () => res({});
      document.head.appendChild(sc);
    }));
    const tt = art.trailTex || {};
    const [, parts, trailTex] = await Promise.all([
      Promise.all(art.facades.map((f) => loadTex('assets/fa_' + f.key + '.webp').then((t) => { if (t) setFacadeTexture(f.key, t); }))),
      Promise.all([].concat(art.file).map(loadFile)),
      art.trail ? Promise.all([tt.ground, tt.side, ...(tt.walls || [])].map((k) => loadTex('assets/' + k + '.webp'))).then(([ground, side, ...walls]) => ({ ground, side, walls: walls.filter(Boolean) })) : null,
    ]);
    const glbs = Object.assign({}, ...parts);
    const props = {};
    for (const [slot, list] of Object.entries(art.props)) { const ms = list.map(([k, h]) => (k[0] === '@' ? bkkBase.props && [].concat(bkkBase.props[k.slice(1)])[0] : glbs[k] && fitModel(glbs[k], h))).filter(Boolean); if (ms.length) props[slot] = ms; }
    const obs = {};
    for (const [type, k] of Object.entries(art.obstacles)) if (glbs[k]) {
      obs[type] = { scene: glbs[k], rotY: (art.rotType || {})[type] ?? (art.rot[k] || 0), len: (art.len || {})[k], sink: (art.sink || {})[k] };
      // traffic built from the player's own model: repainted (hue turned) and a little smaller, so yours is always unique
      if (k === art.vehicle) { obs[type].hue = art.otherHue ?? 2.1; obs[type].len = (obs[type].len || art.vlen || 3.05) * 0.88; }
    }
    if (trailTex) for (const [k, [g, h]] of Object.entries(art.trailProps || {})) if (glbs[g]) trailTex[k] = fitModel(glbs[g], h);
    if (trailTex && glbs.villa) { const h = fitModel(glbs.villa, 1); const bb = new THREE.Box3().setFromObject(h).getSize(new THREE.Vector3()); h.scale.multiplyScalar(5.2 / Math.max(bb.x, bb.z)); trailTex.villa = h; }
    return { glbs, props: Object.keys(props).length === 3 ? props : null, obs, trailTex };
  })());
  let cityOn = 'bkk';
  const applyCity = async (id) => {
    if (cityOn === id) return;
    const art = CITY_ART[id] || CITY_ART.bkk;
    if (id === 'bkk' || !art.file) {
      world.setCity(bkkBase.facades, bkkBase.props); game.setCityModels(null); game.setTow(null);
      if (world.sea) world.setSea(false);
      if (world.trail) world.setTrail(null);
      game.introWide = false;
      if (bkkBase.tuk) { game.useTukModel(bkkBase.tuk.clone(true)); if (game.plateImg) game.addPlate(game.plateImg); }
    } else {
      const d = await loadCity(id);
      if (!d) return;
      if (art.sea && !d.obs.coconuts) d.obs.coconuts = { scene: makeRaft(), rotY: 0, sink: 0.05 }; // the raft is built in code when no model is shipped
      world.setCity(art.facades, d.props); game.setCityModels(d.obs);
      if (world.trail && !art.trail) world.setTrail(null);
      if (art.sea) {
        // the water route's surroundings, by style: karst islands, canal houses, jungle river or sandy islets
        const byLen = (k, L, rot) => { const h = fitModel(d.glbs[k], 1, rot); const b = new THREE.Box3().setFromObject(h).getSize(new THREE.Vector3()); h.scale.multiplyScalar(L / Math.max(b.x, b.z)); return h; };
        const unit = (k) => { if (!d.glbs[k]) return null; const w = new THREE.Group(); w.add(fitModel(d.glbs[k], 1)); return w; }; // 1 m tall, free to scale per spot
        game.seaAttr = { banana: d.glbs.banana, jetski: d.glbs.jetski, kayak: d.glbs.kayak, para: d.glbs.para, speed: d.glbs.speed, vendor: d.glbs.vendor, longtail: d.glbs.longtail, kinds: art.attr, player: art.vehicle }; // attraction hour + parasails
        const bp = bkkBase.props || {}, ele = objModels.elephant;
        const moored = art.moored && d.glbs[art.moored] ? byLen(art.moored, art.mooredLen || 3.4, Math.PI * 0.5) : d.glbs.longtail && byLen('longtail', 3.4, Math.PI * 0.5);
        if (moored && !art.moored && art.vehicle === 'longtail') moored.traverse((c) => { if (c.isMesh) c.material = game.repaint(c.material, 2.1); });
        world.setSea(true, { k1: unit('karst1'), k2: unit('karst2'), boat: moored, palm: bp.palm, tree: bp.tree, villa: d.glbs.villa ? byLen('villa', 5.2, 0) : null, yacht: d.glbs.yacht ? byLen('yacht', 9, Math.PI * 0.5) : null, elephant: art.seaStyle === 'jungle' && ele ? fitModel(ele.scene, 2.9, ele.rotY || 0) : null }, { kind: art.seaStyle, water: art.water });
      } else if (world.sea) world.setSea(false);
      if (art.trail) world.setTrail(art.trail, d.trailTex || {});
      game.trailKind = art.trail || null;
      game.beachFolk = !!art.beachFolk;
      game.introWide = true; // no logo to zoom on: a gentler opening shot
      game.setTow(art.tow && d.glbs[art.tow] ? (() => { const h = fitModel(d.glbs[art.tow], 1, Math.PI * 0.5); const bb = new THREE.Box3().setFromObject(h).getSize(new THREE.Vector3()); h.scale.multiplyScalar(3.8 / Math.max(bb.x, bb.z)); return h; })() : null);
      const v = d.glbs[art.vehicle]; if (v) { const vc = v.clone(true); if (art.spare) vc.add(makeSpare(art.spare)); game.useTukModel(vc, art.rot[art.vehicle] ?? Math.PI * 1.5, false, art.vlen || 3.05); if (art.vy && vc.parent) vc.parent.scale.y *= art.vy; /* a tall sail is squashed so it never hides the lane ahead */ if (game.plateImg && !art.noPlate) game.addPlate(game.plateImg); }
    }
    if (id === 'bkk' || !art.file) { game.trailKind = null; game.beachFolk = false; }
    Object.assign(GATE_TEXT, art.gate);
    game.cityId = id; // picks the city's signature event in the ride
    LEVEL.name = art.street || meta.city(id).street;
    cityOn = id;
  };
  // Before a city's first ride: build one of every obstacle and roadside prop out of sight, and let the phone
  // prepare their materials and textures during the intro. Otherwise each new kind of object made the phone
  // stop to prepare it the first time it came into view, mid-ride.
  const warmed = {}; window.__warmed = warmed;
  const warmUp = async (cid) => {
    if (warmed[cid] || !renderer.compileAsync) return; warmed[cid] = true;
    const tmp = new THREE.Group(), used = [];
    try {
      // build a few of every obstacle now and park them in the pools: building one mid-ride (cloning a model, compiling its look)
      // was the main cause of the small freezes during a ride. On the water, several attraction boats so every kind is ready
      const sea = /sea$/.test(cid || '');
      for (const t of Object.keys(OBSTACLE_BUILDERS)) { if (t === 'beachped' && !game.beachFolk) continue; const n = t === 'ramp' ? 6 : t === 'wave' ? (sea ? 6 : 2) : 3; for (let i = 0; i < n; i++) { try { const o = game.getObstacle(t); used.push(o); tmp.add(o.group); } catch (e) {} } }
      if (sea && game.seaAttr && game.seaAttr.para) { try { tmp.add(game.makeParasail()); } catch (e) {} }
      game.obstacles = game.obstacles.filter((o) => !used.includes(o));
      const items = [];
      for (const k of ['heart', 'c50', 'c100', 'bag', 'ticket', 'lantern', 'surf', ...POWER_TYPES]) { try { const it = game.getItem(k); items.push(it); tmp.add(it.group); } catch (e) {} }
      game.items = game.items.filter((it) => !items.includes(it));
      used.items = items;
      try { tmp.add(makeGate(true)); tmp.add(makeMartSign(0, 1)); tmp.add(makeBridge(cid || "bkk")); tmp.add(game.props && game.props.police ? fitModel(game.props.police.scene, 1.85, 0, { shadow: true }) : makeOfficer()); } catch (e) {}
      try { world.buildSkyLife(); } catch (e) {} // birds, glints and fireworks get compiled now, not on first sight mid-ride
      const P = world.props || {};
      for (const k in P) for (const m of [].concat(P[k])) if (m && m.isObject3D) tmp.add(m.clone());
      for (const list of Object.values(world.lib.shops || {})) for (const b of [].concat(list)) if (b && b.isObject3D) tmp.add(b.clone());
      tmp.position.set(0, 0, -5000); scene.add(tmp); // far past the fog: never seen
      // hidden things too (shield bubble, turbo flames, effects): shown for the moment the list is taken, hidden again before any frame
      const hid = []; scene.traverse((o) => { if (!o.visible) { hid.push(o); o.visible = true; } });
      // compiled for the same target the street is drawn into (the post-processing buffer), or the work is redone at first sight
      const prevRT = renderer.getRenderTarget(); renderer.setRenderTarget(useBloom ? composer.renderTarget1 : null);
      let job; try { job = renderer.compileAsync(scene, camera); } finally { for (const o of hid) o.visible = false; renderer.setRenderTarget(prevRT); }
      await job;
      const keys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap'];
      tmp.traverse((o) => { if (o.material) for (const mt of [].concat(o.material)) for (const k of keys) if (mt[k] && mt[k].isTexture) renderer.initTexture(mt[k]); });
    } catch (e) {}
    scene.remove(tmp);
    for (const o of used) { tmp.remove(o.group); game.releaseObstacle(o); }
    for (const it of used.items || []) { tmp.remove(it.group); game.releaseItem(it); }
    warmed[cid] = 'done';
  };
  // while the player looks at the city screen, quietly load and prepare the ride they are most likely to take next:
  // the models, the obstacle pools and the compiled looks are ready before the tap, so the ride starts without a freeze
  let preT = 0;
  // on a weak connection the city picture and the business pictures come first: the ride is fetched only once they are in
  const screenReady = () => { const imgs = [document.getElementById('cityBg'), ...document.querySelectorAll('#cityItems img')]; return imgs.every((im) => !im || im.complete); };
  meta.onCityShown = () => { clearTimeout(preT); const wait = (n) => { preT = setTimeout(() => { if (!screenReady() && n < 40) return wait(n + 1); go(); }, n ? 500 : 2500); }; const go = async () => {
    if (game.state === 'playing' || game.state === 'intro' || document.body.dataset.screen !== 'cityScr') return;
    await assetsReady; if (game.state === 'playing' || game.state === 'intro') return;
    try { const cid = meta.rideCity(); if (cityOn !== cid) { await applyCity(cid); if (warmed[cid] === 'done') warmed[cid] = false; } warmUp(cid); } catch (e) {}
  }; wait(0); };
  const play = async () => {
    meta.showRideLoad(); // the loading screen with the passenger and the mission comes up at once
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // let it paint before the heavy work
    if (!late.bkkProps) await assetsReady;
    const cid = meta.rideCity();
    if (cityOn !== cid) { await applyCity(cid); if (warmed[cid] === 'done') warmed[cid] = false; } // a city switch empties the obstacle pools: fill them again
    sound.init(); sound.setMuted(save.muted); sound.click();
    const lockP = () => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('portrait').catch(() => {}); } catch (er) {} }; // where the phone allows it (an installed app); otherwise the turn-your-phone screen covers landscape
    lockP(); document.addEventListener('visibilitychange', () => { if (!document.hidden) lockP(); });
    game.mods = meta.mods(); ui.moneyStep = game.moneyStep(); ui.lastEarn = null;
    { const e = document.querySelector('#goldFx em'); if (e) e.textContent = '+' + Math.round(10000 * game.mods.cash).toLocaleString('en-US') + ' ฿'; }
    ui.show(null); ui.setMaxHearts(game.mods.hearts); ui.setHearts(game.mods.hearts); ui.setEarnings(0); ui.setDistance(0);
    applyQuality(); // any step down found in the last ride is taken now, before the ride starts
    if (window.__perfReset) window.__perfReset();
    game.startRun(); game.beginIntro();
    warmUp(cid);
    applyWeather();
    sound.setMusic(true);
    input.clear();
    requestAnimationFrame(() => requestAnimationFrame(() => meta.hideRideLoad())); // the first frame of the ride is drawn underneath, then the card fades
  };
  const pause = () => {
    if (game.state !== 'playing' && game.state !== 'resuming') return;
    game.state = 'paused'; input.clear(); sound.pause(true); ui.showPause(game);
  };
  const resume = () => {
    if (game.state !== 'paused') return;
    sound.pause(false); sound.click(); ui.show(null);
    game.state = 'resuming'; resumeT = 0.9; $('count').classList.add('on');
  };
  const restart = () => { sound.pause(false); play(); };
  $('playBtn').addEventListener('click', () => { sound.init(); sound.setMuted(save.muted); sound.click(); meta.showWorld(); });
  $('againBtn').addEventListener('click', play);
  $('resumeBtn').addEventListener('click', resume);
  $('restartBtn').addEventListener('click', restart);
  $('pauseBtn').addEventListener('click', pause);
  $('brakeBtn').addEventListener('click', (e) => { e.stopPropagation(); game.action('brake'); });
  $('explain').addEventListener('pointerdown', (e) => { e.stopPropagation(); game.endExplain(); });
  // back to the map from anywhere: intro, mid-race, paused or after the race. Baht picked up so far is kept.
  const toMap = () => {
    sound.init(); sound.click(); sound.pause(false);
    const mid = ['intro', 'playing', 'resuming', 'paused', 'explain', 'finishing', 'dying'].includes(game.state);
    let kept = 0;
    if (mid && !game.banked && game.earnings > 0) { const st = game.moneyStep(); game.earnings = Math.floor(game.earnings / st) * st; kept = game.earnings; save.wallet += kept; save.runs += 1; writeSave(save); }
    game.banked = true;
    $('count').classList.remove('on');
    game.state = 'menu'; game.resetRun(); atmo.snap(LEVEL.tod); sound.setRain(false); meta.preview = null;
    sound.setMusic(false); input.clear();
    meta.showCity();
    if (kept) meta.toast(`+${kept.toLocaleString('en-US')} ฿ נשמרו`);
  };
  $('menuBtn').addEventListener('click', toMap);
  // the end card's ready goal: back to the city and straight into buying that business (or to the Thailand map)
  ui.onGoal = (act) => { toMap(); setTimeout(() => { if (act.biz) meta.openBiz(act.biz); else if (act.world) meta.showWorld(); }, 300); };
  $('shareBtn').addEventListener('click', () => { sound.click(); meta.share(game); });
  $('pauseMapBtn').addEventListener('click', toMap);
  $('mapBtn').addEventListener('click', (e) => { e.stopPropagation(); toMap(); });

  const input = new Input(stage, (a) => {
    if (game.state === 'explain') { game.endExplain(); return; }
    if (a === 'pause') { if (game.state === 'paused') resume(); else pause(); return; }
    if (a === 'enter') { if (game.state === 'menu' || game.state === 'over') play(); else if (game.state === 'paused') resume(); return; }
    game.action(a);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('blur', pause);

  // the game opens on the Thailand map; the very first visit gets the one-line story card
  document.addEventListener('pointerdown', () => { sound.init(); sound.setMuted(save.muted); }, { once: true, capture: true });
  meta.showWorld();
  // the title screen: logo over the poster and one big play button. The tap also lets the phone play sound,
  // so the story opens with its music instead of starting silent
  const L = $('loading'), go = $('playGo');
  L.classList.add('ready');
  const start = (e) => {
    if (e) e.stopPropagation(); go.onclick = null;
    sound.init(); sound.setMuted(save.muted); sound.click();
    let boss = false; try { boss = new URLSearchParams(location.search).has('boss'); } catch (e) {}
    if (boss) { meta.creatorBoost(); history.replaceState(null, '', location.pathname); } // the creator link: no story, straight in with everything unlocked
    else if (!save.runs && !save.meta.intro) {
      // first visit: the title screen stays (with a loading bar) until the story's first picture is in, so the map never flashes in between
      L.classList.add('wait'); progress(1, 'טוען את הסיפור…');
      meta.welcome(() => L.classList.add('done'));
      return;
    }
    L.classList.add('done');
  };
  if (window.__goTapped) start(); else go.onclick = start; // tapped while it was still loading: go straight in

  // ---------- speed lines: streaks from the vanishing point that grow with speed (and blaze during turbo) ----------
  const sfx = $('speedfx'), sctx = sfx.getContext('2d'); const streaks = [];
  let rs = 987654321; const rr = () => ((rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0) / 4294967296); // own random: the game seeds Math.random for its level layout
  let rainW = 0;
  const rainDrops = Array.from({ length: 120 }, (_, i) => { const near = i % 3 === 0; return { x: rr() * 500, y: rr() * 900, v: near ? 2.2 : 1.5, len: near ? 60 : 34, w: near ? 2.4 : 1.4, a: near ? 0.55 : 0.4 }; });
  const drawSpeedFx = (dt) => {
    const W = sfx.clientWidth, H = sfx.clientHeight;
    if (sfx.width !== W || sfx.height !== H) { sfx.width = W; sfx.height = H; }
    sctx.clearRect(0, 0, W, H);
    if (game.rain && W > 0 && H > 0 && (game.state === 'playing' || game.state === 'intro')) {
      if (rainW !== W) { rainW = W; for (const L of rainDrops) { L.x = rr() * W * 1.2; L.y = rr() * H; } } // spread over the screen once it has a size
      // slanted streaks in two depths, thin and see-through so the road stays readable
      sctx.lineCap = 'round';
      for (const L of rainDrops) {
        L.y += L.v * dt * H; L.x -= L.v * dt * H * 0.18;
        if (L.y > H + 40) { L.y = -40 - rr() * H * 0.3; L.x = rr() * W * 1.2; }
        sctx.strokeStyle = `rgba(210,225,245,${L.a})`; sctx.lineWidth = L.w;
        sctx.beginPath(); sctx.moveTo(L.x, L.y); sctx.lineTo(L.x + L.len * 0.18, L.y - L.len); sctx.stroke();
      }
      if (game.state === 'playing' && Math.random() < dt * 30) particles.emit((Math.random() - 0.5) * 7, 0.05, -4 - Math.random() * 26, { n: 2, color: 0xd9e8ff, speed: 0.9, up: 1.1, life: 0.28, size: 0.12, grav: -6 });
    }
    if (game.state !== 'playing') { streaks.length = 0; return; }
    const k = Math.min(1, Math.max(0, (game.speed - 30) / 14)) + (game.power.turbo > 0 ? 0.8 : 0);
    if (k <= 0.02) return;
    const cx = W / 2, cy = H * 0.36;
    while (streaks.length < 26 * k) streaks.push({ a: Math.random() * Math.PI * 2, r: 0.25 + Math.random() * 0.3, v: 1.2 + Math.random() * 1.5 });
    sctx.lineCap = 'round';
    for (let i = streaks.length - 1; i >= 0; i--) {
      const s = streaks[i]; s.r += s.v * dt * (0.8 + k);
      if (s.r > 1.25) { streaks.splice(i, 1); continue; }
      const R = Math.max(W, H) * 0.62, r0 = s.r * R, r1 = (s.r + 0.08 + 0.1 * k) * R;
      if (Math.abs(Math.sin(s.a)) * r0 < H * 0.05 && Math.cos(s.a) * 0 === 0 && s.r < 0.5) continue;
      sctx.strokeStyle = game.power.turbo > 0 ? `rgba(255,190,90,${0.45 * Math.min(1, k)})` : `rgba(255,255,255,${0.32 * Math.min(1, k)})`;
      sctx.lineWidth = 1.5 + s.r * 2.5;
      sctx.beginPath(); sctx.moveTo(cx + Math.cos(s.a) * r0, cy + Math.sin(s.a) * r0); sctx.lineTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1); sctx.stroke();
    }
  };

  // ---------- loop ----------
  const timer = new THREE.Timer(); timer.connect(document);
  let slow = 0, avg = 16;
  const perf = { n: 0, sum: 0, slow: 0, worst: 0 };
  window.__perfReset = () => { perf.n = perf.sum = perf.slow = perf.worst = 0; };
  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(Math.max(timer.getDelta(), 0), 1 / 20);
    if (game.state === 'resuming') {
      resumeT -= dt;
      $('count').textContent = resumeT > 0.6 ? '3' : resumeT > 0.3 ? '2' : '1';
      if (resumeT <= 0) { $('count').classList.remove('on'); game.state = 'playing'; game.invuln = Math.max(game.invuln, 0.8); }
    }
    if (game.state !== 'paused' && game.state !== 'resuming' && game.state !== 'explain') game.update(dt);
    atmo.update(dt, camera);
    sun.position.set(game.x, 0, -6).add(atmo.sunDir); sun.target.position.set(game.x, 0, -6);
    ui.update(dt);
    if (game.state === 'playing') { ui.setEarnings(game.earnings); ui.setDistance(game.dist); ui.setPowers(game); ui.setGold(game); ui.setStage(1, LEVEL.name, game.dist / LEVEL.length); }
    sound.musicRate = game.state === 'playing' ? 1 + Math.max(0, game.speed - 24) / 45 : 1;
    sound.updateMusic();
    { const sc = document.body.dataset.screen, st = !!document.getElementById('story'); sound.setAmbient(sc === 'world' || sc === 'cityScr' || st); sound.setAmbMode(st ? 'story' : 'map'); sound.updateAmbient(); }
    drawSpeedFx(dt);
    grade.uniforms.vig.value = 0.3 + atmo.cur.night * 0.12; bloom.strength = 0.3 + atmo.cur.night * 0.45; bloom.threshold = 2.8 - atmo.cur.night * 1.5;
    // the Thailand and city maps cover the whole screen: skip the hidden 3D street there, so the phone has
    // spare power for smooth map music (a busy phone is what made the music crackle)
    const onMap = (document.body.dataset.screen === 'world' || document.body.dataset.screen === 'cityScr') && !document.getElementById('story');
    if (lowShadow) renderer.shadowMap.needsUpdate = (++frameN & 1) === 0;
    if (!onMap) { if (useBloom) composer.render(dt); else renderer.render(scene, camera); }
    // adaptive quality. A change in the middle of a ride (glow off, smaller shadows, lower resolution) shows as a flash and a
    // short freeze, so the ride only notes that the phone is struggling; the next ride starts one quality step lower, and
    // the level is kept on this phone, so it is found once and not again on every visit
    avg = avg * 0.95 + dt * 1000 * 0.05;
    if (game.state === 'playing') { const ms = timer.getDelta ? dt * 1000 : 16; perf.n++; perf.sum += ms; if (ms > 34) perf.slow++; perf.worst = Math.max(perf.worst, ms); }
    if (game.state === 'playing') {
      // a steady 30 fps (iPhone battery-saver mode caps the screen at 30) is not a reason to strip the graphics: step down only below ~26 fps
      // Android phones aim higher (about 40 fps); a really struggling phone drops two steps at once
      if (avg > (android ? 25 : 38)) slow += dt; else slow = 0;
      if (slow > 2 && qPending < 6) { qPending = Math.min(6, Math.max(qPending, qLevel + (avg > 45 ? 2 : 1))); slow = 0; }
    }
  });
}

boot().catch((e) => { console.error(e); progress(0, 'משהו השתבש בהעלאת המשחק: ' + (e && e.message)); $('loading').classList.add('err'); });
