# Blocky Obby Online

Public multiplayer: anyone with your site's URL can play together, no account needed.
Files: `server.js`, `package.json`, `index.html` (keep all three in the repo root).

## Deploy from a phone (Render, free tier)
1. Make a free account at github.com (use the browser). Tap **+ > New repository**, name it `blocky-obby`.
2. In the repo tap **Add file > Upload files**, choose the 3 files (unzip the download first with the Files app), then **Commit**.
3. Make a free account at render.com. Tap **New > Web Service**, connect GitHub, pick `blocky-obby`.
4. Settings: Runtime **Node**, Build command `npm install`, Start command `npm start`, Instance type **Free**. Tap **Deploy**.
5. When it says Live, open the `https://....onrender.com` URL on any phone and share it.

Notes: free instances sleep after idle time, so the first load can take about a minute. Check Render's current free-tier terms.
Railway and Fly.io work too: any host that runs Node and supports WebSockets.

## Run on your own computer
`npm install` then `npm start`, open http://localhost:3000 (other devices on your Wi-Fi: http://YOUR-IP:3000).

## How it works
One room per level (max 30 players each). The server only relays positions (name, color, x/y/z); there are no accounts or chat.
