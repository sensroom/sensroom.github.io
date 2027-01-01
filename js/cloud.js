// Accounts: signing in, two-factor codes and keeping saves the same on every PC. The browser copy in store.js always comes first,
// so a slow or missing connection never blocks play. Everything that decides who may see what is enforced in cloud/setup.sql, not here.
import { CLOUD } from './config.js';
import { store } from './store.js';
const LIB = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js', 'sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p'];
const AUTH = 'sensroom-auth', RETRY = [5, 15, 30, 60, 120], CHECK = 60;
let lib, client, timer, again = false, running = null, fails = 0, last = 0; const listeners = new Set();
const json = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn('Could not save.', e); } };
/** Short fingerprint of a save, to notice whether anything changed since the last sync. */
function mark(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${s.length}`; }

/** state: 'guest', 'loading', 'code' (password step done, waiting for the two-factor code) or 'in'. sync: 'saved', 'saving', 'offline' or 'error'. */
export const cloud = {
  on: !!CLOUD.url, ways: CLOUD.ways, state: 'guest', sync: 'saved', user: null, guestRuns: 0, error: '', hold: () => false,
  watch(f) { listeners.add(f); return () => listeners.delete(f); },
};
const tell = (patch) => { const before = `${cloud.state}${cloud.sync}${cloud.error}${cloud.guestRuns}${cloud.user?.id}`; Object.assign(cloud, patch); if (before !== `${cloud.state}${cloud.sync}${cloud.error}${cloud.guestRuns}${cloud.user?.id}`) for (const f of listeners) f(); };

/** Messages players can act on. Anything unknown stays in the console. */
function plain(e) {
  const m = `${e?.code ?? ''} ${e?.message ?? e}`; console.warn('Account:', m);
  if (/signed_out|session_not_found|refresh_token/i.test(m)) return 'You were signed out. Sign in again.'; if (/need_code|insufficient_aal/i.test(m)) return 'Enter your two-factor code first.';
  if (/slow_down|rate_limit|too many/i.test(m)) return 'Too many tries. Wait a minute and try again.'; if (/mfa_verification|invalid.*(code|totp)|totp.*invalid/i.test(m)) return 'That code did not work. Wait for the next one and try again.';
  if (/fetch|network|load the sign-in/i.test(m)) return 'No connection to the account server. Your scores are safe in this browser.'; return 'Something went wrong. Try again in a minute.';
}
const load = () => (lib ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB[0]; s.integrity = LIB[1]; s.crossOrigin = 'anonymous'; s.onload = () => ok(window.supabase); s.onerror = () => { lib = null; s.remove(); no(new Error('Could not load the sign-in code')); }; document.head.append(s); }));
async function connect() {
  if (client) return client; const { createClient } = await load(); if (client) return client;
  client = createClient(CLOUD.url, CLOUD.key, { auth: { storageKey: AUTH, flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true } });
  client.auth.onAuthStateChange((e) => { if (e !== 'INITIAL_SESSION' && e !== 'TOKEN_REFRESHED') setTimeout(() => settle().catch(plain)); }); return client;
}
const ask = async (call) => { const { data, error, status } = await call; if (error) throw Object.assign(new Error(error.message || 'fetch failed'), { code: error.code, status: error.status ?? status }); return data; };
const rpc = async (fn, args) => ask((await connect()).rpc(fn, args));
const record = () => ({ rev: -1, seen: '', ...json(`sensroom-sync:${store.who}`) }), remember = (r) => keep(`sensroom-sync:${store.who}`, r);

/** Works out who is signed in and shows their data. Safe to call at any time. */
async function settle() {
  const c = await connect(), { data: { session }, error } = await c.auth.getSession(), saved = json(AUTH)?.user;
  if (!session) { if (error && saved && cloud.state === 'in') { tell({ sync: 'offline' }); return; } guest(); return; }
  const { data: level } = await c.auth.mfa.getAuthenticatorAssuranceLevel();
  if (level?.nextLevel === 'aal2' && level.currentLevel !== 'aal2') { if (store.who) store.use(null); tell({ state: 'code', user: session.user, error: '' }); return; }
  enter(session.user); await cloud.now();
}
function enter(user) { if (store.who !== user.id) store.use(user.id); tell({ state: 'in', user, error: '' }); }
function guest() { clearTimeout(timer); if (store.who) store.use(null); tell({ state: 'guest', user: null, sync: 'saved', guestRuns: 0 }); }
/** This PC was signed out from somewhere else. Nothing stays behind unless it never reached the account. */
async function thrownOut() { const id = store.who, clean = record().seen === mark(store.print()); await client?.auth.signOut({ scope: 'local' }).catch(() => {}); if (id && clean) { guest(); store.forget(id); } else guest(); tell({ error: 'You were signed out. Sign in again.' }); }

/** One round: take what the account has, join it with what is here, and send the result if it differs. */
async function round() {
  const r = record(), fresh = r.rev < 0;
  for (let i = 0; i < 8; i++) {
    const got = await rpc('pull', { known: r.rev }); if (!store.who) return;
    if (got.doc) { store.take(got.doc); r.seen = mark(store.print(got.doc)); } else if (got.rev === 0) r.seen = ''; r.rev = got.rev; remember(r);
    if (fresh && i === 0) { const g = store.guest(); if (g && store.isEmpty(store.doc())) store.adoptGuest(); }
    const mine = store.print(), m = mark(mine); if (m === r.seen) return;
    if (r.rev === 0 && store.isEmpty(store.doc())) return;
    const sent = await rpc('push', { base: r.rev, doc: JSON.parse(mine) }); if (sent.ok) { remember({ rev: sent.rev, seen: m }); return; }
    await new Promise((ok) => setTimeout(ok, 60 + Math.random() * 300 * (i + 1))); // Another PC saved first: read its save and join again
  }
  throw new Error('Too many PCs saving at once');
}
const later = (ms) => { clearTimeout(timer); timer = setTimeout(() => cloud.now(), ms); };

Object.assign(cloud, {
  /** Finishes a sign-in that is coming back from Discord, or picks up where the last visit stopped. */
  async start() {
    if (!this.on) return; const back = new URLSearchParams(location.search), code = back.get('code'), bad = back.get('error');
    if (code || bad) { history.replaceState(null, '', `${location.pathname}#/account`); dispatchEvent(new Event('hashchange')); }
    const saved = json(AUTH)?.user, done = saved && json(`sensroom-sync:${saved.id}`);
    if (done && !code) enter(saved); // Shows the player's own data at once, even with no connection
    store.watch((from) => { if (from !== 'cloud' && cloud.state === 'in') later(from === 'tab' ? 4000 : 1200); });
    const look = () => { if (!document.hidden && cloud.state === 'in' && Date.now() - last > 4000) later(0); };
    addEventListener('storage', (e) => { if (e.key === AUTH && !!e.newValue !== (cloud.state !== 'guest')) settle().catch(plain); }); addEventListener('focus', look); addEventListener('online', look); document.addEventListener('visibilitychange', () => (document.hidden ? cloud.state === 'in' && record().seen !== mark(store.print()) && cloud.now() : look())); setInterval(() => { if (Date.now() - last > CHECK * 1000) look(); }, 10000);
    if (!saved && !code && !bad) return;
    if (!done) tell({ state: 'loading' });
    try { if (bad) { tell({ state: 'guest', error: bad === 'access_denied' ? 'You cancelled the sign-in.' : 'Discord could not sign you in. Try again.' }); return; } const c = await connect(); if (code) await ask(c.auth.exchangeCodeForSession(code)); await settle(); } catch (e) { const why = plain(e); if (cloud.state === 'in') { tell({ sync: 'offline' }); later(RETRY[0] * 1000); } else tell({ state: 'guest', error: code ? 'That sign-in did not finish. Try again.' : why }); }
  },
  async signIn(way) { try { const c = await connect(); await ask(c.auth.signInWithOAuth({ provider: way, options: { redirectTo: `${location.origin}${location.pathname}` } })); } catch (e) { throw new Error(plain(e)); } },

  /** Syncs now. Calls that come in while one is running are folded into one more round after it. */
  async now() {
    if (this.state !== 'in') return; if (this.hold()) { later(3000); return; } if (running) { again = true; return running; }
    running = (async () => {
      do { again = false; tell({ sync: 'saving' }); try { const work = () => round(); await (navigator.locks ? navigator.locks.request('sensroom-sync', work) : work()); fails = 0; last = Date.now(); const g = store.guest(); tell({ sync: 'saved', error: '', guestRuns: g && !json(`sensroom-skip:${store.who}`) ? Math.max(1, g.history.length) : 0 }); } catch (e) {
        again = false; last = Date.now(); const m = `${e.code ?? ''} ${e.message}`;
        if (/signed_out/.test(m) || e.status === 401) { await thrownOut(); return; } if (/need_code/.test(m)) { setTimeout(() => settle().catch(plain)); return; }
        const gone = !e.status || e.status >= 500 || /fetch|network/i.test(m); tell({ sync: gone ? 'offline' : 'error', error: plain(e) }); later(RETRY[Math.min(fails++, RETRY.length - 1)] * 1000);
      } } while (again && this.state === 'in');
    })(); try { await running; } finally { running = null; }
  },
  /** True when everything here has reached the account. */
  get allSaved() { return record().seen === mark(store.print()) || (record().rev === 0 && store.isEmpty(store.doc())); },
  addGuest() { store.adoptGuest(); tell({ guestRuns: 0 }); later(0); }, skipGuest() { keep(`sensroom-skip:${store.who}`, 1); tell({ guestRuns: 0 }); },

  /** where: 'local' for this PC, 'others' for every other PC, 'global' for all of them. */
  async signOut(where = 'local', lose = false) {
    if (where === 'others') { try { await ask((await connect()).auth.signOut({ scope: 'others' })); } catch (e) { throw new Error(plain(e)); } return true; }
    if (this.state === 'in') { await this.now(); if (!this.allSaved && !lose) return false; }
    const id = store.who; try { const c = await connect(); const { error } = await c.auth.signOut({ scope: where }); if (error && where === 'global') throw error; if (error) await c.auth.signOut({ scope: 'local' }); } catch (e) { const why = plain(e); if (where === 'global') throw new Error(why); localStorage.removeItem(AUTH); }
    guest(); if (id) store.forget(id); return true;
  },

  // ---- two-factor ----
  async factors() { const { all } = await ask((await connect()).auth.mfa.listFactors()); return all.filter((f) => f.factor_type === 'totp'); },
  /** Checks a six-digit code against any of the player's authenticator apps. */
  async code(digits, factorId) {
    try { const c = await connect(), ids = factorId ? [factorId] : (await this.factors()).filter((f) => f.status === 'verified').map((f) => f.id); let miss = new Error('invalid code');
      for (const id of ids) { try { await ask(c.auth.mfa.challengeAndVerify({ factorId: id, code: digits })); miss = null; break; } catch (e) { miss = e; if (e.status === 429) break; } } if (miss) throw miss; await settle(); } catch (e) { throw new Error(plain(e)); }
  },
  async addFactor() { try { const c = await connect(); for (const f of await this.factors()) if (f.status !== 'verified') await ask(c.auth.mfa.unenroll({ factorId: f.id })); const d = await ask(c.auth.mfa.enroll({ factorType: 'totp', issuer: 'Sensroom', friendlyName: `App ${new Date().toISOString().slice(0, 16).replace('T', ' ')}` })); return { id: d.id, qr: d.totp.qr_code, secret: d.totp.secret }; } catch (e) { throw new Error(plain(e)); } },
  async dropFactor(id) { try { const c = await connect(); await ask(c.auth.mfa.unenroll({ factorId: id })); await c.auth.refreshSession(); } catch (e) { throw new Error(plain(e)); } },

  // ---- PCs and data ----
  async places() { try { return await rpc('my_sessions', {}); } catch (e) { throw new Error(plain(e)); } },
  async endPlace(id) { try { await rpc('end_session', { which: id }); } catch (e) { throw new Error(plain(e)); } },
  async remove() { const id = store.who; try { await rpc('delete_account', {}); } catch (e) { throw new Error(plain(e)); } await client.auth.signOut({ scope: 'local' }).catch(() => {}); guest(); store.forget(id); },
});
