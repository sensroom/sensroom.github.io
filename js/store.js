// Everything Sensroom remembers lives in this browser. Nothing is sent anywhere.
import { DEFAULTS } from './sens.js';
const KEY = 'sensroom';
const fresh = () => ({ settings: { ...DEFAULTS, ads: { ...DEFAULTS.ads }, view: 'fill', invert: false, toggleAds: false, sound: true, gun: 'r4c', barrel: 'flash', grip: 'vertical', kit: 1, cross: '#7dffb0', level: 0, isSet: false }, history: [], finder: null });
let data = fresh();
try { const d = JSON.parse(localStorage.getItem(KEY)); if (d) {
  // Recoil used to start with a bare gun, which kicks far more than the guns people play. Move untouched setups over once.
  const old = d.settings; if (old && !old.kit) { if ((old.barrel ?? 'none') === 'none' && (old.grip ?? 'none') === 'none') Object.assign(old, { barrel: 'flash', grip: 'vertical' }); old.kit = 1; }
  data = { ...data, ...d, settings: { ...data.settings, ...d.settings, ads: { ...data.settings.ads, ...d.settings?.ads } } }; } } catch (e) { console.warn('Saved data could not be read, starting fresh.', e); }
const write = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { console.warn('Could not save.', e); return false; } };
export const store = {
  get settings() { return data.settings; }, get history() { return data.history; }, get finder() { return data.finder; },
  set(patch) { Object.assign(data.settings, patch); return write(); },
  log(run) { data.history.push({ ...run, at: Date.now() }); if (data.history.length > 1000) data.history.shift(); return write(); },
  saveFinder(f) { data.finder = { ...f, at: Date.now() }; return write(); },
  /** setup is the gun and attachments for Recoil, and empty for every other drill. */
  runs(id, level, setup) { return data.history.filter((r) => r.id === id && r.level === level && (id !== 'recoil' || (r.setup && setup && ['gun', 'barrel', 'grip'].every((k) => r.setup[k] === setup[k])))); },
  best(id, level, setup) { return Math.max(0, ...this.runs(id, level, setup).map((r) => r.score)); },
  wipe() { data = fresh(); return write(); },
};
const day = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
/** Days in a row with a finished drill. Today not being done yet does not break it. */
export function streak(history, now = Date.now()) {
  const days = new Set(history.map((r) => day(r.at))); let n = 0; const d = new Date(day(now));
  if (!days.has(d.getTime())) d.setDate(d.getDate() - 1);
  while (days.has(d.getTime())) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
