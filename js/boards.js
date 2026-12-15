// The boards by the spawn (art: tools/src/Boards.aseprite): map objects {k:'board', v:'task' | 'lead' | 'chalk'}.
//   task:  the task board. Press at it: today's and this week's tasks (js/tasks.js).
//   lead:  the leaderboard. Press at it: where you rank against everyone who has played, by level, kudos and finds (from the island server).
//   chalk: a chalkboard, only scenery for now.
// The leaderboard: every player's game sends its totals to the server now and then ('stat'); the server keeps one entry a player
// (a signed-in account, or this device for a guest: S.pid) and answers 'lb' with the top ten of each and your own place.
const BOARD_ART = { task: 'board_task', lead: 'board_lead', chalk: 'board_chalk' };
function boardSpr(v) {
  const key = 'board_' + v; if (SPR[key]) return SPR[key]; const im = ASSET.img[BOARD_ART[v]]; if (!im) return null;
  const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = Math.floor(im.width / 2); c.ay = im.height - 1; return SPR[key] = c;
}
function drawBoard(o, cx, cy) {
  const s = o.spr; if (!s) return; G0.globalAlpha = 0.35; G0.drawImage(shadowSpr(30, 5), Math.round(o.x - 15 - cx), Math.round(o.y - 3 - cy)); G0.globalAlpha = 1;   // (a soft shadow on the ground under its legs)
  g.drawImage(s, Math.round(o.x - s.ax - cx), Math.round(o.y - s.ay - cy)); if (typeof glassGlow === 'function') glassGlow(o, 'board_' + o.v, Math.round(o.x - s.ax - cx), Math.round(o.y - s.ay - cy));
  if (o.v === 'lead' && typeof glassMask === 'function') { const m = glassMask(s, 'board_lead'), nk = Math.max(DAY_LIT, clamp((1 - (typeof SUN === 'number' ? SUN : 1)) * 1.3 - 0.15, 0, 1));   /* (15 Dec) the case lit from inside, drawn after the cut-outs (its own picture in front of its glow cut it out, like the lamp posts) */
    if (m) GLOWQ.push(['lit', m, Math.round(o.x - s.ax - cx), Math.round(o.y - s.ay - cy), nk * 0.45 * g.globalAlpha]); }   // (the trophy case's cups lit at night)
  if (o.v === 'task' && typeof taskUnclaimed === 'function' && taskUnclaimed()) {   // a reward waiting: a bobbing "!" over the board
    const x = Math.round(o.x - cx), y = Math.round(o.y - s.ay - cy - 12 + Math.sin(performance.now() / 180) * 1.5);
    g.fillStyle = '#2a1c1c'; g.fillRect(x - 2, y - 1, 4, 8); g.fillRect(x - 2, y + 8, 4, 4); g.fillStyle = '#ffd877'; g.fillRect(x - 1, y, 2, 6); g.fillRect(x - 1, y + 9, 2, 2);   // (a little pixel "!", dark-edged)
  }
}
function boardTargets(px, py, consider) {   // called from findTarget: in front of a board (south of it), facing it
  for (const o of W.objs) if (o.k === 'board' && o.v !== 'chalk') { const hw = o.spr ? Math.max(10, o.spr.width / 2) : 16, d = footD(o.x - hw, o.y - 10, o.x + hw, o.y + 2, px, py); if (d < 18) consider('board', o, o.x, o.y - 8, d, 30, -14); }   // (13 Dec: from any side, not only in front)
}
const boardInfo = o => o.v === 'lead' ? { icon: 'book', hint: 'Press to see the leaderboard' } : { icon: 'book', hint: 'Press to see your tasks' };
function boardUse(o) { if (o.v === 'lead') UI.openLeaders(); else UI.openTasks(); }

// (the task board's window: UI.openTasks in js/tasks.js)

// ---- the leaderboard ----
const LB = { data: null, tab: 'xp', per: 'week', sent: '', t: 0, wait: false };   // per: this week's board (what each player gained since Monday, Texas time) or all time
const LB_TABS = [['xp', 'Level'], ['ku', 'Kudos'], ['fi', 'Finds'], ['fr', 'Fragments']];
function lbMine() { return { dn: Object.keys(S.don || {}).length, xp: S.xp | 0, ku: S.kudos | 0, fi: Object.values(S.col || {}).filter(c => c && c.n > 0).length, fr: S.fragAll | 0 }; }   // finds: how many different things you have found
LB.push = function (force) {   // your totals to the server, when they have changed (at most every 20 s)
  if (typeof NET === 'undefined' || !NET.on) return; const m = lbMine(), k = JSON.stringify(m), now = performance.now();
  if (!force && (k === LB.sent || now - LB.t < 20000)) return; if (!S.pid) { S.pid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); saveState(); }
  LB.sent = k; LB.t = now; NET.send({ t: 'stat', pid: S.pid, xp: m.xp, ku: m.ku, fi: m.fi, fr: m.fr, dn: Object.keys(S.don || {}).length, lv: levelOf(S.xp).L, sn: Math.floor(S.since || 0) });   // (dn, lv, sn: shown when someone inspects you, js/friends.js)
};
setInterval(() => LB.push(false), 5000);
LB.got = function (m) { LB.data = m; LB.wait = false; if (UI.isOpen && UI.cur === 'lead') UI.openLeaders(true); };
UI.openLeaders = function (again) {
  if (!again) { LB.wait = !!(typeof NET !== 'undefined' && NET.on); if (LB.wait) { LB.push(true); NET.send({ t: 'lb', per: LB.per }); clearTimeout(LB.to); LB.to = setTimeout(() => { if (LB.wait) { LB.wait = false; LB.fail = true; if (UI.isOpen && UI.cur === 'lead') UI.openLeaders(true); } }, 5000); } LB.fail = false; }   // (no answer in 5 s: the server is an older one without rankings)
  const k = LB.tab, wk = LB.per === 'week', d = LB.data && (LB.data.per || 'all') === LB.per ? LB.data : null, mine = lbMine(), unit = { xp: 'Lv.', ku: 'kudos', fi: 'finds', fr: 'frags' }[k], show = (e, v) => k === 'xp' ? (wk && e !== null ? '+' + shortNum(v) + ' XP' : 'Lv. ' + levelOf(v).L) : (wk && e !== null ? '+' : '') + v + ' ' + unit;   // (this week: what was gained; your own row's total is shown as it is)
  const badge = r => `<span class="lbr${r <= 3 ? ' t' + r : ''}">${r}</span>`;
  let rows = [], note = '';
  if (!NET.on) { note = 'The leaderboard needs a connection to the island. Here are your own totals.'; rows = [{ pic: badge('–'), name: esc(S.name || 'You'), sub: 'You', btn: { label: show(null, mine[k]), act: 'lbnop', w: 34 } }]; }
  else if (LB.fail && !LB.wait) note = 'The rankings could not be reached just now. Try again in a bit.';
  else if (!d || LB.wait) note = 'Fetching the rankings…';
  else {
    const top = (d.top && d.top[k]) || [], me = d.me ? d.me[k] : null;
    rows = top.map((e, i) => ({ pic: badge(i + 1), name: esc(e.n) + (e.me ? ' (you)' : ''), sub: e.me ? 'That\'s you!' : '', btn: { label: show(e, e.v), act: 'lbnop', w: 34, cls: e.me ? 'go' : '' } }));
    if (me && me > top.length) rows.push({ pic: badge(me), name: esc(S.name || 'You') + ' (you)', sub: `${me} of ${d.n}`, btn: { label: wk && d.mv ? show({}, d.mv[k] | 0) : show(null, mine[k]), act: 'lbnop', w: 34, cls: 'go' } });
    if (!rows.length) note = 'No one is ranked yet. Go dig something up!';
  }
  UI.listWin('lead', { title: wk ? 'This Week' : 'All Time', count: d && NET.on && !LB.wait ? d.n + ' diggers' : null, tabs: LB_TABS, tab: k, tabAct: 'lbtab', rows, fit: 6, footSpace: true, note, empty: ' ', pk: 'lead/' + LB.per + k,
    foot: { label: wk ? 'Show all time' : 'Show this week', act: 'lbper' } }); WIN.redraw = () => UI.openLeaders(true);
  if (!again) sfx('pop');
};
UI.lbClick = function (a, p) { if (a === 'lbnop') return true; if (a === 'lbper') { LB.per = LB.per === 'week' ? 'all' : 'week'; UI.openLeaders(); return true; } if (a !== 'lbtab') return false; LB.tab = p; UI.openLeaders(true); return true; };
