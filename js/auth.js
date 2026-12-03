// Accounts (Supabase Auth, spoken to directly over its REST API: no library) and the cloud save.
// Sign up / log in with an email and password (Settings > Account). Signed in, your progress is kept in the `saves` table (supabase/schema.sql)
// as well as on this device, and the island server is told who you are (the access token goes with "hello": server/src/index.js checks it).
// Which save wins when you sign in: the one you have played longer (S.stats.time), so a fresh device picks up your progress and nothing is lost.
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
AUTH.signOut = async function () { const t = AUTH.s && AUTH.s.at; await AUTH.push(true); AUTH.keep(null); try { if (t) await AUTH.req('/auth/v1/logout', null, t); } catch (e) { } NET.reconnect(); };
AUTH.fromLink = function () {   // back from the confirmation email: the session comes in the address (#access_token=...)
  if (!/access_token=/.test(location.hash)) return false; const q = new URLSearchParams(location.hash.slice(1));
  AUTH.keep({ at: q.get('access_token'), rt: q.get('refresh_token'), exp: +q.get('expires_at') || Date.now() / 1000 + (+q.get('expires_in') || 3600), user: null });
  history.replaceState(null, '', location.pathname + location.search); return true;
};
AUTH.afterLogin = async function () {   // signed in: who you are, then which save to keep
  const t = await AUTH.token(); if (!t) return;
  if (!AUTH.s.user || !AUTH.s.user.id) { const u = await AUTH.req('/auth/v1/user', null, t, 'GET'); AUTH.s.user = { id: u.id, email: u.email }; AUTH.keep(AUTH.s); }
  const rows = await AUTH.req('/rest/v1/saves?select=data,updated_at&user_id=eq.' + AUTH.s.user.id, null, t, 'GET'), cloud = rows && rows[0] && rows[0].data;
  const mine = (S.stats && S.stats.time) || 0, theirs = (cloud && cloud.stats && cloud.stats.time) || 0;
  if (cloud && theirs > mine) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(cloud)); } catch (e) { } location.reload(); return; }   // (the cloud has more: play from it)
  await AUTH.push(true); NET.reconnect();
};
AUTH.push = async function (force) {   // the save, up to the cloud (at most every 30 seconds, and only when it changed)
  if (!AUTH.s || !AUTH.s.user || !AUTH.s.user.id || AUTH.busy) return; const now = Date.now(); if (!force && now - AUTH.last < 30000) return;
  const data = JSON.stringify(S); if (data === AUTH.sent && !force) return; AUTH.last = now; AUTH.busy = true;
  try { const t = await AUTH.token(); if (!t) return;
    const r = await fetch(SB_URL + '/rest/v1/saves', { method: 'POST', keepalive: data.length < 60000, headers: { apikey: SB_KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ user_id: AUTH.s.user.id, data: S, updated_at: new Date().toISOString() }) });
    if (r.ok) { AUTH.sent = data; AUTH.status = 'Saved ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } else AUTH.status = 'Could not save (' + r.status + ')';
  } catch (e) { AUTH.status = 'Offline: will save later'; } finally { AUTH.busy = false; }
};
AUTH.start = function () {
  if (!AUTH.on()) return; AUTH.load(); const back = AUTH.fromLink();
  if (back) AUTH.afterLogin().then(() => UI.toast('Email confirmed: you are signed in', 'gold')).catch(() => { });
  setInterval(() => AUTH.push(false), 10000); addEventListener('pagehide', () => AUTH.push(true)); document.addEventListener('visibilitychange', () => { if (document.hidden) AUTH.push(true); });
};
// Settings > Account: the sign-in form (or who you are signed in as)
HUD.p_acct = function () {
  const u = AUTH.user();
  if (u && u.email) { HUD.sheet('hacct', { title: 'Account', rows: [{ name: u.email, sub: 'Signed in', btn: { label: 'Log out', act: 'acctout', w: 27 } }, { name: 'Cloud save', sub: AUTH.status || 'On: saves every 30 s', btn: { label: 'Save now', act: 'acctsave', w: 27 } }] }); return; }
  HUD.sheet('hacct', { title: 'Account', ph: 78, body: (W, py) => `<p class="cempty" style="${cp(12, py + 3, W - 24, 9)}">Sign in to keep your progress online and play on any device.</p>`
    + `<input id="acmail" class="acin" type="email" placeholder="Email" autocomplete="email" style="${cp(12, py + 14, W - 24, 11)}">`
    + `<input id="acpw" class="acin" type="password" placeholder="Password (6+ characters)" autocomplete="current-password" style="${cp(12, py + 28, W - 24, 11)}">`
    + `<p id="acerr" class="acerr" style="${cp(12, py + 41, W - 24, 12)}">${esc(AUTH.err || AUTH.note)}</p>`
    + `<span class="spill go${AUTH.busy ? ' dis' : ''}" data-act="acctin" style="${cp(12, py + 55, (W - 28) / 2, 12)}">Log in</span><span class="spill${AUTH.busy ? ' dis' : ''}" data-act="acctup" style="${cp(W / 2 + 2, py + 55, (W - 28) / 2, 12)}">Sign up</span>` });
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
