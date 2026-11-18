import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Film,
  Info,
  Plus,
  Search,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import type { MovieItem } from '../types/umbrella';
import { PopcornMascot } from './PopcornMascot';
import { SmartImage } from './SmartImage';

interface ComingSoonViewProps {
  upcomingTitles: MovieItem[];
  onSelectMovie: (movie: MovieItem) => void;
  onBackHome: () => void;
}

export function ComingSoonView({
  upcomingTitles,
  onSelectMovie,
  onBackHome,
}: ComingSoonViewProps) {
  const { watchlistIds, toggleWatchlist } = useAuth();
  const { requestBrowserPermission, permission } = useNotifications();

  const [selectedYear, setSelectedYear] = useState<'all' | 2025 | 2026 | 2027>('all');
  const [selectedFormat, setSelectedFormat] = useState<'all' | 'movie' | 'series'>('all');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'anticipated' | 'year' | 'alpha'>('anticipated');
  const [spotlightIndex, setSpotlightIndex] = useState(0);

  // Strictly filter for non-released titles without playable streams
  const nonReleasedTitles = useMemo(() => {
    return upcomingTitles.filter(
      (m) =>
        m.releaseStatus === 'upcoming' &&
        !m.mediaAssets?.length &&
        !m.embedServers?.length &&
        !m.episodes?.some((ep) => ep.mediaAssets?.length || ep.embedServers?.length)
    );
  }, [upcomingTitles]);

  // Curate 6 top upcoming tentpole blockbusters for the spotlight carousel
  const spotlightTitles = useMemo(() => {
    const tentpoleSlugs = [
      'superman',
      'avengers-secret-wars',
      'a-minecraft-movie',
      'chhaava',
      'the-batman-part-ii',
      'wednesday-season-3',
      'jurassic-world-rebirth',
      'stranger-things-season-5',
    ];
    const picked: MovieItem[] = [];
    for (const slug of tentpoleSlugs) {
      const found = nonReleasedTitles.find((m) => m.slug.includes(slug) || slug.includes(m.slug));
      if (found && !picked.some((p) => p.id === found.id)) {
        picked.push(found);
      }
    }
    // If not found by slug, take highest popularity score
    if (picked.length < 5) {
      const sorted = [...nonReleasedTitles].sort((a, b) => b.popularityScore - a.popularityScore);
      for (const m of sorted) {
        if (!picked.some((p) => p.id === m.id)) {
          picked.push(m);
        }
        if (picked.length >= 6) break;
      }
    }
    return picked.slice(0, 6);
  }, [nonReleasedTitles]);

  const activeSpotlight = spotlightTitles[spotlightIndex] || spotlightTitles[0];

  // Slate counts
  const counts = useMemo(() => {
    return {
      all: nonReleasedTitles.length,
      y2025: nonReleasedTitles.filter((m) => m.releaseYear === 2025).length,
      y2026: nonReleasedTitles.filter((m) => m.releaseYear === 2026).length,
      y2027: nonReleasedTitles.filter((m) => m.releaseYear >= 2027).length,
      movies: nonReleasedTitles.filter((m) => m.type === 'movie').length,
      series: nonReleasedTitles.filter((m) => m.type === 'series').length,
    };
  }, [nonReleasedTitles]);

  // Available unique genres
  const genres = useMemo(() => {
    const set = new Set<string>();
    for (const m of nonReleasedTitles) {
      for (const g of m.genres) {
        if (g) set.add(g);
      }
    }
    return ['All', ...Array.from(set).sort()];
  }, [nonReleasedTitles]);

  // Filtered titles
  const filteredTitles = useMemo(() => {
    let list = nonReleasedTitles;

    // Filter year
    if (selectedYear !== 'all') {
      if (selectedYear === 2027) {
        list = list.filter((m) => m.releaseYear >= 2027);
      } else {
        list = list.filter((m) => m.releaseYear === selectedYear);
      }
    }

    // Filter format
    if (selectedFormat !== 'all') {
      list = list.filter((m) => m.type === selectedFormat);
    }

    // Filter genre
    if (selectedGenre !== 'All') {
      list = list.filter((m) => m.genres.includes(selectedGenre));
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.director.toLowerCase().includes(q) ||
          m.synopsis.toLowerCase().includes(q) ||
          m.cast.some((c) => c.name.toLowerCase().includes(q)) ||
          String(m.releaseYear).includes(q)
      );
    }

    // Sort
    const sorted = [...list];
    if (sortBy === 'anticipated') {
      sorted.sort(
        (a, b) =>
          (Number(b.popularityScore) || 0) - (Number(a.popularityScore) || 0) ||
          (Number(b.releaseYear) || 0) - (Number(a.releaseYear) || 0)
      );
    } else if (sortBy === 'year') {
      sorted.sort(
        (a, b) =>
          (Number(a.releaseYear) || 0) - (Number(b.releaseYear) || 0) ||
          (Number(b.popularityScore) || 0) - (Number(a.popularityScore) || 0)
      );
    } else if (sortBy === 'alpha') {
      sorted.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    }

    return sorted;
  }, [upcomingTitles, selectedYear, selectedFormat, selectedGenre, searchQuery, sortBy]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 space-y-12">
      {/* Top Navigation & Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl glass-btn text-slate-300 hover:text-white text-xs font-semibold transition-all cursor-pointer shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>
          <div className="h-4 w-px bg-white/20" />
          <div className="inline-flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#FFC400]" />
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-white">
              Coming Soon Slate
            </h1>
          </div>
        </div>

        {/* Global notification toggle */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400 hidden md:inline">
            Get instant alerts when links arrive:
          </span>
          <button
            type="button"
            onClick={() => void requestBrowserPermission()}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              permission === 'granted'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'bg-[#FFC400]/15 text-[#FFDA63] border border-[#FFC400]/30 hover:bg-[#FFC400]/25'
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>{permission === 'granted' ? 'Alerts Enabled' : 'Enable Release Alerts'}</span>
          </button>
        </div>
      </div>

      {/* Spotlight Tentpole Hero Banner */}
      {activeSpotlight && (
        <section
          aria-label="Upcoming Marquee Premiere"
          className="relative rounded-3xl overflow-hidden border border-[#FFC400]/30 glass-server-box shadow-2xl min-h-[420px] flex flex-col justify-end p-6 sm:p-10"
        >
          {/* Backdrop Image */}
          <div className="absolute inset-0 z-0">
            <SmartImage
              src={activeSpotlight.backdropUrl || activeSpotlight.posterUrl}
              alt={activeSpotlight.title}
              fallbackTitle={activeSpotlight.title}
              className="w-full h-full object-cover object-top opacity-35 scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#080B18] via-[#080B18]/70 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#080B18] via-[#080B18]/80 to-transparent w-full md:w-3/4" />
          </div>

          {/* Foreground Spotlight Details */}
          <div className="relative z-10 max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFC400] text-[#080B18] text-xs font-bold uppercase tracking-wider shadow-md">
              <Clapperboard className="w-3.5 h-3.5" />
              <span>Tentpole Headliner · {activeSpotlight.releaseYear}</span>
            </div>

            <h2 className="font-display text-3xl sm:text-5xl font-black text-white tracking-tight drop-shadow-md">
              {activeSpotlight.title}
            </h2>

            {activeSpotlight.tagline && (
              <p className="text-sm sm:text-base font-medium text-[#FFDA63] italic">
                "{activeSpotlight.tagline}"
              </p>
            )}

            <p className="text-xs sm:text-sm text-slate-300 line-clamp-3 leading-relaxed">
              {activeSpotlight.synopsis}
            </p>

            {/* Metadata pills */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 pt-1">
              <span className="px-2.5 py-0.5 rounded-md bg-white/10 font-semibold text-white">
                {activeSpotlight.type === 'movie' ? 'Theatrical Film' : 'Web Series'}
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-white/10 font-semibold text-white">
                {activeSpotlight.maturityRating || 'PG-13'}
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-white/10 font-semibold text-[#FFDA63]">
                {activeSpotlight.country}
              </span>
              {activeSpotlight.genres.slice(0, 3).map((g) => (
                <span key={g} className="px-2 py-0.5 rounded-md bg-[#111827] border border-white/10">
                  {g}
                </span>
              ))}
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-3">
              <button
                type="button"
                onClick={() => void toggleWatchlist(activeSpotlight.id)}
                className={`inline-flex items-center gap-2 h-11 px-5 rounded-xl font-bold text-sm transition-all cursor-pointer shadow-lg ${
                  watchlistIds.includes(activeSpotlight.id)
                    ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                    : 'bg-[#FFC400] text-[#080B18] hover:bg-[#ffe082]'
                }`}
              >
                {watchlistIds.includes(activeSpotlight.id) ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>In Watchlist (Notified)</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>Remind Me · Add to Watchlist</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onSelectMovie(activeSpotlight)}
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-white/10 text-white font-semibold text-sm hover:bg-white/20 transition-colors backdrop-blur-md border border-white/15 cursor-pointer"
              >
                <Info className="w-4 h-4 text-[#FFC400]" />
                <span>Full Details & Teaser</span>
              </button>
            </div>
          </div>

          {/* Spotlight Pagination / Selector */}
          {spotlightTitles.length > 1 && (
            <div className="relative z-10 mt-6 pt-4 border-t border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                {spotlightTitles.map((title, idx) => (
                  <button
                    key={title.id}
                    type="button"
                    onClick={() => setSpotlightIndex(idx)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                      idx === spotlightIndex
                        ? 'bg-[#FFC400] text-[#080B18] shadow-md'
                        : 'bg-[#111827]/80 text-slate-300 hover:text-white border border-white/10'
                    }`}
                  >
                    {title.title.slice(0, 24)} ({title.releaseYear})
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 shrink-0 ml-3">
                <button
                  type="button"
                  onClick={() =>
                    setSpotlightIndex((prev) => (prev > 0 ? prev - 1 : spotlightTitles.length - 1))
                  }
                  className="p-1.5 rounded-lg bg-[#111827] text-slate-300 hover:text-white border border-white/10 cursor-pointer"
                  aria-label="Previous spotlight"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSpotlightIndex((prev) => (prev < spotlightTitles.length - 1 ? prev + 1 : 0))
                  }
                  className="p-1.5 rounded-lg bg-[#111827] text-slate-300 hover:text-white border border-white/10 cursor-pointer"
                  aria-label="Next spotlight"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Main Filter & Slate Navigation Zone */}
      <div className="space-y-6">
        {/* Tier 1: Slate Years & Formats */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 glass-server-box p-4 rounded-2xl">
          {/* Release Year Slates */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Release Slate:
            </span>
            <button
              type="button"
              onClick={() => setSelectedYear('all')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                selectedYear === 'all'
                  ? 'bg-[#FFC400] text-[#080B18] shadow-lg'
                  : 'bg-[#1c2438] text-slate-300 border border-white/10 hover:text-white'
              }`}
            >
              All Upcoming ({counts.all})
            </button>
            <button
              type="button"
              onClick={() => setSelectedYear(2025)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                selectedYear === 2025
                  ? 'bg-[#FFC400] text-[#080B18] shadow-lg'
                  : 'bg-[#1c2438] text-slate-300 border border-white/10 hover:text-white'
              }`}
            >
              2025 Slate ({counts.y2025})
            </button>
            <button
              type="button"
              onClick={() => setSelectedYear(2026)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                selectedYear === 2026
                  ? 'bg-[#FFC400] text-[#080B18] shadow-lg'
                  : 'bg-[#1c2438] text-slate-300 border border-white/10 hover:text-white'
              }`}
            >
              2026 Headliners ({counts.y2026})
            </button>
            <button
              type="button"
              onClick={() => setSelectedYear(2027)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                selectedYear === 2027
                  ? 'bg-[#FFC400] text-[#080B18] shadow-lg'
                  : 'bg-[#1c2438] text-slate-300 border border-white/10 hover:text-white'
              }`}
            >
              2027 & Beyond ({counts.y2027})
            </button>
          </div>

          {/* Formats & Sort */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Format toggle */}
            <div className="flex items-center gap-1 bg-[#080B18] p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setSelectedFormat('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selectedFormat === 'all'
                    ? 'bg-[#FFC400] text-[#080B18]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setSelectedFormat('movie')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selectedFormat === 'movie'
                    ? 'bg-[#FFC400] text-[#080B18]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Film className="w-3 h-3" />
                <span>Movies ({counts.movies})</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedFormat('series')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selectedFormat === 'series'
                    ? 'bg-[#FFC400] text-[#080B18]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Tv className="w-3 h-3" />
                <span>Series ({counts.series})</span>
              </button>
            </div>

            {/* Sort toggle */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="h-9 px-3 rounded-xl bg-[#080B18] border border-white/15 text-xs font-semibold text-slate-200 cursor-pointer focus:outline-none focus:border-[#FFC400]"
            >
              <option value="anticipated">Most Anticipated</option>
              <option value="year">Release Year (Asc)</option>
              <option value="alpha">Title (A to Z)</option>
            </select>
          </div>
        </div>

        {/* Tier 2: Search and Genre Filter Chips */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {/* Genre Scroll Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1 shrink-0">
              Genre:
            </span>
            {genres.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setSelectedGenre(g)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedGenre === g
                    ? 'bg-[#FFC400] text-[#080B18]'
                    : 'bg-[#111827] text-slate-300 border border-white/10 hover:text-white'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          {/* Search Bar */}
          <div className="relative shrink-0 md:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter upcoming by title, cast..."
              className="w-full h-10 pl-9 pr-8 rounded-xl bg-[#111827] border border-white/15 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#FFC400]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[#FFC400]" />
          <h3 className="font-display text-lg font-bold text-white">
            Upcoming Releases
            {selectedYear !== 'all' && ` · ${selectedYear}`}
            {selectedGenre !== 'All' && ` · ${selectedGenre}`}
          </h3>
        </div>
        <span className="text-xs text-slate-400 font-medium">
          Showing {filteredTitles.length} of {nonReleasedTitles.length} scheduled titles
        </span>
      </div>

      {/* Titles Grid */}
      {filteredTitles.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
          {filteredTitles.map((movie) => {
            const inWatchlist = watchlistIds.includes(movie.id);
            return (
              <article
                key={movie.id}
                className="group flex flex-col gap-2.5 w-full relative"
              >
                {/* Poster container */}
                <div className="relative aspect-[2/3] w-full rounded-2xl overflow-hidden border border-white/10 bg-[#111827] transition-all duration-200 ease-out group-hover:scale-[1.03] group-hover:border-[#FFC400]/60 group-hover:shadow-xl group-hover:shadow-[#FFC400]/10">
                  <button
                    type="button"
                    onClick={() => onSelectMovie(movie)}
                    className="block w-full h-full text-left cursor-pointer focus:outline-none"
                    aria-label={`View details for ${movie.title}`}
                  >
                    <SmartImage
                      src={movie.posterUrl}
                      alt={`${movie.title} poster`}
                      fallbackTitle={movie.title}
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#080B18]/90 via-transparent to-transparent opacity-80 group-hover:opacity-95 transition-opacity" />
                  </button>

                  {/* Year & Status Badge */}
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#080B18]/90 border border-[#FFC400]/40 text-[#FFDA63] text-[10px] font-bold pointer-events-none shadow-md">
                    {movie.releaseYear}
                  </span>

                  {/* Format pill */}
                  <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded-md bg-[#111827]/90 border border-white/15 text-slate-300 text-[9px] font-semibold pointer-events-none uppercase">
                    {movie.type === 'movie' ? 'Film' : 'Series'}
                  </span>

                  {/* Hover Quick Actions */}
                  <div className="absolute inset-x-2 bottom-2 z-10 flex items-center justify-between gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => void toggleWatchlist(movie.id)}
                      className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-semibold cursor-pointer shadow-lg transition-transform active:scale-95 ${
                        inWatchlist
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#FFC400] text-[#080B18] hover:bg-[#ffe082]'
                      }`}
                      aria-label={inWatchlist ? 'Remove reminder' : 'Set reminder'}
                    >
                      {inWatchlist ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>{inWatchlist ? 'Saved' : 'Remind'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectMovie(movie)}
                      className="h-8 px-2 rounded-lg bg-[#080B18]/90 text-white text-xs font-medium border border-white/20 hover:bg-[#111827] cursor-pointer"
                      aria-label="View details"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Card Title & Info */}
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => onSelectMovie(movie)}
                    className="text-left font-display text-sm font-bold text-white hover:text-[#FFC400] transition-colors line-clamp-1 cursor-pointer"
                  >
                    {movie.title}
                  </button>
                  <p className="text-[11px] text-slate-400 line-clamp-1">
                    {movie.genres.slice(0, 2).join(' · ') || 'Cinema'} · {movie.country}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Empty Filter State */
        <div className="rounded-2xl border border-white/10 bg-[#111827]/60 py-16 px-6 flex flex-col items-center justify-center text-center space-y-4">
          <PopcornMascot
            size="lg"
            variant="confused"
            caption={`No upcoming titles found matching "${searchQuery || selectedGenre}".`}
          />
          <button
            type="button"
            onClick={() => {
              setSelectedYear('all');
              setSelectedFormat('all');
              setSelectedGenre('All');
              setSearchQuery('');
            }}
            className="h-10 px-5 rounded-xl bg-[#FFC400] text-[#080B18] font-bold text-xs cursor-pointer shadow-md"
          >
            Reset All Filters
          </button>
        </div>
      )}

      {/* Timeline & Release Guide */}
      <section className="rounded-2xl border border-white/10 bg-[#111827]/40 p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-3 text-[#FFC400]">
          <Clapperboard className="w-5 h-5" />
          <h4 className="font-display text-base font-bold text-white">
            Umbrella Movie Release Slate Policy
          </h4>
        </div>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-4xl">
          Titles listed in this Coming Soon section are in pre-production, filming, post-production, or theatrical runs. Umbrella Movie catalogs upcoming titles so members can track release schedules and receive automated notifications. High-definition playback streams and verified embed servers will activate automatically as each title reaches its official digital release window.
        </p>
      </section>
    </div>
  );
}
