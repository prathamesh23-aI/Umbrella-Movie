import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BellRing,
  Check,
  ExternalLink,
  Film,
  Flag,
  Maximize2,
  Minimize2,
  MessageCircle,
  Play,
  Plus,
  Send,
  Share2,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { api } from '../lib/api';
import {
  triggerDirectAd,
  openAdsterraDirectLink,
  openHilltopDirectLink,
  ADSTERRA_DIRECT_AD_URL,
  HILLTOP_DIRECT_AD_URL,
} from '../lib/adNetwork';
import type { Episode, MovieItem } from '../types/umbrella';
import { PopcornMascot } from './PopcornMascot';
import { SmartImage } from './SmartImage';
import { SwimlaneRow } from './SwimlaneRow';
import { AdSlot } from './AdSlot';
import { sanitizeClientText } from '../lib/sanitize';

interface PlayerServer {
  id: string;
  num: string;
  name: string;
  badge: string;
  url: string;
}

interface DiscussionPost {
  id: string;
  name: string;
  message: string;
  createdAt: string;
}

function httpsUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function toEmbedUrl(url: string): string {
  if (!url) return '';
  const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (ytMatch) {
    return `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?autoplay=1&rel=0`;
  }
  return url;
}

function parseServers(
  embedServers?: { id?: string; name: string; url: string }[],
  trailerUrl?: string
): PlayerServer[] {
  const result: PlayerServer[] = [];
  if (Array.isArray(embedServers) && embedServers.length > 0) {
    embedServers.forEach((srv, idx) => {
      const validUrl = httpsUrl(srv.url);
      if (!validUrl) return;
      const cleanName = srv.name
        .replace(/\s+HD$/i, '')
        .replace(/#\d+\s*/, '')
        .trim();
      result.push({
        id: srv.id || `server_${idx + 1}`,
        num: `#${result.length + 1}`,
        name: cleanName || `Server ${result.length + 1}`,
        badge: 'HD',
        url: validUrl,
      });
    });
  }

  if (trailerUrl) {
    const embedTrailer = toEmbedUrl(trailerUrl);
    if (embedTrailer && !result.some((s) => s.url === embedTrailer)) {
      result.push({
        id: 'official_trailer',
        num: 'Trailer',
        name: 'Official Trailer',
        badge: 'Official',
        url: embedTrailer,
      });
    }
  }

  return result;
}

function readDiscussion(slug: string): DiscussionPost[] {
  try {
    const key = `umbrella-discussion-${slug}`;
    const parsed: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? (parsed as DiscussionPost[]) : [];
  } catch {
    return [];
  }
}

interface MovieDetailViewProps {
  slug: string;
  onBack: () => void;
  onSelectMovie: (movie: MovieItem) => void;
  onPlay?: (movie: MovieItem, episode?: Episode, initialServerIndex?: number) => void;
  onCatalogRefresh?: () => void;
  initialAutoPlay?: boolean;
  initialEpisodeId?: string;
  initialServerIndex?: number;
}

export function MovieDetailView({
  slug,
  onBack,
  onSelectMovie,
  onPlay,
  onCatalogRefresh,
  initialAutoPlay = false,
  initialEpisodeId,
  initialServerIndex = 0,
}: MovieDetailViewProps) {
  const { watchlistIds, toggleWatchlist, notify } = useAuth();
  const {
    permission,
    requestBrowserPermission,
    releasedWatchlistMovieIds,
    markMovieAsReleased,
  } = useNotifications();

  const [movie, setMovie] = useState<MovieItem | null>(null);
  const [similar, setSimilar] = useState<MovieItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Jailer 2 style in-page video playback state
  const [playing, setPlaying] = useState(initialAutoPlay);
  const [selectedServerIndex, setSelectedServerIndex] = useState(initialServerIndex);
  const [currentEpisodeId, setCurrentEpisodeId] = useState<string | undefined>(initialEpisodeId);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [readMore, setReadMore] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Discussion state
  const [displayName, setDisplayName] = useState('');
  const [comment, setComment] = useState('');
  const [posts, setPosts] = useState<DiscussionPost[]>([]);

  // Modals
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState<
    'buffering' | 'audio_sync' | 'subtitles' | 'broken_stream' | 'other'
  >('buffering');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [releasing, setReleasing] = useState(false);

  const playerContainerRef = useRef<HTMLDivElement>(null);

  // Load movie details
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .getMovieDetail(slug)
      .then((res) => {
        if (!active) return;
        setMovie(res.movie);
        setSimilar(res.similar);
        setPosts(readDiscussion(res.movie.slug));
        if (initialAutoPlay) {
          setPlaying(true);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load title details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, initialAutoPlay]);

  // Dynamic SEO metadata injection for Google search / indexing
  useEffect(() => {
    if (!movie) return;

    const previousTitle = document.title;
    const isSeries = movie.type === 'series';
    const typeLabel = isSeries ? 'Web Series' : 'Movie';
    const seoTitle = `Watch ${movie.title} (${movie.releaseYear || ''}) ${typeLabel} Free Online in HD | Umbrella Movie`;
    document.title = seoTitle;

    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute('content') || '';
    if (metaDesc && movie.synopsis) {
      metaDesc.setAttribute(
        'content',
        `Stream ${movie.title} (${movie.releaseYear}) in full HD on Umbrella Movie. ${movie.synopsis.slice(0, 160)}`
      );
    }

    const canonicalLink = document.getElementById('canonical-link') as HTMLLinkElement | null;
    const prevCanonical = canonicalLink?.getAttribute('href') || 'https://umbrellamovie.com/';
    const movieCanonical = `https://umbrellamovie.com/movie/${encodeURIComponent(movie.slug)}`;
    if (canonicalLink) {
      canonicalLink.setAttribute('href', movieCanonical);
    }

    const ogUrl = document.querySelector('meta[property="og:url"]');
    const prevOgUrl = ogUrl?.getAttribute('content') || 'https://umbrellamovie.com/';
    if (ogUrl) {
      ogUrl.setAttribute('content', movieCanonical);
    }

    const scriptId = 'jsonld-movie-schema';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    const schemaData = {
      '@context': 'https://schema.org',
      '@type': isSeries ? 'TVSeries' : 'Movie',
      name: movie.title,
      description: movie.synopsis,
      image: movie.posterUrl || movie.backdropUrl,
      datePublished: String(movie.releaseYear || ''),
      genre: movie.genres || [],
      aggregateRating: movie.imdbRating
        ? {
            '@type': 'AggregateRating',
            ratingValue: movie.imdbRating,
            bestRating: 10,
            ratingCount: Math.round((movie.popularityScore || 50) * 10),
          }
        : undefined,
    };
    script.textContent = JSON.stringify(schemaData);

    return () => {
      document.title = previousTitle;
      if (metaDesc && prevDesc) {
        metaDesc.setAttribute('content', prevDesc);
      }
      if (canonicalLink) {
        canonicalLink.setAttribute('href', prevCanonical);
      }
      if (ogUrl) {
        ogUrl.setAttribute('content', prevOgUrl);
      }
      const existingScript = document.getElementById(scriptId);
      if (existingScript) existingScript.remove();
    };
  }, [movie]);

  // Available seasons for series
  const availableSeasons = useMemo(() => {
    if (!movie?.episodes || movie.episodes.length === 0) return [];
    const set = new Set(movie.episodes.map((ep) => ep.seasonNumber || 1));
    return Array.from(set).sort((a, b) => a - b);
  }, [movie?.episodes]);

  // Current playing episode
  const currentEpisode = useMemo(() => {
    if (!movie?.episodes || movie.episodes.length === 0) return undefined;
    if (currentEpisodeId) {
      const match = movie.episodes.find((e) => e.id === currentEpisodeId);
      if (match) return match;
    }
    const inSeason = movie.episodes.filter(
      (e) => (e.seasonNumber || 1) === selectedSeason
    );
    return inSeason[0] || movie.episodes[0];
  }, [movie?.episodes, currentEpisodeId, selectedSeason]);

  // Displayed episodes for the selected season tab
  const displayedEpisodes = useMemo(() => {
    if (!movie?.episodes) return [];
    if (availableSeasons.length === 0) return movie.episodes;
    return movie.episodes.filter((ep) => (ep.seasonNumber || 1) === selectedSeason);
  }, [movie?.episodes, selectedSeason, availableSeasons]);

  // Available servers for current playback: Episode embedServers if series, else movie embedServers
  const servers = useMemo<PlayerServer[]>(() => {
    if (!movie) return [];
    if (
      currentEpisode &&
      Array.isArray(currentEpisode.embedServers) &&
      currentEpisode.embedServers.length > 0
    ) {
      return parseServers(currentEpisode.embedServers, movie.trailerUrl);
    }
    return parseServers(movie.embedServers, movie.trailerUrl);
  }, [movie, currentEpisode]);

  const currentServer = servers[selectedServerIndex] || servers[0];
  const isTrailer = currentServer?.id === 'official_trailer';

  // Watchlist & Release state
  const inWatchlist = movie ? watchlistIds.includes(movie.id) : false;
  const isUpcoming = movie?.releaseStatus === 'upcoming';
  const hasPlayableSource = Boolean(
    servers.length > 0 ||
    movie?.mediaAssets?.length ||
    movie?.episodes?.some((ep) => ep.embedServers?.length || ep.mediaAssets?.length)
  );

  // Fullscreen listener
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!playerContainerRef.current) return;
    if (!document.fullscreenElement) {
      playerContainerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleSelectServer = (idx: number) => {
    triggerDirectAd({ source: 'server_switch_button' });
    setSelectedServerIndex(idx);
    setPlaying(true);
  };

  const handleSelectEpisode = (ep: Episode) => {
    triggerDirectAd({ source: 'episode_select_card' });
    setCurrentEpisodeId(ep.id);
    setSelectedServerIndex(0);
    setPlaying(true);
    playerContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleShare = async () => {
    if (!movie) return;
    const shareUrl = `${window.location.origin}/#movie/${encodeURIComponent(movie.slug)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      notify(`Link copied for "${movie.title}".`, 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.location.assign(
        `mailto:?subject=${encodeURIComponent(movie.title)}&body=${encodeURIComponent(shareUrl)}`
      );
    }
  };

  const submitComment = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!movie) return;
    const sanitizedName = sanitizeClientText(displayName, 48);
    const sanitizedMessage = sanitizeClientText(comment, 1000);
    if (!sanitizedName || !sanitizedMessage) return;

    const newPost: DiscussionPost = {
      id: crypto.randomUUID(),
      name: sanitizedName,
      message: sanitizedMessage,
      createdAt: new Date().toISOString(),
    };

    const next = [newPost, ...posts].slice(0, 50);
    setPosts(next);
    try {
      localStorage.setItem(`umbrella-discussion-${movie.slug}`, JSON.stringify(next));
    } catch {
      // quota limit safety
    }
    setComment('');
    notify('Comment posted to discussion!', 'success');
  };

  const handleNotifyOnRelease = async () => {
    if (!movie) return;
    if (!inWatchlist) {
      await toggleWatchlist(movie.id, movie.title);
    }
    if (permission === 'default') {
      await requestBrowserPermission();
    } else if (permission === 'granted') {
      notify(`Release alerts are active for "${movie.title}".`, 'success');
    }
  };

  const handleReleaseNow = async () => {
    if (!movie) return;
    setReleasing(true);
    try {
      const updated = await markMovieAsReleased(movie.id);
      if (updated) {
        setMovie(updated);
        onCatalogRefresh?.();
      }
    } finally {
      setReleasing(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movie || !reportDetails.trim()) return;
    setReportSubmitting(true);
    try {
      await api.submitReport({
        movieId: movie.id,
        category: reportCategory,
        details: reportDetails.trim(),
      });
      notify('Playback report submitted. Thank you for helping improve Umbrella Movie.', 'success');
      setReportDetails('');
      setReportOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not submit report.', 'error');
    } finally {
      setReportSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center">
        <PopcornMascot size="lg" caption="Preparing screening details..." />
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div className="max-w-xl mx-auto py-24 px-4 text-center space-y-5">
        <PopcornMascot
          size="lg"
          variant="confused"
          badgeText="404"
          caption={error || 'Popcorn could not find this reel in the archive.'}
        />
        <button
          type="button"
          onClick={onBack}
          className="h-11 px-5 rounded-xl bg-[#FFC400] text-[#080B18] font-semibold text-sm cursor-pointer"
        >
          Back to Catalog
        </button>
      </div>
    );
  }

  const posterImage = movie.posterUrl || movie.backdropUrl;
  const backdropImage = movie.backdropUrl || movie.posterUrl;

  return (
    <main className="mx-auto max-w-[1320px] px-4 pb-16 pt-6 sm:px-8 sm:pt-8">
      {/* Top Breadcrumb Nav */}
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-2 text-sm text-slate-300 transition-colors hover:text-[#FFC400] cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Browse
      </button>

      {/* Main Player & Info Section (Identical to Jailer 2 Layout) */}
      <div className="grid gap-7 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <section className="min-w-0 space-y-4" aria-label={`${movie.title} playback`}>
          {/* Responsive 16:9 In-Page Video Player */}
          <div
            ref={playerContainerRef}
            className="relative aspect-video min-h-[240px] overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl sm:rounded-3xl"
          >
            {playing && currentServer?.url ? (
              <>
                <iframe
                  key={`${currentEpisode?.id || movie.id}-${currentServer.url}`}
                  className="absolute inset-0 h-full w-full border-0"
                  src={currentServer.url}
                  title={`${movie.title}${
                    currentEpisode
                      ? ` — S${currentEpisode.seasonNumber || selectedSeason} E${currentEpisode.episodeNumber}: ${currentEpisode.title}`
                      : ''
                  } (${currentServer.name})`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  allowFullScreen
                />
                {/* Fullscreen Quick Toggle */}
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="absolute top-3 right-3 z-20 rounded-lg bg-black/60 p-2 text-white/80 backdrop-blur transition-colors hover:bg-black/90 hover:text-white cursor-pointer"
                  title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                >
                  {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>

                {/* Direct VIP Stream Badge on Player */}
                <a
                  href={ADSTERRA_DIRECT_AD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-direct-sponsor="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    openAdsterraDirectLink('player_live_badge');
                  }}
                  className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-black/70 px-2.5 py-1 text-[11px] font-bold text-[#FFC400] backdrop-blur transition-all hover:bg-[#FFC400] hover:text-[#080B18] cursor-pointer shadow-lg active:scale-95"
                  title="High-Speed Adsterra VIP Direct Stream"
                >
                  <Zap className="h-3.5 w-3.5 fill-current" />
                  <span>VIP Stream</span>
                  <ExternalLink className="h-3 w-3 opacity-80" />
                </a>
              </>
            ) : (
              <>
                <SmartImage
                  src={backdropImage}
                  alt={`${movie.title} backdrop`}
                  fallbackTitle={movie.title}
                  width={1280}
                  priority
                  className="absolute inset-0 h-full w-full object-cover opacity-80"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/30" />

                {/* Top-Right Direct Stream Badge */}
                <a
                  href={ADSTERRA_DIRECT_AD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-direct-sponsor="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    openAdsterraDirectLink('player_preview_badge');
                  }}
                  className="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-black/65 px-3 py-1.5 text-xs font-bold text-[#FFDA63] backdrop-blur transition-all hover:bg-[#FFC400] hover:text-[#080B18] cursor-pointer shadow-md active:scale-95"
                  title="Open Adsterra Direct Stream"
                >
                  <Zap className="h-3.5 w-3.5 fill-current text-amber-400" />
                  <span>Direct Stream</span>
                  <ExternalLink className="h-3 w-3 opacity-80" />
                </a>

                {/* Top Badge */}
                <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
                    {currentEpisode
                      ? `S${currentEpisode.seasonNumber || selectedSeason} E${currentEpisode.episodeNumber} · `
                      : ''}
                    {isTrailer
                      ? 'Official Trailer'
                      : currentServer
                      ? `${currentServer.name} ${currentServer.badge || 'HD'}`
                      : 'HD Stream'}
                  </span>
                  {currentEpisode && (
                    <span className="hidden sm:inline-block rounded-full border border-white/10 bg-black/40 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur truncate max-w-[220px]">
                      {currentEpisode.title}
                    </span>
                  )}
                </div>

                {/* Centered Glowing Gold Play Button */}
                {hasPlayableSource ? (
                  <button
                    type="button"
                    onClick={() => {
                      triggerDirectAd({ source: 'player_hero_play' });
                      setPlaying(true);
                    }}
                    aria-label={`Play ${movie.title} on ${currentServer?.name || 'Server 1'}`}
                    className="group absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 cursor-pointer"
                  >
                    <span className="grid h-16 w-16 place-items-center rounded-full bg-[#FFC400] text-[#080B18] shadow-[0_0_55px_rgba(255,196,0,.45)] transition-transform group-hover:scale-105 sm:h-20 sm:w-20">
                      <Play className="ml-1 h-7 w-7 sm:h-8 sm:w-8 fill-current" />
                    </span>
                    <span className="rounded-full bg-black/60 px-3.5 py-1 text-xs font-semibold text-white backdrop-blur">
                      Play {currentEpisode ? `Episode ${currentEpisode.episodeNumber}` : currentServer ? `${currentServer.name} ${currentServer.badge || 'HD'}` : 'Movie'}
                    </span>
                  </button>
                ) : isUpcoming ? (
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-500/30 bg-black/70 px-4 py-2 text-xs font-semibold text-amber-300 backdrop-blur">
                    Coming Soon · Release Pending
                  </div>
                ) : (
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15 bg-black/60 px-4 py-2 text-xs font-medium text-slate-300 backdrop-blur">
                    Catalog listing · Streams coming soon
                  </div>
                )}

                {/* Bottom Info Overlay */}
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-7">
                  <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#FFC400]">
                    {movie.releaseYear} {movie.runtimeMinutes > 0 ? `· ${movie.runtimeMinutes}m` : ''} · 1080p Full HD
                  </p>
                  <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-4xl md:text-5xl line-clamp-2">
                    {movie.title}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-200">
                    {movie.genres.slice(0, 3).map((g, i) => (
                      <span key={g}>
                        {i > 0 && <span className="px-1 text-slate-400">•</span>}
                        {g}
                      </span>
                    ))}
                    {movie.imdbRating > 0 && (
                      <>
                        <span className="px-1 text-slate-400">•</span>
                        <span className="font-semibold text-[#FFC400]">★ {movie.imdbRating.toFixed(1)}</span>
                      </>
                    )}
                    {movie.language && (
                      <>
                        <span className="px-1 text-slate-400">•</span>
                        <span>{movie.language}</span>
                      </>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Server Selector Card (Exact Jailer 2 Style) */}
          {servers.length > 0 && (
            <section
              className="rounded-xl border border-white/[0.08] bg-[#111827]/75 p-4 sm:p-5"
              aria-labelledby="server-heading"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#FFC400]">Playback options</p>
                  <h2 id="server-heading" className="mt-1 text-sm font-semibold text-white">Choose server</h2>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span>{servers.length} servers available</span>
                  {currentEpisode && (
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-amber-300 font-mono">
                      S{currentEpisode.seasonNumber || selectedSeason} : E{currentEpisode.episodeNumber}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {servers.map((server, index) => {
                  const isActive = selectedServerIndex === index;
                  return (
                    <button
                      key={`${server.name}-${index}`}
                      type="button"
                      onClick={() => handleSelectServer(index)}
                      aria-pressed={isActive}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                        isActive
                          ? 'border-[#FFC400] bg-[#FFC400]/20 text-[#FFDA63] shadow-[0_0_15px_rgba(255,196,0,0.2)]'
                          : 'border-white/10 bg-[#080B18]/70 text-slate-300 hover:border-white/20 hover:text-white'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          isActive ? 'bg-[#FFC400] animate-pulse' : 'bg-emerald-400'
                        }`}
                      />
                      <span className="text-slate-400 font-mono">{server.num || `#${index + 1}`}</span>
                      <span>{server.name}</span>
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                        {server.badge || 'HD'}
                      </span>
                      {isActive && <Check className="ml-0.5 h-3.5 w-3.5 text-[#FFC400]" />}
                    </button>
                  );
                })}

                {/* Adsterra Direct Link VIP Server Pill */}
                <a
                  href={ADSTERRA_DIRECT_AD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-direct-sponsor="true"
                  onClick={() => openAdsterraDirectLink('player_server_pill')}
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-400/50 bg-gradient-to-r from-amber-500/20 to-yellow-500/10 px-3.5 py-2 text-xs font-bold text-[#FFDA63] hover:border-amber-400 hover:bg-amber-400/30 transition-all cursor-pointer shadow-[0_0_15px_rgba(255,196,0,0.15)] active:scale-95"
                  title="High-Speed Direct Adsterra VIP Stream"
                >
                  <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                  <span className="font-mono text-amber-300">⚡ VIP</span>
                  <span>Adsterra Direct HD</span>
                  <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                    PRO
                  </span>
                  <ExternalLink className="h-3 w-3 text-amber-300 ml-0.5" />
                </a>

                {/* Hilltop Direct Link Fast Server Pill */}
                <a
                  href={HILLTOP_DIRECT_AD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-direct-sponsor="true"
                  onClick={() => openHilltopDirectLink('player_server_pill')}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-gradient-to-r from-emerald-500/20 to-teal-500/10 px-3.5 py-2 text-xs font-bold text-emerald-300 hover:border-emerald-400 hover:bg-emerald-400/30 transition-all cursor-pointer shadow-[0_0_15px_rgba(16,185,129,0.15)] active:scale-95"
                  title="High-Speed Direct Hilltop Stream"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="font-mono text-emerald-300">⚡ FAST</span>
                  <span>Hilltop HD Stream</span>
                  <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                    VIP
                  </span>
                  <ExternalLink className="h-3 w-3 text-emerald-300 ml-0.5" />
                </a>
              </div>
            </section>
          )}

          {/* Quick Action Toolbar (Play, Direct Stream, Trailer, My List, Share, Report) */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-2">
            {!isUpcoming && hasPlayableSource && (
              <button
                type="button"
                onClick={() => {
                  triggerDirectAd({ source: 'toolbar_play' });
                  setPlaying(true);
                  playerContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-white hover:bg-white/90 text-black font-bold text-sm cursor-pointer shadow-lg transition-transform active:scale-95"
              >
                <Play className="w-4 h-4 fill-black" />
                <span>
                  {playing
                    ? 'Playing Now'
                    : movie.episodes?.length
                    ? `Play S${currentEpisode?.seasonNumber || 1} E${currentEpisode?.episodeNumber || 1}`
                    : 'Play Movie'}
                </span>
              </button>
            )}

            {/* Direct Stream Action Button */}
            <button
              type="button"
              onClick={() => openAdsterraDirectLink('toolbar_direct_stream')}
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-[#FFDA63] font-bold text-xs sm:text-sm cursor-pointer backdrop-blur transition-transform active:scale-95 shadow-sm"
              title="Open High-Speed Direct Stream"
            >
              <Zap className="w-4 h-4 text-[#FFC400] fill-current" />
              <span>Direct Stream</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </button>

            {isUpcoming && (
              <>
                <button
                  type="button"
                  onClick={() => void handleNotifyOnRelease()}
                  className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs sm:text-sm cursor-pointer shadow-lg transition-transform active:scale-95"
                >
                  <BellRing className="w-4 h-4" />
                  <span>{inWatchlist ? 'Release Alert Active' : 'Remind Me'}</span>
                </button>
                <button
                  type="button"
                  disabled={releasing}
                  onClick={() => void handleReleaseNow()}
                  className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm cursor-pointer disabled:opacity-50 transition-transform active:scale-95"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{releasing ? 'Publishing...' : 'Mark Released Now'}</span>
                </button>
              </>
            )}

            {movie.trailerUrl && (
              <button
                type="button"
                onClick={() => setTrailerOpen(true)}
                className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm cursor-pointer backdrop-blur transition-transform active:scale-95"
              >
                <Film className="w-4 h-4" />
                <span>Trailer</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void toggleWatchlist(movie.id, movie.title)}
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm cursor-pointer backdrop-blur transition-transform active:scale-95"
            >
              {inWatchlist ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>In My List</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>My List</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white text-xs sm:text-sm cursor-pointer transition-transform active:scale-95"
            >
              {copied ? <Check className="w-4 h-4 text-[#FFC400]" /> : <Share2 className="w-4 h-4" />}
              <span>{copied ? 'Link copied' : 'Share'}</span>
            </button>

            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-white/10 bg-transparent hover:bg-white/10 text-slate-400 hover:text-white text-xs sm:text-sm cursor-pointer transition-transform active:scale-95"
            >
              <Flag className="w-4 h-4 text-[#E50914]" />
              <span>Report Issue</span>
            </button>
          </div>
        </section>

        {/* Sidebar Info Card (Exact Jailer 2 Style) */}
        <aside className="flex gap-4 rounded-2xl border border-white/[0.08] bg-[#111827]/75 p-4 xl:block xl:space-y-4 xl:p-5">
          <div className="w-24 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black sm:w-32 xl:w-full">
            <div className="aspect-[2/3]">
              <SmartImage
                src={posterImage}
                alt={`${movie.title} poster`}
                fallbackTitle={movie.title}
                width={320}
                className="h-full w-full object-cover object-center"
              />
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-3 py-1">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-500">
                About this {movie.type === 'series' ? 'series' : 'movie'}
              </p>
              <p className="mt-1 text-sm leading-6 text-slate-200">
                {readMore
                  ? movie.synopsis
                  : `${(movie.synopsis || '').slice(0, 116)}${
                      (movie.synopsis?.length || 0) > 116 ? '…' : ''
                    }`}
              </p>
              {(movie.synopsis?.length || 0) > 116 && (
                <button
                  type="button"
                  onClick={() => setReadMore((v) => !v)}
                  className="mt-1 text-xs font-semibold text-[#FFC400] hover:text-[#FFDA63] cursor-pointer"
                >
                  {readMore ? 'Read less' : 'Read more'}
                </button>
              )}
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-500">Details</p>
              <p className="mt-1 text-sm font-semibold text-white">
                {movie.releaseYear} {movie.runtimeMinutes > 0 ? `· ${movie.runtimeMinutes}m` : ''} · 1080p
              </p>
              <p className="mt-1 text-sm text-slate-300">
                {movie.language || 'English'}{' '}
                {movie.genres?.length ? `· ${movie.genres.slice(0, 2).join(' / ')}` : ''}
              </p>
            </div>
            {movie.director && movie.director !== 'Not listed' && (
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-500">Director</p>
                <p className="mt-1 text-sm text-slate-200">{movie.director}</p>
              </div>
            )}
            {movie.country && (
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-500">Country</p>
                <p className="mt-1 text-sm text-slate-200">{movie.country}</p>
              </div>
            )}
            {movie.licenseLabel && (
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-500">Availability</p>
                <p className="mt-1 text-sm text-slate-200">{movie.licenseLabel}</p>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* For Web Series: Season Selector & Episodes Grid */}
      {movie.episodes && movie.episodes.length > 0 && (
        <section className="mt-10 space-y-4 pt-6 border-t border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                Episodes {availableSeasons.length > 0 ? `· Season ${selectedSeason}` : ''}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {displayedEpisodes.length} Episodes available · Click any episode to play immediately
              </p>
            </div>

            {availableSeasons.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
                {availableSeasons.map((seasonNum) => (
                  <button
                    key={seasonNum}
                    type="button"
                    onClick={() => {
                      setSelectedSeason(seasonNum);
                      const inTargetSeason = movie.episodes?.filter(
                        (e) => (e.seasonNumber || 1) === seasonNum
                      );
                      if (inTargetSeason && inTargetSeason.length > 0) {
                        setCurrentEpisodeId(inTargetSeason[0].id);
                        setSelectedServerIndex(0);
                      }
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      selectedSeason === seasonNum
                        ? 'bg-[#FFC400] text-[#080B18] shadow-md font-bold'
                        : 'bg-white/10 border border-white/15 text-slate-300 hover:bg-white/20 hover:text-white'
                    }`}
                  >
                    Season {seasonNum}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
            {displayedEpisodes.map((ep) => {
              const isCurrentPlaying = currentEpisode?.id === ep.id;
              return (
                <div
                  key={ep.id}
                  onClick={() => handleSelectEpisode(ep)}
                  className={`group rounded-xl bg-[#111827]/80 border overflow-hidden flex flex-col justify-between transition-all duration-200 cursor-pointer ${
                    isCurrentPlaying
                      ? 'border-[#FFC400] shadow-[0_0_20px_rgba(255,196,0,0.25)] ring-1 ring-[#FFC400]/40'
                      : 'border-white/[0.08] hover:border-white/30 hover:bg-[#111827]'
                  }`}
                >
                  <div className="relative aspect-video bg-black overflow-hidden">
                    <SmartImage
                      src={ep.thumbnailUrl}
                      alt={ep.title}
                      fallbackTitle={ep.title}
                      className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-black/40 group-hover:bg-black/20 flex items-center justify-center transition-all">
                      <span
                        className={`w-11 h-11 rounded-full flex items-center justify-center shadow-xl transition-transform group-hover:scale-110 ${
                          isCurrentPlaying ? 'bg-[#FFC400] text-[#080B18]' : 'bg-white/90 text-black'
                        }`}
                      >
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </span>
                    </div>
                    {isCurrentPlaying && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#FFC400] text-[10px] font-bold text-[#080B18] shadow-md">
                        Playing Now
                      </span>
                    )}
                    {ep.runtimeMinutes > 0 && (
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white/90">
                        {ep.runtimeMinutes}m
                      </span>
                    )}
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="text-[#FFC400] font-bold">E{ep.episodeNumber}</span>
                      <span className="text-slate-400">S{ep.seasonNumber || selectedSeason}</span>
                    </div>
                    <h3 className="font-sans text-sm font-semibold text-white group-hover:text-[#FFDA63] transition-colors truncate">
                      {ep.title}
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                      {ep.synopsis || `Watch Episode ${ep.episodeNumber} of ${movie.title} in HD.`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Lower Section: Cast & Discussion (Exact Jailer 2 Layout) */}
      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-12 pt-6 border-t border-white/10">
        {/* Cast & Credits */}
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="font-display text-xl font-bold text-white">Cast & Crew</h2>
          </div>
          {movie.cast && movie.cast.length > 0 ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {movie.cast.map((member) => (
                <div key={member.id} className="rounded-xl border border-white/[0.08] bg-[#111827]/60 p-3">
                  <p className="truncate text-sm font-semibold text-white">{member.name}</p>
                  <p className="mt-1 truncate text-xs text-slate-400">{member.role}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">Cast details coming soon.</p>
          )}
        </section>

        {/* Discussion / Comments Section (Exact Jailer 2 Layout) */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-white/10 pb-3">
            <MessageCircle className="h-4 w-4 text-[#FFC400]" />
            <h2 className="font-display text-xl font-bold text-white">Discussion</h2>
          </div>
          <p className="text-xs leading-5 text-slate-400">
            Join the conversation. Comments are saved in this browser.
          </p>
          <form onSubmit={submitComment} className="space-y-2.5">
            <label className="sr-only" htmlFor="movie-display-name">
              Display name
            </label>
            <input
              id="movie-display-name"
              required
              maxLength={48}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your display name"
              className="h-10 w-full rounded-lg border border-white/10 bg-[#080B18] px-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FFC400]"
            />
            <label className="sr-only" htmlFor="movie-comment">
              Your comment
            </label>
            <textarea
              id="movie-comment"
              required
              maxLength={1000}
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Leave a review or thoughts..."
              className="w-full resize-y rounded-lg border border-white/10 bg-[#080B18] p-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FFC400]"
            />
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#FFC400] px-4 text-xs font-bold text-[#080B18] hover:bg-[#FFD133] cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" /> Post comment
            </button>
          </form>

          <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
            {posts.length > 0 ? (
              posts.map((post) => (
                <article key={post.id} className="rounded-lg border border-white/[0.07] bg-[#111827]/55 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-semibold text-white">{post.name}</p>
                    <time className="shrink-0 text-[10px] text-slate-500">
                      {new Date(post.createdAt).toLocaleDateString()}
                    </time>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-5 text-slate-300">
                    {post.message}
                  </p>
                </article>
              ))
            ) : (
              <p className="text-xs text-slate-500 py-3 text-center">Be the first to leave a comment!</p>
            )}
          </div>
        </section>
      </div>

      {/* Sponsored Partner Banner */}
      <div className="mt-12">
        <AdSlot
          placement="movie_details"
          format="display_banner"
          onSelectMovieSlug={(targetSlug) => {
            const found = similar.find((m) => m.slug === targetSlug);
            if (found) onSelectMovie(found);
          }}
        />
      </div>

      {/* You Might Also Like Swimlane */}
      {similar.length > 0 && (
        <div className="mt-12">
          <SwimlaneRow
            title="You might also like"
            subtitle="Recommended based on genre, mood, and viewer ratings"
            items={similar.map((m) => ({ movie: m }))}
            onSelectMovie={onSelectMovie}
            onPlayMovie={(m) => onSelectMovie(m)}
          />
        </div>
      )}

      {/* Footer Report Issue link */}
      <div className="mt-10 flex justify-end">
        <button
          type="button"
          onClick={() => setReportOpen(true)}
          className="inline-flex items-center gap-2 text-xs text-slate-500 hover:text-slate-200 cursor-pointer"
        >
          Report playback issue
        </button>
      </div>

      {/* Trailer Modal (if clicked via trailer button) */}
      {trailerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl rounded-2xl border border-white/15 bg-[#111827] overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-white">
                Trailer Preview — {movie.title}
              </h3>
              <button
                type="button"
                onClick={() => setTrailerOpen(false)}
                className="w-8 h-8 rounded-lg border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close trailer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="aspect-video bg-black">
              {movie.trailerUrl?.includes('youtube') || movie.trailerUrl?.includes('youtu.be') ? (
                <iframe
                  className="w-full h-full border-0"
                  src={toEmbedUrl(movie.trailerUrl)}
                  title={`${movie.title} trailer`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              ) : (
                <video
                  src={movie.mediaAssets?.find((a) => a.format === 'mp4')?.url || movie.trailerUrl}
                  poster={movie.backdropUrl}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Report Playback Issue Modal */}
      {reportOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#111827] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Report Playback Issue</h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="w-8 h-8 rounded-lg border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Issue Type</label>
              <select
                value={reportCategory}
                onChange={(e) =>
                  setReportCategory(
                    e.target.value as 'buffering' | 'audio_sync' | 'subtitles' | 'broken_stream' | 'other'
                  )
                }
                className="w-full h-10 px-3 rounded-lg border border-white/15 bg-[#080B18] text-sm text-white"
              >
                <option value="buffering">Video buffering or stuttering</option>
                <option value="audio_sync">Audio out of sync</option>
                <option value="subtitles">Subtitles missing or mistimed</option>
                <option value="broken_stream">Stream fails to load</option>
                <option value="other">Other playback issue</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Details</label>
              <textarea
                required
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Tell us what happened and at what timestamp..."
                className="w-full p-3 rounded-lg border border-white/15 bg-[#080B18] text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="h-10 px-4 rounded-lg border border-white/10 text-sm text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportSubmitting}
                className="h-10 px-5 rounded-lg bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {reportSubmitting ? 'Sending...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
