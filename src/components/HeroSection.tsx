import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Info, Pause, Play, Plus, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { MovieItem } from '../types/umbrella';
import { SmartImage } from './SmartImage';

interface HeroSectionProps {
  items: MovieItem[];
  onPlay: (movie: MovieItem) => void;
  onSelectMovie: (movie: MovieItem) => void;
}

export function HeroSection({
  items,
  onPlay,
  onSelectMovie,
}: HeroSectionProps) {
  const { watchlistIds, toggleWatchlist } = useAuth();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (
      items.length <= 1 ||
      isPaused ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 8500);
    return () => window.clearInterval(timer);
  }, [items.length, isPaused]);

  if (items.length === 0) return null;

  const current = items[activeIndex % items.length];
  const inWatchlist = watchlistIds.includes(current.id);
  const maxQuality = current.mediaAssets[0]?.quality || '1080p';

  return (
    <section
      className="relative w-full min-h-[540px] lg:min-h-[640px] overflow-hidden border-b border-white/[0.08]"
      aria-label="Featured Showcase"
    >
      {/* Full-bleed Backdrop Artwork */}
      <div className="absolute inset-0">
        <SmartImage
          src={current.backdropUrl}
          alt={`${current.title} widescreen backdrop`}
          fallbackTitle={current.title}
          className="w-full h-full object-cover object-center transition-opacity duration-500"
        />
        {/* Measured contrast scrims */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#080B18] via-[#080B18]/75 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080B18] via-[#080B18]/25 to-[#080B18]/45" />
      </div>

      {/* Hero Foreground Content */}
      <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-8 pt-20 pb-16 lg:pt-28 lg:pb-24 flex flex-col justify-end min-h-[540px] lg:min-h-[640px]">
        <div className="max-w-2xl space-y-5">
          {/* Unboxed Kicker & Metadata (Zero-Pill Rule) */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm text-slate-200 font-medium">
            <span className="text-[#FFC400] font-semibold">Featured Premiere</span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span>{current.genres.slice(0, 2).join(' / ')}</span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="font-mono tabular-nums">{current.releaseYear}</span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="font-mono tabular-nums">{current.runtimeMinutes}m</span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="font-mono tabular-nums text-[#FFC400]">
              IMDb {current.imdbRating.toFixed(1)}
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="text-slate-300">{current.maturityRating}</span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="font-mono text-slate-300">{maxQuality}</span>
          </div>

          <h1
            className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.08]"
            style={{ textWrap: 'balance' }}
          >
            {current.title}
          </h1>

          <p className="text-slate-200 text-base sm:text-lg leading-relaxed max-w-xl line-clamp-3">
            {current.synopsis}
          </p>

          {/* Actions */}
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onPlay(current)}
              className="inline-flex items-center gap-2.5 h-12 px-6 rounded-xl bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] font-semibold text-sm sm:text-base transition-transform duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Watch Now</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectMovie(current)}
              className="inline-flex items-center gap-2 h-12 px-5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 backdrop-blur-md text-white font-medium text-sm sm:text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Info className="w-4 h-4" />
              <span>More Details</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleWatchlist(current.id, current.title)}
              className="inline-flex items-center gap-2 h-12 px-4 rounded-xl border border-white/15 bg-[#111827]/75 hover:bg-[#111827] backdrop-blur-md text-white font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
            >
              {inWatchlist ? (
                <>
                  <Check className="w-4 h-4 text-[#FFC400]" />
                  <span>In Watchlist</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Watchlist</span>
                </>
              )}
            </button>
          </div>

          <p className="text-xs text-slate-400">
            Directed by <span className="text-slate-200">{current.director}</span>
            {' · '}
            {current.licenseLabel}
          </p>
        </div>

        {/* Hero Slide Controls */}
        {items.length > 1 && (
          <div className="mt-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              {items.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Show featured movie ${item.title}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === activeIndex
                      ? 'w-10 bg-[#FFC400]'
                      : 'w-4 bg-white/25 hover:bg-white/45'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPaused((paused) => !paused)}
                aria-label={isPaused ? 'Resume featured titles' : 'Pause featured titles'}
                aria-pressed={isPaused}
                className="w-10 h-10 rounded-full border border-white/15 bg-[#111827]/75 hover:bg-[#111827] text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => (prev - 1 + items.length) % items.length)
                }
                className="w-10 h-10 rounded-full border border-white/15 bg-[#111827]/75 hover:bg-[#111827] text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Previous featured movie"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % items.length)}
                className="w-10 h-10 rounded-full border border-white/15 bg-[#111827]/75 hover:bg-[#111827] text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Next featured movie"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
