# STATUS — `senkrov/site` (`senkrov.com`)

_Last updated: 2026-12-31_

## Goal
Serve **nev senkrov's** bare-bones, zero-dependency personal homepage and live flagship project showcase at `senkrov.com` (featuring **sanctum** at `https://sanctum.senkrov.com`, **trade frontier** at `https://tf.senkrov.com`, **sand is cool** at `https://sand.senkrov.com`, **arcade** at `https://arcade.senkrov.com`, and **learn** at `https://learn.senkrov.com`).

## Current Status
- **Homepage (`/`):** `#060606` obsidian canvas with WebGL nanobot swarm that opens scattered across the viewport, then assembles 10 3D geometric/floral idle formations, with fluid hydrodynamic cursor bow-wave & eddies, `nev senkrov` wordmark, and dedicated 3D nanobot dioramas on hover for the 5-project right-rail showcase (`sanctum`, `trade frontier`, `sand is cool`, `arcade`, `learn`).

## Tech Stack
- **Frontend:** Plain HTML5, CSS3, and Vanilla ES Modules (`public/index.html`, `public/styles.css`, `public/js/app.js`; zero dependencies, zero build step).
- **Edge Hosting:** Cloudflare Workers Static Assets + `worker.js`, deployed via GitHub Actions (`.github/workflows/cloudflare-deploy.yml`, `cloudflare/wrangler-action@v4`) on push to `master`.
