import { Check, Info, Play, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import type { MovieItem } from '../types/umbrella';
import { SmartImage } from './SmartImage';

interface MovieCardProps {
  movie: MovieItem;
  onSelect: (movie: MovieItem) => void;
  onPlay: (movie: MovieItem) => void;
  progressPercent?: number;
  subtitleNote?: string;
}

export function MovieCard({
  movie,
  onSelect,
  onPlay,
  progressPercent,
  subtitleNote,
}: MovieCardProps) {
  const { watchlistIds, toggleWatchlist } = useAuth();
  const { releasedWatchlistMovieIds } = useNotifications();
  const isSaved = watchlistIds.includes(movie.id);
  const isUpcoming = movie.releaseStatus === 'upcoming';
  const hasNewReleaseAlert = !isUpcoming && releasedWatchlistMovieIds.has(movie.id);
  const canPlay = !isUpcoming && (
    movie.slug === 'jailer-2' ||
    movie.slug === 'ramayana-rise-of-a-legend' ||
    movie.mediaAssets.length > 0 ||
    Boolean(movie.embedServers?.length) ||
    Boolean(movie.episodes?.some((episode) => episode.mediaAssets.length > 0 || episode.embedServers?.length))
  );

  return (
    <article className="group flex flex-col gap-2.5 w-full">
      <div className="relative aspect-[3/4] w-full rounded-xl overflow-hidden glass-card-surface">
        <button
          type="button"
          onClick={() => onSelect(movie)}
          className="block w-full h-full text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFC400]"
          aria-label={`View details for ${movie.title}`}
        >
          <SmartImage
            src={movie.posterUrl}
            alt={`${movie.title} poster`}
            fallbackTitle={movie.title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080B18]/90 via-transparent to-transparent opacity-75 group-hover:opacity-95 transition-opacity" />
        </button>

        {/* Top Floating Glass Badges */}
        <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-1 pointer-events-none z-10">
          <div>
            {isUpcoming ? (
              <span className="glass-pill-gold text-[10px] font-bold px-2 py-0.5">
                Coming Soon
              </span>
            ) : hasNewReleaseAlert ? (
              <span className="px-2 py-0.5 rounded-md bg-[#FFC400] text-[#080B18] text-[10px] font-extrabold shadow-md">
                New
              </span>
            ) : movie.type === 'series' ? (
              <span className="glass-pill-badge text-[10px] font-semibold text-white/90 px-2 py-0.5">
                Series
              </span>
            ) : movie.embedServers && movie.embedServers.length > 0 ? (
              <span className="glass-pill-badge text-[10px] font-semibold text-emerald-300 px-2 py-0.5">
                HD
              </span>
            ) : null}
          </div>

          {movie.imdbRating > 0 && (
            <span className="glass-pill-gold text-[10px] font-extrabold px-2 py-0.5 inline-flex items-center gap-0.5">
              <span className="text-[#FFC400]">★</span>
              <span>{movie.imdbRating.toFixed(1)}</span>
            </span>
          )}
        </div>

        {/* Hover Quick Actions */}
        <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 z-10">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (canPlay) onPlay(movie);
              else onSelect(movie);
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#FFC400] hover:bg-[#FFD133] text-[#080B18] text-xs font-semibold cursor-pointer whitespace-nowrap shadow-lg transition-transform active:scale-95"
          >
            {canPlay ? <Play className="w-3.5 h-3.5 fill-current" /> : <Info className="w-3.5 h-3.5" />}
            <span>{canPlay ? 'Play' : 'Details'}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void toggleWatchlist(movie.id, movie.title);
            }}
            className="w-8 h-8 rounded-lg glass-btn text-white flex items-center justify-center cursor-pointer hover:border-[#FFC400]/50 transition-colors shadow-md"
            aria-label={isSaved ? 'Remove from Watchlist' : 'Add to Watchlist'}
            title={isSaved ? 'In Watchlist' : 'Add to Watchlist'}
          >
            {isSaved ? (
              <Check className="w-4 h-4 text-[#FFC400]" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Resume Progress Bar */}
        {typeof progressPercent === 'number' && progressPercent > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20 z-10">
            <div
              className="h-full bg-[#FFC400]"
              style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
            />
          </div>
        )}
      </div>

      {/* Unboxed Card Title & Metadata (Zero-Pill Rule) */}
      <button
        type="button"
        onClick={() => onSelect(movie)}
        className="text-left focus:outline-none cursor-pointer"
      >
        <h3 className="font-display text-sm sm:text-[15px] font-semibold text-white group-hover:text-[#FFC400] transition-colors truncate">
          {movie.title}
        </h3>
        <p className="text-xs text-slate-400 mt-0.5 truncate">
          {subtitleNote ? (
            subtitleNote
          ) : (
            <>
              <span className="font-mono tabular-nums">{movie.releaseYear}</span>
              {' · '}
              <span>{movie.genres[0] || (movie.type === 'series' ? 'Series' : 'Movie')}</span>
              {movie.imdbRating > 0 && <>
                {' · '}
                <span className="font-mono tabular-nums text-slate-300">{movie.imdbRating.toFixed(1)}</span>
              </>}
            </>
          )}
        </p>
      </button>
    </article>
  );
}
