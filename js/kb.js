'use strict';
// (14 Dec) The phone keyboard, for every text box (your name, chat, the forms): while you type nothing is resized or redrawn;
// the open window just slides up, as one piece, until the box you're typing in sits above the keyboard, and slides back down after.
const KB = { live: false, shift: 0, el: null };
KB.isBox = el => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|color|file)$/i.test(el.type || 'text')));
KB.fit = function () {
  if (!KB.live || !KB.el) return; const vv = window.visualViewport, m = document.getElementById('modal'); if (!vv || !m) return;
  if (window.scrollY || document.documentElement.scrollTop) window.scrollTo(0, 0);   // (the phone scrolls the page to show the box: we slide the window instead)
  const r = KB.el.getBoundingClientRect(), base = r.bottom + KB.shift, shift = Math.max(0, Math.round(base + 14 - (vv.height + vv.offsetTop)));
  if (shift !== KB.shift) { KB.shift = shift; m.style.transform = shift ? `translateY(${-shift}px)` : ''; }
};
KB.on = function (el) {
  KB.el = el; if (KB.live) { KB.fit(); return; } KB.live = true; const m = document.getElementById('modal'); if (m) m.style.transition = 'transform .22s ease-out';
  const vv = window.visualViewport; if (vv) { vv.addEventListener('resize', KB.fit); vv.addEventListener('scroll', KB.fit); } [50, 150, 300, 500, 800].forEach(t => setTimeout(KB.fit, t));   // (the keyboard slides up over a few hundred ms)
};
KB.off = function () {
  if (!KB.live) return; KB.live = false; KB.el = null; KB.shift = 0; const vv = window.visualViewport; if (vv) { vv.removeEventListener('resize', KB.fit); vv.removeEventListener('scroll', KB.fit); }
  const m = document.getElementById('modal'); if (m) m.style.transform = ''; window.scrollTo(0, 0); setTimeout(() => { if (!KB.live) { m && (m.style.transition = ''); HUD.fit(); } }, 350);
};
document.addEventListener('focusin', e => { if (KB.isBox(e.target)) KB.on(e.target); });
document.addEventListener('focusout', () => setTimeout(() => { if (!KB.isBox(document.activeElement)) KB.off(); }, 60));
