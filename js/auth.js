// Accounts (Supabase Auth, spoken to directly over its REST API: no library) and the cloud save.
// Sign up / log in with an email and password (Settings > Account). Signed in, your progress is kept in the `saves` table (supabase/schema.sql)
// as well as on this device, and the island server is told who you are (the access token goes with "hello": server/src/index.js checks it).
// Which save wins (AUTH.sync, on signing in and on every start while signed in): S.uid says which account a save belongs to.
//   Your own save on two devices: the one played longer (S.stats.time). A guest's progress on this device when you sign in: the account's, unless you choose to keep
//   this device's. Another account's save on this device: yours from the cloud (or a fresh start for a new account). Nothing is pushed up before that check (AUTH.ready),
//   and the page reloading onto the cloud save can't write the old one back (SAVE_LOCK).
const AUTH = { s: null, busy: false, err: '', note: '', last: 0, sent: '', status: '' };
const AUTH_KEY = 'littledig.auth';
AUTH.on = () => !!(SB_URL && SB_KEY);
AUTH.user = () => AUTH.s && AUTH.s.user;
AUTH.load = function () { try { AUTH.s = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) { AUTH.s = null; } };
AUTH.keep = function (s) { AUTH.s = s; try { if (s) localStorage.setItem(AUTH_KEY, JSON.stringify(s)); else localStorage.removeItem(AUTH_KEY); } catch (e) { } };
AUTH.req = async function (path, body, token, method) {
  const r = await fetch(SB_URL + path, { method: method || 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch (e) { }
  if (!r.ok) throw new Error((j && (j.msg || j.error_description || j.message || j.error)) || ('Error ' + r.status));
  return j;
};
const authSession = j => ({ at: j.access_token, rt: j.refresh_token, exp: Date.now() / 1000 + (j.expires_in || 3600), user: { id: j.user && j.user.id, email: j.user && j.user.email } });
AUTH.token = async function () {   // a fresh access token (renewed a minute before it runs out), or null when signed out
  if (!AUTH.s) return null;
  if (AUTH.s.exp - 60 > Date.now() / 1000) return AUTH.s.at;
  try { AUTH.keep(authSession(await AUTH.req('/auth/v1/token?grant_type=refresh_token', { refresh_token: AUTH.s.rt }))); return AUTH.s.at; }
  catch (e) { if (/invalid|not found|revoked/i.test(e.message)) AUTH.keep(null); return null; }
};
AUTH.signUp = async function (email, pw) {
  const j = await AUTH.req('/auth/v1/signup', { email, password: pw });
  if (j && j.access_token) { AUTH.keep(authSession(j)); await AUTH.afterLogin(); return 'in'; }
  return 'confirm';   // (the project asks new accounts to confirm their email first)
};
AUTH.signIn = async function (email, pw) { AUTH.keep(authSession(await AUTH.req('/auth/v1/token?grant_type=password', { email, password: pw }))); await AUTH.afterLogin(); };
AUTH.signOut = async function () {   // your progress goes up to your account, then this device starts over as a new player (so a logged-out game never plays as you: it used to keep your save, and the island renamed it)
  if (!confirm('Log out?\n\nYour progress is saved to your account. This device goes back to a new game until you log in again.')) return false;
  if (!AUTH.ready) { try { await AUTH.sync(false); } catch (e) { } if (SAVE_LOCK) return false; }   // (not checked with the cloud yet this time: do that first)
  while (AUTH.busy) await new Promise(r => setTimeout(r, 100)); const ok = await AUTH.push(true); if (SAVE_LOCK) return false; if (!ok) { UI.toast("Couldn't save to your account: still logged in. Try again when you're online", 'info'); return false; }
  const t = AUTH.s && AUTH.s.at; AUTH.keep(null); AUTH.ready = false; try { if (t) await AUTH.req('/auth/v1/logout', null, t); } catch (e) { }
  AUTH.adopt(null); return true;
};
const OAUTH = { google: 'Google', apple: 'Apple' };   // sign in with these (each switched on in Supabase: Authentication > Providers; see HANDOFF.md)
AUTH.oauth = function (prov) {   // off to Google (or Apple) to sign in; they send you back here with the session in the address (AUTH.fromLink)
  try { sessionStorage.setItem('littledig.oauth', prov); } catch (e) { }
  if (APP.on) { APP.oauth(SB_URL + '/auth/v1/authorize?provider=' + prov + '&redirect_to=' + encodeURIComponent(APP.back)); return; }   // in the iPhone app: in a Safari sheet, back through the app's own link (Google refuses sign-in inside an app's web view)
  location.href = SB_URL + '/auth/v1/authorize?provider=' + prov + '&redirect_to=' + encodeURIComponent(location.origin + location.pathname);
};
AUTH.fromLink = function () {   // back from the confirmation email, or from Google or Apple: the session comes in the address (#access_token=...)
  let prov = null; try { prov = sessionStorage.getItem('littledig.oauth'); sessionStorage.removeItem('littledig.oauth'); } catch (e) { }
  AUTH.via = prov && OAUTH[prov] ? OAUTH[prov] : null;
  const bad = /error_description=/.test(location.hash) ? new URLSearchParams(location.hash.slice(1)) : /error_description=/.test(location.search) ? new URLSearchParams(location.search) : null;
  if (bad) { AUTH.err = (AUTH.via ? AUTH.via + ' sign-in didn\'t work: ' : '') + (bad.get('error_description') || 'try again').replace(/\+/g, ' '); history.replaceState(null, '', location.pathname); setTimeout(() => UI.toast(AUTH.err, 'info'), 1500); return false; }
  if (!/access_token=/.test(location.hash)) return false; const q = new URLSearchParams(location.hash.slice(1));
  AUTH.keep({ at: q.get('access_token'), rt: q.get('refresh_token'), exp: +q.get('expires_at') || Date.now() / 1000 + (+q.get('expires_in') || 3600), user: null });
  history.replaceState(null, '', location.pathname + location.search); return true;
};
AUTH.guestHere = function () {   // (the "in use" window) play here as a guest: this device lets go of the account WITHOUT sending its save up (the other device has the newest
  // progress: nothing here may overwrite it) and without the server's log-out (that would sign the other device out too), then starts a new game. Log in again later to pick up your progress.
  if (!confirm('Play logged out?\n\nYour account and its progress stay safe on the other device. This device starts a new guest game until you log in again.')) return;
  AUTH.keep(null); AUTH.ready = false; AUTH.adopt(null);
};
AUTH.oauthBack = function () {   // the sign-in sheet (or page) closed without signing in: the buttons work again
  if (!AUTH.busy || !/^Opening /.test(AUTH.note || '')) return; AUTH.busy = false; AUTH.note = ''; if (UI.cur === 'hacct') HUD.p_acct();
};
addEventListener('pageshow', e => { if (e.persisted) AUTH.oauthBack(); });   // (the web: back from Google or Apple with the browser's back button)
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => AUTH.oauthBack(), 1200); });   // (back from a sign-in that didn't finish: had it, the page would have started again by now)
AUTH.afterLogin = async function () { AUTH.syncing = true; try { await AUTH.sync(true); } finally { AUTH.syncing = false; } };
const playTime = d => (d && d.stats && d.stats.time) || 0, mins = d => Math.round(playTime(d) / 60);
AUTH.adopt = function (data) {   // play from this save: written to the device, then the page starts again. Nothing may save over it on the way out (SAVE_LOCK), or push this device's old save to the cloud
  SAVE_LOCK = true; AUTH.ready = false; clearTimeout(saveTimer); const ld = document.getElementById('loading'); if (ld) ld.classList.remove('hidden');   // (back to the loading screen at once: no flash of the game before it starts again)
  try { if (data) localStorage.setItem(SAVE_KEY, JSON.stringify(data)); else { localStorage.removeItem(SAVE_KEY); localStorage.removeItem('littledig.proto.v1'); } } catch (e) { }
  location.reload();
};
const revOf = d => (d && d.rev) | 0;
AUTH.pre = function () {   // (12 Dec) before the island is built, while the loading bar fills: signed in, and the cloud holds a newer save of this same account? Load it now, so the game
  // doesn't start, then reload to pick it up (the loading screen twice). On the phone the device's copy can miss its last few seconds when iOS closes the app. 4 s at most, then on as before
  try { AUTH.load(); } catch (e) { } if (!AUTH.on || !AUTH.on() || !AUTH.s || !AUTH.s.user || !AUTH.s.user.id || S.uid !== AUTH.s.user.id) return Promise.resolve();
  const go = (async () => { const t = await AUTH.token(); if (!t) return; const rows = await AUTH.req('/rest/v1/saves?select=data&user_id=eq.' + AUTH.s.user.id, null, t, 'GET'), cloud = rows && rows[0] && rows[0].data;
    if (cloud && revOf(cloud) > revOf(S)) { cloud.uid = AUTH.s.user.id; try { localStorage.setItem(SAVE_KEY, JSON.stringify(cloud)); } catch (e) { } loadState(); } })().catch(() => { });
  return Promise.race([go, new Promise(r => setTimeout(r, 4000))]);
};   // S.rev: goes up by one with every save sent to the cloud, so the newest save is the one with the higher number
AUTH.sync = async function (login) {   // this device's save against the account's cloud save: on signing in, and every time the game starts signed in
  const t = await AUTH.token(); if (!t) return;
  if (!AUTH.s.user || !AUTH.s.user.id) { const u = await AUTH.req('/auth/v1/user', null, t, 'GET'); AUTH.s.user = { id: u.id, email: u.email }; AUTH.keep(AUTH.s); }
  const uid = AUTH.s.user.id, rows = await AUTH.req('/rest/v1/saves?select=data,updated_at&user_id=eq.' + uid, null, t, 'GET'), cloud = rows && rows[0] && rows[0].data;
  if (cloud) cloud.uid = uid; const mine = playTime(S), theirs = playTime(cloud);
  if (cloud) {
    if (S.uid && S.uid !== uid) return AUTH.adopt(cloud);   // this device holds another account's save: play from yours
    if (S.uid === uid || !login) {   // your own save on two devices: the newer one (saved later: rev; older saves without one: played longer)
      const newer = revOf(cloud) || revOf(S) ? revOf(cloud) > revOf(S) : theirs > mine + 5; if (newer) return AUTH.adopt(cloud);
    } else if (theirs >= mine || !confirm(`This device has progress from before you signed in (${mins(S)} min played). Your account's save has ${mins(cloud)} min.\n\nOK: keep this device's progress (it replaces the account's).\nCancel: load your account's save.`)) return AUTH.adopt(cloud);   // (a guest's save here: the account's, unless you choose this one)
  } else if (S.uid && S.uid !== uid) return AUTH.adopt(null);   // a new account, and this device holds someone else's save: start fresh
  S.uid = uid; S.rev = Math.max(revOf(S), revOf(cloud)); AUTH.base = revOf(cloud); AUTH.ready = true; saveState(); await AUTH.push(true); NET.reconnect();
};
AUTH.push = async function (force) {   // the save, up to the cloud (every 10 seconds when it changed). Only once this session's save has been checked against the cloud (AUTH.ready),
  // and only if no other device has saved since: if one has, this device loads that save instead of writing over it (two devices playing at once: the one that saved last wins)
  if (!AUTH.s || !AUTH.s.user || !AUTH.s.user.id || AUTH.busy || !AUTH.ready || SAVE_LOCK || S.uid !== AUTH.s.user.id) return false; const now = Date.now(); if (!force && now - AUTH.last < 9000) return false;
  const was = JSON.stringify(S); if (was === AUTH.sent && !force) return true; AUTH.last = now; AUTH.busy = true;
  try { const t = await AUTH.token(); if (!t) return false; const uid = AUTH.s.user.id;
    const q = await AUTH.req('/rest/v1/saves?select=rev:data->rev&user_id=eq.' + uid, null, t, 'GET'), cr = (q && q[0] && q[0].rev) | 0;
    if (cr > (AUTH.base | 0)) { const rows = await AUTH.req('/rest/v1/saves?select=data&user_id=eq.' + uid, null, t, 'GET'), d = rows && rows[0] && rows[0].data; if (d) { d.uid = uid; try { sessionStorage.setItem('littledig.synced', '1'); } catch (e) { } AUTH.adopt(d); return false; } }
    S.rev = Math.max(cr, revOf(S)) + 1; if (!SAVE_LOCK) try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { }   // (12 Dec) the new number is kept on this device first: closing the app, the upload went through but the page was gone before it could store it, so the next start found the cloud 'newer' and reloaded (the loading screen, the game flashing, then loading again)
    const body = JSON.stringify({ user_id: uid, data: S, updated_at: new Date().toISOString() });
    const r = await fetch(SB_URL + '/rest/v1/saves', { method: 'POST', keepalive: body.length < 60000, headers: { apikey: SB_KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body });
    if (r.ok) { AUTH.base = S.rev; AUTH.sent = JSON.stringify(S); AUTH.okAt = Date.now(); AUTH.status = 'Saved ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); saveState(); return true; }
    AUTH.status = 'Could not save (' + r.status + ')'; return false;
  } catch (e) { AUTH.status = 'Offline: will save later'; return false; } finally { AUTH.busy = false; }
};
AUTH.start = function () {
  if (!AUTH.on()) return; AUTH.load(); let back = AUTH.fromLink();
  const check = () => { if (AUTH.s && !AUTH.ready && !SAVE_LOCK && !AUTH.syncing) { AUTH.syncing = true; AUTH.sync(back).then(() => { if (back && AUTH.ready) UI.toast(AUTH.via ? 'Signed in with ' + AUTH.via : 'Email confirmed: you are signed in', 'gold'); back = false; }).catch(() => { AUTH.status = 'Offline: will sync later'; }).finally(() => { AUTH.syncing = false; }); } };
  check();   // (signed in already: maybe the other device has played since)
  setInterval(() => { check(); AUTH.push(false); }, 10000); addEventListener('pagehide', () => AUTH.push(true)); addEventListener('blur', () => AUTH.push(true)); document.addEventListener('visibilitychange', () => { if (document.hidden) AUTH.push(true); });
  try { if (sessionStorage.getItem('littledig.synced')) { sessionStorage.removeItem('littledig.synced'); setTimeout(() => UI.toast('Loaded your newer progress from another device', 'gold'), 1500); } } catch (e) { }
};
// Settings > Account: the sign-in form (or who you are signed in as)
HUD.p_acct = function () {
  const u = AUTH.user();
  if (u && u.email) { HUD.sheet('hacct', { title: 'Account', rows: [{ name: u.email, sub: 'Signed in', btn: { label: 'Log out', act: 'acctout', w: 27 } }, { name: 'Cloud save', sub: AUTH.status || 'On: saves every 10 s', btn: { label: 'Save now', act: 'acctsave', w: 27 } }] }); return; }
  HUD.sheet('hacct', { title: 'Account', ph: 92, body: (W, py) => `<p class="cempty" style="${cp(12, py + 3, W - 24, 9)}">Sign in to keep your progress online and play on any device.</p>`
    + `<input id="acmail" class="acin" type="email" placeholder="Email" autocomplete="email" style="${cp(12, py + 14, W - 24, 11)}">`
    + `<input id="acpw" class="acin" type="password" placeholder="Password (6+ characters)" autocomplete="current-password" style="${cp(12, py + 28, W - 24, 11)}">`
    + `<p id="acerr" class="acerr" style="${cp(12, py + 41, W - 24, 12)}">${esc(AUTH.err || AUTH.note)}</p>`
    + `<span class="spill go${AUTH.busy ? ' dis' : ''}" data-act="acctin" style="${cp(12, py + 55, (W - 28) / 2, 12)}">Log in</span><span class="spill${AUTH.busy ? ' dis' : ''}" data-act="acctup" style="${cp(W / 2 + 2, py + 55, (W - 28) / 2, 12)}">Sign up</span>`
    + `<span class="spill${AUTH.busy ? ' dis' : ''}" data-act="acctoa:google" style="${cp(12, py + 71, (W - 28) / 2, 12)}">Google</span><span class="spill${AUTH.busy ? ' dis' : ''}" data-act="acctoa:apple" style="${cp(W / 2 + 2, py + 71, (W - 28) / 2, 12)}">Apple</span>` });   // sign in with Google or Apple (Apple's rules: an iPhone app that offers Google sign-in must offer Apple's too)
};
AUTH.form = async function (kind) {
  const em = (document.getElementById('acmail') || {}).value || '', pw = (document.getElementById('acpw') || {}).value || '';
  if (!/^\S+@\S+\.\S+$/.test(em.trim())) { AUTH.err = 'Enter your email'; HUD.p_acct(); return; } if (pw.length < 6) { AUTH.err = 'The password needs 6 or more characters'; HUD.p_acct(); return; }
  AUTH.busy = true; AUTH.err = ''; AUTH.note = kind === 'up' ? 'Creating your account…' : 'Signing in…'; HUD.p_acct();
  try {
    if (kind === 'up') { const r = await AUTH.signUp(em.trim(), pw); AUTH.note = r === 'confirm' ? 'Check your email and tap the link to finish signing up' : ''; if (r === 'in') UI.toast('Account created', 'gold'); }
    else { await AUTH.signIn(em.trim(), pw); AUTH.note = ''; UI.toast('Signed in', 'gold'); }
  } catch (e) { AUTH.err = /invalid login/i.test(e.message) ? 'Wrong email or password' : /failed to fetch|network/i.test(e.message) ? "Can't reach the account server. Check your connection" : /not confirmed/i.test(e.message) ? 'Confirm your email first (check your inbox)' : e.message; AUTH.note = ''; }
  AUTH.busy = false; if (UI.cur === 'hacct') HUD.p_acct(); else if (UI.cur) HUD.p_set();
  if (document.getElementById('acmail')) document.getElementById('acmail').value = em;
};
