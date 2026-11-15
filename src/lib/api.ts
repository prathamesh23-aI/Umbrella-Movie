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

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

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
  sort?: 'popular' | 'rating' | 'newest';
}

export const api = {
  importMovies(movies: MovieItem[]): Promise<{ imported: number; added: number; updated: number }> {
    return requestJson('/api/movies/import', {
      method: 'POST',
      body: JSON.stringify({ movies }),
    });
  },

  getCatalog(params: CatalogQueryParams = {}): Promise<CatalogResponse> {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.type) search.set('type', params.type);
    if (params.genre) search.set('genre', params.genre);
    if (params.year) search.set('year', String(params.year));
    if (params.minRating) search.set('minRating', String(params.minRating));
    if (params.language) search.set('language', params.language);
    if (params.sort) search.set('sort', params.sort);
    const qs = search.toString();
    return requestJson<CatalogResponse>(`/api/catalog${qs ? `?${qs}` : ''}`);
  },

  getMovieDetail(slug: string): Promise<{ movie: MovieItem; similar: MovieItem[] }> {
    return requestJson(`/api/movies/${encodeURIComponent(slug)}`);
  },

  getMe(): Promise<AuthMeResponse> {
    return requestJson<AuthMeResponse>('/api/auth/me');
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

  getNotifications(): Promise<NotificationsResponse> {
    return requestJson<NotificationsResponse>('/api/notifications');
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

  decideAd(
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
    return requestJson<AdDecisionResponse>(`/api/ads/decide?${search.toString()}`, {
      signal,
    });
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
