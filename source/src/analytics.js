// Play measurement for the beta: what players do, kept on the device, and sent on to a shared store when the page has one.
// Sinks: the artifact database (signed-in Claude viewers only) and, later, any outside analytics added with addSink().
const KEY = 'thaiLife.stats';
const day = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let S = null;
const sinks = [];
let pushT = 0, pushTimer = 0;

function load() {
  if (S) return S;
  try { S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { S = null; }
  if (!S || typeof S !== 'object') S = { first: Date.now(), days: [], sessions: 0, rides: 0, street: 0, sea: 0, finished: 0, earned: 0, bestRide: 0, biz: 0, trips: 0, city: 'bkk', cities: ['bkk'], quitAt: {}, tut: 0 };
  return S;
}
function keep() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
function push(force) {
  if (!sinks.length) return;
  const wait = force ? 0 : Math.max(0, 15000 - (Date.now() - pushT));
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { pushT = Date.now(); const snap = summary(); for (const s of sinks) { try { s(snap); } catch (e) {} } }, wait);
}
export function summary() {
  const s = load(), days = s.days.length;
  return { ...s, v: 1, daysPlayed: days, returnedNextDay: days >= 2, lastSeen: Date.now() };
}
export function addSink(fn) { sinks.push(fn); push(true); }

export const track = {
  session() { const s = load(); s.sessions++; const d = day(); if (!s.days.includes(d)) s.days.push(d); if (s.days.length > 60) s.days.shift(); keep(); push(); },
  ride(g, route, city) {
    const s = load(); s.rides++; s[route === 'sea' ? 'sea' : 'street']++;
    if (g.won) s.finished++;
    s.earned += g.earnings || 0; s.bestRide = Math.max(s.bestRide, g.earnings || 0);
    // where rides end when the hearts run out: tells which part of the street is too hard
    if (!g.won) { const b = Math.min(9, Math.floor(((g.dist || 0) / (g.stageLen || 3800)) * 10)); s.quitAt[b] = (s.quitAt[b] || 0) + 1; }
    s.city = city; keep(); push();
  },
  biz() { const s = load(); s.biz++; keep(); push(); },
  trip(city) { const s = load(); s.trips++; s.city = city; if (!s.cities.includes(city)) s.cities.push(city); keep(); push(true); },
};

// the artifact database: one summary document per signed-in player, readable by the page's owner
export async function connectDb() {
  try {
    if (!window.claude || !window.claude.use) return false;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return false;
    const id = await user.id(); if (!id) return false;
    const ref = db.doc('players/' + id);
    addSink((snap) => ref.set(snap).catch(() => {}));
    return true;
  } catch (e) { return false; }
}
