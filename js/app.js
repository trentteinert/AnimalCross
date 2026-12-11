'use strict';
// The iPhone app (app/: a Capacitor shell that opens https://kudoskeepdigging.com, so every push to the site updates the app with no App Store update).
// In the app, window.Capacitor is there and these use its native plugins; on the web APP.on is false and nothing here runs.
//   APP.oauth(url): sign in with Google or Apple in a Safari sheet (Browser plugin); the provider sends you back to APP.back (the app's own link,
//   com.kudoskeepdigging.app://auth#access_token=...), the App plugin hears it, the sheet closes, and the page starts again with the session (AUTH.fromLink).
//   APP.buzz(ms): a little vibration (Haptics plugin): iPhones have no navigator.vibrate.
const APP = { on: false, back: 'com.kudoskeepdigging.app://auth' };
(function () {
  const C = window.Capacitor; if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  const P = C.Plugins || {}; APP.on = true; document.documentElement.classList.add('inapp');
  APP.oauth = url => { if (P.Browser) P.Browser.open({ url, presentationStyle: 'popover' }); else location.href = url; };
  APP.buzz = ms => { try { const H = P.Haptics; if (!H) return; const n = Array.isArray(ms) ? ms.length : 1, big = (Array.isArray(ms) ? Math.max(...ms) : ms) >= 30; H.impact({ style: big ? 'MEDIUM' : 'LIGHT' }); if (n > 2) setTimeout(() => H.impact({ style: 'HEAVY' }), 120); } catch (e) { } };
  if (P.Browser && P.Browser.addListener) P.Browser.addListener('browserFinished', () => setTimeout(() => { if (typeof AUTH !== 'undefined' && AUTH.oauthBack) AUTH.oauthBack(); }, 600));   // the sign-in sheet closed without signing in (Done or swiped away): the buttons work again (a real sign-in reloads the page first)
  if (P.App) P.App.addListener('appUrlOpen', e => {
    const u = String(e && e.url || ''); if (u.indexOf(APP.back) !== 0) return;
    try { if (P.Browser) P.Browser.close(); } catch (er) { }
    const frag = u.split('#')[1] || '', qs = u.split('?')[1] ? u.split('?')[1].split('#')[0] : '';
    history.replaceState(null, '', location.pathname + (qs && !frag ? '?' + qs : '') + (frag ? '#' + frag : '')); location.reload();   // (AUTH.fromLink reads it as it would on the web)
  });
})();
