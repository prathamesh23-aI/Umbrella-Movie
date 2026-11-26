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
          width={1280}
          priority
          className="w-full h-full object-cover object-center sm:object-[center_20%] transition-opacity duration-700 ease-out"
        />
        {/* Netflix Multi-Stage Cinematic Vignettes */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#080B18] via-[#080B18]/80 to-transparent sm:via-[#080B18]/50" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#080B18] via-[#080B18]/85 to-transparent sm:via-[#080B18]/70" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-transparent to-transparent h-28 sm:h-32" />
      </div>

      {/* Hero Content (Netflix Billboard Style) */}
      <div className="relative z-20 max-w-[1440px] w-full mx-auto px-4 sm:px-8 pb-8 sm:pb-14 pt-24 sm:pt-36 flex flex-col justify-end">
        <div className="max-w-2xl space-y-3 sm:space-y-4">
          {/* Top Pill / Badge */}
          <div className="flex items-center gap-2.5">
            <span className="bg-[#E50914] text-white text-[10px] sm:text-[11px] font-black tracking-widest px-2 py-0.5 rounded-[2px] uppercase shadow-md">
              {isSeries ? 'N Series' : 'Top 10'}
            </span>
            <span className="text-white/90 font-bold text-xs sm:text-sm tracking-wide">
              {isSeries ? '#1 in TV Shows Today' : '#1 in Movies Today'}
            </span>
          </div>

          {/* Title */}
          <h1
            className="font-display text-3xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white leading-[1.08] drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]"
            style={{ textWrap: 'balance' }}
          >
            {current.title}
          </h1>

          {/* Metadata Row */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 text-xs sm:text-sm">
            <span className="text-[#46d369] font-bold">{matchPercent}% Match</span>
            <span className="text-slate-400">•</span>
            <span className="font-mono tabular-nums text-white font-medium">{current.releaseYear}</span>
            <span className="text-slate-400">•</span>
            <span className="px-1.5 py-0.5 rounded border border-white/40 text-[10px] sm:text-[11px] font-semibold text-white/90 uppercase tracking-wide">
              {current.maturityRating || '16+'}
            </span>
            <span className="text-slate-400">•</span>
            <span className="text-slate-200">
              {isSeries ? `${episodeCount > 0 ? `${episodeCount} Episodes` : 'Series'}` : `${current.runtimeMinutes} min`}
            </span>
            <span className="text-slate-400">•</span>
            <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] sm:text-[10px] font-bold text-white tracking-wider border border-white/20">
              Ultra HD 4K
            </span>
          </div>

          {/* Synopsis */}
          <p className="text-slate-200 text-xs sm:text-base leading-5 sm:leading-7 line-clamp-3 max-w-xl drop-shadow-md">
            {current.synopsis}
          </p>

          {/* Action Buttons (Netflix Style) */}
          <div className="pt-2 flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onPlay(current)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 sm:gap-2.5 h-11 sm:h-12 px-5 sm:px-7 rounded-md bg-white hover:bg-white/85 text-black font-bold text-sm sm:text-base transition-transform active:scale-95 shadow-xl cursor-pointer"
            >
              <Play className="w-4 sm:w-5 h-4 sm:h-5 fill-black ml-0.5" />
              <span>Play</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectMovie(current)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-4 sm:px-6 rounded-md bg-white/20 hover:bg-white/30 text-white font-semibold text-sm sm:text-base backdrop-blur-md transition-transform active:scale-95 shadow-lg cursor-pointer whitespace-nowrap"
            >
              <Info className="w-4 sm:w-5 h-4 sm:h-5" />
              <span>More Info</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleWatchlist(current.id, current.title)}
              className="w-11 sm:w-12 h-11 sm:h-12 shrink-0 rounded-full border border-white/40 hover:border-white bg-black/40 text-white flex items-center justify-center backdrop-blur-md transition-transform active:scale-95 shadow-lg cursor-pointer"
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

        {/* Bottom Slide Controls Bar (Arrow Buttons in Bottom Right Corner) */}
        <div className="mt-8 sm:mt-12 flex flex-wrap items-center justify-between gap-4 z-30">
          {/* Left: Slide Indicators */}
          {items.length > 1 ? (
            <div className="flex items-center gap-1.5">
              {items.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Show featured title ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === activeIndex
                      ? 'w-8 sm:w-10 bg-[#E50914]'
                      : 'w-3 sm:w-4 bg-white/30 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
          ) : <div />}

          {/* Bottom Right Corner: Navigation Arrows, Pause & Maturity */}
          <div className="flex items-center gap-2 sm:gap-2.5 ml-auto">
            {items.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) => (prev - 1 + items.length) % items.length)
                  }
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-white/30 hover:border-white bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer backdrop-blur-md shadow-lg"
                  aria-label="Previous Featured Slide"
                  title="Previous Slide"
                >
                  <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) => (prev + 1) % items.length)
                  }
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-white/30 hover:border-white bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer backdrop-blur-md shadow-lg"
                  aria-label="Next Featured Slide"
                  title="Next Slide"
                >
                  <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsPaused((paused) => !paused)}
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-white/30 hover:border-white bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer backdrop-blur-md shadow-lg"
                  aria-label={isPaused ? 'Resume auto-sliding' : 'Pause auto-sliding'}
                  title={isPaused ? 'Resume Carousel' : 'Pause Carousel'}
                >
                  {isPaused ? (
                    <Play className="w-4 h-4 sm:w-4.5 sm:h-4.5 fill-white ml-0.5" />
                  ) : (
                    <Pause className="w-4 h-4 sm:w-4.5 sm:h-4.5 fill-white" />
                  )}
                </button>
              </>
            )}

            <div className="border-l-2 border-[#E50914] bg-black/60 backdrop-blur-md px-3.5 py-2 text-xs font-bold text-white tracking-wider rounded-r shadow-lg select-none">
              {current.maturityRating || '16+'}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
