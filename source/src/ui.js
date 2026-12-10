// DOM HUD and overlays. Gameplay never waits on the DOM; everything here is cosmetic state.
import * as THREE from 'three';
import { POWER_DUR } from './game.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.floor(n).toLocaleString('en-US');
const HEART_SVG = '<svg viewBox="0 0 32 30" aria-hidden="true"><path d="M16 29 C 9 23 1 17 1 9.5 C 1 4.5 5 1 9.5 1 C 12.5 1 14.8 2.6 16 5 C 17.2 2.6 19.5 1 22.5 1 C 27 1 31 4.5 31 9.5 C 31 17 23 23 16 29 Z"/><path class="shine" d="M7 6.5 C 8.5 5 10.5 4.8 12 5.6" fill="none" stroke-width="2.2" stroke-linecap="round"/></svg>';
const ICONS = {
  magnet: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="14" rx="3" fill="#fff"/><rect x="9" y="11" width="6" height="6" rx="1" fill="#1fae5b"/><rect x="10" y="1" width="4" height="4" rx="1.5" fill="#1f4fd1"/></svg>',
  turbo: '<svg viewBox="0 0 24 24"><path d="M6 8h12l-2 13H8z" fill="#ffb020"/><path d="M6 8a6 4 0 0 1 12 0z" fill="#fff7e0"/><path d="M13 8l3-6" stroke="#ff4fa3" stroke-width="2"/></svg>',
  multiplier: '<svg viewBox="0 0 24 24"><ellipse cx="11" cy="13" rx="7" ry="5.5" fill="#ffc928"/><circle cx="17" cy="10" r="3.6" fill="#ffc928"/><path d="M20 11q2 3 0 6" stroke="#ffc928" stroke-width="2" fill="none"/><text x="5" y="16" font-size="7" font-weight="700" fill="#7a4a00">x2</text></svg>',
  songkran: '<svg viewBox="0 0 24 24"><rect x="3" y="9" width="14" height="5" rx="2" fill="#ff4fa3"/><circle cx="9" cy="7" r="3" fill="#29a3ff"/><rect x="16" y="10" width="6" height="2" fill="#ffc928"/><rect x="5" y="13" width="3" height="6" rx="1" fill="#3ccf6e"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21C5 15 2 11.5 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 3.5-3 7-10 13z" fill="#ff4f7a"/></svg>',
  sticky: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="16" rx="9" ry="4" fill="#fff"/><path d="M5 12q7-7 14 0q-7 4-14 0z" fill="#ffc928"/></svg>',
  ticket: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2" fill="#14c1b8"/><path d="M8 9l2 3-2 3M13 9h4M13 15h4" stroke="#fff" stroke-width="1.6" fill="none"/></svg>',
  chayen: '<svg viewBox="0 0 24 24"><path d="M6 5h12l-2 16H8z" fill="#ff9a3c"/><circle cx="6" cy="4" r="2.4" fill="#ffd23f"/><circle cx="19" cy="7" r="2" fill="#ffd23f"/></svg>',
  brake: '<svg viewBox="0 0 24 24"><rect x="5" y="2" width="14" height="3" rx="1" fill="#8a4b22"/><rect x="5" y="19" width="14" height="3" rx="1" fill="#8a4b22"/><path d="M7 5h10l-5 7 5 7H7l5-7z" fill="#dff4ff"/><path d="M9 19l3-4 3 4z" fill="#ffc928"/></svg>',
  kite: '<svg viewBox="0 0 24 24"><path d="M12 1l7 9-7 10-7-10z" fill="#e8343b"/><path d="M12 1l7 9h-7z" fill="#ffc928"/><path d="M12 20l-7-10h7z" fill="#1f4fd1"/><path d="M12 20q2 2 0 3" stroke="#fff" fill="none"/></svg>',
  fly: '<svg viewBox="0 0 24 24"><path d="M12 1l7 9-7 10-7-10z" fill="#e8343b"/><path d="M12 1l7 9h-7z" fill="#ffc928"/><path d="M12 20l-7-10h7z" fill="#1f4fd1"/></svg>',
  mystery: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="3" fill="#9b4dff"/><rect x="10.5" y="4" width="3" height="17" fill="#ffc928"/><text x="12" y="17" font-size="11" font-weight="700" fill="#fff" text-anchor="middle">?</text></svg>',
  letter: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffc928" stroke="#c98a00" stroke-width="2"/><text x="12" y="16.5" font-size="12" font-weight="800" fill="#0b2a6b" text-anchor="middle" font-family="Rubik">ס</text></svg>',
  shield: '<svg viewBox="0 0 24 24"><circle cx="12" cy="14" r="7" fill="#d9c38a"/><path d="M9 7l3-5 3 5z" fill="#d9c38a"/><path d="M8 8h8" stroke="#7a3e1d" stroke-width="2"/></svg>',
};

const POW_NAMES = { magnet: 'מגנט', turbo: 'טורבו', multiplier: 'כסף כפול', songkran: 'מגן מים', shield: 'מגן', fly: 'עפיפון' };

export class UI {
  constructor(camera) {
    this.camera = camera;
    this.hintT = 0;
    this.hearts = $('hearts');
    this.hearts.innerHTML = [0, 1, 2].map(() => `<span class="heart">${HEART_SVG}</span>`).join('');
    this.lastEarn = -1; this.lastDist = -1; this.lastPow = '';
    this.v = new THREE.Vector3();
  }
  show(id) { for (const o of document.querySelectorAll('.overlay')) o.classList.toggle('on', o.id === id); document.body.dataset.screen = id || 'play'; }
  setMaxHearts(m) { if (this.hearts.children.length !== m) this.hearts.innerHTML = Array.from({ length: m }, () => `<span class="heart">${HEART_SVG}</span>`).join(''); }
  setHearts(n, hurt, heal) {
    [...this.hearts.children].forEach((h, i) => {
      h.classList.toggle('empty', i >= n);
      if (hurt && i === n) { h.classList.remove('pop'); void h.offsetWidth; h.classList.add('lost'); setTimeout(() => h.classList.remove('lost'), 600); }
      if (heal && i === n - 1) { h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop'); }
    });
  }
  setEarnings(v) {
    const st = this.moneyStep || 10; v = Math.floor(v / st) * st; // the counter only flips on round numbers
    if (v === this.lastEarn) return;
    this.lastEarn = v;
    $('earn').textContent = fmt(v);
    const b = $('earnBox'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
  }
  setStage(n, name, frac) {
    const pct = Math.min(99, Math.floor(frac * 100));
    if (pct === this.lastPct && n === this.lastStage && name === this.lastName) return;
    this.lastPct = pct; this.lastStage = n; this.lastName = name;
    $('goalFill').style.width = (frac * 100).toFixed(1) + '%';
    $('stageNo').textContent = 'שלב 1';
    $('stageName').textContent = name;
    $('stagePct').textContent = pct + '%';
  }
  speedBanner(tier) {
    const b = $('stageBanner');
    $('sbNo').textContent = 'מהר יותר!';
    $('sbName').textContent = ['', 'מהירות 2', 'מהירות 3', 'מהירות מקסימלית!'][tier] || 'מהר יותר!';
    $('sbSub').textContent = tier >= 3 ? 'כמעט בקו הסיום' : 'שים עין על הרווחים בין המכשולים';
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
  }
  stageBanner(n, name, bonus) {
    const b = $('stageBanner');
    $('sbNo').textContent = 'שלב ' + n;
    $('sbName').textContent = name;
    $('sbSub').textContent = `מהר יותר! בונוס שלב +${bonus} ฿`;
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
  }
  setDistance(m) {
    const d = Math.floor(m);
    if (d === this.lastDist) return;
    this.lastDist = d; $('dist').textContent = fmt(d) + ' מ׳';
  }
  setPowers(g) {
    const list = [];
    for (const k of ['magnet', 'turbo', 'multiplier', 'songkran', 'fly']) if (g.power[k] > 0) list.push([k, Math.min(1, g.power[k] / POWER_DUR[k]), Math.ceil(g.power[k])]);
    if (g.shield) list.push(['shield', 1, '']);
    const key = list.map((l) => l[0] + l[2]).join('|');
    if (key !== this.lastPow) {
      this.lastPow = key;
      $('powers').innerHTML = list.map(([k, , s]) => `<div class="pow${s !== '' ? ' t' : ''}" data-k="${k}"><svg class="ring" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><circle class="arc" cx="20" cy="20" r="17"/></svg><span class="ico">${ICONS[k]}</span>${s !== '' ? `<b>${s}</b>` : ''}<em>${POW_NAMES[k]}</em></div>`).join('');
    }
    for (const el of $('powers').children) {
      const k = el.dataset.k; const f = k === 'shield' ? 1 : Math.min(1, g.power[k] / POWER_DUR[k]);
      el.querySelector('.arc').style.strokeDashoffset = (106.8 * (1 - f)).toFixed(1);
    }
  }
  setGold(g) {
    const el = $('gold'); if (!el) return;
    const n = Math.min(g.coinsCollected, g.goldTarget);
    const key = n + '|' + (g.goldDone ? 1 : 0) + (g.goldGot ? 1 : 0);
    if (key === this.lastGold) return; this.lastGold = key;
    $('goldTxt').textContent = g.goldGot ? '✓' : `${n}/${g.goldTarget}`;
    el.classList.toggle('ready', n >= g.goldTarget);
    el.classList.toggle('off', g.goldDone && !g.goldSpawned);
  }
  goldFx() {
    const d = $('goldFx');
    d.classList.remove('on'); void d.offsetWidth; d.classList.add('on');
    clearTimeout(this._gfx); this._gfx = setTimeout(() => d.classList.remove('on'), 2300);
    const f = $('flash'); f.className = ''; void f.offsetWidth; f.className = 'gold';
  }
  setMult(m, up) {
    const el = $('mult'); if (!el) return;
    el.textContent = 'x' + m; el.classList.toggle('on', m > 1);
    el.classList.remove('pop', 'drop'); void el.offsetWidth; el.classList.add(up ? 'pop' : 'drop');
    // a step up in the streak gets its own moment in the middle of the screen, short and above the road
    if (up && m > 1) {
      const d = document.createElement('div'); d.className = 'comboBig c' + m;
      d.innerHTML = `<b>קומבו <span dir="ltr">x${m}</span></b><small>${m === 5 ? 'מקסימום! כל מטבע שווה פי 5' : `כל מטבע שווה פי ${m}`}</small>`;
      (document.getElementById('stage') || document.body).appendChild(d); setTimeout(() => d.remove(), 1500);
    }
  }
  setBrakes(n, flash) {
    const b = $('brakeBtn'); if (!b) return;
    b.querySelector('b').textContent = n;
    b.classList.toggle('empty', n <= 0);
    if (flash) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); }
  }
  explainCard(kind, title, sub, color) {
    const d = $('explain');
    d.style.setProperty('--c', color);
    d.innerHTML = `<div class="ex"><span class="pi">${ICONS[kind] || ''}</span><b>${title}</b><i>${sub}</i><small>הקש כדי להמשיך</small></div>`;
    d.classList.add('on');
  }
  hideExplain() { $('explain').classList.remove('on'); }
  powerCard(kind, title, sub, color) {
    const d = $('pcard');
    d.style.setProperty('--c', color);
    d.innerHTML = `<span class="pi">${ICONS[kind] || ''}</span><span class="pt"><b>${title}</b>${sub ? `<i>${sub}</i>` : ''}</span>`;
    d.classList.remove('on'); void d.offsetWidth; d.classList.add('on');
  }
  showHint(text, dur) { const h = $('hint'); h.textContent = text; h.classList.add('on'); this.hintT = dur; }
  hideHint() { $('hint').classList.remove('on'); this.hintT = 0; }
  popupWorld(text, x, y, z, color, small) {
    this.v.set(x, y, z).project(this.camera);
    const stage = $('stage');
    const px = (this.v.x * 0.5 + 0.5) * stage.clientWidth, py = (-this.v.y * 0.5 + 0.5) * stage.clientHeight;
    this.popup(text, px, py, color, small);
  }
  popup(text, px, py, color, small) {
    const layer = $('popups');
    if (layer.children.length > 14) layer.firstChild.remove();
    const d = document.createElement('div');
    d.className = 'pop-txt' + (small ? ' small' : '');
    d.textContent = text; d.style.left = px + 'px'; d.style.top = py + 'px'; d.style.color = color;
    layer.appendChild(d);
    setTimeout(() => d.remove(), 950);
  }
  popupScreen(text, color) {
    const d = $('banner'); d.textContent = text; d.style.color = color;
    d.classList.remove('on'); void d.offsetWidth; d.classList.add('on');
  }
  flashDamage() { const f = $('flash'); f.className = ''; void f.offsetWidth; f.className = 'hurt'; }
  flashHeal() { const f = $('flash'); f.className = ''; void f.offsetWidth; f.className = 'heal'; }
  update(dt) {
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) this.hideHint(); }
  }
  showStart(save) {
    $('startWallet').textContent = fmt(save.wallet);
    $('startBest').textContent = fmt(save.bestDist) + ' מ׳';
    this.show('start');
  }
  showPause(g) {
    $('pauseLoss').textContent = g.earnings > 0 ? `התחלה מחדש תמחק את ${fmt(g.earnings)} ฿ של הסיבוב הזה (הכסף נשמר רק בסוף סיבוב).` : 'התחלה מחדש פותחת סיבוב חדש.';
    this.show('pause');
  }
  showGameOver(g) {
    const street = g.stageName(), mi = g.metaInfo || {};
    $('oEarn').textContent = fmt(g.earnings) + ' ฿';
    // one short, clear card: what you earned, what the passenger thought, how far you got and the next thing to buy
    $('oStage').innerHTML = (g.won ? `בונוס סיום +${fmt(g.finishBonus)} ฿` : `הגעת עד ${Math.min(99, Math.floor(g.dist / g.stageLen * 100))}% מהמסלול`)
      + (g.extras || []).filter((e) => !(e.rider && g.riderWin) && (e.amount > 0 || e.loss)).map((e) => `<div class="extras">${e.label}${e.amount ? ' +' + fmt(e.amount) + ' ฿' : ''}</div>`).join('');
    $('oTitle').textContent = g.won ? `סיימת את ${street}!` : ''; $('oTitle').hidden = !g.won;
    const st = g.rideStars != null ? g.rideStars : g.won ? g.hearts : -1;
    $('oStars').innerHTML = st > 0 ? [1, 2, 3].map((i) => `<span class="${i <= st ? 'on' : ''}">★</span>`).join('') : '';
    // only a real earnings record gets the ribbon (the card no longer shows distance, so a distance record means nothing here)
    $('oRecord').hidden = !(g.newRunRecord && g.earnings > 0);
    $('oRecord').textContent = 'שיא רווחים חדש!';
    const ng = g.nearGoal && g.nearGoal();
    if (ng) {
      $('oGoal').className = 'near' + (ng.ready ? ' ready' : '');
      $('oGoal').innerHTML = `<span class="ni">${ng.icon}</span><span class="nt"><b>${ng.head}</b><small>${ng.txt}</small>${ng.act ? '' : `<i><u style="width:${Math.round(ng.frac * 100)}%"></u></i>`}</span>${ng.act ? `<span class="ncta">${ng.cta}<svg viewBox="0 0 16 16"><path d="M10 3L5 8l5 5" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span>` : ''}`;
      // a goal you can act on right now is a button: it goes straight to buying that business (or to the map for the next trip)
      $('oGoal').classList.toggle('act', !!ng.act);
      $('oGoal').onclick = ng.act ? () => { if (this.onGoal) this.onGoal(ng.act); } : null;
    } else { $('oGoal').className = 'note'; $('oGoal').onclick = null; $('oGoal').textContent = mi.next || ''; }
    $('againBtn').textContent = `${mi.veh || '🛺'} נסיעה נוספת`;
    const card = () => {
      this.show('over');
      // the round's earnings and the wallet roll up into place: a short climb, not a count from zero
      this.rollUp($('oEarn'), g.earnings, ' ฿', 0.3, 1.3);
      setTimeout(() => $('againBtn').focus({ preventScroll: true }), 50);
    };
    // the passenger's verdict sits at the top of the same card: one screen, with the way back to the map always there
    const w = g.riderWin, rb = $('oRider');
    rb.hidden = !w;
    if (w) {
      rb.className = w.fail ? 'fail' : '';
      const tip = w.fail
        ? (w.tip > 0 ? `רק טיפ חלקי: +${fmt(w.tip)} ฿` : `הטיפ שהפסדת: <s>${fmt(w.lost)} ฿</s>`)
        : (w.tip > 0 ? `טיפ: +${fmt(w.tip)} ฿` : '');
      rb.innerHTML = `${w.face}<span class="rt"><span class="rtag">${w.fail ? '❌ נכשלת' : '✅ הצלחת!'}</span><span class="rn">${w.name} ${w.happy}</span>${w.why ? `<span class="rw">${w.why}</span>` : ''}${tip ? `<span class="rtip">${tip}</span>` : ''}</span>`;
      if (this.sound && !w.fail) this.sound.bigCoin && this.sound.bigCoin();
    }
    card();
    if (this.onNextRider) this.onNextRider($('oNext'), rb);
    this.fitOver();
  }
  // the end card always fits the phone: on a short screen the whole card shrinks a little instead of being cut at the top and bottom
  fitOver() {
    const ov = $('over'), cd = ov && ov.querySelector('.card'); if (!cd) return;
    const fit = () => {
      // shrink the card with 'scale' (layout untouched), and widen its layout by the same amount, so the
      // text keeps its line breaks and the card looks like the full one, just a bit smaller
      const cs = getComputedStyle(ov);
      const avail = ov.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 6;
      const aw = ov.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      cd.style.scale = ''; cd.style.width = ''; cd.style.maxWidth = ''; cd.style.flexShrink = '';
      if (cd.offsetHeight <= avail || avail < 200) return;
      cd.style.flexShrink = '0'; const base = Math.min(aw, 360); let k = Math.max(0.62, avail / cd.offsetHeight);
      for (let i = 0; i < 6; i++) { // a wider layout is shorter: settle on the biggest size that fits
        const w = base / k; cd.style.width = w + 'px'; cd.style.maxWidth = w + 'px';
        const kn = Math.max(0.62, Math.min(1, (avail / cd.offsetHeight) * 0.995));
        if (Math.abs(kn - k) < 0.01) { k = Math.min(k, kn); break; } k = (k + kn) / 2;
      }
      const w = base / k; cd.style.width = w + 'px'; cd.style.maxWidth = w + 'px'; cd.style.scale = String(k);
    };
    fit(); requestAnimationFrame(fit); setTimeout(fit, 350); // again once the passenger row and fonts are in
    if (!this._fitBound) { this._fitBound = true; window.addEventListener('resize', () => { if (ov.classList.contains('on') || ov.offsetParent) fit(); }); }
  }
  // count a number up to its value (from `from` x value), ease-out, after `delay` seconds
  rollUp(el, v, suf, from, dur, delay = 0, pre = '') {
    if (!el || !(v > 0)) return;
    const t0 = performance.now() + delay * 1000, a = Math.round(v * from);
    el.textContent = pre + fmt(a) + suf; el.classList.remove('rolled');
    const tick = (now) => {
      const k = Math.min(1, Math.max(0, (now - t0) / (dur * 1000))), e = 1 - Math.pow(1 - k, 3);
      el.textContent = pre + fmt(Math.round(a + (v - a) * e)) + suf;
      if (k < 1) requestAnimationFrame(tick); else { el.classList.add('rolled'); }
    };
    requestAnimationFrame(tick);
  }
}
