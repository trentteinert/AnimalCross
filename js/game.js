'use strict';
const cv = $('#game'); let g = cv.getContext('2d'); const G0 = g;   // g is swapped for the entity layer while the world's things are drawn (see light.js)
let VW = 390, VH = 800, Z = 2, DPR = 1;
const cam = { x: 0, y: 0 };
const DV = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
const qs = new URLSearchParams(DEV ? location.search : '');   // (the test options only work for you: see DEV in data.js)
let AREA = 'island', fading = false;
let ME = null, NPCS = [], A = null, held = false, target = null, autoWalk = null, tOff = 0, timeNow = 0;
const PT = [], FL = [], RP = [];
{ const hq = new URLSearchParams(location.search).get('hour'); if (hq !== null && isFinite(parseFloat(hq))) { const d = new Date(); tOff = parseFloat(hq) - (d.getHours() + d.getMinutes() / 60); } }   // (14 Dec) ?hour=N works for everyone, not just DEV: it only changes the light, for filming

// ---- time, weather --------------------------------------------------------
function hourNow() { const d = new Date(); return (((d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 + tOff) % 24) + 24) % 24; }
const isNight = () => { const h = hourNow(); return h >= 19.5 || h < 5.5; };
function isRain() { if (qs.has('rain')) return qs.get('rain') === '1'; return hash2(Math.floor(Date.now() / 1200000), 77) < 0.2; }
const TINT = [[0, [44, 58, 138]], [5, [54, 68, 148]], [6.5, [250, 190, 150]], [8.5, [255, 228, 190]], [13, [255, 226, 186]], [16.5, [255, 216, 168]], [18, [255, 200, 142]], [19.5, [198, 128, 146]], [21, [80, 88, 166]], [24, [44, 58, 138]]];   // warm most of the day (the late-afternoon look), a bluer night
function tintAt(h) {
  for (let i = 1; i < TINT.length; i++) if (h <= TINT[i][0]) { const a = TINT[i - 1], b = TINT[i], k = (h - a[0]) / (b[0] - a[0]); return a[1].map((v, j) => Math.round(v + (b[1][j] - v) * k)); }
  return TINT[0][1];
}

// ---- audio ----------------------------------------------------------------
let AC = null;
function audioInit() {
  if (!S.sound) return; if (AC && AC.state === 'closed') AC = null;
  if (!AC) {   // (in the iPhone app the silent-switch setting is the app's own audio session: app/ios AppDelegate.swift. Not navigator.audioSession 'playback': that shows a "now playing" sound badge on the phone)
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } AC.onstatechange = () => { if (AC && AC.state !== 'running' && AC.state !== 'closed' && !document.hidden) AC.resume().catch(() => { }); }; }   // (iOS pauses the sound for calls, Siri, other apps: start it again)
  if (AC.state !== 'running') AC.resume().catch(() => { });
  if (!audioInit.kicked && AC.state === 'running') { audioInit.kicked = true; try { const s = AC.createBufferSource(); s.buffer = AC.createBuffer(1, 1, 22050); s.connect(AC.destination); s.start(0); } catch (e) { } }   // (Safari only fully opens the sound once something has played inside the tap)
}
audioInit();   // try straight away: where the browser allows sound without a tap (a site you play often, the installed app) it starts at once; otherwise it waits, and the first tap, click or key opens it
function audioWake() {   // back in the game: start the sound again; if iOS left it stuck (a known Safari/app bug after the background), make a fresh one
  if (document.hidden) return; audioInit(); const ac = AC; if (!ac) return;
  setTimeout(() => { if (AC === ac && ac.state !== 'running' && !document.hidden) { try { ac.close(); } catch (e) { } AC = null; audioInit.kicked = false; audioInit(); } }, 500);
}
document.addEventListener('visibilitychange', audioWake); addEventListener('pageshow', audioWake); addEventListener('focus', audioWake);
function tone(f, d, type, v, t0, f2) {
  const o = AC.createOscillator(), gn = AC.createGain(), t = AC.currentTime + (t0 || 0); o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); gn.gain.setValueAtTime(v || 0.04, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(gn); gn.connect(AC.destination); o.start(t); o.stop(t + d + 0.02);
}
['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mouseup', 'keydown', 'keyup', 'click'].forEach(ev => addEventListener(ev, () => { audioInit.kicked = AC && AC.state === 'running' && audioInit.kicked; audioInit(); }, true));   // browsers only allow sound after a real tap, click or key press (a touch that only starts, or a stick drag, doesn't count until the finger lifts), so every kind of press and release tries to switch it on or wake it
const SFX = {
  ui: [[660, .05]], cast: [[500, .12, 'triangle', .05, 0, 200]], splash: [[300, .15, 'sawtooth', .02, 0, 120]], bite: [[880, .08], [1100, .1, 'square', .05, .09]],
  hook: [[500, .08], [700, .08, 'square', .04, .07]], catch: [[523, .09], [659, .09, 'square', .04, .09], [784, .14, 'square', .04, .18]],
  rare: [[523, .1], [659, .1, 'square', .04, .1], [784, .1, 'square', .04, .2], [1047, .25, 'square', .05, .3]], coin: [[988, .07], [1319, .18, 'square', .04, .07]],
  pop: [[420, .09, 'triangle', .05, 0, 760]], no: [[200, .15, 'square', .04, 0, 140]], level: [[392, .1], [523, .1, 'square', .04, .1], [659, .1, 'square', .04, .2], [784, .28, 'square', .05, .3]],
  dig: [[160, .07, 'square', .04, 0, 90]], shake: [[240, .06, 'triangle', .04, 0, 200]]
};
// A small footstep synth in the spirit of fishtheweb's: soft pink noise through a band-pass that sweeps downward, a gentle attack, short bursts and a touch of room reverb.
let MIX = null, REV = null, PINK = null;
function mixInit() {
  if (MIX && MIX.context === AC) return; MIX = AC.createGain(); MIX.gain.value = 0.35; MIX.connect(AC.destination);
  const len = Math.floor(AC.sampleRate * 0.7), ir = AC.createBuffer(2, len, AC.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  REV = AC.createConvolver(); REV.buffer = ir; const rg = AC.createGain(); rg.gain.value = 0.6; REV.connect(rg); rg.connect(MIX);
  const n = AC.sampleRate * 2, pb = AC.createBuffer(1, n, AC.sampleRate), d = pb.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;   // pink noise (Paul Kellet's filter)
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
  PINK = pb;
}
function out(g, wet) { g.connect(MIX); if (wet) { const w = AC.createGain(); w.gain.value = wet; g.connect(w); w.connect(REV); } }
function nz(t0, o) {   // a burst of noise: colour, band-pass (or low-pass) sweeping f to fTo, attack a, length dur, gain, reverb send wet
  mixInit(); const t = AC.currentTime + (t0 || 0), dur = o.dur, src = AC.createBufferSource(), fl = AC.createBiquadFilter(), gn = AC.createGain();
  if (o.color === 'pink') { src.buffer = PINK; } else { const n = Math.ceil(AC.sampleRate * (dur + 0.05)), b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; src.buffer = b; }
  fl.type = o.filter; fl.frequency.setValueAtTime(o.f, t); if (o.fTo) fl.frequency.exponentialRampToValueAtTime(o.fTo, t + dur); fl.Q.value = o.q || 0.7;
  gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(o.gain, t + (o.a || 0.01)); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur); src.connect(fl); fl.connect(gn); out(gn, o.wet);
  src.start(t, o.color === 'pink' ? Math.random() * 1.5 : 0, dur + 0.05);
}
function tn(t0, o) {   // a soft tone with a pitch glide and optional upper partials
  mixInit(); const t = AC.currentTime + (t0 || 0);
  for (const pt of [{ ratio: 1, gain: 1, d: o.d }].concat(o.partials || [])) {
    const os = AC.createOscillator(), gn = AC.createGain(), lp = AC.createBiquadFilter(); os.type = o.type || 'sine'; os.frequency.setValueAtTime(o.freq * pt.ratio, t); if (o.to) os.frequency.exponentialRampToValueAtTime(o.to * pt.ratio, t + (o.glide || pt.d));
    lp.type = 'lowpass'; lp.frequency.value = o.lp || 4000; gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(o.gain * pt.gain, t + (o.a || 0.005)); gn.gain.exponentialRampToValueAtTime(0.0001, t + pt.d); os.connect(lp); lp.connect(gn); out(gn, o.wet); os.start(t); os.stop(t + pt.d + 0.02);
  }
}
const rj = a => 1 + (Math.random() * 2 - 1) * a;   // random wobble so no two steps are the same
const STEPS = {
  grass: () => { const j = rj(0.08); nz(0, { color: 'pink', filter: 'bandpass', f: 2400 * j, fTo: 1300 * j, q: 0.8, a: 0.015, dur: 0.07 + Math.random() * 0.015, gain: 0.34 * rj(0.15), wet: 0.03 }); },
  sand: () => { const j = rj(0.08), v = rj(0.15); nz(0, { color: 'white', filter: 'bandpass', f: 4200 * j, q: 1.2, a: 0.003, dur: 0.03, gain: 0.13 * v, wet: 0.02 }); nz(0.02, { color: 'white', filter: 'bandpass', f: 2800 * j, fTo: 1900 * j, q: 0.8, a: 0.01, dur: 0.05 + Math.random() * 0.015, gain: 0.1 * v, wet: 0.02 }); },
  dirt: () => { const j = rj(0.08), v = rj(0.15); nz(0, { color: 'pink', filter: 'lowpass', f: 650 * j, fTo: 320 * j, a: 0.004, dur: 0.055 + Math.random() * 0.015, gain: 0.3 * v, wet: 0.03 }); nz(0, { color: 'white', filter: 'bandpass', f: 2000 * j, q: 1.2, a: 0.002, dur: 0.02, gain: 0.04 * v, wet: 0.02 }); },
  wood: () => { const j = rj(0.05), v = rj(0.15); tn(0, { freq: 215 * j, to: 190 * j, glide: 0.06, a: 0.002, d: 0.085, lp: 1600, gain: 0.08 * v, partials: [{ ratio: 2.4, gain: 0.45, d: 0.04 }, { ratio: 4.1, gain: 0.2, d: 0.02 }], wet: 0.08 }); nz(0, { color: 'white', filter: 'bandpass', f: 1300 * j, q: 1.4, a: 0.001, dur: 0.025, gain: 0.1 * v, wet: 0.04 }); }
};
STEPS.stone = STEPS.dirt;
STEPS.water = () => { const j = rj(0.1), v = rj(0.15); nz(0, { color: 'pink', filter: 'bandpass', f: 1100 * j, fTo: 520 * j, q: 0.9, a: 0.01, dur: 0.14 + Math.random() * 0.04, gain: 0.26 * v, wet: 0.08 }); tn(0.03, { freq: 330 * j, to: 190 * j, glide: 0.06, a: 0.004, d: 0.07, lp: 900, gain: 0.05 * v, wet: 0.08 }); };   // a wet slosh
function footstep() {
  if (!S.sound || !AC) return; const x = ME.x, y = ME.y - 2; let k = 'grass';
  if (DECK[Math.floor(y / TS) * MW + Math.floor(x / TS)]) k = 'wood'; else if (siteAt(x, y) || pitZ(x, y) > 0.05) k = 'dirt'; else { const t = typeAt(x, y); k = (t === 1 || t === 6) ? 'water' : t === 2 ? 'sand' : t === 4 ? 'dirt' : t === 5 ? 'stone' : 'grass'; }
  try { STEPS[k](); } catch (e) { }
}
function brushSfx(l) { if (!S.sound || !AC) return; try { nz(0, { color: 'pink', filter: 'bandpass', f: 1900, fTo: 1100, q: 0.7, a: 0.025, dur: 0.16, gain: 0.22 * l, wet: 0.05 }); } catch (e) { } }   // a soft brushing swish while you press
const NSFX = { splash: () => { for (let i = 0; i < 3; i++) nz(i * 0.035, { color: 'white', filter: 'bandpass', f: 2600 * rj(0.1), fTo: 900, q: 0.8, a: 0.004, dur: 0.12, gain: 0.2 * rj(0.2), wet: 0.1 }); tn(0, { freq: 220, to: 110, glide: 0.1, a: 0.004, d: 0.14, lp: 700, gain: 0.08, wet: 0.08 }); }, rustle: () => {   // walking onto a bush: three soft pink-noise rustles that sweep down, with a gentle low whump
  for (let i = 0; i < 3; i++) { const j = rj(0.1); nz(i * 0.06, { color: 'pink', filter: 'bandpass', f: 2200 * j, fTo: 1000 * j, q: 0.7, a: 0.02, dur: 0.12 + Math.random() * 0.04, gain: 0.22 * rj(0.2), wet: 0.06 }); }
  tn(0, { freq: 130, to: 75, glide: 0.09, a: 0.006, d: 0.13, lp: 400, gain: 0.07, wet: 0.05 });
} };
function sfx(n) { if (!S.sound || !AC) return; if (NSFX[n]) { try { NSFX[n](); } catch (e) { } return; } const s = SFX[n]; if (!s) return; try { s.forEach(a => tone(a[0], a[1], a[2], a[3], a[4], a[5])); } catch (e) { } }
const vib = ms => { try { if (APP.on) { APP.buzz(ms); return; } if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms); } catch (e) { } };

// ---- canvas ---------------------------------------------------------------
function outlineOf(sp) {   // (12 Dec, Settings > High contrast character) a dark 1px outline round your character, so you stand out from busy ground
  if (sp._ol) return sp._ol; const w = sp.width + 2, h = sp.height + 2, c = mk(w, h), src = mk(w, h); src.g.drawImage(sp, 1, 1); const a = src.g.getImageData(0, 0, w, h).data, o = c.g.createImageData(w, h), d = o.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (a[(y * w + x) * 4 + 3] > 40) continue; let n = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && a[(Y * w + X) * 4 + 3] > 40) n = true; } if (n) { const i = (y * w + x) * 4; d[i] = 24; d[i + 1] = 16; d[i + 2] = 12; d[i + 3] = 255; } }
  c.g.putImageData(o, 0, 0); return sp._ol = c;
}
const CAM_ZOOMS = [1, 0.75];   // (12 Dec, Settings > Camera) how close the camera is: normal, or a bit further out (any further and the names get too small to read)
const RSZ = { w: -1, h: -1 };
function resize() {
  if (typeof KB !== 'undefined' && KB.live) return;   // (14 Dec: the phone keyboard is up: nothing is resized while you type; once it's down the size is checked again)
  RSZ.w = cv.clientWidth; RSZ.h = cv.clientHeight;
  DPR = Math.max(1, Math.min(2, Math.floor(window.devicePixelRatio || 1)));   // at most 2 drawn pixels per screen pixel: a 3x phone would draw 2.25 times as many for no gain (a world pixel is still a whole number of drawn pixels, so the art stays crisp)
  const r = cv.getBoundingClientRect(), w = r.width || innerWidth, h = r.height || innerHeight;   // the canvas fills the page by CSS; its size is read back from the page, so it matches exactly on phones with browser bars, notches and folding screens
  cv.width = Math.ceil(w * DPR); cv.height = Math.ceil(h * DPR);   // rounded up, and the world is drawn over the whole buffer, so no strip at the edge is left unpainted
  const k = S.camZoom | 0, base = Math.max(2, Math.round(Math.min(w, h * 0.62) / 190)), px = base * DPR;   // screen pixels per art pixel, at the normal zoom
  Z = k ? Math.max(2, Math.min(px - k, Math.round(px * (CAM_ZOOMS[k] || 1)))) / DPR : base; VW = cv.width / (DPR * Z); VH = cv.height / (DPR * Z);   // (zoomed out: still whole screen pixels per art pixel, so the art stays crisp; each step further out than the last)
}

// ---- input ----------------------------------------------------------------
// the joystick ring stays where you touched down; the knob inside it slides on whole art pixels (each is 3 screen pixels)
const joy = { id: null, sx: 0, sy: 0, moved: false, t0: 0, vx: 0, vy: 0, mag: 0 };
const keys = {};
const inp = $('#inp'), joyEl = $('#joy'), knob = $('#knob');
inp.addEventListener('pointerdown', e => {
  if (joy.id !== null && e.isPrimary) joyDrop();   // a new first finger: the stick was never let go of (its finger's lift got lost), so it lets go now
  if (EDIT || joy.id !== null || UI.isOpen || !$('#loading').classList.contains('hidden')) return; audioInit();   // (not while loading)
  joy.id = e.pointerId; joy.sx = e.clientX; joy.sy = e.clientY; joy.kx = joy.ky = 0; joy.lx = joy.ly = null; joy.moved = false; joy.t0 = performance.now(); joy.vx = joy.vy = joy.mag = 0; joy.act = false;
  if (A && actEl.classList.contains('show') && !actEl.classList.contains('idle')) { joy.act = true; actDown(); }   // in the middle of an action (brushing): pressing anywhere is pressing the action button
  try { inp.setPointerCapture(e.pointerId); } catch (_) { }
});
inp.addEventListener('pointermove', function joyMove(e) {
  if (EDIT || e.pointerId !== joy.id) return; const R = 46;
  joy.kx = (joy.kx || 0) + e.clientX - (joy.lx ?? joy.sx); joy.ky = (joy.ky || 0) + e.clientY - (joy.ly ?? joy.sy); joy.lx = e.clientX; joy.ly = e.clientY;   // the stick follows your finger's movement but never past its rim: drag back after overshooting and it turns at once
  { const q = Math.hypot(joy.kx, joy.ky); if (q > R) { joy.kx *= R / q; joy.ky *= R / q; } }
  const dx = joy.kx, dy = joy.ky, d = Math.hypot(dx, dy);
  if (d > 12 && !joy.moved) { joy.moved = true; joyEl.style.left = joy.sx + 'px'; joyEl.style.top = joy.sy + 'px'; joyEl.classList.add('on'); }
  const far = Math.hypot(e.clientX - joy.sx, e.clientY - joy.sy), dm = Math.max(d, Math.min(far, R));   // how hard you push: the stick, or your finger's distance from where it came down if that is more (a thumb that drifts back a little after pushing past the rim used to slow you down)
  if (joy.moved) { joy.vx = dx / (d || 1); joy.vy = dy / (d || 1); joy.mag = dm < 8 ? 0 : Math.min(1, (dm - 6) / (R - 6)); const k = Math.min(d, R) / R * 6, qx = Math.round(joy.vx * k) * 3, qy = Math.round(joy.vy * k) * 3; knob.style.transform = `translate(${qx}px,${qy}px)`;  }
});
function tapBar(e) {   // tapping the finished bar on the belt picks it up (if you are close enough)   (the furnace is only scenery now)
  return false; if (typeof furnaceInfo !== 'function' || furnaceInfo().st !== 'ready') return false; const o = W.objs.find(q => q.k === 'furnace'); if (!o) return;
  const b = barSpot(o), wx = e.clientX / Z + Math.round(cam.x), wy = e.clientY / Z + Math.round(cam.y);
  if (Math.abs(wx - b.x) < 14 && Math.abs(wy - b.y) < 14) { if (Math.hypot(ME.x - b.x, ME.y - b.y) < 80) collectBar(); else { UI.toast('Walk closer to the furnace', 'info'); sfx('no'); } return true; }
}
function nearHud(x, y) {   // a tap just beside the side buttons, the action button or the boxes at the top is a missed button, not a dig
  const pad = 14 + 6 * (typeof HUD !== 'undefined' ? HUD.px : 2);
  for (const sel of ['#menu', '#act.show', '#hstats', '#htip.show', '#hmini', '#buffs']) { const el = document.querySelector(sel); if (!el) continue; const r = el.getBoundingClientRect(); if (r.width && x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad) return true; }
  return false;
}
function joyEnd(e) {
  if (EDIT || e.pointerId !== joy.id) return;
  if (joy.act) actUp();
  else if (!joy.moved && performance.now() - joy.t0 < 450 && !UI.isOpen && !nearHud(e.clientX, e.clientY) && !tapBar(e) && !(typeof tapCase === 'function' && tapCase(e)) && !(typeof tapPet === 'function' && tapPet(e)) && !(typeof tapPlayer === 'function' && tapPlayer(e)) && actEl.classList.contains('show') && !actEl.classList.contains('idle')) { actDown(); actUp(); }   // a tap anywhere does what the action button shows (dig, or use what you are next to)
  joy.id = null; joy.mag = 0; joyEl.classList.remove('on'); knob.style.transform = '';
}
inp.addEventListener('pointerup', joyEnd); inp.addEventListener('pointercancel', joyEnd);
function joyDrop() { if (joy.id == null) return; if (joy.act) actUp(); joy.id = null; joy.mag = 0; joy.moved = false; joyEl.classList.remove('on'); knob.style.transform = ''; }   // let go of the stick without a tap (a lifted finger that never reached it, e.g. under the fade going through a door)
['pointerup', 'pointercancel'].forEach(ev => addEventListener(ev, e => { if (e.pointerId === joy.id && e.target !== inp) joyDrop(); }, true));
['touchend', 'touchcancel'].forEach(ev => addEventListener(ev, e => { if (joy.id != null && !e.touches.length) setTimeout(() => { if (joy.id != null) joyDrop(); }, 0); }, true));   // (no finger left on the screen: the stick can't still be held)
addEventListener('blur', joyDrop); document.addEventListener('visibilitychange', () => { if (document.hidden) joyDrop(); });
function groundLost() {   /* (15 Dec) iOS can wipe a big canvas while the app sits in the background: the island came back as plain water. Five spots of the ground picture all see-through = it was wiped */
  const c = W && W.terrain; if (!c || !c.width || EDIT) return false;
  try { const g = c.g || c.getContext('2d'); let n = 0; for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.3], [0.75, 0.3], [0.3, 0.75], [0.7, 0.7]]) if (g.getImageData(Math.floor(c.width * fx), Math.floor(c.height * fy), 1, 1).data[3] === 0) n++; return n === 5; } catch (e) { return false; }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) return; setTimeout(() => { if (!document.hidden && groundLost()) { try { saveState(); } catch (e) { } location.reload(); } }, 400); });   /* (back in the app with the ground gone: reload, from where you were) */
document.addEventListener('contextmenu', e => e.preventDefault());
(function () {   // iPhone: no pinch-zoom, no text selection loupe (double-tap zoom is off through touch-action in style.css, which keeps quick taps on buttons working); text fields are left alone
  const isField = t => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
  document.addEventListener('dblclick', e => { if (!isField(e.target)) e.preventDefault(); }, { passive: false });
  document.addEventListener('selectstart', e => { if (!isField(e.target)) e.preventDefault(); });
  const hudBtn = t => t && t.closest && t.closest('#act, #menu, #emopop, #buffs');   // the action button and the HUD's buttons: the browser never sees their touches (no magnifier, no selection); the game handles them itself
  document.addEventListener('touchstart', e => { if (hudBtn(e.target)) e.preventDefault(); }, { passive: false, capture: true });
  document.addEventListener('touchend', e => { const h = hudBtn(e.target); if (!h) return; e.preventDefault(); if (h.id !== 'act' && typeof UI !== 'undefined') { audioInit(); UI.onClick({ target: e.target }); } }, { passive: false, capture: true });   // (the action button already works from its own presses; the others get their tap here, since the browser's click no longer comes)
  for (const el of [inp, joyEl]) { el.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); el.addEventListener('touchmove', e => e.preventDefault(), { passive: false }); }   // the play area: quick taps and holds there never start the iPhone's magnifier (the game reads them as pointer events, which still arrive)
})();
const actEl = $('#act');
function actDown() { if (held) return; held = true; audioInit(); if (UI.isOpen) return; if (A) A.pressed = true; else startAction(); }
function actUp() { held = false; }
actEl.addEventListener('pointerdown', e => { e.preventDefault(); actDown(); });
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => actEl.addEventListener(ev, actUp));
addEventListener('keydown', e => {
  if (EDIT || (e.target && e.target.tagName === 'INPUT')) return; keys[e.code] = true;
  if (['Space', 'KeyE', 'Enter'].includes(e.code)) { e.preventDefault(); if (!e.repeat) actDown(); }
});
addEventListener('keyup', e => { keys[e.code] = false; if (['Space', 'KeyE', 'Enter'].includes(e.code)) actUp(); });
function slopeK(vx, vy) {   // on stairs (the dig sites' steps, the museum's) you also move up or down the screen: slow down so you move just as fast on screen as on flat ground
  const l = Math.hypot(vx, vy); if (!l) return 1; const ux = vx / l * 2, uy = vy / l * 2, sy = (x, y) => y + pitZ(x, y) * PIT_U - elevAt(x, y);
  const dys = sy(ME.x + ux, ME.y + uy) - sy(ME.x, ME.y), L = Math.hypot(ux, dys); return L > 2 ? clamp(2 / L, 0.5, 1) : 1;
}
function joyReset() { joy.id = null; joy.mag = 0; joy.act = false; joyEl.classList.remove('on'); knob.style.transform = ''; for (const k in keys) keys[k] = false; }   // (a window opening mid-drag: the stick lets go)
function inputVec() {
  if (fading || UI.isOpen) return [0, 0];   // you stop where you are while the screen changes, or while a window is open
  if (joy.mag > 0) return [joy.vx * joy.mag, joy.vy * joy.mag];
  let x = 0, y = 0;
  if (keys.KeyA || keys.ArrowLeft) x -= 1; if (keys.KeyD || keys.ArrowRight) x += 1; if (keys.KeyW || keys.ArrowUp) y -= 1; if (keys.KeyS || keys.ArrowDown) y += 1;
  const l = Math.hypot(x, y); return l ? [x / l, y / l] : [0, 0];
}

// ---- helpers --------------------------------------------------------------
function dirOf(dx, dy) { return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'd' : 'u'); }
function stepToward(e, tx, ty, sp, dt) {
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy); if (d < 1) return false;
  const s = Math.min(d, sp * dt); e.dir = dirOf(dx, dy); e.face = faceOf(dx, dy); e.faceDir = e.dir; return moveEnt(e, dx / d * s, dy / d * s);
}
const SHK = { a: 0, t: 0, d: 0.12 };
const SHAKE_K = 0.5;   /* (15 Dec) every shake half as strong: now that the whole picture moves it was a lot */
function shake(a, d) { a *= SHAKE_K; if (a >= SHK.a * SHK.t / SHK.d || SHK.t <= 0) { SHK.a = a; SHK.d = d || 0.12; SHK.t = SHK.d; } }   // a short screen thump: whole pixels, fading out
function burst(x, y, col, n, sp, life, grav, sz, behind) {   // behind: drawn on the ground, under everything (the dust of your footsteps)
  y += burstLift(x, y);   // (down in a pit or up on a cliff, drawn where the ground there is drawn: it used to float above your head in a deep pit)
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = rnd(0.3, 1) * sp; PT.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - sp * 0.4, g: grav == null ? 60 : grav, life: rnd(0.5, 1) * life, max: life, col, sz: sz || 1, behind: !!behind }); }
}
function burstLift(x, y) {   // how far a spot is drawn from where it is: down a pit, up a cliff. A puff on or over you (your feet up to above your head) goes with you
  if (AREA === 'museum') return 0;
  if (Math.abs(x - ME.x) <= 8 && y <= ME.y + 4 && y >= ME.y - 48) return Math.round(pitZ(ME.x, ME.y) * PIT_U) - Math.round(ME.elev || 0);
  const lv = CLIFF_GH ? cliffLevelAt(x, y) : 0; return Math.round(pitZ(x, y) * PIT_U) - (lv > 0 ? CLIFF_HT[lv] : 0);
}
function floater(x, y, txt, col, d, sm) { FL.push({ x, y, txt, col: col || '#fff', t: 0, d: d || 1.3, sm }); }
function ripple(x, y, big) { RP.push({ x, y, t: 0, max: big ? 1.1 : 0.9, big }); }
function doEmote(e) {
  ME.bubble = e; ME.bt = 2.6; sfx('pop'); if (e === 'wave' && !A) ME.wave = { t: 0 };
  NET.send({ t: 'emo', e });   // (everyone else sees it too: js/net.js)
}

const walkSp = () => 58 * (1 - 0.6 * Math.pow((ME && ME.sub) || 0, 2.2)) * (1 + boost('speed') / 100);   // (boots and coffee: js/equip.js)   // wading is slower

// ---- player ---------------------------------------------------------------
function updateMe(dt) {
  const v = inputVec(), mag = Math.hypot(v[0], v[1]);
  ME.moving = false;
  if (ME.wave) { ME.wave.t += dt; if (ME.wave.t > 1.3 || mag > 0.3) ME.wave = null; }
  if (ME.hold) { const h = ME.hold; h.t += dt; if (h.t > h.dur || (h.t > 0.6 && mag > 0.3)) ME.hold = null; else if (h.t < 0.6) return; }
  if (UI.isOpen) return;
  if (A) { if (mag > 0.4) cancelAct(); else return; }   // digging: you stand still; pushing the stick stops it
  if (mag > 0.05) {
    autoWalk = null; const sp = walkSp() * Math.min(1, mag);
    const nd = dirOf(v[0], v[1]); if (nd !== ME.dir && Math.abs(Math.abs(v[0]) - Math.abs(v[1])) > 0.25 || !DV[ME.dir]) ME.dir = nd; else if (Math.abs(Math.abs(v[0]) - Math.abs(v[1])) <= 0.25) { /* keep */ } else ME.dir = nd;
    ME.face = faceOf(v[0], v[1]); ME.faceDir = ME.dir; const sk = slopeK(v[0], v[1]); ME.moving = moveEnt(ME, v[0] * sp * sk * dt, v[1] * sp * sk * dt); ME.t += dt * Math.max(0.25, Math.min(1, mag)); { const sn = Math.floor(ME.t * WALK_FPS / 2); if (ME.moving && sn !== ME.lastStep) { ME.lastStep = sn; footstep(); wetPrint(); } }   // the walk animation runs at the pace you move

  }
}

// ---- update ---------------------------------------------------------------
function tick(dt) {
  timeNow = performance.now() / 1000;
  // indoors there is no sun
  { const et = elevAt(ME.x, ME.y) + (ME.elevZ || 0); ME.elev = ME.elev == null ? et : ME.elev + (et - ME.elev) * Math.min(1, dt * 18); }   // you rise as you climb steps
  updateWet(dt); if (typeof bldgTick === 'function') bldgTick(dt); if (typeof petsTick === 'function') petsTick(dt, performance.now() / 1000); if (typeof critTick === 'function') critTick(dt); if (typeof sky === 'function') sky(dt); NET.tick(dt); if (typeof CROWD !== 'undefined') CROWD.tick(dt); zoneWatch(); indoorTick(dt, typeof bldgIn === 'function' && ME ? bldgIn(ME.x, ME.y) : null); SUN = FEATURES.light && W.theme !== 'museum' ? sunAmt(hourNow()) : 1; checkExits(); const night = isNight(); updateMe(dt);
  target = findTarget(); updateAct(dt); if (A) target = null; TUT.tick(); document.body.classList.toggle('busy', !!(A && A.k === 'dig'));   // (while digging the side buttons are off: no window opens by mistake)
  if (ME.bt > 0) { ME.bt -= dt; if (ME.bt <= 0) ME.bubble = null; }
  const st = actState();
  if (UI.isOpen) { }   // while a book or window is open, the action button and hint stay exactly as they were (they used to pop away and back)
  else if (st) { UI.setAct(st.icon, st.prog, st.alert); UI.setHint(st.hint); }
  else if (target) { const ti = targetInfo(target); UI.setAct(ti.icon, 0, false); UI.setHint(ti.hint); }
  else { UI.setAct(null, 0, false); UI.setHint(''); }
  if (SHK.t > 0) SHK.t -= dt;
  if (ME.moving && !A) { ME.dt = (ME.dt || 0) - dt; if (ME.dt <= 0) { ME.dt = 0.17; const ty = typeAt(ME.x, ME.y); if (ty >= 2 && ty <= 5) burst(ME.x + rnd(-2, 2), ME.y - 1, ty === 2 ? '#ead9ae' : ty === 4 ? '#b58a64' : '#c9cfa4', 1, 12, 0.32, -14, 1, true); } }   // little dust puffs at your feet while you run on land
  tickHoles(dt); tickTrees(dt);
  for (let i = PT.length - 1; i >= 0; i--) { const p = PT[i]; p.life -= dt; if (p.life <= 0) { PT.splice(i, 1); continue; } p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  for (let i = FL.length - 1; i >= 0; i--) { FL[i].t += dt; if (FL[i].t > (FL[i].d || 1.3)) FL.splice(i, 1); }
  for (let i = RP.length - 1; i >= 0; i--) { RP[i].t += dt; if (RP[i].t > RP[i].max) RP.splice(i, 1); }
  // the camera eases toward the player instead of being locked to them (snaps on teleports / first frame)
  const ctx_ = PW <= VW ? (PW - VW) / 2 : clamp(ME.x - VW / 2, 0, Math.max(0, PW - VW)), cty_ = PH <= VH ? (PH - VH) / 2 : clamp(ME.y + pitZ(ME.x, ME.y) * PIT_U - VH / 2 - 10, 0, Math.max(0, PH - VH));   // a room smaller than the screen sits in the middle of it
  if (Math.hypot(ctx_ - cam.x, cty_ - cam.y) > 120) { cam.x = ctx_; cam.y = cty_; }
  else { const k = 1 - Math.exp(-dt * 3.5); cam.x += (ctx_ - cam.x) * k; cam.y += (cty_ - cam.y) * k; if (Math.abs(ctx_ - cam.x) < 0.02) cam.x = ctx_; if (Math.abs(cty_ - cam.y) < 0.02) cam.y = cty_; }
}

// ---- render ---------------------------------------------------------------
function lineG(x0, y0, x1, y1, col) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1); g.fillStyle = col;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy, n = 0;
  for (; n++ < 200;) { g.fillRect(x0, y0, 1, 1); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
}
const WALK_FPS = 6;   // walk frames per second (the walk is 4 frames per direction)
const heroFrameOf = e => e.moving ? 1 + Math.floor(e.t * WALK_FPS) % 4 : 0;   // 0 = idle, 1-4 = walk cycle
const PRINTS = [];   // wet footprints left on dry ground after wading
function wetPrint() {   // each step you take with wet feet leaves a dark print that dries out in a second or two (longer the wetter you are)
  if (!ME || !(ME.wet > 0.25) || ME.sub > 0.05 || !(ME.wetH > 1)) return; const t = typeAt(ME.x, ME.y - 1); if (t < 2 || t > 5) return;
  ME.pside = -(ME.pside || 1); const v = DV[ME.dir] || [0, 1], px = -v[1] * ME.pside * 2, py = v[0] * ME.pside * 2;   // left and right feet alternate, to either side of your line
  PRINTS.push({ x: ME.x + px, y: ME.y - 1 + py, t: 0, life: 0.6 + 2.4 * ME.wet, a: 0.12 + 0.38 * ME.wet, dir: ME.dir });
  if (PRINTS.length > 40) PRINTS.shift();
}
function drawPrints(cx, cy, dt) {
  for (let i = PRINTS.length - 1; i >= 0; i--) {
    const p = PRINTS[i]; p.t += dt; if (p.t >= p.life) { PRINTS.splice(i, 1); continue; }
    const a = p.a * Math.pow(1 - p.t / p.life, 1.3), x = Math.round(p.x - cx), y = Math.round(p.y - cy), vert = p.dir === 'u' || p.dir === 'd'; g.fillStyle = `rgba(16,30,44,${a.toFixed(3)})`;
    if (vert) { g.fillRect(x - 1, y - 3, 2, 4); g.fillRect(x, y - 4, 1, 1); } else { g.fillRect(x - 2, y - 1, 4, 2); g.fillRect(x + 2, y - 1, 1, 1); }   // a small foot, long ways along the way you walk, with a toe
  }
}
const WET = { hold: 1.5, fade: 5, soak: 1.4, drip: 7 };   // drip: px a second the wet line on your clothes sinks to the water when you wade shallower   // seconds: you stay soaked this long after leaving, then take this long to dry; and about this long in knee-deep water to get fully soaked   // seconds your clothes stay fully dark after leaving the water, then the seconds they take to dry
function updateWet(dt) {   // wading: how deep you are (it slopes down gradually from the shore), and how wet your clothes are
  if (!ME) return; const wy = ME.wm && typeAt(ME.x, ME.y - 1) === 3 ? ME.y - 6 : ME.y - 1, wd = wetAt(ME.x, wy) && !DECK[Math.floor((ME.y - 1) / TS) * MW + Math.floor(ME.x / TS)] && !(ME.elevZ > 0.5), dpx = wd ? waterDepth(ME.x, wy) : 0, inW = wd && dpx > 0.4; if (ME.wasW == null) { ME.wasW = inW; ME.dry = 99; ME.sub = dpx / WADE_MAX; ME.wetH = 0; }
  ME.splT = Math.max(0, (ME.splT || 0) - dt); if (inW !== ME.wasW) { ME.wasW = inW; if (!ME.splT) { ME.splT = 0.9; burst(ME.x, ME.y - 2, '#d8f0f8', inW ? 9 : 5, 42, 0.6, 100, 1); RP.push({ x: ME.x, y: ME.y, t: 0, max: 0.8, big: true }); } }   // a splash going in, a smaller one coming out (not again and again if you skim the edge)
  const tgt = dpx / WADE_MAX; ME.sub = tgt < ME.sub ? Math.max(tgt, ME.sub - dt * 16) : Math.min(tgt, ME.sub + dt * 6);   // follows the ground's slope; coming up is quick, so your feet are above the ground as soon as you are out
  if (inW) { ME.dry = 0; ME.wetH = Math.max(dpx, (ME.wetH || 0) - dt * WET.drip); ME.soak = Math.min(1, (ME.soak || 0) + dt * (0.2 + 0.8 * dpx / WADE_MAX) / WET.soak); } else { ME.dry += dt; if (ME.dry > WET.hold) ME.soak = Math.max(0, (ME.soak || 0) - dt / WET.fade); }   // you get wet gradually: a brush with the edge barely dampens you, a proper wade soaks you in a second or two
  ME.wet = ME.soak || 0; if (ME.wet <= 0) ME.wetH = 0;
  // the wake: a V that starts at your body (where the water meets you) and spreads out behind; each point stays where you left it, so the faster you go the longer the V
  // the wake follows you: a smoothed heading (so zig-zagging doesn't shake it) and a length that grows with your speed and shrinks back into you when you stop; shorter the deeper you are
  { const wk = ME.wk || (ME.wk = { L: 0, hx: 0, hy: 1, sp: 0, ph: 0 }), mx = ME.x - (wk.px == null ? ME.x : wk.px), my = ME.y - (wk.py == null ? ME.y : wk.py), ml = Math.hypot(mx, my); wk.px = ME.x; wk.py = ME.y;
    const go = inW && ME.moving && ml > 0.01 && dt > 0;
    wk.sp += ((go ? ml / dt : 0) - wk.sp) * Math.min(1, dt * 5);
    if (go) { const k = Math.min(1, dt * (wk.L < 2 ? 30 : 3)); wk.hx += (mx / ml - wk.hx) * k; wk.hy += (my / ml - wk.hy) * k; const n = Math.hypot(wk.hx, wk.hy) || 1; wk.hx /= n; wk.hy /= n; }
    if (!inW) wk.pts = []; else if (go) { const P = wk.pts || (wk.pts = []), l = P[P.length - 1]; if (!l || Math.hypot(ME.x - l[0], ME.y - l[1]) >= 1) P.push([ME.x, ME.y]); if (P.length > 90) P.shift(); }   // the way you came (a point a pixel): the wake lies along it, so it bends when you turn
    const tgt = go ? wk.sp * 0.5 * (1 - 0.45 * ME.sub) : 0;   // (was 0.75, and 1.25 before that: still too long)
    wk.L = tgt > wk.L ? Math.min(tgt, wk.L + dt * 40) : Math.max(tgt, wk.L - dt * 45);
    wk.ph += dt * (6 + wk.sp * 0.25); wk.deep = ME.sub; }
  if (!inW && ME.wet > 0.25 && ME.moving && ME.wetH > 1) { ME.dpt = (ME.dpt || 0) - dt; if (ME.dpt <= 0) { ME.dpt = 0.28 + (1 - ME.wet) * 0.7; burst(ME.x + rnd(-3, 3), ME.y - rnd(3, Math.max(4, ME.wetH)), '#8cc0dc', 1, 6, 0.5, 130, 1); } }   // drips
}
function drawWake(cx, cy) {   // a U round the front of you opening into a V behind, anchored to the water line on your body: two or three strands a side, broken into dashes that run back from you like moving water
  const wk = ME && ME.wk; if (!wk || wk.L < 1) return;
  const ox = ME.x, oy = ME.y - WADE_MAX * ME.sub;
  // where the wake's middle is, s pixels back along the way you came, and which way is back there (the path's points, newest first, after where you are now; past its end, straight on)
  const P = [[ME.x, ME.y]], pts = wk.pts || []; for (let i = pts.length - 1; i >= 0; i--) { const l = P[P.length - 1]; if (Math.hypot(pts[i][0] - l[0], pts[i][1] - l[1]) > 0.3) P.push(pts[i]); }
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const along = d => { if (d <= 0 || P.length < 2) return [ox - wk.hx * d, ME.y - wk.hy * d]; let i = 1; while (i < P.length - 1 && cum[i] < d) i++;
    const a = P[i - 1], b = P[i], seg = (cum[i] - cum[i - 1]) || 1; if (d > cum[i]) { const ux = (b[0] - a[0]) / seg, uy = (b[1] - a[1]) / seg; return [b[0] + ux * (d - cum[i]), b[1] + uy * (d - cum[i])]; }
    const f = (d - cum[i - 1]) / seg; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
  const back = d => { const p0 = along(Math.max(0, d - 2.5)), p1 = along(d + 2.5); let tx = p1[0] - p0[0], ty = p1[1] - p0[1]; const n = Math.hypot(tx, ty); if (n < 0.01) { tx = -wk.hx; ty = -wk.hy; } else { tx /= n; ty /= n; } return [tx, ty]; };   // (smoothed over 5 px, so it bends without kinks)
  const SM = []; for (let i = 0; i <= Math.ceil(wk.L * 2) + 1; i++) SM.push([along(i / 2), back(i / 2)]);   // (worked out once a frame, every half pixel back)
  const t0 = SM[0][1], bx = t0[0], by = t0[1] * 0.6;   // the round front: facing the way you are going, squashed to lie flat on the water
  const k = clamp((wk.sp || 0) / 50, 0.3, 1);   // how hard you are going: a slow wade leaves a small, faint wake, a run the full one
  const r = (4 + 2 * (wk.deep || 0)) * (0.55 + 0.45 * k), L = wk.L, fade = (1 - 0.3 * (wk.deep || 0)) * (0.55 + 0.45 * k), seen = new Set(), sink = ME.y - oy;
  const dot = (x, y, a) => { const X = Math.round(x - cx), Y = Math.round(y - cy), key = X * 4096 + Y; if (seen.has(key)) return; seen.add(key); if (!wetAt(x, y + sink)) return; g.fillStyle = `rgba(235,248,252,${a})`; g.fillRect(X, Y, 1, 1); };   // (only on the water: never on the sand or grass beside it)
  for (const [ins, w0, dash, off] of [[0, 1, 0, 0], [3, 0.6, 7, 0], [6, 0.38, 5, 2.5]]) {   // outer strand (solid near you), then fainter dashed ones inside it
    for (let sd = -1; sd <= 1; sd += 2) for (let s = -r; s <= L; s += 0.5) {
      const h = s < 0 ? Math.sqrt(Math.max(0, r * r - s * s)) : r + s * (0.5 + 0.3 * s / (s + 14)) * k;   // round at the front, then flaring out (wider the faster you go)
      const hw = h - ins * Math.min(1, Math.max(0, s + r) / (r + 4)); if (hw < 0.5 && ins) continue;
      const u = Math.max(0, s) / L, a = fade * w0 * (1 - u) * (1 - u * 0.4); if (a < 0.04) continue;
      if (dash && ((s - wk.ph + off) % dash + dash) % dash > dash * 0.55) continue;
      if (!dash && s > 6 && ((s - wk.ph) % 9 + 9) % 9 > 7.5) continue;   // even the outer line breaks up a little as it goes back
      let mx, my, qx, qy; if (s < 0) { mx = ox + bx * s; my = oy + by * s; qx = -t0[1]; qy = t0[0] * 0.6; } else { const q = SM[Math.min(SM.length - 1, Math.round(s * 2))], m = q[0], t = q[1]; mx = m[0]; my = m[1] - (ME.y - oy); qx = t[1]; qy = -t[0] * 0.6; }   // (sideways from the path, squashed flat)
      dot(mx + qx * hw * sd, my + qy * hw * sd, a);
      if (!ins && s < L * 0.35) dot(mx + qx * (hw + 0.8) * sd, my + qy * (hw + 0.8) * sd, a * 0.6);   // thicker close to you
    }
  }
}
function bodyRuns(c, row) {   // where a sprite has something on a row: [first, last] columns of each piece (pieces a pixel or two apart count as one), worked out once per sprite
  if (row < 0 || row >= c.height) return null; const R = c._runs || (c._runs = []); if (R[row]) return R[row];
  const d = c._alpha || (c._alpha = c.getContext('2d').getImageData(0, 0, c.width, c.height).data), out = []; let a = -1, gap = 0;
  for (let x = 0; x <= c.width; x++) { const on = x < c.width && d[(row * c.width + x) * 4 + 3] > 40;
    if (on) { if (a < 0) a = x; else if (gap) gap = 0; out.last = x; } else if (a >= 0 && ++gap > 2) { out.push([a, out.last]); a = -1; gap = 0; } }
  if (a >= 0) out.push([a, out.last]); return R[row] = out;
}
function wetOf(c, lv, hg) {   // the same sprite with the part that was in the water darker and bluer: the bottom `hg` rows (the water reached your knees), darker the wetter you are
  const m = c._wet || (c._wet = {}), key = lv * 64 + hg; if (m[key]) return m[key]; const w = c.width, h = c.height, o = mk(w, h); o.g.drawImage(c, 0, 0); const id = o.g.getImageData(0, 0, w, h), d = id.data; let bot;
  bot = c.ay != null ? Math.round(c.ay) - 1 : h - 1;   // measured up from your feet (the anchor), not from the frame's lowest pixel: a raised foot or a side step would move the band up and down every frame
  let top = -1; for (let y = 0; y < h && top < 0; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { top = y; break; }
  const f = 1 - 0.42 * lv / 4;
  // (never your head and neck: the top 13 rows, however a frame sits)
  for (let y = Math.max(0, bot - hg + 1, top + 13); y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i + 3]) { d[i] = Math.round(d[i] * f * 0.9); d[i + 1] = Math.round(d[i + 1] * f * 0.97); d[i + 2] = Math.min(255, Math.round(d[i + 2] * f * 1.06)); } }
  o.g.putImageData(id, 0, 0); o.ax = c.ax; o.ay = c.ay; return m[key] = o;
}
function waterTint(im) { if (im._wt) return im._wt; const t = mk(im.width, im.height); t.g.drawImage(im, 0, 0); t.g.globalCompositeOperation = 'source-atop'; t.g.fillStyle = 'rgba(26,70,104,0.65)'; t.g.fillRect(0, 0, im.width, im.height); return im._wt = t; }
function drawChar(e, cx, cy, now) {
  if (e.art && drawNpcArt(e.art, e, cx, cy, now)) return;   // (townsfolk with their own art: js/npcart.js)
  const rem = e !== ME && e.ac ? e.ac.split('.') : null, rdig = rem && rem[0] === 'd' && digAnim(rem[1]) ? rem : null;   // another player digging: 'd.<dir>.<frame>' (js/net.js)
  const digging = e === ME && A && A.k === 'dig', holding = e === ME ? ME.hold : e.hold;
  const bob = digging ? -Math.round(Math.max(0, Math.sin(A.t * 15))) : e === ME && ME.wave ? -(Math.floor(ME.wave.t * 8) % 2) : 0;
  const spr0 = heroSprite(faceIdx(e), digging || holding || rdig ? 0 : heroFrameOf(e), e === ME ? null : e.look), wl = e === ME && (ME.wetH || 0) >= 1 && ME.wet > 0.1 ? Math.max(1, Math.round(clamp(ME.wet, 0, 1) * 4)) : 0, wh = e === ME ? (ME.sub > 0.03 ? Math.max(1, Math.round(Math.max(WADE_MAX * ME.sub, ME.wetH || 0))) : Math.max(1, Math.round(ME.wetH * clamp(ME.wet * 1.3, 0, 1)))) : 0, spr = wl ? wetOf(spr0, wl, wh) : spr0;   // wet: darker and up to the knee, shrinking as you dry; in the water, wet up to the waterline, or a little above it for a moment when you wade into shallower water (the wet line drips down to the water: WET.drip), so walking out shows no jump
  const esub = e === ME ? ME.sub : e.sub || 0, wy = esub > 0.03 ? Math.round(e.y - cy - WADE_MAX * esub) : null;   // the water line on your legs (and on other people's)
  if (!(wy != null && esub > 0.08) && !(e === ME && ME.behindWall)) {   // (14 Dec: no round shadow on the water at all, it ran into the reflection like a long smear)
    const up = e === ME && (ME.elev || 0) > 0.5, SG = up ? g : G0, same = g === G0 || up,   /* (up on a cliff or a stair: your shadow is drawn in order with you, on your own layer; on the ground layer it would lie under the cliff's tiles whenever a light is on screen) */ pz = pitZ(e.x, e.y), sy = Math.round(e.y - 3 - cy) + (same ? 0 : Math.round(pz * PIT_U) - (e === ME ? Math.round(ME.elev || 0) : 0)), ry = !same && pz > 0.01 ? rimY(e.x, e.y) : null;   // down in a pit the shadow drops with you (and the rim in front hides it, like your feet). When people are drawn straight onto the ground (no light on screen) the drop and the clip are already in place
    if (ry != null) { SG.save(); SG.beginPath(); SG.rect(e.x - cx - 40, -1000, 80, ry - cy + 1000); SG.clip(); }
    let hc = null;   // where your shadow may fall, as rects in map pixels as drawn: up on a cliff top, only on that top's grass (and a stair that leads off it), so it never hangs over a drop; on the ground beside a cliff, not onto its grass
    if (e === ME && W.zones.length && !onRamp(ME.x, ME.y)) { const ez = ME.elevZ || 0;
      for (const o of W.objs) if (o.k === 'cliffpair' && ME.y > o.hiY0 && ME.y < o.hiY1 + 30 && ME.x > o.cx0 - 20 && ME.x < o.cx1 + 20) {
        const X = o.hiEdge - 107, Y = o.hiY1 - 237, R = r => [X + r[0], Y + r[1], X + r[2], Y + r[3]];
        if (ez > 0.5) hc = CLIFF_PAIR.tops[ez > 16 ? 0 : 1].map(R);
        else if (ME.x < o.cx0 && o.cx0 - ME.x < 12) hc = [[-1e5, -1e5, o.cx0, 1e5]];
        else if (ME.x > o.cx1 && ME.x - o.cx1 < 12) hc = [[o.cx1, -1e5, 1e5, 1e5]];
      }
    }
    if (e === ME && CLIFF_GH && !onRamp(ME.x, ME.y) && !cliffStairAt(ME.x, ME.y)) { const r = cliffShadowRects(ME.x, ME.y, ME.elevZ || 0); if (r) hc = r; }
    if (hc) {
      const dy = same && e === ME ? Math.round(ME.elev || 0) : 0;   // (drawn straight onto the ground, the picture is already raised by your height: the rects go down by as much)
      SG.save(); SG.beginPath(); for (const r of hc) SG.rect(r[0] - cx, r[1] - cy + dy, r[2] - r[0], r[3] - r[1]); SG.clip();
    }
    SG.drawImage(shadowSpr(14, 5), Math.round(e.x - 7 - cx), sy); if (hc) SG.restore(); if (ry != null) SG.restore();
  }   // soft shadows go straight on the ground layer, so the night tint darkens them like the ground (on the people layer they came out pale)
  const anim = e === ME ? (digging ? digAnim(A.dir) : holding && ME.hold.pose && digAnim(ME.hold.pose.dir)) : rdig ? digAnim(rdig[1]) : holding && holding.pose ? digAnim(holding.pose.dir) : null;   // the hand-drawn dig animation (all four directions) replaces the placeholder
  if (wy != null) { g.save(); g.beginPath(); g.rect(-1000, -1000, 3000, 1000 + wy); g.clip(); }   // only what is above the water is drawn normally
  if (anim) {
    const dd = digging ? A.dir : rdig ? rdig[1] : holding.pose.dir, fi = digging ? digFrameE(A) : rdig ? clamp(+rdig[2] | 0, 0, 11) : DIGE.reward[3];
    { const ds0 = digSprite(dd, fi, e === ME ? null : e.look), ds = wl ? wetOf(ds0, wl, wh) : ds0, qx = Math.round(e.x - anim.ax - cx), qy = Math.round(e.y - anim.ay - cy); if (e === ME && S.hiCon) g.drawImage(outlineOf(ds), qx - 1, qy - 1); g.drawImage(ds, qx, qy); e._last = [ds, qx, qy, cx, cy, e.x, e.y]; }
    if (digging && A.ph === 'catch' && A.res) { const ob = digObjAt(dd, fi), ic = itemIcon(A.res.id, A.res.tier), ox = Math.round(e.x - anim.ax - cx), oy = Math.round(e.y - anim.ay - cy); if (ob) { g.drawImage(ic, Math.round(ox + ob.x - ic.width / 2), Math.round(oy + ob.y - ic.height / 2)); g.drawImage(digBlob(dd, fi, A.rv || 0), ox, oy); } }   // the find sits under the dirt blob, which is brushed away pixel by pixel
  } else { const qx = Math.round(e.x - spr.ax - cx), qy = Math.round(e.y - spr.ay - cy + bob); if (e === ME && S.hiCon) g.drawImage(outlineOf(spr), qx - 1, qy - 1); g.drawImage(spr, qx, qy); e._last = [spr, qx, qy, cx, cy, e.x, e.y]; }
  if (wy != null) {
    g.restore(); const im = e._last;
    if (im) { const wt = waterTint(im[0]), r0 = wy - im[2], H = im[0].height;   // under the surface you are only a dark, bluish shape, fading out with depth (14 Dec: it ran down as a long dark streak, like a shadow)
      for (let r = Math.max(0, r0); r < H; r += 2) { const a = 0.4 * (1 - (r - r0) / 14); if (a <= 0.02) break; g.globalAlpha = a; g.drawImage(wt, 0, r, wt.width, Math.min(2, H - r), im[1], im[2] + r, wt.width, Math.min(2, H - r)); }
      g.globalAlpha = 1; }
    // the waterline: round whatever of you the water reaches, as wide as you are there (each leg at the shins, one ring at the hips), a pixel out each side, rippling
    const runs = im ? bodyRuns(im[0], wy - im[2]) : null, wob = Math.round(Math.sin(now * 5) * 0.8);
    if (runs && runs.length) for (const [a, b] of runs) { const x0 = im[1] + a - 1 - (wob > 0 ? 1 : 0), w = b - a + 3 + (wob > 0 ? 2 : 0); g.fillStyle = 'rgba(228,246,252,0.75)'; g.fillRect(x0, wy, w, 1); g.fillStyle = 'rgba(30,76,110,0.5)'; g.fillRect(x0 + 1, wy + 1, Math.max(1, w - 2), 1); }
    else { const hw = 7 + Math.round(Math.sin(now * 5) * 1.5), fx = Math.round(e.x - cx); g.fillStyle = 'rgba(228,246,252,0.75)'; g.fillRect(fx - hw, wy, hw * 2, 1); g.fillStyle = 'rgba(30,76,110,0.5)'; g.fillRect(fx - hw + 2, wy + 1, hw * 2 - 4, 1); }
  }
  if (digging && !anim) drawMattock(e, cx, cy, now);
  if (holding) drawHoldIcon(e, cx, cy, now);
}
const snapDev = v => Math.round(v * DPR * Z) / (DPR * Z); // snap a fractional native-pixel offset to whole device pixels
function wallClip(cx, cy) {   // rectangles (on screen) where the wall of an open doorway is in front of you: its top edge and the wall face down to the curve of the arch frame. Only the wall hides you: the floor beyond it and the doorway itself do not
  if (!W.objs) return null;
  for (const o of W.objs) if (o.k === 'archwall') {
    const s = o.strip, dome = s.y + s.h, x = Math.round(s.x - cx);
    if (s.pw) {   // a doorway through a wall: the dark top edge, the wall face and the arch's frame (down to its inner curve) hide you, everywhere, the doorway's own carpet included
      if (ME.y >= s.y && ME.y <= o.y + 2 && ME.x >= s.x - 2 && ME.x <= s.x + s.w + 2) {
        const r = [[x, s.y - cy, s.w, s.bandb - s.y]];
        for (let c = 0; c < s.w; c++) r.push([x + c, s.bandb - cy, 1, (s.bot ? s.bot[c] : dome) - s.bandb]);
        if (ME.y <= dome) ME.behindWall = true; return r;
      }
      continue;
    }
    if (ME.y >= s.y && ME.y <= o.y + 2 && Math.abs(ME.x - o.x) <= 14) {
      if (ME.y <= dome) ME.behindWall = true;   // (your feet are in the wall: no shadow or name there)
      const r = [[x, s.y - cy, s.w, s.h]]; if (s.cols) for (let c = 0; c < s.cols.length; c++) if (s.cols[c] > 0) r.push([x + c, dome - cy, 1, s.cols[c]]); return r;
    }
  }
  return null;
}
const PIT_DIM = 0.9;   // down in a dig site you are in its shade: each level this much darker (like the floor)
function pitDim(z) { if ('filter' in g) g.filter = 'brightness(' + Math.pow(PIT_DIM, z).toFixed(3) + ')'; }   // (on the context's state: the caller's save/restore clears it)
const NAME_Y = 39;   // the name's baseline above your feet
const nameRank = o => typeof RANKS === 'undefined' || o.art ? -1 : o === ME ? (S.ach ? rankOf(rankPts()) : 0) : (+o.rk | 0);   // the rank (js/tasks.js) shown as a coloured square by a name (players only: not townsfolk like Fran)
const nameLv = o => o === ME ? levelOf(S.xp).L : (+o.lv | 0);   // the level shown after a name (0: not known, an older game)
function bankOver(o, cx, cy) {   // wading up to a grass bank to your south: its edge is drawn over your legs
  const ty = Math.floor((o.y + 3) / TS), tx = Math.floor(o.x / TS); if (ty < 0 || ty >= MH || GRID[ty * MW + tx] !== 3 && GRID[ty * MW + Math.floor((o.x - 6) / TS)] !== 3 && GRID[ty * MW + Math.floor((o.x + 6) / TS)] !== 3) return;
  const y0 = ty * TS - 4, x0 = Math.round(o.x) - 14, h = Math.round(o.y) + 3 - y0; if (h <= 0) return;
  g.drawImage(WATER.over, x0, y0, 28, h, x0 - cx, y0 - cy, 28, h);
}
function drawEnt(o, cx, cy, now) {
  switch (o.k) {
    case 'leaf': drawLeaf(o.l, cx, cy); return;
    case 'bfly': if (typeof bflyDraw === 'function') bflyDraw(o.b, cx, cy, now); return;   // (14 Dec) a butterfly, sorted in with everything standing: behind a tree or in front of it (js/critters.js)
    case 'archwall': return;   // (data only: see wallClip, which hides you behind the wall)
    case 'hole': drawHoleAt(o.h, cx, cy); return;
    case 'well': drawWell(o, cx, cy); return;
    case 'duckw': duckDraw(o, cx, cy, now); return;   // (13 Dec) a duck on the water (js/sky.js)   // (a hole dug up on a cliff top: drawn in order with the top)
    case 'holeA': drawHoleOpening(cx, cy); return;
    case 'pet': try { drawPet(o, cx, cy, now); } catch (e) { console.error(e); } return;   // (js/pets.js; a pet must never stop the frame)
    case 'me': case 'npc': {
      const z = pitZ(o.x, o.y), zo = Math.round(z * PIT_U) - Math.round((o === ME ? ME.elev : o.elev) || 0); g.save();
      if (z > 0.01) { const ry = rimY(o.x, o.y); if (ry != null) { g.beginPath(); g.rect(o.x - cx - 40, -1000, 80, ry - cy + 1000); g.clip(); } }   // in a pit, the rim in front hides your feet
      if (o === ME) { const wc = wallClip(cx, cy); if (wc) { g.beginPath(); g.rect(-16, -16, VW + 32, VH + 32); for (const r of wc) g.rect(r[0], r[1], r[2], r[3]); g.clip('evenodd'); } }   // behind the wall: the part of you the wall hides is not drawn
      if (o === ME) g.translate(snapDev(o.x - Math.round(o.x)), snapDev(o.y - Math.round(o.y)));
      g.translate(0, zo); if (z > 0.01) pitDim(z); drawChar(o, cx, cy, now); g.restore(); if (o.wm && WATER.over) bankOver(o, cx, cy); break;
    }
    default: {
      if (o.k === 'season') { drawSeasonEx(o, cx, cy); return; }   // (js/season.js)
      if (o.k === 'decor' && decorDug(o)) return;   // (a bush, flower or pebble dug away: js/dig.js)
      if (o.frames) o.spr = o.frames[Math.floor(now * 6 + o.ph) % o.frames.length];   // the furnace's flames flicker and its smoke curls: five frames, six a second
      let spr = o.spr; if (!spr) return; if (o.k === 'mprop') { if (isCuratorObj(o) && drawNpcArt('curator', o, cx, cy, now)) return; spr = museumSpr(o); if (!spr) return; }
      if (STALL_KINDS.includes(o.k)) { if (!drawNpcArt('sam', o, cx, cy, now, true)) drawShop(o, cx, cy, now); return; }   // (the stalls are gone: Speedy Sam stands there on his own, js/npcart.js)
      if (o.k === 'furnace') { drawFurnace(o, cx, cy, now); return; }
      if (o.k === 'board') { drawBoard(o, cx, cy); return; }
      if (o.k === 'bldg' || o.k === 'bldgin' || o.k === 'bldgfront' || o.k === 'bkeeper' || o.k === 'bpart') { drawBldg(o, cx, cy, now); return; }   // (js/buildings.js)
      if (o.k === 'fence') { drawFence(o, cx, cy); return; }
      if (o.k === 'tip') { drawTip(o, cx, cy, now); return; }
      if (o.k === 'dprop' && o.v === 'planks' && !(EDIT && ED.mv && ED.sel === o)) { dockRipple(o.spr, DOCK_WL.planks, Math.round(o.x - o.spr.ax - cx), Math.round(o.y - o.spr.ay - cy), now); return; }
      if (o.k === 'dprop' && o.v === 'boat') { const sp = o.spr, bob = Math.round(Math.sin(now * 1.7 + o.x) * 1.2), qx = Math.round(o.x - sp.ax - cx), qy = Math.round(o.y - sp.ay - cy) + bob; g.drawImage(dockSub(sp, DOCK_WL.boat), qx, qy); dockRipple(sp, DOCK_WL.boat - bob, qx, qy, now); return; }   // (13 Dec) the rowboat bobs, its hull under the water line   // (the dock is drawn with the water: js/water.js; in the editor, while dragged, here)
      if (o.k === 'dprop' && (o.v === 'mattock' || o.v === 'brush') && !EDIT && !TUT.noTools()) return;   // (taken off the crate: yours now)
      if (o.k === 'dprop') { const sp = o.spr; g.drawImage(sp, Math.round(o.x - sp.ax - cx), Math.round(o.y - sp.ay - cy)); if (o.v === 'fire') lampGlow(o, cx, cy); return; }   // (the dock's pieces; the campfire glows at night like a lamp)
      if (o.k === 'lamp' || (o.k === 'sign' && o.v === 'post')) { const sp = o.spr, fa = behindAlpha(o); if (fa < 1) g.globalAlpha = fa; g.drawImage(sp, Math.round(o.x - sp.ax - cx), Math.round(o.y - sp.ay - cy)); g.globalAlpha = 1; lampGlow(o, cx, cy); return; }   // (lamp posts and the direction post: lit at night)
      if (o.k === 'museum') return;   // the museum itself draws nothing: its three pieces do (below)
      if (o.part) { drawMuseum(o, cx, cy, now); return; }
      if (o.k === 'tree' && !o.lv) { const sg = G0; sg.globalAlpha = 0.3; sg.drawImage(o.shadow, Math.round(o.x - o.shadow.ax - cx + (o.sx || 0)), Math.round(o.y - o.shadow.ay - cy)); sg.globalAlpha = 1; }   // (up on a top: on the top, drawn in order with it)   // the crown's shadow on the ground
      const fa = o.k === 'tree' ? 1 : behindAlpha(o); if (fa < 1) g.globalAlpha = fa;
      const zo = o.pz > 0.02 ? Math.round(o.pz * PIT_U) : 0; if (zo) { g.save(); const ry = rimY(o.x, o.y); if (ry != null) { g.beginPath(); g.rect(o.x - cx - 40, -1000, 80, ry - cy + 1000); g.clip(); } g.translate(0, zo); pitDim(o.pz); }   // a stone that has dropped into a pit is drawn lower, and the higher ground in front hides its bottom
      if (o.ang) { const q = Math.round(o.ang / 1.5708) & 3, w = spr.width, h = spr.height; g.save(); g.translate(Math.round(o.x - cx), Math.round(o.y - cy) - h / 2); g.rotate(q * Math.PI / 2); g.drawImage(spr, -w / 2, -h / 2); g.restore(); } else if (Math.abs(o.lean) > 0.04) { const px = Math.round(o.x - spr.ax - cx), py = Math.round(o.y - spr.ay - cy), H = spr.height; for (let r = 0; r < H; r += 2) g.drawImage(spr, 0, r, spr.width, Math.min(2, H - r), px + Math.round(o.lean * Math.pow(1 - (r + 1) / H, 1.5) * 3), py + r, spr.width, Math.min(2, H - r)); } else if (o.sq > 0.02) { const sw = Math.round(spr.width * (1 + 0.14 * o.sq)), sh = Math.round(spr.height * (1 - 0.32 * o.sq)); g.drawImage(spr, Math.round(o.x - cx - spr.ax * sw / spr.width), Math.round(o.y - cy - spr.ay * sh / spr.height), sw, sh); } else g.drawImage(spr, Math.round(o.x - spr.ax - cx), Math.round(o.y - spr.ay - cy)); g.globalAlpha = 1;
      if (o.k === 'mprop') caseStars(o, spr, Math.round(o.x - spr.ax - cx), Math.round(o.y - spr.ay - cy));   // quality stars on the case's drawers
      if (o.k === 'mprop' && spr === o.spr) { const ci = caseItem(o); if (ci) g.drawImage(ci.pic, Math.round(o.x - spr.ax - cx) + ci.ix, Math.round(o.y - spr.ay - cy) + ci.iy); }   // the item on display (o.st: a permanent exhibit's build stage, 0 = finished)
      if (o.k === 'mprop' && spr.over && MUSEUM_GLASS) {
        const qx = Math.round(o.x - spr.ax - cx), qy = Math.round(o.y - spr.ay - cy); g.globalAlpha = spr.overA;
        if (spr.overB) { g.drawImage(spr.overG, qx, qy); g.globalCompositeOperation = 'multiply'; g.drawImage(spr.overB, qx, qy); g.globalCompositeOperation = 'source-over'; } else g.drawImage(spr.over, qx, qy);
        g.globalAlpha = 1;
      }   // a case's glass goes over what is in it, as you set it in the file: multiply at 39%
      if (zo) g.restore();
      if (spr.nrm) litProp(o, spr, Math.round(o.x - spr.ax - cx), Math.round(o.y - spr.ay - cy), fa);   // sun shading and point lights on props that have a bump map
    }
  }
}
const MUSEUM_GLASS = false;   // the glass over the display cases is switched off for now (set to true to bring it back)
let SUN = 1;   // how strong cast shadows and sun shading are: 1 = full daylight, 0 = none (night). Follows the clock when FEATURES.light is on
const shadowStrength = () => FEATURES.shadows === false ? 0 : SUN;
function drawFurnace(o, cx, cy, now) {   // the furnace and its belt are still; the coals, flames, smoke and bar are drawn over them as the job goes
  const s = o.spr, bx = Math.round(o.x - s.ax - cx), by = Math.round(o.y - s.ay - cy), fi = furnaceInfo(), fa = behindAlpha(o); if (fa < 1) g.globalAlpha = fa;
  g.drawImage(s, bx, by); g.globalAlpha = 1; litProp(o, s, bx, by, fa);
  g.drawImage(fi.fire > 0 ? s.coals : s.coalsDim, bx, by);
  const fl = fi.fire > 0 ? s.flames[Math.floor(now * 8) % 5] : null; o._emis = null;
  if (fl) { g.globalAlpha = fi.fire; g.drawImage(fl, bx, by); g.globalAlpha = 1; o._emis = fl; g.globalAlpha = fi.fire; g.drawImage(s.smoke[Math.floor(now * 6) % 5], bx, by); g.globalAlpha = 1; }
  if (fi.st === 'slide' || fi.st === 'ready') {
    g.drawImage(s.bar[fi.frame], bx, by);
    if (fi.st === 'ready') { const my = by + 40 + Math.round(Math.sin(now * 4) * 1.5), mx = bx + 40; g.fillStyle = '#f2b84b'; g.fillRect(mx, my, 5, 1); g.fillRect(mx + 1, my + 1, 3, 1); g.fillRect(mx + 2, my + 2, 1, 1); }   // a little bobbing arrow: it is ready
  }
}
function drawMuseum(o, cx, cy, now) {   // one of the museum's pieces: the ground (steps, porch floor, side stairs), the back (wall, doors, roof) or the front (columns, the frieze over them, the banner swaying on its ropes)
  const s = o.owner.spr, bx = Math.round(o.x - s.ax - cx), by = Math.round(o.y - s.ay - cy);
  if (o.part === 'ground') g.drawImage(s.ground, bx, by);
  else if (o.part === 'cols') { g.drawImage(s.cols, bx, by); const sw = Math.round(Math.sin(now * 1.3 + o.x * 0.01) * 1.2), sg = s.sign; g.drawImage(sg, 0, 0, sg.width, 44, bx, by, sg.width, 44); g.drawImage(sg, 0, 44, sg.width, sg.height - 44, bx + sw, by + 44, sg.width, sg.height - 44); }   // the ropes stay put, the banner swings
  else { g.drawImage(s, bx, by); g.drawImage(s.door, bx, by); }
}
function drawShop(o, cx, cy, now) {   // the merchant stands behind the counter and breathes: the shopkeeper's upper body rises a pixel now and then; the stall is drawn over them
  const s = o.spr, m = s.merchant, bx = Math.round(o.x - s.ax - cx), by = Math.round(o.y - s.ay - cy), fa = behindAlpha(o);
  if (o.lv && s.shadow && !npcArtOk('sam')) { const sh = s.shadow, a = sh.own ? SUN : shadowStrength(); if (a > 0.01) { g.globalAlpha = a; g.drawImage(sh, Math.round(o.x - sh.ax - cx), Math.round(o.y - sh.ay - cy)); g.globalAlpha = 1; } }   // (up on a cliff top its shadow goes with it: on the ground layer the top would cover it)
  if (fa < 1) g.globalAlpha = fa;
  const up = Math.sin(now * 1.6 + (o.src.x | 0)) > 0.55 ? 1 : 0;
  g.drawImage(m, 0, 0, m.width, 42, bx, by - up, m.width, 42); g.drawImage(m, 0, 42, m.width, m.height - 42, bx, by + 42, m.width, m.height - 42);
  litProp(o, m, bx, by, fa);   // the shopkeeper's sun shading goes on before the stall is drawn over him
  if (fa < 1) g.globalAlpha = fa; g.drawImage(s, bx, by); g.globalAlpha = 1;
  litProp(o, s, bx, by, fa);
}
function onScreen(o, cx, cy) {   // does any part of this thing show: its picture's box (and a tree's crown, which reaches far above its trunk), with a small margin
  const s = o.spr, m = 24; let x0, y0, x1, y1;
  if (s && s.width) { x0 = o.x - (s.ax || 0); y0 = o.y - (s.ay || 0); x1 = x0 + s.width; y1 = y0 + s.height; } else { x0 = o.x - 70; x1 = o.x + 70; y0 = o.y - 90; y1 = o.y + 10; }
  if (o.crown) { const c = o.crown; x0 = Math.min(x0, o.x - c.ax); y0 = Math.min(y0, o.y - c.ay); x1 = Math.max(x1, o.x - c.ax + c.width); y1 = Math.max(y1, o.y - c.ay + c.height); }
  if (o.shadow) { const c = o.shadow; x0 = Math.min(x0, o.x - c.ax); x1 = Math.max(x1, o.x - c.ax + c.width); y1 = Math.max(y1, o.y - c.ay + c.height); }
  return x1 > cx - m && x0 < cx + VW + m && y1 > cy - m && y0 < cy + VH + m;
}
function render(now) {
  const sk = SHK.t > 0 ? SHK.a * SHK.t / SHK.d : 0, skx = sk ? Math.round((Math.random() * 2 - 1) * sk) : 0, sky = sk ? Math.round((Math.random() * 2 - 1) * sk) : 0, cx = Math.round(cam.x) + skx, cy = Math.round(cam.y) + sky, K = DPR * Z;   /* (15 Dec) the shake moves the whole picture: it used to be taken back out of the ground's offset below, so only the things on separate layers jumped about */
  // the world is drawn on whole native pixels, then the whole scene is slid by the camera's fractional part (in device pixels): the camera glides instead of stepping
  g.setTransform(K, 0, 0, K, Math.round((cx - skx - cam.x) * K), Math.round((cy - sky - cam.y) * K)); g.imageSmoothingEnabled = false;
  g.fillStyle = W.theme === 'museum' ? '#14161c' : '#2c5a86'; g.fillRect(-2, -2, VW + 4, VH + 4); g.drawImage(W.terrain, -cx, -cy); drawWater(cx, cy, now);   // the animated water over the ground (js/water.js)
  if (fxOn()) fxWater(cx, cy, now);
  drawLockedShade(cx, cy); drawHoles(cx, cy); drawDigMarker(cx, cy, now); drawPrints(cx, cy, Math.min(0.1, Math.max(0, now - (drawPrints.last || now)))); drawPrints.last = now; if (typeof skyGround === 'function') skyGround(cx, cy);   // (birds' shadows: under the trees and people)
  const sb = Math.floor(now * 2);
  g.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 70; i++) { const x = cx + hash2(i, sb, 31) * VW, y = cy + hash2(i, sb, 32) * VH; if (W.theme !== 'museum' && !WATER.val && hash2(i, sb, 33) < 0.55 && isWater(x, y)) g.fillRect(Math.round(x - cx), Math.round(y - cy), 2, 1); }
  for (const r of RP) {
    const u = r.t / r.max, rx = 2 + u * (r.big ? 10 : 7), ry = rx * 0.5; g.fillStyle = `rgba(235,248,252,${(1 - u) * 0.8})`;
    for (let i = 0; i < 16; i++) { const a = i * 0.3927; g.fillRect(Math.round(r.x + Math.cos(a) * rx - cx), Math.round(r.y + Math.sin(a) * ry - cy), 1, 1); }
  }
  drawWake(cx, cy);
  collectLights(now);
  for (const o of W.objs) if (o.spr && o.spr.shadow && !o.lv && !(STALL_KINDS.includes(o.k) && npcArtOk('sam')) && (STALL_KINDS.includes(o.k) || o.k === 'bench' || o.k === 'anvil' || o.k === 'hammer' || o.k === 'furnace') && o.x > cx - 70 && o.x < cx + VW + 70 && o.y > cy - 10 && o.y < cy + VH + 90) { const sh = o.spr.shadow, a = sh.own ? SUN : shadowStrength(); if (a > 0.01) { g.globalAlpha = a; g.drawImage(sh, Math.round(o.x - sh.ax - cx), Math.round(o.y - sh.ay - cy)); g.globalAlpha = 1; } }   // the stall's shadow lies flat on the ground, under everything that stands
  const L = [];
  for (const o of W.objs) if (onScreen(o, cx, cy)) L.push(o);   // (by the whole picture, so a big building does not pop in when its foot comes into view)
  for (const l of LEAVES) if (l.x > cx - 10 && l.x < cx + VW + 10 && l.y > cy - 10 && l.y < cy + VH + 10) L.push({ k: 'leaf', x: l.x, y: l.gy, l });   // leaves sort with everything else by where they will land, so they pass behind you or in front like anything on the ground
  L.push(ME); for (const n of NPCS) if (n.x > cx - 30 && n.x < cx + VW + 30 && n.y > cy - 10 && n.y < cy + VH + 60) L.push(n); if (typeof fragNpc === 'function') { const f = fragNpc(); if (f) L.push(f); } if (typeof petsDrawList === 'function') petsDrawList(L, cx, cy);   // (Fossil Fran, the fragment shop: js/bigfind.js)
  if (typeof critList === 'function') critList(L, cx, cy);   /* (the butterflies) */
  for (const p of PT) if (p.behind) { g.globalAlpha = clamp(p.life / (p.max * 0.5), 0, 1); g.fillStyle = p.col; g.fillRect(Math.round(p.x - cx), Math.round(p.y - cy), p.sz, p.sz); } g.globalAlpha = 1;   // the dust of your footsteps lies on the ground: under you and everything else
  lightGround(cx, cy, now);   // night tint and the glow on the ground (light.js), then the things standing on it are drawn on their own layer
  entBegin();
  if (ME) { const zt = ME.elevZ > 0.5 && W.zones.find(z => !z.grid && Math.abs(ME.x - (z.x0 + z.x1) / 2) < 160 && Math.abs(ME.y - z.y1) < 160), onStair = zt && onRamp(ME.x, ME.y);
    for (const o of W.objs) if (o.k === 'rope' && o.src) { const L = ROPE_LINE[o.src.v || 't']; if (!L) continue;   // (12 Dec) a rope sorts by where its line is at your x, not by its bottom post: on a slanted or side piece you were drawn behind it standing in front
      const x0 = o.x + L[0], y0 = o.y + L[1], x1 = o.x + L[2], y1 = o.y + L[3];
      if (Math.abs(ME.x - (x0 + x1) / 2) > Math.abs(x1 - x0) / 2 + 12 || Math.abs(ME.y - (y0 + y1) / 2) > Math.abs(y1 - y0) / 2 + 20) { o.sy = undefined; continue; }   // (only near it)
      o.sy = x1 === x0 ? Math.min(y0, y1) : y0 + (y1 - y0) * clamp((ME.x - x0) / (x1 - x0), 0, 1); }
    for (const o of W.objs) if (o.k === 'mprop' && o.n === 'welcome_desk') { o.sy = ME.x > o.x + 25 ? Math.min(o.y, ME.y - 0.01) : undefined;   // (13 Dec) the curator's L-shaped desk: standing just right of its arm you're beside it, not behind it
      const dy = o.sy != null ? o.sy : o.y; for (const c of W.objs) if (c.k === 'mprop' && isCuratorObj(c) && Math.abs(c.x - o.x) < 80 && Math.abs(c.y - o.y) < 60) c.sy = c.y < dy ? undefined : dy - 0.02; }   // (14 Dec) and the curator behind it stays behind it: when you stood north of him the desk was pulled up past him and he popped in front
    for (const o of W.objs) if (o.k === 'cliffpair') o.sy = !zt && (ME.x < o.cx0 - 1 || ME.x > o.cx1 + 1) ? Math.min(o.y, ME.y - 0.01) : undefined;   // (on the ground beside a cliff, not behind it: you are drawn over it, so its grass doesn't cut across you)
    ME.sy = !zt ? undefined : onStair ? zt.top + 0.9 : zt.top + 0.5 + (ME.y - zt.top) / 1000;
    for (const o of W.objs) if (o.k === 'cliffstair') o.sy = zt ? o.top + 0.5 + (o.back - o.top) / 1000 : o.where === 'top' ? o.top + 0.48 : o.foot; }   // (the side stair: behind it north of its back line, over it otherwise)   // the stairs: up on the cliff, ordered against you by their foot; on the ground, the one between the tops stays over the cliff, the side one is in front of you or behind you by its foot   // (up on a cliff you are drawn over it; on a stair, over the stair too)   // (just after the cliff, and among its stairs by how far forward you stand)   // (up on a cliff you are drawn over it)
  if (ME && CLIFF_GH) {   // painted cliffs: on a stair, just over it; up on a level, over everything of that level and lower near you (your row of it and those behind)
    const ez = ME.elevZ || 0, st = cliffStairAt(ME.x, ME.y), lv = cliffLevelAt(ME.x, ME.y);
    const up = st ? CLIFF_HT.findIndex(h => Math.abs(h - st.stair.hi) < 0.5) : lv > 0 && Math.abs(ez - CLIFF_HT[lv]) < 1 ? lv : 0;   // (up on a level: the rows of that level and lower are drawn before you; on a stair, those of the top it comes down from too)
    const pull = y => y < ME.y - 0.03 ? y : ME.y - 0.03 + Math.min(0.02, Math.max(0, y - ME.y + 0.03) * 1e-5);   // (drawn before you, keeping their own order among themselves)
    for (const o of W.objs) {
      if (o.k === 'cliffrun') o.sy = o.lv <= up ? pull(o.y) : undefined;
      else if (o.k === 'tip' && o.lv && o.sy0 != null) o.sy = o.lv <= up ? pull(o.sy0) : o.sy0;   // a note lying on a top: under you when you walk on it, like the top itself
      else if ((o.k === 'cstair' || o.k === 'cstairtop') && o.sy0 != null) { const s = o.k === 'cstair' ? o : o.stair; o.sy = ez > s.lo + 0.5 ? pull(o.sy0) : o.sy0; }   // (above its foot, on it or beside its top: a stair is under you)
    }
    if (up > 0) {   // a higher level's row south of you that a row of yours (pulled in front of it above) should cover: pulled too, so their order stays as it was (unless it stands over you)
      const near = W.objs.filter(o => o.k === 'cliffrun' && Math.abs(o.y - ME.y) < 220);
      for (const h of near) if (h.lv > up && h.y > ME.y - 0.03 && (ME.x < h.x - 8 || ME.x > h.x + h.spr.width + 8) && near.some(l => l.lv <= up && l.y > h.y && l.x < h.x + h.spr.width && l.x + l.spr.width > h.x)) h.sy = pull(h.y);
    }
    for (const h of HOLES) if (h.e > 0) { const lvh = CLIFF_HT.findIndex(q => Math.abs(q - h.e) < 0.5), y0 = (h.ty + 1) * 16 + 0.002; L.push({ k: 'hole', h, x: h.tx * 16 + 8, y: y0, sy: lvh >= 0 && lvh <= up ? pull(y0) : y0 }); }
    if (A && A.k === 'dig' && (A.e || 0) > 0) L.push({ k: 'holeA', x: ME.x, y: ME.y, sy: ME.y - 0.002 });
    if (st) ME.sy = Math.max(ME.y, st.stair.sy0 + 0.02);   // (anywhere on a stair, its ends too: over it and the grass over its top, so you never flicker behind it)
  }
  if (CLIFF_GH) for (const n of L) if (n.k === 'npc') {   // another player up on a cliff: drawn over the rows of their level and lower just in front of them (like you are), so the cliff's edge doesn't cut their legs off
    n.sy = undefined; const lv = CLIFF_HT.findIndex(h => h > 0 && Math.abs(h - (n.elev || 0)) < 1); if (lv < 1) continue; let top = null;
    for (const o of L) if (o.k === 'cliffrun' && o.lv <= lv && o.y > n.y && o.y < n.y + 40 && n.x > o.x - 6 && n.x < o.x + o.spr.width + 6) { const k = o.sy == null ? o.y : o.sy; if (top == null || k > top) top = k; }
    if (top != null) n.sy = top + 0.0005;
  }
  ME.behindWall = false; L.sort((a, b) => (a.sy == null ? a.y : a.sy) - (b.sy == null ? b.y : b.sy)); LORD = L; for (const o of L) drawEnt(o, cx, cy, now); drawCrowns(cx, cy, now); drawGhost(L, cx, cy);
  try { drawMarker(cx, cy, now); } catch (e) { console.error(e); }   // (an extra over the world must never stop the frame before its tint and lights)
  entEnd(cx, cy, now); if (typeof skyDraw === 'function') skyDraw(cx, cy, now); if (typeof critDraw === 'function') critDraw(cx, cy, now);   /* (butterflies and fireflies: js/critters.js) */   // (birds and clouds' shadows: js/sky.js)   // tint that layer, add the light on props and people, lay it over the ground
  { const tcn = FEATURES.light ? nightTint() : null; for (const p of PT) { if (p.behind) continue; g.globalAlpha = clamp(p.life / (p.max * 0.5), 0, 1); g.fillStyle = tcn ? tintHex(p.col, tcn) : p.col; g.fillRect(Math.round(p.x - cx), Math.round(p.y - cy), p.sz, p.sz); } g.globalAlpha = 1; }   // dust and leaves, drawn over the finished scene in the night's tint
  if (FEATURES.fx) {   // lighting and atmosphere (off for now, see FEATURES in data.js)
  // light
  const cave = W.theme === 'cave', h = hourNow(), tc = cave ? [84, 94, 138] : tintAt(h), rain = !cave && isRain();
  g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${tc[0]},${tc[1]},${tc[2]})`; g.fillRect(-2, -2, VW + 4, VH + 4);
  if (rain) { g.fillStyle = 'rgb(196,206,222)'; g.fillRect(-2, -2, VW + 4, VH + 4); }
  g.globalCompositeOperation = 'source-over';
  const fdt = Math.min(0.1, now - (FX.t || now)); FX.t = now;
  if (fxOn() && !cave) { fxClouds(cx, cy, now, clamp(((tc[0] + tc[1] + tc[2]) / 3 - 110) / 140, 0, 1) * (rain ? 0.4 : 1)); }
  const dark = clamp((255 - (tc[0] + tc[1] + tc[2]) / 3) / 100, 0, 1) + (rain ? 0.15 : 0);
  if (dark > 0.15) {
    g.globalCompositeOperation = 'lighter';
    for (const f of W.fires) { const x = f.x - cx, y = f.y - 8 - cy; if (x < -90 || x > VW + 90 || y < -90 || y > VH + 90) continue; const fl = 0.85 + Math.sin(now * 13 + f.x) * 0.1, rg = g.createRadialGradient(x, y, 2, x, y, 72); rg.addColorStop(0, `rgba(255,170,80,${0.6 * Math.min(1, dark) * fl})`); rg.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = rg; g.fillRect(x - 74, y - 74, 148, 148); }
    for (const gl of W.glows) { const x = gl.x - cx, y = gl.y - 8 - cy; if (x < -60 || x > VW + 60 || y < -60 || y > VH + 60) continue; const pulse = 0.75 + Math.sin(now * 2 + gl.x * 0.1) * 0.2, rg = g.createRadialGradient(x, y, 1, x, y, 40); rg.addColorStop(0, `rgba(${gl.gc},${0.5 * pulse})`); rg.addColorStop(1, `rgba(${gl.gc},0)`); g.fillStyle = rg; g.fillRect(x - 42, y - 42, 84, 84); }
    for (const l of W.lamps) { const x = l.x - cx, y = l.y - 22 - cy; if (x < -60 || x > VW + 60 || y < -60 || y > VH + 60) continue; const rg = g.createRadialGradient(x, y, 2, x, y, 46); rg.addColorStop(0, `rgba(255,190,100,${0.5 * Math.min(1, dark)})`); rg.addColorStop(1, 'rgba(255,190,100,0)'); g.fillStyle = rg; g.fillRect(x - 48, y - 48, 96, 96); }
    g.globalCompositeOperation = 'source-over';
  }
  if (rain) { g.fillStyle = 'rgba(190,215,240,0.55)'; for (let i = 0; i < 90; i++) { const sp = 150 + hash2(i, 3, 5) * 70, x = (hash2(i, 1, 5) * (VW + 40) + now * 30) % (VW + 40) - 20, y = (hash2(i, 2, 5) * VH + now * sp) % VH; g.fillRect(Math.round(x), Math.round(y), 1, 4); } }
  if (fxOn()) fxVignette();
  }
  if (typeof indoorFlicker === 'function') indoorFlicker(cx, cy, now);   // (Bits 'n Bobs' dodgy light: js/light.js)
  // text layer
  g.textAlign = 'center'; g.font = '6px "m6x11", monospace'; g.lineJoin = 'round';
  drawHoldText(cx, cy);
  { const tags = [];   // names close together would print over each other: the one further back moves up a line
    for (const o of L) if (o.k === 'me' || o.k === 'npc') { o.nameUp = 0; o.tagOff = !tagSeen(o); if (o.tagOff || (o === ME && (ME.hold || ME.behindWall))) continue; const nm = (typeof VIDMODE !== 'undefined' && VIDMODE) ? '' : o === ME ? S.name : o.noTag ? '' : o.name; if (!nm) continue;
      o.lvTxt = nameLv(o) ? ' Lv.' + nameLv(o) : ''; o.sayOn = o.say && performance.now() < (o.sayUntil || 0); tags.push({ o, x: o.x, y: o.y - NAME_Y + Math.round(pitZ(o.x, o.y) * PIT_U) - Math.round(o.elev || 0), w: Math.max(g.measureText(nm + o.lvTxt).width + 10, o.sayOn ? g.measureText(o.say).width + 6 : 0), h: o.sayOn ? 18 : 8 }); }
    tags.sort((a, b) => b.o.y - a.o.y); const put = [];
    for (const t of tags) { let y = t.y; for (let tries = 0; tries < 6; tries++) { const hit = put.find(p => Math.abs(p.x - t.x) < (p.w + t.w) / 2 && y - t.h < p.y && p.y - p.h < y); if (!hit) break; y = hit.y - hit.h; } t.o.nameUp = t.y - y; put.push({ x: t.x, y, w: t.w, h: t.h }); } }   // (h: a name with a rank title over it is two lines tall)
  for (const o of L) if (o.k === 'me' || o.k === 'npc') {
    if (o.tagOff || (o === ME && (ME.hold || ME.behindWall))) continue;   // (no names through walls: see tagSeen)
    if (o !== ME) { g.save(); g.translate(0, Math.round(pitZ(o.x, o.y) * PIT_U) - Math.round(o.elev || 0)); }   // (another player's name rises with them: up a cliff, down in a pit)   // (no name over the wall while you are behind it)
    if (o === ME) { g.save(); g.translate(snapDev(o.x - Math.round(o.x)), snapDev(o.y - Math.round(o.y)) + Math.round(pitZ(o.x, o.y) * PIT_U) - Math.round(ME.elev || 0)); }
    const vm = typeof VIDMODE !== 'undefined' && VIDMODE, nm = o === ME ? S.name : o.name, x = Math.round(o.x - cx), y = Math.round(o.y - NAME_Y - cy) - (o.nameUp || 0);   // just over the head (the hero's head is 36 pixels above his feet). (14 Dec: video mode hides only the name tags: the "!" and the emotes still show)
    if (!vm) { const lv = o.lvTxt || '', wn = g.measureText(nm).width, wl = lv ? g.measureText(lv).width : 0, rk = nameRank(o), sq = rk >= 0 ? 6 : 0, x0 = Math.round(x - (wn + wl + sq) / 2);   // [square] name Lv.N, centred over the head
      g.textAlign = 'left'; g.globalAlpha = 0.9;
      if (sq) { g.fillStyle = 'rgba(20,16,24,0.75)'; g.fillRect(x0, y - 5, 5, 5); g.fillStyle = rankCol(rk); g.fillRect(x0 + 1, y - 4, 3, 3); }   // the rank's colour, in a dark frame
      g.fillStyle = 'rgba(20,16,24,0.55)'; g.fillText(nm, x0 + sq, y + 1); if (lv) g.fillText(lv, x0 + sq + wn, y + 1);
      g.fillStyle = '#f5e9cf'; g.fillText(nm, x0 + sq, y); if (lv) { g.fillStyle = '#c9c0a8'; g.fillText(lv, x0 + sq + wn, y); }
      g.globalAlpha = 1; g.textAlign = 'center';
      if (o.sayOn) { const sw = Math.ceil(g.measureText(o.say).width) + 6, bx = Math.round(x - sw / 2), by = y - 17;   // what they just said in chat: a little cream box over the name (js/chat.js)
        g.fillStyle = 'rgba(30,24,32,0.8)'; g.fillRect(bx - 1, by - 1, sw + 2, 11); g.fillStyle = '#f5e9cf'; g.fillRect(bx, by, sw, 9); g.fillStyle = '#2a2230'; g.fillText(o.say, x, by + 7); } }
    if (o === ME && A && A.ph === 'nudge' && A.bit) {   // something stirs in the hole: a "!" pops up over your head
      const bx = x - 2, by = y - 17 - (Math.floor(now * 6) % 2); g.fillStyle = '#3a2a1e'; g.fillRect(bx - 1, by - 1, 4, 8); g.fillRect(bx - 1, by + 7, 4, 4);
      g.fillStyle = '#f2c14e'; g.fillRect(bx, by, 2, 6); g.fillRect(bx, by + 8, 2, 2); g.fillStyle = '#fff3c4'; g.fillRect(bx, by, 1, 3);
    }
    if (o.bubble && ASSET.img['e_' + o.bubble]) { const im = ASSET.img['e_' + o.bubble], bw = im.width + 4, bh = im.height + 4, bx = Math.round(x - bw / 2), by = y - bh - 3;   // an emote: its picture in a little cream bubble with a tail
      g.fillStyle = '#2a1c1c'; g.fillRect(bx, by - 1, bw, bh + 2); g.fillRect(bx - 1, by, bw + 2, bh); g.fillStyle = '#f5e9cf'; g.fillRect(bx, by, bw, bh); g.fillStyle = '#2a1c1c'; g.fillRect(x - 1, by + bh + 1, 2, 2); g.fillStyle = '#f5e9cf'; g.fillRect(x - 1, by + bh, 2, 2); g.drawImage(im, bx + 2, by + 2); }
    else if (o.bubble) { const bw = Math.max(14, g.measureText(o.bubble).width + 8), by = y - 14; g.fillStyle = '#f5e9cf'; g.fillRect(Math.round(x - bw / 2), by, Math.round(bw), 11); g.fillStyle = '#2a1c1c'; g.fillRect(Math.round(x - bw / 2), by + 11, Math.round(bw), 1); g.fillRect(x - 1, by + 12, 2, 2); g.fillStyle = '#f5e9cf'; g.fillRect(x - 1, by + 11, 2, 2); g.fillStyle = '#2a1c1c'; g.fillText(o.bubble, x, by + 8); }
    g.restore();
  }

  if (typeof bigBar === 'function') bigBar(cx, cy);   // (a big dig's bar, over everything)
  TUT.drawSay(g, cx, cy);   // (the digger by the fire calling over: js/tutorial.js)
  g.font = 'bold 7px "m6x11", monospace';
  for (const f of FL) { const u = f.t / (f.d || 1.3); g.font = f.sm ? '6px "m6x11", monospace' : 'bold 7px "m6x11", monospace'; g.globalAlpha = (1 - u * u) * (f.sm ? 0.85 : 1); g.lineWidth = f.sm ? 1.6 : 2.4;   /* (15 Dec) sm: a quiet line, smaller and thinner-edged (the empty-dig lines) */ g.strokeStyle = 'rgba(20,16,24,0.9)'; g.strokeText(f.txt, Math.round(f.x - cx), Math.round(f.y - cy - u * 14)); g.fillStyle = f.col; g.fillText(f.txt, Math.round(f.x - cx), Math.round(f.y - cy - u * 14)); } g.globalAlpha = 1;
  g.textAlign = 'left';
}

// ---- boot ------------------------------------------------------------------
const PERF = { n: 0, t: 0, upd: 0, ren: 0, worst: 0, el: null };   // the frame-rate readout (Settings > Show FPS, or ?fps): frames per second, and how long the update and the drawing take
function perfNote(upd, ren, dt) {
  if (!(S.fps || qs.has('fps'))) { if (PERF.el) { PERF.el.remove(); PERF.el = null; } return; }
  PERF.n++; PERF.t += dt; PERF.upd += upd; PERF.ren += ren; PERF.worst = Math.max(PERF.worst, upd + ren);
  if (PERF.t >= 0.5) {
    if (!PERF.el) { PERF.el = document.createElement('div'); PERF.el.id = 'fps'; document.body.appendChild(PERF.el); }
    const f = PERF.n / PERF.t; PERF.el.textContent = `${f.toFixed(0)} fps · update ${(PERF.upd / PERF.n).toFixed(1)}ms · draw ${(PERF.ren / PERF.n).toFixed(1)}ms · worst ${PERF.worst.toFixed(0)}ms`;
    PERF.el.className = f < 50 ? 'bad' : ''; PERF.n = PERF.t = PERF.upd = PERF.ren = PERF.worst = 0;
  }
}
let last = 0;
function loop(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
  if (cv.clientWidth !== RSZ.w || cv.clientHeight !== RSZ.h) { resize(); if (typeof HUD !== 'undefined' && HUD.fit) HUD.fit(); }   // the page changed size without telling us (coming back to the app on a phone, rotating while away): the canvas is sized again, or it shows stretched
  if (S && S.stats && !EDIT && !document.hidden) S.stats.time = (S.stats.time || 0) + dt;   // play time, for the playtest stats (rAF pauses in a hidden tab, so time away isn't counted)
  const t0 = performance.now(); try { tick(dt); const t1 = performance.now(); render(ts / 1000); perfNote(t1 - t0, performance.now() - t1, dt); } catch (e) { console.error(e); }
  requestAnimationFrame(loop);
}
const areaDraftKey = a => a === 'island' ? MAP_DRAFT_KEY : MAP_DRAFT_KEY + '.' + a;
const defaultFor = a => a === 'cave' ? generateDefaultCave() : generateDefaultMap();
const AREAHOLES = {};
function checkExits() { if (fading || !W.objs) return; for (const o of W.objs) if (o.k === 'museum' && Math.abs(ME.x - o.x) < 17 && ME.y - (ME.elev || 0) <= o.y - 21 && ME.y - (ME.elev || 0) >= o.y - 45) { goArea('museum', 0, 0, 'u'); return; }   // walking into the museum's doors takes you in
  for (const o of W.objs) if (o.k === 'mexit' && Math.abs(ME.x - o.x) < 10 && Math.abs(ME.y - o.y) < 32) { goArea(o.to, o.to === 'island' && MDOOR ? MDOOR.x : o.sx, o.to === 'island' && MDOOR ? MDOOR.y : o.sy, 'd'); return; } }   // walking into the museum's exit takes you outside, at its door
function goArea(to, sx, sy, dir) { // fade out, load the other map, drop the player at its target spot
  if (fading) return; fading = true; const f = $('#fade'); { const t = f.querySelector('.fplace'); if (t) t.textContent = to === 'museum' ? 'Digmere Museum' : 'Digmere'; } f.classList.add('on'); sfx('pop');   /* (13 Dec) a light card with where you're going, not a black screen */
  setTimeout(() => {
    const done = map => {
      AREAHOLES[AREA] = HOLES.slice(); HOLES.length = 0; (AREAHOLES[to] || []).forEach(h => HOLES.push(h));   // each place keeps its own dug holes
      AREA = to; initWorld(map, false); NET.enterArea(); ME.x = sx || W.spawn.x; ME.y = sy || W.spawn.y; ME.dir = dir || 'd'; ME.face = FACE_OF_DIR[ME.dir]; autoWalk = null; A = null; ME.hold = null;
      FX.leaves = [];
      setTimeout(() => { f.classList.remove('on'); fading = false; }, 140);
    };
    fetchMap(to).then(m => validMap(m) ? TSTORE.load(m).then(() => done(m)) : done(defaultFor(to))).catch(() => done(defaultFor(to)));   // (an island saved on the device is read back first: js/tstore.js)
  }, 200);
}
function loadMapData(cb) {
  AREA = qs.get('area') || (S.pos && S.pos.area === 'museum' ? 'museum' : 'island');   // (back where you left off)
  const ok = m => validMap(m) ? m : null;
  if ((qs.get('map') === 'draft' || EDIT) && typeof collLoadDraft === 'function') collLoadDraft();   // (colliders edited but not saved yet)
  let draft = null; try { if (qs.get('map') === 'draft' || EDIT) draft = ok(JSON.parse(localStorage.getItem(areaDraftKey(AREA)))); } catch (e) { }
  if (draft) return cb(draft, 'draft');
  fetchMap(AREA).then(m => ok(m) ? TSTORE.load(m).then(() => cb(m, 'file')) : cb(defaultFor(AREA), 'default')).catch(() => cb(defaultFor(AREA), 'default'));   // (an island saved on the device is read back first: js/tstore.js)
}
const MAPTEXT = {};   // each place's map file, fetched once a session (going in and out of the museum doesn't download them again)
function fetchMap(a) {   // the map, freshly parsed (loading changes it), tagged with what it was read from so the ground drawn for it can be kept (renderTerrain)
  const got = MAPTEXT[a] ? Promise.resolve(MAPTEXT[a]) : fetch('maps/' + a + '.json', { cache: 'no-store' }).then(r => r.ok ? r.text() : null).then(t => { if (t) MAPTEXT[a] = t; return t; });
  return got.then(t => { if (!t) return null; const m = JSON.parse(t); if (m && typeof m === 'object') { let h = 0; for (let i = 0; i < t.length; i += 7) h = (h * 31 + t.charCodeAt(i)) | 0; m.srcKey = a + ':' + t.length + ':' + h; } return m; });
}
const LOAD_MIN = 1600;   // the loading screen stays up at least this long (ms), so the title can be seen; add ?loadhold to the address to keep it up for design work
function loadProgress(p) { const b = document.getElementById('lbar'); if (b) b.style.width = Math.round(p * 100) + '%'; }
function savePos() { if (!ME || fading || EDIT || SAVE_LOCK) return; S.pos = { area: AREA, x: Math.round(ME.x), y: Math.round(ME.y), dir: ME.dir }; try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { } }   // where you are, so a reload brings you back
function boot() {
  const t0 = performance.now(); loadState(); resize(); addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 150)); for (const ev of ['pageshow', 'focus']) addEventListener(ev, () => { resize(); setTimeout(resize, 300); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) { resize(); setTimeout(resize, 300); } });   // (back in the app: measured again) if (window.visualViewport) visualViewport.addEventListener('resize', resize);
  loadAssets(failed => {
  if (failed.length) console.error('Missing assets:', failed.join(', '));
  loadProgress(0.8); buildSprites(); if (ASSET.ok) heroInit(); buildClouds(); FEATURES.light = true;   /* (12 Dec: lighting is always on; the setting is gone) */ FEATURES.shadows = S.objShadow === true; FEATURES.rim = false; if (!EDIT) UI.init(); loadProgress(0.9);
  setTimeout(() => prepareAtlas(() => AUTH.pre().then(() => loadMapData((map, src) => {   /* (12 Dec: the cloud save is checked first, while the loading bar fills: a newer one is loaded straight in, no reload) */
    initWorld(map, EDIT);
    if (EDIT) { startEditor(src); return; }
    S.stats.sessions = (S.stats.sessions | 0) + 1; saveState(); { const b = document.createElement('div'); b.id = 'build'; b.textContent = BUILD; document.body.appendChild(b); } discordUI();
    ME = { k: 'me', x: W.spawn.x, y: W.spawn.y, dir: 'd', t: 0, moving: false, bubble: null, bt: 0 };
    TUT.init(); if (TUT.noTools() && AREA === 'island') { const d = TUT.dockSpawn(); if (d) { ME.x = d.x; ME.y = d.y; ME.dir = 'r'; ME.face = FACE_OF_DIR.r; } }   /* (13 Dec) a new player starts on the dock (js/tutorial.js) */
    if (S.pos && S.pos.area === AREA && !qs.has('area') && S.pos.x > 0 && S.pos.y > 0 && S.pos.x < PW && S.pos.y < PH && !blockedAt(S.pos.x, S.pos.y, 3, 3, true)) { ME.x = S.pos.x; ME.y = S.pos.y; ME.dir = S.pos.dir || 'd'; ME.face = FACE_OF_DIR[ME.dir]; }   // back where you were
    AUTH.start(); setInterval(savePos, 3000); addEventListener('pagehide', savePos); document.addEventListener('visibilitychange', () => { if (document.hidden) savePos(); });
    if (typeof DAILY !== 'undefined') setTimeout(DAILY.check, LOAD_MIN + 300);   // the daily reward (its tap also turns the sound on)
    loadProgress(1); if (!qs.has('loadhold')) { const tu = performance.now(), off = () => (typeof AUTH !== 'undefined' && AUTH.syncing && performance.now() - tu < 3000) ? setTimeout(off, 100) : $('#loading').classList.add('hidden'); setTimeout(off, Math.max(250, LOAD_MIN - (performance.now() - t0))); } /* (signed in: the loading screen stays while the save is checked against the cloud, up to 3 s, so a newer save from another device loads behind it) */ requestAnimationFrame(loop);
    if (!S.created && (S.tut | 0) >= 99) setTimeout(() => UI.openMe(true), 600);   // (a new player is asked for a name and look once the walkthrough is done: js/tutorial.js)
    if (src === 'draft') UI.toast('Playing your draft map', 'info');
    window.__game = { get ME() { return ME; }, get A() { return A; }, S, W, NPCS, get target() { return target; } };
  }))), 40);
  });
}
boot();
