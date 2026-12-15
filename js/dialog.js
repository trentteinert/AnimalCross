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
    rumour: { say: 'They say the ground past the bridges is full of stuff. Also a sandwich. Don\'t ask.', opts: [['A sandwich?', 'sandwich'], BACK] },
    sandwich: { say: 'I said don\'t ask.', opts: [BACK] },
    biz: { say: 'Slow, until someone like you walks in with a full bag. Then it\'s my favourite day.', opts: [['And Bob?', 'bob'], BACK] },
    bob: { say: 'He does the lunches. And between us, he\'s the reason any of this happened. Ask him sometime. Gently.', opts: [BACK] },
  },
  Bob: {
    start: [['A bigger bag?', 'bag'], ['Coffee?', 'coffee'], ['How\'s Bits?', 'bits']],
    find: { say: 'I took out the rubbish. Apparently that was newsworthy.', opts: [['And then?', 'find2'], BACK] },   /* (15 Dec, Digmere lore: Bob found the first piece. Only once he knows you: bought from him 3 times) */
    find2: { say: 'Something in the dirt by the bins. Nearly threw it out with the rest. Some days I wish I had.', opts: [BACK] },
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
    kudos: { say: 'The curator\'s thanks. Every piece you put on show earns some. Ask the museum curator, he loves explaining it. At length.', opts: [BACK] },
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
  Tom: {
    start: [['What\'s all this?', 'what'], ['Any tips?', 'tips'], ['You studied?', 'study']],
    what: { say: 'Digmere! Quiet little place, till someone found something by the bins. Now look at it. Boats every day.', opts: [['Who found it?', 'who'], BACK] },
    who: { say: 'Couldn\'t say. Well, I could. But Bits does the talking in that shop.', opts: [BACK] },
    tips: { say: 'Dig everywhere. Brush gently. Take the good stuff to the museum, sell the spares to Bits. Simple. I\'d do it myself, but the fire needs me.', opts: [BACK] },
    study: { say: 'Archaeology. Two whole years. I know all the basics, and most of the rest. The curator might know a bit more. A bit.', opts: [BACK] },
  },
  Fran: {
    start: [['Bone shards?', 'shards'], ['The T-Rex?', 'trex'], ['Your shop?', 'shop']],
    shards: { say: 'Big digs turn them up. The ground rumbles, you dig the four corners, and with a bit of luck there\'s a fragment in there.', opts: [['Where?', 'where'], BACK] },
    where: { say: 'Anywhere! When one starts, tap the timer by your clock and it\'ll tell you which way to look.', opts: [BACK] },
    trex: { say: 'The whole island is building it together. Every fragment anyone hands in fills in a bit more. Look in the community tab!', opts: [BACK] },
    shop: { say: 'Season rewards, coming soon. There\'s a hat with teeth. You will want the hat.', opts: [BACK] },
  },
  Curator: {
    start: [['What do we know?', 'know'], ['Kudos?', 'kudos'], ['The stars?', 'stars']],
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
// (15 Dec) Digmere lore: what the curator has pieced together grows with what you've given the museum. Never the whole story: who they were, why they left, stays open
const LORE_STEPS = [[0, 'Honestly? Very little. It\'s old, it isn\'t ours, and it\'s everywhere. Bring me more and we\'ll find out together.'],
  [10, 'The same little mark, on a jug and on a tool from across the island. The same hands made these. Or the same family, at least.'],
  [25, 'Seals, weights, ship fittings. These people traded, and not just with each other. There were other coasts in their lives.'],
  [40, 'One mark is on nearly every scale and seal we\'ve found. A single family ran the trade, I\'m nearly sure of it. Perhaps they ran everything.'],
  [60, 'I was wrong. Partly. Other marks, other workshops, all sharing the say. Then quarrels, I think: repairs left half done. They didn\'t vanish. They left, a few at a time. Why, I can\'t tell you yet.']];
const loreDonated = () => S.don ? Object.keys(S.don).length : 0;
Object.defineProperty(TREES.Curator, 'know', { get() { const n = loreDonated(); let i = 0; LORE_STEPS.forEach((st, k) => { if (n >= st[0]) i = k; });
  const nx = LORE_STEPS[i + 1]; return { say: LORE_STEPS[i][1], opts: i > 0 ? [['Go on', 'knowmore'], BACK] : [BACK] }; } });
Object.defineProperty(TREES.Curator, 'knowmore', { get() { const n = loreDonated(), nx = LORE_STEPS.find(st => st[0] > n);
  return { say: nx ? 'That\'s all the evidence will bear, for now. Bring me more and I\'ll know more. Probably.' : 'And that\'s where the evidence runs out. For now.', opts: [BACK] }; } });
Object.defineProperty(TREES.Bob, 'start', { get() { return (S.bobBuys | 0) >= 3 ? [['The big find?', 'find'], ['Coffee?', 'coffee'], ['How\'s Bits?', 'bits']] : [['A bigger bag?', 'bag'], ['Coffee?', 'coffee'], ['How\'s Bits?', 'bits']]; } });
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
