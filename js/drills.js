// Drill rules and scoring. Each drill is { meta, create(range, level, rng) } and create returns
// { step(dt), shot(hit), result() }. The runner owns time, sound and the screen.
import { COLORS } from './range.js';
import { PILLAR } from './room.js';
import { GUNS, Recoil, patternSvg, stats } from './guns.js';

const R = Math.PI / 180;
// Is this figure in the doorway yet? Only used to time reactions; hits are decided by range.on().
const through = (g, t, wallZ, doorX, half = 0.6) => Math.abs(g.eye.x + (t.pos.x - g.eye.x) * ((wallZ - g.eye.z) / (t.pos.z - g.eye.z)) - doorX) < half;
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);
const ms = (s) => `${Math.round(s * 1000)} ms`;
export const LEVELS = ['Easy', 'Medium', 'Hard'];
/** How far away the Recoil target stands at each level, in metres. */
export const RECOIL_DIST = [6, 9, 13];

/** Yaw and pitch for the next target: a set flick away from the crosshair, kept inside the front of the room. */
export function nextSpot(range, rng, min, max, limYaw = 48, limPitch = 14, dist = 11, r = 0.3) {
  const low = -Math.asin(Math.min(1, (range.eye.y - r - 0.12) / dist)); // keep the whole target above the floor
  for (let i = 0; i < 40; i++) {
    const d = (min + rng() * (max - min)) * R, a = rng() * Math.PI * 2;
    const y = range.yaw + Math.cos(a) * d, p = range.pitch + Math.sin(a) * d * 0.45;
    if (Math.abs(y) < limYaw * R && p > Math.max(-limPitch * R, low) && p < limPitch * R) return { yaw: y, pitch: p };
  }
  return { yaw: (rng() - 0.5) * limYaw * R, pitch: rng() * limPitch * 0.6 * R };
}

/** Shared click-the-target drill used by Flick, Micro, Scoped and the sensitivity finder. */
export function clicker(range, rng, { r, dist, min, max, count = 1, limYaw, limPitch, scope }) {
  if (scope) { range.setScope(scope); range.lockAds = true; }
  let hits = 0, shots = 0, t = 0, last = 0, overs = 0, missed = false; const times = [], bits = [];
  const size = 2 * Math.atan(r / dist);
  const apart = (s) => range.targets.every((o) => range.at(s.yaw, s.pitch, dist).distanceTo(o.pos) > r * 5); // never in a clump
  const spawn = () => { let s = nextSpot(range, rng, min, max, limYaw, limPitch, dist, r); for (let i = 0; i < 25 && !apart(s); i++) s = nextSpot(range, rng, min, max, limYaw, limPitch, dist, r); const b = range.ball({ ...s, dist, r }); b.need = range.errorTo(b.pos); b.dir = Math.sign(range.offsetTo(b.pos).x); return b; };
  for (let i = 0; i < count; i++) spawn();
  return {
    hits: () => hits, combo: 0,
    step(dt) { t += dt; for (const b of range.targets) if (!b.over && Math.sign(range.offsetTo(b.pos).x) === -b.dir && range.errorTo(b.pos) > b.r / dist * 1.6 && range.errorTo(b.pos) < b.need) { b.over = true; } },
    shot(hit) {
      shots++;
      if (!hit) { missed = true; this.combo = 0; return false; }
      hits++; this.combo++; const took = t - last; last = t; times.push(took); if (hit.t.over) overs++;
      // Fitts' law: harder flicks (further, smaller) are worth more
      if (took > 0.05) bits.push({ id: Math.log2(hit.t.need / size + 1), took, clean: !missed }); missed = false;
      range.burst(hit.t.pos, hit.t.color); range.remove(hit.t); spawn(); return true;
    },
    result() {
      const total = bits.reduce((s, b) => s + b.id * (b.clean ? 1 : 0.6), 0);
      return { score: Math.round(hits * 100 * (shots ? 0.4 + 0.6 * (hits / shots) : 0)), hits, shots, bps: t ? total / t : 0,
        stats: [['Hits', hits], ['Accuracy', `${pct(hits, shots)}%`], ['Average hit', times.length ? ms(mean(times)) : 'No hits'], ['Overshot', `${pct(overs, hits)}%`]],
        tip: hits < 5 ? 'Slow down and land the first shot. Speed comes after control.' : overs / hits > 0.4 ? 'You often go past the target. Try a slightly lower sensitivity, or stop a touch early.' : hits / shots < 0.8 ? 'You click before the crosshair settles. Wait for it to stop.' : 'Clean shooting. Now push the pace a little.' };
    },
  };
}

/** A figure or ball that strafes and changes direction. Used by Tracking and the finder. */
export function tracker(range, rng, { speed, dist = 11, change = [0.5, 1.3], r = 0.32, dummy = false }) {
  let t = 0, on = 0, vx = speed, vy = 0, sx = 0, sy = 0, next = 0.8, err = 0; const quick = speed * 13; // sx and sy catch up with vx and vy, so turning round takes about 0.15 s like a real strafe
  const b = dummy ? range.dummy({ x: 0, z: -dist }) : range.ball({ dist, r, color: COLORS.blue });
  let x = 0, y = 1.6;
  return {
    step(dt) {
      t += dt; next -= dt;
      if (next <= 0) { vx = (rng() < 0.65 ? -Math.sign(vx) : Math.sign(vx)) * speed * (0.6 + rng() * 0.7); vy = dummy ? 0 : (rng() - 0.5) * speed * 0.5; next = change[0] + rng() * (change[1] - change[0]); }
      if (Math.abs(x) > 5.6 && vx * x > 0) vx = -vx; if ((y < 1 && vy < 0) || (y > 2.8 && vy > 0)) vy = -vy;
      const ease = (now, to) => now + Math.max(-quick * dt, Math.min(quick * dt, to - now)); sx = ease(sx, vx); sy = ease(sy, vy); x += sx * dt; y += sy * dt;
      if (dummy) b.move(x); else b.pos.set(x, y, -dist);
      const hit = range.on(b); if (dummy ? hit === 'head' : hit) on += dt; err += range.errorTo(b.pos) * dt;
      this.live = !!hit;
    },
    shot() { return null; },
    result() {
      const p = pct(on, t); const e = t ? err / t / R : 0;
      return { score: Math.round(p * 100), on: t ? on / t : 0, err: e, stats: [['On target', `${p}%`], ['Average error', `${e.toFixed(1)}\u00b0`], ['Time tracked', `${on.toFixed(1)} s`]],
        tip: p < 35 ? 'Follow with your arm first and use your wrist for small fixes.' : p < 65 ? 'Good base. Watch the target, not your crosshair, when it turns.' : 'Strong tracking. Stay just as close when it turns.' };
    },
  };
}

export const DRILLS = {
  flick: {
    name: 'Flick', skill: 'Aim', secs: 60, blurb: 'One target at a time, anywhere in front of you. Snap to it, stop, shoot.', why: 'For the moment someone appears where you were not looking.',
    brief: { what: 'A flicking drill. One ball shows up somewhere in front of you, and a new one appears each time you hit it.', do: ['Snap your crosshair onto the ball and left click.', 'Stop on the ball before you click.', 'Be quick, but do not spam. Misses pull your score down.'], score: 'Hits, scaled by your accuracy.' },
    create: (g, l, rng) => clicker(g, rng, { r: [0.5, 0.36, 0.24][l], dist: 11, min: 12, max: 45 }),
  },
  tracking: {
    name: 'Tracking', skill: 'Aim', secs: 45, blurb: 'Keep your crosshair on a target that strafes, speeds up and turns back.', why: 'For sprays on someone who is swinging or running across you.',
    brief: { what: 'A tracking drill. One blue ball keeps moving and changing direction.', do: ['Keep your crosshair on the ball the whole time.', 'Do not click. Just follow it.', 'Your crosshair turns coral while you are on target.'], score: 'How much of the time you stay on the ball.' },
    create: (g, l, rng) => tracker(g, rng, { speed: [2.4, 3.6, 4.8][l], r: [0.45, 0.34, 0.25][l] }),
  },
  micro: {
    name: 'Micro Flick', skill: 'Aim', secs: 45, blurb: 'Small targets, tiny corrections. Every one is a few degrees away.', why: 'For the last bit of movement onto a head you nearly pre-aimed.',
    brief: { what: 'Small flicks. Tiny balls appear only a few degrees from your crosshair.', do: ['Nudge your crosshair onto the ball and left click.', 'Use your wrist or fingertips, not your whole arm.', 'Let the crosshair settle before you shoot.'], score: 'Hits, scaled by your accuracy.' },
    create: (g, l, rng) => clicker(g, rng, { r: [0.2, 0.145, 0.1][l], dist: 11, min: 2, max: 7, limYaw: 20, limPitch: 8 }),
  },
  switch: {
    name: 'Target Switch', skill: 'Aim', secs: 60, blurb: 'Four targets are always up. Clear them in the quickest order you can.', why: 'For a 1v3 when they all push at once.',
    brief: { what: 'Four balls are up at the same time. Hit one and another takes its place.', do: ['Left click any ball, then move straight to the next.', 'Go for the closest one each time.', 'Keep moving. There is no order to follow.'], score: 'Hits, scaled by your accuracy.' },
    create: (g, l, rng) => clicker(g, rng, { r: [0.46, 0.34, 0.24][l], dist: 11, min: 8, max: 38, count: 4 }),
  },
  headlevel: {
    name: 'Head Level', skill: 'Placement', secs: 60, blurb: 'Three doorways. Pre-aim each one at head height before someone steps out.', why: 'Good placement turns a flick into a click.',
    brief: { what: 'Crosshair placement. There are three doorways, and someone steps out of one at a time.', do: ['Keep your crosshair at head height on a door edge before anyone shows up.', 'When someone steps out, left click their head.', 'They go back into cover if you are slow.'], score: '220 for a headshot, 90 for a body shot, minus 15 for a miss.' },
    create(g, l, rng) {
      g.setCover('doors'); const live = [2.2, 1.5, 1.05][l]; let t = 0, wait = 1.4, d = null, up = 0, seen = 0, hits = 0, heads = 0, shots = 0; const vert = [], times = [];
      return {
        step(dt) {
          t += dt;
          if (!d) { wait -= dt; if (wait <= 0) { const door = [-5, 0, 5][Math.floor(rng() * 3)], side = rng() < 0.5 ? -1 : 1, z = -9.4 - rng() * 2.5, goal = (door * z) / -8; d = g.dummy({ x: goal + side * 1.5, z, crouch: rng() < 0.25 ? 0.45 : 0 }); d.goal = goal; d.door = door; up = 0; seen++; const o = g.offsetTo(d.pos); vert.push(Math.abs(o.y) / R); } } else { up += dt; const dx = d.goal - d.pos.x; if (Math.abs(dx) > 0.02) d.move(d.pos.x + Math.sign(dx) * Math.min(Math.abs(dx), 4.2 * dt)); if (up > live) { g.remove(d); d = null; wait = 0.5 + rng() * 1.1; } }
        },
        shot(hit) { shots++; if (!hit) return false; hits++; if (hit.part === 'head') heads++; times.push(up); g.burst(hit.t.pos, COLORS.coral); g.remove(hit.t); d = null; wait = 0.5 + rng() * 1.1; return hit.part === 'head' ? true : 'body'; },
        result() { const v = mean(vert); return { score: Math.round(heads * 220 + (hits - heads) * 90 - (shots - hits) * 15), hits, shots, stats: [['Caught', `${hits} of ${seen}`], ['Headshots', `${pct(heads, hits)}%`], ['Height error', `${v.toFixed(1)}\u00b0`], ['Average kill', times.length ? ms(mean(times)) : 'None']], tip: v > 3 ? 'Your crosshair rests too high or low. Keep it on the coral line: that is head height.' : 'Your height is right. Now shorten the distance to the door edge.' }; },
      };
    },
  },
  hold: {
    name: 'Hold the Angle', skill: 'Reaction', secs: 60, blurb: 'One doorway. Someone swings through it, left or right, and you never know when.', why: 'For anchoring site and winning the first shot.',
    brief: { what: 'Holding an angle. Someone runs across one doorway, from the left or the right, at a random moment.', do: ['Aim at the doorway and wait. Do not chase.', 'The moment you see them, left click. The head scores most.', 'Clicking before anyone is there costs points.'], score: '200 for a headshot, 120 for a body shot, minus 40 for an early click.' },
    create(g, l, rng) {
      g.setCover('door'); const speed = [2.6, 3.8, 5][l]; let d = null, wait = 1.2 + rng() * 2, up = 0, hits = 0, heads = 0, seen = 0, shots = 0, early = 0; const times = [];
      return {
        step(dt) {
          if (!d) { wait -= dt; if (wait <= 0) { const s = rng() < 0.5 ? -1 : 1; d = g.dummy({ x: s * 1.5, z: -9 }); d.v = -s * speed; seen++; up = 0; } } else { d.move(d.pos.x + d.v * dt); if (through(g, d, -7, 0, 0.8)) up += dt; if (Math.abs(d.pos.x) > 1.6) { g.remove(d); d = null; wait = 0.9 + rng() * 2.4; } }
        },
        shot(hit) { shots++; if (!d) { early++; return false; } if (!hit) return false; hits++; if (hit.part === 'head') heads++; times.push(up); g.burst(hit.t.pos, COLORS.coral); g.remove(hit.t); d = null; wait = 0.9 + rng() * 2.4; return hit.part === 'head' ? true : 'body'; },
        result: () => ({ score: Math.max(0, Math.round(heads * 200 + (hits - heads) * 120 - early * 40)), hits, shots, stats: [['Stopped', `${hits} of ${seen}`], ['Headshots', `${pct(heads, hits)}%`], ['Average shot', times.length ? ms(mean(times)) : 'None'], ['Best shot', times.length ? ms(Math.min(...times)) : 'None'], ['Shot too early', early]], tip: early > 3 ? 'You are guessing. Wait until you see them, then click.' : hits < seen / 2 ? 'Hold a little wider than the door edge so they walk into your crosshair.' : 'Great holding. Now try to shoot while they are still at the edge.' }),
      };
    },
  },
  peek: {
    name: 'Lean Peek', skill: 'Movement', secs: 60, blurb: 'Lean out with Q or E, take the shot, get back behind cover.', why: 'For quick peeks that do not get you traded.', keys: 'Q leans left, E leans right',
    brief: { what: 'Lean peeking. You stand behind a pillar, and someone is waiting on the left or the right.', do: ['Hold Q to lean left or E to lean right until you see them.', 'Left click to shoot, then let go to get back behind cover.', 'Stay out too long and you get shot.'], score: '200 for a headshot, 120 for a body shot, minus 120 each time you get shot.' },
    create(g, l, rng) {
      g.setCover('pillar'); const react = [1.3, 0.95, 0.7][l]; let d = null, wait = 0.6, out = 0, side = 0, kills = 0, heads = 0, shots = 0, shotAt = 0; const exposed = [];
      const spawn = () => { const s = rng() < 0.5 ? -1 : 1, z = -8 - rng() * 3, near = 0.35 + 0.03 * -z, far = (PILLAR / 1.35) * -z - 0.47; /* hidden while you stand still, clear once you lean */ d = g.dummy({ x: s * (near + rng() * (far - near)), z, color: COLORS.blue }); d.side = s; out = 0; };
      return {
        step(dt) {
          const q = g.keys.has('KeyQ') || g.keys.has('KeyA'), e = g.keys.has('KeyE') || g.keys.has('KeyD'); if (!g.s.toggleLean) side = q === e ? 0 : q ? -1 : 1; else if (q && !this.q) side = side < 0 ? 0 : -1; else if (e && !this.e) side = side > 0 ? 0 : 1;
          this.q = q; this.e = e; g.leanTo = side;
          if (!d) { wait -= dt; if (wait <= 0) spawn(); }
          if (Math.abs(g.lean) > 0.35) { out += dt; if (d && out > react) { shotAt++; out = 0; this.hurt = true; g.remove(d); d = null; wait = 0.8; } } else { if (out > 0) exposed.push(out); out = 0; }
        },
        shot(hit) { shots++; if (!hit) return false; kills++; if (hit.part === 'head') heads++; g.burst(hit.t.pos, COLORS.blue); g.remove(hit.t); d = null; wait = 0.5 + rng() * 0.7; return hit.part === 'head' ? true : 'body'; },
        result: () => ({ score: Math.max(0, Math.round(heads * 200 + (kills - heads) * 120 - shotAt * 120)), hits: kills, shots, stats: [['Kills', kills], ['Headshots', `${pct(heads, kills)}%`], ['Times shot', shotAt], ['Average peek', exposed.length ? ms(mean(exposed)) : 'None'], ['Accuracy', `${pct(kills, shots)}%`]], tip: shotAt > kills ? 'You stay out too long. Aim at where they will be before you lean.' : 'Good discipline. Keep every peek under half a second.' }),
      };
    },
  },
  recoil: {
    name: 'Recoil', skill: 'Control', secs: 45, blurb: 'Pick a real Siege gun, see its recoil pattern, then hold it on a head.', why: 'For winning the long sprays. You learn the pull for the gun you play.',
    brief: { what: 'Recoil control with a real Siege gun. The target stands still and your gun kicks like it does in game.', do: ['Put your crosshair on the head and hold left click.', 'Pull your mouse down to cancel the climb. The picture on the right shows where the gun goes on its own.', 'The gun reloads by itself and the target moves. Line up and go again.'], score: '30 for each bullet on the head, 10 for each on the body.' },
    create(g, l, rng, setup) {
      const gun = GUNS[setup?.gun] ?? GUNS.r4c, rate = 60 / gun.rpm, dist = RECOIL_DIST[l], kick = new Recoil(gun, setup, rng), d = g.dummy({ x: 0, z: -dist }); let wait = 0, ammo = gun.mag, reload = 0, shots = 0, heads = 0, body = 0, best = 0, run = 0, held = false;
      g.lockAds = true;
      return {
        panel: patternSvg(gun, setup, { w: 200, h: 250, label: false }), bullet: 0, label: `${ammo} / ${gun.mag}`,
        step(dt) {
          kick.play(g, dt); if (g.firing && !held) kick.n = 0; held = g.firing; // every new press starts the pattern again
          wait -= dt; if (reload > 0) { reload -= dt; if (reload <= 0) { ammo = gun.mag; this.bullet = 0; d.trail.length = 0; d.move((rng() - 0.5) * dist * 0.5); } }
          const spraying = g.firing && ammo > 0 && reload <= 0; if (!spraying) { kick.settle(g); wait = Math.max(wait, 0); if (!kick.n && !reload) this.bullet = 0; }
          while (spraying && g.firing && wait <= 0 && ammo > 0) {
            const late = Math.min(-wait, dt); wait += rate; if (wait < -rate) wait = 0; ammo--; shots++; this.bullet = kick.n + 1; const p = g.on(d); if (p === 'head') { heads++; best = Math.max(best, ++run); } else { run = 0; if (p) body++; }
            this.fired = p ?? 'miss'; g.mark(-dist, p === 'head' ? COLORS.coral : p ? COLORS.blue : COLORS.white); kick.fire(g, late); if (!ammo) reload = 1.1;
          }
          this.label = reload > 0 ? 'Reloading' : `${ammo} / ${gun.mag}`;
        },
        shot: () => null,
        result: () => ({ score: Math.round(heads * 30 + body * 10), hits: heads + body, shots, stats: [['On the head', `${pct(heads, shots)}%`], ['On the body', `${pct(body, shots)}%`], ['Missed', `${pct(shots - heads - body, shots)}%`], ['Heads in a row', best]], tip: !shots ? 'Hold left click to fire.' : heads / shots < 0.25 ? `Start pulling down on the first bullet. The ${gun.name} climbs about ${stats(gun, setup).up.toFixed(1)}\u00b0 every shot.` : body > heads ? 'You are low or late. Pull a little less at the start and keep the same speed to the end.' : 'Steady hands. Try a gun that kicks harder.' }),
      };
    },
  },
  scoped: {
    name: 'Scoped 2.5x', skill: 'Aim', secs: 45, blurb: 'Flicks through a 2.5x at your own scoped sensitivity.', why: 'For long halls and rappel angles, where scoped aim feels different.',
    brief: { what: 'Flicks through a 2.5x scope, at your own 2.5x sensitivity. You are already scoped in.', do: ['Move onto the ball and left click.', 'Keep your movements small. The scope makes everything look faster.', 'Breathe, stop, shoot.'], score: 'Hits, scaled by your accuracy.' },
    create: (g, l, rng) => clicker(g, rng, { r: [0.17, 0.12, 0.08][l], dist: 14, min: 3, max: 12, limYaw: 26, limPitch: 7, scope: '2.5' }),
  },
  reaction: {
    name: 'Reaction', skill: 'Reaction', secs: 30, blurb: 'The target turns coral. Click. That is the whole drill.', why: 'A quick check on how awake you are before you queue.',
    brief: { what: 'A reaction speed test. One big white ball sits in front of you. You do not need to aim.', do: ['Wait while the ball is white.', 'The instant it turns coral, left click.', 'Click while it is white and it counts as too early.'], score: 'Your average reaction time. Faster is better.' },
    create(g, l, rng) {
      const b = g.ball({ dist: 8, r: 0.9, color: COLORS.white }); let wait = 1 + rng() * 2, lit = false, up = 0, early = 0; const times = [];
      const paint = (c) => { b.mesh.material.color.set(c); b.mesh.material.emissive.set(c); };
      return {
        step(dt) { if (lit) up += dt; else { wait -= dt; if (wait <= 0) { lit = true; up = 0; paint(COLORS.coral); this.litAt = performance.now(); } } },
        shot() { if (!lit) { early++; wait = 1 + rng() * 2; return false; } times.push(Math.max(up, (performance.now() - this.litAt) / 1000)); lit = false; wait = 0.9 + rng() * 2.2; paint(COLORS.white); return true; },
        result: () => ({ score: times.length ? Math.max(0, Math.round((0.6 - mean(times)) * 10000)) : 0, hits: times.length, shots: times.length + early, stats: [['Average', times.length ? ms(mean(times)) : 'None'], ['Best', times.length ? ms(Math.min(...times)) : 'None'], ['Too early', early]], tip: 'Includes your mouse and monitor delay, so only compare it with yourself.' }),
      };
    },
  },
};

export const WARMUPS = {
  quick: { name: 'Queue popped', mins: 3, note: 'Wake your hands up before a match.', list: [['flick', 60], ['tracking', 45], ['headlevel', 60]] },
  ranked: { name: 'Ranked ready', mins: 6, note: 'The daily one. Aim first, then angles.', list: [['tracking', 45], ['flick', 60], ['micro', 45], ['headlevel', 60], ['hold', 60], ['peek', 60]] },
  full: { name: 'Full session', mins: 9, note: 'Every skill once, hardest last.', list: [['reaction', 30], ['tracking', 45], ['flick', 60], ['micro', 45], ['switch', 60], ['scoped', 45], ['recoil', 45], ['headlevel', 60], ['hold', 60], ['peek', 60]] },
};
