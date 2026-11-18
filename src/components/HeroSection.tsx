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
  const matchPercent = Math.min(99, Math.max(85, Math.round((current.imdbRating || 7.8) * 10 + 12)));
  const episodeCount = current.episodes?.length || 0;
  const isSeries = current.type === 'series';

  return (
    <section
      className="relative w-full min-h-[68vh] sm:min-h-[75vh] lg:min-h-[85vh] flex flex-col justify-end overflow-hidden"
      aria-label="Featured Showcase"
    >
      {/* Full-bleed Backdrop Artwork */}
      <div className="absolute inset-0">
        <SmartImage
          src={current.backdropUrl || current.posterUrl}
          alt={`${current.title} widescreen backdrop`}
          fallbackTitle={current.title}
          className="w-full h-full object-cover object-center sm:object-[center_20%] transition-opacity duration-700 ease-out"
        />
        {/* Netflix Multi-Stage Cinematic Vignettes */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#080B18] via-[#080B18]/50 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#080B18] via-[#080B18]/70 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-transparent to-transparent h-32" />
      </div>

      {/* Hero Content (Netflix Billboard Style) */}
      <div className="relative z-10 max-w-[1440px] w-full mx-auto px-4 sm:px-8 pb-12 sm:pb-16 pt-32">
        <div className="max-w-2xl space-y-4">
          {/* Top Pill / Badge */}
          <div className="flex items-center gap-2.5">
            <span className="bg-[#E50914] text-white text-[11px] font-black tracking-widest px-2 py-0.5 rounded-[2px] uppercase shadow-md">
              {isSeries ? 'N Series' : 'Top 10'}
            </span>
            <span className="text-white/90 font-bold text-xs sm:text-sm tracking-wide">
              {isSeries ? '#1 in TV Shows Today' : '#1 in Movies Today'}
            </span>
          </div>

          {/* Title */}
          <h1
            className="font-display text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white leading-[1.05] drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]"
            style={{ textWrap: 'balance' }}
          >
            {current.title}
          </h1>

          {/* Metadata Row */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
            <span className="text-[#46d369] font-bold">{matchPercent}% Match</span>
            <span className="text-slate-400">•</span>
            <span className="font-mono tabular-nums text-white font-medium">{current.releaseYear}</span>
            <span className="text-slate-400">•</span>
            <span className="px-1.5 py-0.5 rounded border border-white/40 text-[11px] font-semibold text-white/90 uppercase tracking-wide">
              {current.maturityRating || '16+'}
            </span>
            <span className="text-slate-400">•</span>
            <span className="text-slate-200">
              {isSeries ? `${episodeCount > 0 ? `${episodeCount} Episodes` : 'Series'}` : `${current.runtimeMinutes} min`}
            </span>
            <span className="text-slate-400">•</span>
            <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-bold text-white tracking-wider border border-white/20">
              Ultra HD 4K
            </span>
          </div>

          {/* Synopsis */}
          <p className="text-slate-200 text-sm sm:text-base leading-6 sm:leading-7 line-clamp-3 max-w-xl drop-shadow-md">
            {current.synopsis}
          </p>

          {/* Action Buttons (Netflix Style) */}
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onPlay(current)}
              className="inline-flex items-center gap-2.5 h-11 sm:h-12 px-7 rounded-md bg-white hover:bg-white/85 text-black font-bold text-sm sm:text-base transition-transform active:scale-95 shadow-xl cursor-pointer"
            >
              <Play className="w-5 h-5 fill-black ml-0.5" />
              <span>Play</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectMovie(current)}
              className="inline-flex items-center gap-2 h-11 sm:h-12 px-6 rounded-md bg-white/20 hover:bg-white/30 text-white font-semibold text-sm sm:text-base backdrop-blur-md transition-transform active:scale-95 shadow-lg cursor-pointer"
            >
              <Info className="w-5 h-5" />
              <span>More Info</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleWatchlist(current.id, current.title)}
              className="w-11 sm:w-12 h-11 sm:h-12 rounded-full border border-white/40 hover:border-white bg-black/40 text-white flex items-center justify-center backdrop-blur-md transition-transform active:scale-95 shadow-lg cursor-pointer"
              aria-label={inWatchlist ? 'Remove from My List' : 'Add to My List'}
              title={inWatchlist ? 'In My List' : 'Add to My List'}
            >
              {inWatchlist ? (
                <Check className="w-5 h-5 text-emerald-400" />
              ) : (
                <Plus className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {/* Right Edge: Maturity Rating + Sound / Pause Control */}
        <div className="absolute right-4 sm:right-8 bottom-16 hidden sm:flex items-center gap-3 z-10">
          <button
            type="button"
            onClick={() => setIsPaused((paused) => !paused)}
            className="w-10 h-10 rounded-full border border-white/40 hover:border-white bg-black/50 text-white flex items-center justify-center backdrop-blur-md transition active:scale-95 cursor-pointer"
            aria-label={isPaused ? 'Resume featured billboard' : 'Pause featured billboard'}
          >
            {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
          <div className="border-l-2 border-white/60 bg-black/40 backdrop-blur-md px-3.5 py-1 text-xs font-bold text-white tracking-wider">
            {current.maturityRating || '16+'}
          </div>
        </div>

        {/* Slide Indicators */}
        {items.length > 1 && (
          <div className="mt-8 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {items.slice(0, 8).map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Slide ${idx + 1}`}
                  className={`h-1 rounded-full transition-all cursor-pointer ${
                    idx === activeIndex
                      ? 'w-8 bg-[#E50914]'
                      : 'w-3 bg-white/30 hover:bg-white/50'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => (prev - 1 + items.length) % items.length)
                }
                className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/70 text-white border border-white/20 flex items-center justify-center transition cursor-pointer"
                aria-label="Previous"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % items.length)}
                className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/70 text-white border border-white/20 flex items-center justify-center transition cursor-pointer"
                aria-label="Next"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
