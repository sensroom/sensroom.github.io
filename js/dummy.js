// The training dummy: one solid model made with TripoSG, standing and kneeling, loaded once for the whole site.
// The file also holds a lighter copy of the same shape. Shots are tested against that copy, so what you see is what you can hit.
import * as THREE from 'three';

const at = (name) => new URL(`../img/${name}`, import.meta.url).href;
const shape = { poses: [], index: null, head: 0 };
let model = null, loading = null;

function read(buf) {
  const [points, corners, hitPoints, hitCorners, head] = new Uint32Array(buf, 0, 5); let o = 20;
  const take = (Kind, n) => { const a = new Kind(buf, o, n); o += a.byteLength + (-a.byteLength & 3); return a; }, metres = (a) => Float32Array.from(a, (v) => v / 16384);
  const pos = [0, 1].map(() => metres(take(Int16Array, points * 3))), nor = [0, 1].map(() => take(Int8Array, points * 4)), uv = take(Uint16Array, points * 2), index = new THREE.BufferAttribute(take(Uint16Array, corners), 1), uvs = new THREE.BufferAttribute(uv, 2, true);
  const geo = pos.map((p, i) => new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)).setAttribute('normal', new THREE.BufferAttribute(nor[i], 4, true)).setAttribute('uv', uvs).setIndex(index));
  shape.poses = [0, 1].map(() => metres(take(Int16Array, hitPoints * 3))); shape.index = take(Uint16Array, hitCorners); shape.head = head; return geo;
}

async function fetchAll() {
  const tex = new THREE.TextureLoader(), [buf, map, normalMap] = await Promise.all([fetch(at('dummy.bin')).then((r) => { if (!r.ok) throw new Error(`dummy.bin: ${r.status}`); return r.arrayBuffer(); }), tex.loadAsync(at('dummy.webp')), tex.loadAsync(at('dummy-n.webp'))]);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = normalMap.anisotropy = 8;
  return (model = { geo: read(buf), mat: new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.62, envMapIntensity: 0.9 }) });
}
/** Resolves when the dummy can be drawn. Keeps trying if the connection drops. */
export function loadDummy() {
  return (loading ??= (async () => { for (;;) try { return await fetchAll(); } catch (e) { console.warn('Dummy not loaded, trying again:', e); await new Promise((r) => setTimeout(r, 2000)); } })());
}
/** A new dummy with its feet at 0, looking along +z. Empty until the model has loaded, then it fills in by itself. */
export function makeDummy(kneel) { const m = new THREE.Mesh(), fill = () => { m.geometry = model.geo[kneel ? 1 : 0]; m.material = model.mat; }; if (model) fill(); else loadDummy().then(fill); return m; }

/** First part hit by a ray from o along d, both in the dummy's own space: 'head', 'body' or null. */
export function strike(o, d, kneel) {
  const p = shape.poses[kneel ? 1 : 0], ix = shape.index; if (!ix) return null; let best = Infinity, part = null;
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const hx = d[1] * vz - d[2] * vy, hy = d[2] * vx - d[0] * vz, hz = d[0] * vy - d[1] * vx, det = ux * hx + uy * hy + uz * hz; if (det < 1e-12) continue; // facing away
    const sx = o[0] - p[a], sy = o[1] - p[a + 1], sz = o[2] - p[a + 2], u = sx * hx + sy * hy + sz * hz; if (u < 0 || u > det) continue;
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = d[0] * qx + d[1] * qy + d[2] * qz; if (v < 0 || u + v > det) continue;
    const t = (vx * qx + vy * qy + vz * qz) / det; if (t > 0 && t < best) { best = t; part = i < shape.head ? 'head' : 'body'; }
  }
  return part;
}
