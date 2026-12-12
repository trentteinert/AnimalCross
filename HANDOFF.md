# Handoff: where Little Dig is (2026-12-03)

Notes for the next session. Read this, then `README.md` and `server/README.md`.

## Working rules (from the owner)
- Work on the `archaeology` branch only and push there. No pull requests.
- End commit messages with the attribution lines the session gives you.
- Keep replies short. The owner is very visual: send screenshots (Playwright, deviceScaleFactor 2) of anything you change.
- Never put a `// comment` on the same line as code, then insert code after it: the comment swallows it. Put comments after the code, or on their own line.
- **Before every push that touches `js/`, `assets/` or `maps/island.json`: run `python3 tools/bake_island.py` and commit `maps/island.bake`.** The bake is the island drawn ahead of time, so a first visit doesn't draw it (about 20 s to 5 s on a slow phone). It is only used when its fingerprint matches the exact code and art, so a stale bake is harmless (the game draws the island as usual), just slower.
- Plain canvas game with no build step. Scripts load in the order in `index.html`. All scripts share one global scope, so a new top-level name can clash with an existing one (this already happened with `zoneAt` and `DC`).

## Hosting
- **Game:** https://kudoskeepdigging.com (from 10 Dec; Netlify custom domain, the old https://gregarious-custard-0b6225.netlify.app still works) (`netlify.toml`, publishes the repo root).
- **Multiplayer server:** Cloudflare Worker + Durable Object at https://littledig-server.angelasbirthday.workers.dev (`server/`). One `Island` object per island, at `/island/main`.
  - Deploy: `cd server && CLOUDFLARE_API_TOKEN=placeholder CLOUDFLARE_ACCOUNT_ID=7ea3d7ae0904ad33bb79ebfa4f841bdf npx wrangler deploy`.
  - The real token is saved as a network secret for `api.cloudflare.com` on the "2D Pixel Art Game" cloud environment. The proxy swaps it in for the placeholder.
  - `wrangler.toml` `[vars]`: `ORIGINS` lists the sites allowed to join (the Netlify site, its `*--` preview links, and localhost:8123). `SUPABASE_URL` is used to check sign-in tokens.
- **Accounts:** Supabase project https://fdlkvjxsxconlmgtonee.supabase.co. The publishable key is in `js/data.js` (`SB_URL`, `SB_KEY`).
  - The owner ran `supabase/schema.sql` (a `saves` table with row-level security) and set the Site URL and Redirect URLs.
  - Never use or commit the secret key. The owner pasted it in chat once and was asked to delete or roll it.
- This cloud container cannot reach `*.workers.dev` or `supabase.co`. Test against local servers instead (below).

## What the code does
- **Multiplayer, `js/net.js`:**
  - sends position, dir, area, elevation and an action string `ac` 10 times a second when something changes;
  - `ac` is `d.<dir>.<frame>` while digging, `h.<id>.<tier>.<pct>.<pose>.<kind>` while holding up a find, otherwise empty;
  - other players are `NPCS` (`k:'npc'`), drawn by `drawChar` with their own `look`, glide towards their last position, and wade;
  - emotes and show-offs are broadcast;
  - dig locks: `NET.digStart`/`dug`/`undig`, hooked in `js/dig.js` at dig start, when the hole is made, and in `endAct`. `NET.busy` returns "Someone is already digging here";
  - holes are shared and refill after 50 s; the server keeps them in Durable Object storage.
- **Server, `server/src/index.js`:** WebSocket Hibernation API. It validates and rate-limits messages, checks Supabase JWTs against the project's JWKS (ES256/RS256), and sets `p.uid` for signed-in players.
- **Accounts, `js/auth.js`:**
  - Supabase Auth over plain REST (no library): sign up, log in, log out, token refresh, and the session coming back from the confirmation email link (`#access_token`);
  - cloud save: an upsert to `saves` every 30 s, plus on pagehide or when the tab is hidden;
  - on sign-in, whichever save has more `S.stats.time` wins;
  - the UI is Settings → Account (`HUD.p_acct`, `.acin` inputs);
  - the access token goes with `hello`.
- **New players** get a random look (`randLook` in `js/assets.js`), so not everyone looks the same.
- **Dig zones:** painted in the editor (`?edit`). There are tiers 1–3 (Meadows and Shores are tier 1). Water can be dug where it is at most knee deep, `DIG_KNEE` = 11 px (`wetDigOk`).
- **Wading:** painted `wade` layer, with depth from a 4 px grid (`buildDepth`). `walkSp` slows you mostly in deep water.
- **Playtest flags** in `js/data.js`: `PLAYTEST_LOCK` is **false** for now (so `?edit` and `?hour` work). Set it to true before sending testers the link. `BUILD` is the build label; `FEEDBACK_URL` is empty.

## Testing locally
- Game: `python3 -m http.server 8123 --bind 127.0.0.1` (from the repo root).
- Server: `cd server && npx wrangler dev --ip 127.0.0.1 --port 8787`. On localhost the game connects to it automatically (`NET_URL` in `js/data.js`; `?net=` plays alone).
- Two Playwright contexts = two players. Useful in `page.evaluate`: `ME`, `NPCS`, `NET`, `findTarget()`, `DAILY.state().last = DAILY.today()` to skip the daily reward, `S.tut = 99` to skip the walkthrough, and `UI.close()`.

## Known issues / next ideas
- Fixed (b440d8d), checked with two local players: hair colours follow each look; close names stack; other players on cliff tops draw over the cliff edge (`n.sy` just before the sort in `render`), and their names rise with them.
- Loading (b440d8d): `TERRAIN_MEMO` / `DIST_MEMO` (world.js) keep the island's ground, water and depth grids while you are in the museum, keyed by `MAPDATA.srcKey` (set by `fetchMap` in game.js, which fetches each map once a session). Both are off in the editor. Never read pixels one at a time from a full-map canvas, or draw it onto itself: both stall phones. Still slowest on first load: `waterBuild`, `groundPatches`, `cliffBuild`, `buildDepth`.
- The drawn island is also saved on the device (`js/tstore.js`, IndexedDB `kudos-ground`, about 2 MB): ground picture as PNG, water and depth grids gzipped. It is read back before `initWorld` (`TSTORE.load` in `loadMapData` / `goArea`) into `TERRAIN_MEMO` / `DIST_MEMO`, and saved about 4 s after a fresh draw. It is only used when the map text and a SHA-256 fingerprint of every script, `ASSET.img` picture and `assets/**.json` match, so any deploy redraws once. Off in the editor; `?nocache` skips it. Repeat loads: about 3.6 s to 1.2 s (about 20 s to 5 s at 6x CPU slowdown). If you add a new input to the ground drawing that isn't a script, an `ASSET.img` picture or an assets json, add it to `TSTORE.version`.
- `maps/island.bake` (2 MB, `tools/bake_island.py`, read by `TSTORE.baked`): the same record as the on-device save, shipped with the game; `TSTORE.load` tries the device first, then the bake. The fingerprint hashes file paths, not full URLs, so it matches across hosts. The download starts when `tstore.js` loads.
- Exact-output speedups (checked by hashing the ground, water grids and cliff pictures before and after): a spatial index for cliff shadows (`cliffRowFinder`), the ground shading loop, `chamferCapped` (skips 16 px blocks out of reach of a shore or cliff), the lip pass, and `buildDepth`'s inner loop. A fresh island build went from about 6 s to about 2.4 s on a fast machine.
- Minimap (`js/minimap.js`, `#hmini`, top right where the clock was; closed by default, a tap toggles `MINI.open`; drawn only while open): one pixel per tile, built once per map from `GRID` / `PIT` / cliff levels / buildings, with a 56-tile window redrawn every 150 ms. You are white, other players in your area are gold. Under it: the time and the online count (`NET.peers.size + 1`, hidden when offline).
- The action button is always shown; `#act.idle` fades it when there's nothing to do. Code that asks "is there something to do" checks `!idle`, not `show`.
- Zone messages (`zoneWatch`, dig.js): `nearZoneAt` names the nearest zone within 6 tiles on paths (message only: digging uses `digZoneAt`). `ZW.GAP` is 12 s between messages, `ZW.AGAIN` 60 s before the same zone is named again.
- `burst()` shifts each puff by `burstLift` (pit depth / cliff height; your own `elev` for puffs on you).
- Pit walls: `wallBands` draws one band per level.
- Open: Trenton saw himself stop well short of a cliff face, running north. Collision was checked against the map at ~7,800 spots (same as before tonight); location not yet found.
- Exhibit pieces (`EXHIBITS`, `ex: true`) go into the bag like any find (at 100%) and are put on show by the curator (`donate`, statue and monument pieces in order: `chainOf`). `exFound` (what the museum shows) is `S.don[id]`, not `found`. Old saves: `S.exBag` migration in `loadState` puts already-found pieces on show once, with their kudos.
- Wake (`drawWake`): laid along the way you actually came (`wk.pts`, a point per pixel, the last 90), so it bends when you turn; its length is `0.5 x speed`, its size scales with speed (`k`), and each pixel is drawn only where `wetAt` is true at its ground point.
- Brush game: the find darts at uneven times by uneven amounts (a quick second dart, often a feint, 1 in 4), with a small wobble between.
- Wet clothes: while wading, the darkening reaches exactly the waterline (`wh` in `drawEnt`, from `ME.sub`); out of the water it stays at the deepest point reached (`ME.wetH`) as it dries. The waterline follows the sprite's width on that row (`bodyRuns`: each leg, or one span at the hips). `wetOf` measures the band up from the sprite anchor (your feet), not the frame's lowest pixel, which moves 1–6 px between walk frames (worst on diagonals) and made the band flicker above the line. While wading the wet line is max(waterline, `ME.wetH`), and `wetH` sinks toward the current depth at `WET.drip` px/s, so wading shallower or walking out never makes the band jump.
- Joystick: the knob follows finger movement (instant turns), but speed is the larger of the knob's distance and the finger's distance from where it came down. Before, thumb drift after pushing past the rim slowed you.
- Menus have their own pixel size `HUD.wpx` (CSS `--wu`/`--bu`/`--cu`), separate from the HUD's `HUD.px` (`--ui`). Menu text is scaled by `--tx` (1.18) with an 11px floor.
- Dig: `NUDGE.window` is 2 s. Brush bar: gold progress, `#cbrush` beside the green, `#cgame.up` while holding.
- Chat is emotes and show-offs only; text chat isn't built. The Chat panel still says "coming soon".
- Ideas not started: a moderation or profanity filter for names, using `p.uid` on the server (account-bound names, find credit), rooms/invite codes, server-side checks of finds.
- Tip notes (`js/tips.js`, art from `tools/src/Tip_note.aseprite`: `assets/props/tip_floor.png` on the ground, `assets/ui/tip_note.png` opened): map objects `{k:'tip', x, y, id}` in `maps/island.json` (for now just one test note by the spawn, `offpath`; the other ten were removed). `id` picks the text from `TIPS`; a note placed in the editor ("Tip note") with no id gets the first tip not already placed. Press the action button beside one to open it; the text is written along the note's three ruled lines (`TIP.LINES`), wrapped by measuring with the real font, shrunk a little before it would need a second page (tap for the next page). Tips are one short sentence (1–2 lines, wrapped evenly). Unread notes glint; once read and closed, a note puffs away and is gone for good (`S.tipsRead`, saved). Drawn flat (`sy` 60 px up, so people stand on them).
- Boards by the spawn (`js/boards.js`, art `tools/src/Boards.aseprite` → `assets/props/board_task.png`, `board_lead.png`, `board_chalk.png`): map objects `{k:'board', v}` at the plaza's north edge (x 1716 / 1752 / 1788, y 1330), solid along their legs. Task board: `UI.openTasks`, Daily/Weekly tabs with `JR_TASKS` and `jrTrack` from journal.js (salvage tasks hidden while `SALVAGE_ON` is false). Leaderboard: `UI.openLeaders`, tabs Level / Kudos / Finds (different items found); top ten plus your own place. Chalkboard: scenery for now.
  - Leaderboard data: the game sends `stat {pid, xp, ku, fi}` on welcome and every 20 s when changed (`S.pid` is a guest's device id; signed-in players are keyed by account). The server keeps one entry each in DO storage `lb` (max 2000, oldest drop first, saved at most every 15 s and on disconnect) and answers `lb` with `{n, top, me}`. **The server change needs deploying** (`cd server && ... npx wrangler deploy`, see Hosting); until then the board says the rankings couldn't be reached. Totals come from the client, so they can be faked.
- Tasks & achievements (`js/tasks.js`; plan and numbers in the "Tasks & Achievements" doc): 3 daily tasks (picked per player from the day), 5 weekly (picked from the week number, so shared; always "Dedicated Digger" and "Zone of the Week", the zone rotating through `ZONE_ROT`, a tier 1 zone if locked). Reset at midnight America/Chicago (device clock read in that zone; Mondays for weekly). Rewards: coins + the same XP, once (`S.tk.day/week` keep each task's progress and `done`), plus `TASK_BONUS` for a whole set. Counting: `TASKS.ev('dig'|'find'|'brush'|'sell'|'donate')` from `recordFind`/`failCatch`/`winCatch` (dig.js), shop.js sells, tutorial.js `donate`. New lifetime counters: `S.stats.z` (digs per zone), `brushed`, `q90`, `sold`.
  - Achievements: `ACH` (43), each with rank points; `S.ach` remembers the earned ones (existing players are credited once, in one notice). `RANKS` (Beginner … Grandmaster) by points. Over each name: a square in the rank's colour (`rankCol`: green lowest to red highest), the name, then "Lv.N"; other players see yours (`look.rk` and `look.lv` sent with your look, no server change). Achievements window: Collection Log's "Awards" tab (`UI.openAch`). Notices queue in `TASKS.q` and show one at a time, never during a dig or brushing.
  - Not done yet: rewards are client-side (can be cheated), the leaderboard doesn't show titles (needs a server change), cosmetic rewards are placeholders ("coming soon").
- Chat (`js/chat.js`, server `chat`): the Chat window has a text box (Enter or Send). The server rate-limits (4 per 10 s, 1.2 s apart), filters, and sends it to everyone, the sender included. Messages naming you (`chatMentions`: your name, or it without its #number) are highlighted, with a sound and a "!" on the chat button. What someone says also shows in a small box over their head for 4.5 s.
- Word filter: `js/filter.js` (`wordCheck`), with an exact copy pasted into `server/src/index.js`: **keep the two in step**. Slurs (`WORDS.hate`) block the message; swearing (`WORDS.mask`) is starred out. Look-alike spellings, stretched letters and word endings are caught; `WORD_OK` lists innocent words it would otherwise hit.
- Unique names: the server keeps `names` in DO storage (lowercased name → owner: `u:<account>` or `g:<S.pid>`, the device id now sent in `hello`). Renaming (`UI.meDone`) asks `namechk` first. Joining or `look` with someone else's name (or a filtered one) gets a `rename` to a numbered name ("Trent#1234"), and the game tells the player to pick another.
- Equipment (`js/gear.js`, from the "Kudos Equipment Systems" brief, 7 Dec 2026). All numbers are placeholders, in `MATTOCKS`/`BRUSHES` (js/data.js) and `EQ_CFG`/`ATTACH`/`AUG_SLOTS` (js/gear.js).
  - Mattocks: Stone 6 s (open ground only) → Bronze 4.2 s (Meadows, Shores) → Steel 3.6 s (Cliffside, Wetlands) → Diamond 3 s (Deep Dig). Bought with coins at the **workbench** (`{"k":"bench"}` east of the stalls, `UI.openBench`). Each adds +5/10/15% (relative) to decorated/gilded odds. Zones open with the mattock alone (no kudos gates). Old saves (no `S.eqv`) move up a tier: Bronze→Bronze, Iron→Steel, Steel→Diamond; the Specialty Brush is gone (back to the plain brush, no refund).
  - Walkthrough: new players start with Stone; step 6 is now "upgrade to Bronze at the workbench" (30 coins).
  - Attachments are dug up, not bought (8 Dec): 1 dig in `ATT_DIG` (150) brings up a broken one your mattock can find (`attDig`); Matt at the Mattocks 'n More counter (or the equipment stall) fixes it for `ATT_FIX` coins, or buys a spare you already own for `ATT_SELL` (`attRepair`). The workbench window is Trenton's design (9 Dec, `tools/src/Mattock_upgrade.aseprite` → `tools/bench_export.py` → `assets/ui/bench/`, laid out in `UI.openBench`, js/gear.js): the mattock on the mat in its metal (head recoloured per tier in the export; grip shows with an attachment fitted, gem with an augment on), green button = attachments, blue = augments (attachments by default) in the 12 slots, the picked slot's line above them, the next mattock and its Upgrade button under them. 128 x 213, shrunk to fit short screens. Slot icons are 2-letter placeholders until there is art. Pottery, Weaponry, Fossil (no fossils exist yet) from Bronze; Jewelry, Ritual, Swift, Precision from Steel. Swapped free; 1 slot, 2 on Diamond. Group ones: +25% weight for that group, normalised.
  - Augments (workbench tab): crates (250) roll Swift Hands / Lucky Find / Gentle Hands (wider green zone; was "Steady Brush") / Haggler (sell price; was "Museum Patron") at 2/4/7% (60/30/10 odds). A new augment rolls its strength; pulling one you already have steps it up one strength (8 Dec, Trenton's pick); a duplicate of a Rare one gives nothing. Slots at 100/400/800 lifetime kudos.
  - Brushes (equipment stall, which no longer sells mattocks): Standard, Wide (1.35× zone), Precision (0.72× zone, up to 112% of potential), Automatic (brushes itself in 5 s, result as P = 0.55). Losing still loses the find.
  - `EQ.calc()` is the one place it all adds up (speed boosts are added, `EQ_CFG.speedStack`); used by the dig time, `rollTier`, `rollDig`'s group pick, the catch game, `finalPct` and `sellArt`. Settings → Data → Equipment numbers shows it all. Client-side, like the rest of the economy.
  - Not done: real icons (letters for now).
  - Tasks retuned for the slower digs (7 Dec): daily and weekly counts cut by about a fifth (e.g. dig 25→20, find 15→12, weekly dig 400→300). Zone achievements beyond Bronze pay more (Cliffside/Wetlands 4 pts, Deep 8, all 5 zones 8). New: Steel Yourself (3), Diamond Digger (8), Fully Augmented (6). 46 achievements, 259 points; Grandmaster now 240. The easy achievements pay mostly XP (`[coins, XP]` in `ACH`). Nothing counts toward tasks or achievements during the walkthrough; what it earned is credited in one notice when it ends.
- Town buildings, fences, signs, bridge (`js/buildings.js`, art exported by `tools/buildings_export.py` from tools/src/*.aseprite into assets/bldg/).
  - `{k:'bldg', v:'matt'|'bits'|'thrift'}`: Mattocks 'n More (counter = equipment window, the workbench stands inside), Bits 'n Bobs (counter = merchant), Kudo's Thrift (counter = wardrobe). Placed in the editor by the middle of the door at the ground line. Walk-in with no loading: inside, the roof and front fade (bldgTick) and the room shows (floor art, brick back wall, a front-wall stump with the doorway). Walls are solids all round except the door. The rooms are stand-ins until the real interior art comes. Mattocks' neon 'S flickers and the sign's mattock strikes (drawBldg).
  - Bits 'n Bobs and Kudo's Thrift use Trenton's real art (8 Dec): Bits: groups "General store"/"Interior" (frame 2); Thrift: groups "Thrift" (outside, frame 1; frame 2 is a misspelt sign, unused) / "Indoors". Walls, furniture and counter are the `solid` boxes in tools/buildings_export.py (GEO), or, if the .aseprite has a layer with "collision" in its name, that layer painted: any colour = solid, blue = the counter (where you talk to the shopkeeper). The exporter honours layer opacity and multiply blend (Thrift awning shade, Bits shelf shadow). Inside, the outside fades, the inside art shows, the front wall's strip fades in in front of you; no clouds or birds (BLDG_OUT), no hidden-behind outline, no rocks or decor inside (rebuildObjects). On the island in a row on the path: Bits (door 1590,968), Thrift (1730,968), Mattocks 'n More (1818,968; his mock room 8 Dec: groups "Outdoor gear"/"Indoors"; the counter, Matt and the workbench are game stand-ins drawn in it, `standin` in GEO). Land north of them was filled in (was sea). The stalls and the outdoor workbench are gone. No digging inside a building or against its walls (bldgAt).
  - The walkthrough's pointer falls back to a building's counter when there is no stall.
  - `{k:'fence', v:'h'|'h2'|'v'|'vopen'|'dd'|'ddopen'|'du'|'hgate'}`: ends snap to a nearby post when placed (fenceSnap); solid along the post-to-post line; 'hgate' swings open for anyone close (stand-in animation, no art for it open yet).
  - `{k:'sign', v:'one'|'two', text}`: press to read; text set in the editor's inspector.
  - Decking style 7 = "Bridge (new art)": two tiles deep, east-west. The three east-west bridges on the island use it; the north-south one keeps the old style.
- Sky life (`js/sky.js`, art tools/src/Birds.aseprite -> assets/props/birds.png via tools/birds_export.py): every 18-45 s a small bird (blue/red/tan) flies over alone at 45° south-west (its art) or south-east (flipped), or 3-6 ducks in a V; shadows on the ground below them. Cloud shadows drift across with the wind every 25-70 s. None indoors, in the editor or at night. Tuning in `SKY_CFG`.
- Accounts / cloud save (js/auth.js), fixed 7 Dec: the save now remembers its account (`S.uid`). `AUTH.sync` runs on sign-in AND on every start while signed in: same account on two devices → the one played longer wins; a guest's progress at sign-in → the account's unless the player chooses (confirm); another account's save → that account's cloud save (or a fresh start). Nothing is pushed before that check (`AUTH.ready`). Switching to the cloud save sets `SAVE_LOCK` so the reload can't write the old save back or push it up (that was the bug: the page's pagehide save put the new phone's fresh save back, and could push it over the cloud). Tested with a mocked Supabase (scripts/authtest.py in the work folder). Logging out (8 Dec) saves to the account, then resets this device to a new game (AUTH.adopt(null)): a logged-out game used to keep playing your save as a guest, the island renamed it (Trent → Trent#9129), and that came back on the next login. Same account on two devices at once (8 Dec): `S.rev` goes up with each cloud save; before pushing, the device checks the cloud's rev and, if another device saved since (`AUTH.base`), loads that save instead of writing over it. Pushes every 10 s when changed, and on blur/hide. Logout judges success by the push's own answer (play time changes S while it runs, which made it always say it couldn't save). Open item: swap the per-frame canvas size check (js/game.js loop) for a ResizeObserver some time.
- One session per player (8 Dec): on 'hello' the island server closes any other socket with the same key (account u:uid, or guest g:pid) and sends it 'kicked'. That window shows "You are playing somewhere else" with "Play here instead" (reload), stops saving (SAVE_LOCK, AUTH.ready off) and doesn't reconnect (js/net.js NET.kickedOut). Needs the server deployed.

### Collisions in the editor (8 Dec)
- Editor tool **Collisions** (js/editcoll.js; data in js/collide.js). Red = every solid now.
  - **Objects**: click a thing; its boxes show yellow (other copies faintly). Drag to move, drag an edge/corner to resize, Add/Delete box, Reset = back to the game's own. Saved per kind (`k:variant`, e.g. `bldg:thrift`, `mprop:case_tall`) in **maps/colliders.json**, relative to the object's x,y; applies to every copy on every map (`collApply`, called per object in rebuildObjects). A building selected shows its inside.
  - **Block area / Free area**: rectangles stored in the map file (`block`, `free`). Block = solid; free = the ground, water and the museum's tile walls don't stop you there (solids still do).
  - "Save to project" writes both (server.py now accepts maps/colliders.json and maps of any size: it used to reject anything not 64 tiles tall, so saving the 200-tile island always fell back to a download). Unsaved collider edits sit in localStorage (`littledig.coll.draft`) and are used by "Play this map".
- Colliders can be boxes `[x,y,w,h]`, round boxes `[x,y,w,h,1]` (the oval inside) or lassoed polygons `{p:[[x,y],...]}`; Round and Lasso buttons in the Collisions tool; blockedAt asks collShapeHit for the round and lassoed ones.
- Duplicate players: the game pings every 20 s; the server (setWebSocketAutoResponse + an alarm every 30 s) drops connections quiet for 75 s. The game also shows only one person per name (the one that moved last). Server deployed 8 Dec (with the one-session kick and the spaced-word filter).
- Bridges (decking style 7): both rails are solid now (bridgeObjs); you get on and off only at the ends.

## Bug reports and Discord (2026-12-09)
- Settings > Feedback > Report a bug opens bug.html with the build, device, stats and position in the # part of the link. The form posts to the Worker's /bug route, which posts a new thread in Discord's #bug-tracker forum through the BUG_WEBHOOK secret (optional BUG_TAGS: {"Crash":"<tag id>",...}). No Discord account needed. 5 reports per person per 10 minutes, screenshot up to 8 MB, text goes through the word filter.
- DISCORD_URL (js/data.js) is a never-expiring invite that gives the Player role. Shown as the round Discord button bottom left (#dchip: `btn_discord.png`, Option 1 of the Discord btn group in tools/src/UI.aseprite, cut by tools/ui_export.py), a Settings row, and a "Join the community!" card (#dnudge, the game's cream box and pill buttons) once a session 2.5 min in (later if a window is open, a dig is on or the walkthrough is running), until the player opens it (S.discord).
- Suggest an idea (Settings > Feedback) opens suggest.html (a copy of bug.html with other questions); it posts to the Worker's /suggest route, which sends a plain message to #suggestions through the SUGGEST_WEBHOOK secret. Players can also just post in #suggestions and #bug-tracker on Discord themselves.

## Watch: canvas memory on iPhones (2026-12-09)
- The game holds about 96 MB of canvas memory on a phone; 80 MB of it is two full-island 3200x3200 canvases: W.terrain (the ground, js/world.js) and the cliff-edge layer drawn over the water (js/water.js `over`). iOS caps canvas memory per page and new canvases come out blank past it (likely cause of the missing action-button icon on a returning player's phone; the button now loads its PNGs directly).
- If anything else goes blank on phones: split those two into tiles kept only near the player, or drop the water `over` layer and draw the cliff edges another way. Trenton agreed to wait until it is a real problem.

## Shop animations (10 Dec)
- Trenton draws them as frames in the shop's own file (tools/src/Bits_nbobs.aseprite, Mattocks_and_more.aseprite, Kudos_thrifts.aseprite). `frames` says how many of the file's frames an animation uses (the thrift's cat clock 4, plant 3, owner 2, bench sitter 4; its clock all 8). Thrift: the clock ticks a step a second, the cat clock two a second, the owner loops his 2 frames at 300 ms and the bench sitter his 4 at 200 ms, the pot plant sways when someone brushes past (bldgTick). In tools/buildings_export.py GEO: `moving` maps a layer name to an animation key; its frames go side by side in `<shop>_parts.png` (part entry: [x, y, w, h, atlas x, frames, key]). `rest` adds a last frame with whatever moves taken out (the coffee with no steam). `outside` keys are drawn from the street too (Mattocks' pipe smoke). `left` pins the picture's left edge so colliders don't shift. Layers are named, not numbered (anim, glow, moving).
- js/buildings.js `roomFrame`: Bits looks about (steps through the poses between, holds), steam puffs every 3-8 s, Bob peeks fast when someone walks in (BOB_PEEK; not retriggered mid-peek), Mattocks' furnace + smoke run together at 200 ms in bursts of 2-5 puffs with 2-5 s pauses (furnace still, smoke gone: a rest frame), the lamp flickers in 100 ms steps now and then, Matt turns through his frames to a random one and holds (like Bits).
- Mattocks' sign mattock "down" frame (Layer 46 (2)) is empty in the 10 Dec file: the export kept the old matt_mB.png.

## Holes (10 Dec)
- Trenton's art: tools/src/Holes.aseprite -> `python3 tools/holes_export.py` -> assets/tiles/holes.png (row 0: 4 frames of a hole opening, 16x16; row 1: 8x8 corners, TL TR BL BR x 7 kinds).
- js/dig.js `drawHoleAt`: each finished hole joins the holes beside, above and below it (same elevation) like an autotile; a corner's kind comes from its two side neighbours and the diagonal (`vd`/`hd`: an L's inside curve reaching into it). Corners the file has no example of are mirrored left/right only. `drawHoleOpening`: frames 1-4 by dig progress (frame 1 for someone else's dig starting).
- Filling in: a hole's last HOLE_FILL (4) s play the opening frames backwards, a frame a second, and it stops joining its neighbours (`holeFill`); no fade.
- A bush, flower or pebble standing on a dug tile is gone until the hole refills (`decorDug`, js/dig.js; a bush comes back with a few leaves).
- The thrift's cat clock is split (GEO `cut`): its top (eyes) steps once a second, the tail twice.

## Big community find (T-Rex season) — js/bigfind.js
- About once an hour (BIG.every ±20%; first chance 10–40 min in) your next dig turns up a corner of a T-Rex piece: "!" plus a first-time banner. The other 3 spots of a 2x2 block are marked; dig them (+1 bone fragment each). Big holes don't refill while the find is there and come back after a reload.
- Uncovered: press at it to work it (dig animation, no minigame), +1–2 fragments a go (S.frag). After BIG.work (12) goes the piece goes to S.bigS.carry and the holes refill.
- Curator: carried pieces are turned in first (UI.openTalk is wrapped) → S.bigS.given; the community window's season bar (SEASON in hud.js) reads that %.
- Art: tools/src/Community_find.aseprite → tools/bones_export.py → assets/props/bones.png (6 pieces, 32x32, laid in the quad hole).
- Test: add ?big to the address to make every dig a big find (works any time after the walkthrough's scripted digs; a toast says it's on, and a dig that can't be one says why). On iPhone, Safari and the home-screen app keep separate saves.
- Local only for now: the bone, fragments and season % aren't shared with other players yet. Fragments have nothing to spend on yet.

## Google / Apple sign-in (js/auth.js)
- "Continue with Google" in Settings > Account sends you to Supabase's /auth/v1/authorize?provider=google; you come back with the session in the address (AUTH.fromLink), then the usual cloud-save check runs. Errors come back the same way and show in the form.
- Setup (Trenton): Google Cloud console > APIs & Services > Credentials > OAuth client ID (Web). Authorized redirect URI: https://fdlkvjxsxconlmgtonee.supabase.co/auth/v1/callback. Paste the client ID and secret into Supabase > Authentication > Providers > Google, and switch it on.
  Supabase > Authentication > URL Configuration: Site URL https://kudoskeepdigging.com, and add it, https://www.kudoskeepdigging.com, the old Netlify address and http://localhost:5173 to Redirect URLs.
- Apple: same idea (Supabase > Providers > Apple, with a Services ID and key from the Apple Developer site); then add a "Continue with Apple" button like Google's (OAUTH already lists apple).

## One active game per account, and the away timer (js/net.js, server/src/index.js)
- A signed-in account can only be played on one device at a time. A second device gets "Your account is in use" while the first is active: it frees up when the first logs out, or goes NET_AFK (60 s) without input. The same device (localStorage 'littledig.dev', not in the save) just takes over, as before.
- No input for 60 s (digging counts) → "You are away": the game leaves the island (still signed in, no more saving) and "Keep playing" reloads it, which loads the newest save.
- Needs the server deploy to take effect (the server sends 'inuse'; the game sends 'act' when you touch it).

## Balance pass (10 Dec) — tuned with a playtest simulation (an efficient bot playing the real dig/sell/donate code)
- **Zone item lists** (maps/island.json, editable in the editor): Meadows = everyday pottery, Shores = trade goods, Cliffside = weapons, Wetlands = ritual, Deep Dig = treasures. Every artifact is in at least one zone. A dig picks the rarity first (by the zone's tier), then one of the zone's own items of that rarity.
- **Rarity by tier** (ART_W, js/dig.js): tier 1 zones 66/32/2 (rares were 12%), tier 2 44/40/16, tier 3 30/40/30.
- **Mattocks:** Stone, Bronze 30, Steel 2,500, **Gold 8,000 (new, opens the Deep Dig)**, Diamond 20,000 (was 25,000). Old saves: a Diamond Mattock (old number 3) is moved to number 4 (S.mv5).
- **XP curve** (XP_NEED, js/hud.js): 400 + 60 L^1.55, for a player who keeps a x4-5 streak. Average player: level 10 ~1 h, 20 ~5 h, 30 ~13 h, 40 ~27 h.
- **Augment slots** at 100 / 400 / 550 lifetime kudos (the third was 800).
- **Tasks pay gems** (taskGems: c / 25, at least 1) and c x 10 XP.
- **Leaderboard:** This Week (gained since Monday, Texas time) and All Time; tabs Level, Kudos, Finds, Fragments (S.fragAll). Needs the server deploy.
- **Fossil Fran** (js/bigfind.js FRAG_SHOP): placeholder fragment shop by the curator, shows the coming rewards.
- Simulated (average player): Steel 1.4 h, Gold 4.3 h, Diamond ~10 h; museum complete ~4.7 h (was 2 h); ~3,700 coins/h.

## Coming soon (Trenton's list, 10 Dec)
Quality stars on museum cases (1/2/3 at 50/75/95%: art coming) · T-Rex exhibit and a new set each season · level rewards every 5 levels · clothes/cosmetics (mostly gems) · wishing well (community coin project) · dowsing rod · shortcut caverns between zones · fragment shop rewards (T-Rex hat, fossil pets, dino mattock skins) · fossils with the seasonal event.
Back pocket: museum ranks/titles and plaques · gilded collection rewards · expeditions/new islands from community projects.
Decided against: separate museum spots per tier · player camp/house · fossil replicas · speeding up the T-Rex with fragments.

## Quality stars on museum cases
- Art: tools/src/Museum_inside_expanded.aseprite (layers 'Stars 1', 'Stars 1x2', 'Empty stars ix2') → `python3 tools/stars_export.py` → assets/museum/stars.png (row 0 small drawer, row 1 wide drawer; column = stars lit 0..3).
- js/museum.js caseStars(): 1 star at 50% intact, 2 at 75%, 3 at 95%. A 1x1 shows its piece; 2x1 and 2x2 cases: each drawer shows the best piece standing above it (a centred single piece lights both). Decorative cases with no item show nothing.

## Season T-Rex in the community window
- Art: tools/src/Journal.aseprite group 'T-rex' → `python3 tools/trex_export.py` → assets/ui/trex.png + trex_map.png (30 bits in a shuffled order).
- The Seasonal tab shows the skeleton greyed out; bits fill in with colour as the bar fills (js/bigfind.js trexPic).
- A big find now gives a *fragment* (Skull/Arm/Leg/Tail Fragment). BIGS.goal = 200 fragments for the whole island (aim: 2-3 weeks; tune it).
- The count is island-wide: client sends 'bigturn' {id, k} at the curator, server keeps `seas` {id, n, g} and broadcasts 'seas'. Offline it falls back to your own count.

## iPhone app + Sign in with Apple (10 Dec)
- app/: Capacitor 9 shell (bundle com.kudoskeepdigging.app) that loads https://kudoskeepdigging.com, so site pushes update the app. See app/README.md.
- js/app.js: in the app, Google/Apple sign-in opens in a Safari sheet and comes back via com.kudoskeepdigging.app://auth; vib() uses Haptics.
- Account panel: Google + Apple buttons. Supabase: Apple provider (Services ID com.kudoskeepdigging.web + secret JWT, renew every 6 months) and redirect URL com.kudoskeepdigging.app://auth.

## New augments (10 Dec)
- Scholar (+XP from finds), Second Look (2x% chance per find of a coin pouch, 1 in 10 a gem), Keen Eye (finds a few % more intact). js/gear.js AUGS; hooks in js/dig.js (finalPct, recordFind). Icons still letters: Sc, SL, KE.

## Workbench art (10 Dec)
- tools/src/Mattock_upgrade.aseprite updated: `python3 tools/bench_export.py` (shadow, handle, grip handle, gem + gem shadow), then `python3 tools/gear_icons_export.py` (tools/src/Itemtest.aseprite → assets/ui/gear/ att_*, aug_*, shop_* icons, and recoloured wrap_<attachment>.png / gem_<augment>.png).
- The mattock on the mat: no grip and no gem by default; the fitted attachment shows as the grip in its colours (two fitted: blended), the first augment on shows as the gem in its colours. Slots show the icons; ones not unlocked yet are dark silhouettes like the collection log.
- shop_* icons (lunchbox, thermos, coffee, lunch, backpack, headlamp, explorer hat, gloves, boots) are exported but not used yet.

## Players: inspect, friends, mute/block/report (11 Dec) — js/friends.js
- Tap another player: their card (look in a little meadow scene, name ribbon, level, finds, museum donations, kudos, fragments, digging since). Buttons: Add friend / Asked / Accept / Friends ✓, Mute, Block, Report (Rude chat / Bad name / Cheating).
- Tap the players-online count by the clock: the friends list (requests, friends online/offline and where, blocked players to unblock).
- Server (needs deploying): 'inspect', 'freq', 'facc', 'fon', 'report'; pub() adds fk (friendKey: a hash of the account/guest key); 'stat' also stores dn, lv, sn.
- Reports go to REPORT_WEBHOOK (a Cloudflare secret: a Discord webhook for a mods channel) if set, else a thread in the bug-report forum (BUG_WEBHOOK). One report a minute a player.
- Save: S.since, S.friends, S.muted, S.blocked ({ fk: name }). Muted: no chat or emotes from them. Blocked: muted and not drawn; their requests ignored.

## Shops: shopkeeper talk, scrolling lists, museum-needed finds (11 Dec) — js/shop.js
- UI.listWin: rows scroll (shops show 4: LIST_SHOPS), no more pages; o.talk puts a bordered talk box at the top (face, name, line; tap for the next line: 'talknext').
- KEEPERS (Bits, Bob, Market Stall; Matt at Equipment, Kudo at the Wardrobe, Fossil Fran, the Curator): a line of the day, more on tap; Bits reacts to what you sell (keeperReact: rarer, gilded, decorated, very clean or battered). Faces are stand-ins cut from the player art until portraits are drawn (KEEPERS[x].face could point at a png).
- Finds the museum still needs: highlighted, "Museum needs this!", listed first, and selling one takes a second tap ("Sell?").

## Gates, ropes, express collectors (11 Dec)
- **Gates** (js/gates.js): fence pieces that touch make a line; each line belongs to the zone beyond it (a line: the first zone past it, away from the spawn; a single barricade: the side its bridge deck is on). Set by hand with the editor's fence "Opens with" (map `lock`: a zone id or 'none').
  While the zone is shut: the line is solid, its open ends run on unseen into the shallows, and the zone itself can't be walked or waded into (nor the bridge deck past a barricade). It opens with the zone (zoneOpen: the mattock, plus the zone's `lvl` if set): the fences go in a puff of dust, one note per zone. An empty signpost by a gate says what it needs.
- **Ropes** (rope pieces round the dig sites): solid along post to post, only for someone up on the ground (ROPE_LINE in world.js; skipped when you're down in a pit).
- **Express collectors** (js/express.js): the yellow, pink and blue stalls (k shop/gear/ward) out in the zones. Goldie, Rosie, Skye send your finds to the museum for EXPRESS_CUT (60%) of the coins, kudos and XP.
- Stalls, signs and tip notes on a cliff top are drawn on it (cliffLift). tools/scatter.py keeps scenery off decks and away from fences, ropes, signs and notes.
- **Townsfolk art** (js/npcart.js, tools/npc_export.py from tools/src/Characters.aseprite): Speedy Sam (replaces the express stalls: he stands where they were, turns round now and then), the curator, Fossil Fran. Frames at 0.3 s, in spurts with rests of 2-6 s. Their talk-box faces come from the same art.
- **Pets** (js/pets.js): Bones follows its player (walks w/e/s/n, idles in spurts). For now only the player named Trent (PET_OF), seen by everyone, worked out from the name. Art: 'Bones *' layers in Characters.aseprite -> assets/chars/pet_bones.png.
- No tree stands on a building or with its crown over one (scatter.py on_bldg, and at load in rebuildObjects).
- **Tasks are claimed at the Task Board**: finishing one says "Task complete: … Claim your reward at the Task Board" (t.ready); the board shows a bobbing "!" while anything waits; Claim pays the gems and XP; the all-done bonus is claimed from the window's foot (set.bonusReady). Old saves' done tasks were already paid.
- **Dialogue with replies** (js/dialog.js): after a keeper's line of the day you pick a reply (up to 3 buttons in the talk box); TREES[who] = node -> { say, opts: [[label, next]] }, 'back' returns to the first replies, 'bye' closes a chat-only window (Remy). Bits, Bob, Matt, Kudo, Remy, Fran, the curator and Sam have trees.
- **Season exhibit in the museum** (js/season.js, tools/season_export.py from the 'Seasonal exhibit' layers of tools/src/Museum_inside_expanded.aseprite): the stand north of the entrance hall (map object k:'season' in maps/museum.json), the T-Rex in 8 steps and the stand's bar, both from bigPct() (the community panel's count). Press at it for the count.

## Achievement trophy + talking heads
- tools/src/UI.aseprite layer "Achievment icon" -> assets/ui/hud/ic_ach.png (tools/ui_export.py). Used for: the Collection Log's trophy button in its title row (opens the achievements; no longer a tab), the Achievements window title,
  each achievement row (gold when earned, grey when not), and achievement notices (TASKS.q lines starting "Achievement").
- Talk-box faces (js/express.js faceCut): each townsfolk's most head-on frame, head centred. KEEPERS.X.part = [building, part tag, frame, dy] from that shop's parts atlas
  (Matt 1, Bits 0, Remy 1; frames are w+1 apart in the atlas). Bob: assets/chars/face_bob.png, cut from the room as drawn (peek frame 3, behind the hanging lamp) by tools/face_export.py; Sam/Fran/Curator use k.artFr 1 of assets/chars. Kudo has no sprite of his own yet (still the generated one).

## Big dig: dig together (11 Dec)
- 2.5 min (BIG.life 150 / server BIG_LIFE). No corner spots: the 2x2 is open from the start; anyone digs at it, every go gives fragments.
- "Uncovered" bar: BIG.need = 180 seconds of digging. The server credits each player the seconds since their last go (max 2.5) / sqrt(players digging in the last 4 s),
  so N diggers fill it sqrt(N)x as fast: 1 alone tops out ~83% (never), 2 ~2:07, 3 ~1:44, 5 ~1:21, 20 ~0:39. Tune BIG_NEED / BIG.need together.
- Uncovered: ends 5 s later; finder gets the piece (curator -> season), everyone who dug gets +5 fragments and S.bigWins (achievements Many Hands 1, Dig Crew 10).
  Not uncovered: sinks back, you keep your fragments. Bone squares show 1 -> 4 as it fills; a small bar floats over it; the HUD pill shows time and %.
- Needs the new server/src/index.js deployed ('bigwork'); on an old server only your own share counts.
## Pets for fragments / HUD
- PET_INFO (js/pets.js): Bones, 10 fragments (testing price), bought at Fossil Fran's Fragment Shop; S.pets owned, S.petOut out (Send home / Bring out). Goes to others in netLook.pet.
  (The old "player named Trent" rule is gone.)
- Bone fragments show in the stats panel after kudos. Collection Log: an "Achievements ›" bar along the bottom (a grid row fewer), no trophy button.
- Bob's face: face_export.py draws only Bob + the lamp (parts 12, 14) on the talk box green.
## Sign-in fixes (11 Dec)
- Closing the Google/Apple sheet without signing in left AUTH.busy on (all buttons grey): AUTH.oauthBack clears it (app: Browser 'browserFinished'; web: pageshow / visibility).
- "Your account is in use" has "Play logged out": AUTH.guestHere drops this device's session without pushing its save or calling the server log-out (that would end the
  other device's session too), then starts a guest game.
- Fossil Fran (FRAG_SHOP) moved beside the season exhibit: (606, 322) in the museum's north room.
- Season exhibit moved back to the room's back wall (museum.json y 188, as in Museum_inside_expanded.aseprite); Fran (606, 282). SEASON_TEST = 0.55 in js/bigfind.js forces the T-Rex to 55% everywhere for testing: set null for the real count.
- Shores zone lvl 5 (maps/island.json): its gates need level 5 as well as the Bronze Mattock (gateIsOpen); signs and the bump toast say 'level 5'.
- Mattocks need a level as well as coins (MATTOCKS lv): Bronze none (walkthrough), Steel lv 10 / 2,000, Gold lv 20 / 6,000, Diamond lv 30 / 12,000 (testing). The workbench button shows 'Lv N' until then.
- Zones (island.json): Shores Bronze lv 5, Wetlands Steel lv 10, Cliffside Gold lv 20 (was Steel), Deep Gold lv 20. Diamond opens no zone yet: 2 attachment slots, +1 augment slot, catch green x1.15 (cap 0.46). Matt's lines updated.
- (later 11 Dec) Gates open with the zone's LEVEL alone (gateIsOpen); digging there still needs its mattock (spotOpen / zone tier). zoneNeeds(z) = mattock + level.
  Diamond: no extra augment slot after all (augments: kudos only); it keeps 2 attachment slots and the wider catch green.
- Attachments belong to zones (ATTACH zone): Meadows Pottery; Shores Weaponry; Wetlands Jewelry, Swift; Cliffside Precision; Deep Fossil, Ritual.
  1 in ATT_DIG (90, was 150 anywhere) digs in that zone; ones you don't have come up 3x as often. The workbench says where each turns up.
- Permanent exhibits belong to zones (ZONE_EXHIBIT in js/data.js): Meadows Vases, Shores Statue, Wetlands Monument, Deep Ritual site; Cliffside none yet.
  Off-zone ground turns up no exhibit pieces. The Collection Log says the zone.
- (later) ZONE_EXHIBIT now: Meadows Monument, Wetlands Vases, Shores Ritual site, Cliffside Statue, Deep "Deep Dig exhibit" = PLACEHOLDER copy of the Monument
  (ex_deep_base/middle/top, Monument art; EX_ALIAS borrows the Monument's picture in the community window; no stand in the museum yet).
- Blank signs fill themselves in (js/gates.js signDir): by a gate, its level and the zone's mattock; else directions found by walking the paths
  (where the path leaves 5 tiles round the sign): arrow_l/arrow_r name what lies that way, plain signs the nearest 3 places with compass words.
  Places: dig zones (not the Shores, not the sign's own zone), Town (the well), Museum. Text typed in the editor always wins.
- tools/pace_sim.py: pacing simulation (a bot plays the real dig/find/donate/sell/level code; casual/average/keen). Optional 2nd arg tries other level gates. Results 11 Dec: levels gate everything, coins pile up (see chat).
## Pacing changes + wishing well (11 Dec evening)
- Level gates lowered after the simulation: Steel lv 8, Gold lv 15, Diamond lv 25 (MATTOCKS lv); zones Wetlands 8, Cliffside 15, Deep 15 (Shores 5).
- PLAYTEST_XP = 1.5 (js/well.js): all XP x1.5 for the playtest. Set 1 afterwards.
- Wishing well (js/well.js): toss 100 / 1k / 10k coins, +20 XP per 100 (x boosts). Island pot (server 'wish', WISH_GOAL 50,000, +25% per wish).
  Full: everyone +25% XP for 24 h (HUD pill), contributors +3 gems (on their next visit if away). Achievement Wishful Thinking (10,000 tossed). Needs the server deploy.
- Sim with all of it (average player, tossing spare coins): level 5 0.26 h, Steel 1.4 h, Gold 4 h, Diamond 11.5 h; coins and levels now arrive together.
- (later) The well is a single press: 1 coin, no window, a 'Plink! Wish k: n / goal' floater (WISH.gap 0.35 s; server 250 ms). First wish 1,000 coins (+25% each). XP-for-coins and the toss window are gone. Achievement: 100 coins tossed.
- Indoors (js/light.js): the building you're in is cut out of the night tint (INDOOR), so shops are lit at night; Bits 'n Bobs' tube flickers (flickerK: stutters, brown-outs, a rare near-blackout).
- Kudo's talk face: Characters.aseprite layer 'Kudo )', middle frame (facing you) -> assets/chars/kudo_front.png (npc_export.py), KEEPERS.Kudo.img. Clog Achievements bar back at the bottom, as wide as the frame (x 7, pw).
- Indoor light: cut to the room's own outline (inside art + front wall, solid pixels; indoorMask), so no lit grass rim; at night the room gets a warm tint (INDOOR_TINT, scaled by darkness). Bits' flicker is ~35% as strong by day.
- Bits' talk face: Characters.aseprite layer 'Bits' (straight on) -> assets/chars/bits_front.png (npc_export.py FRONTS). Fixed a mid-line // in js/express.js that had switched off Remy's face (and would have Bits'). Front faces preload at start.
