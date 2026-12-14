// Chat: type to everyone on the island (the Chat button). The island server filters every message (js/filter.js has the same lists):
// a slur stops the message, swearing is starred out. Your own message comes back from the server, so you see it as others do.
// A message that says your name is highlighted for you (and the chat button gets a "!" until you open it).
const CHAT = { unread: false, max: 50 };
const chatEsc = t => esc(t);
function chatMentions(text) {   // does this message say my name? ("Digby#4821" also answers to "Digby")
  const full = S.name || '', base = full.replace(/#\d+$/, ''), re = n => new RegExp('(^|[^A-Za-z0-9_])@?' + n.replace(/[.*+?^${}()|[\]\\#]/g, '\\$&') + '(?![A-Za-z0-9_])', 'i');
  return (base.length >= 3 && re(base).test(text)) || (full.length >= 3 && re(full).test(text));
}
function chatHi(text) {   // the message with my name picked out
  const base = (S.name || '').replace(/#\d+$/, ''); let h = chatEsc(text); if (base.length < 3) return h;
  return h.replace(new RegExp('(^|[^A-Za-z0-9_])(@?' + esc(base).replace(/[.*+?^${}()|[\]\\#]/g, '\\$&') + '(?:#\\d+)?)(?![A-Za-z0-9_])', 'gi'), '$1<mark>$2</mark>');
}
function chatLine(m) { return `<span class="cmsg${m.ment ? ' ment' : ''}${m.sys ? ' sys' : ''}"><b>${chatEsc(m.who)}</b> ${m.sys ? chatEsc(m.text) : chatHi(m.text)}</span>`; }
CHAT.got = function (m) {   // a message from the server
  const mine = m.id === NET.id, ment = !mine && chatMentions(m.text), e = { who: m.name, text: m.text, ment, mine };
  CHAT_LOG.push(e); while (CHAT_LOG.length > CHAT.max) CHAT_LOG.shift();
  const log = document.getElementById('chatlog');
  if (log) { log.insertAdjacentHTML('beforeend', chatLine(e)); if (log.classList.contains('cblog')) while (log.children.length > 5) log.firstChild.remove(); log.scrollTop = log.scrollHeight; }
  else { HUD.chat(m.name, chatHi(m.text), ment); if (ment) { CHAT.unread = true; CHAT.badge(); } }
  if (ment) { sfx('pop'); vib && vib(20); }
  const who = mine ? ME : NET.peers.get(m.id); if (who) { who.say = m.text.length > 34 ? m.text.slice(0, 32) + '…' : m.text; who.sayUntil = performance.now() + 4500; }   // (what they said, over their head for a few seconds)
};
CHAT.no = function (m) { const t = m.why === 'slow' ? 'Slow down a little' : 'That message has words that aren\'t allowed'; UI.toast(t, 'info'); sfx('no'); const i = document.getElementById('chatin'); if (i && m.why === 'words') i.select(); };
CHAT.badge = function () { const b = document.querySelector('#menu [data-act="hpanel:chat"]'); if (b) b.classList.toggle('badge', !!CHAT.unread); };
CHAT.send = function () {
  const i = document.getElementById('chatin'); if (!i) return; const t = i.value.replace(/\s+/g, ' ').trim(); if (!t) return;
  if (!NET.on) { UI.toast('Chat needs a connection to the island', 'info'); sfx('no'); return; }
  const w = wordCheck(t); if (w.hate) { CHAT.no({ why: 'words' }); return; }   // (told at once; the server checks again either way)
  NET.send({ t: 'chat', text: t.slice(0, 100) }); i.value = ''; if (!document.getElementById('chatbar')) { i.blur(); UI.close(); }   // (the bar stays open with the keyboard up, for the next line; the old window closed: and what you said shows over your head)
};
HUD.p_chat = function () {
  CHAT.unread = false; CHAT.badge();
  HUD.sheet('hchat', { title: 'Chat', ph: CHAT.PH, body: (W, py, ph) =>
    `<div class="cmsgs chatlog" id="chatlog" style="${cp(12, py + 4, W - 24, ph - 23)}">${CHAT_LOG.length ? CHAT_LOG.map(chatLine).join('') : `<span class="cmsg sys">${NET.on ? 'Say hello to the island!' : 'Chat needs a connection to the island.'}</span>`}</div>`
    + `<input id="chatin" class="chin" maxlength="100" placeholder="Say something…" autocomplete="off" spellcheck="true" enterkeyhint="send" style="${cp(11, py + ph - 15, W - 46, 11)}">`
    + `<button class="spill wide" data-act="chatsend" style="${cp(W - 33, py + ph - 15, 22, 11)}">Send</button>` });
  const log = document.getElementById('chatlog'); if (log) log.scrollTop = log.scrollHeight;
  const i = document.getElementById('chatin'); if (!i) return;
  { const sb = document.querySelector('#modal [data-act="chatsend"]'); if (sb) {   // (13 Dec) the Send button (its handler had gone missing). Pressing it doesn't take the focus off the box, so the phone keyboard stays put under your finger
    const go = e => { e.preventDefault(); e.stopPropagation(); CHAT.send(); };
    sb.addEventListener('mousedown', e => e.preventDefault()); sb.addEventListener('touchstart', go, { passive: false }); sb.addEventListener('click', go); } }
  i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); CHAT.send(); } });   // (typing doesn't walk you about)
  // (14 Dec: the phone keyboard is handled for every text box by js/kb.js: the window slides up, nothing is resized)
};
// ---- the phone keyboard: while you type, the chat window sits flush on top of the keyboard and gets shorter to fit, and nothing else moves ----
CHAT.PH = 108;   // the window's normal panel height (art pixels; HUD.p_chat)
CHAT.setH = function (ph) {   // resize the open chat window in place (no redraw: that would drop the keyboard)
  const py = 20, H = py + ph + 7, q = s => document.querySelector('#modal ' + s), sh = q('.sheet'), pan = q('.cpanel'), log = q('#chatlog'), inp = q('#chatin'), snd = q('[data-act="chatsend"]');
  if (!sh || !log || !inp) return;
  const top = y => `calc(var(--cu)*${y})`;
  sh.style.height = top(H); if (pan) pan.style.height = top(ph); log.style.height = top(Math.max(6, ph - 23)); inp.style.top = top(py + ph - 15); if (snd) snd.style.top = top(py + ph - 15);
  log.scrollTop = log.scrollHeight;
};
CHAT.fitTo = function (px) { CHAT.setH(clamp(Math.floor(px / HUD.wpx) - 27 - 2, 36, CHAT.PH)); };   // (px: the screen height the window may use)
CHAT.kbPrep = function () {   // a finger is coming down on the box, before the keyboard: move the window up and make it short, so the phone sees the box in plain view and doesn't slide the whole page up
  const m = document.getElementById('modal'); if (!m || CHAT.kbLive) return;
  CHAT.fitTo(innerHeight * 0.42); m.style.alignItems = 'flex-start'; m.style.paddingTop = 'calc(var(--sat) + 8px)';
};
CHAT.kbFit = function () {
  const m = document.getElementById('modal'), vv = window.visualViewport; if (!m || !vv) return;
  const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop);
  if (kb > 60) { window.scrollTo(0, 0); m.style.top = vv.offsetTop + 'px'; m.style.bottom = kb + 'px'; m.style.alignItems = 'flex-end'; m.style.paddingTop = ''; CHAT.fitTo(vv.height - 6); }   // (flush on the keyboard)
};
CHAT.kbReset = function () { const m = document.getElementById('modal'); if (m) m.style.top = m.style.bottom = m.style.alignItems = m.style.paddingTop = ''; if (document.getElementById('chatin')) CHAT.setH(CHAT.PH); };
CHAT.kbOn = function () { };   // (old: js/kb.js now)
CHAT.kbOnOld = function (on) {
  const vv = window.visualViewport; if (!vv) return;
  if (on && !CHAT.kbLive) { CHAT.kbLive = true; vv.addEventListener('resize', CHAT.kbFit); vv.addEventListener('scroll', CHAT.kbFit); [60, 200, 400, 700].forEach(t => setTimeout(CHAT.kbFit, t)); }   // (the keyboard slides up over a few hundred ms)
  if (!on && CHAT.kbLive && document.activeElement && document.activeElement.id === 'chatin') return;
  if (!on) { CHAT.kbLive = false; vv.removeEventListener('resize', CHAT.kbFit); vv.removeEventListener('scroll', CHAT.kbFit); CHAT.kbReset(); window.scrollTo(0, 0); setTimeout(() => HUD.fit(), 300); }   // (the HUD kept its size while you typed: now it can fit the screen again)
};

// ---- names: checked with the island before you take one; the island renames you if yours is someone else's (12 Dec: lost from this file in an earlier chat change, so the name screen hung on "Checking the name…") ----
CHAT.nameAsk = null;
CHAT.checkName = function (n) {   // resolves to null (free) or why not ('taken', 'bad'); offline, or no answer in 4 s: free (the island checks again when you join)
  if (typeof NET === 'undefined' || !NET.on) return Promise.resolve(null);
  return new Promise(res => { CHAT.nameAsk = { n: n.toLowerCase(), res }; NET.send({ t: 'namechk', name: n }); setTimeout(() => { if (CHAT.nameAsk && CHAT.nameAsk.res === res) { CHAT.nameAsk = null; res(null); } }, 4000); });
};
CHAT.nameAnswer = function (m) { const q = CHAT.nameAsk; if (q && q.n === String(m.name || '').toLowerCase()) { CHAT.nameAsk = null; q.res(m.ok ? null : m.why || 'taken'); } };
CHAT.renamed = function (m) {   // the island gave you another name (yours is taken, or not allowed)
  S.name = m.name; saveState(); NET.look = JSON.stringify([S.name, netLook()]);
  UI.toast(m.why === 'taken' ? `"${m.was}" is already someone's name. You're ${m.name} for now: pick another in Settings > Character.` : `That name isn't allowed. You're ${m.name} for now: pick another in Settings > Character.`, 'info');
  UI.refresh();
};

// ---- (14 Dec) the chat bar: a box to type in and a Send button, at the top of the screen, with the last few lines under it.
// Nothing covers the ground, so you see the people around you (and what they say over their heads) while you talk. The chat button opens and closes it.
CHAT.barTop = function () { let top = 8; for (const k of ['stats', 'time']) { const e = HUD.el && HUD.el[k]; if (e && e.offsetParent) { const r = e.getBoundingClientRect(); if (r.height) top = Math.max(top, r.bottom + 6); } } return top; };
CHAT.barToggle = function () { const b = document.getElementById('chatbar'); if (b && !b.classList.contains('going')) CHAT.barClose(); else if (!b) CHAT.barOpen(); };
CHAT.barOpen = function () {
  CHAT.unread = false; CHAT.badge(); sfx('pop');
  const b = document.createElement('div'); b.id = 'chatbar';
  { const L = document.getElementById('hstats'), R = document.getElementById('hmini'), lr = L && L.getBoundingClientRect(), rr = R && R.getBoundingClientRect();   // (14 Dec) exactly where the top boxes sit: their top line and their outer edges (the HUD already keeps those clear of the notch, island and rounded corners)
    if (lr && rr && lr.width && rr.width && rr.right > lr.left + 200) { b.style.top = Math.round(Math.min(lr.top, rr.top)) + 'px'; b.style.left = Math.round(lr.left) + 'px'; b.style.width = Math.round(rr.right - lr.left) + 'px'; b.classList.add('fit'); }
    else b.style.top = (HUD.ins()[0] + 12) + 'px'; }   // (14 Dec: it takes the top boxes' place: they slide up out of the way, it slides down; what's said shows bottom left as always)
  b.innerHTML = `<div class="cbrow"><input id="chatin" maxlength="100" placeholder="${NET.on ? 'Say something…' : 'Chat needs a connection'}" autocomplete="off" spellcheck="true" enterkeyhint="send"><button class="cbsend" type="button">Send</button><button class="cbx" type="button" aria-label="Close"></button></div>`
    ;
  document.body.appendChild(b); document.body.classList.add('chatting'); requestAnimationFrame(() => requestAnimationFrame(() => b.classList.add('in'))); const i = b.querySelector('#chatin');
  const tap = (el, f) => { el.addEventListener('mousedown', e => e.preventDefault()); el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); f(); }, { passive: false }); el.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); f(); }); };   // (pressing them leaves the keyboard where it is)
  tap(b.querySelector('.cbsend'), CHAT.send); tap(b.querySelector('.cbx'), CHAT.barClose);
  i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); CHAT.send(); } else if (e.key === 'Escape') { e.preventDefault(); CHAT.barClose(); } });   // (typing doesn't walk you about)
  i.addEventListener('keyup', e => e.stopPropagation());
  b.addEventListener('touchstart', e => e.stopPropagation(), { passive: true }); b.addEventListener('mousedown', e => e.stopPropagation());   // (a tap on the bar isn't a tap on the ground)
  i.focus();
};
CHAT.barClose = function () { const b = document.getElementById('chatbar'); if (!b || b.classList.contains('going')) return; const i = b.querySelector('#chatin'); if (i) i.blur(); b.classList.add('going'); b.classList.remove('in'); document.body.classList.remove('chatting'); setTimeout(() => b.remove(), 320); };
