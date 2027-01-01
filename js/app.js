import { radPerCount, ASPECTS, SCOPES, SCOPE_KEYS, adsRatio, cm360, cmAds, cmHip, counts360, exactMultiplier, hipRad, horizontalFov, parseIni, sliderFor, verticalFov } from './sens.js';
import { DRILLS, LEVELS, WARMUPS, clicker } from './drills.js';
import { Finder, PLAN, block, settingsFor, totalSeconds } from './finder.js';
import { CHECKED, PROS } from './pros.js';
import { cleanName, store, streak } from './store.js';
import { cloud } from './cloud.js';
import { BARRELS, GRIPS, GUNS, GUNS_SOURCE, canBarrel, canGrip, fitted, howTo, patternSvg, spray, stats } from './guns.js';
import { CAPS, rankOf, rate } from './rating.js';
import { Session } from './play.js';
import { LENGTHS, dpiFrom, slide } from './dpi.js';
import { Range } from './range.js';
import { makeBot } from './bot.js';

export const LINKS = { discord: 'https://discord.gg/ex7xmdQrUD', instagram: '' };
// Refuse to run inside someone else's page, where a hidden frame could steal clicks.
if (top !== self) { document.body.textContent = 'Open Sensroom in its own tab.'; throw new Error('Sensroom does not run inside other pages.'); }
const main = document.getElementById('main'), stage = document.getElementById('stage'), $ = (s, r = main) => r.querySelector(s), $$ = (s, r = main) => [...r.querySelectorAll(s)];
let level = store.settings.level in LEVELS ? store.settings.level : 0, live = null, cleanup = null, toastTimer, page = '', opened = '', formTouched = false;

const adsRad = (s) => radPerCount(s, '1');
const num = (v, d = 1) => Number(v.toFixed(d)).toLocaleString('en-US', { maximumFractionDigits: d });
/** Text a person typed or another service sent, made safe to put in the page. */
const esc = (t) => String(t ?? '').replace(/[&<>"'`]/g, (c) => `&#${c.charCodeAt(0)};`);
const cmText = (c) => `${num(c)} cm`;
function toast(t) { const e = document.getElementById('toast'); e.textContent = t; e.className = 'show'; clearTimeout(toastTimer); toastTimer = setTimeout(() => (e.className = ''), 2600); }
async function copy(text, what) { try { await navigator.clipboard.writeText(text); toast(`${what} copied`); } catch { toast('Your browser blocked copying. Select the numbers and copy them by hand.'); } }
const touchOnly = () => !matchMedia('(any-pointer: fine)').matches;

// ---- starting sessions -------------------------------------------------------------------------------
function open(opts) {
  if (touchOnly()) { toast('Drills need a mouse. Open Sensroom on your computer.'); return; }
  live?.close(); opened = location.hash; stage.hidden = false; document.body.classList.add('playing');
  const end = (f) => (...a) => { stage.hidden = true; document.body.classList.remove('playing'); live = null; f?.(...a); };
  try { live = new Session(stage, { ...store.settings, ads: { ...store.settings.ads } }, { ...opts, done: end(opts.done), quit: end(opts.quit) }); } catch (e) { console.error(e); end()(); toast('Your browser could not start 3D graphics. Turn on hardware acceleration and reload.'); return; }
  live.go();
}
const setupFor = (id) => { if (id !== 'recoil') return; const s = store.settings, gun = GUNS[s.gun] ? s.gun : 'r4c'; return { gun, ...fitted(gun, s) }; };
function drillItem(id, lvl, secs) {
  const d = DRILLS[id], setup = setupFor(id), name = setup ? `${d.name}, ${GUNS[setup.gun].name}` : d.name;
  return { id, level: lvl, setup, name, secs: secs ?? d.secs, brief: { ...d.brief, picture: setup ? patternSvg(GUNS[setup.gun], setup, { w: 300, h: 400 }) : '' }, create: (g, rng) => d.create(g, lvl, rng, setup) };
}
/** A small window over the page. Returns the dialog, already open, and removes it once closed. */
function ask(html) {
  const d = document.createElement('dialog'); d.className = 'ask card'; d.innerHTML = html; document.body.append(d); d.addEventListener('close', () => d.remove()); d.addEventListener('mousedown', (e) => { if (e.target === d) d.close(); });
  d.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => d.close())); d.querySelector('[data-close]')?.addEventListener('click', () => d.close()); d.showModal(); return d;
}
/** Drills need a mouse. On a phone, help people get the site onto their PC instead. */
function sendToPc() {
  const url = 'https://sensroom.github.io/', d = ask(`<h2>You need a mouse for this</h2><p>Open <b>sensroom.github.io</b> on the PC you play Siege on. It runs in the browser, with nothing to install.</p><p class="row"><button class="btn" id="send">${navigator.share ? 'Send me the link' : 'Copy the link'}</button><button class="btn ghost" data-close>Close</button></p><p class="fine">On your phone you can still look up <a href="#/pros">pro settings</a> and <a href="#/recoil">recoil patterns</a>.</p>`);
  d.querySelector('#send').onclick = async () => { if (navigator.share) { try { await navigator.share({ title: 'Sensroom', text: 'Siege aim training. Open this on my PC.', url }); } catch { /* closed the share sheet */ } } else await copy(url, 'Link'); d.close(); };
}
let trying = false; // playing at a typical sensitivity until the page is closed
/** Runs `then` once there is a sensitivity to use. `must`: a typical one is not good enough, like for the finder. */
function needSens(then, must = false) {
  if (touchOnly()) return sendToPc(); if (store.settings.isSet || (trying && !must)) return then();
  const s = store.settings, field = (k, l, a, b, v) => `<label><span>${l}</span><input type="number" inputmode="decimal" name="${k}" min="${a}" max="${b}" step="any" value="${v}" required></label>`;
  const d = ask(`<h2>Match it to your Siege</h2><p>Copy these from Siege's options. Your mouse then turns exactly as far here as it does in game.</p><form novalidate><div class="fields three">${field('dpi', 'Mouse DPI', 100, 32000, '')}${field('h', 'Horizontal', 1, 100, '')}${field('v', 'Vertical', 1, 100, '')}${field('ads', 'ADS', 1, 200, s.ads['1'])}${field('fov', 'Field of view', 60, 90, s.fov)}<label><span>Aspect ratio</span><select name="aspect">${Object.keys(ASPECTS).map((a) => `<option ${a === s.aspect ? 'selected' : ''}>${a}</option>`).join('')}</select></label></div><p class="err" role="alert"></p><p class="row"><button class="btn">Save and play</button>${must ? '' : '<button type="button" class="btn ghost" id="try">Just let me try it</button>'}</p></form><p class="fine">DPI is set in your mouse's own software. <a href="#/settings?dpi">Measure it here</a> if you do not know it. Different sliders per scope, or want to drop in your settings file? <a href="#/settings">Use the full page</a>.</p>`);
  const f = d.querySelector('form'), names = { dpi: 'Mouse DPI', h: 'Horizontal', v: 'Vertical', ads: 'ADS', fov: 'Field of view' };
  f.onsubmit = (e) => {
    e.preventDefault(); const o = {};
    for (const k in names) { const i = f.elements[k], x = parseFloat(i.value); if (!(x >= +i.min && x <= +i.max)) { f.querySelector('.err').textContent = i.value ? `${names[k]} has to be between ${i.min} and ${i.max}.` : `Fill in ${names[k]}.`; i.focus(); return; } o[k] = x; }
    store.set({ dpi: o.dpi, h: o.h, v: o.v, fov: o.fov, aspect: f.elements.aspect.value, ads: Object.fromEntries(SCOPE_KEYS.map((k) => [k, o.ads])), isSet: true }); d.close(); then();
  };
  const t = d.querySelector('#try'); if (t) t.onclick = () => { trying = true; d.close(); then(); };
}
function playDrill(id) { needSens(() => open({ items: [drillItem(id, level)], done: (r) => finished(r, () => playDrill(id)), quit: route })); }
function playWarmup(id) { needSens(() => open({ items: WARMUPS[id].list.map(([d, s]) => drillItem(d, level, s)), done: (r) => finished(r, () => playWarmup(id), WARMUPS[id].name), quit: route })); }

/** Bar from 0 to 10 with a regular player marked, and the best this level can show. */
const meter = (r, lvl) => { const end = lvl < 2 ? [CAPS[lvl], `Top of ${LEVELS[lvl]}`] : [9, 'Champion']; return `<div class="meter" role="img" aria-label="${r.mark.toFixed(1)} out of 10. A regular player gets about 5. ${end[1]} is ${end[0]}."><i style="width:${r.mark * 10}%"></i><span style="left:50%">Regular player <b>${r.regular.toLocaleString('en-US')}</b></span><span style="left:${end[0] * 10}%">${end[1]} <b>${r.top.toLocaleString('en-US')}</b></span></div>`; };

function finished(runs, again, title) {
  const saved = runs.map(({ item, result }) => { const best = store.best(item.id, item.level, item.setup); store.log({ id: item.id, level: item.level, setup: item.setup, score: result.score, hits: result.hits, shots: result.shots }); return { item, result, best, r: rate(item.id, item.level, result.score, item.setup) }; });
  const overall = saved.reduce((s, x) => s + x.r.mark, 0) / saved.length, only = saved.length === 1 && saved[0].item, ids = Object.keys(DRILLS), after = only && ids[(ids.indexOf(only.id) + 1) % ids.length];
  show(`<section class="wrap results"><h1>${title ? `${title}: done` : saved[0].item.name}</h1><p class="lead">${streak(store.history)} day streak. ${title ? `You averaged <b>${overall.toFixed(1)} out of 10</b>, about ${rankOf(overall)}. You are warm. Go queue.` : `${LEVELS[saved[0].item.level]} level.`}</p>
  <div class="result-list">${saved.map(({ item, result, best, r }) => `<article class="card result"><header><div>${only ? '' : `<h2>${item.name}</h2>`}<p>Score ${result.score.toLocaleString('en-US')} ${result.score > best && best ? '<span class="tag hot">New best</span>' : best ? `<span class="tag">Best ${best.toLocaleString('en-US')}</span>` : '<span class="tag">First run</span>'}</p></div><p class="grade"><b>${r.mark.toFixed(1)}</b><span>out of 10<br>about ${r.rank}</span></p></header>${meter(r, item.level)}${r.capped ? `<p><b>That is as high as ${LEVELS[item.level]} goes.</b> Play it on ${LEVELS[item.level + 1]} to rank higher.</p>` : ''}<dl>${result.stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>${result.tip ? `<p>${result.tip}</p>` : ''}</article>`).join('')}</div>
  ${store.settings.isSet ? '' : '<div class="nextup"><p>That was at a typical sensitivity. Put in yours and it will feel like Siege.</p><button class="btn small" data-match>Use my sensitivity</button></div>'}${title ? nextUp() : ''}<details class="fine"><summary>What the mark means</summary><p>It compares you with what we expect from a regular ranked player (5) and a Champion (9). Easy stops at Platinum and Medium stops at Diamond. Champion is only on Hard, and every step up is bigger than the last. Those targets are our estimates. They are not averages from real players yet.</p></details>
  <p class="row"><button class="btn" data-again>Play again</button>${after ? `<button class="btn ghost" data-after>Next: ${DRILLS[after].name}</button>` : ''}${only && only.level < 2 && saved[0].r.mark >= CAPS[only.level] - 0.8 ? `<button class="btn ghost" data-harder>Try it on ${LEVELS[only.level + 1]}</button>` : ''}${only?.setup ? '<a class="btn ghost" href="#/recoil">Change gun</a>' : ''}<a class="btn ghost" href="#/drills">All drills</a></p></section>`);
  if (title) { $$('.nextup [data-drill]').forEach((b) => (b.onclick = () => playDrill(b.dataset.drill))); $$('.nextup [data-level]').forEach((b) => (b.onclick = () => { level = +b.dataset.level; store.set({ level }); location.hash = '#/drills'; })); }
  if ($('[data-harder]')) $('[data-harder]').onclick = () => { level = only.level + 1; store.set({ level }); playDrill(only.id); };
  if ($('[data-after]')) $('[data-after]').onclick = () => playDrill(after);
  if ($('[data-match]')) $('[data-match]').onclick = () => { trying = false; needSens(again); };
  $('[data-again]').onclick = again; $('[data-again]').focus({ preventScroll: true }); scrollTo(0, 0);
}

/** One suggestion: the drill you mark lowest on, or the next level once everything is easy. Needs three drills played. */
function nextUp() {
  const marks = Object.keys(DRILLS).map((id) => { const su = setupFor(id), r = store.runs(id, level, su).slice(-3); return { id, name: DRILLS[id].name, mark: r.length ? r.reduce((s, x) => s + rate(id, level, x.score, su).mark, 0) / r.length : null }; }).filter((m) => m.mark !== null);
  if (marks.length < 3) return ''; const low = marks.reduce((a, b) => (b.mark < a.mark ? b : a));
  const [text, button] = level < 2 && low.mark >= CAPS[level] - 0.8 ? [`You are near the top of ${LEVELS[level]} on every drill you play. Time for ${LEVELS[level + 1]}.`, `<button class="btn small" data-level="${level + 1}">Switch to ${LEVELS[level + 1]}</button>`] : [`<b>${low.name}</b> is your lowest at ${low.mark.toFixed(1)} out of 10, so it has the most to gain.`, `<button class="btn small" data-drill="${low.id}">Work on it</button>`];
  return `<div class="nextup"><p>${text}</p>${button}</div>`;
}

// ---- shared pieces -----------------------------------------------------------------------------------
const ICONS = {
  flick: '<path d="M6 34 30 14"/><circle cx="34" cy="11" r="6"/><path d="M6 26v8h8"/>', tracking: '<path d="M4 28c6-18 12 10 18-6s8-6 14-6"/><circle cx="36" cy="16" r="4"/>', micro: '<circle cx="20" cy="20" r="13"/><circle cx="25" cy="17" r="2.5"/><path d="M20 3v6M20 31v6M3 20h6M31 20h6"/>',
  switch: '<circle cx="9" cy="11" r="5"/><circle cx="31" cy="9" r="5"/><circle cx="31" cy="31" r="5"/><circle cx="9" cy="31" r="5"/><path d="M15 11h9M31 15v10M25 31H15"/>', headlevel: '<path d="M10 36V6h20v30"/><path class="hot" d="M2 15h36"/><circle cx="20" cy="15" r="4"/>', hold: '<path d="M4 34V8h11v26M25 34V8h11v26"/><path class="hot" d="M20 14v12M14 20h12"/>',
  peek: '<path d="M4 4h14v32H4z"/><circle cx="25" cy="13" r="5"/><path d="M22 20l6 16"/>', recoil: '<path d="M20 36C14 26 28 22 20 12"/><path class="hot" d="M14 12l6-7 6 7"/>', scoped: '<circle cx="20" cy="20" r="15"/><path class="hot" d="M20 12v16M12 20h16"/>', reaction: '<path d="M23 3 9 23h10l-2 14 14-20H21z"/>',
};
const icon = (id) => `<svg class="ico" viewBox="0 0 40 40" aria-hidden="true">${ICONS[id]}</svg>`;
const levelPicker = () => `<div class="seg" role="group" aria-label="Level">${LEVELS.map((l, i) => `<button aria-pressed="${i === level}" data-level="${i}">${l}</button>`).join('')}</div>`;
const drillCard = (id) => { const d = DRILLS[id], su = setupFor(id), b = store.best(id, level, su); return `<button class="card drill" data-drill="${id}">${icon(id)}<span class="meta">${d.skill}, ${d.secs} sec</span><strong>${d.name}</strong><span class="blurb">${d.blurb}</span><span class="foot">${id === 'recoil' ? 'Pick a gun' : b ? `Best ${rate(id, level, b, su).mark.toFixed(1)} out of 10` : 'Play'}</span></button>`; };
const warmCard = (id) => { const w = WARMUPS[id]; return `<button class="card warm" data-warm="${id}"><b class="mins">${w.mins}<small>min</small></b><span><strong>${w.name}</strong><span class="blurb">${w.note}</span><span class="chain">${w.list.map(([d]) => DRILLS[d].name).join(', ')}</span></span></button>`; };
function wire() { $$('[data-drill]').forEach((b) => (b.onclick = () => (b.dataset.drill === 'recoil' ? (location.hash = '#/recoil') : playDrill(b.dataset.drill)))); $$('[data-warm]').forEach((b) => (b.onclick = () => playWarmup(b.dataset.warm))); $$('[data-level]').forEach((b) => (b.onclick = () => { level = +b.dataset.level; store.set({ level }); const y = scrollY; route(); scrollTo(0, y); $(`[data-level="${level}"]`)?.focus({ preventScroll: true }); })); }

const sensLine = (s) => `${s.dpi} DPI, ${s.h} / ${s.v}, ${cmText(cmHip(s))} per turn`;
/** Quick switch between the player's own presets. Shown once there is one to switch to. */
const presetPicker = () => { const list = store.presets, on = store.activePreset; return list.length ? `<div class="presetbar"><label><span>Preset</span><select data-preset>${on ? '' : '<option value="" selected>Your current settings</option>'}${list.map((p) => `<option value="${p.id}" ${p.id === on?.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label><a href="#/settings?presets">Edit presets</a></div>` : ''; };
function wirePresets() { $$('[data-preset]').forEach((b) => (b.onchange = () => { const p = store.presets.find((x) => x.id === b.value); if (p && store.usePreset(p.id)) { redraw(); toast(`${p.name} is on. ${p.settings.dpi === undefined ? '' : `Set your mouse to ${p.settings.dpi} DPI.`}`); } })); }
const proCm = (p) => (p.dpi ? cm360(hipRad(p.h, p.mult ?? 0.02), p.dpi) : null);
/** Every mouse pro on one scale of distance per full turn, with the player marked. */
function scaleChart() {
  const list = PROS.filter((p) => p.dpi && !p.suspect).map((p) => ({ p, cm: proCm(p) })).sort((a, b) => a.cm - b.cm); const lo = Math.log(12), hi = Math.log(80), x = (c) => (100 * (Math.log(c) - lo)) / (hi - lo);
  const rows = []; const dots = list.map(({ p, cm }) => { const px = x(cm); let r = 0; while (rows[r] !== undefined && px - rows[r] < 3.1) r++; rows[r] = px; return `<a class="dot ${p.kind}" href="#/pros?${encodeURIComponent(p.name)}" style="left:${px.toFixed(2)}%;bottom:${r * 26 + 34}px" aria-label="${p.name}, ${cmText(cm)} per turn" data-tip="${p.name} ${cmText(cm)}">${p.name[0].toUpperCase()}</a>`; }).join('');
  const s = store.settings, me = cmHip(s); const you = s.isSet && me > 12 && me < 80 ? `<div class="you" style="left:${x(me).toFixed(2)}%"><span>You, ${cmText(me)}</span></div>` : '';
  return `<div class="scale" style="height:${rows.length * 26 + 78}px">${dots}${you}<div class="axis">${[15, 20, 30, 40, 50, 60, 80].map((c) => `<i style="left:${x(c).toFixed(2)}%">${c}</i>`).join('')}</div></div><p class="scale-ends"><span>Fast</span><span>cm of mouse for one full turn</span><span>Slow</span></p>`;
}

// ---- pages -------------------------------------------------------------------------------------------
function show(html) { cleanup?.(); cleanup = null; main.innerHTML = html; links(); }
function links() { for (const k of ['discord', 'instagram']) document.querySelectorAll(`[data-${k}]`).forEach((a) => { a.hidden = !LINKS[k]; if (LINKS[k]) { a.href = LINKS[k]; a.target = '_blank'; a.rel = 'noopener'; } }); }

function home() {
  const s = store.settings, n = streak(store.history);
  show(`<section class="hero"><canvas id="demo" aria-hidden="true"></canvas><div class="wrap"><h1>Find your sens.<br>Win your gunfights.</h1><p class="lead">Aim training for Rainbow Six Siege that runs in your browser at your exact in-game sensitivity.</p><p class="row">${touchOnly() ? '<button class="btn" data-pc>Send it to my PC</button><a class="btn ghost" href="#/pros">See pro settings</a>' : '<a class="btn" href="#/finder">Find my sensitivity</a><button class="btn ghost" data-warm="quick">3-minute warm-up</button>'}</p><p class="fine">${s.isSet ? `${store.activePreset ? `${esc(store.activePreset.name)}: set` : 'Set'} to ${s.h} / ${s.v} at ${s.dpi} DPI, ${cmText(cmHip(s))} per turn.${n ? ` ${n} day streak.` : ''}` : 'Free, no account needed. Matched to Year 11 Season 4.'}</p></div></section>
  <section class="wrap"><header class="head"><h2>Pick a drill</h2>${levelPicker()}</header>${nextUp()}<div class="grid drills">${Object.keys(DRILLS).map(drillCard).join('')}</div></section>
  <section class="band"><div class="wrap split"><div><h2>Ten minutes to the right number</h2><p>You play short rounds at hidden speeds. Sensroom measures how fast you hit, how well you track, and takes out the part that is only you warming up. You get one number to type into Siege.</p><p class="row"><a class="btn" href="#/finder">Start the test</a></p></div><ol class="steps"><li><b>Enter what you use now</b>Your DPI and sensitivity, or drop in your Siege settings file.</li><li><b>Play without knowing the speed</b>Five speeds first, then closer ones around your best.</li><li><b>Type in the result</b>A slider value, your scope sliders and how sure the test is.</li></ol></div></section>
  <section class="wrap"><header class="head"><h2>Where the pros sit</h2><a href="#/pros">See and copy all settings</a></header>${scaleChart()}</section>
  <section class="wrap"><h2>Warm-ups</h2><div class="grid three">${Object.keys(WARMUPS).map(warmCard).join('')}</div></section>
  <section class="band" ${LINKS.discord ? '' : 'hidden'}><div class="wrap split mid"><div><h2>Warmed up? Find a match.</h2><p>10-mans, 1v1s, 2v2s and tournaments run in the Sensroom Discord. Friday and Saturday nights are 10-man nights, 8 PM Eastern.</p></div><p class="row"><a class="btn" data-discord>Join the Discord</a></p></div></section>`);
  wire(); demo(); if ($('[data-pc]')) $('[data-pc]').onclick = sendToPc;
}

function demo() {
  const c = $('#demo'); if (matchMedia('(max-width:700px)').matches) { c.remove(); return; }
  let g; try { g = new Range(c, { ...store.settings, ads: { ...store.settings.ads }, fov: 60, aspect: '16:9' }); } catch (e) { console.warn('No 3D preview:', e); c.remove(); return; }
  let need = true; const fit = () => { const w = c.clientWidth, h = c.clientHeight; g.camera.aspect = w / h; g.camera.setViewOffset(w, h, -w * 0.23, 0, w, h); g.resize(w, h, Math.min(devicePixelRatio, 1.5)); need = true; }; const ro = new ResizeObserver(fit); ro.observe(c); fit();
  const d = clicker(g, Math.random, { r: 0.42, dist: 10, min: 9, max: 24, count: 4, limYaw: 17, limPitch: 11 }); g.onShot = (h) => d.shot(h); const bot = makeBot(g, Math.random, { skill: 0.55 });
  let raf, last = performance.now(), seen = true; const still = matchMedia('(prefers-reduced-motion:reduce)').matches; const io = new IntersectionObserver((e) => (seen = e[0].isIntersecting)); io.observe(c);
  const loop = (t) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); last = t; if (!seen || document.hidden || live) return;
    if (still) { if (need && g.room.ready) { need = false; for (let i = 0; i < 20; i++) g.step(0.02); g.render(); } return; } // one picture, drawn again only when the size changes
    bot(dt); d.step(dt); g.step(dt); g.render(); };
  raf = requestAnimationFrame(loop);
  cleanup = () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); g.dispose(); };
}

function drills() {
  show(`<section class="wrap page"><h1>Drills</h1><p class="lead">Ten drills, all at your Siege sensitivity. Each one shows you the rules first. Hold right click to aim down sights.</p>${presetPicker()}<header class="head"><h2>Warm-ups</h2>${levelPicker()}</header><div class="grid three">${Object.keys(WARMUPS).map(warmCard).join('')}</div><h2>Single drills</h2><div class="grid drills wide">${Object.keys(DRILLS).map(drillCard).join('')}</div><h2>What each one is for</h2><dl class="why">${Object.values(DRILLS).map((d) => `<div><dt>${d.name}</dt><dd>${d.why}${d.keys ? ` ${d.keys}.` : ''}</dd></div>`).join('')}</dl></section>`); wire(); wirePresets();
}

function recoil() {
  const su = setupFor('recoil'), gun = GUNS[su.gun], s = store.settings, n = stats(gun, su), types = [...new Set(Object.values(GUNS).map((g) => g.type))], best = store.best('recoil', level, su);
  const ten = spray(gun, su)[Math.min(10, gun.mag - 1)].y, cm = s.isSet ? ((ten * Math.PI) / 180 / adsRad(s).y / s.dpi) * 2.54 : 0, side = n.pull > 0 ? 'right' : 'left';
  const pick = (name, list, now, can) => `<div><span class="lab">${name}${can ? '' : `. The ${gun.name} cannot take one in Siege.`}</span><div class="seg" role="group" aria-label="${name}">${Object.entries(list).map(([k, v]) => `<button aria-pressed="${k === now}" data-set="${name.toLowerCase()}:${k}"${can || k === 'none' ? '' : ' disabled'}>${v.name}</button>`).join('')}</div></div>`;
  show(`<section class="wrap page"><h1>Recoil</h1><p class="lead">Pick the gun you play, learn where it kicks, then hold it on a head.</p><div class="gunroom"><div class="guns"><input type="search" id="findgun" placeholder="Find a gun" aria-label="Find a gun" autocomplete="off" spellcheck="false"><p class="fine" id="nogun" hidden>No gun by that name. Only guns that fire while you hold the button are here.</p><div class="gunlist">${types.map((t) => `<section><h2>${t}s</h2><div>${Object.values(GUNS).filter((g) => g.type === t).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })).map((g) => `<button class="gun" aria-pressed="${g.id === gun.id}" data-gun="${g.id}">${g.name}</button>`).join('')}</div></section>`).join('')}</div></div>
  <article class="card pad gunfacts"><div><h2>${gun.name}</h2><p class="fine">${gun.type}, ${gun.rpm} rounds a minute, ${gun.mag} in the magazine.</p><h3>How to control it</h3><ol class="pulls">${howTo(gun, su).map((r) => `<li><b>${r.from === r.to ? `Bullet ${r.from}` : `Bullets ${r.from} to ${r.to}`}</b> Pull ${r.text}.</li>`).join('')}</ol>${s.isSet ? `<p>At your sensitivity in a 1.0x, the first ten bullets take about <b>${cmText(cm)}</b> of mouse straight down.</p>` : ''}
  <dl class="more"><div><dt>Climb per bullet</dt><dd>${n.up.toFixed(2)}\u00b0</dd></div><div><dt>Average drift over the magazine</dt><dd>${Math.abs(n.pull) < 0.5 ? 'None' : `${Math.abs(n.pull).toFixed(1)}\u00b0 ${side}`}</dd></div><div><dt>Random, either side</dt><dd>${n.random.toFixed(1)}\u00b0</dd></div></dl>
  ${pick('Barrel', BARRELS, su.barrel, canBarrel(gun.id))}${pick('Grip', GRIPS, su.grip, canGrip(gun.id))}<p class="fine">Pick what your gun has on in Siege, because a bare gun kicks much harder.</p>
  <span class="lab">Level sets how far away the target is</span><p class="row">${levelPicker()}</p><p class="row"><button class="btn" id="fire">Practice the ${gun.name}</button>${best ? `<span class="fine">Best ${rate('recoil', level, best, su).mark.toFixed(1)} out of 10</span>` : ''}</p></div>
  <figure>${patternSvg(gun, su)}<figcaption>Every kick added up, for the ${gun.mag > 30 ? 'first 30 bullets' : 'whole magazine'}. Move your mouse the opposite way. If you never pull down, Siege stops the climb at 30\u00b0.</figcaption></figure></article></div>
  <h2>Why it is never exactly the same</h2><p>Siege adds a random sideways kick to every bullet. The dots are the average path, and that part you can learn. The shaded band is the random part, where 19 of 20 sprays land. Nobody can memorize it, so you correct it by eye.</p>
  <p class="fine">Recoil numbers come from <a href="${GUNS_SOURCE.url}" target="_blank" rel="noopener">${GUNS_SOURCE.name}</a>, a fan site that reads them from the game files. Checked for ${GUNS_SOURCE.checked}. Mouse and keyboard only.</p></section>`); wire();
  const again = (patch, focus) => { store.set(patch); const y = scrollY, l = $('.gunlist').scrollTop; recoil(); scrollTo(0, y); $('.gunlist').scrollTop = l; $(focus)?.focus({ preventScroll: true }); };
  const flat = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, ''), on = $('.gun[aria-pressed=true]'), list = $('.gunlist'); list.scrollTop = on.offsetTop - list.clientHeight / 2;
  $('#findgun').oninput = (e) => { const q = flat(e.target.value); let any = false; $$('.gunlist section').forEach((c) => { let some = false; c.querySelectorAll('.gun').forEach((b) => { b.hidden = !flat(b.textContent).includes(q); some ||= !b.hidden; }); c.hidden = !some; any ||= some; }); $('#nogun').hidden = any; };
  $('#findgun').onkeydown = (e) => { if (e.key === 'Enter') $('.gun:not([hidden])')?.click(); };
  $$('[data-gun]').forEach((b) => (b.onclick = () => again({ gun: b.dataset.gun }, `[data-gun="${b.dataset.gun}"]`))); $$('[data-set]').forEach((b) => (b.onclick = () => { const [k, v] = b.dataset.set.split(':'); again({ [k]: v }, `[data-set="${b.dataset.set}"]`); })); $('#fire').onclick = () => playDrill('recoil');
}

function finder() {
  const f = store.finder; const s = store.settings;
  show(`<section class="wrap page"><h1>Sensitivity finder</h1><p class="lead">Ten minutes of real aiming, then one number to type into Siege.</p>
  <div id="res"></div><div class="split"><div class="card pad"><h2>${f ? 'Before you test again' : 'Before you start'}</h2><ul class="ticks"><li>${s.isSet ? `Testing around your current ${s.h} / ${s.v} at ${s.dpi} DPI (${cmText(cmHip(s))} per turn). Not sure about the DPI? <a href="#/settings">Check it</a> first.` : 'Have your DPI and Siege sensitivity ready. You type them in when you press start.'}</li><li><button class="link" data-warm="quick">Play the 3-minute warm-up</button> first. Cold hands pull the answer off.</li><li>Clear enough desk to swipe your mouse all the way across.</li><li>Shoot at your normal pace. Each new speed gives you four seconds to adjust.</li><li>Got less time? Stop after round one and you still get a rough answer.</li></ul><p class="row"><button class="btn" id="go">${f?.samples ? 'Start over from zero' : 'Start the 10-minute test'}</button></p></div>
  <div><h2>What happens</h2><ol class="steps"><li><b>Warm-up, 33 seconds</b>At your current speed. Not scored.</li><li><b>Round one, about 5 minutes</b>Five speeds, each played twice, flicks then tracking.</li><li><b>Round two, about 4 minutes</b>Speeds on both sides of your best one. It moves closer after every pair.</li></ol></div></div></section>`);
  $('#go').onclick = () => needSens(() => startFinder(false), true); wire(); if (f) finderResult(f);
}

const FINDER_BRIEF = [
  { title: 'Warm-up', what: 'This gets your hand moving at the sensitivity you use now.', do: ['One ball shows up at a time. Snap to it and left click.', 'Shoot at the pace you would in a real match.'], score: 'Nothing here counts yet.', length: '33 seconds' },
  { title: 'Round one', what: 'Now the speed changes ten times. Some will feel wrong, and that is the point.', do: ['First four seconds: get a feel for the new speed.', 'Flick: snap to each ball and left click it.', 'Track: keep your crosshair on the moving ball. No clicking.'], score: 'How quick and clean your flicks are, and how long you stay on the moving ball.', length: 'Ten short tests, about 5 minutes' },
  { title: 'Round two', what: 'Same test, now with speeds just above and below your best one so far.', do: ['Get a feel for it, then flick, then track, like before.', 'Your best guess is updated as you go, so every test counts. Stay focused.'], score: 'Same as round one. Your result comes right after.', length: 'Eight short tests, about 4 minutes' },
];
function startFinder(more) {
  const s = { ...store.settings, ads: { ...store.settings.ads } }, old = more ? store.finder?.samples ?? [] : [], f = new Finder(s, Math.random, old);
  const finish = (early) => { location.hash = '#/finder'; try { const r = f.result(); store.saveFinder({ ...r, early, samples: [...old, ...f.samples].slice(-4 * (PLAN.one + PLAN.two)), dpi: s.dpi, was: cmHip(s), ratio: s.v / s.h }); finder(); $('#res').scrollIntoView({ block: 'start' }); } catch (e) { finder(); $('#res').innerHTML = `<p class="note">${e.message}</p>`; } };
  const item = () => { const t = f.next(), b = t.plan; return { name: `Round ${t.round === 1 ? 'one' : 'two'}, ${t.n} of ${t.of}`, quiet: true, cm: t.cm, scored: true, secs: b.settle + b.flick + b.track, settings: settingsFor(s, t.cm), create: (g, rng) => block(g, rng, b), brief: t.n === 1 ? FINDER_BRIEF[t.round] : null }; };
  open({
    items: [{ name: 'Warm-up', quiet: true, brief: FINDER_BRIEF[0], secs: PLAN.warm, create: (g, rng) => clicker(g, rng, { r: 0.36, dist: 11, min: 8, max: 38 }) }], gap: PLAN.gap,
    next(r, i) { if (i > 0) f.add(r); return f.samples.length < PLAN.one + PLAN.two ? [item()] : null; },
    done() { finish(false); },
    quit() { if (f.samples.length >= PLAN.one) finish(true); else { finder(); if (f.samples.length) toast('Stopped before the end of round one, so there is no result yet.'); } },
  });
}

function finderResult(f) {
  const s = store.settings, p = sliderFor(f.cm, f.dpi), v = Math.min(100, Math.max(1, Math.round(p.slider * f.ratio))), ex = exactMultiplier(f.cm, f.dpi, 50); const off = Math.abs(p.cm / f.cm - 1);
  const W = 640, H = 250, all = [...f.points, ...f.curve], X = (c) => 50 + ((Math.log(c) - Math.log(f.curve[0].cm)) / (Math.log(f.curve.at(-1).cm) - Math.log(f.curve[0].cm))) * (W - 80); const ys = all.map((q) => q.y), a = Math.min(...ys), b = Math.max(...ys), Y = (y) => H - 45 - ((y - a) / (b - a || 1)) * (H - 80);
  const result = { dpi: f.dpi, h: p.slider, v, mult: 0.02, xfactor: 0.02, ads: { '1': 50, '2.5': 50, '3.5': 50, '8': 50 } }, newAds = cmAds({ ...s, ...result }, '1');
  const change = f.cm / f.was - 1, tests = f.samples ? new Set(f.samples.map((q) => q.run)).size : 1;
  $('#res').innerHTML = `<div class="card pad answer"><h2>Your result</h2><div class="split"><div><p class="number">${p.slider}<small> / ${v}</small></p><p>Horizontal and vertical in Siege at ${f.dpi} DPI, with the default multiplier 0.02. That is ${cmText(p.cm)} per full turn${Math.abs(change) < 0.06 ? `, almost the ${cmText(f.was)} you started from` : `, ${Math.round(Math.abs(change) * 100)}% ${change > 0 ? 'slower' : 'faster'} than the ${cmText(f.was)} you started from`}.${s.isSet && Math.abs(newAds / cmAds(s, '1') - 1) > 0.06 ? ` Aiming down a 1.0x goes from ${cmText(cmAds(s, '1'))} to ${cmText(newAds)}.` : ''}</p>
  <p><span class="tag ${tests > 1 && f.confidence !== 'Low' ? 'hot' : ''}">${tests === 1 ? '1 test' : `${tests} tests`}</span> Your best is most likely between ${num(f.low)} and ${cmText(f.high)}.${f.edge ? ' Your best was at the edge of what was tested, so use this sensitivity for a few days and run the test again.' : ''}${f.confidence === 'Low' ? ' The rounds were too even to separate, so treat this as a starting point.' : ''}</p>${f.early ? '<p>You stopped after round one, so this is a rough answer. Play the full test when you have ten minutes.</p>' : f.samples ? `<p>${tests < 4 ? `One test gets you close, and each extra one gets closer. With simulated players, one test was typically 9% off their true best and two were 7% off. ${tests === 1 ? 'A second test on another day builds on this one.' : 'Your next test adds to these.'}` : 'Four tests is plenty. Play with this number for a while.'}</p>${tests < 4 ? '<p class="row"><button class="btn ghost" id="more">Sharpen it with another test</button></p>' : ''}` : ''}
  <p>Scopes: set 1.0x, 2.5x, 3.5x and 8.0x to <b>50</b>. Ubisoft built 50 to feel the same as hipfire at every zoom.</p>${off > 0.03 ? `<p>Siege sliders only take whole numbers, so ${p.slider} is ${Math.round(off * 100)}% off your exact ${cmText(f.cm)}. To hit it exactly, set MouseSensitivityMultiplierUnit=${ex.toFixed(6)} in GameSettings.ini and use 50 / ${Math.round(50 * f.ratio)}.</p>` : ''}
  <p class="row"><button class="btn" id="use">Use it in Sensroom</button><button class="btn ghost" id="cp">Copy settings</button></p></div>
  <figure><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Performance at each speed. Best at ${cmText(f.cm)} per turn."><rect x="${X(Math.max(f.low, f.curve[0].cm))}" y="20" width="${Math.max(2, X(Math.min(f.high, f.curve.at(-1).cm)) - X(Math.max(f.low, f.curve[0].cm)))}" height="${H - 65}" class="zone"/><path d="M${f.curve.map((q) => `${X(q.cm).toFixed(1)} ${Y(q.y).toFixed(1)}`).join('L')}" class="curve"/>${f.points.map((q) => `<circle cx="${X(q.cm).toFixed(1)}" cy="${Y(q.y).toFixed(1)}" r="5"${q.old ? ' class="old"' : ''}/>`).join('')}<path d="M${X(f.cm)} 14V${H - 42}" class="bestline"/><path d="M50 ${H - 42}H${W - 30}" class="base"/>${[15, 20, 30, 40, 60, 80, 100].filter((c) => c > f.curve[0].cm && c < f.curve.at(-1).cm).map((c) => `<text x="${X(c)}" y="${H - 22}">${c} cm</text>`).join('')}</svg><figcaption>Each dot is one test. Higher is better.${tests > 1 ? ' Faded dots are from your earlier tests.' : ''} The shaded part is where your best most likely is.</figcaption></figure></div></div>`;
  if ($('#more')) $('#more').onclick = () => needSens(() => startFinder(true), true);
  $('#use').onclick = () => { store.set({ ...result, isSet: true }); toast('Saved. Every drill now uses it.'); };
  $('#cp').onclick = () => copy(`Sensroom result\nDPI ${f.dpi}\nHorizontal ${p.slider}\nVertical ${v}\nMouseSensitivityMultiplierUnit 0.02\nADS 1.0x / 2.5x / 3.5x / 8.0x: 50\n${cmText(p.cm)} per 360`, 'Settings');
}

const adsText = (p) => ['1', '2.5', '3.5'].filter((k) => p.ads[k] != null).map((k) => `${SCOPES[k].label} ${p.ads[k]}`).join(', ');
const proText = (p) => [`${p.name} (${p.team})`, p.dpi ? `DPI ${p.dpi}` : 'Controller', `Horizontal ${p.h}`, `Vertical ${p.v}`, p.dpi ? `MouseSensitivityMultiplierUnit ${p.mult ?? '0.02 (not listed, default)'}` : '', `ADS ${adsText(p)}`, `FOV ${p.fov}`, `Aspect ratio ${p.aspect}`, `Source ${p.src}`].filter(Boolean).join('\n');
function pros(pick) {
  const s = store.settings;
  show(`<section class="wrap page"><h1>Pro and creator settings</h1><p class="lead">Copy them, or load one and feel it in a drill. Checked ${CHECKED}.</p>${scaleChart()}
  <div class="tools"><label class="search"><span>Find a player or team</span><input id="q" type="search" autocomplete="off"></label><div class="seg" role="group" aria-label="Show">${[['all', 'Everyone'], ['pro', 'Pros'], ['creator', 'Creators']].map(([k, t], i) => `<button data-kind="${k}" aria-pressed="${!i}">${t}</button>`).join('')}</div></div>
  <div class="grid pros" id="list"></div><p class="note" id="none" hidden>No player matches that. Check the spelling or clear the search.</p><p class="fine">Players change settings often and some sources lag behind. 5x and 12x sliders are left out because Siege replaced those scopes with 3.5x and 8x in Year 11 Season 3. Scope sliders feel different if your FOV is not the same as theirs.</p></section>`);
  let kind = 'all'; const q = $('#q'); if (pick) q.value = pick;
  const draw = () => {
    const t = q.value.trim().toLowerCase(); const list = PROS.map((p, i) => ({ p, i })).filter(({ p }) => (kind === 'all' || p.kind === kind) && (!t || p.name.toLowerCase().includes(t) || p.team.toLowerCase().includes(t)));
    $('#none').hidden = list.length > 0;
    $('#list').innerHTML = list.map(({ p, i }) => { const cm = proCm(p), m = cm && sliderFor(cm, s.dpi, s.mult); return `<article class="card proc"><header><h2>${p.name}</h2><span>${p.team}</span></header><dl class="trio"><div><dt>DPI</dt><dd>${p.dpi ?? 'Pad'}</dd></div><div><dt>Sens</dt><dd>${p.h} / ${p.v}</dd></div><div><dt>FOV</dt><dd>${p.fov}</dd></div></dl><dl class="more"><div><dt>Multiplier</dt><dd>${p.dpi ? p.mult ?? '0.02 (default, not listed)' : 'Controller'}</dd></div><div><dt>Scopes</dt><dd>${adsText(p)}</dd></div><div><dt>Aspect</dt><dd>${p.aspect}</dd></div>${cm ? `<div><dt>Full turn</dt><dd>${cmText(cm)}</dd></div>` : ''}${m && s.isSet && !p.suspect && (p.dpi !== s.dpi || (p.mult ?? 0.02) !== s.mult) ? `<div><dt>On your ${s.dpi} DPI</dt><dd>${m.exact > 100 || m.exact < 0.5 ? 'Out of slider range' : `${m.slider}${Math.abs(m.exact - m.slider) > 0.05 ? ` (exact ${num(m.exact, 2)})` : ''}`}</dd></div>` : ''}</dl>${p.note ? `<p class="fine">${p.note}</p>` : ''}<p class="row"><button class="btn small" data-copy="${i}">Copy</button>${p.dpi && !p.suspect ? `<button class="btn ghost small" data-try="${i}">Try it</button>` : ''}<a class="src" href="${p.src}" target="_blank" rel="noopener">Source</a></p></article>`; }).join('');
    $$('[data-copy]').forEach((b) => (b.onclick = () => copy(proText(PROS[b.dataset.copy]), `${PROS[b.dataset.copy].name}'s settings`)));
    $$('[data-try]').forEach((b) => (b.onclick = () => tryPro(PROS[b.dataset.try])));
  };
  q.oninput = draw; $$('[data-kind]').forEach((b) => (b.onclick = () => { kind = b.dataset.kind; $$('[data-kind]').forEach((o) => o.setAttribute('aria-pressed', o === b)); draw(); })); draw();
}
/** Plays Flick at a pro's true speed on the player's own DPI. Nothing about the player's setup is changed. */
function tryPro(p) {
  needSens(() => { const s = store.settings, mult = ((p.mult ?? 0.02) * p.dpi) / s.dpi; const ads = { ...s.ads, ...Object.fromEntries(Object.entries(p.ads).filter(([, v]) => v != null)) }; const it = { ...drillItem('flick', level, 45), name: `Flick at ${p.name}'s speed`, settings: { ...s, h: p.h, v: p.v, mult, xfactor: 0.02, fov: p.fov, aspect: p.aspect, ads } };
    open({ items: [it], done: ([r]) => { pros(); toast(`${r.result.hits} hits at ${p.name}'s speed. Your own settings are unchanged.`); }, quit: () => pros() }); }, true);
}

/** One card per preset. The one in use is marked. */
const presetCards = () => { const list = store.presets, on = store.activePreset; return list.length ? list.map((p) => `<article class="presetcard${p.id === on?.id ? ' on' : ''}" data-id="${p.id}"><div><h3>${esc(p.name)}</h3><p>${sensLine(p.settings)}</p></div><p class="row">${p.id === on?.id ? '<span class="tag hot">In use</span>' : `<button type="button" class="btn small" data-do="use">Use</button><button type="button" class="btn ghost small" data-do="update">Update to current</button>`}<button type="button" class="btn ghost small" data-do="rename">Rename</button><button type="button" class="btn ghost small" data-do="drop">Delete</button></p></article>`).join('') : '<p class="fine">Save your setup under a name, like "Main" or "Low sens", and switch back to it any time. You can keep 30.</p>'; };
function wirePresetCards() {
  const say = (e) => ($('#perr').textContent = e?.message ?? ''), again = (t) => { const y = scrollY; formTouched = false; settings(); scrollTo(0, y); if (t) toast(t); };
  $('#addpreset').onsubmit = (e) => { e.preventDefault(); const n = e.target.elements.name; try { if (!cleanName(n.value)) throw new Error('Give the preset a name.'); if (formTouched) throw new Error('You have changes below that are not saved yet. Press Save first, then make the preset.'); store.savePreset(n.value, store.settings); again(`${cleanName(n.value)} saved`); } catch (x) { say(x); n.focus(); } };
  $$('.presetcard').forEach((c) => { const p = store.presets.find((x) => x.id === c.dataset.id); if (!p) return; $$('[data-do]', c).forEach((b) => (b.onclick = () => { say();
    if (b.dataset.do === 'use') { store.usePreset(p.id); again(`${p.name} is on. Set your mouse to ${p.settings.dpi} DPI.`); }
    if (b.dataset.do === 'update') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Replace its numbers?'; return; } store.savePreset(p.name, store.settings, p.id); again(`${p.name} updated`); }
    if (b.dataset.do === 'drop') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Click again to delete'; return; } store.dropPreset(p.id); again('Preset deleted'); }
    if (b.dataset.do === 'rename') { const h = $('h3', c), f = document.createElement('form'); f.className = 'row'; f.innerHTML = '<input maxlength="30" aria-label="Preset name" required><button class="btn small">Save name</button>'; const i = $('input', f); i.value = p.name; h.replaceWith(f); i.focus(); i.select(); f.onsubmit = (e) => { e.preventDefault(); try { store.savePreset(i.value, p.settings, p.id); again(); } catch (x) { say(x); } }; i.onkeydown = (e) => { if (e.key === 'Escape') again(); }; }
  })); });
}

const FIELDS = [['dpi', 'Mouse DPI', 100, 32000, 1], ['h', 'Mouse sensitivity horizontal', 1, 100, 1], ['v', 'Mouse sensitivity vertical', 1, 100, 1], ['fov', 'Field of view', 60, 90, 1], ['mult', 'MouseSensitivityMultiplierUnit', 0.0001, 1, 'any'], ['xfactor', 'XFactorAiming', 0.0001, 1, 'any']];
function settings(jump) {
  formTouched = false; const s = store.settings; const f = ([k, l, a, b, st]) => `<label><span>${l}</span><input type="number" inputmode="decimal" name="${k}" min="${a}" max="${b}" step="${st}" value="${s[k]}" required></label>`;
  show(`<section class="wrap page"><h1>My sensitivity</h1><p class="lead">Copy these from Siege. Every drill then turns exactly as far as Siege does for the same mouse movement.</p>
  ${s.isSet || store.presets.length ? `<section id="presets" class="card pad presets"><div class="head"><h2>Your presets</h2><form id="addpreset" class="row"><label class="name"><span>Name</span><input name="name" maxlength="30" autocomplete="off" required></label><button class="btn small">Save current as preset</button></form></div><p class="err" id="perr" role="alert"></p><div class="presetlist">${presetCards()}</div></section>` : ''}
  ${store.separate ? '<p class="note">This computer keeps its own sensitivity. Changes here do not reach your other PCs. <a href="#/account">Change that</a></p>' : ''}
  <form id="f" class="split" novalidate><div class="card pad"><h2>Quick way</h2><label class="drop" id="drop"><input type="file" id="ini" accept=".ini,text/plain"><b>Drop in GameSettings.ini</b><span>Documents \\ My Games \\ Rainbow Six - Siege \\ your ID folder. Read on this computer only, never uploaded. DPI is not in the file, so set that yourself.</span></label><div id="notes"></div>
  <h2>By hand</h2><div class="fields">${FIELDS.slice(0, 4).map(f).join('')}<label><span>Aspect ratio in Siege</span><select name="aspect">${Object.keys(ASPECTS).map((a) => `<option ${a === s.aspect ? 'selected' : ''}>${a}</option>`).join('')}</select></label><label><span>How Siege fills your monitor</span><select name="view"><option value="fill" ${s.view === 'fill' ? 'selected' : ''}>Fills the whole screen</option><option value="wide" ${s.view === 'wide' ? 'selected' : ''}>16:9 area on a wider monitor</option><option value="bars" ${s.view === 'bars' ? 'selected' : ''}>Black bars, not stretched</option></select></label></div>
  <details id="dpi"><summary>Not sure of your DPI? Measure it</summary><ol class="how"><li>Lay one of these flat and line your mouse up with one end.</li><li>Click Start, slide the mouse in a straight line to the other end, then click.</li></ol><div class="row"><label><span>What you have</span><select id="len">${Object.entries(LENGTHS).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}</select></label><button type="button" class="btn ghost" id="slide">Start</button></div><p class="fine" id="dpiout" role="status">Longer is more accurate. Do it twice to be sure.</p></details>
  <h2>Scope sliders</h2><p class="fine">Advanced ADS sensitivity in Siege. If you use Standard, put the same number in all four.</p><div class="fields four">${SCOPE_KEYS.map((k) => [k, SCOPES[k]]).map(([k, o]) => `<label><span>${o.label}</span><input type="number" name="ads${k}" min="1" max="200" step="any" value="${s.ads[k]}" required></label>`).join('')}</div>
  <details ${s.mult !== 0.02 || s.xfactor !== 0.02 ? 'open' : ''}><summary>Only if you edited GameSettings.ini</summary><div class="fields">${FIELDS.slice(4).map(f).join('')}</div></details>
  <h2>In the drills</h2><div class="checks"><label><input type="checkbox" name="toggleAds" ${s.toggleAds ? 'checked' : ''}> Aim down sights is a toggle</label><label><input type="checkbox" name="toggleLean" ${s.toggleLean ? 'checked' : ''}> Lean is a toggle</label><label><input type="checkbox" name="invert" ${s.invert ? 'checked' : ''}> Inverted vertical</label><label><input type="checkbox" name="sound" ${s.sound ? 'checked' : ''}> Sound</label><label><input type="color" name="cross" value="${s.cross}"> Crosshair color</label></div>
  <p class="row"><button class="btn">Save</button><button type="button" class="btn ghost" id="check">Save and run the 360 check</button></p><p class="err" id="err" role="alert"></p></div>
  <aside><div class="card pad"><h2>What that means</h2><dl class="more" id="calc"></dl></div><p class="fine" id="est"></p></aside></form></section>`);
  const form = $('#f'); let ini = null;
  const read = () => { const d = new FormData(form), o = { ads: {} }; for (const [k, l, a, b] of FIELDS) { o[k] = parseFloat(d.get(k)); if (!(o[k] >= a && o[k] <= b)) throw new Error(`${l} has to be between ${a} and ${b}.`); } for (const k in SCOPES) { o.ads[k] = parseFloat(d.get(`ads${k}`)); if (!(o.ads[k] >= 1 && o.ads[k] <= 200)) throw new Error(`The ${SCOPES[k].label} slider has to be between 1 and 200.`); } o.aspect = d.get('aspect'); o.view = d.get('view'); o.cross = d.get('cross'); for (const k of ['toggleAds', 'toggleLean', 'invert', 'sound']) o[k] = d.has(k); return o; };
  const calc = () => { try { const o = read(), v = verticalFov(o.fov, ASPECTS[o.aspect]); $('#calc').innerHTML = `<div><dt>Hipfire full turn</dt><dd>${cmText(cmHip(o))}</dd></div><div><dt>Mouse counts per turn</dt><dd>${num(counts360(o), 0)}</dd></div>${SCOPE_KEYS.map((k) => [k, SCOPES[k]]).map(([k, c]) => `<div><dt>${c.label} full turn</dt><dd>${c.known ? '' : 'about '}${cmText(cmAds(o, k))}</dd></div>`).join('')}<div><dt>1.0x against hipfire</dt><dd>${Math.round(adsRatio(o.ads['1'], '1', v, o.xfactor) * 100)}%</dd></div><div><dt>Horizontal FOV</dt><dd>${num(horizontalFov(v, ASPECTS[o.aspect]))}\u00b0</dd></div>`; $('#err').textContent = ''; } catch (e) { $('#err').textContent = e.message; } };
  $('#est').textContent = '1.0x and 2.5x use the zoom numbers Ubisoft published. It has not published the exact zoom of 3.5x and 8.0x, so their full-turn distance is an estimate. A slider at 50 still feels the same as hipfire on screen.';
  form.oninput = () => { formTouched = true; calc(); }; calc(); if ($('#presets')) wirePresetCards(); if (jump === 'presets') $('#presets')?.scrollIntoView({ block: 'start' }); if (jump === 'dpi') { $('#dpi').open = true; $('#dpi').scrollIntoView({ block: 'center' }); }
  $('#slide').onclick = async () => {
    const out = $('#dpiout'), b = $('#slide'), cm = LENGTHS[$('#len').value][1]; b.textContent = 'Slide, then click';
    try {
      const c = await slide(b, (n) => { out.textContent = `${Math.round(n).toLocaleString('en-US')} counts`; });
      if (c === null) out.textContent = 'Stopped. Click Start to try again.'; else if (c < 300) out.textContent = 'That was too short to measure. Slide the full length, then click.';
      else { const r = dpiFrom(c, cm); out.innerHTML = `Measured ${Math.round(r.raw).toLocaleString('en-US')}, ${r.sure ? `so your mouse is set to <b>${r.dpi}</b>.` : 'which is not a usual setting. Try once more with a straight slide.'} <button type="button" class="btn small" id="usedpi">Use ${r.dpi}</button>`; $('#usedpi').onclick = () => { form.elements.dpi.value = r.dpi; formTouched = true; calc(); toast(`DPI set to ${r.dpi}. Press Save to keep it.`); }; }
    } catch (e) { out.textContent = e.message; } b.textContent = 'Start';
  };
  const save = () => { try { const o = read(); if (!store.set({ ...o, isSet: true })) { $('#err').textContent = 'Your browser would not save this. Private windows can block saving.'; return false; } formTouched = false; return true; } catch (e) { $('#err').textContent = e.message; return false; } };
  form.onsubmit = (e) => { e.preventDefault(); if (save()) { toast('Saved'); location.hash = '#/drills'; } }; $('#check').onclick = () => { if (save()) location.hash = '#/match'; };
  const load = async (file) => { if (!file) return; const box = $('#notes'); try { ini = parseIni(await file.text()); for (const k of ['h', 'v', 'fov', 'mult', 'xfactor']) form.elements[k].value = ini[k]; for (const k in SCOPES) form.elements[`ads${k}`].value = ini.ads[k]; box.innerHTML = ['Loaded. Now check your DPI and aspect ratio.', ...ini.notes].map((n) => `<p class="note">${n}</p>`).join(''); if (ini.mult !== 0.02 || ini.xfactor !== 0.02) $('details:not(#dpi)').open = true; formTouched = true; calc(); } catch (e) { box.innerHTML = '<p class="note"></p>'; box.firstChild.textContent = e.message; } };
  $('#ini').onchange = (e) => load(e.target.files[0]); const drop = $('#drop'); drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over'); drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); load(e.dataTransfer.files[0]); };
}

function match() {
  const s = store.settings;
  show(`<section class="wrap page"><h1>The 360 check</h1><p class="lead">Do not take our word for it. Prove the match with your own mouse in two minutes.</p><div class="split"><ol class="steps"><li><b>Mark your pad</b>Put two pieces of tape on your mouse pad, as far apart as you can swipe.</li><li><b>Swipe here</b>Start the check, face the coral post, and swipe from tape to tape. Read the degrees at the top.</li><li><b>Swipe in Siege</b>Load the Shooting Range, line up on a door edge or pole, and make the same swipe. You should stop facing the same direction.</li><li><b>Do it scoped</b>Hold right click here and aim down a 1.0x in Siege. Swipe again and compare.</li></ol>
  <div class="card pad"><h2>Your numbers</h2><dl class="more"><div><dt>Hipfire full turn</dt><dd>${cmText(cmHip(s))}</dd></div><div><dt>1.0x full turn</dt><dd>${cmText(cmAds(s, '1'))}</dd></div><div><dt>2.5x full turn</dt><dd>${cmText(cmAds(s, '2.5'))}</dd></div></dl><p class="row"><button class="btn" id="c1">Start with 1.0x</button><button class="btn ghost" id="c2">Start with 2.5x</button></p></div></div>
  <h2>What has to be true for a match</h2><dl class="why"><div><dt>Chrome or Edge</dt><dd>They can give a page raw mouse counts. If your browser cannot, Sensroom tells you instead of guessing.</dd></div><div><dt>Raw input on in Siege</dt><dd>It is on by default. In GameSettings.ini it reads RawInputMouseKeyboard=1.</dd></div><div><dt>Same DPI</dt><dd>Use the same mouse profile here and in game. Some mouse software changes DPI per app.</dd></div><div><dt>Fullscreen</dt><dd>Targets are the right size only when the picture is as large as it is in Siege. Drills go fullscreen for you.</dd></div></dl>
  <h2>The math</h2><dl class="why"><div><dt>Hipfire</dt><dd>Mouse counts \u00d7 slider \u00d7 MouseSensitivityMultiplierUnit \u00d7 0.005 radians. At the default 0.02 that is 0.00573\u00b0 per count for each slider step. Ubisoft publishes the slider math. The last constant is measured by the community.</dd></div><div><dt>Scopes</dt><dd>Hipfire \u00d7 slider \u00d7 XFactorAiming \u00d7 tan(scope FOV \u00f7 2) \u00f7 tan(your FOV \u00f7 2). Scope FOV is your vertical FOV times 0.9 for 1.0x and 0.42 for 2.5x. <a href="https://www.ubisoft.com/en-us/game/rainbow-six/siege/news-updates/3IMlDGlaRFgdvQNq3BOSFv/guide-to-ads-sensitivity-in-y5s3" target="_blank" rel="noopener">Ubisoft's guide</a></dd></div><div><dt>Lean</dt><dd>7\u00b0 of tilt and 21.5 cm to the side. Ubisoft does not publish it, so this is a fan measurement from game footage by <a href="https://siegedex.com/sensitivity?tool=room" target="_blank" rel="noopener">Siegedex</a>.</dd></div><div><dt>Checked for Year 11 Season 4</dt><dd>The Year 11 season notes change no sensitivity or FOV math. Season 3 replaced Kali's 5x and 12x with 3.5x and 8x, and Sensroom uses the new ones. <a href="https://www.ubisoft.com/en-us/game/rainbow-six/siege/news-updates/PONCuRt8LaCr3O31NkBQb/y11s3-designers-notes" target="_blank" rel="noopener">Season 3 notes</a></dd></div></dl></section>`);
  const run = (scope) => needSens(() => open({ gap: 0, items: [{ name: `360 check, ${SCOPES[scope].label} on right click`, quiet: true, secs: Infinity, create(g) { g.setScope(scope); for (let i = 0; i < 8; i++) g.ball({ yaw: (i * Math.PI) / 4, pitch: 0, dist: 12, r: i ? 0.16 : 0.4, color: i ? 0x62b4ff : 0xff5c39 }); return { step() { this.label = `${Math.abs((g.yaw * 180) / Math.PI).toFixed(1)}\u00b0 ${g.yaw > 0.0001 ? 'left' : 'right'}, ${num(Math.abs((g.moved.x / store.settings.dpi) * 2.54))} cm of mouse. Click to reset, Esc to leave.`; }, shot() { g.yaw = g.pitch = 0; g.moved.x = g.moved.y = 0; return null; }, result: () => ({ score: 0, stats: [] }) }; } }], quit: match, done: match }));
  $('#c1').onclick = () => run('1'); $('#c2').onclick = () => run('2.5');
}

function progress() {
  const h = store.history;
  const spark = (r) => { if (r.length < 2) return '<span class="fine">One more run draws a line</span>'; const v = r.slice(-20).map((x) => x.score), a = Math.min(...v), b = Math.max(...v); return `<svg viewBox="0 0 160 36" class="spark" aria-hidden="true"><path d="M${v.map((y, i) => `${((i * 156) / (v.length - 1) + 2).toFixed(1)} ${(33 - ((y - a) / (b - a || 1)) * 30).toFixed(1)}`).join('L')}"/></svg>`; };
  show(`<section class="wrap page"><h1>Progress</h1>${h.length ? `<div class="nums"><div><b>${streak(h)}</b>day streak</div><div><b>${h.length}</b>drills played</div><div><b>${h.reduce((s, r) => s + (r.hits || 0), 0).toLocaleString('en-US')}</b>targets hit</div></div><header class="head"><h2>Best scores</h2>${levelPicker()}</header><table><thead><tr><th>Drill</th><th>Rating</th><th>Best score</th><th>Last</th><th>Runs</th><th>Last 20</th></tr></thead><tbody>${Object.entries(DRILLS).map(([id, d]) => { const su = setupFor(id), r = store.runs(id, level, su), top = store.best(id, level, su); return `<tr><th scope="row">${d.name}${su ? `, ${GUNS[su.gun].name}` : ''}</th><td>${r.length ? `<b>${rate(id, level, top, su).mark.toFixed(1)}</b> out of 10` : '-'}</td><td>${r.length ? top.toLocaleString('en-US') : '-'}</td><td>${r.length ? r.at(-1).score.toLocaleString('en-US') : '-'}</td><td>${r.length}</td><td>${r.length ? spark(r) : ''}</td></tr>`; }).join('')}</tbody></table><p class="row"><button class="btn ghost small" id="wipe">Delete my data</button></p>` : `<p class="lead">Nothing here yet. Play one drill and your scores show up on this page.</p><p class="row"><button class="btn" data-warm="quick">3-minute warm-up</button></p>`}</section>`); wire();
  const w = $('#wipe'); if (w) w.onclick = () => { if (w.dataset.sure) { store.wipe(); progress(); toast('Deleted'); } else { w.dataset.sure = 1; w.textContent = 'Click again to delete scores and settings'; } };
}

// ---- account -----------------------------------------------------------------------------------------
const SYNC = { saved: 'Everything is saved to your account.', saving: 'Saving...', offline: 'No connection. Your scores are safe here and will be sent when it is back.', error: '' };
const who = () => { const m = cloud.user?.user_metadata ?? {}; return m.custom_claims?.global_name || m.full_name || m.name || 'Player'; };
/** Browser and system from the long text browsers send. */
function device(a) { const b = /Edg\//.test(a) ? 'Edge' : /OPR\//.test(a) ? 'Opera' : /Firefox\//.test(a) ? 'Firefox' : /Chrome\//.test(a) ? 'Chrome' : /Safari\//.test(a) ? 'Safari' : 'A browser', o = /Windows/.test(a) ? 'Windows' : /Android/.test(a) ? 'Android' : /iPhone|iPad/.test(a) ? 'iPhone or iPad' : /Mac OS/.test(a) ? 'Mac' : /Linux/.test(a) ? 'Linux' : 'unknown system'; return `${b} on ${o}`; }
const ago = (t) => { const m = Math.max(0, (Date.now() - new Date(t)) / 60000), f = new Intl.RelativeTimeFormat('en', { numeric: 'auto' }); return !Number.isFinite(m) ? '' : m < 2 ? 'just now' : m < 60 ? f.format(-Math.round(m), 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : f.format(-Math.round(m / 1440), 'day'); };
const codeField = '<label class="code"><span>6-digit code</span><input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>';
/** Runs a button's work once at a time and shows what went wrong next to it. */
const act = (b, work) => { if (b) b.onclick = async () => { const err = $('#aerr'); if (b.disabled) return; b.disabled = true; if (err) err.textContent = ''; try { await work(b); } catch (e) { if (err) err.textContent = e.message; } finally { b.disabled = false; } }; };
const sure = (b, text) => { if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = text; return false; };

function account() {
  if (!cloud.on) { show('<section class="wrap page"><h1>Accounts</h1><p class="lead">Sign-in is not open yet. Your scores and settings are saved in this browser.</p></section>'); return; }
  const err = `<p class="err" id="aerr" role="alert">${esc(cloud.error)}</p>`;
  if (cloud.state === 'loading') { show('<section class="wrap page"><h1>Signing you in</h1><p class="lead" role="status">One moment.</p></section>'); return; }
  if (cloud.state === 'code') {
    show(`<section class="wrap page narrow"><h1>Two-factor code</h1><p class="lead">Hi ${esc(who())}. Open your authenticator app and type the code for Sensroom.</p><form id="codef" class="card pad">${codeField}<p class="row"><button class="btn">Continue</button><button type="button" class="btn ghost" id="out">Cancel</button></p>${err}</form><p class="fine">Lost your phone? Use your second authenticator app if you added one. Otherwise ask for help in our <a data-discord>Discord</a>.</p></section>`);
    wireCode($('#codef'), (c) => cloud.code(c)); act($('#out'), () => cloud.signOut()); $('[name=code]').focus(); return;
  }
  if (cloud.state !== 'in') {
    show(`<section class="wrap page"><h1>Sign in</h1><p class="lead">Keep your scores, sensitivity and presets the same on every PC you play on.</p><div class="split"><div class="card pad"><h2>Welcome</h2><p>New here or coming back, it is the same button. Your account is made the first time.</p><p class="row">${cloud.ways.map(([id, n]) => `<button class="btn" data-way="${id}">Continue with ${n}</button>`).join('')}</p>${err}<p class="fine">We never see your password. ${cloud.ways.map(([, n]) => n).join(' and ')} confirms who you are. <a href="#/privacy">What we store</a></p></div><ul class="ticks"><li>What you played before signing in moves to your account.</li><li>Use as many PCs as you like, even at the same time. Scores are added together and never overwrite each other.</li><li>It keeps working with no internet and catches up later.</li><li>Turn on two-factor codes for extra safety.</li><li>You can play without an account. Everything then stays in this browser.</li></ul></div></section>`);
    $$('[data-way]').forEach((b) => act(b, async () => { await cloud.signIn(b.dataset.way); await new Promise((ok) => setTimeout(ok, 4000)); })); return;
  }
  show(`<section class="wrap page"><h1>${esc(who())}</h1><p class="lead syncline" id="sync" role="status"></p>${err}
  ${cloud.guestRuns ? `<div class="nextup" id="guestbox"><p>This browser also has ${cloud.guestRuns} ${cloud.guestRuns === 1 ? 'run' : 'runs'} from before you signed in. ${cloud.guestRuns === 1 ? 'Is it' : 'Are they'} yours?</p><button class="btn small" id="gadd">Add to my account</button><button class="btn ghost small" id="gskip">Not mine</button></div>` : ''}
  <div class="grid twoup"><article class="card pad"><h2>Two-factor codes</h2><div id="mfa"><p class="fine">Loading...</p></div></article>
  <article class="card pad"><h2>Where you are signed in</h2><div id="places"><p class="fine">Loading...</p></div></article>
  <article class="card pad"><h2>This computer</h2><div class="checks"><label><input type="checkbox" id="own" ${store.separate ? 'checked' : ''}> Keep this computer's sensitivity separate</label></div><p class="fine">Turn this on if you use a different mouse or DPI here. Scores and presets still sync.</p><p class="row"><button class="btn ghost" id="out">Sign out</button></p><p class="fine">Signing out removes your data from this browser. It stays in your account.</p></article>
  <article class="card pad"><h2>Your data</h2><p>Download a copy of everything, or delete your account for good.</p><p class="row"><button class="btn ghost" id="save">Download my data</button><button class="btn ghost" id="del">Delete account</button></p><div id="delbox"></div><p class="fine"><a href="#/privacy">What we store</a></p></article></div></section>`);
  syncLine(); mfaBox(); placesBox();
  if ($('#gadd')) { $('#gadd').onclick = () => { cloud.addGuest(); toast('Added to your account'); }; $('#gskip').onclick = () => cloud.skipGuest(); }
  $('#own').onchange = (e) => { store.setSeparate(e.target.checked); toast(e.target.checked ? 'This computer now keeps its own sensitivity' : 'This computer now uses your account\'s sensitivity'); };
  act($('#out'), async (b) => { if (!(await cloud.signOut('local', !!b.dataset.sure))) { sure(b, 'Sign out and lose them'); throw new Error('Some scores have not reached your account yet. Connect to the internet and try again, or sign out and lose them.'); } toast('Signed out'); });
  act($('#save'), async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ name: who(), email: cloud.user.email ?? null, ...store.doc() }, null, 2)], { type: 'application/json' })); a.download = 'sensroom-data.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
  $('#del').onclick = () => { $('#delbox').innerHTML = '<form id="delf"><p>This deletes your scores, presets, settings and account on every PC. It cannot be undone.</p><label><span>Type DELETE to confirm</span><input name="word" autocomplete="off" required></label><p class="row"><button class="btn">Delete my account</button><button type="button" class="btn ghost" id="keep">Keep it</button></p><p class="err" role="alert"></p></form>'; const f = $('#delf'); f.elements.word.focus(); $('#keep').onclick = () => { $('#delbox').innerHTML = ''; }; f.onsubmit = async (e) => { e.preventDefault(); const say = $('.err', f); if (f.elements.word.value.trim() !== 'DELETE') { say.textContent = 'Type DELETE in capital letters.'; return; } try { await cloud.remove(); toast('Your account is deleted'); } catch (x) { say.textContent = x.message; } }; };
}
function syncLine() { const e = $('#sync'); if (e) { e.textContent = cloud.sync === 'error' ? cloud.error : SYNC[cloud.sync]; e.dataset.s = cloud.sync; } }
function wireCode(f, work) { const i = f.elements.code; i.oninput = () => { i.value = i.value.replace(/\D/g, ''); if (i.value.length === 6) f.requestSubmit(); }; f.onsubmit = async (e) => { e.preventDefault(); const say = $('.err', f); if (i.readOnly) return; if (!/^\d{6}$/.test(i.value)) { say.textContent = 'The code is 6 digits.'; return; } i.readOnly = true; say.textContent = ''; try { await work(i.value); } catch (x) { say.textContent = x.message; i.value = ''; } finally { i.readOnly = false; if (i.isConnected) i.focus(); } }; }
async function mfaBox() {
  const box = $('#mfa'); let list; try { list = (await cloud.factors()).filter((f) => f.status === 'verified'); } catch { if (box.isConnected) box.innerHTML = '<p class="fine">Could not load. Check your connection.</p>'; return; } if (!box.isConnected) return;
  box.innerHTML = `${list.length ? `<p><span class="tag hot">On</span> Signing in also needs a code from your phone.</p><ul class="rows">${list.map((f) => `<li><span>Authenticator app, added ${new Date(f.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span><button class="btn ghost small" data-drop="${esc(f.id)}">Remove</button></li>`).join('')}</ul>${list.length < 2 ? '<p class="fine">Add a second app on another device. It is your way back in if you lose this phone.</p>' : ''}` : '<p>Add a 6-digit code from an app on your phone, such as Google Authenticator, Microsoft Authenticator or Authy. Even someone who gets into your Discord cannot open your account without it.</p>'}<p class="row"><button class="btn${list.length ? ' ghost' : ''}" id="addf">${list.length ? 'Add another app' : 'Turn on two-factor'}</button></p><p class="err" role="alert"></p>`;
  const say = (x) => ($('.err', box).textContent = x);
  $$('[data-drop]', box).forEach((b) => (b.onclick = async () => { if (!sure(b, list.length > 1 ? 'Remove this app?' : 'Turn two-factor off?')) return; b.disabled = true; try { await cloud.dropFactor(b.dataset.drop); mfaBox(); toast('Removed'); } catch (e) { say(e.message); b.disabled = false; } }));
  $('#addf').onclick = async (e) => { e.target.disabled = true; try { const f = await cloud.addFactor(); if (!box.isConnected) return; box.innerHTML = `<ol class="how"><li>Open your authenticator app and scan this.</li><li>Type the 6 digits it shows.</li></ol><div class="qr"><img alt="Code to scan with your authenticator app" width="180" height="180"><p class="fine">Cannot scan? Type this key into the app:<br><code></code></p></div><form>${codeField}<p class="row"><button class="btn">Turn on</button><button type="button" class="btn ghost" id="nof">Cancel</button></p><p class="err" role="alert"></p></form>`; $('img', box).src = f.qr; $('code', box).textContent = f.secret.match(/.{1,4}/g).join(' '); const form = $('form', box); wireCode(form, async (c) => { await cloud.code(c, f.id); toast('Two-factor is on'); mfaBox(); placesBox(); }); form.elements.code.focus(); $('#nof').onclick = () => mfaBox(); } catch (x) { say(x.message); e.target.disabled = false; } };
}
async function placesBox() {
  const box = $('#places'); let list; try { list = await cloud.places(); } catch { if (box?.isConnected) box.innerHTML = '<p class="fine">Could not load. Check your connection.</p>'; return; } if (!box?.isConnected) return;
  box.innerHTML = `<ul class="rows">${list.map((p) => `<li><span><b>${device(p.agent)}</b><br>${p.here ? 'This browser' : `Last used ${ago(p.used)}`}</span>${p.here ? '' : `<button class="btn ghost small" data-end="${esc(p.id)}">Sign out</button>`}</li>`).join('')}</ul>${list.length > 1 ? '<p class="row"><button class="btn ghost" id="others">Sign out everywhere else</button></p>' : ''}<p class="fine">See one you do not know? Sign it out and change your Discord password.</p><p class="err" role="alert"></p>`;
  const run = (b, work) => (b.onclick = async () => { b.disabled = true; try { await work(); toast('Signed out'); placesBox(); } catch (e) { $('.err', box).textContent = e.message; b.disabled = false; } });
  $$('[data-end]', box).forEach((b) => run(b, () => cloud.endPlace(b.dataset.end))); if ($('#others')) run($('#others'), () => cloud.signOut('others'));
}
function privacy() {
  show(`<section class="wrap page narrow"><h1>What we store</h1><p class="lead">As little as possible, and never for sale.</p><h2>Without an account</h2><p>Your scores, sensitivity and presets stay in this browser. Nothing is sent to us.</p><h2>With an account</h2><ul class="ticks"><li>Your scores, sensitivity settings, finder results and presets.</li><li>From Discord: your account number, name, picture link and email address. We never get your password, messages or server list.</li><li>When and with which browser you signed in, so you can spot someone else.</li></ul><p>It is kept by Supabase, the company that runs our database, and used only to sign you in and sync your data. We show no ads and do not track you around the web.</p><h2>Your choices</h2><p>On your <a href="#/account">account page</a> you can download everything or delete it all at once. You need to be old enough to have a Discord account where you live.</p><h2>Other services</h2><p>The page loads its font from Google and two code libraries from jsDelivr. Like any website, they can see the address of the computer asking. Questions? Ask in our <a data-discord>Discord</a>.</p></section>`);
}

const PAGES = { '': home, drills, recoil, finder, pros, settings, match, progress, account, privacy };
function route() {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?'); let pick = ''; try { pick = decodeURIComponent(query ?? ''); } catch { /* badly encoded link: show everyone */ }
  page = path; live?.close(); live = null; stage.hidden = true; document.body.classList.remove('playing');
  (PAGES[path] ?? home)(pick); document.querySelectorAll('nav a').forEach((a) => (a.getAttribute('href') === `#/${path === 'recoil' ? 'drills' : path}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const h = $('h1')?.textContent; document.title = path && h ? `${h} | Sensroom` : 'Sensroom | Rainbow Six Siege aim training and sensitivity finder';
}
/** Draws the page again after data changed underneath it, unless the player is in a drill or typing. */
function redraw() { if (live || main.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox]), select:not([data-preset])') || (page === 'settings' && formTouched) || $('.results')) return; level = store.settings.level; const y = scrollY; route(); scrollTo(0, y); }
function accountLink() { const a = document.getElementById('account'); a.hidden = !cloud.on; document.querySelectorAll('[data-cloud]').forEach((e) => (e.hidden = !cloud.on)); a.textContent = cloud.state === 'in' ? who().slice(0, 16) : cloud.state === 'code' ? 'Enter code' : 'Sign in'; a.dataset.s = cloud.state === 'in' ? cloud.sync : ''; a.title = cloud.state === 'in' ? SYNC[cloud.sync] || cloud.error : ''; }
let was = '';
cloud.hold = () => !!live; cloud.watch(() => { accountLink(); const now = `${cloud.state}${cloud.user?.id}${cloud.guestRuns}${cloud.state === 'in' ? '' : cloud.error}`; if (page === 'account') { if (now !== was && !live) { route(); } else { syncLine(); } } was = now; });
store.watch((from) => { if (from !== 'here' && page !== 'account') redraw(); });
addEventListener('hashchange', () => { route(); scrollTo(0, 0); });
// Results are shown without changing the address, so a link back to the page you came from would otherwise do nothing.
document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#/"]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || a.getAttribute('href') !== (location.hash || '#/') || (page === 'settings' && formTouched)) return; route(); scrollTo(0, 0); });
if (totalSeconds() !== 600) console.error('The finder is not 10 minutes long:', totalSeconds());
// The site moved here, and browsers keep saves per address. The page at the old address passes them along, and they are added once.
if (location.hash.startsWith('#moved=')) {
  const sent = location.hash.slice(7); history.replaceState(null, '', `${location.pathname}#/`);
  try { if (document.referrer.startsWith('https://laspapas1212.github.io/') && !localStorage.getItem('sensroom-moved')) { store.take(JSON.parse(decodeURIComponent(sent))); localStorage.setItem('sensroom-moved', '1'); level = store.settings.level; } } catch (e) { console.warn('The save from the old address could not be read.', e); }
}
route(); accountLink(); cloud.start();
Object.assign(window, { __sensroom: { get live() { return live; }, store, cloud } });
