// The 3D range: camera, mouse input, targets and hit tests. Drills drive it, it knows nothing about scoring.
import * as THREE from 'three';
import { Room, blocked } from './room.js';
import { ASPECTS, radPerCount, scopedFov, verticalFov } from './sens.js';

const ADS_TIME = 0.18; // seconds to bring the scope up
// Siege's lean, measured from in-game footage by siegedex.com: 7 degrees of tilt, 21.5 cm to the side.
export const LEAN = { shift: 0.215, roll: (7 * Math.PI) / 180, time: 0.18 };
// Figures are also tested from where you and they were up to this many seconds ago, because the screen shows the past.
const SCREEN_DELAY = 0.05;
// Hit shape of the robot in room.js: capsules from a to b with radius r, in metres from its feet. Head is separate.
const BODY = [[[0, 1.38, 0], [0, 1.5, 0], 0.085], [[-0.26, 1.29, 0], [0.26, 1.29, 0], 0.125], [[0, 0.9, 0], [0, 1.25, 0], 0.21], [[-0.29, 1.06, 0], [-0.29, 1.26, 0], 0.09], [[0.29, 1.06, 0], [0.29, 1.26, 0], 0.09]];
const LEGS = [[[-0.12, 0.1, 0], [-0.12, 0.8, 0], 0.11], [[0.12, 0.1, 0], [0.12, 0.8, 0], 0.11]];
export const COLORS = { coral: 0xff5c39, blue: 0x62b4ff, white: 0xf3efe6, lime: 0xb7f04a };

/** Shortest distance between a ray from the origin along unit vector f and the line piece a to b. */
function rayGap(f, a, b) {
  const u = b.clone().sub(a), uu = u.dot(u), fu = f.dot(u), fa = f.dot(a), ua = u.dot(a), den = uu - fu * fu;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (fa * fu - ua) / den)) : 0; const k = Math.max(0, fa + s * fu);
  s = Math.min(1, Math.max(0, (k * fu - ua) / uu)); return f.clone().multiplyScalar(k).distanceTo(u.multiplyScalar(s).add(a));
}

const sparkMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
const markMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, fog: false, depthTest: false });

export class Range {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.2;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(90, 16 / 9, 0.05, 120);
    this.camera.rotation.order = 'YXZ';
    this.targets = []; this.fx = [];
    this.eye = new THREE.Vector3(0, 1.6, 0);
    this.kick = { x: 0, y: 0 };
    this.moved = { x: 0, y: 0 }; // raw counts since reset, used by the 360 check
    this.onShot = null; this.raw = null;
    this._v = new THREE.Vector3(); this.ballGeo = new THREE.SphereGeometry(1, 48, 32); this.bitGeo = new THREE.SphereGeometry(0.03, 8, 6); this.ringGeo = new THREE.RingGeometry(0.86, 1, 48);
    // One of each effect stays in the scene, unseen, so its graphics program is built before play and never during a spray
    for (const m of [sparkMat(0), markMat(0)]) { const keep = new THREE.Mesh(this.bitGeo, m); keep.scale.setScalar(1e-6); m.opacity = 0; keep.frustumCulled = false; this.scene.add(keep); }
    this.room = new Room(this.scene, this.renderer);
    this.apply(settings); this.reset();
  }

  /** Takes a settings object from the store. The projection uses Siege's vertical FOV and aspect ratio. */
  apply(settings) {
    this.s = settings;
    this.vfov = verticalFov(settings.fov, ASPECTS[settings.aspect]);
    this.camera.aspect = ASPECTS[settings.aspect];
    this.hip = radPerCount(settings);
    this.scope = this.scope ?? null; this.setScope(this.defaultScope ?? '1');
  }

  setScope(scope) { this.defaultScope = scope; this.ads = radPerCount(this.s, scope); this.adsFov = scopedFov(this.vfov, scope); }

  reset() {
    this.yaw = 0; this.pitch = 0; this.aim = 0; this.aiming = false; this.firing = false; this.lean = 0; this.leanTo = 0;
    this.kick.x = this.kick.y = 0; this.moved.x = this.moved.y = 0; this.lockAds = false; this.keys = new Set();
    this.leanAt = 0; this.clock = 0; this.eye.set(0, 1.6, 0); this.clear(); this.setCover('none'); this.setScope('1'); this.sync();
  }

  resize(w, h, dpr = Math.min(devicePixelRatio || 1, 2)) { this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); }

  // ---- input -------------------------------------------------------------------------------------
  /** One mouse event. dx and dy are raw mouse counts. This is the whole aim path: no smoothing. */
  look(dx, dy) {
    this.moved.x += dx; this.moved.y += dy;
    const t = this.aim;
    const kx = this.hip.x + (this.ads.x - this.hip.x) * t, ky = this.hip.y + (this.ads.y - this.hip.y) * t;
    this.yaw -= dx * kx; this.pitch -= dy * ky * (this.s.invert ? -1 : 1);
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch));
  }

  attach(onUnlock) {
    const c = this.canvas; const off = new AbortController(); const o = { signal: off.signal };
    let locked = false;
    document.addEventListener('mousemove', (e) => { if (document.pointerLockElement === c) this.look(e.movementX, e.movementY); }, o);
    document.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== c) return;
      if (e.button === 0) { this.firing = true; this.shoot(); }
      if (e.button === 2) this.aiming = this.s.toggleAds ? !this.aiming : true;
    }, o);
    document.addEventListener('mouseup', (e) => { if (e.button === 0) this.firing = false; if (e.button === 2 && !this.s.toggleAds) this.aiming = false; }, o);
    document.addEventListener('contextmenu', (e) => { if (document.pointerLockElement === c) e.preventDefault(); }, o);
    document.addEventListener('keydown', (e) => { if (document.pointerLockElement === c) { this.keys.add(e.code); if (/^(Key[QEADR]|Space)$/.test(e.code)) e.preventDefault(); } }, o);
    document.addEventListener('keyup', (e) => this.keys.delete(e.code), o);
    document.addEventListener('pointerlockchange', () => {
      const now = document.pointerLockElement === c;
      if (locked && !now) { this.firing = false; this.aiming = false; this.keys.clear(); onUnlock?.(); }
      locked = now;
    }, o);
    this.detach = () => { off.abort(); if (document.pointerLockElement === c) document.exitPointerLock(); };
  }

  /** Locks the pointer with raw input. Sets this.raw to false when the browser cannot give raw counts. */
  async lock() {
    if (document.pointerLockElement === this.canvas) return;
    try { await this.canvas.requestPointerLock({ unadjustedMovement: true }); this.raw = true; } catch (e) {
      if (e.name !== 'NotSupportedError') throw e;
      await this.canvas.requestPointerLock(); this.raw = false;
    }
  }

  // ---- targets -----------------------------------------------------------------------------------
  dir(yaw, pitch) { const c = Math.cos(pitch); return new THREE.Vector3(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c); }
  at(yaw, pitch, dist) { return this.dir(yaw, pitch).multiplyScalar(dist).add(this.eye); }

  ball({ yaw = 0, pitch = 0, dist = 10, r = 0.3, color = COLORS.coral, pos = null }) {
    const mesh = new THREE.Mesh(this.ballGeo, this.room.tint(color));
    mesh.scale.setScalar(0.01); mesh.position.copy(pos ?? this.at(yaw, pitch, dist)); this.scene.add(mesh);
    const t = { mesh, r, pos: mesh.position, grow: r, born: 0, kind: 'ball', color }; this.targets.push(t); return t;
  }

  /** A standing figure. Its head centre sits at head height, 1.6 m, unless crouch lowers it. */
  dummy({ x = 0, z = -10, crouch = 0, color = COLORS.coral }) {
    const mesh = this.room.dummy(color, crouch); mesh.position.set(x, 0, z); mesh.rotation.y = Math.atan2(this.eye.x - x, this.eye.z - z); this.scene.add(mesh);
    const t = { mesh, r: 0.145, pos: new THREE.Vector3(x, 1.6 - crouch, z), kind: 'dummy', crouch, color, trail: [] };
    t.move = (nx, nz = t.pos.z) => { t.pos.x = nx; t.pos.z = nz; mesh.position.set(nx, 0, nz); };
    this.targets.push(t); return t;
  }

  remove(t) { this.scene.remove(t.mesh); if (t.shade) this.scene.remove(t.shade); for (const m of t.mesh.userData.own ?? [t.mesh.material]) m.dispose(); this.targets = this.targets.filter((o) => o !== t); }
  clear() { for (const t of [...this.targets]) this.remove(t); for (const f of this.fx) this.scene.remove(f.mesh); this.fx = []; }

  forward() { return this.dir(this.yaw + this.kick.x, this.pitch + this.kick.y); }
  /** Angle in radians between the crosshair and a point. */
  errorTo(p) { return this.forward().angleTo(this._v.copy(p).sub(this.eye)); }
  /** Signed crosshair offset from a point: x right, y up, in radians. */
  offsetTo(p) {
    const v = this._v.copy(p).sub(this.eye); const y = Math.atan2(-v.x, -v.z), q = Math.atan2(v.y, Math.hypot(v.x, v.z));
    let dx = y - (this.yaw + this.kick.x); dx = Math.atan2(Math.sin(dx), Math.cos(dx));
    return { x: dx, y: this.pitch + this.kick.y - q };
  }
  rayHits(p, r) { const v = this._v.copy(p).sub(this.eye); const f = this.forward(); const along = v.dot(f); return along > 0 && v.lengthSq() - along * along <= r * r; }
  /** 'head', 'body' or null for the crosshair on this target right now. */
  on(t) {
    if (t.hidden) return null;
    if (t.kind !== 'dummy') return this.rayHits(t.pos, t.r) && !this.behindCover(t.pos) ? 'head' : null;
    const spots = [{ pos: t.pos, eye: this.eye }, ...t.trail.filter((s) => this.clock - s.at <= SCREEN_DELAY)].filter((s) => !this.behindCover(s.pos, s.eye)).map((s) => s.pos.clone().sub(s.eye).add(this.eye));
    return spots.some((p) => this.rayHits(p, t.r)) ? 'head' : spots.some((p) => this.hitsBody(t, p)) ? 'body' : null;
  }
  /** Does a wall stop the bullet before it gets as far as p? Follows the shot itself, so whatever you can see you can hit. */
  behindCover(p, e = this.eye) {
    const f = this.forward(), d = p.distanceTo(e) - 0.3, to = [e.x + f.x * d, e.y + f.y * d, e.z + f.z * d];
    return this.room.cover.userData.slabs.some((b) => blocked([e.x, e.y, e.z], to, b));
  }
  hitsBody(t, p) {
    const f = this.forward(), c = Math.cos(t.mesh.rotation.y), s = Math.sin(t.mesh.rotation.y), squash = 1 - t.crouch / 0.86;
    const at = ([x, y], low) => new THREE.Vector3(p.x + x * c - this.eye.x, (low ? y * squash : y - t.crouch) + p.y - t.pos.y - this.eye.y, p.z - x * s - this.eye.z);
    return [BODY, LEGS].some((list, low) => list.some(([a, b, r]) => rayGap(f, at(a, low), at(b, low)) <= r));
  }
  under() { let best = null, d = Infinity; for (const t of this.targets) { const part = this.on(t); const l = t.pos.distanceTo(this.eye); if (part && l < d) { d = l; best = { t, part }; } } return best; }
  shoot() { this.onShot?.(this.under()); }

  burst(p, color) {
    const add = (geo, o) => { const mesh = new THREE.Mesh(geo, sparkMat(color)); mesh.position.copy(p); this.scene.add(mesh); this.fx.push({ mesh, all: o.life, ...o }); return mesh; };
    for (let i = 0; i < 16; i++) { const a = i * 2.4, u = (i % 8) / 4 - 0.9, h = Math.sqrt(Math.max(0, 1 - u * u)); add(this.bitGeo, { v: new THREE.Vector3(Math.cos(a) * h, u, Math.sin(a) * h).multiplyScalar(2 + (i % 3)), life: 0.38 }); }
    add(this.ringGeo, { ring: true, life: 0.26 }).lookAt(this.eye);
  }

  /** Bullet mark where the shot meets the wall of air at depth z, so a spray can be seen. */
  mark(z, color) {
    const f = this.forward(); if (f.z > -0.05) return; const mesh = new THREE.Mesh(this.bitGeo, markMat(color));
    mesh.position.copy(f).multiplyScalar((z - this.eye.z) / f.z).add(this.eye); mesh.renderOrder = 5; this.scene.add(mesh); this.fx.push({ mesh, still: true, life: 1.6, all: 1.6 });
  }

  // ---- frame -------------------------------------------------------------------------------------
  sync() {
    const c = this.camera, t = this.aim;
    // Interpolate the image scale, not the angle, so zooming looks even
    const a = Math.tan((this.vfov * Math.PI) / 360), b = Math.tan((this.adsFov * Math.PI) / 360);
    c.fov = (Math.atan(a + (b - a) * t) * 360) / Math.PI; c.updateProjectionMatrix();
    c.position.copy(this.eye); c.rotation.set(this.pitch + this.kick.y, this.yaw + this.kick.x, -this.lean * LEAN.roll);
  }

  step(dt) {
    const want = this.lockAds || this.aiming ? 1 : 0;
    this.aim += Math.sign(want - this.aim) * Math.min(Math.abs(want - this.aim), dt / ADS_TIME);
    this.leanAt += Math.sign(this.leanTo - this.leanAt) * Math.min(Math.abs(this.leanTo - this.leanAt), dt / LEAN.time);
    this.lean = Math.sin((this.leanAt * Math.PI) / 2); this.eye.x = this.lean * LEAN.shift;
    this.clock += dt; for (const t of this.targets) if (t.trail) { t.trail.push({ at: this.clock, pos: t.pos.clone(), eye: this.eye.clone() }); while (t.trail[0].at < this.clock - SCREEN_DELAY * 2) t.trail.shift(); }
    for (const t of this.targets) if (t.kind === 'ball') t.mesh.scale.setScalar(Math.min(t.grow, t.mesh.scale.x + dt * t.grow * 14));
    for (const f of [...this.fx]) {
      f.life -= dt; f.mesh.material.opacity = Math.max(0, f.life / f.all);
      if (f.still) { /* bullet marks only fade */ } else if (f.ring) f.mesh.scale.setScalar(0.25 + (1 - f.life / f.all) * 0.6); else { f.mesh.position.addScaledVector(f.v, dt); f.v.y -= 6 * dt; }
      if (f.life <= 0) { this.scene.remove(f.mesh); f.mesh.material.dispose(); this.fx.splice(this.fx.indexOf(f), 1); }
    }
    this.sync();
  }
  render() {
    for (const t of this.targets) {
      if (!t.shade) { t.shade = this.room.blob(); this.scene.add(t.shade); }
      const up = t.kind === 'ball' ? t.pos.y : 0.35, w = t.kind === 'ball' ? t.r * 2 * (1.2 + up * 0.35) : 1.15; t.shade.visible = t.mesh.visible && up < 5; t.shade.position.x = t.pos.x; t.shade.position.z = t.pos.z; t.shade.scale.setScalar(w);
    }
    this.room.render(this.camera);
  }
  dispose() { this.detach?.(); this.scene.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose(); } }); this.room.dispose(); this.renderer.dispose(); }

  /** Walls a drill puts in front of the player: 'doors', 'door', 'pillar' or 'none'. */
  setCover(kind) { this.room.setCover(kind); }
}
