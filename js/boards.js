// The boards by the spawn (art: tools/src/Boards.aseprite): map objects {k:'board', v:'task' | 'lead' | 'chalk'}.
//   task:  the task board. Press at it: today's and this week's tasks.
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
  g.drawImage(s, Math.round(o.x - s.ax - cx), Math.round(o.y - s.ay - cy));
}
function boardTargets(px, py, consider) {   // called from findTarget: in front of a board (south of it), facing it
  for (const o of W.objs) if (o.k === 'board' && o.v !== 'chalk') { const dx = Math.abs(o.x - px), dy = py - o.y; if (dx < 16 && dy > -2 && dy < 26) consider('board', o, o.x, o.y - 8, dy + dx * 0.3, 30, -14); }
}
const boardInfo = o => o.v === 'lead' ? { icon: 'book', hint: 'Press to see the leaderboard' } : { icon: 'book', hint: 'Press to see your tasks' };
function boardUse(o) { if (o.v === 'lead') UI.openLeaders(); else UI.openTasks(); }

// ---- the task board: today's and this week's tasks (the same tasks and counting as the old journal's tasks page: JR_TASKS, jrTrack in js/journal.js) ----
const TB = { tab: 'day' };
const taskName = t => t.charAt(0) + t.slice(1).toLowerCase().replace(/ 80%/, ' 80%');
UI.openTasks = function (again) {
  const tr = jrTrack(), k = TB.tab, list = JR_TASKS[k].filter(t => SALVAGE_ON || t[1] !== 'salv');   // (no salvage tasks while salvage is out of the game)
  const rows = list.map(t => { const v = Math.max(0, Math.min(t[2], tr.cur[t[1]] - tr[k][t[1]])), done = v >= t[2];
    return { pic: `<span class="lbr${done ? ' t1' : ''}">${done ? '✓' : '·'}</span>`, name: taskName(t[0]), sub: done ? 'Done!' : `${t[2] - v} to go`, btn: { label: done ? 'Done' : v + '/' + t[2], act: 'lbnop', w: 30, cls: done ? 'go' : '' } }; });
  const left = list.filter(t => tr.cur[t[1]] - tr[k][t[1]] < t[2]).length;
  UI.listWin('tasks', { title: 'Task Board', count: left ? left + ' left' : 'All done!', tabs: [['day', 'Daily'], ['week', 'Weekly']], tab: k, tabAct: 'tbtab', rows, fit: 5, note: k === 'day' ? 'New tasks every day at midnight.' : 'New tasks every Monday.', pk: 'tasks/' + k });
  if (!again) sfx('pop');
};

// ---- the leaderboard ----
const LB = { data: null, tab: 'xp', sent: '', t: 0, wait: false };
const LB_TABS = [['xp', 'Level'], ['ku', 'Kudos'], ['fi', 'Finds']];
function lbMine() { return { xp: S.xp | 0, ku: S.kudos | 0, fi: Object.values(S.col || {}).filter(c => c && c.n > 0).length }; }   // finds: how many different things you have found
LB.push = function (force) {   // your totals to the server, when they have changed (at most every 20 s)
  if (typeof NET === 'undefined' || !NET.on) return; const m = lbMine(), k = JSON.stringify(m), now = performance.now();
  if (!force && (k === LB.sent || now - LB.t < 20000)) return; if (!S.pid) { S.pid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); saveState(); }
  LB.sent = k; LB.t = now; NET.send({ t: 'stat', pid: S.pid, xp: m.xp, ku: m.ku, fi: m.fi });
};
setInterval(() => LB.push(false), 5000);
LB.got = function (m) { LB.data = m; LB.wait = false; if (UI.isOpen && UI.cur === 'lead') UI.openLeaders(true); };
UI.openLeaders = function (again) {
  if (!again) { LB.wait = !!(typeof NET !== 'undefined' && NET.on); if (LB.wait) { LB.push(true); NET.send({ t: 'lb' }); clearTimeout(LB.to); LB.to = setTimeout(() => { if (LB.wait) { LB.wait = false; LB.fail = true; if (UI.isOpen && UI.cur === 'lead') UI.openLeaders(true); } }, 5000); } LB.fail = false; }   // (no answer in 5 s: the server is an older one without rankings)
  const k = LB.tab, d = LB.data, mine = lbMine(), unit = { xp: 'Lv.', ku: 'kudos', fi: 'finds' }[k], show = (e, v) => k === 'xp' ? 'Lv. ' + levelOf(v).L : v + ' ' + unit;
  const badge = r => `<span class="lbr${r <= 3 ? ' t' + r : ''}">${r}</span>`;
  let rows = [], note = '';
  if (!NET.on) { note = 'The leaderboard needs a connection to the island. Here are your own totals.'; rows = [{ pic: badge('–'), name: esc(S.name || 'You'), sub: 'You', btn: { label: show(null, mine[k]), act: 'lbnop', w: 34 } }]; }
  else if (LB.fail && !LB.wait) note = 'The rankings could not be reached just now. Try again in a bit.';
  else if (!d || LB.wait) note = 'Fetching the rankings…';
  else {
    const top = (d.top && d.top[k]) || [], me = d.me ? d.me[k] : null;
    rows = top.map((e, i) => ({ pic: badge(i + 1), name: esc(e.n) + (e.me ? ' (you)' : ''), sub: e.me ? 'That\'s you!' : '', btn: { label: show(e, e.v), act: 'lbnop', w: 34, cls: e.me ? 'go' : '' } }));
    if (me && me > top.length) rows.push({ pic: badge(me), name: esc(S.name || 'You') + ' (you)', sub: `${me} of ${d.n}`, btn: { label: show(null, mine[k]), act: 'lbnop', w: 34, cls: 'go' } });
    if (!rows.length) note = 'No one is ranked yet. Go dig something up!';
  }
  UI.listWin('lead', { title: 'Leaderboard', count: d && NET.on && !LB.wait ? d.n + ' diggers' : null, tabs: LB_TABS, tab: k, tabAct: 'lbtab', rows, fit: 6, footSpace: true, note, empty: ' ', pk: 'lead/' + k });
  if (!again) sfx('pop');
};
UI.lbClick = function (a, p) { if (a === 'lbnop') return true; if (a === 'tbtab') { TB.tab = p; UI.openTasks(true); return true; } if (a !== 'lbtab') return false; LB.tab = p; UI.openLeaders(true); return true; };
