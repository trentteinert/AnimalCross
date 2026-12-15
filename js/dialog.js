'use strict';
// Talking with the townsfolk: their first line is the line of the day (KEEPERS[who].lines in js/shop.js), then you pick what to say back.
// Each keeper's tree: node -> { say: what they answer (a string, or a few to pick from), opts: [[your words, next node], ...] }.
// The first replies are TREE.start's opts. Next node 'back' returns to them; 'bye' closes a chat-only window (in a shop it returns too).
// Keep the buttons short (about 14 characters): three share a row.
const BACK = ['Back', 'back'];
const TREES = {
  Bits: {
    start: [['What sells best?', 'sell'], ['Any rumours?', 'rumour'], ['How\'s business?', 'biz']],
    sell: { say: 'Shiny things. Gold, gems, anything gilded. And a clean find pays more than a cracked one.', opts: [['Gilded?', 'gild'], BACK] },
    gild: { say: 'Finds come up plain, decorated or gilded. Better mattocks turn up the fancy ones more often. Matt will tell you all about it. At length.', opts: [BACK] },
    rumour: { say: 'They say the ground past the bridges hides things nobody\'s seen in a thousand years. Also a sandwich. Don\'t ask.', opts: [['A sandwich?', 'sandwich'], BACK] },
    sandwich: { say: 'I said don\'t ask.', opts: [BACK] },
    biz: { say: 'Slow, until someone like you walks in with a full bag. Then it\'s my favourite day.', opts: [['And Bob?', 'bob'], BACK] },
    bob: { say: 'Bob does the lunch and the coffee. I do the haggling. He\'s the nice one. Don\'t tell him I said that.', opts: [BACK] },
  },
  Bob: {
    start: [['A bigger bag?', 'bag'], ['Coffee?', 'coffee'], ['How\'s Bits?', 'bits']],
    bag: { say: 'Matt sells the backpacks now, over at Mattocks \'n More. More slots, fewer trips back to town.', opts: [BACK] },
    coffee: { say: 'A coffee puts a spring in your step. A lunch pack keeps your hands steady, so your finds come up cleaner.', opts: [['Which is better?', 'better'], BACK] },
    better: { say: 'Both. Obviously both.', opts: [BACK] },
    bits: { say: 'He acts tough. He cried at the museum\'s last opening. Big happy tears.', opts: [BACK] },
  },
  Matt: {
    start: [['Which mattock?', 'mattock'], ['Attachments?', 'att'], ['The furnace?', 'furnace']],
    mattock: { say: 'Stone, Bronze, Steel, Gold, Diamond. Each one digs faster and opens new ground. Steel gets you into the Wetlands. You need the levels for them too, mind.', opts: [['And Gold?', 'gold'], BACK] },
    gold: { say: 'Gold opens the Cliffside and the Deep Dig. Diamond opens nothing new yet, but it\'s quick, it\'s kind to your timing, and it fits a second attachment.', opts: [BACK] },
    att: { say: 'Bolt something onto your mattock and it digs differently. Augments too, once the museum likes you enough: kudos open the slots.', opts: [['Kudos?', 'kudos'], BACK] },
    kudos: { say: 'The curator\'s thanks. Every piece you put on show earns some. Ask the curator, he loves explaining it.', opts: [BACK] },
    furnace: { say: 'She runs hot and she runs all day. Don\'t touch the bars till they\'ve cooled. Learned that one the hard way.', opts: [BACK] },
  },
  Kudo: {
    start: [['New clothes?', 'clothes'], ['Who\'s that?', 'remy'], ['Nice shop', 'nice']],
    clothes: { say: 'Soon, darling. Very soon. Fashion cannot be rushed.', opts: [BACK] },
    remy: { say: 'My nephew, Remy. He\'s "helping." He has been for three weeks.', opts: [['Is he good?', 'good'], BACK] },
    good: { say: 'He\'s very good at his phone.', opts: [BACK] },
    nice: { say: 'Isn\'t it? Everything in here has a story. Most of them are about mud.', opts: [BACK] },
  },
  Remy: {
    start: [['What\'re you on?', 'phone'], ['You work here?', 'work'], ['Bye', 'bye']],
    phone: { say: 'A game. You dig stuff up and put it in a museum. ...What? It\'s relaxing.', opts: [['Sounds fun', 'fun'], BACK] },
    fun: { say: 'It is. Don\'t tell Kudo I said something nice.', opts: [['Bye', 'bye'], BACK] },
    work: { say: 'Technically. Kudo pays me in snacks.', opts: [['Good snacks?', 'snack'], BACK] },
    snack: { say: 'Mid. Don\'t tell Kudo that either.', opts: [['Bye', 'bye'], BACK] },
  },
  Fran: {
    start: [['Bone shards?', 'shards'], ['The T-Rex?', 'trex'], ['Your shop?', 'shop']],
    shards: { say: 'Big digs turn them up. The ground rumbles, you dig the four corners, and with a bit of luck there\'s a fragment in there.', opts: [['Where?', 'where'], BACK] },
    where: { say: 'Anywhere! When one starts, tap the timer by your clock and it\'ll tell you which way to look.', opts: [BACK] },
    trex: { say: 'The whole island is building it together. Every fragment anyone hands in fills in a bit more. Look in the community tab!', opts: [BACK] },
    shop: { say: 'Season rewards, coming soon. There\'s a hat with teeth. You will want the hat.', opts: [BACK] },
  },
  Curator: {
    start: [['Kudos?', 'kudos'], ['The stars?', 'stars'], ['Better copies?', 'swap']],
    kudos: { say: 'Every piece on show earns kudos: rarer, fancier and cleaner pieces earn more. They\'re never spent, and they open augment slots at the workbench.', opts: [BACK] },
    stars: { say: 'The stars under a case show how intact its piece is. One star from 50%, two from 75%, three from 95%.', opts: [BACK] },
    swap: { say: 'Bring me a cleaner copy and I\'ll put it on show and hand back the old one. Bits will happily buy it.', opts: [BACK] },
  },
  Sam: {
    start: [['How\'s it work?', 'how'], ['Why the cut?', 'cut'], ['You\'re fast?', 'fast']],
    how: { say: 'Pick the finds the museum needs, hit Send, and I run them to the curator. You get the coins and kudos, minus my cut.', opts: [BACK] },
    cut: { say: 'Legs aren\'t free. Walk them in yourself and the curator gives you all of it. Your call!', opts: [BACK] },
    fast: { say: 'Fastest on the island. I\'d race you, but you\'ve got a mattock and I\'ve got a reputation.', opts: [BACK] },
  },
};
Object.defineProperty(TREES.Matt, 'brk', { get() {   /* (15 Dec) you're carrying a broken attachment: Matt brings it up first */
  const a = typeof attBroken === 'function' && attBroken(); if (!a) return { say: 'All fixed up. Anything else?', opts: [BACK] };
  if (S.att.own.includes(a.id)) return { say: `Another ${a.n}? You've got one already. I'll buy the spare off you, ${ATT_SELL[a.need] || 80} coins.`, opts: [['Sell it', 'attfix'], ['Not now', 'back']] };
  const fee = ATT_FIX[a.need] || 60; return { say: `Is that a ${a.n}? Bent all to pieces. Give me ${fee} coins and I'll fix it and fit it to your mattock.`, opts: [[`Fix it (${fee})`, 'attfix'], ['Not now', 'back']] };
} });
function talkOpt(i) {   // a reply picked: on to its node (or back to the first replies; 'bye' closes a chat-only window)
  const tr = TREES[TALK.who]; if (!tr) return; const node = TALK.node ? tr[TALK.node] : null, opts = node ? node.opts : tr.start, o = opts && opts[+i]; if (!o) return;
  TALK.say = null; sfx('pop');
  if (o[1] === 'attfix') { TALK.node = null; const a = attBroken(), spare = a && S.att.own.includes(a.id); if (typeof attRepair === 'function') attRepair();
    TALK.say = !a ? null : attBroken() === a && !spare ? 'Come back when you\'ve got the coins. I\'ll keep the bench warm.' : spare ? 'Pleasure doing business.' : 'There you go, good as new. It\'s on your mattock.'; if (WIN.redraw) WIN.redraw(); return; }
  if (o[1] === 'bye' && UI.cur === 'chat') { TALK.node = null; UI.close(); return; }
  TALK.node = o[1] === 'back' || o[1] === 'bye' ? null : o[1]; if (WIN.redraw) WIN.redraw();
}
