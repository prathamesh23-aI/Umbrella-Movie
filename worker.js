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

    // Serve static assets from the assets binding
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Assets binding not found', { status: 500 });
  },
};
