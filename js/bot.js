// Plays a drill by itself for the home page and for videos. Moves like a hand: fast flick, short settle.
export function makeBot(range, rng = Math.random, { skill = 1 } = {}) {
  let t = null, wait = 0, from = null, k = 0, dur = 0.3, bend = 0;
  return (dt) => {
    if (wait > 0) { wait -= dt; return; }
    if (!t || !range.targets.includes(t)) {
      t = [...range.targets].sort((a, b) => range.errorTo(a.pos) - range.errorTo(b.pos))[0]; if (!t) return;
      from = range.offsetTo(t.pos); k = 0; dur = (0.17 + Math.hypot(from.x, from.y) * 0.32) / skill; bend = (rng() - 0.5) * 0.25;
    }
    k = Math.min(1, k + dt / dur); const e = 1 - (1 - k) ** 3, o = range.offsetTo(t.pos), over = Math.sin(e * Math.PI) * bend;
    range.yaw += o.x - from.x * (1 - e); range.pitch += -(o.y - from.y * (1 - e)) + over * Math.abs(from.x) * 0.4;
    if (k >= 1) { range.shoot(); t = null; wait = 0.03 + rng() * 0.07; }
  };
}
