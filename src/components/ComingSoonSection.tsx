import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Clapperboard,
  Film,
  Sparkles,
  Tv,
} from 'lucide-react';
import type { MovieItem } from '../types/umbrella';
import { MovieCard } from './MovieCard';

interface ComingSoonSectionProps {
  upcomingTitles: MovieItem[];
  onSelectMovie: (movie: MovieItem) => void;
  onExploreAllComingSoon: () => void;
}

export function ComingSoonSection({
  upcomingTitles,
  onSelectMovie,
  onExploreAllComingSoon,
}: ComingSoonSectionProps) {
  const [selectedYear, setSelectedYear] = useState<'all' | 2025 | 2026 | 2027>('all');
  const [selectedFormat, setSelectedFormat] = useState<'all' | 'movie' | 'series'>('all');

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

  const counts = useMemo(() => {
    return {
      all: nonReleasedTitles.length,
      y2025: nonReleasedTitles.filter((m) => m.releaseYear === 2025).length,
      y2026: nonReleasedTitles.filter((m) => m.releaseYear === 2026).length,
      y2027: nonReleasedTitles.filter((m) => m.releaseYear >= 2027).length,
    };
  }, [nonReleasedTitles]);

  const displayedTitles = useMemo(() => {
    let list = nonReleasedTitles;
    if (selectedYear !== 'all') {
      if (selectedYear === 2027) {
        list = list.filter((m) => m.releaseYear >= 2027);
      } else {
        list = list.filter((m) => m.releaseYear === selectedYear);
      }
    }
    if (selectedFormat !== 'all') {
      list = list.filter((m) => m.type === selectedFormat);
    }
    // Show top 12 anticipated
    return list.slice(0, 12);
  }, [nonReleasedTitles, selectedYear, selectedFormat]);

  if (nonReleasedTitles.length === 0) return null;

  return (
    <section
      aria-labelledby="coming-soon-heading"
      className="relative rounded-3xl border border-[#FFC400]/25 bg-gradient-to-b from-[#131b2e] via-[#0d1322] to-[#080B18] p-6 sm:p-8 shadow-2xl overflow-hidden"
    >
      {/* Decorative ambient gold glow */}
      <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-[#FFC400]/10 blur-3xl" />
      <div className="pointer-events-none absolute -left-24 -bottom-24 h-80 w-80 rounded-full bg-amber-600/10 blur-3xl" />

      {/* Header bar */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-white/10 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFC400]/15 border border-[#FFC400]/30 text-[#FFDA63] text-xs font-semibold uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Dedicated Upcoming Slate</span>
            <span className="w-1 h-1 rounded-full bg-[#FFC400]" />
            <span>2025–2027</span>
          </div>
          <h2
            id="coming-soon-heading"
            className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight"
          >
            Coming Soon to Umbrella
          </h2>
          <p className="mt-1 text-sm text-slate-300 max-w-2xl">
            Preview the most anticipated theatrical blockbusters, upcoming franchise sequels, and next-generation series slated for 2025, 2026, and 2027.
          </p>
        </div>

        <button
          type="button"
          onClick={onExploreAllComingSoon}
          className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#FFC400] text-[#080B18] font-bold text-sm hover:bg-[#ffe082] transition-colors shadow-lg shadow-[#FFC400]/20 shrink-0 cursor-pointer"
        >
          <span>Explore All {counts.all} Upcoming Titles</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Quick year & format filter row */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pt-6 pb-2">
        {/* Year tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedYear('all')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              selectedYear === 'all'
                ? 'bg-[#FFC400] text-[#080B18] shadow-md'
                : 'bg-[#111827] text-slate-300 border border-white/10 hover:text-white'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>All Slates ({counts.all})</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedYear(2025)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              selectedYear === 2025
                ? 'bg-[#FFC400] text-[#080B18] shadow-md'
                : 'bg-[#111827] text-slate-300 border border-white/10 hover:text-white'
            }`}
          >
            2025 Slate ({counts.y2025})
          </button>
          <button
            type="button"
            onClick={() => setSelectedYear(2026)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              selectedYear === 2026
                ? 'bg-[#FFC400] text-[#080B18] shadow-md'
                : 'bg-[#111827] text-slate-300 border border-white/10 hover:text-white'
            }`}
          >
            2026 Headliners ({counts.y2026})
          </button>
          <button
            type="button"
            onClick={() => setSelectedYear(2027)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              selectedYear === 2027
                ? 'bg-[#FFC400] text-[#080B18] shadow-md'
                : 'bg-[#111827] text-slate-300 border border-white/10 hover:text-white'
            }`}
          >
            2027 & Beyond ({counts.y2027})
          </button>
        </div>

        {/* Format tabs */}
        <div className="flex items-center gap-1.5 bg-[#080B18]/70 p-1 rounded-xl border border-white/10">
          <button
            type="button"
            onClick={() => setSelectedFormat('all')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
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
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              selectedFormat === 'movie'
                ? 'bg-[#FFC400] text-[#080B18]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Film className="w-3 h-3" />
            <span>Movies</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedFormat('series')}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              selectedFormat === 'series'
                ? 'bg-[#FFC400] text-[#080B18]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Tv className="w-3 h-3" />
            <span>Series</span>
          </button>
        </div>
      </div>

      {/* Grid of upcoming titles */}
      <div className="relative z-10 mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
        {displayedTitles.map((movie) => (
          <MovieCard
            key={movie.id}
            movie={movie}
            onSelect={onSelectMovie}
            onPlay={onSelectMovie}
            subtitleNote={`Upcoming ${movie.releaseYear}`}
          />
        ))}
      </div>

      {/* Bottom CTA banner */}
      <div className="relative z-10 mt-8 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FFC400]/15 border border-[#FFC400]/30 text-[#FFC400]">
            <Clapperboard className="h-5 w-5" />
          </span>
          <p className="text-xs text-slate-300">
            Keep track of release dates and receive notifications when full streaming or theatrical links go live.
          </p>
        </div>
        <button
          type="button"
          onClick={onExploreAllComingSoon}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#FFC400] hover:text-[#FFDA63] transition-colors cursor-pointer"
        >
          <span>View all upcoming films & TV shows</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
}
