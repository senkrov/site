# STATUS — `senkrov/site` (`senkrov.com`)

_Last updated: 2026-12-29_

## Goal
Serve **nev senkrov's** fast, zero-dependency personal homepage and live flagship project showcase at `senkrov.com` (featuring **arcade** at `https://arcade.senkrov.com`, **sand is cool** at `https://sand.senkrov.com`, **trade frontier** at `https://tf.senkrov.com`, **blood crescent** at `https://bc.senkrov.com`, and **learn** at `https://learn.senkrov.com`), paired with a public categorized Rick and Morty in-universe commercials archive at `senkrov.com/tv`.

## Current Status
Debloated production tree flattened into `public/` on `oside-omarchy` (`/home/nev/projects/site`, SHA-256 `master` repository; pre-debloat archive preserved at `/home/nev/archive/on-hold/site-pre-debloat-2026-12-23.tar.gz`).
- **Production homepage (`/`):** WebGL nanobot swarm with 10 3D geometric/floral idle formations, fluid hydrodynamic cursor bow-wave & eddies, top-right `home` / `tv` tabs, and dedicated 3D nanobot dioramas on hover for the 5-project right-rail staircase: `arcade` (3D upright retro arcade cabinet), `sand is cool` (kinetic falling-sand automaton), `trade frontier` (3D frontier town), `blood crescent` (3D eclipsed crescent moon & katana parry ritual arena), and `learn` (3D Bayesian calibration observatory & exponential phase-space manifold).
- **Categorized commercials archive (`/tv`):** Publicly accessible via `#page-tabs` (`home` / `tv`) and direct `/tv` deep-linking, serving 25 frame-accurately sliced 720p H.264 + stereo AAC clips (`127.44 MiB` total, all `< 25 MiB`) organized across 4 thematic folders under `public/media/commercials/` (`food-drink`, `retail-products`, `toys-promos`, `psas-trailers`) with `manifest.json`, live category tab filtering, CRT static flash channel switches, auto-advance within the active category, keyboard transport controls, and zero-buffering `FixedLengthStream` HTTP `206` Range streaming via `worker.js`.

## Tech Stack
- **Frontend:** Plain HTML5, CSS3, and Vanilla ES Modules (`public/index.html`, `public/styles.css`, `public/js/app.js`, `public/js/episodes.js`, `public/media/commercials/manifest.json`; zero dependencies, zero build step).
- **Edge Hosting:** Cloudflare Workers Static Assets + `worker.js`, deployed via GitHub Actions (`.github/workflows/cloudflare-deploy.yml`, `cloudflare/wrangler-action@v4`) on push to `master`.

## Next Steps
- Uncomment `sphaera` (`https://sphaera.senkrov.com`) or `realm-of-carbon` (`https://roc.senkrov.com`) or add future flagship projects in `public/js/app.js` -> `PROJECTS` once republished and live.
