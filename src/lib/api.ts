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
  MovieItem,
  NotificationItem,
  NotificationsResponse,
  PlaybackPreferences,
  UserProfile,
} from '../types/umbrella';

let cachedCatalog: CatalogResponse | null = null;
const movieDetailCache = new Map<string, { movie: MovieItem; similar: MovieItem[] }>();

async function fetchAndCacheCatalog(qs: string): Promise<CatalogResponse> {
  // 1. Try dynamic backend endpoint if available
  try {
    const data = await requestJson<CatalogResponse>(`/api/catalog${qs ? `?${qs}` : ''}`);
    if (data && Array.isArray(data.allItems) && data.allItems.length > 0) {
      cachedCatalog = data;
      if (!qs && typeof window !== 'undefined') {
        try {
          sessionStorage.setItem('umbrella_catalog_v2', JSON.stringify(data));
        } catch {
          // quota exceeded, keep in memory
        }
      }
      return data;
    }
  } catch {
    // Backend not running on this domain, fall back to static catalog
  }

  // 2. Try static /api/catalog.json (for Cloudflare Pages / Workers static deployments)
  try {
    const staticRes = await fetch('/api/catalog.json');
    if (staticRes.ok) {
      const staticData = (await staticRes.json()) as CatalogResponse;
      if (staticData && Array.isArray(staticData.allItems)) {
        cachedCatalog = staticData;
        if (!qs && typeof window !== 'undefined') {
          try {
            sessionStorage.setItem('umbrella_catalog_v2', JSON.stringify(staticData));
          } catch {
            // quota exceeded, keep in memory
          }
        }
        return staticData;
      }
    }
  } catch (e) {
    console.warn('Failed to load static catalog:', e);
  }

  if (cachedCatalog) return cachedCatalog;
  throw new Error('Unable to load movie catalog.');
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(`Expected JSON from ${url}, received ${contentType || 'non-JSON'}`);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface CatalogQueryParams {
  q?: string;
  type?: string;
  genre?: string;
  year?: number;
  minRating?: number;
  language?: string;
  letter?: string;
  sort?: 'popular' | 'rating' | 'newest' | 'oldest' | 'title' | 'relevance';
}

export function matchesAlphabetLetter(title: string, letter: string): boolean {
  if (!letter || letter === 'All') return true;
  const clean = (title || '').trim().toLowerCase();
  const normalized = clean.replace(/^[^a-z0-9]+/i, '');
  const withoutArticle = normalized.replace(/^(the|a|an)\s+/i, '');

  if (letter === '#') {
    const firstChar = normalized[0];
    return Boolean(firstChar && /^[0-9]/.test(firstChar));
  }

  const target = letter.toLowerCase();
  return normalized.startsWith(target) || withoutArticle.startsWith(target);
}

export function computeWordRelevance(movie: MovieItem, query: string): number {
  if (!query || !query.trim()) return 0;
  const qClean = query.trim().toLowerCase();
  const qWords = qClean.split(/[\s:,\-_./'"()]+/).filter(Boolean);
  if (qWords.length === 0) return 0;

  const titleClean = (movie.title || '').trim().toLowerCase();
  const titleWords = titleClean.split(/[\s:,\-_./'"()]+/).filter(Boolean);
  const withoutArticle = titleClean.replace(/^(the|a|an)\s+/i, '');

  let score = 0;

  // 1. Exact full title match (e.g. "Avengers Doomsday" or "The Avengers")
  if (titleClean === qClean || withoutArticle === qClean) {
    score += 1500;
  }

  // 2. Title starts with full query
  if (titleClean.startsWith(qClean) || withoutArticle.startsWith(qClean)) {
    score += 800;
  }

  // 3. Title contains full query as contiguous phrase
  if (titleClean.includes(qClean)) {
    score += 500;
  }

  // 4. Token / Word-level matching (e.g. "Avengers" or last name "Doomsday")
  let matchedWordsCount = 0;
  for (const qw of qWords) {
    let wordMatched = false;

    // Check exact word in title words (e.g. "doomsday" === "doomsday", "avengers" === "avengers")
    if (titleWords.includes(qw)) {
      score += 400;
      wordMatched = true;
    } else {
      const prefixMatch = titleWords.some(
        (tw) => tw.startsWith(qw) || (qw.length >= 4 && qw.startsWith(tw))
      );
      if (prefixMatch) {
        score += 250;
        wordMatched = true;
      } else if (titleClean.includes(qw)) {
        score += 150;
        wordMatched = true;
      }
    }

    // Cast or director or franchise match
    if (Array.isArray(movie.cast)) {
      const castMatch = movie.cast.some(
        (c) =>
          c.name?.toLowerCase().includes(qw) ||
          c.character?.toLowerCase().includes(qw)
      );
      if (castMatch) {
        score += 80;
        wordMatched = true;
      }
    }

    if (movie.director?.toLowerCase().includes(qw)) {
      score += 70;
      wordMatched = true;
    }

    if (
      Array.isArray(movie.genres) &&
      movie.genres.some((g) => g.toLowerCase() === qw)
    ) {
      score += 60;
      wordMatched = true;
    }

    if (movie.synopsis?.toLowerCase().includes(qw)) {
      score += 30;
      wordMatched = true;
    }

    if (wordMatched) {
      matchedWordsCount += 1;
    }
  }

  // If query had multiple words, give a large bonus if ALL query words matched
  if (qWords.length > 1 && matchedWordsCount === qWords.length) {
    score += 600;
  }

  // If no word matched at all, return 0
  if (matchedWordsCount === 0 && !titleClean.includes(qClean)) {
    return 0;
  }

  // Small tie-breakers for popularity and rating
  score += (Number(movie.imdbRating) || 0) * 2 + (Number(movie.popularityScore) || 0) * 0.05;

  return score;
}

export function filterAndSortCatalog(
  catalog: CatalogResponse,
  params: CatalogQueryParams
): CatalogResponse {
  let list = [...catalog.allItems];

  // A-Z Alphabetical Index Filter
  if (params.letter && params.letter !== 'All') {
    list = list.filter((m) => matchesAlphabetLetter(m.title, params.letter!));
  }

  // Search query with word-level relevance scoring
  const hasQuery = Boolean(params.q && params.q.trim());
  let scoredList: { movie: MovieItem; score: number }[] = [];

  if (hasQuery) {
    const q = params.q!.trim();
    for (const m of list) {
      const score = computeWordRelevance(m, q);
      if (score > 0) {
        scoredList.push({ movie: m, score });
      }
    }
    list = scoredList.map((entry) => entry.movie);
  }

  if (params.type && params.type !== 'All') {
    list = list.filter((m) => m.type === params.type);
  }

  if (params.genre && params.genre !== 'All') {
    list = list.filter(
      (m) => Array.isArray(m.genres) && m.genres.includes(params.genre!)
    );
  }

  if (typeof params.year === 'number' && params.year > 0) {
    list = list.filter((m) => m.releaseYear === params.year);
  }

  if (typeof params.minRating === 'number' && params.minRating > 0) {
    list = list.filter((m) => (Number(m.imdbRating) || 0) >= params.minRating!);
  }

  if (params.language && params.language !== 'All') {
    list = list.filter((m) => m.language === params.language);
  }

  // Sorting
  if (params.sort === 'rating') {
    list.sort(
      (a, b) =>
        (Number(b.imdbRating) || 0) - (Number(a.imdbRating) || 0) ||
        (Number(b.popularityScore) || 0) - (Number(a.popularityScore) || 0)
    );
  } else if (params.sort === 'newest') {
    list.sort(
      (a, b) =>
        (Number(b.releaseYear) || 0) - (Number(a.releaseYear) || 0) ||
        (Number(b.imdbRating) || 0) - (Number(a.imdbRating) || 0)
    );
  } else if (params.sort === 'oldest') {
    list.sort(
      (a, b) =>
        (Number(a.releaseYear) || 0) - (Number(b.releaseYear) || 0) ||
        (Number(b.imdbRating) || 0) - (Number(a.imdbRating) || 0)
    );
  } else if (params.sort === 'popular') {
    list.sort(
      (a, b) =>
        (Number(b.popularityScore) || 0) - (Number(a.popularityScore) || 0) ||
        (Number(b.imdbRating) || 0) - (Number(a.imdbRating) || 0)
    );
  } else if (params.sort === 'title') {
    list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  } else if (hasQuery || params.sort === 'relevance') {
    // When query is active and no explicit sort override, rank by relevance score
    const scoreMap = new Map(scoredList.map((e) => [e.movie.id, e.score]));
    list.sort((a, b) => (scoreMap.get(b.id) || 0) - (scoreMap.get(a.id) || 0));
  } else if (params.letter && params.letter !== 'All') {
    // When an alphabet letter is selected, default to alphabetical title order
    list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  }

  return {
    ...catalog,
    allItems: list,
  };
}

export const api = {
  importMovies(movies: MovieItem[]): Promise<{ imported: number; added: number; updated: number }> {
    return requestJson('/api/movies/import', {
      method: 'POST',
      body: JSON.stringify({ movies }),
    });
  },

  async getCatalog(params: CatalogQueryParams = {}): Promise<CatalogResponse> {
    const hasParams = Boolean(
      (params.q && params.q.trim()) ||
      params.type ||
      (params.genre && params.genre !== 'All') ||
      (typeof params.year === 'number' && params.year > 0) ||
      (typeof params.minRating === 'number' && params.minRating > 0) ||
      (params.language && params.language !== 'All') ||
      (params.letter && params.letter !== 'All') ||
      params.sort
    );

    // Fast memory cache hit (0ms)
    if (cachedCatalog) {
      return hasParams ? filterAndSortCatalog(cachedCatalog, params) : cachedCatalog;
    }

    // Fast sessionStorage cache hit (0ms)
    if (typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem('umbrella_catalog_v2');
        if (stored) {
          const parsed = JSON.parse(stored) as CatalogResponse;
          if (parsed && Array.isArray(parsed.allItems) && parsed.allItems.length > 0) {
            cachedCatalog = parsed;
            setTimeout(() => {
              void fetchAndCacheCatalog('');
            }, 50);
            return hasParams ? filterAndSortCatalog(parsed, params) : parsed;
          }
        }
      } catch {
        // ignore
      }
    }

    const baseCatalog = await fetchAndCacheCatalog('');
    return hasParams ? filterAndSortCatalog(baseCatalog, params) : baseCatalog;
  },

  async getMovieDetail(slug: string): Promise<{ movie: MovieItem; similar: MovieItem[] }> {
    if (movieDetailCache.has(slug)) {
      return movieDetailCache.get(slug)!;
    }

    try {
      const res = await requestJson<{ movie: MovieItem; similar: MovieItem[] }>(
        `/api/movies/${encodeURIComponent(slug)}`
      );
      if (res && res.movie) {
        movieDetailCache.set(slug, res);
        return res;
      }
    } catch {
      // Fall through to catalog lookup
    }

    const catalog = cachedCatalog || (await api.getCatalog());
    const movie = catalog.allItems.find(
      (m) => m.slug === slug || m.id === slug
    );
    if (!movie) {
      throw new Error(`Title "${slug}" not found in catalog.`);
    }

    const similar = catalog.allItems
      .filter((m) => m.id !== movie.id)
      .map((candidate) => {
        const shared = candidate.genres.filter((g) => movie.genres.includes(g)).length;
        return { candidate, score: shared * 10 + candidate.imdbRating };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((entry) => entry.candidate);

    const result = { movie, similar };
    movieDetailCache.set(slug, result);
    return result;
  },

  async getMe(): Promise<AuthMeResponse> {
    try {
      const me = await requestJson<AuthMeResponse>('/api/auth/me');
      if (me && typeof me === 'object' && ('user' in me || 'profiles' in me)) {
        return {
          user: me.user ?? null,
          profiles: Array.isArray(me.profiles) ? me.profiles : [],
          activeProfile: me.activeProfile ?? null,
          watchlistIds: Array.isArray(me.watchlistIds) ? me.watchlistIds : [],
          continueWatching: Array.isArray(me.continueWatching) ? me.continueWatching : [],
          watchHistory: Array.isArray(me.watchHistory) ? me.watchHistory : [],
        };
      }
    } catch {
      // Backend unavailable; return guest session
    }

    return {
      user: null,
      profiles: [],
      activeProfile: null,
      watchlistIds: [],
      continueWatching: [],
      watchHistory: [],
    };
  },

  signup(payload: { email: string; password: string; displayName: string }) {
    return requestJson<{ ok: boolean }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }) {
    return requestJson<{ ok: boolean }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout() {
    return requestJson<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    });
  },

  changePassword(payload: { currentPassword: string; newPassword: string }) {
    return requestJson<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createProfile(payload: { name: string; isKids: boolean; preferredLanguage?: string }) {
    return requestJson<{ profile: UserProfile }>('/api/profiles', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  activateProfile(profileId: string) {
    return requestJson<{ activeProfile: UserProfile }>(
      `/api/profiles/${encodeURIComponent(profileId)}/activate`,
      { method: 'POST' }
    );
  },

  updatePreferences(payload: Partial<PlaybackPreferences>) {
    return requestJson<{ preferences: PlaybackPreferences }>(
      '/api/account/preferences',
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  addToWatchlist(movieId: string) {
    return requestJson<{ ok: boolean }>('/api/watchlist', {
      method: 'POST',
      body: JSON.stringify({ movieId }),
    });
  },

  removeFromWatchlist(movieId: string) {
    return requestJson<{ ok: boolean }>(
      `/api/watchlist/${encodeURIComponent(movieId)}`,
      { method: 'DELETE' }
    );
  },

  saveProgress(payload: {
    movieId: string;
    episodeId?: string;
    positionSeconds: number;
    durationSeconds: number;
  }) {
    return requestJson<{ ok: boolean; completed: boolean }>('/api/progress', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  submitReport(payload: {
    movieId: string;
    category: 'buffering' | 'audio_sync' | 'subtitles' | 'broken_stream' | 'other';
    details: string;
  }) {
    return requestJson<{ ok: boolean; reportId: string }>('/api/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getNotifications(): Promise<NotificationsResponse> {
    try {
      const res = await requestJson<NotificationsResponse>('/api/notifications');
      if (res && Array.isArray(res.notifications)) {
        return res;
      }
    } catch {
      // Backend unavailable; return empty notifications
    }
    return { notifications: [], unreadCount: 0 };
  },

  markNotificationRead(id: string) {
    return requestJson<{ ok: boolean }>(
      `/api/notifications/${encodeURIComponent(id)}/read`,
      { method: 'POST' }
    );
  },

  markAllNotificationsRead() {
    return requestJson<{ ok: boolean }>('/api/notifications/read-all', {
      method: 'POST',
    });
  },

  checkReleases() {
    return requestJson<{ notification: NotificationItem }>(
      '/api/notifications/check-releases',
      { method: 'POST' }
    );
  },

  markMovieReleased(movieId: string) {
    return requestJson<{ movie: MovieItem; notification: NotificationItem }>(
      `/api/movies/${encodeURIComponent(movieId)}/release`,
      { method: 'POST' }
    );
  },

  addCatalogMovie(payload: {
    title: string;
    tagline?: string;
    synopsis?: string;
    releaseYear?: number;
    genres?: string[];
    releaseStatus?: 'released' | 'upcoming';
  }) {
    return requestJson<{ movie: MovieItem; notification: NotificationItem }>(
      '/api/movies',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  async decideAd(
    params: {
      placement: AdPlacement;
      format?: AdFormat;
      country: string;
      device: 'desktop' | 'mobile';
      consent: AdConsentLevel;
      simulateAdBlock?: boolean;
    },
    signal?: AbortSignal
  ): Promise<AdDecisionResponse> {
    const search = new URLSearchParams();
    search.set('placement', params.placement);
    if (params.format) search.set('format', params.format);
    search.set('country', params.country);
    search.set('device', params.device);
    search.set('consent', params.consent);
    if (params.simulateAdBlock) search.set('simulateAdBlock', '1');

    try {
      return await requestJson<AdDecisionResponse>(`/api/ads/decide?${search.toString()}`, {
        signal,
      });
    } catch {
      // Fallback for edge / static hosting (Cloudflare Workers / Pages)
      return {
        requestId: `req-fallback-${Date.now()}`,
        providerStatus: params.simulateAdBlock ? 'blocked' : 'ok',
        effectiveCpmUsd: 24.5,
        campaign: {
          id: 'camp-auctionr-partner',
          title: 'Global Cinema Sponsor & Partner Network',
          advertiser: 'Cinema Network Partner',
          format: params.format || 'sponsored_placement',
          placements: [params.placement],
          targetCountries: ['ALL'],
          targetDevices: 'all',
          cpmUsd: 24.5,
          cpcUsd: 1.15,
          headline: 'Special Partner Spotlight — High-Speed Streaming & Entertainment',
          body: 'Support Umbrella Movie free streaming by exploring exclusive offers from our official global advertising partner.',
          ctaLabel: 'Visit Official Partner Offer',
          ctaUrl: 'https://asiafilm.org/4/d29e24671806e81dbec5412ce7427201',
          mediaUrl: '/assets/aistudio/Umbrella_Movie_Popcorn_Mascot_a8a791a3.png',
          skipAfterSeconds: 5,
          startDate: '2026-01-01',
          endDate: '2027-12-31',
          status: 'active',
        },
      };
    }
  },

  recordAdEvent(payload: {
    requestId: string;
    eventType: 'impression' | 'click' | 'unavailable';
    reason?: AdUnavailableReason;
  }) {
    return requestJson<{
      ok: boolean;
      status?: string;
      clicked?: boolean;
      revenueUsd?: number;
    }>('/api/ads/event', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getAdAnalytics(): Promise<AdAnalyticsResponse> {
    return requestJson<AdAnalyticsResponse>('/api/ads/analytics');
  },

  createAdCampaign(payload: {
    title: string;
    advertiser: string;
    format: AdFormat;
    placements: AdPlacement[];
    targetCountries: string[];
    targetDevices: AdDeviceTarget;
    cpmUsd: number;
    cpcUsd: number;
    headline: string;
    body?: string;
    ctaLabel?: string;
    ctaMovieSlug?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<{ campaign: AdCampaign }> {
    return requestJson<{ campaign: AdCampaign }>('/api/ads/campaigns', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  toggleAdCampaignStatus(
    id: string,
    status?: 'active' | 'paused'
  ): Promise<{ campaign: AdCampaign }> {
    return requestJson<{ campaign: AdCampaign }>(
      `/api/ads/campaigns/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(status ? { status } : {}),
      }
    );
  },
};
