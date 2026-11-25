const CATALOG_SHARD_COUNT = 8;
const cachedShardMaps = new Map();
let cachedCatalogMap = null;

function getShardIndex(key, shardCount = CATALOG_SHARD_COUNT) {
  let hash = 0;
  const str = String(key || '');
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash % shardCount;
}

function withSecurityHeaders(response) {
  const newHeaders = new Headers(response.headers);
  newHeaders.set('X-Content-Type-Options', 'nosniff');
  newHeaders.set('X-Frame-Options', 'SAMEORIGIN');
  newHeaders.set('X-XSS-Protection', '1; mode=block');
  newHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  newHeaders.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  newHeaders.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  newHeaders.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}

async function getMovieBySlug(slug, env, requestUrl) {
  const lowerSlug = String(slug || '').toLowerCase();
  if (!lowerSlug) return null;

  // 1. Primary: Fetch only the single ~1 MB deterministic shard for this slug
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
        }
      }
    } catch (e) {
      console.warn(`Failed to load catalog shard ${shardIdx} for Edge SEO:`, e);
    }
  }

  const shardHit = cachedShardMaps.get(shardIdx)?.get(lowerSlug);
  if (shardHit) return shardHit;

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
  return cachedCatalogMap ? cachedCatalogMap.get(lowerSlug) : null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1. Block directory traversal and sensitive configuration files
    const lowerPath = url.pathname.toLowerCase();
    if (
      lowerPath.includes('/.env') ||
      lowerPath.includes('/.git') ||
      lowerPath.includes('/.aistudio') ||
      lowerPath.includes('/wrangler') ||
      lowerPath.includes('/package.json') ||
      lowerPath.includes('/bun.lock') ||
      lowerPath.includes('/server.') ||
      lowerPath.includes('/server/') ||
      lowerPath.includes('/data/') ||
      lowerPath.includes('..') ||
      lowerPath.includes('%2e%2e')
    ) {
      return withSecurityHeaders(new Response('Access denied.', { status: 403 }));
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
      return withSecurityHeaders(resp);
    }

    // Health check
    if (url.pathname === '/api/health') {
      const resp = Response.json({ status: 'ok', service: 'umbrella-movie-worker' });
      return withSecurityHeaders(resp);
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
        `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /assets/private/\n\nSitemap: https://umbrellamovie.com/sitemap.xml\n`,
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
      const slug = decodeURIComponent(url.pathname.slice('/movie/'.length)).replace(/\/$/, '');
      if (slug && env.ASSETS) {
        const movie = await getMovieBySlug(slug, env, request.url);
        const indexRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url)));

        if (movie && indexRes.ok) {
          const isSeries = movie.type === 'series';
          const typeLabel = isSeries ? 'Web Series' : 'Movie';
          const title = `Watch ${movie.title} (${movie.releaseYear || ''}) ${typeLabel} Free Online in HD | Umbrella Movie`;
          const desc = `Stream ${movie.title} (${movie.releaseYear || ''}) free in full HD on Umbrella Movie. ${(movie.synopsis || '').slice(0, 155)}`;
          const canonical = `https://umbrellamovie.com/movie/${encodeURIComponent(movie.slug)}`;
          const image = movie.posterUrl || movie.backdropUrl || 'https://umbrellamovie.com/assets/aistudio/Umbrella_Movie_Popcorn_Mascot_a8a791a3.png';

          const jsonLd = {
            '@context': 'https://schema.org',
            '@type': isSeries ? 'TVSeries' : 'Movie',
            'name': movie.title,
            'description': movie.synopsis,
            'image': image,
            'datePublished': String(movie.releaseYear || ''),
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
          };

          const rewritten = new HTMLRewriter()
            .on('title', {
              element(el) {
                el.setInnerContent(title);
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
                el.append(`<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`, { html: true });
              },
            })
            .transform(indexRes);

          return withSecurityHeaders(rewritten);
        }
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
          }));
        }
        return withSecurityHeaders(assetRes);
      }
      const staticRes = await env.ASSETS.fetch(request);
      return withSecurityHeaders(staticRes);
    }

    return withSecurityHeaders(new Response('Assets binding not found', { status: 500 }));
  },
};
