# Little Dig multiplayer server

A Cloudflare Worker with one Durable Object per island (`src/index.js`). It passes on where everyone is, their emotes and show-offs,
and decides the dig spots: one digger per spot, and a dug hole stays dug (for everyone) until it refills.

## Run it locally
    cd server && npm install && npm run dev
The game on `localhost` connects to `ws://127.0.0.1:8787/island/main` by itself. Open two browser windows to see each other.

## Deploy
    cd server && npx wrangler login      # once, opens Cloudflare in the browser
    npx wrangler deploy
Wrangler prints the address, e.g. `https://littledig-server.<you>.workers.dev`. Put it in `NET_SERVER` in `js/data.js` as `wss://...`
and push: the Netlify site then connects to it. To keep other sites from joining, set the game's address as an allowed origin:
    npx wrangler secret put ORIGINS      # e.g. https://your-site.netlify.app
