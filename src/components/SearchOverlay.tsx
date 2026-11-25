import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Film,
  Flame,
  Play,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import { api, filterAndSortCatalog, getCatalogFacets } from '../lib/api';
import type { CatalogResponse, MovieItem } from '../types/umbrella';
import { MovieCard } from './MovieCard';
import { PopcornMascot } from './PopcornMascot';
import { SmartImage } from './SmartImage';

interface SearchOverlayProps {
  open: boolean;
  initialCatalog?: CatalogResponse | null;
  initialGenre?: string;
  trendingSearches: string[];
  onClose: () => void;
  onSelectMovie: (movie: MovieItem) => void;
  onPlayMovie: (movie: MovieItem) => void;
}

const RECENT_KEY = 'umbrella_recent_searches';
const PAGE_SIZE = 36;

const ALPHABET_INDEX = [
  'All',
  '#',
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
];

export function SearchOverlay({
  open,
  initialCatalog = null,
  initialGenre = 'All',
  trendingSearches,
  onClose,
  onSelectMovie,
  onPlayMovie,
}: SearchOverlayProps) {
  const [catalogData, setCatalogData] = useState<CatalogResponse | null>(initialCatalog);
  const [catalogLoading, setCatalogLoading] = useState(!initialCatalog);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  const [typeFilter, setTypeFilter] = useState<'all' | 'movie' | 'series'>('all');
  const [genre, setGenre] = useState(initialGenre);
  const [year, setYear] = useState<number>(0);
  const [minRating, setMinRating] = useState<number>(0);
  const [language, setLanguage] = useState('All');
  const [letter, setLetter] = useState('All');
  const [sort, setSort] = useState<'relevance' | 'title' | 'popular' | 'rating' | 'newest' | 'oldest'>('relevance');
  const [showFilters, setShowFilters] = useState(true);
  const [showAlphabet, setShowAlphabet] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const inputRef = useRef<HTMLInputElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = window.sessionStorage.getItem(RECENT_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (initialCatalog) {
      setCatalogData(initialCatalog);
      setCatalogLoading(false);
    }
  }, [initialCatalog]);

  useEffect(() => {
    setGenre(initialGenre || 'All');
  }, [initialGenre]);

  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => inputRef.current?.focus(), 20);
    if (!catalogData) {
      let active = true;
      setCatalogLoading(true);
      api
        .getCatalog()
        .then((res) => {
          if (active) setCatalogData(res);
        })
        .catch((err) => console.error('Failed to load catalog for search:', err))
        .finally(() => {
          if (active) setCatalogLoading(false);
        });
      return () => {
        active = false;
      };
    }
  }, [open, catalogData]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const facets = useMemo(() => {
    if (!catalogData) return { years: [], genres: [], languages: [] };
    return getCatalogFacets(catalogData.allItems);
  }, [catalogData]);

  // Compute all matches across formats first so we have instant live tab counts for Movies vs Web Series
  const baseMatches = useMemo(() => {
    if (!catalogData) return [];
    return filterAndSortCatalog(catalogData, {
      q: deferredQuery.trim() || undefined,
      genre: genre !== 'All' ? genre : undefined,
      year: year || undefined,
      minRating: minRating || undefined,
      language: language !== 'All' ? language : undefined,
      letter: letter !== 'All' ? letter : undefined,
      sort,
    }).allItems;
  }, [catalogData, deferredQuery, genre, year, minRating, language, letter, sort]);

  const formatCounts = useMemo(() => {
    let movies = 0;
    let series = 0;
    for (const item of baseMatches) {
      if (item.type === 'series') series++;
      else movies++;
    }
    return { all: baseMatches.length, movies, series };
  }, [baseMatches]);

  const results = useMemo(() => {
    if (typeFilter === 'all') return baseMatches;
    return baseMatches.filter((m) => m.type === typeFilter);
  }, [baseMatches, typeFilter]);

  // Reset pagination batch whenever filter criteria or query changes
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [deferredQuery, typeFilter, genre, year, minRating, language, letter, sort]);

  // Progressive infinite scroll inside the search modal
  useEffect(() => {
    if (!open) return;
    const node = loadMoreRef.current;
    if (!node || visibleCount >= results.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(results.length, prev + PAGE_SIZE));
        }
      },
      { rootMargin: '320px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [open, visibleCount, results.length]);

  const visibleResults = useMemo(
    () => results.slice(0, visibleCount),
    [results, visibleCount]
  );

  const quickMatches = useMemo(() => {
    if (!deferredQuery.trim()) return [];
    return results.slice(0, 4);
  }, [deferredQuery, results]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (genre !== 'All') count++;
    if (year > 0) count++;
    if (minRating > 0) count++;
    if (language !== 'All') count++;
    if (letter !== 'All') count++;
    if (sort !== 'relevance') count++;
    return count;
  }, [genre, year, minRating, language, letter, sort]);

  const resetAll = () => {
    setQuery('');
    setTypeFilter('all');
    setGenre('All');
    setYear(0);
    setMinRating(0);
    setLanguage('All');
    setLetter('All');
    setSort('relevance');
  };

  const recordSearchTerm = (term: string) => {
    const cleaned = term.trim();
    if (!cleaned) return;
    setRecentSearches((prev) => {
      const next = [cleaned, ...prev.filter((t) => t !== cleaned)].slice(0, 6);
      try {
        window.sessionStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  if (!open) return null;

  const isTyping = query.trim().length > 0;
  const isStaleDeferred = query !== deferredQuery;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#070A16]/95 backdrop-blur-2xl overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Search and filter movies and web series"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-5 space-y-5">
        {/* Sticky Spotlight Search Bar */}
        <div className="sticky top-0 z-30 pt-1 pb-3 bg-[#070A16]/90 backdrop-blur-xl -mx-4 px-4 sm:-mx-8 sm:px-8 border-b border-white/[0.07] space-y-3">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="relative flex-1 group">
              <Search className="w-5 h-5 text-[#FFC400] absolute left-4 top-1/2 -translate-y-1/2 transition-transform group-focus-within:scale-110" />
              <input
                ref={inputRef}
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    recordSearchTerm(query);
                    if (results.length === 1) {
                      onSelectMovie(results[0]);
                      onClose();
                    }
                  }
                }}
                placeholder="Search movies, web series, actors, directors, year (2026), or language (Telugu, Hindi)..."
                className="w-full h-12 sm:h-13 pl-12 pr-20 rounded-2xl glass-input text-white placeholder:text-slate-400 text-sm sm:text-base focus:outline-none focus:border-[#FFC400] shadow-lg transition-colors"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                {query ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      inputRef.current?.focus();
                    }}
                    className="p-1.5 rounded-lg bg-white/10 text-slate-300 hover:text-white hover:bg-white/20 cursor-pointer transition-colors"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[10px] font-mono text-slate-400">
                    ESC
                  </kbd>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`h-12 px-3.5 sm:px-4 rounded-2xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-all shrink-0 ${
                showFilters || activeFilterCount > 0
                  ? 'border-[#FFC400]/45 bg-[#FFC400]/10 text-[#FFDA63]'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="hidden sm:inline">Filters</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#FFC400] text-[#080B18] text-[10px] font-black leading-none">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="h-12 px-4 sm:px-5 rounded-2xl glass-btn text-slate-200 hover:text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shadow-md"
            >
              Close
            </button>
          </div>

          {/* Instant Format Segmented Tabs with Live Counts */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center p-1 rounded-xl bg-white/[0.04] border border-white/[0.08] gap-1">
              <button
                type="button"
                onClick={() => setTypeFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  typeFilter === 'all'
                    ? 'bg-[#FFC400] text-[#080B18] shadow-sm font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>All</span>
                <span className="opacity-75 font-mono text-[11px]">({formatCounts.all})</span>
              </button>

              <button
                type="button"
                onClick={() => setTypeFilter('movie')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  typeFilter === 'movie'
                    ? 'bg-[#FFC400] text-[#080B18] shadow-sm font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>Movies</span>
                <span className="opacity-75 font-mono text-[11px]">({formatCounts.movies})</span>
              </button>

              <button
                type="button"
                onClick={() => setTypeFilter('series')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  typeFilter === 'series'
                    ? 'bg-[#E50914] text-white shadow-sm font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <Tv className="w-3.5 h-3.5" />
                <span>Web Series</span>
                <span className="opacity-80 font-mono text-[11px]">({formatCounts.series})</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAlphabet((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  showAlphabet || letter !== 'All'
                    ? 'border-[#FFC400]/50 bg-[#FFC400]/15 text-[#FFDA63]'
                    : 'border-white/10 bg-white/[0.04] text-slate-300 hover:text-white'
                }`}
              >
                A–Z Index {letter !== 'All' ? `(${letter})` : ''}
              </button>

              {(isTyping || typeFilter !== 'all' || activeFilterCount > 0) && (
                <button
                  type="button"
                  onClick={resetAll}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[#FFC400] hover:bg-[#FFC400]/10 cursor-pointer transition-colors"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Dynamic Filter Controls */}
        {showFilters && (
          <div className="rounded-2xl glass-server-box p-3.5 flex flex-wrap items-center gap-2.5">
            <select
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              aria-label="Filter by genre"
              className="h-9 px-3 rounded-xl border border-white/10 bg-[#080B18] text-xs sm:text-sm text-white focus:border-[#FFC400] focus:outline-none cursor-pointer"
            >
              <option value="All">All Genres</option>
              {facets.genres.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>

            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              aria-label="Filter by release year"
              className="h-9 px-3 rounded-xl border border-white/10 bg-[#080B18] text-xs sm:text-sm text-white focus:border-[#FFC400] focus:outline-none cursor-pointer"
            >
              <option value={0}>Any Year</option>
              {facets.years.slice(0, 35).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              aria-label="Filter by language"
              className="h-9 px-3 rounded-xl border border-white/10 bg-[#080B18] text-xs sm:text-sm text-white focus:border-[#FFC400] focus:outline-none cursor-pointer"
            >
              <option value="All">All Languages</option>
              {facets.languages.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>

            <select
              value={minRating}
              onChange={(e) => setMinRating(Number(e.target.value))}
              aria-label="Filter by minimum rating"
              className="h-9 px-3 rounded-xl border border-white/10 bg-[#080B18] text-xs sm:text-sm text-white focus:border-[#FFC400] focus:outline-none cursor-pointer"
            >
              <option value={0}>All Ratings</option>
              <option value={8.5}>8.5+ IMDb</option>
              <option value={8.0}>8.0+ IMDb</option>
              <option value={7.5}>7.5+ IMDb</option>
              <option value={7.0}>7.0+ IMDb</option>
            </select>

            <select
              value={sort}
              onChange={(e) =>
                setSort(
                  e.target.value as 'relevance' | 'title' | 'popular' | 'rating' | 'newest' | 'oldest'
                )
              }
              aria-label="Sort results"
              className="h-9 px-3 rounded-xl border border-white/10 bg-[#080B18] text-xs sm:text-sm text-white focus:border-[#FFC400] focus:outline-none sm:ml-auto cursor-pointer"
            >
              <option value="relevance">Sort: Best Match</option>
              <option value="newest">Sort: Release Year (Newest)</option>
              <option value="popular">Sort: Most Popular</option>
              <option value="rating">Sort: Top Rated</option>
              <option value="title">Sort: Title (A - Z)</option>
              <option value="oldest">Sort: Release Year (Oldest)</option>
            </select>
          </div>
        )}

        {/* Collapsible A–Z Index Navigation Bar */}
        {showAlphabet && (
          <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 p-3 rounded-2xl bg-[#080B18]/80 border border-white/10 shadow-md">
            <span className="mr-2 text-xs font-bold uppercase tracking-wider text-[#FFC400] flex items-center gap-1.5 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FFC400]" />
              A–Z:
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {ALPHABET_INDEX.map((char) => (
                <button
                  key={char}
                  type="button"
                  onClick={() => setLetter(char)}
                  aria-pressed={letter === char}
                  className={`min-w-7 h-7 px-1.5 rounded-md text-[11px] font-bold transition-all flex items-center justify-center cursor-pointer ${
                    letter === char
                      ? 'bg-[#FFC400] text-[#080B18] shadow-sm font-black scale-105'
                      : 'bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 border border-white/[0.05]'
                  }`}
                >
                  {char}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Recent & Trending Searches (compact pills, prioritized when query is empty) */}
        {!isTyping && (recentSearches.length > 0 || trendingSearches.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recentSearches.length > 0 && (
              <div className="rounded-2xl glass-server-box p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                    <Clock className="w-3.5 h-3.5 text-[#FFC400]" />
                    <span>Recently Searched</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRecentSearches([]);
                      try {
                        window.sessionStorage.removeItem(RECENT_KEY);
                      } catch {}
                    }}
                    className="text-[11px] text-slate-500 hover:text-slate-300 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recentSearches.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => setQuery(term)}
                      className="px-2.5 py-1 rounded-full glass-btn text-xs text-slate-200 hover:text-[#FFDA63] hover:border-[#FFC400]/40 cursor-pointer"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {trendingSearches.length > 0 && (
              <div className="rounded-2xl glass-server-box p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                  <Flame className="w-3.5 h-3.5 text-[#E53935]" />
                  <span>Trending Searches</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {trendingSearches.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        setQuery(term);
                        recordSearchTerm(term);
                      }}
                      className="px-2.5 py-1 rounded-full glass-btn text-xs text-slate-200 hover:text-[#FFDA63] hover:border-[#FFC400]/40 cursor-pointer"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Instant Top Matches Cards (when typing) */}
        {quickMatches.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Top Matches
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {quickMatches.map((m) => (
                <div
                  key={`quick-${m.id}`}
                  className="flex items-center gap-3 p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] hover:border-[#FFC400]/40 transition-all group"
                >
                  <button
                    type="button"
                    onClick={() => {
                      recordSearchTerm(m.title);
                      onSelectMovie(m);
                      onClose();
                    }}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="w-11 h-16 rounded-lg overflow-hidden bg-[#181818] shrink-0">
                      <SmartImage
                        src={m.posterUrl}
                        alt={m.title}
                        fallbackTitle={m.title}
                        width={90}
                        height={135}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-semibold text-white truncate group-hover:text-[#FFDA63]">
                        {m.title}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-400">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                            m.type === 'series'
                              ? 'bg-[#E50914] text-white'
                              : 'bg-white/10 text-slate-200'
                          }`}
                        >
                          {m.type === 'series' ? 'Series' : 'Movie'}
                        </span>
                        <span>{m.releaseYear}</span>
                        {m.imdbRating > 0 && (
                          <span className="text-amber-400 font-semibold">★ {m.imdbRating.toFixed(1)}</span>
                        )}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      recordSearchTerm(m.title);
                      onPlayMovie(m);
                      onClose();
                    }}
                    className="w-8 h-8 rounded-full bg-[#FFC400] text-[#080B18] flex items-center justify-center shrink-0 hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                    title={`Play ${m.title}`}
                    aria-label={`Play ${m.title}`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Results Grid */}
        {catalogLoading ? (
          <div className="py-16 flex flex-col items-center justify-center">
            <PopcornMascot size="md" caption="Loading Umbrella Movie vault..." />
          </div>
        ) : results.length === 0 ? (
          <div className="py-16 rounded-2xl border border-white/[0.08] bg-[#111827]/60 flex flex-col items-center justify-center text-center px-6 space-y-4">
            <PopcornMascot
              size="lg"
              caption="No matching titles found. Try clearing a filter or checking your spelling."
            />
            <button
              type="button"
              onClick={resetAll}
              className="px-5 py-2.5 rounded-xl bg-[#FFC400] text-[#080B18] font-bold text-xs sm:text-sm cursor-pointer hover:bg-[#FFD133] transition-colors"
            >
              Reset Search & Filters
            </button>
          </div>
        ) : (
          <div className={`space-y-4 transition-opacity duration-150 ${isStaleDeferred ? 'opacity-80' : 'opacity-100'}`}>
            <div className="flex items-center justify-between text-xs text-slate-400">
              <p className="font-mono tabular-nums">
                Showing <span className="text-white font-semibold">{visibleResults.length}</span> of{' '}
                <span className="text-white font-semibold">{results.length}</span>{' '}
                {results.length === 1 ? 'title' : 'titles'}
              </p>
              {typeFilter !== 'all' && (
                <span className="text-[11px] uppercase tracking-wider font-semibold text-[#FFC400]">
                  {typeFilter === 'series' ? 'Web Series Only' : 'Movies Only'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
              {visibleResults.map((movie) => (
                <MovieCard
                  key={movie.id}
                  movie={movie}
                  onSelect={(m) => {
                    if (query.trim()) recordSearchTerm(query);
                    onSelectMovie(m);
                    onClose();
                  }}
                  onPlay={(m) => {
                    if (query.trim()) recordSearchTerm(query);
                    onPlayMovie(m);
                    onClose();
                  }}
                />
              ))}
            </div>

            {visibleCount < results.length && (
              <div ref={loadMoreRef} className="pt-4 pb-8 flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => Math.min(results.length, prev + PAGE_SIZE))}
                  className="px-7 py-2.5 rounded-xl bg-white/10 hover:bg-[#FFC400] text-white hover:text-[#080B18] font-bold text-xs sm:text-sm transition-all cursor-pointer border border-white/10"
                >
                  Load More ({results.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
