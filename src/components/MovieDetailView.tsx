import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  Check,
  Film,
  Flag,
  Play,
  Plus,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { api } from '../lib/api';
import { triggerDirectAd } from '../lib/adNetwork';
import type { Episode, MovieItem } from '../types/umbrella';
import { PopcornMascot } from './PopcornMascot';
import { SmartImage } from './SmartImage';
import { SwimlaneRow } from './SwimlaneRow';
import { AdSlot } from './AdSlot';

interface MovieDetailViewProps {
  slug: string;
  onBack: () => void;
  onSelectMovie: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem, episode?: Episode, initialServerIndex?: number) => void;
  onCatalogRefresh?: () => void;
}

export function MovieDetailView({
  slug,
  onBack,
  onSelectMovie,
  onPlay,
  onCatalogRefresh,
}: MovieDetailViewProps) {
  const { watchlistIds, toggleWatchlist, notify } = useAuth();
  const {
    permission,
    requestBrowserPermission,
    releasedWatchlistMovieIds,
    markMovieAsReleased,
  } = useNotifications();
  const [movie, setMovie] = useState<MovieItem | null>(null);
  const [releasing, setReleasing] = useState(false);
  const [similar, setSimilar] = useState<MovieItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState<
    'buffering' | 'audio_sync' | 'subtitles' | 'broken_stream' | 'other'
  >('buffering');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  const availableSeasons = useMemo(() => {
    if (!movie?.episodes || movie.episodes.length === 0) return [];
    const set = new Set(movie.episodes.map((ep) => ep.seasonNumber || 1));
    return Array.from(set).sort((a, b) => a - b);
  }, [movie?.episodes]);

  const [selectedSeason, setSelectedSeason] = useState<number>(1);

  useEffect(() => {
    if (availableSeasons.length > 0) {
      if (!availableSeasons.includes(selectedSeason)) {
        setSelectedSeason(availableSeasons.includes(1) ? 1 : availableSeasons[0]);
      }
    }
  }, [availableSeasons, selectedSeason]);

  const displayedEpisodes = useMemo(() => {
    if (!movie?.episodes) return [];
    if (availableSeasons.length === 0) return movie.episodes;
    return movie.episodes.filter((ep) => (ep.seasonNumber || 1) === selectedSeason);
  }, [movie?.episodes, selectedSeason, availableSeasons]);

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
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load movie details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  // Dynamic SEO metadata injection for movie/series detail
  useEffect(() => {
    if (!movie) return;

    const previousTitle = document.title;
    const isSeries = movie.type === 'series';
    const typeLabel = isSeries ? 'Web Series' : 'Movie';
    const seoTitle = `Watch ${movie.title} (${movie.releaseYear || ''}) ${typeLabel} Free Online in HD | Umbrella Movie`;
    document.title = seoTitle;

    // Update meta description
    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute('content') || '';
    if (metaDesc && movie.synopsis) {
      metaDesc.setAttribute('content', `Stream ${movie.title} (${movie.releaseYear}) in full HD on Umbrella Movie. ${movie.synopsis.slice(0, 160)}`);
    }

    // Update canonical link for this specific title
    const canonicalLink = document.getElementById('canonical-link') as HTMLLinkElement | null;
    const prevCanonical = canonicalLink?.getAttribute('href') || 'https://umbrellamovie.com/';
    const movieCanonical = `https://umbrellamovie.com/movie/${encodeURIComponent(movie.slug)}`;
    if (canonicalLink) {
      canonicalLink.setAttribute('href', movieCanonical);
    }

    // Update OpenGraph URL
    const ogUrl = document.querySelector('meta[property="og:url"]');
    const prevOgUrl = ogUrl?.getAttribute('content') || 'https://umbrellamovie.com/';
    if (ogUrl) {
      ogUrl.setAttribute('content', movieCanonical);
    }

    // Inject JSON-LD Schema for Movie/TVSeries Google rich snippets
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
      aggregateRating: movie.imdbRating ? {
        '@type': 'AggregateRating',
        ratingValue: movie.imdbRating,
        bestRating: 10,
        ratingCount: Math.round((movie.popularityScore || 50) * 10),
      } : undefined,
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

  const handleShare = async () => {
    if (!movie) return;
    const shareUrl = `${window.location.origin}/#movie/${movie.slug}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify(`Link copied for "${movie.title}".`, 'success');
    } catch {
      notify(`Share URL: ${shareUrl}`, 'info');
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
      notify(
        err instanceof Error ? err.message : 'Could not submit report.',
        'error'
      );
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

  const inWatchlist = watchlistIds.includes(movie.id);
  const isUpcoming = movie.releaseStatus === 'upcoming';
  const hasPlayableSource = movie.mediaAssets.length > 0 || Boolean(movie.embedServers?.length) || Boolean(
    movie.episodes?.some((episode) => episode.mediaAssets.length > 0 || episode.embedServers?.length)
  );
  const hasNewReleaseAlert = !isUpcoming && releasedWatchlistMovieIds.has(movie.id);

  const handleNotifyOnRelease = async () => {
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

  return (
    <div className="pb-16">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-8 pt-6 sm:pt-8">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-[#FFC400] transition-colors mb-5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Browse</span>
        </button>

        <section className="relative aspect-[16/10] sm:aspect-video max-h-[680px] min-h-[220px] overflow-hidden rounded-2xl sm:rounded-3xl border border-white/10 bg-[#03050b] shadow-2xl shadow-black/30" aria-label={`${movie.title} screening`}>
          <SmartImage src={movie.backdropUrl || movie.posterUrl} alt={`${movie.title} screening preview`} fallbackTitle={movie.title} className="absolute inset-0 h-full w-full object-cover object-center sm:object-[center_25%] opacity-70" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050711]/95 via-[#050711]/30 to-black/35" />
          <div className="absolute left-3 top-3 sm:left-6 sm:top-6 flex flex-wrap gap-1.5 sm:gap-2">
            <span className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-white/15 bg-black/65 px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-white backdrop-blur">
              <span className={`h-2 w-2 rounded-full ${isUpcoming ? 'bg-amber-400' : hasPlayableSource ? 'bg-emerald-400' : 'bg-slate-400'}`} />
              {isUpcoming ? 'Coming soon' : hasPlayableSource ? 'Ready to watch' : 'Catalog listing'}
            </span>
            {Array.isArray(movie.mediaAssets) && movie.mediaAssets.slice(0, 2).map((asset) => asset?.quality ? <span key={asset.id} className="rounded-full border border-white/15 bg-black/45 px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium text-white/90 backdrop-blur">{asset.quality}</span> : null)}
          </div>
          {!isUpcoming && hasPlayableSource ? (
            <button
              type="button"
              onClick={() => {
                triggerDirectAd({ source: 'movie_play_hero' });
                onPlay(movie, movie.episodes?.[0]);
              }}
              aria-label={`Play ${movie.title}`}
              className="group absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2.5 sm:gap-3 text-white cursor-pointer active:scale-95 transition-transform"
            >
              <span className="flex h-14 w-14 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-[#FFC400] text-[#080B18] shadow-[0_0_55px_rgba(255,196,0,.45)] transition-transform group-hover:scale-105"><Play className="ml-1 h-6 w-6 sm:h-7 sm:w-7 fill-current" /></span>
              <span className="rounded-full bg-black/60 px-3 py-1 text-[11px] sm:text-xs font-semibold tracking-wide backdrop-blur">Play {movie.type === 'series' ? 'episode' : 'movie'}</span>
            </button>
          ) : !isUpcoming && !hasPlayableSource ? (
            <p className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15 bg-black/55 px-4 py-2 text-xs font-medium text-white/90 backdrop-blur">Catalog listing · playback not configured</p>
          ) : null}
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-3.5 sm:p-7">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[.18em] text-[#FFC400]">{movie.type === 'series' ? 'Series' : 'Movie'} · {movie.releaseYear}</p>
            <h1 className="font-display text-xl sm:text-4xl font-bold tracking-tight text-white line-clamp-2" style={{ textWrap: 'balance' }}>{movie.title}</h1>
            <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-0.5 text-[11px] sm:text-sm text-slate-200">
              {movie.runtimeMinutes > 0 && <><span>{movie.runtimeMinutes} min</span><span aria-hidden="true">•</span></>}
              {movie.genres.length > 0 && <><span>{movie.genres.join(' / ')}</span><span aria-hidden="true">•</span></>}
              <span>{movie.language}</span><span aria-hidden="true">•</span>
              {movie.imdbRating > 0 && <><span className="text-[#FFC400]">★ {movie.imdbRating.toFixed(1)}</span><span aria-hidden="true">•</span></>}
              <span>{movie.maturityRating}</span>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 sm:gap-8 pt-5 sm:pt-7 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-10">
          <div className="min-w-0 space-y-5">
              <div className="pt-1 flex flex-wrap items-center gap-2.5 sm:gap-3">
                {!isUpcoming && hasPlayableSource ? (
                  <button
                    type="button"
                    onClick={() => {
                      triggerDirectAd({ source: 'movie_play_main' });
                      onPlay(movie, movie.episodes?.[0]);
                    }}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 sm:gap-2.5 h-11 sm:h-12 px-6 sm:px-7 rounded-xl bg-white hover:bg-white/90 text-black font-bold text-sm sm:text-base cursor-pointer whitespace-nowrap shadow-xl transition-transform active:scale-95"
                  >
                    <Play className="w-4 sm:w-5 h-4 sm:h-5 fill-black ml-0.5" />
                    <span>{movie.episodes?.length ? 'Play S1 E1' : 'Play Movie'}</span>
                  </button>
                ) : isUpcoming ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleNotifyOnRelease()}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 sm:gap-2.5 h-11 sm:h-12 px-5 sm:px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs sm:text-base cursor-pointer whitespace-nowrap shadow-lg transition-transform active:scale-95"
                    >
                      <BellRing className="w-4 h-4" />
                      <span>
                        {inWatchlist ? 'Release Alert Active' : 'Remind Me'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={releasing}
                      onClick={() => void handleReleaseNow()}
                      className="inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-4 sm:px-5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm cursor-pointer whitespace-nowrap disabled:opacity-50 transition-transform active:scale-95"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>{releasing ? 'Publishing...' : 'Mark Released Now'}</span>
                    </button>
                  </>
                ) : (
                  <p className="inline-flex h-11 sm:h-12 items-center rounded-xl border border-white/10 bg-white/[0.04] px-4 text-xs sm:text-sm text-slate-300">Catalog listing · playback not configured</p>
                )}

                {movie.trailerUrl && <button
                  type="button"
                  onClick={() => setTrailerOpen(true)}
                  className="inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-4 sm:px-5 rounded-xl border border-white/20 bg-white/15 hover:bg-white/25 text-white font-semibold text-xs sm:text-sm cursor-pointer whitespace-nowrap backdrop-blur-sm transition-transform active:scale-95"
                >
                  <Film className="w-4 h-4" />
                  <span>Trailer</span>
                </button>}

                <button
                  type="button"
                  onClick={() => void toggleWatchlist(movie.id, movie.title)}
                  className="inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-4 sm:px-5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm cursor-pointer whitespace-nowrap backdrop-blur-sm transition-transform active:scale-95"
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
                  className="w-11 sm:w-12 h-11 sm:h-12 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                  title="Share"
                >
                  <Share2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="w-11 sm:w-12 h-11 sm:h-12 rounded-xl border border-white/10 bg-transparent hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                  title="Report Issue"
                >
                  <Flag className="w-4 h-4 text-[#E50914]" />
                </button>
              </div>

            {movie.embedServers && movie.embedServers.length > 0 && (
              <div className="glass-server-box p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5 mb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#FFC400]">
                    Select Playback Server
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {movie.embedServers.length} servers online
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5">
                  {movie.embedServers.map((server, idx) => (
                    <button
                      key={`${server.name}-${idx}`}
                      type="button"
                      onClick={() => {
                        triggerDirectAd({ source: 'movie_server_button' });
                        onPlay(movie, movie.episodes?.[0], idx);
                      }}
                      className="inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2.5 rounded-xl glass-btn text-xs font-semibold text-slate-200 hover:border-[#FFC400] hover:text-[#FFDA63] hover:bg-[#FFC400]/15 transition-all cursor-pointer shadow-sm active:scale-95"
                    >
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                      <span className="text-slate-400 font-mono">#{idx + 1}</span>
                      <span className="truncate">{server.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {movie.genres.length > 0 && <div className="flex flex-wrap gap-2">{movie.genres.map((genre) => <span key={genre} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-300">{genre}</span>)}</div>}
            <div className="space-y-2">
              <h2 className="font-display text-lg font-semibold text-white">About this {movie.type === 'series' ? 'series' : 'movie'}</h2>
              <p className="text-sm leading-7 text-slate-300 sm:text-base">{movie.synopsis}</p>
              {movie.tagline && <p className="text-sm italic text-slate-400">“{movie.tagline}”</p>}
            </div>
            <div className="pt-1 text-xs text-slate-400 flex flex-wrap gap-x-6 gap-y-2">
              {movie.director && movie.director !== 'Not listed' && <span>Director: <strong className="text-slate-200 font-medium">{movie.director}</strong></span>}
              <span>Origin: <strong className="text-slate-200 font-medium">{movie.country}</strong></span>
            </div>
          </div>
          <aside className="flex gap-4 rounded-2xl glass-server-box p-4 lg:block lg:space-y-4 lg:p-5">
            <div className="w-24 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black sm:w-32 lg:w-full"><div className="aspect-[2/3]"><SmartImage src={movie.posterUrl} alt={`${movie.title} poster`} fallbackTitle={movie.title} className="h-full w-full object-cover object-center" /></div></div>
            <div className="space-y-3 py-1">
              <div><p className="text-[11px] uppercase tracking-wider text-slate-500">Viewing details</p><p className="mt-1 text-sm font-semibold text-white">{movie.releaseYear}{movie.runtimeMinutes > 0 ? ` · ${movie.runtimeMinutes} min` : ''}</p></div>
              <div><p className="text-[11px] uppercase tracking-wider text-slate-500">Audio</p><p className="mt-1 text-sm text-slate-200">{movie.language}</p></div>
              <div><p className="text-[11px] uppercase tracking-wider text-slate-500">Availability</p><p className="mt-1 text-sm text-slate-200">{movie.licenseLabel}</p></div>
            </div>
          </aside>
        </div>
      </div>

      {/* Episodes (if series) + Cast & Credits + Similar Movies */}
      <div className="max-w-[1320px] mx-auto px-4 sm:px-8 pt-12 space-y-14">
        {/* Sponsored Cinema Partner Ad Slot */}
        <AdSlot
          placement="movie_details"
          format="display_banner"
          onSelectMovieSlug={(targetSlug) => {
            const found = similar.find((m) => m.slug === targetSlug);
            if (found) onSelectMovie(found);
          }}
        />

        {movie.episodes && movie.episodes.length > 0 && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">
                  Episodes {availableSeasons.length > 0 ? `· Season ${selectedSeason}` : ''}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {displayedEpisodes.length} {displayedEpisodes.length === 1 ? 'Episode' : 'Episodes'} available
                </p>
              </div>

              {availableSeasons.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
                  {availableSeasons.map((seasonNum) => (
                    <button
                      key={seasonNum}
                      type="button"
                      onClick={() => setSelectedSeason(seasonNum)}
                      className={`px-4 py-1.5 rounded-md text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                        selectedSeason === seasonNum
                          ? 'bg-white text-black shadow-md'
                          : 'bg-white/10 border border-white/15 text-slate-300 hover:bg-white/20 hover:text-white'
                      }`}
                    >
                      Season {seasonNum}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {displayedEpisodes.map((ep) => (
                <div
                  key={ep.id}
                  className="group rounded-md bg-[#181818] border border-white/[0.08] hover:border-white/30 overflow-hidden flex flex-col justify-between transition-all duration-200"
                >
                  <div className="relative aspect-video bg-black overflow-hidden">
                    <SmartImage
                      src={ep.thumbnailUrl}
                      alt={ep.title}
                      fallbackTitle={ep.title}
                      className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        triggerDirectAd({ source: 'episode_play_button' });
                        onPlay(movie, ep);
                      }}
                      className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer"
                      aria-label={`Play ${ep.title}`}
                    >
                      <span className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center shadow-2xl transition-transform hover:scale-110">
                        <Play className="w-5 h-5 fill-black ml-0.5" />
                      </span>
                    </button>
                    {ep.runtimeMinutes > 0 && (
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white/90">
                        {ep.runtimeMinutes}m
                      </span>
                    )}
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
                      <span className="text-[#E50914] font-bold">
                        E{ep.episodeNumber}
                      </span>
                      <span>S{ep.seasonNumber || selectedSeason}</span>
                    </div>
                    <h3 className="font-sans text-sm font-semibold text-white group-hover:text-amber-400 transition-colors truncate">
                      {ep.title}
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                      {ep.synopsis || `Watch Episode ${ep.episodeNumber} of ${movie.title} in HD.`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Cast & Crew */}
        {movie.cast.length > 0 && <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">Cast & Crew</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {movie.cast.map((member) => (
              <div
                key={member.id}
                className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 space-y-1"
              >
                <p className="font-display text-sm font-semibold text-white">
                  {member.name}
                </p>
                <p className="text-xs text-slate-400">{member.role}</p>
              </div>
            ))}
          </div>
        </section>}

        {/* Similar Movies */}
        <SwimlaneRow
          title="Similar Titles"
          subtitle="Recommended based on genre, mood, and viewer ratings"
          items={similar.map((m) => ({ movie: m }))}
          onSelectMovie={onSelectMovie}
          onPlayMovie={(m) => onPlay(m, m.episodes?.[0])}
        />
      </div>

      {/* Trailer Modal */}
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
              <video
                src={movie.mediaAssets.find((a) => a.format === 'mp4')?.url || movie.trailerUrl}
                poster={movie.backdropUrl}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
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
              <h3 className="font-display text-lg font-bold text-white">
                Report Playback Issue
              </h3>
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
                    e.target.value as
                      | 'buffering'
                      | 'audio_sync'
                      | 'subtitles'
                      | 'broken_stream'
                      | 'other'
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
    </div>
  );
}
