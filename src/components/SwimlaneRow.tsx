import { useRef } from 'react';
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
}

export function SwimlaneRow({
  title,
  subtitle,
  items,
  onSelectMovie,
  onPlayMovie,
  onViewAll,
}: SwimlaneRowProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  if (items.length === 0) return null;

  const scrollByAmount = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction * Math.max(320, el.clientWidth * 0.78),
      behavior: 'smooth',
    });
  };

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="text-xs sm:text-sm font-medium text-[#FFC400] hover:underline mr-2 cursor-pointer whitespace-nowrap"
            >
              View All
            </button>
          )}
          <button
            type="button"
            onClick={() => scrollByAmount(-1)}
            className="hidden sm:flex w-9 h-9 rounded-lg border border-white/10 bg-[#111827] hover:border-white/25 text-slate-200 items-center justify-center transition-colors cursor-pointer"
            aria-label={`Scroll ${title} left`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount(1)}
            className="hidden sm:flex w-9 h-9 rounded-lg border border-white/10 bg-[#111827] hover:border-white/25 text-slate-200 items-center justify-center transition-colors cursor-pointer"
            aria-label={`Scroll ${title} right`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="flex gap-4 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory"
      >
        {items.map((entry) => (
          <div
            key={`${title}-${entry.movie.id}`}
            className="w-[155px] sm:w-[190px] lg:w-[210px] shrink-0 snap-start"
          >
            <MovieCard
              movie={entry.movie}
              onSelect={onSelectMovie}
              onPlay={onPlayMovie}
              progressPercent={entry.progressPercent}
              subtitleNote={entry.subtitleNote}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
