const CATALOG_SHARD_COUNT = 8;
const cachedShardMaps = new Map();
const cachedShardItems = new Map();
let cachedCatalogMap = null;

const MAX_EDGE_RATE_LIMIT_ENTRIES = 5000;
const edgeRateLimitStore = new Map();

const EDGE_RATE_RULES = {
  auth: {
    windowMs: 5 * 60 * 1000,
    max: 15,
    message: 'Too many authentication or write attempts. Please wait 5 minutes.',
  },
  api: {
    windowMs: 60 * 1000,
    max: 120,
    message: 'API rate limit exceeded. Please slow down your requests.',
  },
  ssr: {
    windowMs: 60 * 1000,
    max: 90,
    message: 'Too many requests. Please wait a moment before continuing.',
  },
  global: {
    windowMs: 60 * 1000,
    max: 300,
    message: 'Rate limit exceeded. Please try again shortly.',
  },
};

function getClientIp(request) {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  const xff = request.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return 'unknown-ip';
}

function resolveRateLimitRule(pathname, method) {
  const lower = pathname.toLowerCase();
  const upperMethod = (method || 'GET').toUpperCase();
  if (
    lower.startsWith('/api/auth/') ||
    lower.startsWith('/api/admin/') ||
    lower.startsWith('/api/upload/') ||
    upperMethod === 'POST' ||
    upperMethod === 'PUT' ||
    upperMethod === 'PATCH' ||
    upperMethod === 'DELETE'
  ) {
    return { scope: 'auth', ...EDGE_RATE_RULES.auth };
  }
  if (lower.startsWith('/api/')) {
    return { scope: 'api', ...EDGE_RATE_RULES.api };
  }
  if (lower.startsWith('/movie/')) {
    return { scope: 'ssr', ...EDGE_RATE_RULES.ssr };
  }
  return { scope: 'global', ...EDGE_RATE_RULES.global };
}

function pruneExpiredEdgeLimits(now) {
  for (const [k, rec] of edgeRateLimitStore.entries()) {
    if (now > rec.resetTime) {
      edgeRateLimitStore.delete(k);
    }
  }
}

function isSearchEngineCrawler(request) {
  const ua = (request.headers.get('user-agent') || '').toLowerCase();
  return (
    ua.includes('googlebot') ||
    ua.includes('google-inspectiontool') ||
    ua.includes('adsbot-google') ||
    ua.includes('bingbot') ||
    ua.includes('applebot') ||
    ua.includes('duckduckbot') ||
    ua.includes('yandexbot')
  );
}

async function evaluateEdgeRateLimit(request, pathname, env) {
  const lower = pathname.toLowerCase();
  if (
    request.method === 'OPTIONS' ||
    lower === '/robots.txt' ||
    lower === '/sitemap.xml' ||
    lower === '/bingsiteauth.xml' ||
    ((request.method === 'GET' || request.method === 'HEAD') && isSearchEngineCrawler(request))
  ) {
    return { allowed: true, headers: null };
  }

  const ip = getClientIp(request);
  const rule = resolveRateLimitRule(pathname, request.method);
  const policyHeader = `${rule.max};w=${Math.ceil(rule.windowMs / 1000)};scope=${rule.scope}`;

  // Optional native Cloudflare Rate Limiting Binding if configured in Wrangler
  if (env?.RATE_LIMITER && typeof env.RATE_LIMITER.limit === 'function') {
    try {
      const { success } = await env.RATE_LIMITER.limit({ key: `${rule.scope}:${ip}` });
      if (!success) {
        const headers = {
          'X-RateLimit-Limit': String(rule.max),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Policy': policyHeader,
          'Retry-After': '60',
        };
        const body = lower.startsWith('/api/')
          ? JSON.stringify({ error: rule.message, scope: rule.scope, retryAfter: 60 })
          : rule.message;
        return {
          allowed: false,
          headers,
          response: withSecurityHeaders(
            new Response(body, {
              status: 429,
              headers: {
                'Content-Type': lower.startsWith('/api/')
                  ? 'application/json; charset=utf-8'
                  : 'text/plain; charset=utf-8',
              },
            }),
            headers
          ),
        };
      }
    } catch {
      // Fall through to in-isolate limiter if native binding throws
    }
  }

  const now = Date.now();
  const key = `${rule.scope}:${ip}`;
  let record = edgeRateLimitStore.get(key);

  if (!record || now > record.resetTime) {
    if (edgeRateLimitStore.size >= MAX_EDGE_RATE_LIMIT_ENTRIES) {
      pruneExpiredEdgeLimits(now);
      if (edgeRateLimitStore.size >= MAX_EDGE_RATE_LIMIT_ENTRIES) {
        const oldestKey = edgeRateLimitStore.keys().next().value;
        if (oldestKey !== undefined) edgeRateLimitStore.delete(oldestKey);
      }
    }
    record = { count: 1, resetTime: now + rule.windowMs };
    edgeRateLimitStore.set(key, record);
  } else {
    record.count += 1;
  }

  const remaining = Math.max(0, rule.max - record.count);
  const resetEpoch = Math.ceil(record.resetTime / 1000);
  const headers = {
    'X-RateLimit-Limit': String(rule.max),
    'X-RateLimit-Remaining': String(remaining),
    'X-RateLimit-Reset': String(resetEpoch),
    'X-RateLimit-Policy': policyHeader,
  };

  if (record.count > rule.max) {
    const retryAfter = Math.max(1, Math.ceil((record.resetTime - now) / 1000));
    headers['Retry-After'] = String(retryAfter);
    const body = lower.startsWith('/api/')
      ? JSON.stringify({ error: rule.message, scope: rule.scope, retryAfter })
      : rule.message;
    return {
      allowed: false,
      headers,
      response: withSecurityHeaders(
        new Response(body, {
          status: 429,
          headers: {
            'Content-Type': lower.startsWith('/api/')
              ? 'application/json; charset=utf-8'
              : 'text/plain; charset=utf-8',
          },
        }),
        headers
      ),
    };
  }

  return { allowed: true, headers };
}

function getShardIndex(key, shardCount = CATALOG_SHARD_COUNT) {
  let hash = 0;
  const str = String(key || '');
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash % shardCount;
}

function withSecurityHeaders(response, extraHeaders = null) {
  const newHeaders = new Headers(response.headers);
  newHeaders.set('X-Content-Type-Options', 'nosniff');
  newHeaders.set('X-Frame-Options', 'SAMEORIGIN');
  newHeaders.set('X-XSS-Protection', '1; mode=block');
  newHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  newHeaders.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  newHeaders.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  newHeaders.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      if (v !== undefined && v !== null) {
        newHeaders.set(k, String(v));
      }
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}

async function getMovieBySlug(slug, env, requestUrl) {
  const lowerSlug = String(slug || '').toLowerCase();
  if (!lowerSlug) return { movie: null, shardIdx: 0 };

  // 1. Primary: Fetch only the single ~1.4 MB deterministic shard for this slug
  const shardIdx = getShardIndex(lowerSlug, CATALOG_SHARD_COUNT);
  if (!cachedShardMaps.has(shardIdx)) {
    try {
      const shardRes = await env.ASSETS.fetch(
        new Request(new URL(`/api/catalog-shard-${shardIdx}.json`, requestUrl))
      );
      if (shardRes.ok) {
        const items = await shardRes.json();
        if (Array.isArray(items)) {
          const map = new Map();
          for (const item of items) {
            if (item && item.slug) {
              map.set(String(item.slug).toLowerCase(), item);
            }
          }
          cachedShardMaps.set(shardIdx, map);
          cachedShardItems.set(shardIdx, items);
        }
      }
    } catch (e) {
      console.warn(`Failed to load catalog shard ${shardIdx} for Edge SEO:`, e);
    }
  }

  const shardHit = cachedShardMaps.get(shardIdx)?.get(lowerSlug);
  if (shardHit) return { movie: shardHit, shardIdx };

  // 2. Fallback: Legacy monolithic /api/catalog.json (only if shard file is unavailable)
  if (!cachedCatalogMap && !cachedShardMaps.has(shardIdx)) {
    try {
      const catalogRes = await env.ASSETS.fetch(new Request(new URL('/api/catalog.json', requestUrl)));
      if (catalogRes.ok) {
        const data = await catalogRes.json();
        if (data && Array.isArray(data.allItems)) {
          const map = new Map();
          for (const item of data.allItems) {
            if (item.slug) {
              map.set(item.slug.toLowerCase(), item);
            }
          }
          cachedCatalogMap = map;
        }
      }
    } catch (e) {
      console.warn('Failed to load fallback catalog for Edge SEO:', e);
    }
  }
  return { movie: cachedCatalogMap ? cachedCatalogMap.get(lowerSlug) : null, shardIdx };
}

const BLOCKED_PROBE_PATTERNS = [
  /\/\.env/i,
  /\/\.git/i,
  /\/\.aistudio/i,
  /\/\.aws/i,
  /\/\.ssh/i,
  /\/\.npmrc/i,
  /\/\.vscode/i,
  /\/\.idea/i,
  /\/\.ds_store/i,
  /\/wrangler/i,
  /\/package(?:-lock)?\.json/i,
  /\/bun\.lock/i,
  /\/server\./i,
  /\/server\//i,
  /\/data\//i,
  /\.\./,
  /%2e%2e/i,
  // WordPress, PHP, CMS, and server vulnerability scanner probes
  /\/wp-(?:admin|login|content|includes|json|config)/i,
  /\/wordpress/i,
  /\/xmlrpc\.php/i,
  /\/(?:phpmyadmin|pma|adminer|mysql|myadmin)(?:\/|$)/i,
  /\/cgi-bin(?:\/|$)/i,
  /\/vendor\/phpunit/i,
  /\/actuator(?:\/|$)/i,
  /\/telescope(?:\/|$)/i,
  /\/elmah\.axd/i,
  /\/sftp-config/i,
  /\/docker-compose/i,
  /\/dockerfile/i,
  /\.(?:php\d*|phtml|asp|aspx|jsp|cgi|sh|sql|bak|old|swp|ini|ya?ml|toml)(?:$|\?)/i,
];

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hasPlayableMedia(movie) {
  if (!movie) return false;
  return Boolean(
    (Array.isArray(movie.embedServers) && movie.embedServers.length > 0) ||
    (Array.isArray(movie.mediaAssets) && movie.mediaAssets.length > 0) ||
    (movie.episodeCount && movie.episodeCount > 0) ||
    (Array.isArray(movie.episodes) && movie.episodes.length > 0)
  );
}

function getRelatedMoviesFromShard(movie, shardIdx, limit = 12) {
  const pool = cachedShardItems.get(shardIdx) || [];
  if (!pool.length) return [];
  const targetGenres = new Set(Array.isArray(movie.genres) ? movie.genres : []);
  const targetSlug = String(movie.slug || '').toLowerCase();
  const scored = [];
  for (const item of pool) {
    if (!item || !item.slug) continue;
    const itemSlug = String(item.slug).toLowerCase();
    if (itemSlug === targetSlug || item.releaseStatus === 'upcoming' || !hasPlayableMedia(item)) continue;
    let score = Number(item.popularityScore || 0);
    if (item.type === movie.type) score += 25;
    if (item.language && item.language === movie.language) score += 20;
    if (Array.isArray(item.genres)) {
      for (const g of item.genres) {
        if (targetGenres.has(g)) score += 15;
      }
    }
    scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((entry) => entry.item);
}

function isTemplateSynopsis(synopsis) {
  const s = String(synopsis || '').trim();
  return (
    s.length < 80 ||
    s.startsWith('Stream ') ||
    s.startsWith('Watch ') ||
    s.startsWith('Catalog listing')
  );
}

function buildMovieRichSynopsis(movie, typeLabel, genreText, castNames) {
  const raw = String(movie.synopsis || '').trim();
  const year = movie.releaseYear ? ` (${movie.releaseYear})` : '';
  const lang = movie.language || 'Multi-Audio';
  const country = movie.country || 'International';
  const directorText = movie.director ? ` directed by ${movie.director}` : '';
  const castText = castNames ? ` featuring ${castNames}` : '';
  const runtimeText = movie.type === 'series'
    ? (movie.episodeCount ? ` spanning ${movie.episodeCount} episodes` : '')
    : (movie.runtimeMinutes ? ` with a runtime of ${movie.runtimeMinutes} minutes` : '');

  const enrichedContext = `${movie.title}${year} is a ${lang} ${genreText} ${typeLabel.toLowerCase()} from ${country}${directorText}${castText}${runtimeText}. Available on Umbrella Movie with multi-server HD playback, adaptive resolution for mobile and desktop connections, and instant switching across backup streaming mirrors.`;
  if (!raw || isTemplateSynopsis(raw)) {
    return enrichedContext;
  }
  return `${raw} ${enrichedContext}`;
}

function buildMovieSsrMainHtml(movie, canonical, image, relatedItems = []) {
  const isSeries = movie.type === 'series';
  const typeLabel = isSeries ? 'Web Series' : 'Movie';
  const genresList = Array.isArray(movie.genres) && movie.genres.length > 0 ? movie.genres : ['Cinema'];
  const genres = genresList.map((g) => escapeHtml(g)).join(' · ');
  const genreText = genresList.slice(0, 3).join(', ');
  const castNames = Array.isArray(movie.cast)
    ? movie.cast.slice(0, 6).map((c) => escapeHtml(c?.name)).filter(Boolean).join(', ')
    : '';
  const ratingBadge = movie.imdbRating
    ? `<span>IMDb ${escapeHtml(Number(movie.imdbRating).toFixed(1))}/10</span> · `
    : '';
  const serverCount = Array.isArray(movie.embedServers) ? movie.embedServers.length : 0;
  const epCount = movie.episodeCount || (Array.isArray(movie.episodes) ? movie.episodes.length : 0);
  const availabilityLabel = isSeries
    ? `${epCount > 0 ? `${epCount} Episodes` : 'Full Season'} · Multi-Server HD`
    : `${serverCount > 0 ? `${serverCount} HD Streaming Servers` : 'HD Streaming'}`;
  const fullSynopsis = buildMovieRichSynopsis(movie, typeLabel, genreText, castNames);

  const relatedHtml = relatedItems.length > 0
    ? `
      <section style="margin-top: 36px; padding-top: 24px; border-top: 1px solid rgba(255,255,255,0.08);">
        <h2 style="font-size: 20px; font-weight: 700; color: #ffffff; margin: 0 0 16px;">
          Related ${escapeHtml(typeLabel)}s &amp; Recommendations
        </h2>
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 14px;">
          ${relatedItems.map((rel) => {
            const relUrl = `/movie/${encodeURIComponent(rel.slug)}`;
            const relGenres = Array.isArray(rel.genres) ? rel.genres.slice(0, 2).join(' · ') : 'Cinema';
            return `
              <article style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px;">
                <h3 style="font-size: 14px; margin: 0 0 6px;"><a href="${escapeHtml(relUrl)}" style="color: #FFC400; text-decoration: none;">${escapeHtml(rel.title)} (${escapeHtml(rel.releaseYear || '')})</a></h3>
                <p style="font-size: 12px; color: #94a3b8; margin: 0;">${escapeHtml(rel.language || 'Multi-Audio')} · ${escapeHtml(relGenres)}</p>
              </article>
            `;
          }).join('')}
        </div>
      </section>
    `
    : '';

  return `
    <article style="max-width: 980px; margin: 0 auto;">
      <nav aria-label="Breadcrumb" style="font-size: 12px; color: #94a3b8; margin: 0 0 16px;">
        <a href="/" style="color: #FFC400; text-decoration: none;">Home</a> /
        <span>${escapeHtml(typeLabel)}</span> /
        <span style="color: #e2e8f0;">${escapeHtml(movie.title)}</span>
      </nav>
      <div style="display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; margin-bottom: 24px;">
        <img src="${escapeHtml(image)}" alt="${escapeHtml(movie.title)} (${escapeHtml(movie.releaseYear || '')}) Poster" width="220" height="330" style="border-radius: 12px; object-fit: cover; border: 1px solid rgba(255,255,255,0.12);" />
        <div style="flex: 1; min-width: 260px;">
          <p style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.14em; color: #FFC400; margin: 0 0 10px;">
            ${escapeHtml(typeLabel)} · ${escapeHtml(movie.releaseYear || '')} · ${escapeHtml(movie.language || 'Multi-Audio')}
          </p>
          <h1 style="font-size: 34px; font-weight: 800; color: #ffffff; margin: 0 0 12px; line-height: 1.2;">
            ${escapeHtml(movie.title)} (${escapeHtml(movie.releaseYear || '')})
          </h1>
          <p style="font-size: 14px; color: #cbd5e1; margin: 0 0 16px;">
            ${ratingBadge}${genres}${movie.runtimeMinutes ? ` · ${escapeHtml(movie.runtimeMinutes)} min` : ''}
          </p>
          <p style="font-size: 15px; line-height: 1.7; color: #e2e8f0; margin: 0 0 18px;">
            ${escapeHtml(fullSynopsis)}
          </p>
          <dl style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; font-size: 13px; color: #94a3b8; margin: 0 0 20px;">
            <div><dt style="font-weight: 700; color: #cbd5e1;">Country</dt><dd style="margin: 2px 0 0;">${escapeHtml(movie.country || 'International')}</dd></div>
            <div><dt style="font-weight: 700; color: #cbd5e1;">Language</dt><dd style="margin: 2px 0 0;">${escapeHtml(movie.language || 'Multi-Audio')}</dd></div>
            <div><dt style="font-weight: 700; color: #cbd5e1;">Availability</dt><dd style="margin: 2px 0 0;">${escapeHtml(availabilityLabel)}</dd></div>
            ${movie.releaseDate ? `<div><dt style="font-weight: 700; color: #cbd5e1;">Release Date</dt><dd style="margin: 2px 0 0;">${escapeHtml(movie.releaseDate)}</dd></div>` : ''}
            ${movie.director ? `<div><dt style="font-weight: 700; color: #cbd5e1;">Director</dt><dd style="margin: 2px 0 0;">${escapeHtml(movie.director)}</dd></div>` : ''}
            ${castNames ? `<div><dt style="font-weight: 700; color: #cbd5e1;">Cast</dt><dd style="margin: 2px 0 0;">${castNames}</dd></div>` : ''}
          </dl>
          <p style="margin: 0;"><a href="${escapeHtml(canonical)}" style="color: #FFC400; text-decoration: none; font-weight: 700;">Watch ${escapeHtml(movie.title)} (${escapeHtml(movie.releaseYear || '')}) on Umbrella Movie</a></p>
        </div>
      </div>

      <section style="background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.06); border-radius: 12px; padding: 20px;">
        <h2 style="font-size: 18px; font-weight: 700; color: #ffffff; margin: 0 0 12px;">
          About ${escapeHtml(movie.title)} (${escapeHtml(movie.releaseYear || '')})
        </h2>
        <p style="font-size: 13px; line-height: 1.7; color: #94a3b8; margin: 0 0 10px;">
          <strong>Where can I stream ${escapeHtml(movie.title)}?</strong> You can stream ${escapeHtml(movie.title)} (${escapeHtml(movie.releaseYear || '')}) in HD directly on Umbrella Movie with ${escapeHtml(availabilityLabel)} and subtitle-ready multi-device playback.
        </p>
        <p style="font-size: 13px; line-height: 1.7; color: #94a3b8; margin: 0;">
          <strong>What genre and language is ${escapeHtml(movie.title)}?</strong> ${escapeHtml(movie.title)} falls under ${escapeHtml(genreText)} in ${escapeHtml(movie.language || 'Multi-Audio')}${castNames ? `, starring ${castNames}` : ''}.
        </p>
      </section>
      ${relatedHtml}
    </article>
  `;
}

function isBlockedProbePath(pathname, fullSearch = '') {
  const target = `${pathname || ''}${fullSearch || ''}`;
  return BLOCKED_PROBE_PATTERNS.some((pat) => pat.test(target));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1. Immediately reject directory traversal, sensitive files, and WordPress/CMS scanner probes
    //    before any env.ASSETS.fetch() call so Cloudflare Workers never relays probe fetches.
    if (isBlockedProbePath(url.pathname, url.search)) {
      return withSecurityHeaders(
        new Response('Access denied.', {
          status: 403,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
          },
        })
      );
    }

    // 2. Handle CORS preflight options
    const origin = request.headers.get('Origin');
    const isAllowedOrigin = origin && (
      origin === 'https://umbrellamovie.com' ||
      origin === 'https://www.umbrellamovie.com' ||
      origin.endsWith('.umbrellamovie.pages.dev') ||
      origin.startsWith('http://localhost') ||
      origin.startsWith('http://127.0.0.1')
    );

    if (request.method === 'OPTIONS') {
      return withSecurityHeaders(new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': isAllowedOrigin ? origin : 'https://umbrellamovie.com',
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, Accept, Origin',
          'Access-Control-Max-Age': '86400',
        },
      }));
    }

    // 3. Edge Sliding-Window Rate Limiter (protects APIs, SSR SEO routes, and auth endpoints)
    const rateLimit = await evaluateEdgeRateLimit(request, url.pathname, env);
    if (!rateLimit.allowed && rateLimit.response) {
      return rateLimit.response;
    }

    // Dynamic Cloudinary status endpoint (no sensitive credentials exposed)
    if (url.pathname === '/api/cloudinary/config') {
      const resp = Response.json({
        cloudName: env.CLOUDINARY_CLOUD_NAME || env.VITE_CLOUDINARY_CLOUD_NAME || 'ii0ylwbp',
        isConfigured: Boolean(env.CLOUDINARY_API_SECRET),
      });
      if (isAllowedOrigin) {
        resp.headers.set('Access-Control-Allow-Origin', origin);
        resp.headers.set('Access-Control-Allow-Credentials', 'true');
      }
      return withSecurityHeaders(resp, rateLimit.headers);
    }

    // Health check
    if (url.pathname === '/api/health') {
      const resp = Response.json({ status: 'ok', service: 'umbrella-movie-worker' });
      return withSecurityHeaders(resp, rateLimit.headers);
    }

    // Bing Webmaster Tools site verification
    if (url.pathname === '/BingSiteAuth.xml') {
      return withSecurityHeaders(new Response(
        `<?xml version="1.0"?>\n<users>\n\t<user>A581D74E3D8C129D7B4478CB32BA0748</user>\n</users>\n`,
        {
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=86400',
          },
        }
      ));
    }

    // Robots.txt
    if (url.pathname === '/robots.txt') {
      return withSecurityHeaders(new Response(
        `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /assets/private/\nDisallow: /*?q=\nDisallow: /*?view=\n\nSitemap: https://umbrellamovie.com/sitemap.xml\n`,
        {
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, max-age=86400',
          },
        }
      ));
    }

    // Sitemap.xml with strict XML Content-Type for Google Search Console
    if (url.pathname === '/sitemap.xml') {
      if (env.ASSETS) {
        const sitemapRes = await env.ASSETS.fetch(request);
        if (sitemapRes.ok) {
          return withSecurityHeaders(new Response(sitemapRes.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/xml; charset=utf-8',
              'Link': '<https://umbrellamovie.com/sitemap.xml>; rel="canonical"',
              'Cache-Control': 'public, max-age=3600, s-maxage=86400',
            },
          }));
        }
      }
    }

    // Edge SSR / Dynamic SEO Meta Tag Injection for Googlebot & Crawlers
    if (url.pathname.startsWith('/movie/')) {
      // Canonicalize trailing slashes on /movie/<slug>/ -> /movie/<slug>
      if (url.pathname.length > '/movie/'.length && url.pathname.endsWith('/')) {
        return withSecurityHeaders(
          Response.redirect(`${url.origin}${url.pathname.slice(0, -1)}${url.search}`, 301),
          rateLimit.headers
        );
      }

      const slug = decodeURIComponent(url.pathname.slice('/movie/'.length)).replace(/\/$/, '');
      if (slug && env.ASSETS) {
        const { movie, shardIdx } = await getMovieBySlug(slug, env, request.url);
        const indexRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url)));

        if (movie && indexRes.ok) {
          const isSeries = movie.type === 'series';
          const typeLabel = isSeries ? 'Web Series' : 'Movie';
          const playable = hasPlayableMedia(movie);
          const shouldIndex = movie.releaseStatus !== 'upcoming' || playable;
          const title = `Watch ${movie.title} (${movie.releaseYear || ''}) ${typeLabel} Free Online in HD | Umbrella Movie`;
          const desc = `Stream ${movie.title} (${movie.releaseYear || ''}) ${typeLabel.toLowerCase()} in HD on Umbrella Movie. ${buildMovieRichSynopsis(movie, typeLabel, (movie.genres || ['Cinema']).slice(0, 3).join(', '), '').slice(0, 155)}`;
          const canonical = `https://umbrellamovie.com/movie/${encodeURIComponent(movie.slug)}`;
          const image = movie.posterUrl || movie.backdropUrl || 'https://umbrellamovie.com/assets/aistudio/Umbrella_Movie_Popcorn_Mascot_card.jpg';
          const relatedItems = getRelatedMoviesFromShard(movie, shardIdx, 12);

          const jsonLd = {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': isSeries ? 'TVSeries' : 'Movie',
                'name': movie.title,
                'description': movie.synopsis || desc,
                'image': image,
                'datePublished': String(movie.releaseDate || movie.releaseYear || ''),
                'genre': movie.genres || [],
                'aggregateRating': movie.imdbRating ? {
                  '@type': 'AggregateRating',
                  'ratingValue': movie.imdbRating,
                  'bestRating': 10,
                  'ratingCount': Math.round((movie.popularityScore || 50) * 10),
                } : undefined,
                'potentialAction': {
                  '@type': 'WatchAction',
                  'target': canonical,
                },
              },
              {
                '@type': 'BreadcrumbList',
                'itemListElement': [
                  { '@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': 'https://umbrellamovie.com/' },
                  { '@type': 'ListItem', 'position': 2, 'name': `${typeLabel}s`, 'item': 'https://umbrellamovie.com/' },
                  { '@type': 'ListItem', 'position': 3, 'name': movie.title, 'item': canonical },
                ],
              },
            ],
          };

          const rewritten = new HTMLRewriter()
            .on('title', {
              element(el) {
                el.setInnerContent(title);
              },
            })
            .on('meta[name="robots"]', {
              element(el) {
                el.setAttribute(
                  'content',
                  shouldIndex
                    ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
                    : 'noindex, follow'
                );
              },
            })
            .on('meta[name="description"]', {
              element(el) {
                el.setAttribute('content', desc);
              },
            })
            .on('link#canonical-link', {
              element(el) {
                el.setAttribute('href', canonical);
              },
            })
            .on('meta[property="og:title"]', {
              element(el) {
                el.setAttribute('content', title);
              },
            })
            .on('meta[property="og:description"]', {
              element(el) {
                el.setAttribute('content', desc);
              },
            })
            .on('meta[property="og:url"]', {
              element(el) {
                el.setAttribute('content', canonical);
              },
            })
            .on('meta[property="og:image"]', {
              element(el) {
                el.setAttribute('content', image);
              },
            })
            .on('meta[name="twitter:title"]', {
              element(el) {
                el.setAttribute('content', title);
              },
            })
            .on('meta[name="twitter:description"]', {
              element(el) {
                el.setAttribute('content', desc);
              },
            })
            .on('meta[name="twitter:image"]', {
              element(el) {
                el.setAttribute('content', image);
              },
            })
            .on('head', {
              element(el) {
                const safeJsonLd = JSON.stringify(jsonLd).replace(/</g, '\\u003c');
                el.append(`<script type="application/ld+json">${safeJsonLd}</script>`, { html: true });
              },
            })
            .on('main', {
              element(el) {
                el.setInnerContent(buildMovieSsrMainHtml(movie, canonical, image, relatedItems), { html: true });
              },
            })
            .transform(indexRes);

          return withSecurityHeaders(rewritten, rateLimit.headers);
        }

        // Return real 404 + noindex for nonexistent /movie/* slugs instead of Soft 404 homepage
        return withSecurityHeaders(
          new Response(
            `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Title Not Found | Umbrella Movie</title><meta name="robots" content="noindex, nofollow"></head><body style="background:#080B18;color:#fff;font-family:sans-serif;padding:48px;text-align:center;"><h1>Title Not Found</h1><p>The requested movie or web series could not be found in our catalog.</p><p><a href="/" style="color:#FFC400;">Browse Umbrella Movie Catalog</a></p></body></html>`,
            {
              status: 404,
              headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'public, max-age=300',
              },
            }
          ),
          rateLimit.headers
        );
      }
    }

    // Serve static assets from the assets binding
    if (env.ASSETS) {
      if (url.pathname.startsWith('/assets/')) {
        const assetRes = await env.ASSETS.fetch(request);
        const contentType = assetRes.headers.get('content-type') || '';
        // If content-type is text/html for a JS/CSS asset, the old chunk hash doesn't exist
        // Return clean 404 so browser/Vite detects deployment and reloads
        if (contentType.includes('text/html') && !url.pathname.endsWith('.html')) {
          return withSecurityHeaders(new Response('Asset not found (stale hash)', {
            status: 404,
            headers: {
              'Content-Type': 'text/plain',
              'Cache-Control': 'no-store, no-cache, must-revalidate',
            },
          }), rateLimit.headers);
        }
        return withSecurityHeaders(assetRes, rateLimit.headers);
      }
      const staticRes = await env.ASSETS.fetch(request);
      return withSecurityHeaders(staticRes, rateLimit.headers);
    }

    return withSecurityHeaders(new Response('Assets binding not found', { status: 500 }));
  },
};
