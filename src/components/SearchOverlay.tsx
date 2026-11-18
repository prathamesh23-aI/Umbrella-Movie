import { useEffect, useMemo, useState } from 'react';
import { Clock, Flame, Search, SlidersHorizontal, X } from 'lucide-react';
import { api } from '../lib/api';
import type { MovieItem } from '../types/umbrella';
import { MovieCard } from './MovieCard';
import { PopcornMascot } from './PopcornMascot';

interface SearchOverlayProps {
  open: boolean;
  initialGenre?: string;
  trendingSearches: string[];
  onClose: () => void;
  onSelectMovie: (movie: MovieItem) => void;
  onPlayMovie: (movie: MovieItem) => void;
}

const RECENT_KEY = 'umbrella_recent_searches';

const ALPHABET_INDEX = [
  'All',
  '#',
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
];

export function SearchOverlay({
  open,
  initialGenre = 'All',
  trendingSearches,
  onClose,
  onSelectMovie,
  onPlayMovie,
}: SearchOverlayProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'movie' | 'series'>('all');
  const [genre, setGenre] = useState(initialGenre);
  const [year, setYear] = useState<number>(0);
  const [minRating, setMinRating] = useState<number>(0);
  const [language, setLanguage] = useState('All');
  const [letter, setLetter] = useState('All');
  const [sort, setSort] = useState<'relevance' | 'title' | 'popular' | 'rating' | 'newest' | 'oldest'>('relevance');
  const [results, setResults] = useState<MovieItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = window.sessionStorage.getItem(RECENT_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    setGenre(initialGenre || 'All');
  }, [initialGenre]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.getCatalog({
          q: query.trim() || undefined,
          type: typeFilter !== 'all' ? typeFilter : undefined,
          genre: genre !== 'All' ? genre : undefined,
          year: year || undefined,
          minRating: minRating || undefined,
          language: language !== 'All' ? language : undefined,
          letter: letter !== 'All' ? letter : undefined,
          sort,
        });
        if (active) {
          const list = typeFilter !== 'all' ? res.allItems.filter((m) => m.type === typeFilter) : res.allItems;
          setResults(list);
        }
      } catch (err) {
        console.error('Search failed:', err);
      } finally {
        if (active) setLoading(false);
      }
    }, 160);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query, typeFilter, genre, year, minRating, language, letter, sort]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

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

  const quickSuggestions = useMemo(() => {
    if (!query.trim()) return [];
    return results.slice(0, 4);
  }, [query, results]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#080B18]/95 backdrop-blur-xl overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Search and filter movies"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6 space-y-6">
        {/* Search Header */}
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-[#FFC400] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') recordSearchTerm(query);
              }}
              placeholder="Search by movie title, actor, director, genre, year, language, or country..."
              className="w-full h-12 pl-12 pr-10 rounded-2xl glass-input text-white placeholder:text-slate-400 text-sm sm:text-base focus:outline-none focus:border-[#FFC400] shadow-md"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-12 px-5 rounded-2xl glass-btn text-slate-200 hover:text-white text-sm font-medium cursor-pointer whitespace-nowrap shadow-md"
          >
            Close
          </button>
        </div>

        {/* Live Suggestions / Trending / Recent Searches */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recentSearches.length > 0 && (
            <div className="rounded-2xl glass-server-box p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                <Clock className="w-3.5 h-3.5 text-[#FFC400]" />
                <span>Recently Searched</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="px-3 py-1.5 rounded-full glass-btn text-xs text-slate-200 hover:text-[#FFDA63] hover:border-[#FFC400]/40 cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl glass-server-box p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
              <Flame className="w-3.5 h-3.5 text-[#E53935]" />
              <span>Trending Searches</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {trendingSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setQuery(term);
                    recordSearchTerm(term);
                  }}
                  className="px-3 py-1.5 rounded-full glass-btn text-xs text-slate-200 hover:text-[#FFDA63] hover:border-[#FFC400]/40 cursor-pointer"
                >
                  {term}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Title Suggestions Bar */}
        {quickSuggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>Suggestions:</span>
            {quickSuggestions.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  recordSearchTerm(m.title);
                  onSelectMovie(m);
                  onClose();
                }}
                className="px-3 py-1.5 rounded-full glass-btn text-slate-200 hover:text-[#FFDA63] hover:border-[#FFC400] cursor-pointer"
              >
                {m.title} · {m.releaseYear}
              </button>
            ))}
          </div>
        )}

        {/* Filter Controls */}
        <div className="rounded-2xl glass-server-box p-4 flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 mr-1">
            <SlidersHorizontal className="w-4 h-4 text-[#FFC400]" />
            <span>Filters</span>
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | 'movie' | 'series')}
            aria-label="Filter by format"
            className="h-9 px-3 rounded-lg border border-white/10 bg-[#080B18] text-xs sm:text-sm text-white focus:border-[#FFC400] focus:outline-none"
          >
            <option value="all">All Formats</option>
            <option value="movie">🎬 Movies</option>
            <option value="series">📺 Web Series</option>
          </select>

          <select
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            aria-label="Filter by genre"
            className="h-9 px-3 rounded-lg border border-white/10 bg-[#080B18] text-xs sm:text-sm text-white focus:border-[#FFC400] focus:outline-none"
          >
            <option value="All">All Genres</option>
            <option value="Sci-Fi">Sci-Fi</option>
            <option value="Fantasy">Fantasy</option>
            <option value="Animation">Animation</option>
            <option value="Action">Action</option>
            <option value="Comedy">Comedy</option>
            <option value="Drama">Drama</option>
            <option value="Adventure">Adventure</option>
            <option value="Family">Family</option>
            <option value="Thriller">Thriller</option>
            <option value="Mystery">Mystery</option>
          </select>

          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            aria-label="Filter by release year"
            className="h-9 px-3 rounded-lg border border-white/10 bg-[#080B18] text-xs sm:text-sm text-white focus:border-[#FFC400] focus:outline-none"
          >
            <option value={0}>Any Year</option>
            <option value={2025}>2025</option>
            <option value={2024}>2024</option>
            <option value={2023}>2023</option>
            <option value={2019}>2019</option>
            <option value={2017}>2017</option>
            <option value={2016}>2016</option>
            <option value={2015}>2015</option>
            <option value={2012}>2012</option>
            <option value={2010}>2010</option>
            <option value={2008}>2008</option>
          </select>

          <select
            value={minRating}
            onChange={(e) => setMinRating(Number(e.target.value))}
            aria-label="Filter by minimum rating"
            className="h-9 px-3 rounded-lg border border-white/10 bg-[#080B18] text-xs sm:text-sm text-white focus:border-[#FFC400] focus:outline-none"
          >
            <option value={0}>All Ratings</option>
            <option value={8.0}>8.0+ IMDb</option>
            <option value={7.5}>7.5+ IMDb</option>
          </select>

          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Filter by language"
            className="h-9 px-3 rounded-lg border border-white/10 bg-[#080B18] text-xs sm:text-sm text-white focus:border-[#FFC400] focus:outline-none"
          >
            <option value="All">All Languages</option>
            <option value="English">English</option>
            <option value="French">French</option>
            <option value="Spanish">Spanish</option>
            <option value="Japanese">Japanese</option>
          </select>

          <select
            value={sort}
            onChange={(e) =>
              setSort(
                e.target.value as 'relevance' | 'title' | 'popular' | 'rating' | 'newest' | 'oldest'
              )
            }
            aria-label="Sort results"
            className="h-9 px-3 rounded-lg border border-white/10 bg-[#080B18] text-xs sm:text-sm text-white focus:border-[#FFC400] focus:outline-none ml-auto cursor-pointer"
          >
            <option value="relevance">Sort: Name Relevance (Best Match)</option>
            <option value="title">Sort: Title (A - Z)</option>
            <option value="popular">Sort: Most Popular</option>
            <option value="rating">Sort: Top Rated</option>
            <option value="newest">Sort: Release Year (Newest)</option>
            <option value="oldest">Sort: Release Year (Oldest)</option>
          </select>

          {(query || genre !== 'All' || year > 0 || minRating > 0 || language !== 'All' || letter !== 'All' || sort !== 'relevance') && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setGenre('All');
                setYear(0);
                setMinRating(0);
                setLanguage('All');
                setLetter('All');
                setSort('relevance');
              }}
              className="h-9 px-3 rounded-lg text-xs font-semibold text-[#FFC400] hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>

        {/* A–Z Alphabet Index Navigation Bar */}
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 p-3 rounded-2xl bg-[#080B18]/70 border border-white/10 shadow-md">
          <span className="mr-2 text-xs font-bold uppercase tracking-wider text-[#FFC400] flex items-center gap-1.5 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FFC400]" />
            A–Z Index:
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {ALPHABET_INDEX.map((char) => (
              <button
                key={char}
                type="button"
                onClick={() => setLetter(char)}
                aria-pressed={letter === char}
                className={`min-w-6 h-6 sm:min-w-7 sm:h-7 px-1.5 rounded-md text-[11px] font-bold transition-all flex items-center justify-center cursor-pointer ${
                  letter === char
                    ? 'bg-[#FFC400] text-[#080B18] shadow-sm font-black scale-105'
                    : 'bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 border border-white/[0.05]'
                }`}
              >
                {char}
              </button>
            ))}
          </div>
          {letter !== 'All' && (
            <button
              type="button"
              onClick={() => setLetter('All')}
              className="ml-auto text-xs text-[#FFC400] hover:text-[#FFDA63] font-semibold underline px-2 py-0.5 cursor-pointer whitespace-nowrap"
            >
              Clear Letter ({letter})
            </button>
          )}
        </div>

        {/* Results Grid */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center">
            <PopcornMascot size="md" caption="Searching the Umbrella Movie vault..." />
          </div>
        ) : results.length === 0 ? (
          <div className="py-16 rounded-2xl border border-white/[0.08] bg-[#111827]/60 flex flex-col items-center justify-center text-center px-6">
            <PopcornMascot
              size="lg"
              caption="No matching titles found. Try clearing a filter or searching another genre."
            />
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-slate-400 font-mono tabular-nums">
              Showing {results.length} {results.length === 1 ? 'title' : 'titles'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
              {results.map((movie) => (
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
          </div>
        )}
      </div>
    </div>
  );
}
