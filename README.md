# site (`senkrov.com`)

**nev senkrov** — bare-bones, zero-dependency personal homepage and flagship project showcase at [senkrov.com](https://senkrov.com), featuring an interactive 3D WebGL nanobot swarm and live project showcase:

- **sanctum** — [sanctum.senkrov.com](https://sanctum.senkrov.com)
- **trade frontier** — [tf.senkrov.com](https://tf.senkrov.com)
- **sand is cool** — [sand.senkrov.com](https://sand.senkrov.com)
- **arcade** — [arcade.senkrov.com](https://arcade.senkrov.com)
- **learn** — [learn.senkrov.com](https://learn.senkrov.com)

Built with plain HTML, CSS, and vanilla ES modules (`public/`) on Cloudflare Workers Static Assets (`worker.js` + `wrangler.jsonc`) with zero npm dependencies and zero build step.

## Tailscale Dev Preview (`oside-omarchy`)

```bash
wrangler dev --ip 100.105.199.120 --port 8787
```

## Verify & Deploy

Production deployments run automatically via GitHub Actions (`cloudflare/wrangler-action@v4`) on push to `master`.

```bash
node --check worker.js
node --check public/js/app.js
npx wrangler deploy --dry-run
```
