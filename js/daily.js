'use strict';
// The daily reward: the first time you open the game on a day, a window offers that day's reward. Come back the next day and the streak goes on
// (seven days, then it starts over); miss a day and it starts again at day one. Gems come only from here for now. Claiming it is a tap, so it also turns the sound on.
const DAILY_REWARDS = [{ gems: 1 }, { coins: 25 }, { gems: 2 }, { coins: 50 }, { gems: 3 }, { coins: 75 }, { gems: 5 }];
const dayKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const DAILY = {
  today() { return dayKey(new Date()); },
  yesterday() { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); },
  state() { const s = S.daily || (S.daily = { last: null, streak: 0, logins: 0 }); return s; },
  dayNow() { const s = DAILY.state(); return s.last === DAILY.yesterday() ? (s.streak % 7) + 1 : 1; },   // which day of the streak today is
  check() { if (typeof EDIT !== 'undefined' && EDIT) return; const s = DAILY.state(); if (s.last === DAILY.today()) return; if ((S.tut | 0) < 99) return;   /* (13 Dec: not during the walkthrough; it pops up once it's done: js/tutorial.js) */ if (UI.isOpen && UI.cur !== 'daily') { setTimeout(DAILY.check, 1500); return; } DAILY.open(); },
  open() {
    const s = DAILY.state(), day = DAILY.dayNow(), first = !s.logins, W = 140, H = 95, ic = r => r.gems ? 'ic_gem' : 'ic_gold';
    let h = `<b class="ct" style="${cp(6, 4, W - 12, 12)}">Daily reward</b><span class="dsub" style="${cp(7, 18, W - 14, 9)}">${first ? 'First login! Claim your reward' : day > 1 ? `Day ${day} in a row. Welcome back!` : 'Welcome back! Claim your reward'}</span><i class="cpanel" style="${cp(7, 29, W - 14, 42)}"></i>`;
    DAILY_REWARDS.forEach((r, k) => { const x = 11 + k * 17, done = k + 1 < day, now = k + 1 === day;
      h += `<span class="dslot${now ? ' now' : ''}${done ? ' done' : ''}" data-act="dailyinfo:${k}" data-k="${k}" style="${cp(x, 33, 16, 16)}"><img src="assets/ui/hud/${ic(r)}.png" alt="" style="width:calc(var(--cu)*10);height:calc(var(--cu)*10)">${done ? '<i>✓</i>' : ''}</span>`
        + `<span class="damt" style="${cp(x - 1, 50, 18, 7)}">${r.gems ? '×' + r.gems : r.coins}</span><span class="dday${now ? ' now' : ''}" style="${cp(x - 1, 58, 18, 7)}">Day ${k + 1}</span>`; });
    const r = DAILY_REWARDS[day - 1];
    h += `<button class="spill go" data-act="dailyclaim" style="${cp(36, 76, 68, 12)}">Claim ${r.gems ? r.gems + ' gem' + (r.gems > 1 ? 's' : '') : r.coins + ' coins'}</button>`;
    UI.open('daily', h); const sh = document.querySelector('#modal .sheet'); if (sh) { sh.classList.remove('win', 'bpk'); sh.classList.add('clog', 'com', 'shop2', 'daily'); sh.style.width = `calc(var(--cu)*${W})`; sh.style.height = `calc(var(--cu)*${H})`; }
    DAILY.sub = document.querySelector('#modal .dsub'); DAILY.subText = DAILY.sub ? DAILY.sub.textContent : '';   // pointing at a reward says what it is in the line under the title (a tap does the same on a phone)
    document.querySelectorAll('#modal .dslot').forEach(el => { el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') DAILY.info(+el.dataset.k); }); el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') DAILY.info(null); }); });
  },
  info(k) {   // what a reward is: gems are for looks (the wardrobe), coins buy tools and supplies
    const s = DAILY.sub; if (!s) return; if (k == null) { s.textContent = DAILY.subText; s.classList.remove('tip'); return; }
    const r = DAILY_REWARDS[k]; s.classList.add('tip');
    s.textContent = r.gems ? `${r.gems} gem${r.gems > 1 ? 's' : ''}: spend gems on new looks at the wardrobe` : `${r.coins} coins: buy tools and supplies at the stalls`;
  },
  claim() {
    const s = DAILY.state(), day = DAILY.dayNow(), r = DAILY_REWARDS[day - 1]; if (s.last === DAILY.today()) { UI.close(); return; }
    audioInit(); s.streak = day; s.last = DAILY.today(); s.logins = (s.logins | 0) + 1;
    if (r.gems) S.gems = (S.gems | 0) + r.gems; if (r.coins) S.coins = (S.coins | 0) + r.coins;
    UI.close(); setTimeout(() => { sfx('level'); UI.toast(r.gems ? `+${r.gems} gem${r.gems > 1 ? 's' : ''}` : `+${r.coins} coins`, 'gold'); }, 120); UI.refresh(); saveState();
  }
};
