# site (`senkrov.com`)

**nev senkrov** — zero-dependency personal homepage and flagship project showcase at [senkrov.com](https://senkrov.com), featuring an interactive WebGL nanobot swarm and linking to live flagship projects:

- **arcade** — [arcade.senkrov.com](https://arcade.senkrov.com)
- **sand is cool** — [sand.senkrov.com](https://sand.senkrov.com)
- **trade frontier** — [tf.senkrov.com](https://tf.senkrov.com)
- **blood crescent** — [bc.senkrov.com](https://bc.senkrov.com)
- **learn** — [learn.senkrov.com](https://learn.senkrov.com)

Built with plain HTML, CSS, and vanilla ES modules (`public/`) on Cloudflare Workers Static Assets (`worker.js` + `wrangler.jsonc`) with zero npm dependencies and zero build step.

## Structure

- `public/` — static homepage & `/tv` assets (`index.html`, `styles.css`, `favicon.svg`, `_headers`, `js/app.js`, `js/episodes.js`, `media/commercials/manifest.json`, and 25 categorized 720p H.264/AAC `.mp4` clips under `media/commercials/<category>/`)
- `worker.js` — `/tv` SPA route handler and zero-buffering `FixedLengthStream` HTTP `206` Range streamer for `/media/commercials/*` (while keeping any unrelated `/media/*` paths gated to local/Tailscale dev)
- `wrangler.jsonc` — Cloudflare Workers Static Assets configuration (`senkrov.com`, `www.senkrov.com`)

## Tailscale Dev Preview (`oside-omarchy`)

```bash
wrangler dev --ip 100.105.199.120 --port 8787
```

## Verify & Deploy

Production deployments run automatically via GitHub Actions (`cloudflare/wrangler-action@v4`) on push to `master`.

```bash
node --check worker.js
node --check public/js/app.js
node --check public/js/episodes.js
npx wrangler deploy --dry-run
```
