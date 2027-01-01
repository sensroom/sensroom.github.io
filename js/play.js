// Runs drills on screen: fullscreen, mouse lock, countdown, timer, sound, pause and results.
import { Range } from './range.js';
import { ASPECTS } from './sens.js';
import { rate } from './rating.js';

let audio, out, hiss;
/** Sets sound up before the first shot, so that shot is not late. */
function wake() {
  if (!audio) {
    audio = new AudioContext({ latencyHint: 'interactive' }); out = audio.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 6; out.attack.value = 0.002; out.release.value = 0.08; out.connect(audio.destination);
    hiss = audio.createBuffer(1, audio.sampleRate * 0.3, audio.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (audio.state === 'suspended') audio.resume(); return audio;
}
/** One layer of a shot: filtered noise that dies away. */
function puff(type, freq, len, vol) {
  const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(), t = audio.currentTime; s.buffer = hiss; s.playbackRate.value = 0.94 + Math.random() * 0.12; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.1, len);
}
/** A suppressed gunshot: a click, the crack, a short tail and a thump. */
function gun(vol = 1) { wake(); puff('highpass', 3200, 0.014, 0.3 * vol); puff('bandpass', 1150, 0.075, 0.75 * vol); puff('lowpass', 520, 0.16, 0.32 * vol); beep(165, 0.09, 'sine', 0.3 * vol, 0.28); }
/** The answer to a hit. A head rings, a body is a dull knock. */
function tick(part, vol = 1) { if (part === 'body') { beep(430, 0.06, 'triangle', 0.15 * vol, 0.7); return; } beep(1750, 0.11, 'sine', 0.13 * vol, 0.98); beep(2790, 0.07, 'sine', 0.06 * vol, 0.98); }
function beep(freq, len = 0.06, type = 'square', vol = 0.05, slide = 1) {
  wake(); const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len);
}

/** Size of the picture inside the screen, so stretched and black-bar setups look as they do in Siege. */
export function pictureBox(W, H, settings) {
  if (settings.view === 'fill') return [W, H];
  const a = settings.view === 'wide' ? 16 / 9 : ASPECTS[settings.aspect];
  return W / H > a ? [Math.round(H * a), H] : [W, Math.round(W / a)];
}

export class Session {
  /**
   * items: [{ name, secs, create(range, rng), settings?, id?, level?, setup?, quiet?, brief? }]
   * brief: { what, do: [], score, title?, picture? } is shown first, and the drill waits for a click.
   * next(result, index) may return more items to play, which is how the finder adds its second round.
   */
  constructor(root, settings, { items, gap = 3, next, done, quit, rng = Math.random }) {
    Object.assign(this, { root, settings, items: [...items], gap, next, done, quitCb: quit, rng, results: [], i: 0, state: 'ready' });
    root.innerHTML = `<canvas></canvas><div class="hud" aria-live="off"><div class="hud-top"><span class="hud-name"></span><b class="hud-time"></b><span class="hud-score"></span></div><div class="hud-note"></div><div class="cross" style="--c:${settings.cross}"></div><div class="mark"></div><div class="hud-panel"></div><div class="count"></div></div><div class="brief" hidden></div><div class="veil"><div class="veil-box"></div></div>`;
    const q = (s) => root.querySelector(s); this.el = { canvas: q('canvas'), name: q('.hud-name'), time: q('.hud-time'), score: q('.hud-score'), note: q('.hud-note'), cross: q('.cross'), count: q('.count'), panel: q('.hud-panel'), brief: q('.brief'), mark: q('.mark'), veil: q('.veil'), box: q('.veil-box'), hud: q('.hud') };
    this.range = new Range(this.el.canvas, settings); this.range.onShot = (h) => this.shot(h); this.range.attach(() => this.pause());
    this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(root); this.fit();
    this.keys = (e) => { if (e.code === 'Escape' && this.state === 'paused') return; if (e.code === 'Enter' && this.state === 'paused') this.go(); else if ((e.code === 'Enter' || e.code === 'Space') && this.state === 'brief') this.begin(); }; addEventListener('keydown', this.keys);
    this.load(); this.last = performance.now(); this.loop = (now) => { if (this.dead) return; const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.tick(dt); this.range.render(); this.raf = requestAnimationFrame(this.loop); }; this.raf = requestAnimationFrame(this.loop);
  }

  fit() { const { clientWidth: W, clientHeight: H } = this.root; if (!W || !H) return; const [w, h] = pictureBox(W, H, this.settings); this.el.canvas.style.width = `${w}px`; this.el.canvas.style.height = `${h}px`; this.range.resize(w, h); this.range.render(); }

  load() {
    const it = this.items[this.i]; this.range.apply(it.settings ?? this.settings); this.range.reset(); this.drill = it.create(this.range, this.rng);
    this.left = it.secs; this.countdown = this.gap; this.briefed = false; this.el.panel.innerHTML = this.drill.panel ?? ''; this.dots = [...this.el.panel.querySelectorAll('circle')]; this.el.count.textContent = ''; this.el.note.textContent = ''; this.el.name.textContent = it.name; this.el.score.textContent = ''; this.paint();
  }

  /** Call from a click: browsers only allow fullscreen and mouse lock after one. */
  async go() {
    if (this.settings.sound) wake();
    try {
      // Both must be asked for during the click. Mouse lock goes first because fullscreen can use the click up.
      const lock = this.range.lock();
      if (!document.fullscreenElement && this.root.requestFullscreen) this.root.requestFullscreen({ navigationUI: 'hide' }).catch((e) => console.warn('No fullscreen:', e));
      await Promise.race([lock, new Promise((_, no) => setTimeout(() => no(new Error('The browser did not answer.')), 4000))]);
      if (this.dead) return;
    } catch (e) { this.veil(`<h2>Your browser blocked the mouse</h2><p>Click the button again. Browsers make you wait a second after pressing Esc.</p><button class="btn" data-go>Try again</button><button class="btn ghost" data-quit>Leave</button>`); return; }
    this.veil(null); this.proceed(); this.el.note.textContent = this.range.raw ? '' : 'Raw mouse input is not available in this browser, so this will not match Siege. Use Chrome or Edge.';
  }

  /** Rules first, then 3, 2, 1, GO. */
  proceed() {
    const it = this.items[this.i], b = it.brief, show = !!b && !this.briefed; this.el.brief.hidden = !show; this.el.hud.classList.toggle('dim', show);
    if (!show) { this.state = this.countdown > 0 ? 'count' : 'run'; return; }
    const last = this.results.at(-1), many = this.items.length > 1 && it.id;
    this.el.brief.innerHTML = `<div class="brief-box${b.picture ? ' wide' : ''}"><div>${last?.item.id ? `<p class="brief-last">${last.item.name}: <b>${rate(last.item.id, last.item.level, last.result.score, last.item.setup).mark.toFixed(1)}</b> out of 10</p>` : ''}<h2>${b.title ?? it.name}</h2><p class="brief-what">${b.what}</p><ol>${b.do.map((d) => `<li>${d}</li>`).join('')}</ol><p class="brief-score"><b>Score</b> ${b.score}</p><p class="brief-go">Click to start</p><p class="fine">${many ? `Drill ${this.i + 1} of ${this.items.length}, ` : ''}${b.length ?? `${it.secs} seconds`}. Press Esc to leave.</p></div>${b.picture ?? ''}</div>`;
    this.state = 'brief'; this.briefAt = performance.now();
  }
  /** Ignores clicks for a moment so the last shot of one drill cannot skip the next rules screen. */
  begin() { if (this.state !== 'brief' || performance.now() - this.briefAt < 700) return; this.briefed = true; this.range.yaw = this.range.pitch = 0; this.range.moved.x = this.range.moved.y = 0; this.proceed(); }

  pause() { if (['run', 'count', 'brief'].includes(this.state)) { this.state = 'paused'; this.el.brief.hidden = true; this.countdown = Math.max(this.countdown, 3); this.veil(`<h2>Paused</h2><p>${this.items[this.i].name}, ${Math.ceil(this.left)} seconds left.</p><button class="btn" data-go>Resume</button>${this.items[this.i].quiet ? '' : '<button class="btn ghost" data-restart>Restart drill</button>'}<button class="btn ghost" data-quit>Leave</button>`); } }

  /** Starts the current drill again from full time and no score. */
  restart() { this.load(); this.briefed = true; this.go(); }

  veil(html) { this.el.veil.hidden = html === null; this.el.hud.classList.toggle('dim', html !== null); if (html === null) return; this.el.box.innerHTML = html; this.el.box.querySelector('[data-go]')?.addEventListener('click', () => this.go()); this.el.box.querySelector('[data-restart]')?.addEventListener('click', () => this.restart()); this.el.box.querySelector('[data-quit]')?.addEventListener('click', () => this.quit()); this.el.box.querySelector('button')?.focus({ preventScroll: true }); }

  shot(hit) {
    if (this.state === 'brief') return this.begin(); if (this.state !== 'run') return; const was = this.drill.result().score, r = this.drill.shot(hit); if (r === null || r === undefined) return;
    this.kick(); if (this.settings.sound) { gun(); if (r) tick(r); }
    if (r) { const m = this.el.mark; m.className = 'mark'; void m.offsetWidth; m.className = `mark show${r === 'body' ? ' body' : ''}`; const up = this.drill.result().score - was; if (up > 0 && !this.items[this.i].quiet) this.pop(`+${Math.round(up)}`, r); }
  }

  /** The crosshair opens up for a moment with each shot. Where you aim never moves. */
  kick() { this.el.cross.animate([{ transform: 'scale(1.55)' }, { transform: 'scale(1)' }], { duration: 120, easing: 'ease-out' }); }

  pop(text, part) { const p = document.createElement('b'); p.className = `pop${part === 'body' ? ' body' : ''}`; p.textContent = text; p.addEventListener('animationend', () => p.remove()); this.el.hud.append(p); }

  paint() { this.el.time.textContent = Number.isFinite(this.left) ? Math.ceil(this.left) : ''; if (this.drill.label !== undefined) this.el.note.textContent = this.drill.label; if (this.dots.length && this.shown !== this.drill.bullet) { this.shown = this.drill.bullet; this.dots.forEach((c, i) => c.classList.toggle('now', i < this.shown)); } }

  tick(dt) {
    if (this.state === 'brief') { this.range.yaw = this.range.pitch = 0; this.range.step(dt); return; }
    if (this.state === 'count') {
      if (!this.range.room.ready) { this.el.note.textContent = 'Loading the room'; this.range.step(dt); return; } if (this.el.note.textContent === 'Loading the room') this.el.note.textContent = '';
      const was = Math.ceil(this.countdown); this.countdown -= dt; const now = Math.ceil(this.countdown); this.el.count.textContent = now > 3 ? 'Get ready' : now > 0 ? now : 'GO'; this.el.count.classList.toggle('words', now > 3); this.goLeft = 0.6;
      if ((now !== was || now > 3 !== this.early) && now <= 3 && this.settings.sound) beep(now > 0 ? 440 : 760, now > 0 ? 0.09 : 0.25, 'sine', 0.1); this.early = now > 3; if (this.countdown <= 0) this.state = 'run'; this.range.step(dt); } else if (this.state === 'run') {
      if (this.goLeft > 0 && (this.goLeft -= dt) <= 0) this.el.count.textContent = '';
      this.left -= dt; this.drill.step(dt); this.range.step(dt);
      if (this.drill.fired) { this.kick(); if (this.settings.sound) { gun(0.7); if (this.drill.fired !== 'miss') tick(this.drill.fired, 0.6); } this.drill.fired = null; }
      if (this.drill.hurt) { this.drill.hurt = false; this.root.classList.remove('hurt'); void this.root.offsetWidth; this.root.classList.add('hurt'); if (this.settings.sound) beep(110, 0.18, 'sawtooth', 0.08, 0.5); }
      this.el.hud.classList.toggle('on', !!this.drill.live);
      if (!this.items[this.i].quiet) this.el.score.textContent = this.drill.result().score.toLocaleString('en-US'); this.paint(); if (this.left <= 0) this.finish();
    }
  }

  finish() {
    const it = this.items[this.i], result = this.drill.result(); this.results.push({ item: it, result }); this.el.hud.classList.remove('on');
    const more = this.next?.(result, this.i); if (more) this.items.push(...more);
    if (++this.i < this.items.length) { this.load(); this.proceed(); } else { this.state = 'done'; const out = this.results; this.close(); this.done?.(out); }
  }

  quit() { this.close(); this.quitCb?.(); }
  close() { if (this.dead) return; this.dead = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); removeEventListener('keydown', this.keys); this.range.dispose(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); this.root.innerHTML = ''; }
}
