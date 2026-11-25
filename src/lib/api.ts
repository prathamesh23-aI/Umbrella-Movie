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
import {
  fetchShardedCatalog,
  fetchShardedEpisodesForSeries,
} from './sharding';

let cachedCatalog: CatalogResponse | null = null;
let inflightCatalogPromise: Promise<CatalogResponse> | null = null;
const movieDetailCache = new Map<string, { movie: MovieItem; similar: MovieItem[] }>();

async function fetchAndCacheCatalog(qs: string): Promise<CatalogResponse> {
  if (!qs && inflightCatalogPromise) {
    return inflightCatalogPromise;
  }

  const runner = (async (): Promise<CatalogResponse> => {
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
      // Backend not running on this domain, fall back to sharded static catalog
    }

    // 2. Primary static path: Sharded catalog (catalog-meta.json + 8 parallel catalog-shard-*.json files)
    try {
      const shardedData = await fetchShardedCatalog();
      if (shardedData && Array.isArray(shardedData.allItems) && shardedData.allItems.length > 0) {
        cachedCatalog = shardedData;
        if (!qs && typeof window !== 'undefined') {
          try {
            sessionStorage.setItem('umbrella_catalog_v2', JSON.stringify(shardedData));
          } catch {
            // quota exceeded, keep in memory
          }
        }
        return shardedData;
      }
    } catch (e) {
      console.warn('Sharded catalog load failed, falling back to /api/catalog.json:', e);
    }

    // 3. Fallback static /api/catalog.json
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
  })();

  if (!qs) {
    inflightCatalogPromise = runner.finally(() => {
      inflightCatalogPromise = null;
    });
    return inflightCatalogPromise;
  }

  return runner;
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

interface SearchIndexEntry {
  titleNorm: string;
  titleNoArticle: string;
  titleCompact: string;
  titleWords: string[];
  sortTitle: string;
  castNorm: string;
  directorNorm: string;
  genresNorm: string;
  synopsisNorm: string;
  languageNorm: string;
  countryNorm: string;
  yearStr: string;
}

const searchIndexCache = new WeakMap<MovieItem, SearchIndexEntry>();

function normalizeSearchText(str: string): string {
  return (str || '')
    .toLowerCase()
    .replace(/[\s:,\-_./'"`()!&#]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSearchWords(str: string): string[] {
  return normalizeSearchText(str).split(' ').filter(Boolean);
}

function getSearchEntry(movie: MovieItem): SearchIndexEntry {
  const cached = searchIndexCache.get(movie);
  if (cached) return cached;

  const titleNorm = normalizeSearchText(movie.title);
  const titleNoArticle = titleNorm.replace(/^(the|a|an)\s+/i, '').trim();
  const titleCompact = titleNorm.replace(/\s+/g, '');
  const titleWords = titleNorm ? titleNorm.split(' ').filter(Boolean) : [];
  const sortTitle = (movie.title || '').replace(/^(the|a|an)\s+/i, '').trim().toLowerCase();

  const castNorm = Array.isArray(movie.cast)
    ? movie.cast
        .map((c) => `${c.name || ''} ${(c as any).character || (c as any).role || ''}`)
        .join(' ')
    : '';

  const entry: SearchIndexEntry = {
    titleNorm,
    titleNoArticle,
    titleCompact,
    titleWords,
    sortTitle,
    castNorm: normalizeSearchText(castNorm),
    directorNorm: normalizeSearchText(movie.director || ''),
    genresNorm: normalizeSearchText(Array.isArray(movie.genres) ? movie.genres.join(' ') : ''),
    synopsisNorm: normalizeSearchText(movie.synopsis || ''),
    languageNorm: normalizeSearchText(movie.language || ''),
    countryNorm: normalizeSearchText(movie.country || ''),
    yearStr: movie.releaseYear ? String(movie.releaseYear) : '',
  };

  searchIndexCache.set(movie, entry);
  return entry;
}

export function compareTitles(a: MovieItem, b: MovieItem): number {
  const aEntry = getSearchEntry(a);
  const bEntry = getSearchEntry(b);
  return aEntry.sortTitle.localeCompare(bEntry.sortTitle) || (a.title || '').localeCompare(b.title || '');
}

export function comparePopularityPriority(a: MovieItem, b: MovieItem): number {
  const aRank = a.heroRank || a.recentUpdateRank || 9999;
  const bRank = b.heroRank || b.recentUpdateRank || 9999;
  if (aRank !== bRank) return aRank - bRank;
  const popDiff = (Number(b.popularityScore) || 0) - (Number(a.popularityScore) || 0);
  if (popDiff !== 0) return popDiff;
  const ratingDiff = (Number(b.imdbRating) || 0) - (Number(a.imdbRating) || 0);
  if (ratingDiff !== 0) return ratingDiff;
  const yearDiff = (Number(b.releaseYear) || 0) - (Number(a.releaseYear) || 0);
  if (yearDiff !== 0) return yearDiff;
  return compareTitles(a, b);
}

const STOP_WORDS = new Set(['a', 'an', 'the', 'in', 'on', 'at', 'of', 'to', 'and', 'or', 'for', 'by', 'is', 'with']);

export function computeWordRelevance(movie: MovieItem, query: string): number {
  if (!query || !query.trim()) return 0;
  const qNorm = normalizeSearchText(query);
  if (!qNorm) return 0;
  const qWords = qNorm.split(' ').filter(Boolean);
  if (qWords.length === 0) return 0;
  const qCompact = qNorm.replace(/\s+/g, '');

  const significantWords = qWords.length > 1
    ? qWords.filter((w) => !STOP_WORDS.has(w))
    : qWords;
  const activeWords = significantWords.length > 0 ? significantWords : qWords;

  const idx = getSearchEntry(movie);

  // 1. Exact full title match (e.g. "Aakasamlo Oka Tara", "Avengers Doomsday")
  if (idx.titleNorm === qNorm || idx.titleNoArticle === qNorm || (qCompact.length >= 3 && idx.titleCompact === qCompact)) {
    return 10000;
  }

  // 2. Title starts with normalized query (e.g. "Avengers: Age of Ultron" when searching "Avengers")
  if (idx.titleNorm.startsWith(qNorm) || idx.titleNoArticle.startsWith(qNorm)) {
    return 8000;
  }

  // 3. Title contains normalized query as contiguous phrase or compact match ("spiderman" -> "Spider-Man")
  if (
    idx.titleNorm.includes(qNorm) ||
    idx.titleNoArticle.includes(qNorm) ||
    (qCompact.length >= 4 && idx.titleCompact.includes(qCompact))
  ) {
    return 6500;
  }

  // 4. Token / Word-level matching in Title using active (non-stop) words
  let exactWordCount = 0;
  let prefixWordCount = 0;
  let substringWordCount = 0;

  for (const qw of activeWords) {
    if (idx.titleWords.includes(qw)) {
      exactWordCount++;
      prefixWordCount++;
      substringWordCount++;
    } else if (idx.titleWords.some((tw) => tw.startsWith(qw))) {
      prefixWordCount++;
      substringWordCount++;
    } else if ((activeWords.length === 1 || qw.length >= 4) && idx.titleNorm.includes(qw)) {
      substringWordCount++;
    }
  }

  if (exactWordCount === activeWords.length) {
    return 6000;
  }
  if (prefixWordCount === activeWords.length) {
    return 5400;
  }
  if (exactWordCount > 0 && (activeWords.length <= 2 || exactWordCount >= Math.ceil(activeWords.length / 2))) {
    return 4200 + Math.round((exactWordCount / activeWords.length) * 600);
  }
  if (prefixWordCount > 0 && (activeWords.length <= 2 || prefixWordCount >= Math.ceil(activeWords.length / 2))) {
    return 3200 + Math.round((prefixWordCount / activeWords.length) * 500);
  }
  if (substringWordCount === activeWords.length) {
    return 2500;
  }
  if (activeWords.length === 1 && substringWordCount > 0) {
    return 1800;
  }

  // 5. Year match (e.g. "2026")
  if (idx.yearStr && activeWords.some((qw) => qw.length === 4 && idx.yearStr === qw)) {
    return 950;
  }

  // 6. Language match (e.g. "Telugu", "Hindi", "Korean")
  if (idx.languageNorm && activeWords.some((qw) => qw.length >= 3 && idx.languageNorm.includes(qw))) {
    return 850;
  }

  // 7. Cast match
  if (idx.castNorm) {
    if (activeWords.every((qw) => idx.castNorm.includes(qw))) {
      return 750;
    }
    if (activeWords.length === 1 && activeWords[0].length >= 3 && idx.castNorm.includes(activeWords[0])) {
      return 600;
    }
  }

  // 8. Director match
  if (idx.directorNorm) {
    if (activeWords.every((qw) => idx.directorNorm.includes(qw))) {
      return 550;
    }
    if (activeWords.length === 1 && activeWords[0].length >= 3 && idx.directorNorm.includes(activeWords[0])) {
      return 450;
    }
  }

  // 9. Country match
  if (idx.countryNorm && activeWords.every((qw) => qw.length >= 3 && idx.countryNorm.includes(qw))) {
    return 400;
  }

  // 10. Genres match
  if (idx.genresNorm && activeWords.every((qw) => qw.length >= 3 && idx.genresNorm.includes(qw))) {
    return 300;
  }

  // 11. Synopsis match (require all active words for multi-word queries or >=3 chars)
  if (
    idx.synopsisNorm &&
    (activeWords.length > 1
      ? activeWords.every((qw) => idx.synopsisNorm.includes(qw))
      : activeWords[0].length >= 3 && idx.synopsisNorm.includes(activeWords[0]))
  ) {
    return 150;
  }

  return 0;
}

export interface CatalogFacets {
  years: number[];
  genres: string[];
  languages: string[];
}

export function getCatalogFacets(items: MovieItem[]): CatalogFacets {
  const yearSet = new Set<number>();
  const genreCounts = new Map<string, number>();
  const langCounts = new Map<string, number>();

  for (const m of items) {
    if (m.releaseYear && m.releaseYear > 1900) {
      yearSet.add(m.releaseYear);
    }
    if (Array.isArray(m.genres)) {
      for (const g of m.genres) {
        if (g) genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
      }
    }
    if (m.language) {
      langCounts.set(m.language, (langCounts.get(m.language) || 0) + 1);
    }
  }

  return {
    years: Array.from(yearSet).sort((a, b) => b - a),
    genres: Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([g]) => g),
    languages: Array.from(langCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([l]) => l),
  };
}

export function filterAndSortCatalog(
  catalog: CatalogResponse,
  params: CatalogQueryParams
): CatalogResponse {
  let list = catalog.allItems;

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

  // A-Z Alphabetical Index Filter
  if (params.letter && params.letter !== 'All') {
    list = list.filter((m) => matchesAlphabetLetter(m.title, params.letter!));
  }

  // Search query with word-level relevance scoring
  const hasQuery = Boolean(params.q && params.q.trim());
  const scoreMap = new Map<string, number>();

  if (hasQuery) {
    const q = params.q!.trim();
    const matched: MovieItem[] = [];
    for (const m of list) {
      const score = computeWordRelevance(m, q);
      if (score > 0) {
        scoreMap.set(m.id, score);
        matched.push(m);
      }
    }
    list = matched;
  } else if (list === catalog.allItems) {
    list = [...list];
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
    list.sort(compareTitles);
  } else if (hasQuery) {
    list.sort((a, b) => {
      const scoreDiff = (scoreMap.get(b.id) || 0) - (scoreMap.get(a.id) || 0);
      if (scoreDiff !== 0) return scoreDiff;
      return comparePopularityPriority(a, b);
    });
  } else if (params.letter && params.letter !== 'All') {
    list.sort(compareTitles);
  } else {
    list.sort(comparePopularityPriority);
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

    let hydratedMovie = movie;
    if (movie.type === 'series' && (!movie.episodes || movie.episodes.length === 0)) {
      try {
        const episodes = await fetchShardedEpisodesForSeries(movie.id);
        if (episodes.length > 0) {
          hydratedMovie = { ...movie, episodes };
        }
      } catch {
        // Keep movie without hydrated episodes if shard fetch fails
      }
    }

    const similar = catalog.allItems
      .filter((m) => m.id !== hydratedMovie.id)
      .map((candidate) => {
        const shared = candidate.genres.filter((g) => hydratedMovie.genres.includes(g)).length;
        return { candidate, score: shared * 10 + candidate.imdbRating };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((entry) => entry.candidate);

    const result = { movie: hydratedMovie, similar };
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
        country: params.country,
        device: params.device,
        consentLevel: params.consent,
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
