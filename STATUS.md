# STATUS — `senkrov/site` (`senkrov.com`)

_Last updated: 2026-12-24_

## Goal
Serve **nev senkrov's** fast, zero-dependency personal homepage and live flagship project showcase at `senkrov.com` (featuring **arcade** at `https://arcade.senkrov.com`, **sand is cool** at `https://sand.senkrov.com`, **trade frontier** at `https://tf.senkrov.com`, and **blood crescent** at `https://bc.senkrov.com`), while keeping in-development `/tv` Looney Tunes Theater strictly gated to local/Tailscale previews.

## Current Status
Debloated production tree flattened into `public/` on `oside-omarchy` (`/home/nev/projects/site`, SHA-256 `master` repository; pre-debloat archive preserved at `/home/nev/archive/on-hold/site-pre-debloat-2026-12-23.tar.gz`).
- **Production surface (`/`):** WebGL nanobot swarm with 10 3D geometric/floral idle formations, fluid hydrodynamic cursor bow-wave & eddies, and dedicated 3D nanobot dioramas on hover for the 4-project right-rail staircase: `arcade` (3D upright retro arcade cabinet), `sand is cool` (kinetic falling-sand automaton), `trade frontier` (3D frontier town), and `blood crescent` (3D eclipsed crescent moon & katana parry ritual arena). Zero links to paused Workers (`sphaera`, `roc`) and zero visible links or tabs to `/tv` on non-local hosts.
- **Dev-only `/tv` gate:** `wrangler.jsonc` (`run_worker_first`: `["/tv", "/tv/*", "/media/*"]`) and `worker.js` return `404 Not Found` (`Cache-Control: no-store`) on `senkrov.com`, `www.senkrov.com`, and all non-local hosts, while allowing `100.105.199.120`, `localhost`, and `127.0.0.1` to serve `/tv` and stream `.mp4` files over HTTP Range (`206 Partial Content`).

## Tech Stack
- **Frontend:** Plain HTML5, CSS3, and Vanilla ES Modules (`public/index.html`, `public/styles.css`, `public/js/app.js`, `public/js/episodes.js`; zero dependencies, zero build step).
- **Edge Hosting:** Cloudflare Workers Static Assets + `worker.js`, deployed via GitHub Actions (`.github/workflows/cloudflare-deploy.yml`, `cloudflare/wrangler-action@v4`) on push to `master`.

## Next Steps
- Drop local Looney Tunes `.mp4` files into `public/media/looney-tunes/<slug>.mp4` (gitignored) to test full-episode HTTP `206` Range streaming and resume playback in `/tv` over Tailscale (`http://100.105.199.120:8787/tv`).
- Uncomment `sphaera` (`https://sphaera.senkrov.com`) or `realm-of-carbon` (`https://roc.senkrov.com`) or add future flagship projects in `public/js/app.js` -> `PROJECTS` once republished and live.
