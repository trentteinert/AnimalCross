// The Little Dig multiplayer server: a Cloudflare Worker that hands each island to one Durable Object (one copy of `Island`, wherever it runs).
// The island keeps everyone on it, the holes they have dug (until they refill) and the dig spots someone is digging right now (a lock: one digger per spot).
// Clients connect with a websocket to /island/<name> and speak small JSON messages (see the game's js/net.js):
//   client -> server: hello {name, look, x, y, d, a, pid, dev, tok}, stat {pid, xp, ku, fi, fr}, lb {per: 'week' | 'all'}, act, bigstart, bigdug, bigwork, bigturn {id, k: [piece keys]}, wish {c: coins}, chat {text}, namechk {name}, mv {x, y, d, m, a, e}, emo {e}, show {id, tier, pct}, dig {tx, ty, a, e}, dug {tx, ty, a, e}, undig {tx, ty, a}
//   server -> client: welcome {id, players, holes, locks}, lb {n, top, me}, chat {id, name, text, a}, chat-no {why}, rename {name, was, why}, namechk {name, ok, why}, join {p}, leave {id}, mv, emo, show (each with the sender's id), dig-ok / dig-no {why}, hole, lock, unlock
import { DurableObject } from 'cloudflare:workers';

const HOLE_LIFE = 50000;   // ms a dug hole stays before it refills (the game's HOLE_LIFE, js/dig.js)
const LOCK_LIFE = 60000;
function friendKey(k) { let a = 0x811c9dc5, b = 0x01000193; for (let i = 0; i < k.length; i++) { const c = k.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b + c, 2246822519) >>> 0; } return a.toString(36) + b.toString(36); }   // a short stand-in for an account's key
const AFK_MS = 60000;   // ms without input after which a game counts as away (the game's NET_AFK, js/net.js): another device may then take the account over
const BIG_CORNER = 300000;   /* ms to dig its other three spots (12 Dec: the dig-together starts once all four are dug) */
const BIG_LIFE = 150000;   // ms a big community find (the season's T-Rex pieces) lasts once found (the game's BIG.life, js/bigfind.js)
const BIG_NEED = 180, BIG_ACTIVE = 4000, BIG_GAP = 2.5, BIG_AFTER = 5000;   // its uncovered bar (the game's BIG.need ...): seconds of digging to fill; N players digging at once (a go within BIG_ACTIVE ms) count sqrt(N) times one; one go credits at most BIG_GAP s; once full it stays BIG_AFTER ms
const BIG_EVERY = 3600000, BIG_JIT = 0.3;   /* (14 Dec) one big find for the whole island about once an hour (give or take 18 min): each player's own timer used to count, so two players made two an hour */
const BIG_PIECES = 6;   // pieces of the season's find (head, arms, legs, tail)
const WISH_GOAL = 1000, WISH_GROW = 1.25, WISH_LIFE = 24 * 3600 * 1000, WISH_MAX = 1;   /* (one coin a press) */   // the wishing well (the game's WISH, js/well.js): the island's coins toward a wish; each wish granted makes the next 25% bigger; a granted wish blesses everyone for WISH_LIFE; one toss at most WISH_MAX
const SEASON_ID = 'trex', SEASON_KEYS = ['head', 'larm', 'rarm', 'lleg', 'rleg', 'tail'];   // the season's exhibit: everyone's fragments brought to the curator add up here (the game's BIGS, js/bigfind.js)

const MAX_PLAYERS = 40, NAME_MAX = 14, MSG_MAX = 2048, RATE = 40;   // RATE: messages a second one player may send before the extra are dropped
// Word filter for chat and names: a copy of js/filter.js (the game runs it too, to tell you at once). Keep the two in step.
//   hate: slurs and degrading words. A message with one is not sent at all, and a name with one is refused.
//   mask: swearing. In chat the word is starred out (****); a name with one is refused.
// Matching ignores case, common look-alike spellings (sh1t, @ss, $) and stretched letters (fuuuck), and checks whole words
// with their usual endings (fucking, shits), so ordinary words that contain one (class, cocktail, Scunthorpe) are left alone.
// The worst slurs are also looked for with the spaces taken out (n i g g e r): WORD_FLAT. Any word spaced or dotted apart (f u c k, s.h.i.t, fu ck) is joined up and checked too: WORD_SPLIT.
const WORDS = {
  hate: ['nigger', 'nigga', 'faggot', 'fag', 'retard', 'retarded', 'tranny', 'chink', 'spic', 'kike', 'wetback', 'gook', 'beaner', 'towelhead', 'raghead', 'paki', 'dyke', 'coon', 'jigaboo', 'porchmonkey', 'sandnigger', 'heil', 'hitler', 'nazi', 'kys', 'killyourself', 'rape', 'rapist', 'molest', 'pedo', 'pedophile'],
  mask: ['fuck', 'fck', 'fuk', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'whore', 'slut', 'bastard', 'asshole', 'ass', 'arse', 'piss', 'twat', 'wank', 'wanker', 'bollocks', 'jizz', 'cum', 'porn', 'tits', 'boobs', 'dildo', 'skank', 'douche', 'motherfucker']
};
const WORD_ENDS = ['', 's', 'es', 'ed', 'er', 'ers', 'ing', 'in', 'y', 'ty', 'head', 'heads', 'face', 'hole', 'holes', 'bag', 'wit', 'tard'];
const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't' };
const leetOf = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[0-9@$!|+]/g, c => LEET[c] || c);
const squash = s => s.replace(/(.)\1+/g, '$1');   // fuuuck -> fuck (and shitt -> shit)
const WORD_OK = new Set(['spicy', 'cumin', 'cocky', 'cockatoo', 'cocktail', 'dickens', 'bassy', 'classy', 'passy', 'cums']);   // ordinary words a list word plus an ending would catch
const WORD_FLAT = ['nigger', 'nigga', 'faggot', 'killyourself', 'sandnigger', 'porchmonkey', 'towelhead', 'raghead', 'wetback'];   // looked for with spaces and dots taken out
const WORD_SETS = {}, WORD_SQ = {}; for (const k in WORDS) { WORD_SETS[k] = new Set(); WORD_SQ[k] = new Set(); for (const w of WORDS[k]) for (const e of WORD_ENDS) { WORD_SETS[k].add(w + e); WORD_SQ[k].add(squash(w + e)); } }
const hitIn = (k, tok) => tok.length > 1 && !WORD_OK.has(tok) && (WORD_SETS[k].has(tok) || (/(.)\1\1/.test(tok) && WORD_SQ[k].has(squash(tok))));   // (squashed only when letters are stretched: three or more in a row)
const WORD_SPLIT = /(?<![\p{L}\p{N}])[\p{L}\p{N}@$!|+]{1,2}(?:[\s.\-_*,'~]+[\p{L}\p{N}@$!|+]{1,2})+(?![\p{L}\p{N}])/gu;   // letters spaced or dotted apart: f u c k, s.h.i.t, fu ck
const WORD_LONG = k => WORDS[k].filter(w => w.length >= 4);   // (inside a spaced-out run, these are caught even with other letters around them: "o h f u c k")
function wordCheck(text) {   // { hate: true if it holds a slur, clean: the text with swearing starred out }
  let s = String(text || ''), hate = false;
  s = s.replace(WORD_SPLIT, run => {   // spaced-out words first: the run is joined up and checked like one word
    const t = leetOf(run).replace(/[^a-z]/g, ''), sq = squash(t); if (t.length < 3) return run;
    const has = k => hitIn(k, t) || hitIn(k, sq) || (!WORD_OK.has(t) && WORD_LONG(k).some(w => sq.includes(squash(w))));
    if (has('hate')) { hate = true; return run.replace(/[^\s]/g, '*'); } return has('mask') ? run.replace(/[^\s]/g, '*') : run;
  });
  const clean = s.replace(/[\p{L}\p{N}@$!|+]+/gu, w => { const t = leetOf(w).replace(/[^a-z]/g, ''); if (hitIn('hate', t)) { hate = true; return '*'.repeat(w.length); } return hitIn('mask', t) ? '*'.repeat(w.length) : w; });
  if (!hate) { const flat = squash(leetOf(String(text || '')).replace(/[^a-z]/g, '')); for (const w of WORD_FLAT) if (flat.includes(squash(w))) { hate = true; break; } }   // (spaced or dotted out)
  return { hate, clean, masked: clean !== String(text || '') };
}
const CHAT_MAX = 100;   // characters in a chat message
const NAMES_MAX = 20000;   // names kept as taken
const LB_EPOCH = 2;   // (14 Dec) the leaderboard's edition: 2 = wiped after testing, before Playtest 1
const LB_MAX = 2000;   // leaderboard entries kept (one a player)
const LB_KEYS = ['xp', 'ku', 'fi', 'fr'];   // level (XP), kudos, different finds, bone fragments found
const weekOf = t => Math.floor((t - 6 * 3600000 + 3 * 86400000) / 604800000);   // the week number, weeks starting Monday at midnight in Texas (UTC-6; an hour off in summer)
const EMOTES = new Set(['wave', 'smile', 'laugh', 'party', 'grin', 'cry', 'thumbs', 'heart']);

export default {
  async fetch(req, env) {
    const url = new URL(req.url), m = url.pathname.match(/^\/island\/([a-z0-9_-]{1,32})$/i);
    if (url.pathname === '/bug' || url.pathname === '/suggest') return bugReport(req, env, url.pathname === '/suggest');   // bug.html and suggest.html post here, and this passes them on to Discord   // the bug form (bug.html) posts here, and this passes it on to Discord
    if (!m) return new Response(url.pathname === '/' ? 'Little Dig server' : 'Not found', { status: url.pathname === '/' ? 200 : 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a websocket', { status: 426 });
    if (!originOk(req, env)) return new Response('Origin not allowed', { status: 403 });   // (set ORIGINS to the game's address once it is live, so other sites can't join)
    return env.ISLAND.get(env.ISLAND.idFromName(m[1].toLowerCase())).fetch(req);
  }
};

function originOk(req, env) {   // only the game's own pages may use the server (ORIGINS in wrangler.toml; empty lets anyone in)
  const allowed = (env.ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean), origin = req.headers.get('Origin') || '';
  const ok = o => o.includes('*') ? new RegExp('^' + o.split('*').map(q => q.replace(/[.?+^$()[\]{}|\\/]/g, '\\$&')).join('[a-z0-9-]+') + '$').test(origin) : o === origin;   // (a * stands for one name: Netlify's preview links for a branch)
  return !allowed.length || allowed.some(ok);
}

// ---- bug reports: bug.html sends a form here; it goes on to the #bug-tracker forum as a new post ----
// Setup (once): in Discord, #bug-tracker > Edit Channel > Integrations > Webhooks > New Webhook > Copy Webhook URL,
// then Cloudflare > Workers > littledig-server > Settings > Variables and Secrets > add a Secret named BUG_WEBHOOK with that URL.
// Suggestions the same way: a webhook in #suggestions, saved as a Secret named SUGGEST_WEBHOOK.
// Optional: a Text variable BUG_TAGS like {"Crash":"123","Visual":"456"} (the forum's tag ids) so posts get their tag.
const BUG_LIMIT = 5, BUG_WINDOW = 600000, BUG_SEEN = new Map();   // at most 5 reports per person every 10 minutes
const BUG_SHOT_MAX = 8 * 1024 * 1024;   // screenshot size limit (Discord's own limit for webhooks)
async function bugReport(req, env, idea) {   // idea: a suggestion for #suggestions (SUGGEST_WEBHOOK, a text channel: plain messages, not threads)
  const cors = { 'Access-Control-Allow-Origin': req.headers.get('Origin') || '*', 'Vary': 'Origin' };
  const reply = (msg, status) => new Response(JSON.stringify({ ok: status === 200, msg }), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' } });
  if (req.method !== 'POST') return reply('Send the form', 405);
  if (!originOk(req, env)) return reply('Origin not allowed', 403);
  const hook = idea ? env.SUGGEST_WEBHOOK : env.BUG_WEBHOOK; if (!hook) return reply((idea ? 'Suggestions' : 'Bug reports') + ' are not set up yet', 503);
  const ip = req.headers.get('CF-Connecting-IP') || '?', now = Date.now(), seen = (BUG_SEEN.get(ip) || []).filter(t => now - t < BUG_WINDOW);
  if (seen.length >= BUG_LIMIT) return reply('Too many reports at once: try again in a few minutes', 429);
  let f; try { f = await req.formData(); } catch (e) { return reply('Could not read the form', 400); }
  const txt = (k, max) => wordCheck(String(f.get(k) || '').trim().slice(0, max)).clean;
  const title = txt('title', 90), what = txt('what', 1500), expect = txt('expect', 600), steps = txt('steps', 1000), who = txt('who', 40), info = String(f.get('info') || '').slice(0, 900), tag = String(f.get('tag') || ''); const picks = String(f.get('picks') || '').slice(0, 400).replace(/[*_`~|<>@#\r]/g, '');
  if (!title || !what) return reply(idea ? 'Add a title and your idea' : 'Add a title and what happened', 400);
  const shot = f.get('shot'), hasShot = shot && typeof shot === 'object' && shot.size > 0;
  if (hasShot && (shot.size > BUG_SHOT_MAX || !/^image\/(png|jpeg|gif|webp)$/.test(shot.type))) return reply('The screenshot must be an image under 8 MB', 400);
  seen.push(now); BUG_SEEN.set(ip, seen); if (BUG_SEEN.size > 5000) BUG_SEEN.clear();
  const sec = (h, t) => t ? '**' + h + '**\n' + t + '\n' : '';
  const content = idea ? ['## ' + title, picks ? picks.split('\n').map(l => '> ' + l.replace(/^([^:]+):/, '**$1:**')).join('\n') + '\n' : '', what + '\n', expect ? sec('Why it would be fun', expect) : '', who ? '-# Suggested by ' + who + ' in the game' : ''].filter(Boolean).join('\n').slice(0, 2000) : [picks ? picks.split('\n').map(l => '> ' + l.replace(/^([^:]+):/, '**$1:**')).join('\n') + '\n' : '', sec('What happened', what), sec('What they expected', expect), sec('Steps to make it happen again', steps), '**Game info**\n```\n' + info.replace(/`/g, "'") + '\n```', who ? '-# Reported by ' + who : ''].filter(Boolean).join('\n').slice(0, 2000);
  let tags = {}; try { tags = JSON.parse(env.BUG_TAGS || '{}'); } catch (e) { }
  const payload = idea ? { content, username: 'Suggestion Box', allowed_mentions: { parse: [] } } : { thread_name: title, content, username: 'Bug Report', allowed_mentions: { parse: [] }, ...(tags[tag] ? { applied_tags: [String(tags[tag])] } : {}) };
  const out = new FormData(); out.append('payload_json', JSON.stringify(payload));
  if (hasShot) out.append('files[0]', shot, 'screenshot.' + (shot.type.split('/')[1] || 'png'));
  const r = await fetch(hook + (hook.includes('?') ? '&' : '?') + 'wait=true', { method: 'POST', body: out });
  if (!r.ok) return reply('Discord did not take it (' + r.status + '): try again later', 502);
  return reply('Sent', 200);
}

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi ? v : null;
const word = (v, max) => typeof v === 'string' && v.length <= max && /^[\w#.-]*$/.test(v) ? v : null;
const cleanName = v => typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, NAME_MAX) || 'Digger' : 'Digger';
function cleanLook(l) {   // a look is a few short colour/style strings: anything else is dropped
  const o = {}; if (!l || typeof l !== 'object') return o; let n = 0;
  for (const k of Object.keys(l)) { if (n >= 16) break; const kk = word(k, 16), v = word(l[k], 24); if (kk && v != null) { o[kk] = v; n++; } }
  return o;
}
const nameKey = n => n.toLowerCase();   // names are the same whatever their case
const nameBad = n => { if (!/^[A-Za-z0-9_.#-]{3,14}$/.test(n) || /admin|^mod[_.-]|moderator/i.test(n)) return 'bad'; const w = wordCheck(n.replace(/[_.#-]/g, ' ')); return w.hate || w.masked ? 'bad' : null; };   // the game's own name rules (js/data.js badName), and the word filter
const AREAS = new Set(['island', 'museum']);
// signed-in players send their Supabase access token with hello: checked against the project's public keys (JWKS), it says who they really are (p.uid)
let JWKS = null, JWKS_T = 0;
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), c => c.charCodeAt(0));
async function verifyToken(tok, env) {
  if (typeof tok !== 'string' || tok.length > 4096 || !env.SUPABASE_URL) return null;
  try {
    const [h, b, sig] = tok.split('.'), hd = JSON.parse(new TextDecoder().decode(b64u(h))), pl = JSON.parse(new TextDecoder().decode(b64u(b)));
    if (!JWKS || Date.now() - JWKS_T > 3600000 || !JWKS.some(k => k.kid === hd.kid)) { const r = await fetch(env.SUPABASE_URL + '/auth/v1/.well-known/jwks.json'); JWKS = (await r.json()).keys || []; JWKS_T = Date.now(); }
    const k = JWKS.find(q => q.kid === hd.kid); if (!k) return null;
    const imp = hd.alg === 'ES256' ? { name: 'ECDSA', namedCurve: 'P-256' } : hd.alg === 'RS256' ? { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } : null; if (!imp) return null;
    const key = await crypto.subtle.importKey('jwk', { kty: k.kty, crv: k.crv, x: k.x, y: k.y, n: k.n, e: k.e }, imp, false, ['verify']);
    const ok = await crypto.subtle.verify(hd.alg === 'ES256' ? { name: 'ECDSA', hash: 'SHA-256' } : imp, key, b64u(sig), new TextEncoder().encode(h + '.' + b));
    if (!ok || !(pl.exp * 1000 > Date.now()) || pl.iss !== env.SUPABASE_URL + '/auth/v1') return null;
    return typeof pl.sub === 'string' ? pl.sub : null;
  } catch (e) { return null; }
}
const spot = (a, tx, ty) => `${a}:${tx}:${ty}`;

const IDLE_CHECK = 30000, IDLE_MAX = 75000;   // ms: how often to look for players gone quiet, and how long without a heartbeat (the game sends one every 20 s) before they are dropped
export class Island extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.holes = {}; this.locks = {}; this.rate = new Map(); this.chatT = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));   // the game's heartbeat, answered without waking the island; its time is how we know a player is still there (alarm)
    ctx.blockConcurrencyWhile(async () => { this.holes = (await ctx.storage.get('holes')) || {}; this.locks = (await ctx.storage.get('locks')) || {}; this.big = (await ctx.storage.get('big')) || null; this.bigNext = (await ctx.storage.get('bignext')) || 0; this.seas = (await ctx.storage.get('seas')) || null; this.wish = (await ctx.storage.get('wish')) || null; });   // (kept in storage: the island may sleep between visits)
  }
  async fetch(req) {
    const live = this.ctx.getWebSockets().length; if (live >= MAX_PLAYERS) return new Response('Island full', { status: 503 });
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server); server.serializeAttachment({ id: crypto.randomUUID().slice(0, 8), ready: false, t0: Date.now() });
    if (!(await this.ctx.storage.getAlarm())) this.ctx.storage.setAlarm(Date.now() + IDLE_CHECK);
    return new Response(null, { status: 101, webSocket: client });
  }
  prune() {   // holes that have refilled and locks nobody came back for
    const now = Date.now(); let ch = false;
    for (const k in this.holes) if (this.holes[k].until <= now) { delete this.holes[k]; ch = true; }
    for (const k in this.locks) if (this.locks[k].until <= now) { delete this.locks[k]; ch = true; }
    return ch;
  }
  async namesLoad() { if (!this.names) this.names = (await this.ctx.storage.get('names')) || {}; }
  async nameOwner(name, p) {   // someone else's key, if this name is theirs
    await this.namesLoad(); const e = this.names[nameKey(name)]; if (!e) return null; return e.k === p.key || e.k === p.gkey ? null : e.k;
  }
  async claimName(p, want) {   // take a name for this player: theirs if free (their old one is let go), otherwise a numbered one
    let why = nameBad(want); if (!why && p.key && (await this.nameOwner(want, p))) why = 'taken';
    let name = want; if (why) { await this.namesLoad(); for (let i = 0; i < 50; i++) { name = (why === 'taken' ? want.replace(/#.*$/, '').slice(0, 9) : 'Digger') + '#' + (1000 + Math.floor(Math.random() * 9000)); if (!this.names[nameKey(name)]) break; } }
    if (p.key) { await this.namesLoad(); for (const k in this.names) if (this.names[k].k === p.key || (p.gkey && this.names[k].k === p.gkey)) delete this.names[k];
      this.names[nameKey(name)] = { k: p.key, t: Date.now() }; const ks = Object.keys(this.names); if (ks.length > NAMES_MAX) { ks.sort((a, b) => this.names[a].t - this.names[b].t); for (const k of ks.slice(0, ks.length - NAMES_MAX)) delete this.names[k]; }
      this.ctx.storage.put('names', this.names); }
    return { name, why };
  }
  async lbLoad() {   // (14 Dec) LB_EPOCH: change it and deploy to start the leaderboard over (the testing entries all go; everyone playing comes back on as they play)
    if (this.lb) return; this.lb = (await this.ctx.storage.get('lb')) || {};
    if ((await this.ctx.storage.get('lbEpoch')) !== LB_EPOCH) { this.lb = {}; await this.ctx.storage.put('lb', {}); await this.ctx.storage.put('lbEpoch', LB_EPOCH); }
  }
  lbSave() { if (!this.lb || !this.lbDirty) return; this.lbDirty = false; this.lbSaved = Date.now(); this.ctx.storage.put('lb', this.lb); }
  save() { this.ctx.storage.put('holes', this.holes); this.ctx.storage.put('locks', this.locks); }
  send(ws, m) { try { ws.send(JSON.stringify(m)); } catch (e) { } }
  others(ws) { return this.ctx.getWebSockets().filter(w => w !== ws && w.deserializeAttachment().ready); }
  cast(ws, m) { const s = JSON.stringify(m); for (const w of this.others(ws)) try { w.send(s); } catch (e) { } }
  byId(id) { for (const w of this.ctx.getWebSockets()) { const q = w.deserializeAttachment(); if (q && q.ready && q.id === id) return w; } return null; }
  pub(p) { return { acct: !!p.uid, fk: p.fk || '', id: p.id, name: p.name, look: p.look, x: p.x, y: p.y, d: p.d, m: p.m, a: p.a, e: p.e, ac: p.ac || '' }; }
  wishPub() { const w = this.wish || (this.wish = { k: 1, n: 0, goal: WISH_GOAL, until: 0 }); if (w.goal > WISH_GOAL * 5) w.goal = WISH_GOAL;   /* (a pot saved under the old 50,000 goal) */ return { k: w.k, n: w.n, goal: w.goal, until: w.until }; }   // the well: wish number k, coins in, its goal, and when the last granted wish's blessing ends
  seasPub() { const z = this.seas && this.seas.id === SEASON_ID ? this.seas : { id: SEASON_ID, n: 0, g: {} }; return { id: z.id, n: z.n, g: z.g }; }   // the season exhibit: fragments brought in, in all and by piece
  bigPub() {   // the island's big find, if one is going: where, which piece, the spots dug, how long it has left
    const b = this.big; if (!b || b.until <= Date.now()) return null;
    const now = Date.now(), n = Object.values(b.last || {}).filter(t => now - t < BIG_ACTIVE).length;
    return { a: b.a, p: b.p, bx: b.bx, by: b.by, place: b.place, dug: b.dug, left: b.until - now, who: b.who, prog: Math.min(1, (b.prog || 0) / BIG_NEED), n, won: !!b.won };
  }
  holeList() { const now = Date.now(); return Object.values(this.holes).map(h => ({ tx: h.tx, ty: h.ty, a: h.a, e: h.e, left: h.until - now })); }
  lockList() { return Object.values(this.locks).map(l => ({ tx: l.tx, ty: l.ty, a: l.a, by: l.by })); }
  release(id) {   // a player who leaves lets go of the spot they were digging
    let ch = false; for (const k in this.locks) if (this.locks[k].by === id) { const l = this.locks[k]; delete this.locks[k]; ch = true; this.cast(null, { t: 'unlock', tx: l.tx, ty: l.ty, a: l.a }); }
    if (ch) this.save();
  }
  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MSG_MAX) return;
    const p = ws.deserializeAttachment(), now = Date.now(), r = this.rate.get(p.id) || { t: now, n: 0 };
    if (now - r.t > 1000) { r.t = now; r.n = 0; } r.n++; this.rate.set(p.id, r); if (r.n > RATE) return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; } if (!m || typeof m.t !== 'string') return;
    if (m.t === 'hello') {
      p.uid = m.tok ? await verifyToken(m.tok, this.env) : null;   // (a guest, or a checked account)
      Object.assign(p, { ready: true, name: cleanName(m.name), look: cleanLook(m.look), x: num(m.x, 0, 1e5) || 0, y: num(m.y, 0, 1e5) || 0, d: word(m.d, 1) || 'd', m: false, a: AREAS.has(m.a) ? m.a : 'island', e: num(m.e, 0, 200) || 0 });
      p.key = p.uid ? 'u:' + p.uid : word(m.pid, 40) ? 'g:' + m.pid : null; p.gkey = word(m.pid, 40) ? 'g:' + m.pid : null; p.fk = p.key ? friendKey(p.key) : '';   // (fk: who you are to friends, mutes and blocks, without giving away your account's id)
      p.dev = word(m.dev, 40) || null; p.act = Date.now();
      if (p.uid) for (const w of this.ctx.getWebSockets()) { if (w === ws) continue; const q = w.deserializeAttachment(); if (q && q.ready && q.key === p.key && q.dev !== p.dev && Date.now() - (q.act || 0) < AFK_MS) { this.send(ws, { t: 'inuse' }); try { ws.close(1000, 'inuse'); } catch (e) { } return; } }   // (10 Dec) your account is being played on another device right now: not here too (it frees up when that one logs out or goes a minute without input)
      if (p.key) for (const w of this.ctx.getWebSockets()) { if (w === ws) continue; const q = w.deserializeAttachment(); if (q && q.ready && q.key === p.key) { this.send(w, { t: 'kicked' }); this.gone(w); w.serializeAttachment(Object.assign(q, { ready: false, id: null })); } }   // the same player in another window or device: that one is closed (one of you on the island at a time)
      const nm = await this.claimName(p, p.name); if (nm.name !== p.name) { this.send(ws, { t: 'rename', name: nm.name, was: p.name, why: nm.why }); p.name = nm.name; }   // (a name someone else has, or one not allowed: a numbered one instead)
      ws.serializeAttachment(p); if (this.prune()) this.save();
      this.send(ws, { t: 'welcome', id: p.id, players: this.others(ws).map(w => this.pub(w.deserializeAttachment())), holes: this.holeList(), locks: this.lockList(), big: this.bigPub(), bigNext: this.bigNext || 0, seas: this.seasPub(), wish: this.wishPub() });
      this.cast(ws, { t: 'join', p: this.pub(p) }); return;
    }
    if (!p.ready) return;
    if (m.t === 'act' || (m.t === 'mv' && m.m) || m.t === 'dig' || m.t === 'chat') { p.act = now; ws.serializeAttachment(p); }   // (still playing: see AFK_MS)
    switch (m.t) {
      case 'act': return;
      case 'mv': {
        const x = num(m.x, 0, 1e5), y = num(m.y, 0, 1e5); if (x == null || y == null) return;
        p.x = x; p.y = y; p.d = word(m.d, 1) || p.d; p.m = !!m.m; p.ac = word(m.ac, 60) || ''; p.e = num(m.e, 0, 200) || 0; if (AREAS.has(m.a)) p.a = m.a; ws.serializeAttachment(p);
        this.cast(ws, { t: 'mv', id: p.id, x, y, d: p.d, m: p.m, a: p.a, e: p.e, ac: p.ac }); return;   // (ac: what they are doing: digging and its frame, or the find they hold up)
      }
      case 'look': { const want = cleanName(m.name); if (want !== p.name) { const nm = await this.claimName(p, want); if (nm.name !== want) this.send(ws, { t: 'rename', name: nm.name, was: want, why: nm.why }); p.name = nm.name; } p.look = cleanLook(m.look); ws.serializeAttachment(p); this.cast(ws, { t: 'look', id: p.id, name: p.name, look: p.look }); return; }
      case 'stat': {   // a player's totals for the leaderboard: one entry an account (or a guest's device)
        const key = p.uid ? 'u:' + p.uid : (word(m.pid, 40) ? 'g:' + m.pid : null); if (!key) return;
        const xp = int(m.xp, 0, 1e9), ku = int(m.ku, 0, 1e9), fi = int(m.fi, 0, 10000), fr = int(m.fr, 0, 1e9) || 0; if (xp == null || ku == null || fi == null) return;
        await this.lbLoad(); const old = this.lb[key], wk = weekOf(Date.now());
        const wb = !old ? { xp: 0, ku: 0, fi: 0, fr: 0 } : old.wk === wk && old.wb ? old.wb : { xp: old.xp | 0, ku: old.ku | 0, fi: old.fi | 0, fr: old.fr | 0 };   // (where each total stood when this week began: a new week starts from last week's totals; a new player from zero)
        const co = int(m.co, 0, 10000) || 0, dn = int(m.dn, 0, 10000) || 0, lv = int(m.lv, 0, 999) || 0, sn = int(m.sn, 0, 4e12) || (old && old.sn) || Date.now();   // (for the inspect window: collection log, museum donations, level, playing since)
        this.lb[key] = { n: p.name, xp, ku, fi, fr, co, dn, lv, sn, t: Date.now(), wk, wb }; p.lbk = key; ws.serializeAttachment(p);
        if (p.uid && p.gkey && this.lb[p.gkey]) delete this.lb[p.gkey];   /* (12 Dec) signed in: this device's guest entry goes, so the same player isn't on the board twice */
        const keys = Object.keys(this.lb); if (keys.length > LB_MAX) { keys.sort((a, b) => this.lb[a].t - this.lb[b].t); for (const k of keys.slice(0, keys.length - LB_MAX)) delete this.lb[k]; }   // (the ones not seen for longest drop off first)
        this.lbDirty = true; if (Date.now() - (this.lbSaved || 0) > 15000) this.lbSave(); return;
      }
      case 'lb': {   // the top ten of each ranking, and where the asker stands in each
        await this.lbLoad(); const per = m.per === 'week' ? 'week' : 'all', wk = weekOf(Date.now());
        const val = (e, f) => per === 'week' ? (e.wk === wk && e.wb ? Math.max(0, (e[f] | 0) - (e.wb[f] | 0)) : 0) : e[f] | 0;   // (this week: what each gained since Monday)
        const byName = {}; for (const [k, e] of Object.entries(this.lb)) { const o = byName[e.n]; if (!o || (k[0] === 'u' && o[0][0] !== 'u') || (k[0] === o[0][0] && e.t > o[1].t)) byName[e.n] = [k, e]; } if (p.lbk && this.lb[p.lbk]) byName[this.lb[p.lbk].n] = [p.lbk, this.lb[p.lbk]];   /* (12 Dec) one entry a name: the signed-in one, else the latest (yours always yours) */
        const all = Object.values(byName).filter(([, e]) => per === 'all' || e.wk === wk), out = { t: 'lb', per, n: all.length, top: {}, me: {}, mv: {} };
        for (const f of LB_KEYS) { all.sort((a, b) => val(b[1], f) - val(a[1], f) || a[1].t - b[1].t); out.top[f] = all.filter(([, e]) => per === 'all' || val(e, f) > 0).slice(0, 10).map(([k, e]) => ({ n: e.n, v: val(e, f), me: k === p.lbk })); const i = all.findIndex(([k]) => k === p.lbk); out.me[f] = i >= 0 ? i + 1 : null; out.mv[f] = i >= 0 ? val(all[i][1], f) : 0; }
        this.send(ws, out); return;
      }
      case 'inspect': {   // tapping another player: their name, look and totals (from the leaderboard's entry for them)
        const w = this.byId(m.id); if (!w) { this.send(ws, { t: 'inspect', id: m.id, gone: true }); return; } const q = w.deserializeAttachment(); await this.lbLoad(); const e = (q.lbk && this.lb[q.lbk]) || {};
        this.send(ws, { t: 'inspect', id: q.id, fk: q.fk || '', n: q.name, look: q.look, acct: !!q.uid, lv: e.lv | 0, xp: e.xp | 0, ku: e.ku | 0, fi: e.fi | 0, fr: e.fr | 0, co: e.co | 0, dn: e.dn | 0, sn: e.sn || 0 }); return;
      }
      case 'freq': {   // a friend request: to them if they're on the island (they answer with facc)
        const w = this.byId(m.id); if (!w || w === ws || !p.fk) return; const q = w.deserializeAttachment(); if (!q.fk) return;
        this.send(w, { t: 'freq', id: p.id, n: p.name, fk: p.fk }); return;
      }
      case 'facc': {   // yes to a friend request: both of you get each other
        const fk0 = word(m.fk, 20); let w = this.byId(m.id); if (!w && fk0) for (const w2 of this.ctx.getWebSockets()) { const q2 = w2.deserializeAttachment(); if (q2 && q2.ready && q2.fk === fk0) { w = w2; break; } }   /* (14 Dec) by who they are, too: a phone that went to sleep comes back with a new connection id, and the yes went nowhere */ if (!w || w === ws || !p.fk) return; const q = w.deserializeAttachment(); if (!q.fk) return;
        this.send(ws, { t: 'friend', n: q.name, fk: q.fk }); this.send(w, { t: 'friend', n: p.name, fk: p.fk }); return;
      }
      case 'fon': {   // which of my friends are on now, and where
        const ks = new Set((Array.isArray(m.ks) ? m.ks : []).slice(0, 200).map(k => word(k, 20)).filter(Boolean)), on = {};
        for (const w of this.ctx.getWebSockets()) { const q = w.deserializeAttachment(); if (q && q.ready && q.fk && ks.has(q.fk)) on[q.fk] = { n: q.name, a: q.a }; }
        this.send(ws, { t: 'fon', on }); return;
      }
      case 'report': {   // reporting a player: to the moderators' Discord channel (REPORT_WEBHOOK, or a thread in the bug reports forum)
        const w = this.byId(m.id), q = w ? w.deserializeAttachment() : null, why = String(m.why || '').replace(/[\u0000-\u001f<>@]/g, '').slice(0, 300), last = (this.rep || (this.rep = new Map())).get(p.id) || 0;
        if (!q || now - last < 60000) { this.send(ws, { t: 'report', ok: false }); return; } this.rep.set(p.id, now);
        const hook = this.env.REPORT_WEBHOOK || this.env.BUG_WEBHOOK; if (!hook) { this.send(ws, { t: 'report', ok: false }); return; }
        const text = `Player report: **${q.name}** (${q.uid ? 'account' : 'guest'}, ${q.fk}) reported by ${p.name}${why ? '\n> ' + why : ''}`;
        const body = this.env.REPORT_WEBHOOK ? { content: text, allowed_mentions: { parse: [] } } : { content: text, thread_name: ('Player report: ' + q.name).slice(0, 90), allowed_mentions: { parse: [] } };
        try { const r = await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); this.send(ws, { t: 'report', ok: r.ok }); } catch (e) { this.send(ws, { t: 'report', ok: false }); }
        return;
      }
      case 'namechk': {   // is this name free (and allowed)? asked before a player takes it
        const want = cleanName(m.name), why = nameBad(want) || ((await this.nameOwner(want, p)) ? 'taken' : null); this.send(ws, { t: 'namechk', name: want, ok: !why, why }); return;
      }
      case 'chat': {   // a chat message: rate limited and filtered, then to everyone on the island (the sender too, so they see it as sent)
        if (typeof m.text !== 'string') return; const text = m.text.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX); if (!text) return;
        const c = this.chatT.get(p.id) || []; while (c.length && now - c[0] > 10000) c.shift();
        if (c.length >= 4 || (c.length && now - c[c.length - 1] < 1200)) { this.send(ws, { t: 'chat-no', why: 'slow' }); return; } c.push(now); this.chatT.set(p.id, c);
        const w = wordCheck(text); if (w.hate) { this.send(ws, { t: 'chat-no', why: 'words' }); return; }
        const out = JSON.stringify({ t: 'chat', id: p.id, name: p.name, text: w.clean, a: p.a }); for (const s2 of this.ctx.getWebSockets()) if (s2.deserializeAttachment().ready) try { s2.send(out); } catch (e) { } return;
      }
      case 'emo': if (EMOTES.has(m.e)) this.cast(ws, { t: 'emo', id: p.id, e: m.e }); return;
      case 'found': { const id = word(m.id, 40), tier = int(m.tier, 1, 9), pct = int(m.pct, 0, 100); if (id) this.cast(ws, { t: 'found', id: p.id, item: id, tier: tier || 1, pct: pct || 0 }); return; }   // (13 Dec) a find dug up: to the others, whose games show it in the chat feed if they're in the same zone
      case 'show': { const id = word(m.id, 40), tier = int(m.tier, 1, 9), pct = int(m.pct, 0, 100); if (id) this.cast(ws, { t: 'show', id: p.id, item: id, tier: tier || 1, pct: pct || 0 }); return; }
      case 'bigstart': {   // someone dug up the corner of a big find: it is the island's, unless one is already going (then they hear of that one instead)
        const cur = this.bigPub(); if (cur) { this.send(ws, { t: 'big', b: cur }); return; }
        if (Date.now() < (this.bigNext || 0)) { this.send(ws, { t: 'bignext', at: this.bigNext, no: true }); return; }   /* (too soon after the island's last one: this dig was just a dig) */
        const a = AREAS.has(m.a) ? m.a : null, bx = int(m.bx, 0, 4096), by = int(m.by, 0, 4096), pc = int(m.p, 0, BIG_PIECES - 1); if (!a || bx == null || by == null || pc == null) return;
        const dug = (Array.isArray(m.dug) ? m.dug : []).slice(0, 4).map(d => [int(d && d[0], 0, 4096), int(d && d[1], 0, 4096)]).filter(d => d[0] != null && d[1] != null && d[0] >= bx && d[0] <= bx + 1 && d[1] >= by && d[1] <= by + 1);
        this.big = { a, p: pc, bx, by, place: String(m.place || '').replace(/[^\w '-]/g, '').slice(0, 30), dug, until: Date.now() + BIG_CORNER, who: p.name, prog: 0, last: {}, won: false }; this.ctx.storage.put('big', this.big);
        this.bigNext = Date.now() + BIG_EVERY * (1 + (Math.random() * 2 - 1) * BIG_JIT); this.ctx.storage.put('bignext', this.bigNext);
        this.cast(ws, { t: 'big', b: this.bigPub(), start: true }); { const nx = { t: 'bignext', at: this.bigNext }; this.send(ws, nx); this.cast(ws, nx); } return;
      }
      case 'wish': {   // coins tossed in the wishing well: they count for the whole island; when the pot is full the wish comes true (a blessing for everyone) and the next one starts, bigger
        const c = Math.floor(+m.c); if (!(c > 0 && c <= WISH_MAX)) return; const now0 = Date.now(); if (now0 - (p.wishT || 0) < 250) return; p.wishT = now0;   /* (one coin at a time, not too fast) */ const w = this.wishPub() && this.wish;
        w.n += c; if (w.n >= w.goal) { w.k++; w.n = 0; w.goal = Math.round(w.goal * WISH_GROW / 10) * 10; w.until = Date.now() + WISH_LIFE; }
        this.ctx.storage.put('wish', w); const out = { t: 'wish', w: this.wishPub() }; this.send(ws, out); this.cast(ws, out); return;
      }
      case 'bigturn': {   // fragments of the season's find brought to the curator: they count for the whole island (at most 3 at a time)
        if (m.id !== SEASON_ID || !Array.isArray(m.k)) return; const ks = m.k.slice(0, 3).filter(k => SEASON_KEYS.includes(k)); if (!ks.length) return;
        if (!this.seas || this.seas.id !== SEASON_ID) this.seas = { id: SEASON_ID, n: 0, g: {} };
        for (const k of ks) { this.seas.n++; this.seas.g[k] = (this.seas.g[k] | 0) + 1; } this.ctx.storage.put('seas', this.seas);
        const out = { t: 'seas', s: this.seasPub() }; this.send(ws, out); this.cast(ws, out); return;
      }
      case 'bigwork': {   // a go at the big find: credit the seconds since this player's last go (at most BIG_GAP), shared out over everyone digging now (sqrt: more hands, faster, but not instantly)
        const b = this.big; if (!this.bigPub() || b.won || b.dug.length < 4) return; const now = Date.now(), k = p.key || p.id; b.last = b.last || {};
        const c = b.last[k] ? Math.min(BIG_GAP, (now - b.last[k]) / 1000) : 1; b.last[k] = now;
        const n = Math.max(1, Object.values(b.last).filter(t => now - t < BIG_ACTIVE).length), was = Math.floor((b.prog || 0) / BIG_NEED * 100);
        b.prog = (b.prog || 0) + c / Math.sqrt(n); if (b.prog >= BIG_NEED) { b.won = true; b.until = Math.min(b.until, now + BIG_AFTER); }
        this.ctx.storage.put('big', b);
        if (b.won || Math.floor(b.prog / BIG_NEED * 100) !== was || now - (b.castAt || 0) > 1500) { b.castAt = now; const out = { t: 'big', b: this.bigPub() }; this.send(ws, out); this.cast(ws, out); }   // (everyone hears at each whole percent, or every 1.5 s, and when it's uncovered)
        return;
      }
      case 'bigdug': {   // one of its spots dug
        const b = this.bigPub(), tx = int(m.tx, 0, 4096), ty = int(m.ty, 0, 4096); if (!b || tx == null || ty == null || tx < b.bx || tx > b.bx + 1 || ty < b.by || ty > b.by + 1) return;
        if (!this.big.dug.some(d => d[0] === tx && d[1] === ty)) { this.big.dug.push([tx, ty]); if (this.big.dug.length >= 4 && !this.big.go) { this.big.go = true; this.big.until = Date.now() + BIG_LIFE; } this.ctx.storage.put('big', this.big); }   /* all four dug: its clock starts */
        this.cast(ws, { t: 'big', b: this.bigPub() }); return;
      }
      case 'dig': case 'dug': case 'undig': {
        const tx = int(m.tx, 0, 4096), ty = int(m.ty, 0, 4096), a = AREAS.has(m.a) ? m.a : null, e = num(m.e, 0, 200) || 0; if (tx == null || ty == null || !a) return;
        this.prune(); const k = spot(a, tx, ty), lk = this.locks[k];
        if (m.t === 'dig') {
          if (this.holes[k]) { this.send(ws, { t: 'dig-no', tx, ty, a, why: 'dug' }); return; }
          if (lk && lk.by !== p.id) { this.send(ws, { t: 'dig-no', tx, ty, a, why: 'busy' }); return; }
          for (const q in this.locks) if (this.locks[q].by === p.id && q !== k) { const o = this.locks[q]; delete this.locks[q]; this.cast(null, { t: 'unlock', tx: o.tx, ty: o.ty, a: o.a }); }   // (one spot at a time)
          this.locks[k] = { tx, ty, a, by: p.id, until: Date.now() + LOCK_LIFE }; this.save();
          this.send(ws, { t: 'dig-ok', tx, ty, a }); this.cast(ws, { t: 'lock', tx, ty, a, by: p.id }); return;
        }
        if (m.t === 'dug') {
          if (lk && lk.by !== p.id) return; if (this.holes[k]) return;
          delete this.locks[k]; this.holes[k] = { tx, ty, a, e, until: Date.now() + HOLE_LIFE }; this.save();
          this.cast(ws, { t: 'hole', tx, ty, a, e, left: HOLE_LIFE }); return;
        }
        if (lk && lk.by === p.id) { delete this.locks[k]; this.save(); this.cast(ws, { t: 'unlock', tx, ty, a }); }
        return;
      }
    }
  }
  async alarm() {   // players whose game has gone quiet (a phone put to sleep, a closed tab whose connection never said goodbye) are dropped, so nobody sees them standing there
    const now = Date.now(), all = this.ctx.getWebSockets();
    for (const w of all) { const p = w.deserializeAttachment() || {}, hb = this.ctx.getWebSocketAutoResponseTimestamp(w), last = Math.max(p.t0 || 0, p.seen || 0, hb ? hb.getTime() : 0); if (now - last > IDLE_MAX) this.gone(w); }
    if (this.ctx.getWebSockets().length) this.ctx.storage.setAlarm(now + IDLE_CHECK);
  }
  async webSocketClose(ws) { this.gone(ws); }
  async webSocketError(ws) { this.gone(ws); }
  gone(ws) {
    const p = ws.deserializeAttachment(); if (!p || !p.id) return; this.rate.delete(p.id);
    try { ws.close(1000, 'bye'); } catch (e) { }
    if (p.ready) { this.cast(ws, { t: 'leave', id: p.id }); this.release(p.id); } this.lbSave();
  }
}
