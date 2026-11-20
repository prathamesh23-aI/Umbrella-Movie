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
