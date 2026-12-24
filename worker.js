// Edge router for /tv & /media/* routes + zero-buffering HTTP 206 Range MP4 streamer.
// `/` and homepage assets in `public/` bypass this Worker directly via Cloudflare Workers
// Static Assets (`assets.run_worker_first`: ["/tv", "/tv/*", "/media/*"]).
//
// - Public routes (`senkrov.com`, `www.senkrov.com`, and local/Tailscale dev):
//   `/tv` serves the SPA shell (`public/index.html`) and `/media/commercials/*` serves
//   `manifest.json` plus categorized `.mp4` clips with HTTP Range (`206 Partial Content`)
//   via Cloudflare Cache API + zero-buffering `FixedLengthStream`.
// - Any unrelated private `/media/*` path outside `/media/commercials/` remains gated
//   to local/Tailscale dev hosts (`100.105.199.120`, `localhost`, `127.0.0.1`).

const DEV_HOSTS = new Set(['100.105.199.120', 'localhost', '127.0.0.1']);

const VIDEO_CACHE_CONTROL = 'public, max-age=86400, stale-while-revalidate=604800';
const MANIFEST_CACHE_CONTROL = 'public, max-age=3600, stale-while-revalidate=86400';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

function isPublicCommercialPath(pathname) {
  return pathname === '/media/commercials' || pathname.startsWith('/media/commercials/');
}

function isPrivateDevMediaPath(pathname) {
  return (pathname === '/media' || pathname.startsWith('/media/')) && !isPublicCommercialPath(pathname);
}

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

// Immutable content-addressed cache: asset ETag -> exact byte length (env.ASSETS omits Content-Length)
const etagSizes = new Map();

function rememberSize(etag, size) {
  if (!etag || size <= 0) return;
  if (etagSizes.size >= 32) etagSizes.clear();
  etagSizes.set(etag, size);
}

function parseByteRange(rangeHeader, total) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!m) return null; // malformed or multi-range -> ignore Range and serve 200
  const [, sStr, eStr] = m;
  if (!sStr && !eStr) return { invalid: true };

  let start;
  let end;
  if (!sStr) {
    const suffix = Number(eStr);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return { invalid: true };
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = Number(sStr);
    end = eStr ? Number(eStr) : total - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= total) {
      return { invalid: true };
    }
    end = Math.min(end, total - 1);
  }
  return { invalid: false, start, end };
}

function etagMatches(headerVal, etag, weakAllowed = true) {
  if (!headerVal || !etag) return false;
  if (headerVal.trim() === '*') return true;
  const norm = (tag) => (weakAllowed ? tag.trim().replace(/^W\//, '') : tag.trim());
  const target = norm(etag);
  return headerVal.split(',').some((part) => norm(part) === target);
}

async function countStreamBytes(body) {
  if (!body) return 0;
  let total = 0;
  const reader = body.getReader();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  return total;
}

function streamByteRange(body, start, end, ctx) {
  const chunkLen = end - start + 1;
  const { readable, writable } = new FixedLengthStream(chunkLen);

  const pump = (async () => {
    const reader = body.getReader();
    const writer = writable.getWriter();
    let pos = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunkEnd = pos + value.byteLength;
        if (chunkEnd <= start) {
          pos = chunkEnd;
          continue;
        }
        const sliceStart = start > pos ? start - pos : 0;
        const sliceEnd = Math.min(value.byteLength, end + 1 - pos);
        pos = chunkEnd;
        if (sliceEnd > sliceStart) {
          await writer.write(
            sliceStart === 0 && sliceEnd === value.byteLength
              ? value
              : value.subarray(sliceStart, sliceEnd)
          );
        }
        if (pos > end) {
          await reader.cancel();
          break;
        }
      }
      await writer.close();
    } catch (err) {
      await reader.cancel().catch(() => {});
      await writer.abort(err).catch(() => {});
    }
  })();

  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(pump);
  }
  return readable;
}

async function warmEdgeCache(env, cache, cacheKeyReq, baseHeaders, total) {
  if (!cache) return;
  const assetResp = await env.ASSETS.fetch(new Request(cacheKeyReq.url, { method: 'GET' }));
  if (!assetResp.ok || !assetResp.body) {
    await assetResp.body?.cancel();
    return;
  }
  const { readable, writable } = new FixedLengthStream(total);
  const cacheResp = new Response(readable, { status: 200, headers: baseHeaders });
  await Promise.all([
    assetResp.body.pipeTo(writable),
    cache.put(cacheKeyReq, cacheResp),
  ]);
}

async function serveStaticAsset(request, env, isHead, cacheControl = 'public, max-age=0, must-revalidate') {
  const assetResp = await env.ASSETS.fetch(request);
  if (assetResp.status === 404) {
    await assetResp.body?.cancel();
    return notFoundNoStore(isHead);
  }
  const headers = new Headers(assetResp.headers);
  if (cacheControl) headers.set('Cache-Control', cacheControl);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  if (isHead) {
    await assetResp.body?.cancel();
    return new Response(null, { status: assetResp.status, headers });
  }
  return new Response(assetResp.body, { status: assetResp.status, headers });
}

async function streamMp4WithRange(request, env, ctx, url, isHead) {
  const cleanUrl = new URL(url.toString());
  cleanUrl.search = '';
  const canonicalUrl = cleanUrl.toString();
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheKeyReq = new Request(canonicalUrl, { method: 'GET' });

  // 1. Edge cache lookup: Cloudflare Cache API natively handles Range (206) and If-None-Match (304)
  if (cache) {
    try {
      const lookupReq = new Request(canonicalUrl, {
        method: 'GET',
        headers: request.headers,
      });
      let cached = await cache.match(lookupReq);
      if (cached) {
        const ifRange = request.headers.get('if-range');
        if (cached.status === 206 && ifRange && !etagMatches(ifRange, cached.headers.get('etag'), false)) {
          await cached.body?.cancel();
          cached = await cache.match(cacheKeyReq);
        }
        if (cached) {
          if (isHead) {
            await cached.body?.cancel();
            return new Response(null, { status: cached.status, headers: cached.headers });
          }
          return cached;
        }
      }
    } catch (cacheErr) {
      console.error(JSON.stringify({ message: 'cache_match_error', path: url.pathname, error: String(cacheErr) }));
    }
  }

  // 2. Probe asset metadata (or stream directly on GET)
  let upstream = await env.ASSETS.fetch(new Request(canonicalUrl, { method: isHead ? 'HEAD' : 'GET' }));
  if (!upstream.ok) {
    await upstream.body?.cancel();
    if (upstream.status === 404) {
      return notFoundNoStore(isHead);
    }
    return upstream;
  }

  const etag = upstream.headers.get('etag');
  const baseHeaders = {
    'Content-Type': upstream.headers.get('content-type') || 'video/mp4',
    'Accept-Ranges': 'bytes',
    'Cache-Control': VIDEO_CACHE_CONTROL,
    ...SECURITY_HEADERS,
    ...(etag ? { ETag: etag } : {}),
  };

  // 3. Conditional GET/HEAD (If-None-Match -> 304 without touching body)
  if (etag && etagMatches(request.headers.get('if-none-match'), etag, true)) {
    await upstream.body?.cancel();
    return new Response(null, { status: 304, headers: baseHeaders });
  }

  // 4. Resolve exact byte length without buffering into RAM
  let total = Number(upstream.headers.get('content-length'));
  if (!Number.isFinite(total) || total <= 0) {
    total = (etag && etagSizes.get(etag)) || 0;
  }
  if (total <= 0) {
    if (isHead) {
      const sizedResp = await env.ASSETS.fetch(new Request(canonicalUrl, { method: 'GET' }));
      if (!sizedResp.ok) {
        await sizedResp.body?.cancel();
        return sizedResp.status === 404 ? notFoundNoStore(true) : sizedResp;
      }
      total = Number(sizedResp.headers.get('content-length')) || (await countStreamBytes(sizedResp.body));
      rememberSize(etag, total);
    } else {
      // Cold isolate: count bytes streaming (0 MB buffered), then re-open in-process ASSETS stream
      total = await countStreamBytes(upstream.body);
      rememberSize(etag, total);
      upstream = await env.ASSETS.fetch(new Request(canonicalUrl, { method: 'GET' }));
      if (!upstream.ok) {
        await upstream.body?.cancel();
        return upstream.status === 404 ? notFoundNoStore(false) : upstream;
      }
    }
  } else {
    rememberSize(etag, total);
  }

  // 5. Byte-range handling (honoring RFC 9110 If-Range strong ETag check)
  const rangeHeader = request.headers.get('range');
  const ifRange = request.headers.get('if-range');
  const rangeAllowed = !ifRange || (etag && etagMatches(ifRange, etag, false));

  if (rangeHeader && rangeAllowed) {
    const parsed = parseByteRange(rangeHeader, total);
    if (parsed) {
      if (parsed.invalid) {
        await upstream.body?.cancel();
        return new Response(null, {
          status: 416,
          headers: { ...baseHeaders, 'Content-Range': `bytes */${total}` },
        });
      }

      const { start, end } = parsed;
      const chunkLen = end - start + 1;
      const headers = {
        ...baseHeaders,
        'Content-Range': `bytes ${start}-${end}/${total}`,
      };

      if (isHead) {
        await upstream.body?.cancel();
        return new Response(null, {
          status: 206,
          headers: { ...headers, 'Content-Length': String(chunkLen) },
        });
      }

      // Background-warm edge cache on initial probe (start === 0) so subsequent seeks hit C++ cache
      if (cache && start === 0 && ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(
          warmEdgeCache(env, cache, cacheKeyReq, baseHeaders, total).catch((err) => {
            console.error(JSON.stringify({ message: 'cache_warm_error', path: url.pathname, error: String(err) }));
          })
        );
      }

      const sliced = streamByteRange(upstream.body, start, end, ctx);
      return new Response(sliced, { status: 206, headers });
    }
  }

  // 6. Full 200 OK via FixedLengthStream (guaranteed Content-Length, zero RAM buffering)
  if (isHead) {
    await upstream.body?.cancel();
    return new Response(null, {
      status: 200,
      headers: { ...baseHeaders, 'Content-Length': String(total) },
    });
  }

  const { readable, writable } = new FixedLengthStream(total);
  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(upstream.body.pipeTo(writable).catch(() => {}));
    if (cache) {
      ctx.waitUntil(
        warmEdgeCache(env, cache, cacheKeyReq, baseHeaders, total).catch((err) => {
          console.error(JSON.stringify({ message: 'cache_put_error', path: url.pathname, error: String(err) }));
        })
      );
    }
  } else {
    upstream.body.pipeTo(writable).catch(() => {});
  }
  return new Response(readable, { status: 200, headers: baseHeaders });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const isHead = request.method === 'HEAD';

    // Protect any unrelated private /media/* routes outside /media/commercials/* on non-local hosts
    if (isPrivateDevMediaPath(url.pathname) && !DEV_HOSTS.has(url.hostname)) {
      return notFoundNoStore(isHead);
    }

    if (request.method !== 'GET' && !isHead) {
      return new Response('Method Not Allowed', {
        status: 405,
        headers: { Allow: 'GET, HEAD', ...SECURITY_HEADERS },
      });
    }

    try {
      // Redirect /tv/ -> /tv so relative assets resolve cleanly
      if (url.pathname === '/tv/') {
        return new Response(null, {
          status: 307,
          headers: {
            Location: `/tv${url.search}`,
            'Cache-Control': 'public, max-age=0, must-revalidate',
            ...SECURITY_HEADERS,
          },
        });
      }

      if (url.pathname === '/tv') {
        const rootUrl = new URL('/', url.origin);
        const rootReq = new Request(rootUrl.toString(), {
          method: isHead ? 'HEAD' : 'GET',
          headers: request.headers,
        });
        return await serveStaticAsset(rootReq, env, isHead, 'public, max-age=0, must-revalidate');
      }

      if (url.pathname.toLowerCase().endsWith('.mp4')) {
        return await streamMp4WithRange(request, env, ctx, url, isHead);
      }

      const cacheCtl = isPublicCommercialPath(url.pathname)
        ? MANIFEST_CACHE_CONTROL
        : 'no-store';
      return await serveStaticAsset(request, env, isHead, cacheCtl);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(JSON.stringify({ message: 'worker_fetch_error', path: url.pathname, error: message }));
      return new Response('Internal Server Error', { status: 500, headers: SECURITY_HEADERS });
    }
  },
};
