// Procedural Web Audio: every sound is synthesised, so nothing has to be downloaded.
// Audio failures are swallowed: the game must keep running without sound.
export class Sound {
  // monsoon rain: looped filtered noise, faded in and out
  setRain(on) {
    if (!this.ctx) return;
    if (!this.rainG) {
      const n = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource(); src.buffer = b; src.loop = true;
      const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500;
      this.rainG = this.ctx.createGain(); this.rainG.gain.value = 0;
      src.connect(hp); hp.connect(lp); lp.connect(this.rainG); this.rainG.connect(this.master); src.start();
    }
    this.rainG.gain.setTargetAtTime(on ? 0.022 : 0, this.ctx.currentTime, 0.6);
  }
  constructor() { this.ctx = null; this.muted = false; this.musicOn = false; this._next = 0; this._step = 0; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = window.__earlyAC || new AC(); window.__earlyAC = null; // the title tap may have unlocked one before the game finished loading
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
      this.music = this.ctx.createGain(); this.music.gain.value = 0.0; this.music.connect(this.master);
      // calm map music bus with a soft echo
      this.amb = this.ctx.createGain(); this.amb.gain.value = 0; this.amb.connect(this.master);
      this.ambDly = this.ctx.createDelay(1); this.ambDly.delayTime.value = 0.42;
      this.ambFb = this.ctx.createGain(); this.ambFb.gain.value = 0.2;
      this.ambWet = this.ctx.createGain(); this.ambWet.gain.value = 0.12;
      this.amb.connect(this.ambDly); this.ambDly.connect(this.ambFb); this.ambFb.connect(this.ambDly); this.ambDly.connect(this.ambWet); this.ambWet.connect(this.master);
      this._an = 0; this._as = 0; this._am = 2;
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // engine: a two-stroke 'putt-putt' — a sharp pulse train through a resonant filter,
      // chopped by a firing-rate tremolo, plus a little exhaust rasp; pitch wanders and shifts gears
      const N = 24, re = new Float32Array(N), im = new Float32Array(N);
      for (let n = 1; n < N; n++) re[n] = 1 / Math.pow(n, 0.55);
      this.eng = this.ctx.createOscillator(); this.eng.setPeriodicWave(this.ctx.createPeriodicWave(re, im)); this.eng.frequency.value = 45;
      this.engF = this.ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 600; this.engF.Q.value = 3.5;
      this.engAM = this.ctx.createGain(); this.engAM.gain.value = 0.6;
      this.engG = this.ctx.createGain(); this.engG.gain.value = 0;
      this.eng.connect(this.engF); this.engF.connect(this.engAM); this.engAM.connect(this.engG); this.engG.connect(this.sfx);
      this.lfo = this.ctx.createOscillator(); this.lfo.type = 'triangle'; this.lfo.frequency.value = 12;
      this.lfoG = this.ctx.createGain(); this.lfoG.gain.value = 0.42;
      this.lfo.connect(this.lfoG); this.lfoG.connect(this.engAM.gain);
      const ns = this.ctx.createBufferSource(); ns.buffer = this.noiseBuf; ns.loop = true;
      this.engN = this.ctx.createBiquadFilter(); this.engN.type = 'bandpass'; this.engN.frequency.value = 1400; this.engN.Q.value = 0.9;
      this.engNG = this.ctx.createGain(); this.engNG.gain.value = 0.18;
      ns.connect(this.engN); this.engN.connect(this.engNG); this.engNG.connect(this.engAM);
      this.eng.start(); this.lfo.start(); ns.start();
      this.decodeChime(); this.decodeTrack();
      this._wander = 0; this._wv = 0; this._blip = 0;
    } catch (e) { this.ctx = null; }
  }
  setMuted(m) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }
  pause(p) { if (!this.ctx) return; try { p ? this.ctx.suspend() : this.ctx.resume(); } catch (e) {} }
  get t() { return this.ctx.currentTime; }
  tone(freq, dur, { type = 'sine', vol = 0.3, slide = 0, attack = 0.005, when = 0, dest } = {}) {
    if (!this.ctx) return;
    try {
      const t0 = this.t + when;
      const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t0 + dur);
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(dest || this.sfx); o.start(t0); o.stop(t0 + dur + 0.05);
    } catch (e) {}
  }
  noise(dur, { vol = 0.3, f = 1200, q = 0.8, type = 'bandpass', when = 0, fEnd, dest } = {}) {
    if (!this.ctx) return;
    try {
      const t0 = this.t + when;
      const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
      const fl = this.ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t0); fl.Q.value = q;
      if (fEnd) fl.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur);
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(fl); fl.connect(g); g.connect(dest || this.sfx); s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.05);
    } catch (e) {}
  }
  coin(combo = 0) {
    // soft sine 'ding' (the old square-wave click was what made coins sound loud), and never
    // more than one ding every 60 ms, so a coin line doesn't pile up into a buzz
    if (!this.ctx || this.t - (this._lastCoin || 0) < 0.06) return;
    this._lastCoin = this.t;
    const base = 1046 * Math.pow(2, Math.min(combo, 8) / 24);
    this.tone(base, 0.12, { type: 'sine', vol: 0.016 });
    this.tone(base * 2, 0.08, { type: 'sine', vol: 0.006, when: 0.02 });
  }
  bigCoin() { [0, 4, 7, 12].forEach((s, i) => this.tone(660 * Math.pow(2, s / 12), 0.25, { type: 'triangle', vol: 0.05, when: i * 0.05 })); }
  // recorded shop-door chime (Saar's own recording) played when the mango shake is picked up
  setChimeData(buf) { this.chimeData = buf; this.decodeChime(); }
  // decode ahead of time so the chime starts on the exact frame the shake is taken
  decodeChime() {
    if (!this.ctx || !this.chimeData || this.chimeBuf || this._decoding) return;
    this._decoding = true;
    this.ctx.decodeAudioData(this.chimeData.slice(0)).then((b) => { this.chimeBuf = b; }).catch(() => {}).finally(() => { this._decoding = false; });
  }
  shakeChime() {
    if (!this.ctx || !this.chimeData) { this.power(); return; }
    const play = (b) => { try { const s = this.ctx.createBufferSource(); s.buffer = b; const g = this.ctx.createGain(); g.gain.value = 0.28; s.connect(g); g.connect(this.sfx); s.start(); } catch (e) {} }; // a third of the old level: clearly quieter (half as loud to the ear)
    if (this.chimeBuf) { play(this.chimeBuf); return; }
    this.ctx.decodeAudioData(this.chimeData.slice(0)).then((b) => { this.chimeBuf = b; play(b); }).catch(() => this.power());
  }
  // the shake out on the water: a splash, a run of rising bubbles and a little brass ship's bell
  seaShake() {
    if (!this.ctx) return;
    this.noise(0.3, { vol: 0.16, f: 2200, q: 0.7, fEnd: 700 });
    [0.06, 0.11, 0.15, 0.2, 0.24, 0.29].forEach((w, i) => this.tone(380 + i * 70 + Math.random() * 60, 0.09, { type: 'sine', vol: 0.05, when: w, slide: 2.2 }));
    const bell = (f, when) => { this.tone(f, 1.1, { type: 'sine', vol: 0.06, when, attack: 0.003 }); this.tone(f * 2.76, 0.5, { type: 'sine', vol: 0.02, when, attack: 0.003 }); this.tone(f * 5.4, 0.25, { type: 'sine', vol: 0.008, when }); };
    bell(988, 0.34); bell(988, 0.62);
  }
  // 7-Eleven style door chime: the classic two-note 'ding-dong' (generic electronic door bell)
  sevenChime() {
    if (!this.ctx) return;
    const bell = (f, when, dur) => { this.tone(f, dur, { type: 'sine', vol: 0.07, when, attack: 0.004 }); this.tone(f * 2.01, dur * 0.6, { type: 'sine', vol: 0.018, when, attack: 0.004 }); this.tone(f * 3.02, dur * 0.3, { type: 'sine', vol: 0.008, when }); };
    bell(1318.5, 0, 0.9); bell(1046.5, 0.32, 1.3);
  }
  goldCard() {
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this.tone(523 * Math.pow(2, s / 12), 0.5, { type: 'triangle', vol: 0.14, when: i * 0.07 }));
    [0, 4, 7].forEach((s) => this.tone(1046 * Math.pow(2, s / 12), 1.2, { type: 'sine', vol: 0.08, when: 0.55 }));
    this.noise(1.2, { vol: 0.1, f: 6000, q: 0.7, type: 'highpass', when: 0.4 });
  }
  swipe() { this.noise(0.14, { vol: 0.12, f: 900, fEnd: 2400, q: 1.2 }); }
  jump() { this.tone(260, 0.28, { type: 'triangle', vol: 0.18, slide: 2.4 }); this.noise(0.18, { vol: 0.08, f: 600, fEnd: 1800 }); }
  land() { this.noise(0.12, { vol: 0.16, f: 300, type: 'lowpass' }); }
  brake() { this.noise(0.45, { vol: 0.12, f: 2600, q: 6, fEnd: 1800 }); }
  hit() {
    this.noise(0.4, { vol: 0.45, f: 500, type: 'lowpass', fEnd: 120 });
    this.tone(140, 0.35, { type: 'square', vol: 0.18, slide: 0.4 });
    this.tone(90, 0.25, { type: 'sine', vol: 0.3, slide: 0.5 });
  }
  shieldBreak() { this.tone(1200, 0.3, { type: 'triangle', vol: 0.14, slide: 0.4 }); this.noise(0.3, { vol: 0.2, f: 3000, q: 2 }); }
  heal() { [0, 4, 7, 12, 16].forEach((s, i) => this.tone(523 * Math.pow(2, s / 12), 0.3, { type: 'sine', vol: 0.15, when: i * 0.06 })); }
  power() { this.tone(330, 0.5, { type: 'sawtooth', vol: 0.07, slide: 3 }); [0, 7, 12].forEach((s, i) => this.tone(660 * Math.pow(2, s / 12), 0.3, { type: 'triangle', vol: 0.12, when: 0.1 + i * 0.07 })); }
  splash() { this.noise(0.35, { vol: 0.22, f: 1800, q: 0.6, fEnd: 500 }); }
  nearMiss() { this.noise(0.22, { vol: 0.14, f: 1400, fEnd: 400, q: 2 }); }
  milestone() { [0, 5, 9, 12].forEach((s, i) => this.tone(784 * Math.pow(2, s / 12), 0.2, { type: 'square', vol: 0.06, when: i * 0.07 })); }
  gameOver() { [12, 7, 3, 0].forEach((s, i) => this.tone(392 * Math.pow(2, s / 12), 0.45, { type: 'triangle', vol: 0.16, when: i * 0.16 })); }
  bridgeWarn() { [[880, 0], [660, 0.16], [880, 0.4], [660, 0.56]].forEach(([f, w]) => this.tone(f, 0.13, { type: 'square', vol: 0.06, when: w })); }
  horn() { for (const [f, w] of [[392, 0], [494, 0.16]]) { this.tone(f, 0.14, { type: 'square', vol: 0.09, when: w }); this.tone(f * 1.5, 0.14, { type: 'square', vol: 0.04, when: w }); } }
  stageUp() { [0, 4, 7, 12, 16, 19].forEach((s, i) => this.tone(523 * Math.pow(2, s / 12), 0.28, { type: 'triangle', vol: 0.13, when: i * 0.08 })); this.noise(0.6, { vol: 0.08, f: 5000, q: 0.7, type: 'highpass', when: 0.1 }); }
  // the daily gift: a box pops open with a sparkly run up, a shimmer and a little coin shower
  gift() {
    this.noise(0.18, { vol: 0.14, f: 500, fEnd: 2600, q: 0.8 });
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this.tone(523 * Math.pow(2, s / 12), 0.32, { type: 'triangle', vol: 0.12, when: 0.08 + i * 0.055 }));
    [0, 7, 12].forEach((s, i) => this.tone(1046 * Math.pow(2, s / 12), 0.5, { type: 'sine', vol: 0.06, when: 0.5 + i * 0.03 }));
    this.noise(0.9, { vol: 0.07, f: 7000, q: 0.6, type: 'highpass', when: 0.45 });
    for (let i = 0; i < 6; i++) this.tone(1500 + i * 180, 0.12, { type: 'square', vol: 0.025, when: 0.7 + i * 0.07 });
  }
  click() { this.tone(900, 0.06, { type: 'square', vol: 0.05 }); }
  engine(speed, running) {
    if (!this.ctx) return;
    const t = this.t;
    // slow random wander of the revs, occasional throttle blips, and gear changes every ~9 m/s
    this._wv += (Math.random() - 0.5) * 0.06; this._wv *= 0.96;
    this._wander = Math.max(-1, Math.min(1, this._wander + this._wv));
    if (Math.random() < 0.004) this._blip = 1; this._blip *= 0.94;
    const gear = (speed % 9) / 9, rpm = 0.78 + gear * 0.5 + this._blip * 0.12;
    const f = (24 + speed * 0.95) * rpm * (1 + this._wander * 0.05);
    this.eng.frequency.setTargetAtTime(Math.max(28, f), t, 0.08);
    this.lfo.frequency.setTargetAtTime(Math.max(6, f * 0.5), t, 0.08);
    this.engF.frequency.setTargetAtTime(420 + speed * 26 * rpm + this._blip * 300, t, 0.1);
    this.engN.frequency.setTargetAtTime(900 + speed * 30, t, 0.2);
    this.engG.gain.setTargetAtTime(running ? 0.05 + this._blip * 0.015 : 0, t, 0.2);
  }
  // Calm, slightly Thai map music: soft khim-like plucks on a pentatonic scale over a slow pad. Quiet by design.
  setAmbient(on) {
    if (!this.ctx || this.ambOn === on) return; this.ambOn = on;
    this.amb.gain.setTargetAtTime(on ? 0.75 : 0, this.t, on ? 0.8 : 0.3);
    if (on && this._an < this.t) this._an = this.t + 0.3;
  }
  pluck(freq, when, vol, dec = 0.45, type = 'triangle') { // marimba-like: quick attack, short wooden decay
    const t0 = this.t + when, o = this.ctx.createOscillator(), o2 = this.ctx.createOscillator(), g = this.ctx.createGain(), g2 = this.ctx.createGain();
    o.type = type; o.frequency.value = freq; o2.type = 'sine'; o2.frequency.value = freq * 4; g2.gain.value = 0.12;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dec);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.amb);
    o.start(t0); o2.start(t0); o.stop(t0 + dec + 0.05); o2.stop(t0 + dec + 0.05);
  }
  // Upbeat, light adventure loop for the maps: C G Am F, bouncing bass, marimba arpeggios, a catchy hook, shaker and soft claps.
  boom(when, f = 55, vol = 0.22) {
    const t0 = this.t + when, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f * 2.2, t0); o.frequency.exponentialRampToValueAtTime(f, t0 + 0.25);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.4);
    o.connect(g); g.connect(this.amb); o.start(t0); o.stop(t0 + 1.5);
    this.noise(0.3, { vol: vol * 0.25, f: 180, q: 0.7, type: 'lowpass', when, dest: this.amb });
  }
  string(freq, when, dur, vol) { // a bowed, filtered saw: swells in and out
    const t0 = this.t + when, o = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 0.5;
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    o.connect(f); f.connect(g); g.connect(this.amb); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  // a little reed voice (clarinet-ish square wave through a soft filter, with a touch of vibrato) for the story tune
  reed(freq, when, dur, vol, bend = 0) {
    const t0 = this.t + when, o = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), v = this.ctx.createOscillator(), vg = this.ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(freq, t0); if (bend) o.frequency.linearRampToValueAtTime(freq * Math.pow(2, bend / 12), t0 + dur);
    v.frequency.value = 5.5; vg.gain.value = freq * 0.012; v.connect(vg); vg.connect(o.frequency);
    f.type = 'lowpass'; f.frequency.value = 1500; f.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02); g.gain.setValueAtTime(vol, t0 + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(f); f.connect(g); g.connect(this.amb); o.start(t0); v.start(t0); o.stop(t0 + dur + 0.05); v.stop(t0 + dur + 0.05);
  }
  // a woodblock / pizzicato click
  tock(when, f = 1800, vol = 0.05) { this.noise(0.03, { vol, f, q: 6, type: 'bandpass', when, dest: this.amb }); }
  // each new story picture: a soft cartoon 'bloop' (no cinematic booms)
  storyHit() {
    if (!this.ctx || !this.ambOn) return;
    const t0 = this.t + 0.02, o = this.ctx.createOscillator(), g = this.ctx.createGain(), up = this.storyMood === 'rise';
    o.type = 'sine'; o.frequency.setValueAtTime(up ? 420 : 640, t0); o.frequency.exponentialRampToValueAtTime(up ? 880 : 320, t0 + 0.16);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.09, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
    o.connect(g); g.connect(this.amb); o.start(t0); o.stop(t0 + 0.25);
  }
  // the intro story: a bouncy, upbeat game tune (140 bpm, C G Am F) with a punchy kick, claps, ticking hats,
  // a hopping bass and a chiptune-marimba hook; the last pictures add a sparkle line an octave up
  updateStory() {
    if (this._an < this.t) this._an = this.t + 0.05; // a stalled frame: skip the missed beats, never fire them in a burst
    const rise = this.storyMood === 'rise', step = 60 / 140 / 2;
    const N = (m) => 261.63 * Math.pow(2, m / 12);
    const ch = [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]];
    const mel = [
      [12, null, 16, 19, 16, null, 12, 14], [14, null, 19, null, 17, 16, 14, null],
      [16, null, 12, 16, 21, null, 19, 16], [17, 16, 14, 12, 14, null, 12, null],
      [12, 14, 16, 19, 21, null, 19, 16], [19, null, 23, null, 21, 19, 17, null],
      [16, 19, 21, null, 24, null, 21, 19], [17, null, 21, 19, 17, 16, 14, 12],
    ];
    while (this._an < this.t + 0.4) {
      const s = this._as, when = this._an - this.t, i = s % 8, bar = Math.floor(s / 8) % 8, c = ch[bar % 4], m = mel[bar][i];
      // drums: kick on 1 and 3, clap on 2 and 4, hats on every eighth (open-ish on the off-beat)
      if (i === 0 || i === 4) this.boom(when, 62, 0.16);
      if (i === 2 || i === 6) { this.noise(0.09, { vol: 0.09, f: 1700, q: 0.9, type: 'bandpass', when, dest: this.amb }); this.noise(0.05, { vol: 0.05, f: 3200, q: 1.2, type: 'bandpass', when: when + 0.012, dest: this.amb }); }
      this.noise(i % 2 ? 0.05 : 0.025, { vol: i % 2 ? 0.03 : 0.018, f: 8500, q: 1, type: 'highpass', when, dest: this.amb });
      // hopping bass: root, octave, fifth, octave
      this.pluck(N(c[0] - 24 + [0, 12, 7, 12][i % 4]), when, 0.085, 0.22, 'triangle');
      // off-beat chord stabs
      if (i % 2) for (const n of c) this.pluck(N(n), when, 0.014, 0.1, 'square');
      // the hook: square + triangle doubled for a bright chiptune-marimba tone
      if (m != null) { this.pluck(N(m), when, 0.05, 0.3, 'square'); this.pluck(N(m), when, 0.05, 0.42); }
      if (rise && i % 2 === 0) this.pluck(N(c[(i / 2) % 3] + 24), when, 0.022, 0.25); // sparkle arpeggio
      this._as++; this._an += step;
    }
  }
  setAmbMode(mode) { if (this.ambMode === mode) return; this.ambMode = mode; if (this.ctx) { this._as = 0; this._an = this.t + 0.15; } }
  // The map music is rendered once, off-line, into a seamless loop and then just played back:
  // one sound instead of several new synth voices every beat, so a busy phone can't make it crackle.
  buildMapLoop() {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (this._loopBusy || this.mapLoop || this._loopFail || !OAC) return;
    this._loopBusy = true; this._loopFail = true; // cleared once the loop is ready; a failure falls back to live music for good
    const real = { ctx: this.ctx, amb: this.amb, _an: this._an, _as: this._as };
    try {
      const sr = this.ctx.sampleRate, step = 60 / 104 / 2, L = Math.round(64 * step * sr), tail = Math.round(2.5 * sr);
      const oc = new OAC(1, L + tail, sr);
      const amb = oc.createGain(); amb.connect(oc.destination);
      const dly = oc.createDelay(1); dly.delayTime.value = 0.42; const fb = oc.createGain(); fb.gain.value = 0.2; const wet = oc.createGain(); wet.gain.value = 0.12;
      amb.connect(dly); dly.connect(fb); fb.connect(dly); dly.connect(wet); wet.connect(oc.destination);
      this.ctx = oc; this.amb = amb; this._an = 0; this._as = 0;
      this.scheduleMap(64);
      this.ctx = real.ctx; this.amb = real.amb; this._an = real._an; this._as = real._as;
      oc.startRendering().then((b) => {
        const d = b.getChannelData(0), out = this.ctx.createBuffer(1, L, sr), o = out.getChannelData(0);
        o.set(d.subarray(0, L));
        for (let i = 0; i < tail; i++) o[i] += d[L + i]; // the echo tail wraps round to the start: no seam
        this.mapLoop = out; this._loopFail = false;
      }).catch(() => {}).finally(() => { this._loopBusy = false; });
    } catch (e) { this.ctx = real.ctx; this.amb = real.amb; this._an = real._an; this._as = real._as; this._loopBusy = false; }
  }
  updateAmbient() {
    if (!this.ctx) return;
    if (!this.mapLoop) this.buildMapLoop();
    const mapOn = this.ambOn && this.ambMode !== 'story';
    if (this.mapLoop) {
      if (!this.loopG) { this.loopG = this.ctx.createGain(); this.loopG.gain.value = 0; this.loopG.connect(this.master); }
      if (mapOn && !this.loopSrc) {
        const s = this.ctx.createBufferSource(); s.buffer = this.mapLoop; s.loop = true; s.connect(this.loopG); s.start(); this.loopSrc = s;
      }
      if (this._loopWas !== mapOn) { this._loopWas = mapOn; this.loopG.gain.setTargetAtTime(mapOn ? 0.75 : 0, this.t, mapOn ? 0.6 : 0.3); }
    }
    if (!this.ambOn) return;
    if (this.ambMode === 'story') { this.updateStory(); return; }
    if (this.mapLoop || this._loopBusy) return; // the loop is ready or about to be: no live notes
    if (this._an < this.t) this._an = this.t + 0.05; // a stalled frame: skip the missed beats, never fire them in a burst
    this.scheduleMap();
  }
  scheduleMap(count) {
    const step = 60 / 104 / 2;
    const N = (m) => 261.63 * Math.pow(2, m / 12); // semitones from C4
    const chords = [[0, 4, 7, 12], [7, 11, 14, 19], [9, 12, 16, 21], [5, 9, 12, 17]];
    const arp = [0, 1, 2, 3, 2, 1, 2, 3];
    // hook over two bars (null = rest), played on bars 1-2 and answered on bars 3-4
    const hookA = [16, null, 19, 21, null, 19, 16, 14, 12, null, 14, 16, null, 19, null, null];
    const hookB = [21, null, 19, 16, null, 14, 12, 14, 16, null, null, 12, null, null, null, null];
    while (count ? this._as < count : this._an < this.t + 0.4) {
      const s = this._as, when = this._an - this.t, bar = Math.floor(s / 8) % 4, ch = chords[bar], i = s % 8;
      const bass = ch[0] - 24;
      if (i === 0 || i === 4) this.pluck(N(bass), when, 0.11, 0.35, 'sine');
      if (i === 3 || i === 6) this.pluck(N(bass + 7), when, 0.07, 0.25, 'sine');
      this.pluck(N(ch[arp[i]]), when, 0.028, 0.3);
      const phrase = Math.floor(s / 32) % 2, hk = (phrase ? hookB : hookA)[s % 16];
      if (hk != null && Math.floor(s / 16) % 2 === 0) this.pluck(N(hk), when, 0.05, 0.5);
      this.noise(0.04, { vol: i % 2 ? 0.022 : 0.012, f: 8000, q: 1, type: 'highpass', when, dest: this.amb });
      if (i === 2 || i === 6) this.noise(0.08, { vol: 0.025, f: 1500, q: 1.2, type: 'bandpass', when, dest: this.amb });
      this._as++; this._an += step;
    }
  }
  // A light, original tropical loop: pentatonic marimba-like plucks over a bass and shaker.
  setMusic(on) { this.musicOn = on; if (!this.ctx) return; this.music.gain.setTargetAtTime(on ? (this.trackBuf ? 0.55 : 0.5) : 0, this.t, 0.4); if (on && this._next < this.t) this._next = this.t + 0.1; this.ensureTrack(); }
  // Saar's Suno track: a 16-bar seamless loop (loop points on the beat grid, with padding around them)
  setTrackData(buf, loopStart, loopLen) { this.trackData = buf; this.loopStart = loopStart; this.loopLen = loopLen; this.decodeTrack(); }
  decodeTrack() {
    if (!this.ctx || !this.trackData || this.trackBuf || this._tdec) return;
    this._tdec = true;
    this.ctx.decodeAudioData(this.trackData.slice(0)).then((b) => { this.trackBuf = b; this.ensureTrack(); }).catch(() => {}).finally(() => { this._tdec = false; });
  }
  ensureTrack() {
    if (!this.ctx || !this.trackBuf || this.trackSrc || !this.musicOn) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.trackBuf; s.loop = true;
    s.loopStart = this.loopStart; s.loopEnd = this.loopStart + this.loopLen;
    s.connect(this.music); s.start(0, this.loopStart); this.trackSrc = s;
  }
  updateMusic() {
    if (!this.ctx || !this.musicOn) return;
    if (this.trackBuf) { // real track: tempo follows the tuk-tuk, gently (max +10%)
      if (this.trackSrc) this.trackSrc.playbackRate.setTargetAtTime(Math.min(1.1, this.musicRate || 1), this.t, 0.5);
      else this.ensureTrack();
      return;
    }
    if (this._next < this.t) this._next = this.t + 0.05;
    const spb = 60 / 112 / 2 / (this.musicRate || 1); // eighth notes, tempo follows the tuk-tuk's speed
    const scale = [0, 2, 4, 7, 9, 12, 14, 16];
    const mel = [5, 3, 4, 2, 3, 1, 2, 0, 5, 4, 6, 4, 3, 2, 1, 2];
    const bass = [0, 0, 7, 7, 5, 5, 4, 2];
    while (this._next < this.t + 0.25) {
      const s = this._step;
      const when = this._next - this.t;
      if (s % 2 === 0 || Math.random() < 0.3) {
        const n = scale[mel[(s >> 0) % mel.length] % scale.length];
        this.tone(523 * Math.pow(2, n / 12), 0.22, { type: 'triangle', vol: 0.07, when, dest: this.music });
        this.tone(1046 * Math.pow(2, n / 12), 0.08, { type: 'sine', vol: 0.025, when, dest: this.music });
      }
      if (s % 4 === 0) this.tone(130.8 * Math.pow(2, bass[(s >> 2) % bass.length] / 12), 0.35, { type: 'sine', vol: 0.16, when, dest: this.music });
      this.noise(0.05, { vol: s % 2 ? 0.03 : 0.05, f: 7000, q: 1, type: 'highpass', when, dest: this.music });
      this._step++; this._next += spb;
    }
  }
}
