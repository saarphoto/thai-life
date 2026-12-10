# Full progression simulation of THAI LIFE's meta-game, using the game's own formulas (meta.js)
# and per-ride money measured by skill bots in the real game (simbot.mjs, Dec 2026).
import math, random, json, sys

CITIES = [  # id, f, level, travel baht, travel stars
    ('bkk', 1, 1, 0, 0), ('cnx', 1.7, 6, 180000, 18), ('hkt', 2.9, 13, 1600000, 38),
    ('usm', 4.9, 20, 6000000, 55), ('kpg', 8.4, 26, 14000000, 70), ('pty', 14, 32, 30000000, 90)]
BIZ = {'shake': ([10000, 25000, 60000, 140000], [1000, 2200, 4800, 10000], [2, 20, 60, 240]),
       'massage': ([30000, 75000, 170000, 380000], [2500, 5500, 11500, 24000], [10, 45, 120, 360]),
       'stay': ([60000, 150000, 350000, 800000], [4500, 10000, 22000, 48000], [20, 90, 240, 720]),
       'attr': ([50000, 120000, 280000, 600000], [3500, 8000, 18000, 38000], [15, 60, 180, 480])}
CAP_H = 6
UPG = [[6000, 12000, 24000, 45000, 80000], [8000, 16000, 30000, 55000, 90000], [7000, 14000, 28000, 50000, 85000]]
GOALS = [(150, 3), (400, 6), (250, 5), (600, 10)]
NR = 13

def cost(f, k, lv): return round(BIZ[k][0][lv - 1] * f ** 1.2 / 500) * 500
def rate(f, k, lv): return round(BIZ[k][1][lv - 1] * 0.5 * f ** 0.3 / 10) * 10 if lv else 0
def xp_for(l): return round(80 * l ** 1.5 / 10) * 10

# measured ride money at price factor 1 (avg over street + water bots), and how a player of each kind improves
TIERS = {
    'weak':   dict(base0=2500, base1=11000, learn=80, finish0=0.0, finish1=0.35, rider=0.12, gold=0.0, sessions=[10, 20], rides=3),
    'avg':    dict(base0=9000, base1=22000, learn=60, finish0=0.15, finish1=0.6, rider=0.35, gold=0.15, sessions=[9, 14, 21], rides=4),
    'strong': dict(base0=30000, base1=48000, learn=40, finish0=0.7, finish1=0.95, rider=0.6, gold=0.6, sessions=[8, 12, 16, 20, 23], rides=5),
}

def sim(tier, days=90, seed=1):
    R = random.Random(seed); T = TIERS[tier]
    w, xp, lvl, stars, rides = 0, 0, 1, 5, 0
    city = 0; cs = {0: dict(b={k: [0, 0, 0] for k in BIZ}, goal=[0] * 4, rd=0, full=0)}  # biz: lv, last collect time (h), build end (h)
    upl = [0, 0, 0]; arrive = {0: 0.0}; log = []
    def add_xp(n):
        nonlocal xp, lvl, stars
        xp += n
        while xp >= xp_for(lvl): xp -= xp_for(lvl); lvl += 1; stars += 3
    def goal(ci, i):
        nonlocal stars
        c = cs[ci]
        if not c['goal'][i]: c['goal'][i] = 1; stars += GOALS[i][1]; add_xp(GOALS[i][0])
    def collect(ci, now):
        nonlocal w
        f = CITIES[ci][1]
        for k, b in cs[ci]['b'].items():
            if b[0] and now >= b[2]:
                h = min(CAP_H, now - max(b[1], b[2])); w += int(h * rate(f, k, b[0])); b[1] = now
    for day in range(days):
        gift_done = False
        for hr in T['sessions']:
            now = day * 24 + hr
            for ci in cs:  # collect where you are; other cities once a day (morning session)
                if ci == city or hr == T['sessions'][0]: collect(ci, now)
            if rides > 0 and not gift_done: w += 5000 * lvl; stars += 5; gift_done = True
            for ri in range(T['rides']):
                now = day * 24 + hr + ri * 0.05
                f = CITIES[city][1]; k = min(1, rides / T['learn'])
                base = T['base0'] + (T['base1'] - T['base0']) * k
                fin = R.random() < T['finish0'] + (T['finish1'] - T['finish0']) * k
                earn = base * f * R.uniform(0.6, 1.4) * (1.25 if fin else 1)
                tip = 5500 * f if R.random() < T['rider'] else 0
                c = cs[city]
                if tip and c['rd'] < NR and R.random() < max(0.25, 1 - c['rd'] / NR): c['rd'] += 1
                if c['rd'] >= NR: goal(city, 3)
                gold = R.random() < T['gold'] * k
                st = (1 if fin else 0) + (1 if tip else 0) + (1 if fin and R.random() < 0.6 else 0)
                stars += st + (5 if gold else 0)
                add_xp(50 + (100 if fin else 60) + st * 50)
                w += int(earn + tip); rides += 1
                if fin: goal(city, 0)
                if gold: goal(city, 2)
                # spend: cheapest business level first, then upgrades if they are small change
                saving = city + 1 < len(CITIES) and lvl >= CITIES[city + 1][2] and stars >= CITIES[city + 1][4]
                while not saving:
                    busy = any(bb[2] > now for cc2 in cs.values() for bb in cc2['b'].values())  # one builder for the whole game
                    if busy: break
                    opts = [(cost(f, kk, b[0] + 1), kk) for kk, b in c['b'].items() if b[0] < 4 and now >= b[2]]
                    opts.sort()
                    if not opts or w < opts[0][0]: break
                    cc, kk = opts[0]; b = c['b'][kk]; w -= cc; b[0] += 1; b[1] = now; b[2] = now + BIZ[kk][2][b[0] - 1] / 60; add_xp(max(10, round(cc / 250)))
                    if all(bb[0] > 0 for bb in c['b'].values()): goal(city, 1)
                for cc2 in cs.values():  # finish a nearly-done build with a star or two (1 star per 10 minutes left)
                    for bb in cc2['b'].values():
                        if bb[2] > now and math.ceil((bb[2] - now) * 6) <= 2 and stars >= 2: stars -= math.ceil((bb[2] - now) * 6); bb[1] = bb[2] = now
                for i in range(3):
                    if upl[i] < 5 and UPG[i][upl[i]] < 0.15 * w: w -= UPG[i][upl[i]]; upl[i] += 1
                if all(c['goal']) and c['rd'] >= NR and all(b[0] == 4 for b in c['b'].values()) and not c['full']: c['full'] = 1; stars += 20; add_xp(1000)
                # travel
                if city + 1 < len(CITIES):
                    _, nf, nl, nb, ns = CITIES[city + 1]
                    if lvl >= nl and w >= nb and stars >= ns:
                        w -= nb; city += 1; cs[city] = dict(b={k: [0, 0, 0] for k in BIZ}, goal=[0] * 4, rd=0, full=0); arrive[city] = (day, rides)
        if city == len(CITIES) - 1 and day > arrive[city][0] + 3: break
    return dict(arrive={CITIES[c][0]: v for c, v in arrive.items()}, lvl=lvl, wallet=w, rides=rides)

if __name__ == '__main__':
    out = {}
    for t in TIERS:
        rs = [sim(t, seed=s) for s in range(20)]
        row = {}
        for c in [x[0] for x in CITIES[1:]]:
            got = [r['arrive'][c] for r in rs if c in r['arrive']]
            row[c] = (round(sum(g[0] for g in got) / len(got), 1), round(sum(g[1] for g in got) / len(got)), len(got)) if got else None
        out[t] = row
    print(json.dumps(out, ensure_ascii=False, indent=1))
