// Swipe + keyboard input, turned into discrete actions: left, right, jump, brake, pause.
const THRESH = 32; // CSS px before a drag counts as a swipe

export class Input {
  constructor(el, onAction) {
    this.on = onAction;
    this.el = el;
    this.start = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a, .overlay')) return;
      this.start = { x: e.clientX, y: e.clientY, id: e.pointerId, used: false };
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    }, { passive: true });
    el.addEventListener('pointermove', (e) => {
      if (!this.start || e.pointerId !== this.start.id || this.start.used) return;
      const dx = e.clientX - this.start.x, dy = e.clientY - this.start.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < THRESH) return;
      if (Math.abs(dx) > Math.abs(dy)) this.on(dx > 0 ? 'right' : 'left');
      else this.on(dy < 0 ? 'jump' : 'brake');
      // one action per touch: lift the finger (or start a new touch) for the next lane change
      this.start.used = true;
    }, { passive: true });
    const end = (e) => { if (this.start && e.pointerId === this.start.id) this.start = null; };
    el.addEventListener('pointerup', end, { passive: true });
    el.addEventListener('pointercancel', end, { passive: true });
    // block page scroll / pinch zoom inside the game
    el.addEventListener('touchmove', (e) => { if (!e.target.closest('.overlay .scroll, .scroll')) e.preventDefault(); }, { passive: false });
    el.addEventListener('gesturestart', (e) => e.preventDefault());
    el.addEventListener('dblclick', (e) => e.preventDefault());

    const map = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'brake', KeyS: 'brake', KeyP: 'pause', Escape: 'pause' };
    window.addEventListener('keydown', (e) => {
      const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return; // typing in a field is not a game control
      const a = map[e.code];
      if (!a) { if (e.code === 'Enter') this.on('enter'); return; }
      e.preventDefault();
      if (e.repeat) return; // ignore auto-repeat
      this.on(a);
    });
  }
  clear() { this.start = null; }
}
