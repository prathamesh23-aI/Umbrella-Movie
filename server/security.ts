import type { Request, Response, NextFunction } from 'express';

/**
 * HTML entities escaping map for XSS prevention.
 */
const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
  '/': '&#x2F;',
  '`': '&#x60;',
};

/**
 * Escapes HTML characters in a string to safely render user content.
 */
export function escapeHtml(str: string): string {
  if (typeof str !== 'string') return '';
  return str.replace(/[&<>"'`/]/g, (char) => HTML_ESCAPES[char] || char);
}

/**
 * Sanitizes plain text input:
 * - Trims whitespace
 * - Strips control characters and null bytes
 * - Strips potential HTML/script tags
 * - Strips javascript: and data: URI schemes
 * - Clamps to specified maximum length
 */
export function sanitizeText(input: unknown, maxLength = 1000): string {
  if (typeof input !== 'string') return '';
  
  let cleaned = input
    // Remove control characters except newline and tab
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    // Remove HTML tags
    .replace(/<[^>]*>/g, '')
    // Remove dangerous pseudo-protocols
    .replace(/javascript\s*:/gi, '')
    .replace(/data\s*:\s*text\/html/gi, '')
    .trim();

  if (maxLength > 0 && cleaned.length > maxLength) {
    cleaned = cleaned.slice(0, maxLength);
  }

  return cleaned;
}

/**
 * Validates email format according to RFC 5322 subset and length bounds.
 */
export function isValidEmail(email: unknown): email is string {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  return emailRegex.test(trimmed);
}

/**
 * In-memory sliding window rate limiter.
 * Protects endpoints from credential stuffing, brute-forcing, and denial-of-service.
 */
interface RateLimitRecord {
  count: number;
  resetTime: number;
}

const DEFAULT_MAX_RATE_LIMIT_ENTRIES = 10000;

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  message?: string;
  name?: string;
  maxEntries?: number;
}) {
  const {
    windowMs,
    max,
    message = 'Too many requests, please try again later.',
    name = 'global',
    maxEntries = DEFAULT_MAX_RATE_LIMIT_ENTRIES,
  } = options;
  const hits = new Map<string, RateLimitRecord>();

  const pruneExpired = (now: number) => {
    for (const [k, rec] of hits.entries()) {
      if (now > rec.resetTime) {
        hits.delete(k);
      }
    }
  };

  // Periodically prune expired entries every 2 minutes
  const cleanupTimer = setInterval(() => {
    pruneExpired(Date.now());
  }, 120000);

  // Allow Node process to exit without waiting on the timer
  if (cleanupTimer.unref) {
    cleanupTimer.unref();
  }

  const policyHeader = `${max};w=${Math.ceil(windowMs / 1000)};scope=${name}`;

  return (req: Request, res: Response, next: NextFunction): void => {
    // Derive client IP: handle Cloudflare (cf-connecting-ip), standard X-Forwarded-For, or socket remoteAddress
    const forwardedFor = req.headers['x-forwarded-for'];
    const clientIp = (
      (typeof req.headers['cf-connecting-ip'] === 'string' && req.headers['cf-connecting-ip']) ||
      (typeof forwardedFor === 'string' && forwardedFor.split(',')[0].trim()) ||
      req.socket.remoteAddress ||
      'unknown-ip'
    ).trim();

    const key = `${name}:${clientIp}`;
    const now = Date.now();
    const record = hits.get(key);

    if (!record || now > record.resetTime) {
      if (hits.size >= maxEntries) {
        pruneExpired(now);
        if (hits.size >= maxEntries) {
          const oldestKey = hits.keys().next().value;
          if (oldestKey !== undefined) hits.delete(oldestKey);
        }
      }
      hits.set(key, { count: 1, resetTime: now + windowMs });
      res.setHeader('X-RateLimit-Limit', max);
      res.setHeader('X-RateLimit-Remaining', max - 1);
      res.setHeader('X-RateLimit-Reset', Math.ceil((now + windowMs) / 1000));
      res.setHeader('X-RateLimit-Policy', policyHeader);
      return next();
    }

    record.count += 1;
    const remaining = Math.max(0, max - record.count);
    res.setHeader('X-RateLimit-Limit', max);
    res.setHeader('X-RateLimit-Remaining', remaining);
    res.setHeader('X-RateLimit-Reset', Math.ceil(record.resetTime / 1000));
    res.setHeader('X-RateLimit-Policy', policyHeader);

    if (record.count > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((record.resetTime - now) / 1000));
      res.setHeader('Retry-After', retryAfterSeconds);
      res.status(429).json({
        error: message,
        scope: name,
        retryAfter: retryAfterSeconds,
      });
      return;
    }

    next();
  };
}

/**
 * Strict CORS origin verification and handling.
 */
const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/(?:[a-zA-Z0-9-]+\.)?umbrellamovie\.com$/,
  /^https:\/\/(?:[a-zA-Z0-9-]+\.)?umbrellamovie\.pages\.dev$/,
  /^http:\/\/localhost(?::\d+)?$/,
  /^http:\/\/127\.0\.0\.1(?::\d+)?$/,
];

export function corsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;

  if (origin && typeof origin === 'string') {
    const isAllowed = ALLOWED_ORIGIN_PATTERNS.some((pat) => pat.test(origin));
    if (isAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin');
      res.setHeader('Access-Control-Max-Age', '86400');
      res.setHeader('Vary', 'Origin');
    }
  }

  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }

  next();
}

/**
 * Comprehensive HTTP Security Headers Middleware.
 */
export function securityHeadersMiddleware(isProduction: boolean) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    // Prevent MIME sniffing
    res.setHeader('X-Content-Type-Options', 'nosniff');

    // Protect against clickjacking
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');

    // Enable cross-site scripting filter
    res.setHeader('X-XSS-Protection', '1; mode=block');

    // Control referrer data leakage
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    // Restrict unnecessary browser device features
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');

    // Cross-origin isolation with popup support for ad networks & streaming providers
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

    // Enforce HTTPS in production for 1 year with subdomains and preload
    if (isProduction) {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains; preload'
      );
    }

    next();
  };
}

/**
 * Middleware that blocks requests targeting sensitive files or directory traversal attempts.
 */
export function blockSensitivePathsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const rawPath = req.path.toLowerCase();
  const rawUrl = req.url.toLowerCase();

  // Check for path traversal, hidden/sensitive files, and WordPress/CMS vulnerability scanner probes
  const forbiddenPatterns = [
    /\/\.env/i,
    /\/\.git/i,
    /\/\.aistudio/i,
    /\/\.aws/i,
    /\/\.ssh/i,
    /\/\.npmrc/i,
    /\/\.vscode/i,
    /\/\.idea/i,
    /\/\.ds_store/i,
    /\/wrangler\./i,
    /\/package(?:-lock)?\.json/i,
    /\/bun\.lock/i,
    /\/data\/umbrella-db/i,
    /\/server\.(ts|js)/i,
    /\/server\//i,
    /\.\./,          // Directory traversal
    /%2e%2e/i,      // URL-encoded ..
    /\/wp-(?:admin|login|content|includes|json|config)/i,
    /\/wordpress/i,
    /\/xmlrpc\.php/i,
    /\/(?:phpmyadmin|pma|adminer|mysql|myadmin)(?:\/|$)/i,
    /\/cgi-bin(?:\/|$)/i,
    /\/vendor\/phpunit/i,
    /\/actuator(?:\/|$)/i,
    /\.(?:php\d*|phtml|asp|aspx|jsp|cgi|sh|sql|bak|old|swp|ini|ya?ml|toml)(?:$|\?)/i,
  ];

  for (const pattern of forbiddenPatterns) {
    if (pattern.test(rawPath) || pattern.test(rawUrl)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  }

  next();
}

/**
 * Production-hardened Global Error Handler:
 * Prevents stack trace or sensitive file path leakage in error responses.
 */
export function globalErrorHandler(isProduction: boolean) {
  return (err: any, _req: Request, res: Response, _next: NextFunction): void => {
    const status = typeof err.status === 'number' ? err.status : 500;
    
    // Log complete stack on the server for admin diagnostics
    console.error(`[Security Log] Unhandled Error [${status}]:`, err?.message || err);
    if (!isProduction && err?.stack) {
      console.error(err.stack);
    }

    // In production, never expose internal stack traces or database errors to the client
    const clientMessage = isProduction
      ? (status === 404 ? 'Resource not found.' : 'An unexpected error occurred. Please try again.')
      : err?.message || 'Internal Server Error';

    res.status(status).json({
      error: clientMessage,
    });
  };
}
