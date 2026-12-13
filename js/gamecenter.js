'use strict';
// (13 Dec) Game Center (the iPhone app only): the game's achievements, reported to Apple as you earn them (and how far along you are on the rest).
// Their Game Center IDs are 'kkd.' + the achievement's id (tools/gamecenter/achievements.json; put into App Store Connect by tools/gamecenter/upload.py).
// Native side: the GameCenter plugin in app/ios/App/App/CapacitorView.swift. On the web none of this runs.
const GC = { on: false, rep: null, busy: false };
GC.call = function (m, o) { const C = window.Capacitor; if (!C) return Promise.reject(); if (C.nativePromise) return C.nativePromise('GameCenter', m, o || {}); const P = C.Plugins && C.Plugins.GameCenter; return P ? P[m](o || {}) : Promise.reject(); };
GC.store = () => { if (!GC.rep) { try { GC.rep = JSON.parse(localStorage.getItem('kkd.gc') || '{}'); } catch (e) { GC.rep = {}; } } return GC.rep; };   // what this device has told Game Center (a percent per achievement)
GC.sync = function () {   // report what's new: earned ones at 100% (Apple shows its banner), progress on the rest in whole tens
  if (!GC.on || GC.busy || typeof ACH === 'undefined' || (S.tut | 0) < 99) return; const rep = GC.store(), list = [];
  for (const a of ACH) { const done = !!(S.ach && S.ach[a.id]); let v = 0; try { v = a.val() | 0; } catch (e) { }
    const pct = done ? 100 : Math.min(90, Math.floor(clamp(v / (a.goal || 1), 0, 1) * 10) * 10); if (pct > (rep[a.id] | 0)) list.push({ id: 'kkd.' + a.id, pct, banner: pct >= 100, k: a.id }); }
  if (!list.length) return; GC.busy = true;
  GC.call('report', { list: list.map(({ id, pct, banner }) => ({ id, pct, banner })) }).then(r => { if (r && r.ok) { for (const q of list) rep[q.k] = q.pct; try { localStorage.setItem('kkd.gc', JSON.stringify(rep)); } catch (e) { } } }).catch(() => { }).finally(() => { GC.busy = false; });
};
GC.show = () => GC.call('show').catch(() => { });
(function () {
  if (typeof APP === 'undefined' || !APP.on) return;
  setTimeout(() => GC.call('signIn').then(r => { if (r && r.ok) { GC.on = true; GC.sync(); setInterval(GC.sync, 30000); } }).catch(() => { }), 4000);   // (quietly, once the game is up; earned achievements catch up on the first sync)
})();
