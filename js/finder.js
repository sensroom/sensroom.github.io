// The 10-minute sensitivity finder: what gets tested, in which order, and how the answer is worked out.
import { clicker, tracker } from './drills.js';
import { cmHip } from './sens.js';

/** Seconds. The whole test is exactly ten minutes: warm-up, 10 tests far apart, then 8 close to the best one. */
export const PLAN = { warm: 33, gap: 3, block: { settle: 4, flick: 13, track: 11.5 - 1 / 6 }, one: 10, two: 8 };
const SPREAD = [0.56, 0.75, 1, 1.34, 1.8]; // round one, times the starting speed
const STEP = 0.35; // round two: how far each side of the best guess, in log cm. Closer than this and the difference drowns in luck.
const clampCm = (c) => Math.min(110, Math.max(12, c));
export const totalSeconds = () => { const b = PLAN.block, n = PLAN.one + PLAN.two; return Math.round(PLAN.warm + n * (b.settle + b.flick + b.track) + (n + 1) * PLAN.gap); };

/** Same vertical-to-horizontal balance as the player, at any distance per turn. */
export const settingsFor = (s, cm) => ({ ...s, mult: (s.mult * cmHip(s)) / cm });

function shuffle(a, rng) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/** One test: a few seconds to adjust, then flicks, then tracking. */
export function block(range, rng, t = PLAN.block) {
  const flick = () => clicker(range, rng, { r: 0.33, dist: 11, min: 8, max: 38 });
  let stage = 0, left = t.settle, d = flick(), f = null;
  return {
    step(dt) {
      left -= dt; d.step(dt); this.live = d.live; this.label = ['Get a feel for it', 'Flick', 'Track'][stage];
      if (left <= 0 && stage < 2) { stage++; range.clear(); if (stage === 1) { d = flick(); left = t.flick; } else { f = d.result(); d = tracker(range, rng, { speed: 3.4, r: 0.36 }); left = t.track; } }
    },
    shot(h) { return d.shot(h); },
    result() { const k = d.result(); return { flick: f?.bps ?? 0, track: k.on ?? 0, stats: [], score: 0 }; },
  };
}

/**
 * How much aim is lost u away from the best speed (u is in log cm). People lose aim quickly when the speed is too
 * fast and slowly when it is too slow, so each side has its own steepness. Far out it stops curving and runs straight.
 */
const lost = (u, fast, slow) => { const a = Math.abs(u), k = u < 0 ? fast : slow; return k * (a < 0.5 ? a * a : a - 0.25); };
const SLOPES = [0.06, 0.12, 0.22, 0.4, 0.7, 1.2, 2];
const USUAL = { cm: 42, spread: 0.6 }; // where most players end up; only matters when the rounds are too even to tell

/**
 * samples: [{ cm, flick, track, run }] in the order played. Tests from different days have different run numbers, and each
 * gets its own level and warm-up, so a good day is not mistaken for a good sensitivity. Tries every best speed and steepness, asks how well each explains
 * the rounds (allowing for steady improvement as you warm up), and averages them by how likely they are.
 */
export function analyse(samples) {
  const n = samples.length, avg = (k) => samples.reduce((s, r) => s + r[k], 0) / n, mf = avg('flick'), mt = avg('track');
  if (!mf || !mt) throw new Error('There were not enough hits to work out a result. Run the test again and shoot the targets.');
  const y = samples.map((r) => 0.55 * (r.flick / mf) + 0.45 * (r.track / mt)), x = samples.map((r) => Math.log(r.cm)), ids = [...new Set(samples.map((r) => r.run ?? 0))];
  const runs = ids.map((id) => samples.flatMap((r, i) => ((r.run ?? 0) === id ? [i] : []))), p = Array(n); // p is how warmed up you are, centered within each test
  for (const g of runs) { const w = g.map((_, k) => Math.log(k + 2)), m = w.reduce((a, b) => a + b) / g.length; g.forEach((i, k) => { p[i] = w[k] - m; }); }
  const lo = Math.min(...x), hi = Math.max(...x), from = Math.max(Math.log(12), lo - 0.2), to = Math.min(Math.log(110), hi + 0.2), N = 90, grid = [];
  const fit = (v, fast, slow) => { // best level and warm-up gain of each test for this guess, and what is left over
    let left = 0; const level = [], gain = [];
    for (const g of runs) {
      let m = 0, b = 0, pp = 0.5; for (const i of g) m += y[i] + lost(x[i] - v, fast, slow); m /= g.length;
      for (const i of g) { b += (y[i] + lost(x[i] - v, fast, slow) - m) * p[i]; pp += p[i] * p[i]; } b /= pp;
      for (const i of g) left += (y[i] + lost(x[i] - v, fast, slow) - m - b * p[i]) ** 2; left += b * b * 0.5; level.push(m); gain.push(b);
    }
    return { left, level, gain };
  };
  let top = { l: -Infinity };
  for (let i = 0; i <= N; i++) {
    const v = from + ((to - from) * i) / N, prior = -(((v - Math.log(USUAL.cm)) / USUAL.spread) ** 2) / 2;
    for (const fast of SLOPES) for (const slow of SLOPES) {
      if (slow > fast * 1.8) continue; const f = fit(v, fast, slow), l = prior - ((Math.log(fast / 0.5)) ** 2) / 2 - ((Math.log(slow / 0.3)) ** 2) / 2 - ((n + 3 - runs.length) / 2) * Math.log(f.left + 0.01); grid.push({ v, l, fast, slow, f }); if (l > top.l) top = grid.at(-1);
    }
  }
  let sum = 0; const by = new Map(); for (const g of grid) { const w = Math.exp(g.l - top.l); sum += w; by.set(g.v, (by.get(g.v) ?? 0) + w); }
  const vs = [...by]; const at = (q) => { let c = 0; for (const [v, w] of vs) { c += w / sum; if (c >= q) return v; } return vs.at(-1)[0]; };
  const best = vs.reduce((s, [v, w]) => s + v * w, 0) / sum, cm = Math.exp(best), low = Math.exp(at(0.1)), high = Math.exp(at(0.9)), spread = Math.log(high / low);
  const mine = grid.filter((g) => Math.abs(g.v - best) <= (to - from) / N).reduce((a, g) => (g.l > a.l ? g : a)), { level, gain } = mine.f, a = level.reduce((s, v, k) => s + v * runs[k].length, 0) / n, of = samples.map((_, i) => runs.findIndex((g) => g.includes(i)));
  return {
    cm, low, high, edge: best < lo + 0.05 || best > hi - 0.05, confidence: spread < 0.42 ? 'High' : spread < 0.7 ? 'Medium' : 'Low',
    points: samples.map((r, i) => ({ cm: r.cm, y: y[i] - gain[of[i]] * p[i] - level[of[i]] + a, old: of[i] < runs.length - 1 })), curve: Array.from({ length: 41 }, (_, i) => { const q = lo + ((hi - lo) * i) / 40; return { cm: Math.exp(q), y: a - lost(q - best, mine.fast, mine.slow) }; }),
  };
}

/**
 * Runs the order of play. next() gives the speed to test, or null at the end. add() takes each result.
 * before: samples of earlier tests by the same player. They move the starting point and count in the answer.
 */
export class Finder {
  constructor(s, rng = Math.random, before = []) {
    let now = cmHip(s); if (before.length) now = analyse(before).cm;
    const c = now >= 18 && now <= 75 ? now : 42, o = shuffle(SPREAD.map((f) => clampCm(c * f)), rng);
    // Five speeds, then the same five backwards, so getting warmed up helps each one equally
    Object.assign(this, { now: c, rng, order: [...o, ...[...o].reverse()], before, run: 1 + Math.max(0, ...before.map((r) => r.run)), samples: [] });
  }
  next() {
    const i = this.samples.length, two = i - PLAN.one; if (two >= PLAN.two) return null;
    // Round two comes in pairs, one each side of the best guess so far, and the guess is updated after every pair
    if (two >= 0 && two % 2 === 0) { let c = this.now; try { c = this.result().cm; } catch { /* too few hits so far: stay around the current speed */ } const pair = [clampCm(c * Math.exp(-STEP)), clampCm(c * Math.exp(STEP))]; if ((two / 2) % 2 ? !this.flip : (this.flip = this.rng() < 0.5)) pair.reverse(); this.order.push(...pair); }
    return { cm: this.order[i], plan: PLAN.block, round: two < 0 ? 1 : 2, n: two < 0 ? i + 1 : two + 1, of: two < 0 ? PLAN.one : PLAN.two };
  }
  add(r) { this.samples.push({ cm: this.order[this.samples.length], flick: r.flick, track: r.track, run: this.run }); }
  result() { return analyse([...this.before, ...this.samples]); }
}
