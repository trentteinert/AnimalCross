// Tip notes: scraps of paper lying around the island (map objects k:'tip', placed in maps/island.json or with the editor).
// Walk up to one and press the action button: the note opens big, with a hint written on its lines. Tap it for the next page (or to close).
// Unread notes catch the light now and then. A note you have read is gone from the ground for good (S.tipsRead).
// A note's `id` picks its text from TIPS below. A note placed in the editor with no id gets the first tip not already lying somewhere.
const TIPS = {   // (Trenton's tips, 11 Dec; each note on the map names its id)
  offpath: 'Dig off the beaten path for better odds of a find.',
  swap: 'Found a better copy? The curator will swap it in and hand back the old one to sell.',
  stars: 'The stars on a case show how clean the piece in it is.',
  bits: 'The mad man Bits buys anything the museum doesn\'t need. Don\'t make him think you want to chat.',
  bigdig: 'Big Digs happen about once every hour. If you find one, you get an extra little bonus.',
  bigholes: 'Bigger holes allow for bigger rewards.',
  gates: 'These gates open once you become more versed in the art of digging.',
  bench: 'Matt\'s Workbench in town can upgrade your mattock.',
  heart: 'A mattock is the heart and soul of any archaeologist\'s toolkit.',
  tasks: 'The task board opens up new tasks every day. Check it out in the town center.',
  sandwich: 'Someone buried a sandwich here... please stop burying sandwiches.',
  faster: 'Every new mattock digs faster than the last. Your arms will thank you.',
  effort: 'The ground can tell when you\'ve made an effort.',
  pottery: 'Bolt a Pottery attachment on your mattock and the ground coughs up more pots. Nobody knows why. Don\'t ask the ground.',
  story: 'The curator says every piece tells a story. Most of them are "I was a pot."',
  seagull: 'Speedy Sam once raced a seagull to the museum. The seagull is still recovering.',
  diamond: 'Rumour has it Matt\'s Diamond Mattock has never actually touched dirt.',
  building: 'You can\'t dig in a building. We\'ve checked. Thoroughly. Kudo was not pleased.',
  ranks: 'Achievements pay out coins and XP, and rank points too. Earn enough and you climb the ranks: Beginner, Novice, Apprentice, all the way to Grandmaster. Your rank\'s colour shows by your name.'   // (12 Dec)
};
const TIP_ALL = ['swap', 'stars', 'bits', 'bigdig', 'bigholes', 'gates', 'bench', 'heart', 'tasks', 'sandwich', 'faster', 'effort', 'pottery', 'story', 'seagull', 'diamond', 'building', 'ranks'];   // the notes lying about (island and museum): reading them all is an achievement ('notes', js/tasks.js)
const tipsFound = () => TIP_ALL.filter(k => S.tipsRead && S.tipsRead[k]).length;
const TIP = { pages: null, page: 0, k: 2, img: null };
const tipText = o => TIPS[o.tid] || '';
function tipAssign() {   // notes with no id (fresh from the editor): the tips not lying anywhere yet, in order
  const used = new Set(W.objs.filter(o => o.k === 'tip' && o.src && o.src.id).map(o => o.src.id)), free = Object.keys(TIPS).filter(k => !used.has(k));
  for (const o of W.objs) if (o.k === 'tip') o.tid = o.src && o.src.id ? o.src.id : free.shift() || 'offpath';
}
function tipSpr() {
  if (SPR.tip) return SPR.tip; const im = ASSET.img.tip_floor; if (!im) return null;
  const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = Math.floor(im.width / 2); c.ay = im.height - 1; return SPR.tip = c;
}
function drawTip(o, cx, cy, now) {   // flat on the ground (drawn before people: see instantiate), and an unread one glints every few seconds
  if (o.gone) return; const read = S.tipsRead && S.tipsRead[o.tid];
  if (read && !(UI.isOpen && UI.cur === 'tip')) { o.gone = true; burst(o.x, o.y - 3, '#d3c5b5', 8, 26, 0.5, 60, 1); return; }   // read: once the note is closed it is gone from the ground, with a little puff of paper
  const s = tipSpr(); if (!s) return; const x = Math.round(o.x - s.ax - cx), y = Math.round(o.y - s.ay - cy); g.drawImage(s, x, y);
  if (read) return;
  const t = (now + (o.ph || 0)) % 3.2; if (t > 0.5) return; const f = t < 0.12 || t > 0.38 ? 0 : 1, gx = x + 10, gy = y + 1;
  g.fillStyle = 'rgba(255,250,228,0.95)'; g.fillRect(gx, gy, 1, 1);
  if (f) { g.fillStyle = 'rgba(255,250,228,0.7)'; g.fillRect(gx - 1, gy, 3, 1); g.fillRect(gx, gy - 1, 1, 3); }
}
function tipTargets(px, py, consider) {   // called from findTarget: a note at your feet or just in front of you
  for (const o of W.objs) if (o.k === 'tip' && !o.gone && !(S.tipsRead && S.tipsRead[o.tid])) { if (!sameLv(o)) continue; const fy = footY(o), d = Math.hypot(o.x - px, fy - 3 - py); if (d < 26) consider('tip', o, o.x, fy - 3, d, 22, -8); }   // (up on a top: measured where you walk up there)
}
// The note's ruled lines (in the art, assets/ui/tip_note.png): where each starts and ends (x, y at that end); they slope up to the right
TIP.LINES = [[13, 15, 119, 11], [15, 25, 119, 20], [16, 35, 120, 29]];
function tipWrap(text, font, maxW) {   // the text as pages of three lines that fit the ruled lines
  const sp = document.createElement('span'); sp.className = 'tipl'; sp.style.cssText = `position:fixed;left:-9999px;top:0;transform:none;font-size:${font}px`; document.body.appendChild(sp);   // measured with the real font as the page has it (on a phone the pixel font; here, whatever stands in)
  const wid = t => { sp.textContent = t; return sp.getBoundingClientRect().width; };
  const words = text.split(/\s+/), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (cur && wid(t) > maxW) { lines.push(cur); cur = w; } else cur = t; }
  sp.remove();
  if (cur) lines.push(cur); const pages = []; for (let i = 0; i < lines.length; i += 3) pages.push(lines.slice(i, i + 3)); return pages;
}
function tipRender() {
  const k = TIP.k, page = TIP.pages[TIP.page] || [], more = TIP.page < TIP.pages.length - 1;
  const ls = TIP.LINES.map((L, i) => { const ang = Math.atan2(L[3] - L[1], L[2] - L[0]) * 180 / Math.PI, t = page[i] || '';
    return `<div class="tipl" style="left:${(L[0] + 2) * k}px;top:${Math.round(L[1] * k - TIP.fs * 0.95)}px;transform:rotate(${ang.toFixed(2)}deg);font-size:${TIP.fs}px">${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</div>`; }).join('');
  return `<div id="tipnote" data-act="tip:next" style="width:${128 * k}px;height:${44 * k}px">${ls}</div><div class="tipfoot">${more ? 'Tap for more' : 'Tap to close'}</div>`;
}
UI.openTip = function (o) {
  const text = tipText(o); if (!text) return;
  const vw = innerWidth, vh = innerHeight, k = Math.max(1.5, Math.min(6, Math.floor(Math.min(vw * 0.94 / 128, vh * 0.42 / 44) * 2) / 2)); TIP.k = k;
  let fs = Math.round(7.6 * k), pages; const maxW = 101 * k;
  for (;;) { pages = tipWrap(text, fs, maxW); if (pages.length <= 1 || fs <= 6.6 * k) break; fs--; }   // (a long tip: a little smaller before it needs a second page)
  if (pages.length === 1 && pages[0].length > 1) { const n = pages[0].length; let w = maxW; while (w > 30 * k) { const p2 = tipWrap(text, fs, w - 4 * k); if (p2.length > 1 || p2[0].length > n) break; w -= 4 * k; pages = p2; } }   // (lines of even length: no lonely last word)
  TIP.fs = fs; TIP.pages = pages; TIP.page = 0; TIP.obj = o;
  if (typeof joyReset === 'function') joyReset(); UI.cur = 'tip'; UI.isOpen = true; const m = $('#modal'); m.innerHTML = `<div class="tipwrap">${tipRender()}</div>`; m.classList.remove('hidden');
  if (!S.tipsRead) S.tipsRead = {}; S.tipsRead[o.tid] = 1; sfx('pop'); if (typeof TASKS !== 'undefined') TASKS.achCheck();
};
UI.tipClick = function (p) {
  if (p !== 'next') return false; if (TIP.page < TIP.pages.length - 1) { TIP.page++; const w = document.querySelector('#modal .tipwrap'); if (w) w.innerHTML = tipRender(); sfx('ui'); } else UI.close(); return true;
};
(() => { const im = new Image(); im.src = 'assets/ui/tip_note.png'; TIP.img = im; })();   // (fetched early, so the note opens at once)
