# Agent notes — `senkrov/site` (`senkrov.com`)

`senkrov/site` (`senkrov.com`) is a zero-dependency, zero-build personal homepage and live flagship project showcase served via Cloudflare Workers Static Assets (`public/` + `worker.js` + `wrangler.jsonc`). Keep startup instant with plain HTML, CSS, and vanilla ES modules—no external npm packages, bundlers, or CDN fonts. The default branch is `master` (SHA-256 object format).

## Layout

- `public/index.html`, `public/styles.css`, `public/favicon.svg`, `public/_headers` — bare-bones homepage shell (`nev senkrov` wordmark + 5-project right-rail showcase) and security/cache headers.
- `public/js/app.js` — WebGL-instanced 3D micro-sphere nanobot swarm (10 geometric/floral idle sculptures, fluid hydrodynamic cursor bow-wave & eddies, and declarative `PROJECTS` showcase rail with live 3D hover dioramas for `sanctum` at `sanctum.senkrov.com`, `trade frontier` at `tf.senkrov.com`, `sand is cool` at `sand.senkrov.com`, `arcade` at `arcade.senkrov.com`, and `learn` at `learn.senkrov.com`).
- `worker.js`, `wrangler.jsonc` — Cloudflare Workers Static Assets config gating any `/media/*` routes strictly to local/Tailscale dev hosts.

## Public repo hygiene

Never commit or publish:

- `.env*`, `.dev.vars*`, API keys, service-account JSON, or credentials
- `.wrangler/`, `node_modules/`, `dist/`, `build/`, `logs/`, `*.log`, `*.tar.gz`, `.DS_Store`
- `keystore/`, `*.jks`, `*.keystore`, `local.properties`, `*.apk`, `*.aab`, `*.tflite`
- `media/` and local video files (`*.mp4`, `*.mkv`, `*.mov`, `*.webm`)

## `oside-omarchy` + Tailscale preview workflow

Development lives on `oside-omarchy` under `/home/nev/projects/site`. Bind preview servers strictly to Tailscale IP `100.105.199.120` (or `127.0.0.1` for local checks), never `0.0.0.0`:

```sh
wrangler dev --ip 100.105.199.120 --port 8787
```

- `/` and homepage assets bypass `worker.js` directly via Cloudflare Workers Static Assets.
- `/media/*` runs through `worker.js` first (`assets.run_worker_first`) and returns `404 Not Found` (`Cache-Control: no-store`) on non-local hosts.

## Verification

Before committing or deploying changes to `worker.js`, `wrangler.jsonc`, or `public/`, run:

```sh
node --check worker.js
node --check public/js/app.js
npx wrangler deploy --dry-run
```

## Git & CI/CD

- GitHub account: `senkrov` (`nev@senkrov.com`), SHA-256 repository on `master`.
- GitHub Actions (`.github/workflows/cloudflare-deploy.yml`) deploys to Cloudflare Workers via `cloudflare/wrangler-action@v4` on push to `master`.
- Stage files explicitly rather than running blind `git add .` or `git add -A`.
- Do not commit or push unless explicitly asked. Never force-push.
- Every commit message must end with an exact `Model: <exact model name>` trailer (for example, `Model: Gemini 4 Carbon`).
