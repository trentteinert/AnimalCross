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
- **Game:** Netlify, https://gregarious-custard-0b6225.netlify.app (`netlify.toml`, publishes the repo root).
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
  - Attachments (workbench tab): Pottery, Weaponry, Fossil (no fossils exist yet) from Bronze; Jewelry, Ritual, Swift, Precision from Steel. Bought once, swapped free; 1 slot, 2 on Diamond. Group ones: +25% weight for that group, normalised.
  - Augments (workbench tab): crates (250) roll Swift Hands / Lucky Find / Gentle Hands (wider green zone; was "Steady Brush") / Haggler (sell price; was "Museum Patron") at 2/4/7% (60/30/10 odds). Only the strongest of each is kept (a weaker duplicate gives nothing yet). Slots at 100/400/800 lifetime kudos.
  - Brushes (equipment stall, which no longer sells mattocks): Standard, Wide (1.35× zone), Precision (0.72× zone, up to 112% of potential), Automatic (brushes itself in 5 s, result as P = 0.55). Losing still loses the find.
  - `EQ.calc()` is the one place it all adds up (speed boosts are added, `EQ_CFG.speedStack`); used by the dig time, `rollTier`, `rollDig`'s group pick, the catch game, `finalPct` and `sellArt`. Settings → Data → Equipment numbers shows it all. Client-side, like the rest of the economy.
  - Not done: real icons (letters for now), dup-augment compensation.
  - Tasks retuned for the slower digs (7 Dec): daily and weekly counts cut by about a fifth (e.g. dig 25→20, find 15→12, weekly dig 400→300). Zone achievements beyond Bronze pay more (Cliffside/Wetlands 4 pts, Deep 8, all 5 zones 8). New: Steel Yourself (3), Diamond Digger (8), Fully Augmented (6). 46 achievements, 259 points; Grandmaster now 240. The easy achievements pay mostly XP (`[coins, XP]` in `ACH`). Nothing counts toward tasks or achievements during the walkthrough; what it earned is credited in one notice when it ends.
