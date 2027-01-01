// Works out a mouse's real DPI: slide it along something with a known length and count what it sends.
export const LENGTHS = { card: ['Bank card, long side', 8.56], bill: ['US dollar bill, long side', 15.6], ruler: ['20 cm on a ruler', 20] };
const COMMON = [400, 450, 500, 600, 800, 900, 1000, 1200, 1400, 1600, 1800, 2000, 2400, 3000, 3200, 3600, 4000, 4800, 6400];

/** { raw, dpi, sure }. A hand-made slide is a few percent off, so it goes to the usual setting when one is close. */
export function dpiFrom(counts, cm) {
  const raw = counts / (cm / 2.54), near = COMMON.reduce((a, b) => (Math.abs(Math.log(b / raw)) < Math.abs(Math.log(a / raw)) ? b : a)), sure = Math.abs(near / raw - 1) < 0.045;
  return { raw, dpi: sure ? near : Math.max(100, Math.round(raw / 50) * 50), sure };
}

/** Call from a click. Counts mouse movement until the next click. Gives null if the player pressed Esc. */
export async function slide(el, onMove) {
  try { await el.requestPointerLock({ unadjustedMovement: true }); } catch (e) {
    if (e.name === 'NotSupportedError') throw new Error('This browser cannot read raw mouse counts, so it cannot measure DPI. Use Chrome or Edge.');
    throw new Error('Your browser blocked the mouse. Wait a second and click again.');
  }
  return new Promise((ok) => {
    let x = 0, y = 0; const off = new AbortController(), o = { signal: off.signal }, end = (v) => { off.abort(); if (document.pointerLockElement === el) document.exitPointerLock(); ok(v); };
    document.addEventListener('mousemove', (e) => { x += e.movementX; y += e.movementY; onMove(Math.hypot(x, y)); }, o);
    document.addEventListener('mousedown', (e) => { e.preventDefault(); end(Math.hypot(x, y)); }, o);
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== el) end(null); }, o);
  });
}
