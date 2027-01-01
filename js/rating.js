// Turns a raw score into a mark out of 10. 5 is a regular ranked player, 9 is a Champion.
// There is no real player data behind this yet. Each target below is worked out from a plain assumption
// about how fast and how steady each kind of player is, so it can be replaced when real scores exist.
import { RECOIL_DIST } from './drills.js';
import { GUNS, draw, kicks } from './guns.js';

export const RANKS = [[9, 'Champion'], [8, 'Diamond'], [6.9, 'Emerald'], [5.8, 'Platinum'], [4.6, 'Gold'], [3.4, 'Silver'], [2, 'Bronze'], [0, 'Copper']];
const DEG = 180 / Math.PI;

// ---- click drills: time per target grows with distance and shrinks with target size (Fitts' law) ----
const PACE = { regular: { base: 0.27, slope: 0.15, acc: 0.82 }, champion: { base: 0.165, slope: 0.09, acc: 0.95 } };
const clicks = ({ r, dist, away, secs }, l) => (p) => { const size = 2 * Math.atan(r[l] / dist) * DEG, took = p.base + p.slope * Math.log2(away / size + 1); return (secs / took) * 100 * (0.4 + 0.6 * p.acc); };
const CLICK = { flick: { r: [0.5, 0.36, 0.24], dist: 11, away: 24, secs: 60 }, micro: { r: [0.2, 0.145, 0.1], dist: 11, away: 4, secs: 45 }, switch: { r: [0.46, 0.34, 0.24], dist: 11, away: 15, secs: 60 }, scoped: { r: [0.17, 0.12, 0.08], dist: 14, away: 6, secs: 45 } };

// ---- drills with set scores per level: [regular, champion] ------------------------------------------
const perMinute = (live, pause, took, caught, head, miss) => (60 / (pause + caught * took + (1 - caught) * live)) * (caught * (head * 220 + (1 - head) * 90) - miss * 15);
const holdMinute = (cross, caught, head, early) => (60 / (2.1 + cross * (1 - caught / 2))) * caught * (head * 200 + (1 - head) * 120) - early * 40;
const peekMinute = (cycle, shot, head) => (60 / cycle) * ((1 - shot) * (head * 200 + (1 - head) * 120) - shot * 120);
const FIXED = {
  tracking: [[5500, 9300], [4200, 8500], [2800, 7300]],
  headlevel: [[perMinute(2.2, 1.05, 0.85, 0.92, 0.45, 0.4), perMinute(2.2, 1.05, 0.55, 0.99, 0.8, 0.1)], [perMinute(1.5, 1.05, 0.8, 0.78, 0.42, 0.5), perMinute(1.5, 1.05, 0.52, 0.97, 0.78, 0.12)], [perMinute(1.05, 1.05, 0.72, 0.58, 0.38, 0.5), perMinute(1.05, 1.05, 0.5, 0.92, 0.75, 0.15)]],
  hold: [[holdMinute(1.2, 0.8, 0.45, 1.5), holdMinute(1.2, 0.98, 0.8, 0.3)], [holdMinute(0.82, 0.6, 0.4, 1.5), holdMinute(0.82, 0.93, 0.75, 0.3)], [holdMinute(0.62, 0.42, 0.35, 2), holdMinute(0.62, 0.84, 0.7, 0.5)]],
  peek: [[peekMinute(2.0, 0.12, 0.5), peekMinute(1.55, 0.01, 0.85)], [peekMinute(1.95, 0.25, 0.45), peekMinute(1.5, 0.05, 0.82)], [peekMinute(1.85, 0.4, 0.42), peekMinute(1.45, 0.12, 0.78)]],
  reaction: [[3200, 4250], [3200, 4250], [3200, 4250]], // 280 ms and 175 ms, mouse and monitor delay included
};

// ---- recoil: let a pretend player fight this gun's kick, so hard guns get fairer targets -------------
const HANDS = { regular: { learned: 0.88, fix: 3.2, delay: 0.22, shake: 1.6, line: 0.45 }, champion: { learned: 0.97, fix: 4.5, delay: 0.16, shake: 0.9, line: 0.2 } };
function sprayScore(setup, l, p) {
  let seed = 11; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), bell = () => Math.sqrt(-2 * Math.log(rng())) * Math.cos(6.2832 * rng());
  const gun = GUNS[setup.gun], list = kicks(gun, setup), gap = 60 / gun.rpm, lag = Math.round(p.delay / gap), dist = RECOIL_DIST[l], deg = (m) => (m / dist) * DEG, runs = 80; let pts = 0;
  for (let i = 0; i < runs; i++) {
    let x = bell() * p.line, y = bell() * p.line; const past = [];
    list.forEach((k, n) => {
      pts += Math.hypot(x / 0.105, y / 0.14) < deg(1) ? 30 : Math.abs(x) < deg(0.22) && y < deg(-0.1) && y > deg(-1.5) ? 10 : 0;
      past.push([x, y]); const seen = past[n - lag] ?? [0, 0], wob = p.shake * Math.sqrt(gap);
      x += draw(k, n, rng()) - k.mean * p.learned - seen[0] * p.fix * gap + bell() * wob; y += k.up * (1 - p.learned) - seen[1] * p.fix * gap + bell() * wob;
    });
  }
  return ((pts / runs) * 45) / (gun.mag * gap + 1.35);
}

const cache = new Map();
/** What a regular player and a Champion should score on this drill. */
export function targets(id, l, setup) {
  const key = [id, l, setup?.gun, setup?.barrel, setup?.grip].join(); if (cache.has(key)) return cache.get(key);
  const out = id === 'recoil' ? [sprayScore(setup, l, HANDS.regular), sprayScore(setup, l, HANDS.champion)] : CLICK[id] ? [clicks(CLICK[id], l)(PACE.regular), clicks(CLICK[id], l)(PACE.champion)] : FIXED[id][l];
  const champion = out[1] * (['headlevel', 'hold', 'peek'].includes(id) ? 1.06 : 1);
  const t = { regular: Math.round(out[0] / 10) * 10, champion: Math.round(champion / 10) * 10 }; cache.set(key, t); return t;
}
/** Small levels cannot prove a big rank. Easy stops at the top of Platinum, Medium at the top of Diamond, and only Hard goes all the way. */
export const CAPS = [6.8, 8.9, 10];
/** Each step towards Champion is longer than the one before it. */
const CLIMB = 1.5;
export const rankOf = (mark) => RANKS.find(([from]) => mark >= from)[1];
/** { mark: 0 to 10, rank, capped, top: the score that fills this level's bar, regular, champion } */
export function rate(id, l, score, setup) {
  const t = targets(id, l, setup), x = (score - t.regular) / (t.champion - t.regular), m = x <= 0 ? (5 * score) / t.regular : x <= 1 ? 5 + 4 * x ** CLIMB : 9 + 4 * (x - 1);
  const mark = Math.round(Math.max(0, Math.min(CAPS[l], m)) * 10) / 10; return { mark, rank: rankOf(mark), capped: m >= CAPS[l] && l < 2, top: l < 2 ? Math.round((t.regular + (t.champion - t.regular) * ((CAPS[l] - 5) / 4) ** (1 / CLIMB)) / 10) * 10 : t.champion, ...t };
}
