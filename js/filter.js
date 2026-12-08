// Word filter for chat and names. The island server runs the same filter (server/src/index.js, WORDS): keep the two lists in step.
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
