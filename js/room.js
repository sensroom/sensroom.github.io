// How the range looks: hall, cover, lighting, characters. Nothing here affects aim or hit tests.
// Light is worked out once per corner point when the room loads and stored in the walls, so it costs nothing per frame.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HALF = 18, H = 9, LINE = 1.6;
const STRIPS = [-12, -4, 4, 12], STRIP_END = 14;
const WARM = [1, 0.95, 0.87], SKY = [0.46, 0.6, 0.86], CORAL = [1, 0.3, 0.16], COVE = [0.3, 0.58, 1];
const LAMPS = STRIPS.flatMap((x) => Array.from({ length: 12 }, (_, i) => [x, H - 0.3, -STRIP_END + 1.2 + i * 2.33]));

function rand(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/** Tiled panel picture: each tile gets its own tone, a dark joint and a lit bevel. */
function tiles({ base, joint, cols, rows, px, tone = 0.05, gap = 5, bevel = 4, grain = 0.03, seed = 7, detail }) {
  const c = document.createElement('canvas'); c.width = cols * px; c.height = rows * px; const g = c.getContext('2d'), rnd = rand(seed);
  g.fillStyle = joint; g.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const X = x * px + gap / 2, Y = y * px + gap / 2, S = px - gap;
    g.fillStyle = base; g.fillRect(X, Y, S, S);
    const t = (rnd() - 0.5) * 2 * tone; g.fillStyle = t > 0 ? `rgba(255,255,255,${t})` : `rgba(0,0,0,${-t * 1.6})`; g.fillRect(X, Y, S, S);
    const s = g.createLinearGradient(X, Y, X + S * 0.4, Y + S); s.addColorStop(0, 'rgba(255,255,255,.07)'); s.addColorStop(1, 'rgba(0,0,0,.09)'); g.fillStyle = s; g.fillRect(X, Y, S, S);
    g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(X, Y, S, bevel / 2); g.fillStyle = 'rgba(255,255,255,.09)'; g.fillRect(X, Y, bevel / 2, S);
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(X, Y + S - bevel, S, bevel); g.fillRect(X + S - bevel / 2, Y, bevel / 2, S);
    detail?.(g, X, Y, S, x, y, rnd);
  }
  for (let i = 0; i < cols * rows * 260; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},${rnd() * grain})`; g.fillRect(rnd() * c.width, rnd() * c.height, 1 + rnd() * 2, 1 + rnd() * 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}

function glowTexture(stops, w, h, radial) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const s = radial ? g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2) : g.createLinearGradient(0, 0, w, 0);
  for (const [at, col] of stops) s.addColorStop(at, col); g.fillStyle = s; g.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export const PILLAR = 0.25; // half the width of the lean pillar, just wider than one lean

/** Does the line from p to q pass through box b? */
export const blocked = (p, q, b) => {
  let a = 0.001, z = 1;
  for (let i = 0; i < 3; i++) { const d = q[i] - p[i]; if (Math.abs(d) < 1e-7) { if (p[i] <= b[i] || p[i] >= b[i + 3]) return false; continue; } let u = (b[i] - p[i]) / d, v = (b[i + 3] - p[i]) / d; if (u > v) [u, v] = [v, u]; a = Math.max(a, u); z = Math.min(z, v); if (a >= z) return false; }
  return true;
};

/** Light arriving at point p on a surface facing n. boxes throw shadows. */
function lightAt(p, n, boxes, glow) {
  let e = 0; const q = [p[0] + n[0] * 0.02, p[1] + n[1] * 0.02, p[2] + n[2] * 0.02];
  for (const s of LAMPS) {
    const x = s[0] - q[0], y = s[1] - q[1], z = s[2] - q[2]; if (y <= 0) continue; const r2 = x * x + y * y + z * z, c = x * n[0] + y * n[1] + z * n[2]; if (c <= 0) continue;
    if (boxes.length && boxes.some((b) => blocked(q, s, b))) continue; e += (c * y) / (r2 * r2);
  }
  // Corners get less bounced light
  let ao = 1; const room = [[0, -HALF], [0, HALF], [2, -HALF], [2, HALF], [1, 0], [1, H]];
  for (const [axis, at] of room) { const d = Math.abs(at - p[axis]), face = (at - p[axis]) * n[axis]; if (Math.abs(n[axis]) < 0.5 || face > 0) ao *= 1 - 0.5 * Math.exp(-d / 0.9); }
  for (const b of boxes) { const v = [0, 1, 2].map((i) => Math.max(b[i], Math.min(b[i + 3], q[i])) - q[i]), d = Math.hypot(...v); if (d > 0.025) { const f = (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) / d; if (f > 0) ao *= 1 - 0.6 * f * Math.exp(-d / 0.55); } }
  const k = e * 2.9, amb = (0.27 + (n[1] < -0.5 ? 0.07 : 0) + 0.05 * (p[1] / H)) * ao, out = [0, 0, 0];
  const cove = glow ? 0.42 * Math.exp(-p[1] / 0.5) : n[1] > 0.5 && p[1] < 0.01 ? 0.3 * Math.exp(-(HALF - Math.max(Math.abs(p[0]), Math.abs(p[2]))) / 0.9) : 0;
  const line = glow ? 0.42 * Math.exp(-(((p[1] - LINE) / 0.28) ** 2)) : 0;
  for (let i = 0; i < 3; i++) out[i] = k * ao * WARM[i] + amb * SKY[i] * 1.5 + cove * COVE[i] + line * CORAL[i];
  return out;
}

/** Collects lit flat surfaces that share one picture into a single mesh. */
class Lit {
  constructor() { this.p = []; this.uv = []; this.c = []; this.ix = []; }
  /** Rectangle from corner o along u and v; it faces u × v. tile is the size of one picture in metres. */
  face(o, u, v, tile, step, boxes = [], { glow = false, tint = [1, 1, 1] } = {}) {
    const lu = Math.hypot(...u), lv = Math.hypot(...v), n = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).normalize().toArray();
    const a = Math.max(1, Math.round(lu / step)), b = Math.max(1, Math.round(lv / step)), start = this.p.length / 3, U = u.map((k) => k / lu), V = v.map((k) => k / lv);
    for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) {
      const p = o.map((k, m) => k + (u[m] * i) / a + (v[m] * j) / b); this.p.push(...p);
      this.uv.push((p[0] * U[0] + p[1] * U[1] + p[2] * U[2]) / tile[0], (p[0] * V[0] + p[1] * V[1] + p[2] * V[2]) / tile[1]);
      this.c.push(...lightAt(p, n, boxes, glow).map((k, m) => k * tint[m]));
    }
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const k = start + j * (a + 1) + i; this.ix.push(k, k + 1, k + a + 2, k, k + a + 2, k + a + 1); }
    return this;
  }
  /** Box from [x0,y0,z0,x1,y1,z1]; the underside is added only when it can be seen. */
  box(b, tile, step, boxes, o) {
    const [x, y, z, X, Y, Z] = b, w = X - x, h = Y - y, d = Z - z;
    this.face([x, y, Z], [w, 0, 0], [0, h, 0], tile, step, boxes, o).face([X, y, z], [-w, 0, 0], [0, h, 0], tile, step, boxes, o);
    this.face([X, y, Z], [0, 0, -d], [0, h, 0], tile, step, boxes, o).face([x, y, z], [0, 0, d], [0, h, 0], tile, step, boxes, o);
    if (Y < H - 0.01) this.face([x, Y, Z], [w, 0, 0], [0, 0, -d], tile, step, boxes, o); if (y > 0.01) this.face([x, y, z], [w, 0, 0], [0, 0, d], tile, step, boxes, o); return this;
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.ix);
    return new THREE.Mesh(g, mat);
  }
}

const loose = (g) => (g.index ? g.toNonIndexed() : g);
const flat = (map, o = {}) => new THREE.MeshBasicMaterial({ map, vertexColors: true, dithering: true, ...o });

export class Room {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer; this.covers = {}; this.floors = {};
    scene.fog = new THREE.Fog(0x14233d, 16, 64); renderer.setClearColor(0x0a1220);
    scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x24385c, 1.25));
    const key = new THREE.DirectionalLight(0xfff0dc, 2.1); key.position.set(4, 10, 7); scene.add(key);
    const rim = new THREE.DirectionalLight(0x6ea8ff, 1.3); rim.position.set(-5, 5, -9); scene.add(rim);
    this.hall(); this.reflections(); this.figure();
    this.blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.blobMat = new THREE.MeshBasicMaterial({ map: glowTexture([[0, 'rgba(0,4,14,.85)'], [0.45, 'rgba(0,4,14,.45)'], [1, 'rgba(0,4,14,0)']], 128, 128, true), transparent: true, depthWrite: false, fog: false });
  }

  hall() {
    const s = this.scene, W = HALF * 2;
    const wallTex = tiles({ base: '#6d8ab6', joint: '#1c2a45', cols: 4, rows: 3, px: 256, tone: 0.07, gap: 5, seed: 11, detail: (g, X, Y, S, x, y) => { if ((x + y * 2) % 5 === 1) { g.fillStyle = 'rgba(0,0,0,.2)'; for (let i = 0; i < 6; i++) g.fillRect(X + S * 0.24, Y + S * (0.36 + i * 0.05), S * 0.52, S * 0.018); } } });
    const roofTex = tiles({ base: '#5d7498', joint: '#17233a', cols: 2, rows: 2, px: 256, gap: 8, tone: 0.05, seed: 5 });
    this.floorTex = tiles({ base: '#62779a', joint: '#1f2d48', cols: 2, rows: 2, px: 512, gap: 5, bevel: 3, tone: 0.045, grain: 0.05, seed: 3 });
    const wall = new Lit(), t = [12, 9], o = { glow: true };
    wall.face([-HALF, 0, -HALF], [W, 0, 0], [0, H, 0], t, 0.6, [], o).face([HALF, 0, HALF], [-W, 0, 0], [0, H, 0], t, 0.6, [], o);
    wall.face([-HALF, 0, HALF], [0, 0, -W], [0, H, 0], t, 0.6, [], o).face([HALF, 0, -HALF], [0, 0, W], [0, H, 0], t, 0.6, [], o);
    s.add(wall.mesh(flat(wallTex)));
    // Ribs break the long walls up and give the eye a sense of distance
    const ribs = new Lit(), rt = { glow: true, tint: [0.62, 0.66, 0.74] };
    for (const k of [-15, -9, -3, 3, 9, 15]) for (const e of [-1, 1]) {
      const a = e * HALF, b = a - e * 0.34, lo = Math.min(a, b), hi = Math.max(a, b);
      ribs.box([k - 0.24, 0, lo, k + 0.24, H, hi], t, 1, [], rt).box([lo, 0, k - 0.24, hi, H, k + 0.24], t, 1, [], rt);
    }
    s.add(ribs.mesh(flat(wallTex)));
    const roof = new Lit(); roof.face([-HALF, H, -HALF], [W, 0, 0], [0, 0, W], [4, 4], 1.5);
    for (const z of [-12, -6, 0, 6, 12]) roof.box([-HALF, H - 0.45, z - 0.2, HALF, H, z + 0.2], [4, 4], 1.5, [], { tint: [0.8, 0.8, 0.85] });
    s.add(roof.mesh(flat(roofTex)));

    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); s.add(m); return m; };
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.45, 2.2), fog: false }), shell = new THREE.MeshBasicMaterial({ color: 0x0b1424 });
    const halo = new THREE.MeshBasicMaterial({ map: glowTexture([[0, 'rgba(160,195,255,0)'], [0.5, 'rgba(190,212,255,.5)'], [1, 'rgba(160,195,255,0)']], 128, 4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    for (const x of STRIPS) {
      add(new THREE.BoxGeometry(0.62, 0.14, STRIP_END * 2 + 0.4), shell, x, H - 0.5, 0); add(new THREE.BoxGeometry(0.3, 0.05, STRIP_END * 2), lamp, x, H - 0.59, 0);
      add(new THREE.PlaneGeometry(2.6, STRIP_END * 2 + 1).rotateX(Math.PI / 2), halo, x, H - 0.63, 0);
    }
    // The coral line is head height, the one mark every Siege player needs to learn. Blue light marks the wall base.
    const coral = new THREE.MeshBasicMaterial({ color: 0xff5c39, fog: false, toneMapped: false }), cove = new THREE.MeshBasicMaterial({ color: 0x8cc4ff, fog: false, toneMapped: false });
    this.lines = []; for (const [mat, y, h, d] of [[coral, LINE, 0.05, 0.36], [cove, 0.05, 0.05, 0.36]]) for (const e of [-1, 1]) this.lines.push(add(new THREE.BoxGeometry(W - d * 2, h, 0.02), mat, 0, y, e * (HALF - d)), add(new THREE.BoxGeometry(0.02, h, W - d * 2), mat, e * (HALF - d), y, 0));

    // Polished floor: render() draws the hall upside down into a small picture and the floor shows it blurred.
    this.mirror = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.size = new THREE.Vector2();
    this.floorMat = flat(this.floorTex); this.floorU = { mirror: { value: this.mirror.texture }, res: { value: this.size } };
    this.floorMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.floorU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform sampler2D mirror; uniform vec2 res;').replace('#include <opaque_fragment>', `
        vec3 toEye = cameraPosition - vAt; float up = clamp(normalize(toEye).y, 0.0, 1.0);
        vec2 at = gl_FragCoord.xy / res; vec3 seen = vec3(0.0); float sum = 0.0;
        for (int i = -3; i <= 3; i++) for (int j = -1; j <= 1; j++) { float w = exp(-float(i * i) * 0.18 - float(j * j) * 0.6); seen += w * textureLod(mirror, at + vec2(float(j) * 0.0028, float(i) * 0.0062), 2.0).rgb; sum += w; }
        float shine = (0.16 + 0.5 * pow(1.0 - up, 3.0)) * (0.55 + 0.45 * smoothstep(0.03, 0.16, sampledDiffuseColor.b));
        outgoingLight = outgoingLight * (1.0 - shine * 0.55) + min(seen / sum, vec3(3.0)) * shine;
        #include <opaque_fragment>`);
    };
  }

  /** Small bright room used only for the shine on targets and figures. */
  reflections() {
    const env = new THREE.Scene(), box = (w, h, d, x, y, z, c, side = THREE.FrontSide) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c, side })); m.position.set(x, y, z); env.add(m); };
    box(20, 10, 20, 0, 2, 0, new THREE.Color(0.09, 0.15, 0.28), THREE.BackSide); box(20, 0.1, 20, 0, -2.9, 0, new THREE.Color(0.1, 0.14, 0.22));
    for (const x of [-6, -2, 2, 6]) box(0.7, 0.1, 17, x, 6.8, 0, new THREE.Color(14, 13.4, 12.4)); box(20, 0.15, 0.1, 0, 0, 9.8, new THREE.Color(3, 0.8, 0.4)); box(6, 3, 0.1, 0, 3.6, 9.7, new THREE.Color(1.5, 1.9, 2.8));
    const p = new THREE.PMREMGenerator(this.renderer); this.env = p.fromScene(env, 0.02); this.scene.environment = this.env.texture; this.scene.environmentIntensity = 0.8; p.dispose(); env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  /** Walls a drill puts in front of the player, plus a floor lit to match their shadows. */
  setCover(kind) {
    if (this.kind === kind) return; this.kind = kind;
    if (this.cover) this.scene.remove(this.cover); if (this.floor) this.scene.remove(this.floor);
    this.cover = this.covers[kind] ??= this.makeCover(kind); this.floor = this.cover.userData.floor; this.scene.add(this.cover, this.floor);
  }

  makeCover(kind) {
    const g = new THREE.Group(), T = 3.6, slabs = []; let z = 0, d = 0, doors = [];
    if (kind === 'doors') { z = -8; d = 0.125; doors = [-5, 0, 5]; const e = [-11, -5.6, -4.4, -0.6, 0.6, 4.4, 5.6, 11]; for (let i = 0; i < 8; i += 2) slabs.push([e[i], 0, z - d, e[i + 1], T, z + d]); for (const x of doors) slabs.push([x - 0.6, 2.3, z - d, x + 0.6, T, z + d]); }
    if (kind === 'door') { z = -7; d = 0.125; doors = [0]; slabs.push([-6.65, 0, z - d, -0.65, T, z + d], [0.65, 0, z - d, 6.65, T, z + d], [-0.65, 2.3, z - d, 0.65, T, z + d]); }
    if (kind === 'pillar') slabs.push([-PILLAR, 0, -1.65, PILLAR, H, -1.35]);
    const floor = new Lit().face([-HALF, 0, HALF], [HALF * 2, 0, 0], [0, 0, -HALF * 2], [3, 3], slabs.length ? 0.4 : 0.9, slabs); g.userData.floor = floor.mesh(this.floorMat); g.userData.floor.renderOrder = -1; g.userData.slabs = slabs;
    if (!slabs.length) return g;
    this.coverTex ??= tiles({ base: '#c9d3e2', joint: '#5b6a83', cols: 2, rows: 2, px: 512, gap: 4, bevel: 3, tone: 0.025, grain: 0.025, seed: 23 });
    this.metal ??= new THREE.MeshStandardMaterial({ color: 0x1a2740, roughness: 0.38, metalness: 0.75 }); this.led ??= new THREE.MeshBasicMaterial({ color: 0xff5c39, toneMapped: false });
    const skin = new Lit(); for (const b of slabs) skin.box(b, [2.4, 2.4], 0.2, slabs, { tint: [1.02, 1, 0.97] }); g.add(skin.mesh(flat(this.coverTex)));
    const solid = [], lit = [], part = (list, w, h, dp, x, y, zz, r = 0) => list.push(loose(r ? new RoundedBoxGeometry(w, h, dp, 2, r) : new THREE.BoxGeometry(w, h, dp)).translate(x, y, zz));
    for (const b of slabs) { const w = b[3] - b[0], x = (b[0] + b[3]) / 2, zz = (b[2] + b[5]) / 2, dp = b[5] - b[2]; if (b[1] === 0) part(solid, w + 0.02, 0.16, dp + 0.05, x, 0.08, zz); if (b[4] < H) part(solid, w + 0.02, 0.07, dp + 0.06, x, b[4] + 0.03, zz); }
    const half = kind === 'door' ? 0.65 : 0.6;
    for (const x of doors) {
      for (const e of [-1, 1]) part(solid, 0.1, 2.36, 0.38, x + e * (half + 0.03), 1.18, z, 0.02); part(solid, half * 2 + 0.16, 0.12, 0.38, x, 2.35, z, 0.02);
      for (const f of [-1, 1]) part(lit, half * 2 - 0.1, 0.025, 0.02, x, 2.35, z + f * 0.195);
    }
    if (kind === 'pillar') for (const e of [-1, 1]) part(solid, 0.05, H, 0.34, e * (PILLAR - 0.02), H / 2, -1.5, 0.015);
    g.add(new THREE.Mesh(mergeGeometries(solid), this.metal)); if (lit.length) g.add(new THREE.Mesh(mergeGeometries(lit), this.led)); return g;
  }

  /** Training robot. Head centre at 1.6 m with a 0.135 m radius, the same ball the hit test uses. */
  figure() {
    const R = (w, h, d, r) => loose(new RoundedBoxGeometry(w, h, d, 4, r)), S = (r) => new THREE.SphereGeometry(r, 32, 22).toNonIndexed(), C = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 18).toNonIndexed(), Y = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 24).toNonIndexed(), O = (r, t) => new THREE.TorusGeometry(r, t, 10, 28).toNonIndexed();
    const sets = { up: { shell: [], dark: [], tint: [], glow: [], eye: [] }, low: { shell: [], dark: [], tint: [] } };
    const put = (w, m, g, x, y, z, rx = 0, ry = 0, rz = 0) => sets[w][m].push(g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)));
    // Head: coral ball, dark face plate, two ring eyes from the logo, ear caps
    put('up', 'tint', S(0.135), 0, 1.6, 0); put('up', 'dark', new THREE.SphereGeometry(0.1385, 32, 20, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.34, Math.PI * 0.3).toNonIndexed(), 0, 1.6, 0);
    for (const x of [-1, 1]) { put('up', x > 0 ? 'eye' : 'glow', O(0.0215, 0.0065), x * 0.043, 1.605, 0.1345, 0, x * 0.3); put('up', 'dark', Y(0.045, 0.045, 0.03), x * 0.128, 1.6, 0, 0, 0, Math.PI / 2); }
    put('up', 'eye', S(0.008), 0.0425, 1.605, 0.1335); put('up', 'dark', Y(0.055, 0.075, 0.1), 0, 1.445, 0);
    // Chest, vest and pouches
    put('up', 'shell', R(0.46, 0.36, 0.28, 0.1), 0, 1.22, 0); put('up', 'dark', R(0.36, 0.3, 0.32, 0.05), 0, 1.2, 0.012); put('up', 'tint', R(0.2, 0.035, 0.02, 0.008), 0, 1.3, 0.175);
    for (const x of [-0.11, 0, 0.11]) put('up', 'shell', R(0.085, 0.11, 0.05, 0.015), x, 1.13, 0.185); put('up', 'dark', C(0.13, 0.1), 0, 0.98, 0); put('up', 'shell', R(0.34, 0.14, 0.24, 0.05), 0, 0.86, 0); put('up', 'dark', R(0.36, 0.045, 0.26, 0.02), 0, 0.93, 0);
    // Arms on the rifle
    for (const x of [-1, 1]) { put('up', 'shell', S(0.1), x * 0.27, 1.32, 0); put('up', 'tint', O(0.078, 0.012), x * 0.285, 1.25, 0.02, Math.PI / 2); put('up', 'dark', C(0.055, 0.16), x * 0.29, 1.17, 0.04, -0.35, 0, x * 0.08); put('up', 'dark', S(0.058), x * 0.285, 1.06, 0.09); }
    put('up', 'shell', C(0.06, 0.2), 0.2, 1.12, 0.2, -1.25, 0, 0.7); put('up', 'shell', C(0.06, 0.26), -0.16, 1.13, 0.24, -1.2, 0, -0.75); put('up', 'dark', S(0.06), 0.09, 1.18, 0.3); put('up', 'dark', S(0.06), -0.04, 1.2, 0.42);
    put('up', 'dark', R(0.055, 0.1, 0.42, 0.015), 0.06, 1.23, 0.34); put('up', 'dark', Y(0.014, 0.014, 0.24).rotateX(Math.PI / 2), 0.06, 1.245, 0.64); put('up', 'dark', R(0.04, 0.15, 0.07, 0.012), 0.06, 1.12, 0.4, 0.2); put('up', 'dark', R(0.035, 0.05, 0.09, 0.01), 0.06, 1.305, 0.32);
    // Legs
    for (const x of [-1, 1]) { put('low', 'dark', C(0.085, 0.2), x * 0.115, 0.68, 0); put('low', 'shell', R(0.17, 0.2, 0.19, 0.05), x * 0.12, 0.68, 0.01); put('low', 'dark', S(0.075), x * 0.12, 0.49, 0.01); put('low', 'tint', R(0.1, 0.1, 0.05, 0.02), x * 0.12, 0.495, 0.075); put('low', 'shell', R(0.16, 0.3, 0.17, 0.06), x * 0.125, 0.29, 0); put('low', 'dark', R(0.15, 0.1, 0.29, 0.04), x * 0.13, 0.05, 0.045); }
    const M = (o) => new THREE.MeshStandardMaterial(o), mats = { shell: M({ color: 0xe4e9f2, roughness: 0.34 }), dark: M({ color: 0x18233a, roughness: 0.42, metalness: 0.35 }), tint: null, glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.9, 2.1) }), eye: new THREE.MeshBasicMaterial({ color: 0xff6a45, toneMapped: false }) };
    this.fig = { mats, geo: Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([m, l]) => [m, mergeGeometries(l)]))])) };
  }

  tint(color) { return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.32, roughness: 0.22, envMapIntensity: 1.1 }); }

  dummy(color, crouch) {
    const g = new THREE.Group(), tint = this.tint(color); g.userData.own = [tint];
    for (const k of ['up', 'low']) { const p = new THREE.Group(); for (const [m, geo] of Object.entries(this.fig.geo[k])) p.add(new THREE.Mesh(geo, this.fig.mats[m] ?? tint)); g.add(p); if (k === 'up') p.position.y = -crouch; else p.scale.y = 1 - crouch / 0.86; } return g;
  }

  blob() { const m = new THREE.Mesh(this.blobGeo, this.blobMat); m.position.y = 0.012; m.renderOrder = 0; return m; }

  render(camera) {
    const r = this.renderer, s = this.scene, w = this.mirror; r.getDrawingBufferSize(this.size);
    const W = Math.max(1, this.size.x >> 1), HH = Math.max(1, this.size.y >> 1); if (w.width !== W || w.height !== HH) w.setSize(W, HH);
    this.floor.visible = false; for (const l of this.lines) l.scale.y = 4; s.scale.y = -1; r.setRenderTarget(w); r.render(s, camera); r.setRenderTarget(null); s.scale.y = 1; this.floor.visible = true; for (const l of this.lines) l.scale.y = 1; r.render(s, camera);
  }

  dispose() { this.env.dispose(); this.mirror.dispose(); for (const c of Object.values(this.covers)) { c.userData.floor.geometry.dispose(); c.traverse((o) => o.geometry?.dispose()); } for (const k of Object.values(this.fig.geo)) for (const g of Object.values(k)) g.dispose(); for (const t of [this.floorTex, this.coverTex, this.blobMat.map]) t?.dispose(); }
}
