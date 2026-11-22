export type ContentType = 'movie' | 'series';

export type MaturityRating = 'G' | 'PG' | 'PG-13' | 'TV-14' | 'R' | 'NR';

export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'content_manager'
  | 'premium_user'
  | 'free_user';

export interface CastMember {
  id: string;
  name: string;
  role: string;
  department: 'Cast' | 'Director';
}

export interface MediaAsset {
  id: string;
  quality: 'Auto (HLS)' | '4K' | '1080p' | '720p' | '480p' | '360p';
  format: 'hls' | 'mp4';
  url: string;
}

export interface SubtitleTrack {
  id: string;
  lang: string;
  label: string;
  url: string;
}

export interface EmbedServer {
  id?: string;
  name: string;
  url: string;
}

export interface Episode {
  id: string;
  seriesId: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  synopsis: string;
  runtimeMinutes: number;
  thumbnailUrl: string;
  introStartSec: number;
  introEndSec: number;
  mediaAssets: MediaAsset[];
  embedServers?: EmbedServer[];
  subtitles: SubtitleTrack[];
}

export interface MovieItem {
  id: string;
  slug: string;
  title: string;
  type: ContentType;
  tagline: string;
  synopsis: string;
  releaseYear: number;
  runtimeMinutes: number;
  imdbRating: number;
  popularityScore: number;
  language: string;
  country: string;
  maturityRating: MaturityRating;
  licenseLabel: string;
  genres: string[];
  director: string;
  cast: CastMember[];
  posterUrl: string;
  backdropUrl: string;
  trailerUrl: string;
  isHeroFeatured: boolean;
  isTrending: boolean;
  isRecentlyAdded: boolean;
  releaseStatus?: 'released' | 'upcoming';
  introStartSec: number;
  introEndSec: number;
  mediaAssets: MediaAsset[];
  embedServers?: EmbedServer[];
  subtitles: SubtitleTrack[];
  episodes?: Episode[];
  episodeCount?: number;
  heroRank?: number;
  recentUpdateRank?: number;
}

export interface FeaturedCollection {
  id: string;
  title: string;
  subtitle: string;
  curatorNote: string;
  accentColor: string;
  movieIds: string[];
}

export interface GenreSummary {
  name: string;
  slug: string;
  description: string;
  count: number;
  backdropUrl: string;
}

export interface UserProfile {
  id: string;
  userId: string;
  name: string;
  isKids: boolean;
  maxMaturity: MaturityRating;
  preferredLanguage: string;
  avatarColor: string;
}

export interface PlaybackPreferences {
  autoplayNext: boolean;
  defaultQuality: 'Auto (HLS)' | '1080p' | '720p' | '480p';
  defaultSubtitleLang: string;
  playbackSpeed: number;
  personalizedAds?: boolean;
  adRegion?: string;
}

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  emailVerified: boolean;
  activeProfileId: string;
  preferences: PlaybackPreferences;
  createdAt: string;
}

export interface WatchProgressRecord {
  id: string;
  profileId: string;
  movieId: string;
  episodeId?: string;
  positionSeconds: number;
  durationSeconds: number;
  completed: boolean;
  updatedAt: string;
}

export interface ContinueWatchingItem {
  movie: MovieItem;
  episode?: Episode;
  progress: WatchProgressRecord;
}

export interface WatchHistoryRecord {
  id: string;
  profileId: string;
  movieId: string;
  episodeId?: string;
  watchedAt: string;
}

export interface PlaybackReport {
  id: string;
  userId?: string;
  movieId: string;
  category: 'buffering' | 'audio_sync' | 'subtitles' | 'broken_stream' | 'other';
  details: string;
  createdAt: string;
}

export interface CatalogResponse {
  heroItems: MovieItem[];
  trending: MovieItem[];
  popular: MovieItem[];
  recentlyAdded: MovieItem[];
  topRated: MovieItem[];
  recommended: MovieItem[];
  allItems: MovieItem[];
  genres: GenreSummary[];
  collections: FeaturedCollection[];
  trendingSearches: string[];
}

export interface AuthMeResponse {
  user: PublicUser | null;
  profiles: UserProfile[];
  activeProfile: UserProfile | null;
  watchlistIds: string[];
  continueWatching: ContinueWatchingItem[];
  watchHistory: { movie: MovieItem; watchedAt: string; episodeId?: string }[];
}

export type NotificationKind = 'watchlist_release' | 'new_arrival';

export interface StoredNotification {
  id: string;
  targetUserId: string | 'all';
  movieId: string;
  movieSlug: string;
  movieTitle: string;
  posterUrl: string;
  kind: NotificationKind;
  title: string;
  message: string;
  createdAt: string;
  readByUserIds: string[];
}

export interface NotificationItem {
  id: string;
  movieId: string;
  movieSlug: string;
  movieTitle: string;
  posterUrl: string;
  kind: NotificationKind;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface NotificationsResponse {
  notifications: NotificationItem[];
  unreadCount: number;
}

export type AdFormat =
  | 'display_banner'
  | 'native_ad'
  | 'video_preroll'
  | 'video_midroll'
  | 'sponsored_placement';

export type AdPlacement =
  | 'homepage'
  | 'movie_details'
  | 'movie_catalog'
  | 'video_player'
  | 'between_sections';

export type AdDeviceTarget = 'desktop' | 'mobile' | 'all';

export type AdConsentLevel = 'personalized' | 'contextual_only';

export type AdUnavailableReason =
  | 'ad_container_unavailable'
  | 'provider_response_blocked'
  | 'ad_request_timeout'
  | 'placement_visibility_hidden';

export interface AdCampaign {
  id: string;
  title: string;
  advertiser: string;
  format: AdFormat;
  placements: AdPlacement[];
  targetCountries: string[]; // e.g. ['ALL'] or ['US', 'UK', 'DE']
  targetDevices: AdDeviceTarget;
  cpmUsd: number;
  cpcUsd: number;
  headline: string;
  body: string;
  ctaLabel: string;
  ctaMovieSlug?: string;
  ctaUrl?: string;
  mediaUrl: string;
  videoUrl?: string;
  skipAfterSeconds: number;
  midrollTriggerSec?: number;
  startDate: string;
  endDate: string;
  status: 'active' | 'paused';
}

export interface AdRequestEvent {
  id: string;
  campaignId: string;
  campaignTitle: string;
  advertiser: string;
  placement: AdPlacement;
  format: AdFormat;
  country: string;
  device: 'desktop' | 'mobile';
  consentLevel: AdConsentLevel;
  status: 'requested' | 'impression' | 'unavailable';
  unavailableReason?: AdUnavailableReason;
  clicked: boolean;
  cpmUsd: number;
  cpcUsd: number;
  revenueUsd: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdDecisionResponse {
  requestId: string;
  campaign: AdCampaign | null;
  country: string;
  device: 'desktop' | 'mobile';
  consentLevel: AdConsentLevel;
  providerStatus: 'ok' | 'no_fill' | 'blocked';
  effectiveCpmUsd: number;
}

export interface CountryRevenueStat {
  countryCode: string;
  countryName: string;
  adRequests: number;
  impressions: number;
  unavailablePlacements: number;
  clicks: number;
  fillRatePercent: number;
  ctrPercent: number;
  effectiveCpmUsd: number;
  estimatedRevenueUsd: number;
}

export interface FormatRevenueStat {
  format: AdFormat;
  label: string;
  adRequests: number;
  impressions: number;
  unavailablePlacements: number;
  clicks: number;
  fillRatePercent: number;
  ctrPercent: number;
  estimatedRevenueUsd: number;
}

export interface AdAnalyticsResponse {
  businessModel: {
    primaryRevenue: 'Advertising';
    secondaryRevenue: 'None';
    premiumMembership: false;
    donations: false;
  };
  totals: {
    adRequests: number;
    successfulImpressions: number;
    unavailablePlacements: number;
    clicks: number;
    fillRatePercent: number;
    ctrPercent: number;
    effectiveCpmUsd: number;
    estimatedRevenueUsd: number;
  };
  countryBreakdown: CountryRevenueStat[];
  formatBreakdown: FormatRevenueStat[];
  campaigns: AdCampaign[];
  recentEvents: AdRequestEvent[];
}

