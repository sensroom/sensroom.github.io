// Everything Sensroom remembers. It always lives in this browser first, and cloud.js copies it to the player's account when they sign in.
// Two copies can be joined in any order with the same result, so PCs and tabs never overwrite each other:
// every setting keeps the time it changed, runs are only ever added together, and deleted presets leave a marker.
import { ASPECTS, DEFAULTS, SCOPE_KEYS } from './sens.js';
const GUEST = 'sensroom', MAX_RUNS = 1000, MAX_PRESETS = 30;
/** The settings a preset holds, and the ones a computer can keep to itself. */
export const SENS = ['dpi', 'h', 'v', 'fov', 'mult', 'xfactor', 'ads', 'aspect', 'view', 'toggleAds', 'invert'];
const PRESET = [...SENS, 'sound', 'cross'];
const START = { ...DEFAULTS, ads: { ...DEFAULTS.ads }, view: 'fill', invert: false, toggleAds: false, toggleLean: false, sound: true, gun: 'r4c', barrel: 'flash', grip: 'vertical', kit: 1, cross: '#7dffb0', level: 0, isSet: false };
const fresh = () => ({ v: 2, settings: { ...START, ads: { ...START.ads } }, when: {}, history: [], finder: null, presets: {}, wiped: 0, own: null });

// ---- checking ------------------------------------------------------------------------------------------
// Saved data can come from an old version, a hand-edited file or a server, so nothing is used until it passes here.
const num = (a, b) => (x) => typeof x === 'number' && x >= a && x <= b, yes = (x) => typeof x === 'boolean', word = (x) => typeof x === 'string' && /^[\w-]{1,24}$/.test(x);
const RULES = { dpi: num(100, 32000), h: num(1, 100), v: num(1, 100), fov: num(60, 90), mult: num(0.0001, 1), xfactor: num(0.0001, 1), ads: (x) => !!x && SCOPE_KEYS.every((k) => num(1, 200)(x[k])), aspect: (x) => typeof x === 'string' && Object.hasOwn(ASPECTS, x), view: (x) => ['fill', 'wide', 'bars'].includes(x), toggleAds: yes, toggleLean: yes, invert: yes, sound: yes, isSet: yes, gun: word, barrel: word, grip: word, kit: num(0, 9), level: (x) => [0, 1, 2].includes(x), cross: (x) => /^#[0-9a-f]{6}$/i.test(x) };
const time = (x) => (num(0, 4e15)(x) ? x : 0), plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => plain(o) && Object.hasOwn(o, k) && RULES[k](o[k])).map((k) => [k, k === 'ads' ? Object.fromEntries(SCOPE_KEYS.map((s) => [s, o.ads[s]])) : o[k]]));
/** Numbers, short plain words, lists and objects only. */
function simple(x, deep = 0) {
  if (x === null || typeof x === 'boolean' || Number.isFinite(x)) return x; if (typeof x === 'string') return /^[\w .,%:-]{0,60}$/.test(x) ? x : ''; if (deep > 4 || typeof x !== 'object') return null;
  return Array.isArray(x) ? x.slice(0, 2000).map((y) => simple(y, deep + 1)) : Object.fromEntries(Object.entries(x).slice(0, 60).filter(([k]) => /^[\w.]{1,24}$/.test(k) && k !== '__proto__').map(([k, y]) => [k, simple(y, deep + 1)]));
}
const run = (r) => { if (!plain(r) || !word(r.id) || !Number.isFinite(r.score) || !time(r.at) || !RULES.level(r.level)) return null; const o = { id: r.id, level: r.level, score: r.score, at: r.at }; for (const k of ['hits', 'shots']) if (Number.isFinite(r[k])) o[k] = r[k]; if (plain(r.setup)) o.setup = pick(r.setup, ['gun', 'barrel', 'grip']); if (word(r.k)) o.k = r.k; return o; };
export const cleanName = (t) => String(t ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, 30);
export function clean(d) {
  const o = fresh(); if (!plain(d)) return o;
  const s = plain(d.settings) ? { ...d.settings } : {};
  // Recoil used to start with a bare gun, which kicks far more than the guns people play. Move untouched setups over once.
  if (plain(d.settings) && !s.kit) { if ((s.barrel ?? 'none') === 'none' && (s.grip ?? 'none') === 'none') Object.assign(s, { barrel: 'flash', grip: 'vertical' }); s.kit = 1; }
  const got = { ...pick(s, Object.keys(RULES)) }; Object.assign(o.settings, got); o.wiped = time(d.wiped);
  // Files from before accounts have no times. Count them as the oldest real choice there is.
  for (const k of Object.keys(got)) { const t = plain(d.when) ? time(d.when[k]) : d.settings.isSet ? 1 : 0; if (t) o.when[k] = t; }
  o.history = (Array.isArray(d.history) ? d.history : []).map(run).filter(Boolean);
  if (plain(d.finder) && Number.isFinite(d.finder.cm) && Array.isArray(d.finder.points) && Array.isArray(d.finder.curve) && d.finder.curve.length > 1) o.finder = { ...simple(d.finder), at: time(d.finder.at) };
  if (plain(d.presets)) for (const [id, p] of Object.entries(d.presets).slice(0, 200)) if (word(id) && plain(p) && time(p.at)) { const s = pick(p.settings, PRESET); if (p.gone) o.presets[id] = { gone: true, at: p.at }; else if (cleanName(p.name) && PRESET.every((k) => k in s)) o.presets[id] = { name: cleanName(p.name), settings: s, at: p.at }; }
  if (plain(d.own)) { const s = pick(d.own, SENS); if (SENS.every((k) => k in s)) o.own = s; }
  return o;
}

// ---- joining -------------------------------------------------------------------------------------------
const keyOf = (r) => r.k ?? `${r.at}.${r.id}.${r.score}`, text = (x) => JSON.stringify(x, (_, v) => (plain(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
/** Newer one wins. The same time on both sides is settled by content, so every PC picks the same one. */
const newer = (a, ta, b, tb) => (tb > ta || (tb === ta && text(b) > text(a)) ? b : a);
/** Joins two clean copies. join(a, b) equals join(b, a), and joining twice changes nothing. */
export function join(a, b) {
  const o = fresh(); o.wiped = Math.max(a.wiped, b.wiped); o.own = a.own;
  for (const k of Object.keys(RULES)) { const ta = (a.when[k] ?? 0) > o.wiped ? a.when[k] : 0, tb = (b.when[k] ?? 0) > o.wiped ? b.when[k] : 0; if (!ta && !tb) continue; o.settings[k] = !tb ? a.settings[k] : !ta ? b.settings[k] : newer(a.settings[k], ta, b.settings[k], tb); o.when[k] = Math.max(ta, tb); }
  o.history = [...new Map([...a.history, ...b.history].map((r) => [keyOf(r), r])).values()].filter((r) => r.at > o.wiped).sort((x, y) => x.at - y.at || (keyOf(x) < keyOf(y) ? -1 : 1)).slice(-MAX_RUNS);
  const f = [a.finder, b.finder].filter((x) => x && x.at > o.wiped); o.finder = f.length === 2 ? newer(f[0], f[0].at, f[1], f[1].at) : f[0] ?? null;
  for (const id of new Set([...Object.keys(a.presets), ...Object.keys(b.presets)])) { const x = a.presets[id], y = b.presets[id], p = !x ? y : !y ? x : newer(x, x.at, y, y.at); if (p.at > o.wiped) o.presets[id] = p; }
  return o;
}

// ---- the copy in this browser --------------------------------------------------------------------------
let who = null, data = fresh(); const listeners = new Set();
const name = (id = who) => (id ? `${GUEST}:${id}` : GUEST);
function read(id = who) {
  try { const d = JSON.parse(localStorage.getItem(name(id))); if (!d) return null;
    return clean(d); } catch (e) { console.warn('Saved data could not be read, starting fresh.', e); return null; }
}
const put = () => { try { localStorage.setItem(name(), JSON.stringify(data)); return true; } catch (e) { console.warn('Could not save.', e); return false; } };
/** Another tab may have saved since this one looked, so join with the disk before writing. */
function write() { const d = read(); if (d) data = join(data, d); const ok = put(); for (const f of listeners) f('here'); return ok; }
/** A time later than anything this copy has seen, even when this PC's clock runs behind another one. */
const now = () => Math.max(Date.now(), data.wiped + 1, ...Object.values(data.when).map((t) => t + 1), ...Object.values(data.presets).map((p) => p.at + 1));
const copy = (s) => ({ ...s, ads: { ...s.ads } }), id = () => crypto.randomUUID().slice(0, 13);
data = read() ?? data;
addEventListener('storage', (e) => { if (e.key !== name() && e.key !== null) return; const d = read(); if (!d) { data = fresh(); } else { const own = d.own; data = join(data, d); data.own = own; } for (const f of listeners) f('tab'); });

export const store = {
  get settings() { return { ...data.settings, ...data.own }; }, get history() { return data.history; }, get finder() { return data.finder; }, get who() { return who; },
  /** Calls f('here' | 'tab' | 'cloud') after every change, with where it came from. */
  watch(f) { listeners.add(f); return () => listeners.delete(f); },
  set(patch) { const t = now(); for (const [k, v] of Object.entries(patch)) { if (!RULES[k]?.(v)) { console.warn('Not saved, bad value:', k); continue; } if (data.own && SENS.includes(k)) data.own[k] = v; else { data.settings[k] = k === 'ads' ? { ...v } : v; data.when[k] = t; } } return write(); },
  log(r) { data.history.push({ ...run({ ...r, at: Math.max(Date.now(), data.wiped + 1) }), k: id() }); if (data.history.length > MAX_RUNS) data.history.shift(); return write(); },
  saveFinder(f) { data.finder = { ...f, at: Math.max(Date.now(), data.wiped + 1, (data.finder?.at ?? 0) + 1) }; return write(); },
  /** setup is the gun and attachments for Recoil, and empty for every other drill. */
  runs(drill, level, setup) { return data.history.filter((r) => r.id === drill && r.level === level && (drill !== 'recoil' || (r.setup && setup && ['gun', 'barrel', 'grip'].every((k) => r.setup[k] === setup[k])))); },
  best(drill, level, setup) { return Math.max(0, ...this.runs(drill, level, setup).map((r) => r.score)); },
  wipe() { const t = now(); data = { ...fresh(), wiped: Math.max(t, ...data.history.map((r) => r.at)), own: null }; return write(); },

  get presets() { return Object.entries(data.presets).filter(([, p]) => !p.gone).map(([k, p]) => ({ id: k, ...p })).sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1)); },
  /** Saves settings under a name. Pass an id to change that preset, leave it out for a new one. */
  savePreset(label, settings, pid = id()) { const n = cleanName(label), s = pick(settings, PRESET); if (!n) throw new Error('Give the preset a name.'); if (!PRESET.every((k) => k in s)) throw new Error('These settings are not complete.'); if (!data.presets[pid] && this.presets.length >= MAX_PRESETS) throw new Error(`You can keep ${MAX_PRESETS} presets. Delete one first.`); data.presets[pid] = { name: n, settings: s, at: now() }; if (!write()) throw new Error('Your browser would not save this. Private windows can block saving.'); return pid; },
  dropPreset(pid) { if (data.presets[pid]) { data.presets[pid] = { gone: true, at: now() }; write(); } },
  usePreset(pid) { const p = data.presets[pid]; if (!p || p.gone) return false; return this.set({ ...copy(p.settings), isSet: true }); },
  /** The preset that matches the settings in use right now, if there is one. */
  get activePreset() { const s = text(pick(this.settings, PRESET)); return this.presets.find((p) => text(p.settings) === s) ?? null; },

  /** True while this computer keeps its own sensitivity instead of the account's. */
  get separate() { return !!data.own; },
  setSeparate(on) { if (on) data.own = copy(pick(this.settings, SENS)); else data.own = null; write(); },

  // ---- for cloud.js ----
  /** Switches to one player's copy, or back to the guest copy with null. */
  use(player) { who = player; data = read() ?? fresh(); for (const f of listeners) f('cloud'); },
  doc() { const { own, ...d } = join(data, fresh()); return d; },
  take(d) { const before = text(this.doc()); data = join(data, clean(d)); put(); const changed = text(this.doc()) !== before; if (changed) for (const f of listeners) f('cloud'); return changed; },
  /** The save, or the one given, as text that is the same on every PC when the contents are. */
  print(d) { const { own, ...x } = d ? join(clean(d), fresh()) : this.doc(); return text(x); },
  isEmpty: (d) => !d.history.length && !d.finder && !d.settings.isSet && !Object.values(d.presets).some((p) => !p.gone),
  guest() { const g = read(null); return g && !this.isEmpty(g) ? g : null; },
  /** Moves what was played before signing in over to the account. */
  adoptGuest() { const g = this.guest(); if (!g || !who) return; data = join(data, g); if (put()) localStorage.removeItem(name(null)); for (const f of listeners) f('here'); },
  forget(player) { localStorage.removeItem(name(player)); localStorage.removeItem(`${GUEST}-sync:${player}`); },
};
const day = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
/** Days in a row with a finished drill. Today not being done yet does not break it. */
export function streak(history, now = Date.now()) {
  const days = new Set(history.map((r) => day(r.at))); let n = 0; const d = new Date(day(now));
  if (!days.has(d.getTime())) d.setDate(d.getDate() - 1);
  while (days.has(d.getTime())) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
