// Edge guard for local-only /media/* paths.
// `/` and all public homepage assets in `public/` bypass this Worker directly via
// Cloudflare Workers Static Assets (`assets.run_worker_first`: ["/media/*"]).

const DEV_HOSTS = new Set(['100.105.199.120', 'localhost', '127.0.0.1']);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

function notFoundNoStore(isHead = false) {
  return new Response(isHead ? null : 'Not Found', {
    status: 404,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      ...SECURITY_HEADERS,
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isHead = request.method === 'HEAD';

    if ((url.pathname === '/media' || url.pathname.startsWith('/media/')) && !DEV_HOSTS.has(url.hostname)) {
      return notFoundNoStore(isHead);
    }

    if (request.method !== 'GET' && !isHead) {
      return new Response('Method Not Allowed', {
        status: 405,
        headers: { Allow: 'GET, HEAD', ...SECURITY_HEADERS },
      });
    }

    const assetResp = await env.ASSETS.fetch(request);
    if (assetResp.status === 404) {
      await assetResp.body?.cancel();
      return notFoundNoStore(isHead);
    }
    const headers = new Headers(assetResp.headers);
    headers.set('Cache-Control', 'no-store');
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      headers.set(k, v);
    }
    if (isHead) {
      await assetResp.body?.cancel();
      return new Response(null, { status: assetResp.status, headers });
    }
    return new Response(assetResp.body, { status: assetResp.status, headers });
  },
};
