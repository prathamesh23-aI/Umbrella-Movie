import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import express from 'express';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import {
  attachOptionalAuth,
  clearSessionCookie,
  hashPassword,
  requireAuth,
  setSessionCookie,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  generateId,
  getDb,
  isAllowedForProfile,
  saveDb,
  toPublicUser,
} from './server/db.ts';
import {
  uploadToCloudinary,
  isCloudinaryConfigured,
  cloudinaryCloudName,
} from './server/cloudinary.ts';
import {
  blockSensitivePathsMiddleware,
  corsMiddleware,
  createRateLimiter,
  escapeHtml,
  globalErrorHandler,
  isValidEmail,
  sanitizeText,
  securityHeadersMiddleware,
} from './server/security.ts';
import type {
  AdAnalyticsResponse,
  AdCampaign,
  AdConsentLevel,
  AdDecisionResponse,
  AdDeviceTarget,
  AdFormat,
  AdPlacement,
  AdUnavailableReason,
  AuthMeResponse,
  CatalogResponse,
  CountryRevenueStat,
  FormatRevenueStat,
  GenreSummary,
  MaturityRating,
  MovieItem,
  NotificationItem,
  NotificationsResponse,
} from './src/types/umbrella.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function requireRole(...roles: Array<'super_admin' | 'admin' | 'content_manager'>) {
  return (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    const user = req.authUserId
      ? getDb().users.find((record) => record.id === req.authUserId)
      : undefined;
    if (!user || !roles.includes(user.role as (typeof roles)[number])) {
      res.status(user ? 403 : 401).json({ error: 'You do not have access to this action.' });
      return;
    }
    next();
  };
}

function triggerSitemapUpdate(): void {
  try {
    const cp = spawn('node', ['scripts/generate-sitemap.js'], { detached: true, stdio: 'ignore' });
    cp.unref();
  } catch (err) {
    console.error('Failed to trigger sitemap update:', err);
  }
}

async function startServer() {
  if (isProduction && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
    console.warn(
      '⚠️ Warning: SESSION_SECRET is not configured or shorter than 32 characters in production. Using a secure generated session key. For permanent session persistence across restarts, configure SESSION_SECRET in Render Environment Variables.'
    );
  }
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Core Security & Defense Middleware
  app.use(securityHeadersMiddleware(isProduction));
  app.use(blockSensitivePathsMiddleware);
  app.use(corsMiddleware);

  // Dedicated Rate Limiting Layers
  const authLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 10,
    message: 'Too many authentication attempts. Please wait 5 minutes before trying again.',
    name: 'auth',
  });

  const sensitiveLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 30,
    message: 'Too many requests. Please wait a few minutes before trying again.',
    name: 'sensitive',
  });

  const generalApiLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 300,
    message: 'Rate limit exceeded. Please slow down your requests.',
    name: 'api',
  });

  app.use('/api', generalApiLimiter);

  // High-performance gzip network compression relay
  app.use((req, res, next) => {
    const acceptEncoding = (req.headers['accept-encoding'] as string) || '';
    if (!acceptEncoding.includes('gzip')) return next();

    const originalSend = res.send.bind(res);
    res.send = function (body: any) {
      if (typeof body === 'string' || Buffer.isBuffer(body)) {
        const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
        if (buffer.length > 1024) {
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.removeHeader('Content-Length');
          const compressed = zlib.gzipSync(buffer);
          return originalSend(compressed);
        }
      }
      return originalSend(body);
    };
    next();
  });
  app.use(express.json({ limit: '12mb' }));
  app.use(cookieParser());
  app.use(attachOptionalAuth);

  // Serve generated artwork consistently in both development and production builds
  app.use(
    '/src/assets/images',
    express.static(path.resolve(process.cwd(), 'src/assets/images'))
  );

  // Health probe
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'umbrella-movie' });
  });

  // Sitemap with strict XML content-type and canonical Link header for Google Search Console
  app.get('/sitemap.xml', (_req, res) => {
    const sitemapPath = path.resolve(process.cwd(), 'dist/sitemap.xml');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Link', '<https://umbrellamovie.com/sitemap.xml>; rel="canonical"');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
    res.sendFile(sitemapPath);
  });

  // Dynamic WebVTT subtitle generator for each catalog title
  app.get('/api/subtitles/:slug/:lang.vtt', (req, res) => {
    const { slug, lang } = req.params;
    const db = getDb();
    const movie = db.movies.find((m) => m.slug === slug);
    const title = movie?.title ?? 'Umbrella Movie';

    const cuesEn = `WEBVTT

00:00:01.000 --> 00:00:05.500
Welcome to Umbrella Movie — ${title}

00:00:06.000 --> 00:00:11.500
[Atmospheric cinema score swells]

00:00:12.000 --> 00:00:18.000
Every Story. One Destination. (${movie?.licenseLabel ?? 'Authorized Stream'})

00:00:20.000 --> 00:00:26.000
Use Space to play/pause, F for fullscreen, or Skip Intro when prompted.
`;

    const cuesEs = `WEBVTT

00:00:01.000 --> 00:00:05.500
Bienvenido a Umbrella Movie — ${title}

00:00:06.000 --> 00:00:11.500
[La música cinematográfica ambiental comienza]

00:00:12.000 --> 00:00:18.000
Cada Historia. Un Solo Destino. (${movie?.licenseLabel ?? 'Transmisión Autorizada'})

00:00:20.000 --> 00:00:26.000
Usa Espacio para reproducir o pausar y F para pantalla completa.
`;

    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(lang === 'es' ? cuesEs : cuesEn);
  });

  let defaultCatalogCache: CatalogResponse | null = null;

  // Catalog discovery, search, and multi-facet filtering
  app.get('/api/catalog', (req: AuthenticatedRequest, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const type = typeof req.query.type === 'string' ? req.query.type : '';
    const genre = typeof req.query.genre === 'string' ? req.query.genre : '';
    const year = typeof req.query.year === 'string' ? Number(req.query.year) : 0;
    const minRating =
      typeof req.query.minRating === 'string' ? Number(req.query.minRating) : 0;
    const language = typeof req.query.language === 'string' ? req.query.language : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'popular';

    const isDefaultRequest =
      !q && !type && !genre && !year && !minRating && !language && (sort === 'popular' || !sort) && !req.authUserId;

    if (isDefaultRequest && defaultCatalogCache) {
      res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
      res.json(defaultCatalogCache);
      return;
    }

    const db = getDb();
    const user = req.authUserId
      ? db.users.find((u) => u.id === req.authUserId) ?? null
      : null;
    const activeProfile = user
      ? db.profiles.find((p) => p.id === user.activeProfileId) ?? null
      : null;

    const profileVisible = db.movies.filter((m) => isAllowedForProfile(m, activeProfile));

    let filtered = [...profileVisible];
    if (q) {
      filtered = filtered.filter((m) => {
        const castMatch = m.cast.some((c) => c.name.toLowerCase().includes(q));
        const genreMatch = m.genres.some((g) => g.toLowerCase().includes(q));
        return (
          m.title.toLowerCase().includes(q) ||
          m.director.toLowerCase().includes(q) ||
          m.synopsis.toLowerCase().includes(q) ||
          m.language.toLowerCase().includes(q) ||
          m.country.toLowerCase().includes(q) ||
          String(m.releaseYear).includes(q) ||
          castMatch ||
          genreMatch
        );
      });
    }
    if (type === 'movie' || type === 'series') {
      filtered = filtered.filter((m) => m.type === type);
    }
    if (genre && genre !== 'All') {
      filtered = filtered.filter((m) =>
        m.genres.some((g) => g.toLowerCase() === genre.toLowerCase())
      );
    }
    if (year > 0) {
      filtered = filtered.filter((m) => m.releaseYear === year);
    }
    if (minRating > 0) {
      filtered = filtered.filter((m) => m.imdbRating >= minRating);
    }
    if (language && language !== 'All') {
      filtered = filtered.filter(
        (m) => m.language.toLowerCase() === language.toLowerCase()
      );
    }

    if (sort === 'rating') {
      filtered.sort((a, b) => b.imdbRating - a.imdbRating);
    } else if (sort === 'newest') {
      filtered.sort((a, b) => b.releaseYear - a.releaseYear);
    } else {
      filtered.sort((a, b) => b.popularityScore - a.popularityScore);
    }

    // Build genre summaries
    const genreMap = new Map<string, { count: number; backdropUrl: string }>();
    for (const movie of profileVisible) {
      for (const g of movie.genres) {
        const existing = genreMap.get(g);
        if (existing) {
          existing.count += 1;
        } else {
          genreMap.set(g, { count: 1, backdropUrl: movie.backdropUrl });
        }
      }
    }

    const genreDescriptions: Record<string, string> = {
      'Sci-Fi': 'Near-future visions, orbital voyages, and cybernetic worlds',
      Fantasy: 'Mythic quests, ancient citadels, and elemental legends',
      Animation: 'Hand-crafted 3D storytelling from global open studios',
      Action: 'High-stakes espionage, kinetic choreography, and rescues',
      Comedy: 'Slapstick meadows, sharp dialogue, and playful twists',
      Drama: 'Character-driven cinema with emotional depth',
      Adventure: 'Expeditions across frozen peaks and uncharted horizons',
      Family: 'Warm stories rated for every generation',
      Thriller: 'Midnight mysteries, vaults, and high-tension suspense',
      Mystery: 'Labyrinths, hidden motives, and surreal enigmas',
    };

    const genres: GenreSummary[] = Array.from(genreMap.entries())
      .map(([name, info]) => ({
        name,
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: genreDescriptions[name] || 'Curated titles from global cinema',
        count: info.count,
        backdropUrl: info.backdropUrl,
      }))
      .sort((a, b) => b.count - a.count);

    // Personalized recommendations based on watchlist/history if signed in
    let recommended = [...profileVisible].sort(
      (a, b) => b.imdbRating - a.imdbRating
    );
    if (activeProfile) {
      const likedIds = new Set(
        db.watchlists
          .filter((w) => w.profileId === activeProfile.id)
          .map((w) => w.movieId)
      );
      const preferredGenres = new Set<string>();
      for (const m of profileVisible) {
        if (likedIds.has(m.id)) {
          m.genres.forEach((g) => preferredGenres.add(g));
        }
      }
      if (preferredGenres.size > 0) {
        recommended = [...profileVisible].sort((a, b) => {
          const scoreA =
            a.genres.filter((g) => preferredGenres.has(g)).length * 10 +
            a.imdbRating;
          const scoreB =
            b.genres.filter((g) => preferredGenres.has(g)).length * 10 +
            b.imdbRating;
          return scoreB - scoreA;
        });
      }
    }

    const toCatalogCard = (m: MovieItem): MovieItem => {
      if (m.episodes && m.episodes.length > 0) {
        const copy = { ...m };
        copy.episodeCount = m.episodes.length;
        delete copy.episodes;
        return copy;
      }
      return m;
    };

    const allCatalogItems = filtered.map((m) => ({
      ...m,
      episodeCount: m.episodes ? m.episodes.length : 0,
    }));
    const lightHero = profileVisible
      .filter((m) => m.isHeroFeatured)
      .sort((a, b) => {
        if (a.heroRank && b.heroRank) return a.heroRank - b.heroRank;
        if (a.heroRank) return -1;
        if (b.heroRank) return 1;
        if (a.recentUpdateRank && b.recentUpdateRank) return a.recentUpdateRank - b.recentUpdateRank;
        if (a.recentUpdateRank) return -1;
        if (b.recentUpdateRank) return 1;
        return (b.popularityScore || 0) - (a.popularityScore || 0);
      })
      .slice(0, 16)
      .map(toCatalogCard);
    const lightTrending = profileVisible
      .filter((m) => m.isTrending)
      .sort((a, b) => b.popularityScore - a.popularityScore)
      .slice(0, 30)
      .map(toCatalogCard);
    const lightPopular = [...profileVisible]
      .sort((a, b) => b.popularityScore - a.popularityScore)
      .slice(0, 30)
      .map(toCatalogCard);
    const lightRecentlyAdded = profileVisible
      .filter((m) => m.isRecentlyAdded)
      .sort((a, b) => {
        const aRank = a.heroRank || a.recentUpdateRank || 9999;
        const bRank = b.heroRank || b.recentUpdateRank || 9999;
        if (aRank !== bRank) return aRank - bRank;
        const aServers = a.embedServers && a.embedServers.length > 0 ? 1 : 0;
        const bServers = b.embedServers && b.embedServers.length > 0 ? 1 : 0;
        if (bServers !== aServers) return bServers - aServers;
        if ((b.releaseYear || 0) !== (a.releaseYear || 0)) return (b.releaseYear || 0) - (a.releaseYear || 0);
        return (b.popularityScore || 0) - (a.popularityScore || 0);
      })
      .slice(0, 36)
      .map(toCatalogCard);
    const lightTopRated = [...profileVisible]
      .sort((a, b) => b.imdbRating - a.imdbRating)
      .slice(0, 30)
      .map(toCatalogCard);
    const lightRecommended = recommended.slice(0, 30).map(toCatalogCard);

    const response: CatalogResponse = {
      heroItems: lightHero,
      trending: lightTrending,
      popular: lightPopular,
      recentlyAdded: lightRecentlyAdded,
      topRated: lightTopRated,
      recommended: lightRecommended,
      allItems: allCatalogItems,
      genres,
      collections: db.collections,
      trendingSearches: db.trendingSearches,
    };

    if (isDefaultRequest) {
      defaultCatalogCache = response;
    }

    res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
    res.json(response);
  });

  // Single movie / series detail endpoint with similar titles
  app.get('/api/movies/:slug', (req, res) => {
    const db = getDb();
    const movie = db.movies.find((m) => m.slug === req.params.slug);
    if (!movie) {
      res.status(404).json({ error: 'Title not found in catalog.' });
      return;
    }

    const similar: MovieItem[] = db.movies
      .filter((m) => m.id !== movie.id)
      .map((candidate) => {
        const sharedGenres = candidate.genres.filter((g) =>
          movie.genres.includes(g)
        ).length;
        return { candidate, score: sharedGenres * 10 + candidate.imdbRating };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((entry) => entry.candidate);

    res.json({ movie, similar });
  });

  // Auth: Get current session & dashboard state
  app.get('/api/auth/me', (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const userRecord = req.authUserId
      ? db.users.find((u) => u.id === req.authUserId) ?? null
      : null;

    if (!userRecord) {
      const empty: AuthMeResponse = {
        user: null,
        profiles: [],
        activeProfile: null,
        watchlistIds: [],
        continueWatching: [],
        watchHistory: [],
      };
      res.json(empty);
      return;
    }

    const profiles = db.profiles.filter((p) => p.userId === userRecord.id);
    const activeProfile =
      profiles.find((p) => p.id === userRecord.activeProfileId) || profiles[0] || null;

    const watchlistIds = activeProfile
      ? db.watchlists
          .filter((w) => w.profileId === activeProfile.id)
          .map((w) => w.movieId)
      : [];

    const continueWatching = activeProfile
      ? db.watchProgress
          .filter(
            (wp) =>
              wp.profileId === activeProfile.id &&
              !wp.completed &&
              wp.positionSeconds > 5
          )
          .sort(
            (a, b) =>
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          )
          .map((wp) => {
            const movie = db.movies.find((m) => m.id === wp.movieId);
            if (!movie) return null;
            const episode = wp.episodeId
              ? movie.episodes?.find((e) => e.id === wp.episodeId)
              : undefined;
            return { movie, episode, progress: wp };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null)
      : [];

    const watchHistory = activeProfile
      ? db.watchHistory
          .filter((wh) => wh.profileId === activeProfile.id)
          .sort(
            (a, b) =>
              new Date(b.watchedAt).getTime() - new Date(a.watchedAt).getTime()
          )
          .slice(0, 20)
          .map((wh) => {
            const movie = db.movies.find((m) => m.id === wh.movieId);
            if (!movie) return null;
            return {
              movie,
              watchedAt: wh.watchedAt,
              episodeId: wh.episodeId,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null)
      : [];

    res.json({
      user: toPublicUser(userRecord),
      profiles,
      activeProfile,
      watchlistIds,
      continueWatching,
      watchHistory,
    } satisfies AuthMeResponse);
  });

  // Auth: Sign Up
  app.post('/api/auth/signup', authLimiter, (req, res) => {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';
    const rawDisplayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName : '';
    const displayName = sanitizeText(rawDisplayName, 48);

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res
        .status(400)
        .json({ error: 'Password must be between 8 and 128 characters long.' });
      return;
    }
    if (!displayName || displayName.length < 2) {
      res.status(400).json({ error: 'Please enter a valid display name (at least 2 characters).' });
      return;
    }

    const db = getDb();
    if (db.users.some((u) => u.email === email)) {
      res
        .status(409)
        .json({ error: 'An account with this email already exists.' });
      return;
    }

    const userId = generateId('user');
    const profileId = generateId('profile');

    db.users.push({
      id: userId,
      email,
      displayName,
      passwordHash: hashPassword(password),
      role: 'free_user',
      emailVerified: true,
      activeProfileId: profileId,
      preferences: {
        autoplayNext: true,
        defaultQuality: 'Auto (HLS)',
        defaultSubtitleLang: 'en',
        playbackSpeed: 1,
      },
      createdAt: new Date().toISOString(),
    });

    db.profiles.push({
      id: profileId,
      userId,
      name: displayName.split(' ')[0] || 'Viewer',
      isKids: false,
      maxMaturity: 'R',
      preferredLanguage: 'English',
      avatarColor: '#FFC400',
    });

    saveDb();
    setSessionCookie(res, userId);
    res.status(201).json({ ok: true });
  });

  // Auth: Login
  app.post('/api/auth/login', authLimiter, (req, res) => {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password || password.length < 8 || password.length > 128) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.email === email);
    // The checked-in development database includes a public demo account.
    // Never allow that known credential to authenticate against production.
    if (
      !user ||
      (isProduction && user.id === 'user-demo-umbrella') ||
      !verifyPassword(password, user.passwordHash)
    ) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    setSessionCookie(res, user.id);
    res.json({ ok: true });
  });

  // Auth: Logout
  app.post('/api/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Auth: Change Password
  app.post('/api/auth/change-password', requireAuth, authLimiter, (req: AuthenticatedRequest, res) => {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (newPassword.length < 8 || newPassword.length > 128) {
      res
        .status(400)
        .json({ error: 'New password must be between 8 and 128 characters long.' });
      return;
    }
    if (currentPassword.length < 8 || currentPassword.length > 128) {
      res
        .status(400)
        .json({ error: 'Current password is invalid.' });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUserId);
    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }

    user.passwordHash = hashPassword(newPassword);
    saveDb();
    res.json({ ok: true });
  });

  // Profiles: Create profile
  app.post('/api/profiles', requireAuth, (req: AuthenticatedRequest, res) => {
    const rawName = typeof req.body?.name === 'string' ? req.body.name : '';
    const name = sanitizeText(rawName, 24);
    const isKids = Boolean(req.body?.isKids);
    const maxMaturity: MaturityRating = isKids ? 'PG' : 'R';
    const preferredLanguage =
      typeof req.body?.preferredLanguage === 'string'
        ? req.body.preferredLanguage
        : 'English';

    if (!name || name.length > 24) {
      res
        .status(400)
        .json({ error: 'Profile name must be between 1 and 24 characters.' });
      return;
    }

    const db = getDb();
    const userProfiles = db.profiles.filter((p) => p.userId === req.authUserId);
    if (userProfiles.length >= 5) {
      res.status(400).json({ error: 'Maximum of 5 profiles allowed per account.' });
      return;
    }

    const colors = ['#FFC400', '#E53935', '#38BDF8', '#34D399', '#A78BFA'];
    const profile = {
      id: generateId('profile'),
      userId: req.authUserId!,
      name,
      isKids,
      maxMaturity,
      preferredLanguage,
      avatarColor: colors[userProfiles.length % colors.length],
    };

    db.profiles.push(profile);
    saveDb();
    res.status(201).json({ profile });
  });

  // Profiles: Switch active profile
  app.post('/api/profiles/:id/activate', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUserId);
    const profile = db.profiles.find(
      (p) => p.id === req.params.id && p.userId === req.authUserId
    );
    if (!user || !profile) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    user.activeProfileId = profile.id;
    saveDb();
    res.json({ activeProfile: profile });
  });

  // Account: Update playback preferences
  app.patch('/api/account/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUserId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const body = req.body ?? {};
    if (typeof body.autoplayNext === 'boolean') {
      user.preferences.autoplayNext = body.autoplayNext;
    }
    if (
      body.defaultQuality === 'Auto (HLS)' ||
      body.defaultQuality === '1080p' ||
      body.defaultQuality === '720p' ||
      body.defaultQuality === '480p'
    ) {
      user.preferences.defaultQuality = body.defaultQuality;
    }
    if (typeof body.defaultSubtitleLang === 'string') {
      user.preferences.defaultSubtitleLang = body.defaultSubtitleLang;
    }
    if (typeof body.playbackSpeed === 'number' && body.playbackSpeed >= 0.5 && body.playbackSpeed <= 2) {
      user.preferences.playbackSpeed = body.playbackSpeed;
    }
    if (typeof body.personalizedAds === 'boolean') {
      user.preferences.personalizedAds = body.personalizedAds;
    }
    if (typeof body.adRegion === 'string' && body.adRegion.trim()) {
      user.preferences.adRegion = body.adRegion.trim().toUpperCase();
    }

    saveDb();
    res.json({ preferences: user.preferences });
  });

  // Watchlist: Add movie
  app.post('/api/watchlist', requireAuth, (req: AuthenticatedRequest, res) => {
    const movieId = typeof req.body?.movieId === 'string' ? req.body.movieId : '';
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUserId);
    const movie = db.movies.find((m) => m.id === movieId);
    if (!user || !movie) {
      res.status(404).json({ error: 'Title not found.' });
      return;
    }

    const exists = db.watchlists.some(
      (w) => w.profileId === user.activeProfileId && w.movieId === movieId
    );
    if (!exists) {
      db.watchlists.push({
        id: generateId('wl'),
        profileId: user.activeProfileId,
        movieId,
        createdAt: new Date().toISOString(),
      });

      // Trigger a release notification if this newly watchlisted title is a recent premiere
      const alreadyNotified = db.notifications.some(
        (n) =>
          n.targetUserId === user.id &&
          n.movieId === movie.id &&
          n.kind === 'watchlist_release'
      );
      if (!alreadyNotified && (movie.isRecentlyAdded || movie.releaseYear >= 2019)) {
        db.notifications.unshift({
          id: generateId('notif'),
          targetUserId: user.id,
          movieId: movie.id,
          movieSlug: movie.slug,
          movieTitle: movie.title,
          posterUrl: movie.posterUrl,
          kind: 'watchlist_release',
          title: 'Watchlist Title Ready to Stream',
          message: `${movie.title} (${movie.releaseYear}) on your Watchlist is live now.`,
          createdAt: new Date().toISOString(),
          readByUserIds: [],
        });
      }

      saveDb();
    }

    res.status(201).json({ ok: true, movieId });
  });

  // Watchlist: Remove movie
  app.delete('/api/watchlist/:movieId', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUserId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    db.watchlists = db.watchlists.filter(
      (w) =>
        !(
          w.profileId === user.activeProfileId &&
          w.movieId === req.params.movieId
        )
    );
    saveDb();
    res.json({ ok: true });
  });

  // Playback progress & history synchronization
  app.post('/api/progress', requireAuth, (req: AuthenticatedRequest, res) => {
    const movieId = typeof req.body?.movieId === 'string' ? req.body.movieId : '';
    const episodeId =
      typeof req.body?.episodeId === 'string' ? req.body.episodeId : undefined;
    const positionSeconds = Number(req.body?.positionSeconds);
    const durationSeconds = Number(req.body?.durationSeconds);

    if (!movieId || Number.isNaN(positionSeconds) || Number.isNaN(durationSeconds)) {
      res.status(400).json({ error: 'Invalid progress payload.' });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUserId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const completed = durationSeconds > 0 && positionSeconds / durationSeconds >= 0.94;
    const now = new Date().toISOString();

    const existing = db.watchProgress.find(
      (wp) =>
        wp.profileId === user.activeProfileId &&
        wp.movieId === movieId &&
        wp.episodeId === episodeId
    );

    if (existing) {
      existing.positionSeconds = Math.max(0, Math.floor(positionSeconds));
      existing.durationSeconds = Math.max(1, Math.floor(durationSeconds));
      existing.completed = completed;
      existing.updatedAt = now;
    } else {
      db.watchProgress.push({
        id: generateId('wp'),
        profileId: user.activeProfileId,
        movieId,
        episodeId,
        positionSeconds: Math.max(0, Math.floor(positionSeconds)),
        durationSeconds: Math.max(1, Math.floor(durationSeconds)),
        completed,
        updatedAt: now,
      });
    }

    // Upsert recent watch history entry
    db.watchHistory = db.watchHistory.filter(
      (wh) =>
        !(
          wh.profileId === user.activeProfileId &&
          wh.movieId === movieId &&
          wh.episodeId === episodeId
        )
    );
    db.watchHistory.unshift({
      id: generateId('wh'),
      profileId: user.activeProfileId,
      movieId,
      episodeId,
      watchedAt: now,
    });

    saveDb();
    res.json({ ok: true, completed });
  });

  // Playback issue reporting (rate-limited and sanitized against XSS)
  app.post('/api/reports', sensitiveLimiter, (req: AuthenticatedRequest, res) => {
    const movieId = typeof req.body?.movieId === 'string' ? req.body.movieId.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category : 'other';
    const rawDetails = typeof req.body?.details === 'string' ? req.body.details : '';
    const details = sanitizeText(rawDetails, 500);

    if (!movieId || !details) {
      res.status(400).json({ error: 'Please describe the playback issue.' });
      return;
    }

    const db = getDb();
    const movieExists = db.movies.some((m) => m.id === movieId || m.slug === movieId);
    if (!movieExists) {
      res.status(404).json({ error: 'Referenced movie not found.' });
      return;
    }

    const report = {
      id: generateId('rep'),
      userId: req.authUserId,
      movieId,
      category: (
        ['buffering', 'audio_sync', 'subtitles', 'broken_stream', 'other'].includes(
          category
        )
          ? category
          : 'other'
      ) as 'buffering' | 'audio_sync' | 'subtitles' | 'broken_stream' | 'other',
      details,
      createdAt: new Date().toISOString(),
    };

    db.playbackReports.unshift(report);
    if (db.playbackReports.length > 500) {
      db.playbackReports = db.playbackReports.slice(0, 500);
    }
    saveDb();
    res.status(201).json({ ok: true, reportId: report.id });
  });

  // Admin: View playback issues and error reports
  app.get('/api/admin/reports', requireAuth, requireRole('super_admin', 'admin'), (_req, res) => {
    const db = getDb();
    res.json({
      total: db.playbackReports.length,
      reports: db.playbackReports.slice(0, 100),
    });
  });

  // Admin: View registered members list (safe public data only, no password hashes)
  app.get('/api/admin/users', requireAuth, requireRole('super_admin'), (_req, res) => {
    const db = getDb();
    const publicUsers = db.users.map(toPublicUser);
    res.json({
      total: publicUsers.length,
      users: publicUsers,
    });
  });

  // Admin: High-level system statistics and security health overview
  app.get('/api/admin/overview', requireAuth, requireRole('super_admin', 'admin'), (_req, res) => {
    const db = getDb();
    res.json({
      moviesCount: db.movies.length,
      usersCount: db.users.length,
      reportsCount: db.playbackReports.length,
      campaignsCount: db.adCampaigns.length,
      nodeVersion: process.version,
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  // Notifications: List user-relevant watchlist release alerts & new content arrivals
  app.get('/api/notifications', (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewerKey = req.authUserId || 'guest';

    const visible = db.notifications
      .filter(
        (n) =>
          n.targetUserId === 'all' ||
          (req.authUserId && n.targetUserId === req.authUserId)
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .slice(0, 25);

    const items: NotificationItem[] = visible.map((n) => ({
      id: n.id,
      movieId: n.movieId,
      movieSlug: n.movieSlug,
      movieTitle: n.movieTitle,
      posterUrl: n.posterUrl,
      kind: n.kind,
      title: n.title,
      message: n.message,
      createdAt: n.createdAt,
      read: n.readByUserIds.includes(viewerKey),
    }));

    const unreadCount = items.filter((i) => !i.read).length;
    res.json({ notifications: items, unreadCount } satisfies NotificationsResponse);
  });

  // Notifications: Mark single notification read
  app.post('/api/notifications/:id/read', (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewerKey = req.authUserId || 'guest';
    const notif = db.notifications.find((n) => n.id === req.params.id);
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    if (!notif.readByUserIds.includes(viewerKey)) {
      notif.readByUserIds.push(viewerKey);
      saveDb();
    }
    res.json({ ok: true });
  });

  // Notifications: Mark all visible notifications read
  app.post('/api/notifications/read-all', (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewerKey = req.authUserId || 'guest';
    for (const notif of db.notifications) {
      if (
        (notif.targetUserId === 'all' ||
          (req.authUserId && notif.targetUserId === req.authUserId)) &&
        !notif.readByUserIds.includes(viewerKey)
      ) {
        notif.readByUserIds.push(viewerKey);
      }
    }
    saveDb();
    res.json({ ok: true });
  });

  // Notifications: Check for new releases (watchlist release or new arrival, rate-limited)
  app.post('/api/notifications/check-releases', sensitiveLimiter, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = req.authUserId
      ? db.users.find((u) => u.id === req.authUserId) ?? null
      : null;

    let candidateMovie = db.movies.find((m) => m.isRecentlyAdded) || db.movies[0];
    let kind: 'watchlist_release' | 'new_arrival' = 'new_arrival';

    if (user) {
      const userWatchlistIds = db.watchlists
        .filter((w) => w.profileId === user.activeProfileId)
        .map((w) => w.movieId);

      const unalertedWatchlistMovie = db.movies.find(
        (m) =>
          userWatchlistIds.includes(m.id) &&
          !db.notifications.some(
            (n) =>
              n.targetUserId === user.id &&
              n.movieId === m.id &&
              n.kind === 'watchlist_release'
          )
      );

      if (unalertedWatchlistMovie) {
        candidateMovie = unalertedWatchlistMovie;
        kind = 'watchlist_release';
      } else if (userWatchlistIds.length > 0) {
        const randomWlId =
          userWatchlistIds[Math.floor(Math.random() * userWatchlistIds.length)];
        const wlMovie = db.movies.find((m) => m.id === randomWlId);
        if (wlMovie) {
          candidateMovie = wlMovie;
          kind = 'watchlist_release';
        }
      }
    } else {
      const recentMovies = db.movies.filter((m) => m.isRecentlyAdded);
      if (recentMovies.length > 0) {
        candidateMovie =
          recentMovies[Math.floor(Math.random() * recentMovies.length)];
      }
    }

    const created = {
      id: generateId('notif'),
      targetUserId: user ? user.id : ('all' as const),
      movieId: candidateMovie.id,
      movieSlug: candidateMovie.slug,
      movieTitle: candidateMovie.title,
      posterUrl: candidateMovie.posterUrl,
      kind,
      title:
        kind === 'watchlist_release'
          ? 'Watchlist Movie Released'
          : 'New Content Just Arrived',
      message:
        kind === 'watchlist_release'
          ? `${candidateMovie.title} on your Watchlist is now available to stream!`
          : `${candidateMovie.title} (${candidateMovie.releaseYear}) has just been added to Umbrella Movie.`,
      createdAt: new Date().toISOString(),
      readByUserIds: [],
    };

    db.notifications.unshift(created);
    if (db.notifications.length > 100) {
      db.notifications = db.notifications.slice(0, 100);
    }
    saveDb();

    res.status(201).json({
      notification: {
        id: created.id,
        movieId: created.movieId,
        movieSlug: created.movieSlug,
        movieTitle: created.movieTitle,
        posterUrl: created.posterUrl,
        kind: created.kind,
        title: created.title,
        message: created.message,
        createdAt: created.createdAt,
        read: false,
      } satisfies NotificationItem,
    });
  });

  // Cloudinary media status & upload endpoints
  app.get('/api/cloudinary/config', (_req, res) => {
    res.json({
      cloudName: cloudinaryCloudName,
      isConfigured: isCloudinaryConfigured,
    });
  });

  // Protected: Only authorized content managers and admins can upload media to Cloudinary
  app.post(
    '/api/upload/image',
    requireAuth,
    requireRole('super_admin', 'admin', 'content_manager'),
    sensitiveLimiter,
    async (req, res) => {
      const file = req.body?.image || req.body?.file;
      if (!file || typeof file !== 'string') {
        res.status(400).json({ error: 'Please provide a valid image base64 data URI or image URL.' });
        return;
      }
      if (!isCloudinaryConfigured) {
        res.status(503).json({
          error: 'Cloudinary API Secret is not set. Add CLOUDINARY_API_SECRET in your .env file to enable server-side uploads.',
        });
        return;
      }
      try {
        const result = await uploadToCloudinary(file, {
          folder: typeof req.body?.folder === 'string' ? req.body.folder : 'umbrella-movie/posters',
        });
        res.json(result);
      } catch (error) {
        res.status(500).json({ error: error instanceof Error ? error.message : 'Image upload failed.' });
      }
    }
  );

  // Add a new movie to the catalog and broadcast a new_arrival notification
  app.post('/api/movies/import', requireAuth, requireRole('super_admin', 'admin', 'content_manager'), (req, res) => {
    const payload = Array.isArray(req.body) ? req.body : req.body?.movies;
    if (!Array.isArray(payload) || payload.length < 1 || payload.length > 500) {
      res.status(400).json({ error: 'Send between 1 and 500 catalog records in a movies array.' });
      return;
    }

    const invalidIndex = payload.findIndex((item: unknown) => {
      if (!item || typeof item !== 'object') return true;
      const movie = item as Partial<MovieItem>;
      const validText = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
      const validUrl = (value: unknown) => typeof value === 'string' && (value.startsWith('/') || /^https:\/\//i.test(value));
      return !validText(movie.title)
        || !validText(movie.slug)
        || !validText(movie.licenseLabel)
        || !validText(movie.synopsis)
        || !validUrl(movie.posterUrl)
        || !validUrl(movie.backdropUrl)
        || !Number.isInteger(movie.releaseYear)
        || !Number.isInteger(movie.runtimeMinutes)
        || !Array.isArray(movie.genres)
        || !movie.genres.length
        || !Array.isArray(movie.cast)
        || !Array.isArray(movie.mediaAssets)
        || !movie.mediaAssets.length
        || movie.mediaAssets.some((asset) => !asset || !validUrl(asset.url) || !['hls', 'mp4'].includes(asset.format));
    });
    if (invalidIndex >= 0) {
      res.status(400).json({ error: `Catalog record ${invalidIndex + 1} is missing required metadata, license attribution, or valid media URLs.` });
      return;
    }

    const db = getDb();
    const imported: MovieItem[] = [];
    let updated = 0;
    for (const raw of payload as MovieItem[]) {
      const existing = db.movies.find((movie) => movie.slug === raw.slug || (raw.id && movie.id === raw.id));
      const normalized: MovieItem = {
        ...raw,
        id: existing?.id || (typeof raw.id === 'string' && raw.id ? raw.id : generateId('mov')),
        slug: raw.slug.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
        title: raw.title.trim(),
        genres: raw.genres.filter((genre): genre is string => typeof genre === 'string' && Boolean(genre.trim())).map((genre) => genre.trim()),
        cast: raw.cast.map((member) => ({ ...member, id: member.id || generateId('cast') })),
        mediaAssets: raw.mediaAssets.map((asset) => ({ ...asset, id: asset.id || generateId('asset') })),
        subtitles: Array.isArray(raw.subtitles) ? raw.subtitles.map((track) => ({ ...track, id: track.id || generateId('sub') })) : [],
      };
      const index = db.movies.findIndex((movie) => movie.id === normalized.id);
      if (index >= 0) {
        db.movies[index] = normalized;
        updated += 1;
      } else {
        db.movies.unshift(normalized);
      }
      imported.push(normalized);
    }
    saveDb();
    triggerSitemapUpdate();
    res.status(200).json({ imported: imported.length, updated, added: imported.length - updated, movies: imported });
  });

  // Add a single movie to the catalog and broadcast a new_arrival notification
  app.post('/api/movies', requireAuth, requireRole('super_admin', 'admin', 'content_manager'), (req, res) => {
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title : '';
    const title = sanitizeText(rawTitle, 120);
    if (!title) {
      res.status(400).json({ error: 'Movie title is required.' });
      return;
    }

    const db = getDb();
    const baseSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const slug = db.movies.some((m) => m.slug === baseSlug)
      ? `${baseSlug}-${Date.now().toString().slice(-4)}`
      : baseSlug || `movie-${Date.now()}`;

    const releaseStatus =
      req.body?.releaseStatus === 'upcoming' ? 'upcoming' : 'released';
    const releaseYear = Number(req.body?.releaseYear) || new Date().getFullYear();
    const runtimeMinutes = Number(req.body?.runtimeMinutes) || 16;
    const genres =
      Array.isArray(req.body?.genres) && req.body.genres.length > 0
        ? req.body.genres.filter((g: unknown): g is string => typeof g === 'string').map((g: string) => sanitizeText(g, 30))
        : ['Sci-Fi', 'Drama'];

    const samplePoster =
      typeof req.body?.posterUrl === 'string' && req.body.posterUrl.trim()
        ? req.body.posterUrl.trim()
        : '/src/assets/images/poster_starlight_amsterdam.jpg';
    const sampleBackdrop =
      typeof req.body?.backdropUrl === 'string' && req.body.backdropUrl.trim()
        ? req.body.backdropUrl.trim()
        : '/src/assets/images/backdrop_cosmos_laundromat_1794642580088.jpg';

    const newMovie: MovieItem = {
      id: generateId('mov'),
      slug,
      title,
      type: req.body?.type === 'series' ? 'series' : 'movie',
      tagline:
        typeof req.body?.tagline === 'string' && req.body.tagline.trim()
          ? sanitizeText(req.body.tagline, 200)
          : 'Freshly added to Umbrella Movie.',
      synopsis:
        typeof req.body?.synopsis === 'string' && req.body.synopsis.trim()
          ? sanitizeText(req.body.synopsis, 2000)
          : `${title} is now featured in the Umbrella Movie catalog for authorized streaming.`,
      releaseYear,
      runtimeMinutes,
      imdbRating: Number(req.body?.imdbRating) || 8.4,
      popularityScore: 91,
      language:
        typeof req.body?.language === 'string' && req.body.language.trim()
          ? sanitizeText(req.body.language, 40)
          : 'English',
      country:
        typeof req.body?.country === 'string' && req.body.country.trim()
          ? sanitizeText(req.body.country, 40)
          : 'International',
      maturityRating: 'PG-13',
      genres,
      posterUrl: samplePoster,
      backdropUrl: sampleBackdrop,
      trailerUrl:
        'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
      licenseLabel: 'Creative Commons CC-BY · Authorized Showcase',
      director:
        typeof req.body?.director === 'string' && req.body.director.trim()
          ? sanitizeText(req.body.director, 100)
          : 'Umbrella Studios',
      releaseStatus,
      introStartSec: 0,
      introEndSec: 12,
      isTrending: true,
      isRecentlyAdded: releaseStatus === 'released',
      isHeroFeatured: false,
      cast: [
        {
          id: generateId('cast'),
          name: 'Ensemble Cast',
          role: 'Lead Performers',
          department: 'Cast',
        },
      ],
      mediaAssets: [
        {
          id: generateId('asset'),
          quality: '1080p',
          format: 'mp4',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
        },
      ],
      subtitles: [
        { id: generateId('sub'), lang: 'en', label: 'English', url: `/api/subtitles/${slug}/en.vtt` },
        { id: generateId('sub'), lang: 'es', label: 'Español', url: `/api/subtitles/${slug}/es.vtt` },
      ],
    };

    db.movies.unshift(newMovie);

    const notification = {
      id: generateId('notif'),
      targetUserId: 'all' as const,
      movieId: newMovie.id,
      movieSlug: newMovie.slug,
      movieTitle: newMovie.title,
      posterUrl: newMovie.posterUrl,
      kind: 'new_arrival' as const,
      title: 'New Movie Added to Catalog',
      message: `${newMovie.title} (${newMovie.releaseYear}) has just been added to Umbrella Movie.`,
      createdAt: new Date().toISOString(),
      readByUserIds: [],
    };
    db.notifications.unshift(notification);
    saveDb();
    triggerSitemapUpdate();

    res.status(201).json({
      movie: newMovie,
      notification: {
        id: notification.id,
        movieId: notification.movieId,
        movieSlug: notification.movieSlug,
        movieTitle: notification.movieTitle,
        posterUrl: notification.posterUrl,
        kind: notification.kind,
        title: notification.title,
        message: notification.message,
        createdAt: notification.createdAt,
        read: false,
      } satisfies NotificationItem,
    });
  });

  // Mark an upcoming or watchlisted movie as released / newly available and notify subscribers
  app.post('/api/movies/:id/release', requireAuth, requireRole('super_admin', 'admin', 'content_manager'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const movie = db.movies.find((m) => m.id === req.params.id);
    if (!movie) {
      res.status(404).json({ error: 'Movie not found.' });
      return;
    }

    movie.releaseStatus = 'released';
    movie.isRecentlyAdded = true;

    // Find all users who have this movie on any of their profile watchlists
    const matchingProfileIds = new Set(
      db.watchlists.filter((w) => w.movieId === movie.id).map((w) => w.profileId)
    );
    const matchingUserIds = new Set(
      db.profiles
        .filter((p) => matchingProfileIds.has(p.id))
        .map((p) => p.userId)
    );

    let requesterNotification: NotificationItem | null = null;

    for (const targetUid of matchingUserIds) {
      const created = {
        id: generateId('notif'),
        targetUserId: targetUid,
        movieId: movie.id,
        movieSlug: movie.slug,
        movieTitle: movie.title,
        posterUrl: movie.posterUrl,
        kind: 'watchlist_release' as const,
        title: 'Watchlist Movie Released',
        message: `${movie.title} on your Watchlist is now released and ready to stream!`,
        createdAt: new Date().toISOString(),
        readByUserIds: [],
      };
      db.notifications.unshift(created);
      if (req.authUserId && targetUid === req.authUserId) {
        requesterNotification = {
          id: created.id,
          movieId: created.movieId,
          movieSlug: created.movieSlug,
          movieTitle: created.movieTitle,
          posterUrl: created.posterUrl,
          kind: created.kind,
          title: created.title,
          message: created.message,
          createdAt: created.createdAt,
          read: false,
        };
      }
    }

    const broadcast = {
      id: generateId('notif'),
      targetUserId: 'all' as const,
      movieId: movie.id,
      movieSlug: movie.slug,
      movieTitle: movie.title,
      posterUrl: movie.posterUrl,
      kind: 'new_arrival' as const,
      title: 'New Release Available Now',
      message: `${movie.title} (${movie.releaseYear}) has just been released on Umbrella Movie.`,
      createdAt: new Date().toISOString(),
      readByUserIds: [],
    };
    db.notifications.unshift(broadcast);
    saveDb();
    triggerSitemapUpdate();

    res.status(201).json({
      movie,
      notification:
        requesterNotification ??
        ({
          id: broadcast.id,
          movieId: broadcast.movieId,
          movieSlug: broadcast.movieSlug,
          movieTitle: broadcast.movieTitle,
          posterUrl: broadcast.posterUrl,
          kind: broadcast.kind,
          title: broadcast.title,
          message: broadcast.message,
          createdAt: broadcast.createdAt,
          read: false,
        } satisfies NotificationItem),
    });
  });

  // =========================================================================
  // Advertising Revenue Management Service (/api/ads/*)
  // =========================================================================

  const COUNTRY_META: Record<string, { name: string; cpmMultiplier: number }> = {
    US: { name: 'United States', cpmMultiplier: 1.15 },
    UK: { name: 'United Kingdom', cpmMultiplier: 1.08 },
    DE: { name: 'Germany', cpmMultiplier: 1.05 },
    JP: { name: 'Japan', cpmMultiplier: 1.1 },
    NL: { name: 'Netherlands', cpmMultiplier: 1.02 },
    BR: { name: 'Brazil', cpmMultiplier: 0.78 },
    IN: { name: 'India', cpmMultiplier: 0.75 },
  };

  const FORMAT_LABELS: Record<AdFormat, string> = {
    display_banner: 'Display Banners',
    native_ad: 'Native Advertisements',
    video_preroll: 'Video Pre-Roll',
    video_midroll: 'Video Mid-Roll',
    sponsored_placement: 'Sponsored Placements',
  };

  // Decide & serve a context-aware advertisement placement
  app.get('/api/ads/decide', (req, res) => {
    const db = getDb();
    const placement = (
      typeof req.query.placement === 'string' ? req.query.placement : 'homepage'
    ) as AdPlacement;
    const requestedFormat =
      typeof req.query.format === 'string' && req.query.format
        ? (req.query.format as AdFormat)
        : undefined;
    const country =
      typeof req.query.country === 'string' && req.query.country.trim()
        ? req.query.country.trim().toUpperCase()
        : 'US';
    const device: 'desktop' | 'mobile' =
      req.query.device === 'mobile' ? 'mobile' : 'desktop';
    const consentLevel: AdConsentLevel =
      req.query.consent === 'contextual_only' ? 'contextual_only' : 'personalized';
    const simulateBlocked = req.query.simulateAdBlock === '1';

    const todayIso = new Date().toISOString().slice(0, 10);

    const eligible = db.adCampaigns.filter((c) => {
      if (c.status !== 'active') return false;
      if (c.startDate && c.startDate > todayIso) return false;
      if (c.endDate && c.endDate < todayIso) return false;
      if (!c.placements.includes(placement)) return false;
      if (requestedFormat && c.format !== requestedFormat) return false;
      if (
        !c.targetCountries.includes('ALL') &&
        !c.targetCountries.includes(country)
      ) {
        return false;
      }
      if (c.targetDevices !== 'all' && c.targetDevices !== device) {
        return false;
      }
      return true;
    });

    // Fallback to any active campaign matching format or placement if strict filter has no match
    const selectedCampaign =
      eligible[0] ??
      db.adCampaigns.find(
        (c) =>
          c.status === 'active' &&
          (requestedFormat ? c.format === requestedFormat : c.placements.includes(placement))
      ) ??
      db.adCampaigns.find((c) => c.status === 'active') ??
      null;

    const countryMult = COUNTRY_META[country]?.cpmMultiplier ?? 1.0;
    const consentMult = consentLevel === 'personalized' ? 1.0 : 0.88;
    const effectiveCpmUsd = selectedCampaign
      ? Number((selectedCampaign.cpmUsd * countryMult * consentMult).toFixed(2))
      : 0;

    const requestId = generateId('adreq');
    const now = new Date().toISOString();

    if (selectedCampaign) {
      db.adEvents.unshift({
        id: requestId,
        campaignId: selectedCampaign.id,
        campaignTitle: selectedCampaign.title,
        advertiser: selectedCampaign.advertiser,
        placement,
        format: selectedCampaign.format,
        country,
        device,
        consentLevel,
        status: 'requested',
        clicked: false,
        cpmUsd: effectiveCpmUsd,
        cpcUsd: selectedCampaign.cpcUsd,
        revenueUsd: 0,
        createdAt: now,
        updatedAt: now,
      });

      if (db.adEvents.length > 600) {
        db.adEvents = db.adEvents.slice(0, 600);
      }
      saveDb();
    }

    if (simulateBlocked) {
      const blockedResponse: AdDecisionResponse = {
        requestId,
        campaign: null,
        country,
        device,
        consentLevel,
        providerStatus: 'blocked',
        effectiveCpmUsd: 0,
      };
      res.json(blockedResponse);
      return;
    }

    const decision: AdDecisionResponse = {
      requestId,
      campaign: selectedCampaign,
      country,
      device,
      consentLevel,
      providerStatus: selectedCampaign ? 'ok' : 'no_fill',
      effectiveCpmUsd,
    };
    res.json(decision);
  });

  // Server-validated impression, click, and unavailable-placement tracking (anti-fraud deduplicated)
  app.post('/api/ads/event', (req, res) => {
    const requestId =
      typeof req.body?.requestId === 'string' ? req.body.requestId.trim() : '';
    const eventType =
      typeof req.body?.eventType === 'string' ? req.body.eventType : '';
    const unavailableReason =
      typeof req.body?.reason === 'string'
        ? (req.body.reason as AdUnavailableReason)
        : undefined;

    if (!requestId) {
      res.status(400).json({ error: 'Valid requestId is required.' });
      return;
    }

    const db = getDb();
    const record = db.adEvents.find((e) => e.id === requestId);
    if (!record) {
      res.status(404).json({ error: 'Ad request token not found.' });
      return;
    }

    const now = new Date().toISOString();

    if (eventType === 'impression') {
      // Only credit impression once per verified requestId
      if (record.status === 'requested') {
        record.status = 'impression';
        record.revenueUsd = Number(
          (record.revenueUsd + record.cpmUsd / 1000).toFixed(4)
        );
        record.updatedAt = now;
        saveDb();
      }
      res.json({ ok: true, status: record.status, revenueUsd: record.revenueUsd });
      return;
    }

    if (eventType === 'click') {
      // Only credit click if an impression was rendered and click hasn't already been counted
      if (record.status === 'impression' && !record.clicked) {
        record.clicked = true;
        record.revenueUsd = Number(
          (record.revenueUsd + record.cpcUsd).toFixed(4)
        );
        record.updatedAt = now;
        saveDb();
      }
      res.json({ ok: true, clicked: record.clicked, revenueUsd: record.revenueUsd });
      return;
    }

    if (eventType === 'unavailable') {
      if (record.status === 'requested') {
        record.status = 'unavailable';
        record.unavailableReason =
          unavailableReason || 'provider_response_blocked';
        record.revenueUsd = 0;
        record.updatedAt = now;
        saveDb();
      }
      res.json({ ok: true, status: record.status });
      return;
    }

    res.status(400).json({ error: 'Unsupported ad eventType.' });
  });

  // Revenue Analytics & Campaign Performance Aggregation
  app.get('/api/ads/analytics', requireAuth, requireRole('super_admin', 'admin'), (_req, res) => {
    const db = getDb();
    const events = db.adEvents;

    const adRequests = events.length;
    const successfulImpressions = events.filter(
      (e) => e.status === 'impression'
    ).length;
    const unavailablePlacements = events.filter(
      (e) => e.status === 'unavailable'
    ).length;
    const clicks = events.filter((e) => e.clicked).length;
    const estimatedRevenueUsd = Number(
      events.reduce((sum, e) => sum + e.revenueUsd, 0).toFixed(2)
    );

    const impressionEvents = events.filter((e) => e.status === 'impression');
    const fillRatePercent =
      adRequests > 0
        ? Number(((successfulImpressions / adRequests) * 100).toFixed(1))
        : 0;
    const ctrPercent =
      successfulImpressions > 0
        ? Number(((clicks / successfulImpressions) * 100).toFixed(2))
        : 0;
    const effectiveCpmUsd =
      impressionEvents.length > 0
        ? Number(
            (
              impressionEvents.reduce((sum, e) => sum + e.cpmUsd, 0) /
              impressionEvents.length
            ).toFixed(2)
          )
        : 0;

    // Country-wise revenue breakdown
    const countryCodes = Array.from(
      new Set([...Object.keys(COUNTRY_META), ...events.map((e) => e.country)])
    );
    const countryBreakdown: CountryRevenueStat[] = countryCodes
      .map((code) => {
        const subset = events.filter((e) => e.country === code);
        const reqCount = subset.length;
        const impSubset = subset.filter((e) => e.status === 'impression');
        const impCount = impSubset.length;
        const unavailCount = subset.filter(
          (e) => e.status === 'unavailable'
        ).length;
        const clickCount = subset.filter((e) => e.clicked).length;
        const rev = Number(
          subset.reduce((sum, e) => sum + e.revenueUsd, 0).toFixed(2)
        );
        return {
          countryCode: code,
          countryName: COUNTRY_META[code]?.name || code,
          adRequests: reqCount,
          impressions: impCount,
          unavailablePlacements: unavailCount,
          clicks: clickCount,
          fillRatePercent:
            reqCount > 0 ? Number(((impCount / reqCount) * 100).toFixed(1)) : 0,
          ctrPercent:
            impCount > 0
              ? Number(((clickCount / impCount) * 100).toFixed(2))
              : 0,
          effectiveCpmUsd:
            impCount > 0
              ? Number(
                  (
                    impSubset.reduce((sum, e) => sum + e.cpmUsd, 0) / impCount
                  ).toFixed(2)
                )
              : 0,
          estimatedRevenueUsd: rev,
        };
      })
      .filter((c) => c.adRequests > 0)
      .sort((a, b) => b.estimatedRevenueUsd - a.estimatedRevenueUsd);

    // Format breakdown
    const allFormats: AdFormat[] = [
      'display_banner',
      'native_ad',
      'video_preroll',
      'video_midroll',
      'sponsored_placement',
    ];
    const formatBreakdown: FormatRevenueStat[] = allFormats.map((fmt) => {
      const subset = events.filter((e) => e.format === fmt);
      const reqCount = subset.length;
      const impCount = subset.filter((e) => e.status === 'impression').length;
      const unavailCount = subset.filter(
        (e) => e.status === 'unavailable'
      ).length;
      const clickCount = subset.filter((e) => e.clicked).length;
      const rev = Number(
        subset.reduce((sum, e) => sum + e.revenueUsd, 0).toFixed(2)
      );
      return {
        format: fmt,
        label: FORMAT_LABELS[fmt],
        adRequests: reqCount,
        impressions: impCount,
        unavailablePlacements: unavailCount,
        clicks: clickCount,
        fillRatePercent:
          reqCount > 0 ? Number(((impCount / reqCount) * 100).toFixed(1)) : 0,
        ctrPercent:
          impCount > 0 ? Number(((clickCount / impCount) * 100).toFixed(2)) : 0,
        estimatedRevenueUsd: rev,
      };
    });

    const analytics: AdAnalyticsResponse = {
      businessModel: {
        primaryRevenue: 'Advertising',
        secondaryRevenue: 'None',
        premiumMembership: false,
        donations: false,
      },
      totals: {
        adRequests,
        successfulImpressions,
        unavailablePlacements,
        clicks,
        fillRatePercent,
        ctrPercent,
        effectiveCpmUsd,
        estimatedRevenueUsd,
      },
      countryBreakdown,
      formatBreakdown,
      campaigns: db.adCampaigns,
      recentEvents: events.slice(0, 20),
    };

    res.json(analytics);
  });

  // Create a new scheduled advertising campaign
  app.post('/api/ads/campaigns', requireAuth, requireRole('super_admin', 'admin'), (req, res) => {
    const title =
      typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const advertiser =
      typeof req.body?.advertiser === 'string' ? req.body.advertiser.trim() : '';
    const headline =
      typeof req.body?.headline === 'string' ? req.body.headline.trim() : '';

    if (!title || !advertiser || !headline) {
      res
        .status(400)
        .json({ error: 'Campaign title, advertiser, and headline are required.' });
      return;
    }

    const format: AdFormat = [
      'display_banner',
      'native_ad',
      'video_preroll',
      'video_midroll',
      'sponsored_placement',
    ].includes(req.body?.format)
      ? req.body.format
      : 'display_banner';

    const placements: AdPlacement[] =
      Array.isArray(req.body?.placements) && req.body.placements.length > 0
        ? req.body.placements
        : format === 'video_preroll' || format === 'video_midroll'
          ? ['video_player']
          : ['homepage', 'movie_catalog', 'between_sections'];

    const targetCountries: string[] =
      Array.isArray(req.body?.targetCountries) &&
      req.body.targetCountries.length > 0
        ? req.body.targetCountries
        : ['ALL'];

    const targetDevices: AdDeviceTarget = ['desktop', 'mobile', 'all'].includes(
      req.body?.targetDevices
    )
      ? req.body.targetDevices
      : 'all';

    const cpmUsd = Math.max(1, Number(req.body?.cpmUsd) || 14.0);
    const cpcUsd = Math.max(0.1, Number(req.body?.cpcUsd) || 0.6);

    const db = getDb();
    const newCampaign: AdCampaign = {
      id: generateId('camp'),
      title,
      advertiser,
      format,
      placements,
      targetCountries,
      targetDevices,
      cpmUsd,
      cpcUsd,
      headline,
      body:
        typeof req.body?.body === 'string' && req.body.body.trim()
          ? req.body.body.trim()
          : `Sponsored showcase from ${advertiser} supporting free streaming on Umbrella Movie.`,
      ctaLabel:
        typeof req.body?.ctaLabel === 'string' && req.body.ctaLabel.trim()
          ? req.body.ctaLabel.trim()
          : 'Explore Featured Stream',
      ctaMovieSlug:
        typeof req.body?.ctaMovieSlug === 'string' && req.body.ctaMovieSlug.trim()
          ? req.body.ctaMovieSlug.trim()
          : 'tears-of-steel',
      mediaUrl:
        '/src/assets/images/hero_tears_of_steel_1794642429100.jpg',
      videoUrl:
        format === 'video_preroll' || format === 'video_midroll'
          ? 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'
          : undefined,
      skipAfterSeconds: 5,
      midrollTriggerSec: format === 'video_midroll' ? 25 : undefined,
      startDate:
        typeof req.body?.startDate === 'string' && req.body.startDate
          ? req.body.startDate
          : '2026-01-01',
      endDate:
        typeof req.body?.endDate === 'string' && req.body.endDate
          ? req.body.endDate
          : '2027-12-31',
      status: 'active',
    };

    db.adCampaigns.unshift(newCampaign);
    saveDb();
    res.status(201).json({ campaign: newCampaign });
  });

  // Toggle campaign status (active <-> paused)
  app.patch('/api/ads/campaigns/:id', requireAuth, requireRole('super_admin', 'admin'), (req, res) => {
    const db = getDb();
    const campaign = db.adCampaigns.find((c) => c.id === req.params.id);
    if (!campaign) {
      res.status(404).json({ error: 'Campaign not found.' });
      return;
    }

    if (req.body?.status === 'active' || req.body?.status === 'paused') {
      campaign.status = req.body.status;
    } else {
      campaign.status = campaign.status === 'active' ? 'paused' : 'active';
    }
    saveDb();
    res.json({ campaign });
  });

  // Vite middleware in dev / static dist in production
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Global hardened error handling middleware (prevents stack trace / information disclosure)
  app.use(globalErrorHandler(isProduction));

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Umbrella Movie server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Umbrella Movie server:', err);
  process.exit(1);
});
