// Persistent wallet and records. localStorage when it works, in-memory otherwise.
const KEY = 'thaiLife.v1';
const mem = {};
const num = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

export function loadSave() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = mem[KEY] || null; }
  raw = raw && typeof raw === 'object' ? raw : {};
  return {
    wallet: num(raw.wallet),
    bestDist: num(raw.bestDist),
    bestRun: num(raw.bestRun),
    muted: raw.muted === true,
    runs: num(raw.runs),
    seen: Array.isArray(raw.seen) ? raw.seen.filter((x) => typeof x === 'string').slice(0, 30) : [],
    meta: raw.meta && typeof raw.meta === 'object' ? raw.meta : {},
  };
}
export function writeSave(s) {
  const data = { wallet: num(s.wallet), bestDist: num(s.bestDist), bestRun: num(s.bestRun), muted: !!s.muted, runs: num(s.runs), seen: Array.isArray(s.seen) ? s.seen : [], meta: s.meta || {} };
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { mem[KEY] = data; }
}
