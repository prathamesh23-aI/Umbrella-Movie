import { useRef, useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { MovieItem } from '../types/umbrella';
import { MovieCard } from './MovieCard';

interface SwimlaneEntry {
  movie: MovieItem;
  progressPercent?: number;
  subtitleNote?: string;
}

interface SwimlaneRowProps {
  title: string;
  subtitle?: string;
  items: SwimlaneEntry[];
  onSelectMovie: (movie: MovieItem) => void;
  onPlayMovie: (movie: MovieItem) => void;
  onViewAll?: () => void;
  isTop10?: boolean;
}

export function SwimlaneRow({
  title,
  subtitle,
  items,
  onSelectMovie,
  onPlayMovie,
  onViewAll,
  isTop10 = false,
}: SwimlaneRowProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const checkScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 20);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 20);
  };

  useEffect(() => {
    checkScroll();
  }, [items]);

  if (items.length === 0) return null;

  const scrollByAmount = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction * Math.max(340, el.clientWidth * 0.8),
      behavior: 'smooth',
    });
  };

  return (
    <section className="relative group/row space-y-3">
      {/* Row Header (Netflix Style) */}
      <div className="flex items-baseline justify-between gap-4 px-1">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-sans text-lg sm:text-xl lg:text-2xl font-bold tracking-tight text-white/95 group-hover/row:text-white transition-colors">
            {title}
          </h2>
          {isTop10 && (
            <span className="bg-[#E50914] text-white text-[10px] font-black px-1.5 py-0.5 rounded-[2px] tracking-wider uppercase">
              Top 10
            </span>
          )}
          {subtitle && (
            <p className="text-xs text-slate-400 hidden sm:inline">{subtitle}</p>
          )}
        </div>

        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs sm:text-sm font-semibold text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
          >
            <span>Explore All</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Row Carousel Area with Edge Scroll Buttons */}
      <div className="relative">
        {/* Left Scroll Edge (Netflix Style) */}
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollByAmount(-1)}
            className="absolute left-0 top-0 bottom-8 w-10 sm:w-12 bg-black/60 hover:bg-black/85 text-white z-30 flex items-center justify-center cursor-pointer transition-all opacity-0 group-hover/row:opacity-100 rounded-r-md backdrop-blur-sm"
            aria-label={`Scroll ${title} left`}
          >
            <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
          </button>
        )}

        {/* Right Scroll Edge (Netflix Style) */}
        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollByAmount(1)}
            className="absolute right-0 top-0 bottom-8 w-10 sm:w-12 bg-black/60 hover:bg-black/85 text-white z-30 flex items-center justify-center cursor-pointer transition-all opacity-0 group-hover/row:opacity-100 rounded-l-md backdrop-blur-sm"
            aria-label={`Scroll ${title} right`}
          >
            <ChevronRight className="w-6 h-6 stroke-[2.5]" />
          </button>
        )}

        {/* Horizontal Carousel Track */}
        <div
          ref={scrollerRef}
          onScroll={checkScroll}
          className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar scroll-smooth pb-3 px-1 snap-x snap-mandatory"
        >
          {items.map((entry, idx) => (
            <div
              key={`${title}-${entry.movie.id}`}
              className={`shrink-0 snap-start transition-transform ${
                isTop10
                  ? 'flex items-end w-[185px] sm:w-[225px] md:w-[250px]'
                  : 'w-[140px] sm:w-[170px] md:w-[195px] lg:w-[215px]'
              }`}
            >
              {isTop10 ? (
                /* Netflix Iconic Big Number + Poster Layout */
                <div className="flex items-end w-full group/top10">
                  <div className="w-[45%] shrink-0 select-none pointer-events-none -mr-2 sm:-mr-4 z-0">
                    <span
                      className="font-black text-6xl sm:text-7xl md:text-8xl lg:text-9xl tracking-tighter leading-none"
                      style={{
                        color: '#141414',
                        WebkitTextStroke: '3px #595959',
                        textShadow: '0 4px 14px rgba(0,0,0,0.9)',
                      }}
                    >
                      {idx + 1}
                    </span>
                  </div>
                  <div className="w-[68%] shrink-0 z-10">
                    <MovieCard
                      movie={entry.movie}
                      onSelect={onSelectMovie}
                      onPlay={onPlayMovie}
                      progressPercent={entry.progressPercent}
                      subtitleNote={entry.subtitleNote}
                    />
                  </div>
                </div>
              ) : (
                <MovieCard
                  movie={entry.movie}
                  onSelect={onSelectMovie}
                  onPlay={onPlayMovie}
                  progressPercent={entry.progressPercent}
                  subtitleNote={entry.subtitleNote}
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
