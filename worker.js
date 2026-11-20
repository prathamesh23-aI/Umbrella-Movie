let cachedCatalogMap = null;

async function getMovieBySlug(slug, env, requestUrl) {
  if (!cachedCatalogMap) {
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
      console.warn('Failed to load catalog for Edge SEO:', e);
    }
  }
  return cachedCatalogMap ? cachedCatalogMap.get(slug.toLowerCase()) : null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Dynamic Cloudinary status endpoint
    if (url.pathname === '/api/cloudinary/config') {
      return Response.json({
        cloudName: env.CLOUDINARY_CLOUD_NAME || env.VITE_CLOUDINARY_CLOUD_NAME || 'ii0ylwbp',
        isConfigured: Boolean(env.CLOUDINARY_API_SECRET),
      });
    }

    // Health check
    if (url.pathname === '/api/health') {
      return Response.json({ status: 'ok', service: 'umbrella-movie-worker' });
    }

    // Bing Webmaster Tools site verification
    if (url.pathname === '/BingSiteAuth.xml') {
      return new Response(
        `<?xml version="1.0"?>\n<users>\n\t<user>A581D74E3D8C129D7B4478CB32BA0748</user>\n</users>\n`,
        {
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=86400',
          },
        }
      );
    }

    // Robots.txt
    if (url.pathname === '/robots.txt') {
      return new Response(
        `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /assets/private/\n\nSitemap: https://umbrellamovie.com/sitemap.xml\n`,
        {
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, max-age=86400',
          },
        }
      );
    }

    // Sitemap.xml with strict XML Content-Type for Google Search Console
    if (url.pathname === '/sitemap.xml') {
      if (env.ASSETS) {
        const sitemapRes = await env.ASSETS.fetch(request);
        if (sitemapRes.ok) {
          return new Response(sitemapRes.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/xml; charset=utf-8',
              'Cache-Control': 'public, max-age=3600, s-maxage=86400',
            },
          });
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

          return new HTMLRewriter()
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
          return new Response('Asset not found (stale hash)', {
            status: 404,
            headers: {
              'Content-Type': 'text/plain',
              'Cache-Control': 'no-store, no-cache, must-revalidate',
            },
          });
        }
        return assetRes;
      }
      return env.ASSETS.fetch(request);
    }

    return new Response('Assets binding not found', { status: 500 });
  },
};
