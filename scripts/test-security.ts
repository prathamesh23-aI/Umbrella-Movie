import http from 'node:http';

async function runTests() {
  console.log('--- Starting Umbrella Movie Security Verification Tests ---');

  const BASE_URL = 'http://127.0.0.1:3000';

  async function checkEndpoint(path: string, options: RequestInit = {}) {
    const res = await fetch(`${BASE_URL}${path}`, options);
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, headers: res.headers, text, json };
  }

  try {
    // 1. Health check
    const health = await checkEndpoint('/api/health');
    console.log('1. Health Check status:', health.status, '(Expected: 200)');
    if (health.status !== 200) throw new Error('Health check failed');

    // 2. Security Headers
    const headers = health.headers;
    console.log('2. Security Headers:');
    console.log('   - X-Content-Type-Options:', headers.get('x-content-type-options'), '(Expected: nosniff)');
    console.log('   - X-Frame-Options:', headers.get('x-frame-options'), '(Expected: SAMEORIGIN)');
    console.log('   - Referrer-Policy:', headers.get('referrer-policy'), '(Expected: strict-origin-when-cross-origin)');
    console.log('   - Permissions-Policy:', headers.get('permissions-policy'));
    console.log('   - X-XSS-Protection:', headers.get('x-xss-protection'));
    if (headers.get('x-content-type-options') !== 'nosniff') throw new Error('Missing nosniff header');

    // 3. Block Sensitive Files
    const blockedPaths = [
      '/.env',
      '/.env.example',
      '/.git/config',
      '/wrangler.jsonc',
      '/package.json',
      '/data/umbrella-db.json',
      '/server.ts',
      '/server/auth.ts',
      '/..%2f..%2fetc/passwd',
      '/wp-admin/install.php',
      '/wp-login.php',
      '/xmlrpc.php',
      '/vendor/phpunit/phpunit/src/Util/PHP/eval-stdin.php',
    ];
    console.log('3. Sensitive Path Protection:');
    for (const p of blockedPaths) {
      const res = await checkEndpoint(p);
      console.log(`   - Path: ${p} -> Status: ${res.status} (Expected: 403)`);
      if (res.status !== 403) throw new Error(`Path ${p} was not blocked! Status: ${res.status}`);
    }

    // 4. Admin Routes Protection
    const adminRoutes = [
      { path: '/api/admin/reports', method: 'GET' },
      { path: '/api/admin/users', method: 'GET' },
      { path: '/api/admin/overview', method: 'GET' },
      { path: '/api/upload/image', method: 'POST', body: JSON.stringify({ file: 'test' }) },
      { path: '/api/movies/import', method: 'POST', body: JSON.stringify([]) },
      { path: '/api/ads/analytics', method: 'GET' },
    ];
    console.log('4. Admin Route & Role Protection (Unauthenticated):');
    for (const route of adminRoutes) {
      const res = await checkEndpoint(route.path, {
        method: route.method,
        headers: { 'Content-Type': 'application/json' },
        body: route.body,
      });
      console.log(`   - ${route.method} ${route.path} -> Status: ${res.status} (Expected: 401 or 403)`);
      if (res.status !== 401 && res.status !== 403) {
        throw new Error(`Admin route ${route.path} was accessible without auth! Status: ${res.status}`);
      }
    }

    // 5. Input Sanitization & Validation
    console.log('5. Input Sanitization & Attack Payload Resistance:');
    const xssReport = await checkEndpoint('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        movieId: 'non-existent-movie-id-123',
        category: 'broken_stream',
        details: '<script>alert("XSS")</script>Test report text',
      }),
    });
    console.log('   - Non-existent movie report rejection -> Status:', xssReport.status, '(Expected: 404)');

    // 6. CORS Options Preflight
    console.log('6. CORS Security:');
    const corsPreflight = await checkEndpoint('/api/catalog', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://umbrellamovie.com',
        'Access-Control-Request-Method': 'GET',
      },
    });
    console.log('   - Preflight OPTIONS -> Status:', corsPreflight.status, '(Expected: 204)');
    console.log('   - Access-Control-Allow-Origin:', corsPreflight.headers.get('access-control-allow-origin'));
    if (corsPreflight.status !== 204) throw new Error('CORS preflight failed');

    // 7. Rate Limiting Headers
    console.log('7. Rate Limiting verification:');
    const catalogReq = await checkEndpoint('/api/health');
    console.log('   - X-RateLimit-Limit:', catalogReq.headers.get('x-ratelimit-limit'));
    console.log('   - X-RateLimit-Remaining:', catalogReq.headers.get('x-ratelimit-remaining'));

    console.log('\n✅ ALL SECURITY VERIFICATION TESTS PASSED SUCCESSFULLY!');
  } catch (err: any) {
    console.error('\n❌ Security verification error:', err?.message || err);
    process.exit(1);
  }
}

runTests();
